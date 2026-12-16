CREATE OR REPLACE FUNCTION public.pos_app_order_set_status(_order uuid,_status text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.customer_orders; tx uuid; sh public.pos_shifts; pm text; sub numeric;
BEGIN
 SELECT * INTO o FROM public.customer_orders WHERE id=_order FOR UPDATE;
 IF o.id IS NULL OR NOT public.pos_can_handle_branch(o.outlet_id) THEN RAISE EXCEPTION 'Cabang tidak diizinkan'; END IF;
 IF o.order_type NOT IN ('outlet_pickup','outlet_delivery') OR o.table_number IS NOT NULL THEN RAISE EXCEPTION 'Jenis pesanan tidak didukung'; END IF;
 IF o.status=_status THEN RETURN false; END IF;
 IF NOT ((o.status IN ('pending','accepted') AND _status='preparing') OR (o.status='preparing' AND _status='ready') OR (o.status='ready' AND _status='completed') OR (o.status='pending' AND _status='cancelled')) THEN RAISE EXCEPTION 'Urutan status pesanan tidak valid'; END IF;
 UPDATE public.customer_orders SET status=_status WHERE id=_order;
 IF _status='completed' AND NOT EXISTS (SELECT 1 FROM public.pos_transactions WHERE external_order_id='APP-'||o.id::text) THEN
  SELECT * INTO sh FROM public.pos_shifts WHERE branch_id=o.outlet_id AND status='open' ORDER BY (kasir_id=auth.uid()) DESC, opened_at DESC LIMIT 1;
  pm := CASE WHEN o.payment_method IN ('mayar','qris_manual','qris') THEN 'qris' ELSE coalesce(o.payment_method,'qris') END;
  SELECT coalesce(sum(price*quantity),0) INTO sub FROM public.customer_order_items WHERE order_id=o.id;
  INSERT INTO public.pos_transactions(transaction_number,branch_id,kasir_id,shift_id,order_type,external_order_id,customer_name,subtotal,discount_bill,service_charge,total,payment_method_1,amount_1,status,paid_at,kitchen_status,tenant_id,cashier_name,notes)
  VALUES ('APP'||to_char(now() at time zone 'Asia/Jakarta','YYMMDD')||'-'||upper(substr(o.id::text,1,6)),o.outlet_id,coalesce(auth.uid(),sh.kasir_id),sh.id,'zeger_app','APP-'||o.id::text,
   (SELECT name FROM public.customer_users WHERE id=o.user_id),sub,coalesce(o.discount_amount,0),coalesce(o.delivery_fee,0),o.total_price,pm,o.total_price,'paid',now(),'done',o.tenant_id,sh.cashier_name,
   CASE WHEN o.order_type='outlet_delivery' THEN 'Zeger App · Delivery' ELSE 'Zeger App · Pick Up' END)
  RETURNING id INTO tx;
  INSERT INTO public.pos_transaction_items(transaction_id,product_id,product_code,product_name,category,price,qty,subtotal_item)
  SELECT tx,i.product_id,p.code,coalesce(p.name,'Menu'),p.category,i.price,i.quantity,i.price*i.quantity
  FROM public.customer_order_items i LEFT JOIN public.products p ON p.id=i.product_id WHERE i.order_id=o.id;
  DELETE FROM public.pos_kds_ticket_items WHERE ticket_id IN (SELECT id FROM public.pos_kds_tickets WHERE transaction_id=tx);
  DELETE FROM public.pos_kds_tickets WHERE transaction_id=tx;
  UPDATE public.pos_transactions SET kitchen_status='done' WHERE id=tx;
 END IF;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.pos_app_order_set_status(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pos_app_order_set_status(uuid,text) TO authenticated,service_role;