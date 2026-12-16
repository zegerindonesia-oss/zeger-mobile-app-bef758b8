-- Run through the migration tool; assertions roll back all temporary booking changes.
DO $$
DECLARE actor uuid; cashier uuid; branch uuid; member uuid; rows jsonb; tenant uuid;
        original public.customer_orders%ROWTYPE; recovered jsonb; denied boolean;
BEGIN
  SELECT r.user_id INTO actor FROM public.user_roles r JOIN public.profiles p ON p.user_id=r.user_id AND p.is_active WHERE r.role='ho_admin' AND r.tenant_id='00000000-0000-0000-0000-000000000001' LIMIT 1;
  IF actor IS NULL THEN RAISE EXCEPTION 'Test requires an active HO account'; END IF;
  PERFORM set_config('request.jwt.claim.sub',actor::text,true);
  rows := public.pos_management_orders(0,NULL);
  IF jsonb_array_length(rows)=0 THEN RAISE EXCEPTION 'HO must see business orders'; END IF;
  tenant := public.current_tenant_id();
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(rows) x WHERE (x->>'tenant_id')::uuid IS DISTINCT FROM tenant) THEN RAISE EXCEPTION 'HO cannot see another tenant'; END IF;
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(rows) x WHERE x->>'id'='a8f830d1-933d-45d9-9423-d36df0bb3934') THEN RAISE EXCEPTION 'Real paid legacy delivery must be visible'; END IF;
  SELECT r.user_id,coalesce(r.branch_id,p.branch_id) INTO cashier,branch FROM public.user_roles r JOIN public.profiles p ON p.user_id=r.user_id AND p.is_active WHERE r.role IN ('bh_kasir','sb_kasir') AND coalesce(r.branch_id,p.branch_id) IS NOT NULL LIMIT 1;
  IF cashier IS NOT NULL THEN
    PERFORM set_config('request.jwt.claim.sub',cashier::text,true);
    rows := public.pos_management_orders(0,NULL);
    IF EXISTS(SELECT 1 FROM jsonb_array_elements(rows) x WHERE (x->>'outlet_id')::uuid IS DISTINCT FROM branch) THEN RAISE EXCEPTION 'Cashier cannot see other branches'; END IF;
  END IF;
  SELECT c.user_id INTO member FROM public.customer_users c WHERE c.user_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=c.user_id AND r.role<>'customer') LIMIT 1;
  IF member IS NOT NULL THEN
    PERFORM set_config('request.jwt.claim.sub',member::text,true);
    IF jsonb_array_length(public.pos_management_orders(0,NULL))<>0 THEN RAISE EXCEPTION 'Customer cannot view management orders'; END IF;
  END IF;
  IF has_function_privilege('authenticated','public.staff_claim_courier_recovery(uuid,text,text,text,boolean,uuid)','EXECUTE') OR has_function_privilege('anon','public.staff_claim_courier_recovery(uuid,text,text,text,boolean,uuid)','EXECUTE') THEN RAISE EXCEPTION 'Browser must not execute service-only recovery'; END IF;
  SELECT * INTO original FROM public.customer_orders WHERE id='a8f830d1-933d-45d9-9423-d36df0bb3934';
  IF original.courier_order_id IS NULL AND original.courier_status IS NULL THEN
    BEGIN
      denied := false;
      BEGIN
        PERFORM public.staff_claim_courier_recovery(original.id,'grab','instant','Test',false,actor);
      EXCEPTION WHEN OTHERS THEN denied := true; END;
      IF NOT denied THEN RAISE EXCEPTION 'Non-delivery confirmation required'; END IF;
      denied := false;
      BEGIN
        PERFORM public.staff_claim_courier_recovery(original.id,'grab','instant','Test',true,gen_random_uuid());
      EXCEPTION WHEN OTHERS THEN denied := true; END;
      IF NOT denied THEN RAISE EXCEPTION 'Unauthorized actor must be rejected'; END IF;
      recovered := public.staff_claim_courier_recovery(original.id,'grab','instant','Test',true,actor);
      IF recovered->>'courier_status'<>'booking' OR recovered->>'status'<>original.status OR (recovered->>'total_price')::numeric<>original.total_price THEN RAISE EXCEPTION 'Claim must preserve payment and order status'; END IF;
      denied := false;
      BEGIN
        PERFORM public.staff_claim_courier_recovery(original.id,'gojek','instant','Test',true,actor);
      EXCEPTION WHEN OTHERS THEN denied := true; END;
      IF NOT denied THEN RAISE EXCEPTION 'Second claim must not create another driver'; END IF;
      RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Rollback test booking';
    EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
  END IF;
  PERFORM set_config('request.jwt.claim.sub','',true);
END $$;