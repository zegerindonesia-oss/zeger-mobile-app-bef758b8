CREATE OR REPLACE FUNCTION public.pos_management_orders(_offset integer DEFAULT 0,_branch uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Login diperlukan'; END IF;
 SELECT coalesce(jsonb_agg(x.payload),'[]'::jsonb) INTO result FROM (
 SELECT to_jsonb(o)||jsonb_build_object('customer_users',jsonb_build_object('name',cu.name,'phone',cu.phone),'rider',CASE WHEN ru.id IS NULL THEN NULL ELSE jsonb_build_object('name',ru.name,'phone',ru.phone) END,'order_items',coalesce((SELECT jsonb_agg(jsonb_build_object('quantity',i.quantity,'product',jsonb_build_object('name',p.name))) FROM public.customer_order_items i LEFT JOIN public.products p ON p.id=i.product_id AND p.tenant_id=o.tenant_id WHERE i.order_id=o.id),'[]'::jsonb)) AS payload
 FROM public.customer_orders o LEFT JOIN public.customer_users cu ON cu.id=o.user_id AND cu.tenant_id=o.tenant_id LEFT JOIN public.customer_users ru ON ru.id=o.rider_id AND ru.tenant_id=o.tenant_id
 WHERE o.tenant_id=public.current_tenant_id() AND (_branch IS NULL OR o.outlet_id=_branch)
 AND (EXISTS(SELECT 1 FROM public.user_roles r JOIN public.profiles pr ON pr.user_id=r.user_id AND pr.is_active AND pr.tenant_id=r.tenant_id WHERE r.user_id=auth.uid() AND r.tenant_id=o.tenant_id AND r.role IN ('ho_admin','ho_owner','1_HO_Admin','1_HO_Owner')) OR public.pos_can_handle_order(o.id))
 ORDER BY o.created_at DESC,o.id LIMIT 1000 OFFSET greatest(_offset,0)) x;
 RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.pos_management_orders(integer,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pos_management_orders(integer,uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.staff_claim_courier_recovery(_order uuid,_courier text,_service text,_name text,_confirm_not_delivered boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE o public.customer_orders%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR NOT public.pos_can_handle_order(_order) THEN RAISE EXCEPTION 'Pesanan tidak diizinkan'; END IF;
 IF _confirm_not_delivered IS DISTINCT FROM true THEN RAISE EXCEPTION 'Konfirmasi pengiriman diperlukan'; END IF;
 IF _courier NOT IN ('grab','gojek') OR _courier IS NULL OR _service IS NULL OR _service NOT IN ('instant','same_day_instant','motor','instant_bike') THEN RAISE EXCEPTION 'Layanan kurir tidak valid'; END IF;
 SELECT * INTO o FROM public.customer_orders WHERE id=_order AND tenant_id=public.current_tenant_id() FOR UPDATE;
 IF o.id IS NULL THEN RAISE EXCEPTION 'Pesanan tidak diizinkan'; END IF;
 IF o.order_type<>'outlet_delivery' OR o.status NOT IN ('pending','accepted','confirmed','preparing','ready','completed') OR o.payment_method NOT IN ('doku','voucher') OR o.courier_order_id IS NOT NULL OR (o.courier_status IS NOT NULL AND o.courier_status NOT IN ('pending','booking_failed')) THEN RAISE EXCEPTION 'Kurir sudah diproses atau pesanan tidak memenuhi syarat'; END IF;
 UPDATE public.customer_orders SET courier_code=_courier,courier_service_code=_service,courier_name=left(_name,200),courier_status='booking',courier_updated_at=now() WHERE id=_order RETURNING * INTO o;
 RETURN to_jsonb(o);
END; $$;
REVOKE ALL ON FUNCTION public.staff_claim_courier_recovery(uuid,text,text,text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.staff_claim_courier_recovery(uuid,text,text,text,boolean) TO authenticated;
COMMENT ON FUNCTION public.staff_claim_courier_recovery(uuid,text,text,text,boolean) IS 'Staff-only, tenant/branch-scoped atomic courier fallback; explicit non-delivery confirmation, no payment or order-status edits.';