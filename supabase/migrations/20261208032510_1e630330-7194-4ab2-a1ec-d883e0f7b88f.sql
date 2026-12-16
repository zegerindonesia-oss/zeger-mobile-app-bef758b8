CREATE OR REPLACE FUNCTION public.report_cashier_expenses(_from date, _to date, _branch_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(branch_id uuid, category text, amount numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r text := get_current_user_role()::text; wide boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  wide := coalesce(r IN ('ho_admin','ho_owner','finance','1_HO_Admin','1_HO_Owner','1_HO_Staff','ho_staff'),false);
  IF NOT wide AND (_branch_id IS NULL OR _branch_id IS DISTINCT FROM get_current_user_branch()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _from IS NULL OR _to IS NULL OR _from > _to THEN RAISE EXCEPTION 'invalid period'; END IF;
  RETURN QUERY
  SELECT c.branch_id, COALESCE(NULLIF(c.category,''),NULLIF(c.reason,''),'Lainnya'), sum(c.amount)::numeric
  FROM public.pos_cash_movements c
  JOIN public.branches b ON b.id=c.branch_id AND b.tenant_id=current_tenant_id()
  WHERE c.movement_type='out'
    AND (c.created_at AT TIME ZONE 'Asia/Jakarta')::date BETWEEN _from AND _to
    AND (_branch_id IS NULL OR c.branch_id=_branch_id)
  GROUP BY 1,2 HAVING sum(c.amount) <> 0;
END $function$;

REVOKE EXECUTE ON FUNCTION public.report_cashier_expenses(date,date,uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.report_cashier_expenses(date,date,uuid) TO authenticated, service_role;

DO $$
DECLARE total numeric; denied boolean := false;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', '', true);
  BEGIN
    PERFORM * FROM public.report_cashier_expenses('2026-11-01','2026-11-30',NULL);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'not authenticated' THEN denied := true; ELSE RAISE; END IF;
  END;
  IF NOT denied THEN RAISE EXCEPTION 'Anonymous cashier expense access was allowed'; END IF;
  PERFORM set_config('request.jwt.claim.sub','55942566-3662-482f-b714-2b185f8d0c57',true);
  SELECT sum(amount) INTO total FROM public.report_cashier_expenses('2026-11-01','2026-11-30','0ae48c18-8f2a-4efb-827f-828cdb3d4107');
  IF total IS DISTINCT FROM 206900::numeric THEN RAISE EXCEPTION 'Bluru cashier expenses expected 206900, got %',total; END IF;
  SELECT sum(amount) INTO total FROM public.report_cashier_expenses('2026-11-01','2026-11-30',NULL) WHERE branch_id='0ae48c18-8f2a-4efb-827f-828cdb3d4107';
  IF total IS DISTINCT FROM 206900::numeric THEN RAISE EXCEPTION 'Bluru consolidated cashier expenses expected 206900, got %',total; END IF;
  PERFORM set_config('request.jwt.claim.sub', '', true);
END $$;