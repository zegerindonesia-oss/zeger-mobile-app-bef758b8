CREATE OR REPLACE FUNCTION public.pos_can_handle_order(_order uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM public.customer_orders o JOIN public.branches b ON b.id=o.outlet_id AND b.tenant_id=o.tenant_id WHERE o.id=_order AND public.pos_can_handle_branch(b.id));
$$;
REVOKE ALL ON FUNCTION public.pos_can_handle_order(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pos_can_handle_order(uuid) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.pos_branch_transaction_history(_branch uuid,_from timestamptz,_to timestamptz,_offset integer DEFAULT 0) RETURNS SETOF public.pos_transactions LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT public.pos_can_handle_branch(_branch) THEN RAISE EXCEPTION 'Cabang tidak diizinkan'; END IF;
 RETURN QUERY SELECT t.* FROM public.pos_transactions t JOIN public.branches b ON b.id=t.branch_id AND b.tenant_id=t.tenant_id WHERE t.branch_id=_branch AND t.created_at>=_from AND t.created_at<=_to ORDER BY t.created_at DESC,t.id LIMIT 1000 OFFSET greatest(_offset,0);
END; $$;
REVOKE ALL ON FUNCTION public.pos_branch_transaction_history(uuid,timestamptz,timestamptz,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pos_branch_transaction_history(uuid,timestamptz,timestamptz,integer) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.pos_paid_app_history(_branch uuid,_from timestamptz,_to timestamptz,_offset integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF NOT public.pos_can_handle_branch(_branch) THEN RAISE EXCEPTION 'Cabang tidak diizinkan'; END IF;
 SELECT coalesce(jsonb_agg(x.payload),'[]'::jsonb) INTO result FROM (
 SELECT jsonb_build_object('id',o.id,'status',o.status,'order_type',o.order_type,'created_at',o.created_at,'total_price',o.total_price,'discount_amount',o.discount_amount,'delivery_fee',o.delivery_fee,'payment_method',o.payment_method,'customer_name',cu.name,'customer_phone',cu.phone,'table_number',o.table_number,'transaction_number',public.app_order_number(o.id,o.created_at,o.order_type),'items',coalesce((SELECT jsonb_agg(jsonb_build_object('id',i.id,'product_id',i.product_id,'name',p.name,'code',p.code,'category',p.category,'qty',i.quantity,'price',i.price,'options',i.custom_options)) FROM public.customer_order_items i LEFT JOIN public.products p ON p.id=i.product_id AND p.tenant_id=o.tenant_id WHERE i.order_id=o.id),'[]'::jsonb)) AS payload
 FROM public.customer_orders o JOIN public.branches b ON b.id=o.outlet_id AND b.tenant_id=o.tenant_id LEFT JOIN public.customer_users cu ON cu.id=o.user_id AND cu.tenant_id=o.tenant_id
 WHERE o.outlet_id=_branch AND o.order_type IN ('outlet_pickup','outlet_delivery') AND o.status IN ('pending','accepted','confirmed','preparing','ready','on_delivery','delivered','completed') AND o.payment_method IN ('doku','voucher','mayar','qris','cash','transfer') AND o.created_at>=_from AND o.created_at<=_to
 AND NOT EXISTS(SELECT 1 FROM public.pos_transactions t WHERE t.external_order_id='APP-'||o.id::text AND t.tenant_id=o.tenant_id)
 ORDER BY o.created_at DESC,o.id LIMIT 1000 OFFSET greatest(_offset,0)
 ) x;
 RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.pos_paid_app_history(uuid,timestamptz,timestamptz,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pos_paid_app_history(uuid,timestamptz,timestamptz,integer) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.pos_history_items(_tx uuid) RETURNS SETOF public.pos_transaction_items LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.pos_transactions t JOIN public.branches b ON b.id=t.branch_id AND b.tenant_id=t.tenant_id WHERE t.id=_tx AND public.pos_can_handle_branch(b.id)) THEN RAISE EXCEPTION 'Transaksi tidak diizinkan'; END IF;
 RETURN QUERY SELECT i.* FROM public.pos_transaction_items i WHERE i.transaction_id=_tx ORDER BY i.created_at,i.id;
END; $$;
REVOKE ALL ON FUNCTION public.pos_history_items(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pos_history_items(uuid) TO authenticated,service_role;