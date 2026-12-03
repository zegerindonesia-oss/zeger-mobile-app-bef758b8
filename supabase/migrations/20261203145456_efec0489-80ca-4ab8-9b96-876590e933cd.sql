CREATE OR REPLACE FUNCTION public.claim_welcome_points()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m record; cfg jsonb; pts integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  SELECT * INTO m FROM customer_users WHERE user_id = auth.uid() LIMIT 1 FOR UPDATE;
  IF NOT FOUND THEN RETURN 0; END IF;
  IF EXISTS (SELECT 1 FROM customer_points_history WHERE user_id = m.id AND source = 'welcome') THEN RETURN 0; END IF;
  IF coalesce(trim(m.name),'') IN ('','Member','Customer') OR m.birthday IS NULL OR coalesce(m.gender,'') = '' THEN
    RAISE EXCEPTION 'profil belum lengkap';
  END IF;
  SELECT setting_value INTO cfg FROM app_settings WHERE setting_key = 'welcome.points' AND is_active = true LIMIT 1;
  IF cfg IS NULL OR NOT coalesce((cfg->>'enabled')::boolean, false) THEN RETURN 0; END IF;
  pts := greatest(0, coalesce((cfg->>'points')::int, 0));
  IF pts <= 0 THEN RETURN 0; END IF;
  INSERT INTO customer_points_history (user_id, change, description, source, reference_id, status)
  VALUES (m.id, pts, 'Poin selamat datang (profil lengkap)', 'welcome', m.id::text, 'earned');
  UPDATE customer_users SET points = coalesce(points,0) + pts WHERE id = m.id;
  RETURN pts;
END $$;
REVOKE EXECUTE ON FUNCTION public.claim_welcome_points() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_welcome_points() TO authenticated;

INSERT INTO public.app_settings (setting_key, setting_value, setting_type, is_active, description)
SELECT 'welcome.points', '{"enabled": true, "points": 10}'::jsonb, 'customer_app', true, 'Poin selamat datang saat profil lengkap'
WHERE NOT EXISTS (SELECT 1 FROM public.app_settings WHERE setting_key = 'welcome.points');