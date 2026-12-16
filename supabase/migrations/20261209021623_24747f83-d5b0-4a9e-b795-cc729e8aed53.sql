REVOKE ALL ON FUNCTION public.report_can_view_branch(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.report_can_view_branch(uuid) TO service_role;

DO $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub','69904fca-02d0-4651-9fb3-17b33fab34a9',true);
  PERFORM set_config('request.jwt.claims','{"sub":"69904fca-02d0-4651-9fb3-17b33fab34a9","role":"authenticated"}',true);
  PERFORM public.pos_paid_app_history('0ae48c18-8f2a-4efb-827f-828cdb3d4107','2026-11-01T00:00:00+07:00','2026-11-30T23:59:59+07:00',0);
END $$;