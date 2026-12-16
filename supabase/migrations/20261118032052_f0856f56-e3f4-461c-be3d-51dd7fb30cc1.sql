CREATE OR REPLACE FUNCTION public.reset_customer_pin(_phone text, _pin text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,extensions,pg_temp AS $$
DECLARE d text := regexp_replace(coalesce(_phone,''),'\D','','g'); n int;
BEGIN
 IF d !~ '^[0-9]{8,15}$' THEN RAISE EXCEPTION 'Nomor HP tidak valid'; END IF;
 IF coalesce(_pin,'') !~ '^[0-9]{6}$' THEN RAISE EXCEPTION 'PIN harus 6 digit angka'; END IF;
 UPDATE auth.users SET encrypted_password = extensions.crypt(_pin, extensions.gen_salt('bf')), updated_at = now()
  WHERE lower(email) = d || '@member.zegercoffee.com';
 GET DIAGNOSTICS n = ROW_COUNT;
 RETURN n > 0;
END $$;
REVOKE ALL ON FUNCTION public.reset_customer_pin(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reset_customer_pin(text,text) TO anon, authenticated;