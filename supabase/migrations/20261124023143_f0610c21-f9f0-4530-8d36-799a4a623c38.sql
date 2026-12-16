ALTER TABLE public.subscription_plans ALTER COLUMN tenant_id SET DEFAULT public.current_tenant_id();
CREATE INDEX ON public.loyalty_redemptions(subscription_id);
CREATE INDEX ON public.plan_purchases(member_id);
CREATE INDEX ON public.plan_purchases(plan_id);
CREATE INDEX ON public.plan_purchases(subscription_id);
CREATE OR REPLACE FUNCTION public.pos_record_member_sale(_tx jsonb,_items jsonb) RETURNS integer LANGUAGE plpgsql SET search_path=public AS $$
DECLARE t public.pos_transactions; q integer;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Login diperlukan'; END IF;
 t:=jsonb_populate_record(NULL::public.pos_transactions,_tx);
 IF t.member_id IS NULL OR t.redemption_code IS NULL OR t.status<>'paid' THEN RAISE EXCEPTION 'Transaksi member tidak valid'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.pos_shifts WHERE id=t.shift_id AND branch_id=t.branch_id AND status='open') THEN RAISE EXCEPTION 'Shift tidak aktif'; END IF;
 IF jsonb_typeof(_items)<>'array' OR jsonb_array_length(_items)=0 THEN RAISE EXCEPTION 'Item wajib diisi'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(_items) x WHERE (x->>'transaction_id')::uuid<>t.id) THEN RAISE EXCEPTION 'Item transaksi tidak sesuai'; END IF;
 INSERT INTO public.pos_transactions(id,transaction_number,branch_id,kasir_id,cashier_name,shift_id,order_type,external_order_id,table_number,customer_name,subtotal,discount_item,discount_bill,service_charge,tax,total,payment_method_1,amount_1,payment_method_2,amount_2,cash_received,change_amount,status,paid_at,member_id,redemption_code)
 VALUES(t.id,t.transaction_number,t.branch_id,t.kasir_id,t.cashier_name,t.shift_id,t.order_type,t.external_order_id,t.table_number,t.customer_name,t.subtotal,t.discount_item,t.discount_bill,t.service_charge,t.tax,t.total,t.payment_method_1,t.amount_1,t.payment_method_2,t.amount_2,t.cash_received,t.change_amount,t.status,t.paid_at,t.member_id,t.redemption_code)
 ON CONFLICT(id) DO UPDATE SET subtotal=excluded.subtotal,discount_item=excluded.discount_item,discount_bill=excluded.discount_bill,service_charge=excluded.service_charge,tax=excluded.tax,total=excluded.total,payment_method_1=excluded.payment_method_1,amount_1=excluded.amount_1,payment_method_2=excluded.payment_method_2,amount_2=excluded.amount_2,cash_received=excluded.cash_received,change_amount=excluded.change_amount,status=excluded.status,paid_at=excluded.paid_at,member_id=excluded.member_id,redemption_code=excluded.redemption_code;
 DELETE FROM public.pos_transaction_items WHERE transaction_id=t.id;
 INSERT INTO public.pos_transaction_items(transaction_id,product_id,product_code,product_name,category,price,qty,discount_item,subtotal_item,notes)
 SELECT transaction_id,product_id,product_code,product_name,category,price,qty,discount_item,subtotal_item,notes FROM jsonb_populate_recordset(NULL::public.pos_transaction_items,_items);
 SET CONSTRAINTS pos_consume_member_voucher IMMEDIATE;
 SELECT queue_number INTO q FROM public.pos_transactions WHERE id=t.id;
 RETURN q;
END $$;
REVOKE ALL ON FUNCTION public.pos_record_member_sale(jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pos_record_member_sale(jsonb,jsonb) TO authenticated;
DO $$ DECLARE def text; BEGIN
 SELECT pg_get_functiondef('public.lookup_redemption(text)'::regprocedure) INTO def;
 IF position('LANGUAGE sql' in def)>0 THEN
 def:=replace(def,'WHERE lr.code =', 'WHERE EXISTS(SELECT 1 FROM public.customer_users cu WHERE cu.id=lr.member_id AND (cu.user_id=auth.uid() OR (cu.tenant_id=public.current_tenant_id() AND public.staff_can_search_members()))) AND lr.code =');
 ELSE
 def:=replace(def,'BEGIN',$guard$BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.loyalty_redemptions lr JOIN public.customer_users c ON c.id=lr.member_id WHERE lr.code=upper(trim(_code)) AND (c.user_id=auth.uid() OR (c.tenant_id=public.current_tenant_id() AND public.staff_can_search_members()))) THEN RETURN; END IF;
$guard$);
 END IF;
 EXECUTE def;
END $$;