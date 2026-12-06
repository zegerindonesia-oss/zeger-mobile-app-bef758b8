CREATE OR REPLACE FUNCTION public.get_customer_referral_config()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
 SELECT jsonb_build_object(
   'reward_points', COALESCE((SELECT setting_value FROM public.app_settings WHERE setting_key = 'referral.reward_points' AND setting_type = 'customer_app' AND is_active = true), '0'::jsonb),
   'code_prefix', COALESCE((SELECT setting_value FROM public.app_settings WHERE setting_key = 'referral.code_prefix' AND setting_type = 'customer_app' AND is_active = true), '"ZG-"'::jsonb)
 );
$$;
REVOKE ALL ON FUNCTION public.get_customer_referral_config() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_customer_referral_config() TO anon, authenticated, service_role;
COMMENT ON FUNCTION public.get_customer_referral_config() IS 'Display-only referral amount and prefix for legacy Zeger customer app; no private settings or customer rows.';