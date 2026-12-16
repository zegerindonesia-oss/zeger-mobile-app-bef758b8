CREATE OR REPLACE FUNCTION public.report_can_view_branch(_branch uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
SELECT public.pos_can_handle_branch(_branch) OR (auth.uid() IS NOT NULL AND EXISTS (
  SELECT 1 FROM public.branches b
  JOIN public.user_roles r ON r.tenant_id=b.tenant_id AND r.user_id=auth.uid()
  JOIN public.profiles p ON p.user_id=r.user_id AND p.is_active
  WHERE b.id=_branch AND r.role::text='sb_report' AND COALESCE(r.branch_id,p.branch_id)=b.id));
$$;
REVOKE ALL ON FUNCTION public.report_can_view_branch(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_can_view_branch(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.pos_paid_app_history(_branch uuid, _from timestamp with time zone, _to timestamp with time zone, _offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE result jsonb; handler boolean := public.pos_can_handle_branch(_branch);
BEGIN
 -- Read-only partner report roles may view their own outlet, without customer phone numbers.
 IF NOT handler AND NOT public.report_can_view_branch(_branch) THEN RAISE EXCEPTION 'Cabang tidak diizinkan'; END IF;
 SELECT coalesce(jsonb_agg(x.payload),'[]'::jsonb) INTO result FROM (
 SELECT jsonb_build_object('id',o.id,'status',o.status,'order_type',o.order_type,'created_at',o.created_at,'total_price',o.total_price,'discount_amount',o.discount_amount,'delivery_fee',o.delivery_fee,'payment_method',o.payment_method,'customer_name',cu.name,'customer_phone',CASE WHEN handler THEN cu.phone END,'table_number',o.table_number,'transaction_number',public.app_order_number(o.id,o.created_at,o.order_type),'items',coalesce((SELECT jsonb_agg(jsonb_build_object('id',i.id,'product_id',i.product_id,'name',p.name,'code',p.code,'category',p.category,'qty',i.quantity,'price',i.price,'options',i.custom_options)) FROM public.customer_order_items i LEFT JOIN public.products p ON p.id=i.product_id AND p.tenant_id=o.tenant_id WHERE i.order_id=o.id),'[]'::jsonb)) AS payload
 FROM public.customer_orders o JOIN public.branches b ON b.id=o.outlet_id AND b.tenant_id=o.tenant_id LEFT JOIN public.customer_users cu ON cu.id=o.user_id AND cu.tenant_id=o.tenant_id
 WHERE o.outlet_id=_branch AND o.order_type IN ('outlet_pickup','outlet_delivery') AND o.status IN ('pending','accepted','confirmed','preparing','ready','on_delivery','delivered','completed') AND o.payment_method IN ('doku','voucher','mayar','qris','cash','transfer') AND o.created_at>=_from AND o.created_at<=_to
 AND NOT EXISTS(SELECT 1 FROM public.pos_transactions t WHERE t.external_order_id='APP-'||o.id::text AND t.tenant_id=o.tenant_id)
 ORDER BY o.created_at DESC,o.id LIMIT 1000 OFFSET greatest(_offset,0)
 ) x;
 RETURN result;
END; $function$;

-- Regression: the Bluru partner opens every source of her outlet's statement, and no other outlet.
DO $$
DECLARE n integer; total numeric; denied boolean := false;
BEGIN
  PERFORM set_config('request.jwt.claim.sub','69904fca-02d0-4651-9fb3-17b33fab34a9',true);
  PERFORM set_config('request.jwt.claims','{"sub":"69904fca-02d0-4651-9fb3-17b33fab34a9","role":"authenticated"}',true);
  PERFORM public.pos_paid_app_history('0ae48c18-8f2a-4efb-827f-828cdb3d4107','2026-11-01T00:00:00+07:00','2026-11-30T23:59:59+07:00',0);
  SELECT sum(amount) INTO total FROM public.pos_profit_loss_expenses('0ae48c18-8f2a-4efb-827f-828cdb3d4107','2026-11-01T00:00:00+07:00','2026-11-30T23:59:59+07:00') WHERE movement_type='out';
  IF total IS NULL THEN RAISE EXCEPTION 'Partner Bluru expenses were not readable'; END IF;
  IF public.pos_can_handle_branch('0ae48c18-8f2a-4efb-827f-828cdb3d4107') THEN RAISE EXCEPTION 'Partner must not gain POS handling rights'; END IF;
  BEGIN
    PERFORM public.pos_paid_app_history('485c5e77-9c30-4429-ba16-90b92d3a5124','2026-11-01T00:00:00+07:00','2026-11-30T23:59:59+07:00',0);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'Cabang tidak diizinkan' THEN denied := true; ELSE RAISE; END IF;
  END;
  IF NOT denied THEN RAISE EXCEPTION 'Partner could read another outlet'; END IF;
END $$;