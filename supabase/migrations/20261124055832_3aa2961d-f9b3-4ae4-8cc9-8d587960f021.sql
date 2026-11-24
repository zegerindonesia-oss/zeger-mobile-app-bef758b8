DROP FUNCTION public.staff_claim_courier_recovery(uuid,text,text,text,boolean);
CREATE OR REPLACE FUNCTION public.staff_claim_courier_recovery(_order uuid,_courier text,_service text,_name text,_confirm_not_delivered boolean,_actor uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE o public.customer_orders%ROWTYPE;
BEGIN
 IF _confirm_not_delivered IS DISTINCT FROM true THEN RAISE EXCEPTION 'Konfirmasi pengiriman diperlukan'; END IF;
 IF _courier NOT IN ('grab','gojek') OR _courier IS NULL OR _service IS NULL OR _service NOT IN ('instant','same_day_instant','motor','instant_bike') THEN RAISE EXCEPTION 'Layanan kurir tidak valid'; END IF;
 SELECT * INTO o FROM public.customer_orders WHERE id=_order FOR UPDATE;
 IF o.id IS NULL OR NOT EXISTS(SELECT 1 FROM public.branches b JOIN public.user_roles r ON r.tenant_id=b.tenant_id JOIN public.profiles p ON p.user_id=r.user_id AND p.is_active AND p.tenant_id=r.tenant_id WHERE b.id=o.outlet_id AND b.tenant_id=o.tenant_id AND r.user_id=_actor AND (r.role IN ('ho_admin','ho_owner','1_HO_Admin','1_HO_Owner') OR (coalesce(r.branch_id,p.branch_id)=b.id AND r.role IN ('branch_manager','sb_branch_manager','bh_staff','bh_kasir','sb_kasir','2_Hub_Branch_Manager','2_Hub_Staff','2_Hub_Kasir','3_SB_Branch_Manager','3_SB_Staff','3_SB_Kasir')))) THEN RAISE EXCEPTION 'Pesanan tidak diizinkan'; END IF;
 IF o.order_type<>'outlet_delivery' OR o.status NOT IN ('pending','accepted','confirmed','preparing','ready','completed') OR o.payment_method NOT IN ('doku','voucher') OR o.courier_order_id IS NOT NULL OR (o.courier_status IS NOT NULL AND o.courier_status NOT IN ('pending','booking_failed')) THEN RAISE EXCEPTION 'Kurir sudah diproses atau pesanan tidak memenuhi syarat'; END IF;
 UPDATE public.customer_orders SET courier_code=_courier,courier_service_code=_service,courier_name=left(_name,200),courier_status='booking',courier_updated_at=now() WHERE id=_order RETURNING * INTO o;
 RETURN to_jsonb(o);
END; $$;
REVOKE ALL ON FUNCTION public.staff_claim_courier_recovery(uuid,text,text,text,boolean,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.staff_claim_courier_recovery(uuid,text,text,text,boolean,uuid) TO service_role;
COMMENT ON FUNCTION public.staff_claim_courier_recovery(uuid,text,text,text,boolean,uuid) IS 'Service-only atomic courier recovery; actor is verified by edge auth and checked against protected tenant/branch roles.';