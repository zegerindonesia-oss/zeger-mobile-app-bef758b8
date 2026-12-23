-- 1. Strip leading "Kak " / "Kak. " / "Kak, " prefix from existing customer_users and customers
UPDATE public.customer_users
SET name = trim(regexp_replace(name, '^\s*kak(\.|,)?\s+', '', 'i')),
    updated_at = now()
WHERE name ~* '^\s*kak(\.|,)?\s+'
  AND length(trim(regexp_replace(name, '^\s*kak(\.|,)?\s+', '', 'i'))) > 0;

UPDATE public.customers
SET name = trim(regexp_replace(name, '^\s*kak(\.|,)?\s+', '', 'i'))
WHERE name ~* '^\s*kak(\.|,)?\s+'
  AND length(trim(regexp_replace(name, '^\s*kak(\.|,)?\s+', '', 'i'))) > 0;

-- 2. Update crm_upsert_customer so any future customer save/import also strips leading "Kak "
CREATE OR REPLACE FUNCTION public.crm_upsert_customer(_id uuid, _data jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  p text;
  rid uuid;
  tid uuid := public.current_tenant_id();
  clean_name text;
BEGIN
  IF NOT public.crm_can_access() OR tid IS NULL THEN RAISE EXCEPTION 'forbidden'; END IF;
  p := regexp_replace(coalesce(_data->>'phone',''), '\D', '', 'g');
  IF p LIKE '0%' THEN p := '62' || substr(p, 2); END IF;
  clean_name := nullif(trim(regexp_replace(coalesce(_data->>'name',''), '^\s*kak(\.|,)?\s+', '', 'i')), '');

  IF _id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM customer_users WHERE id = _id AND tenant_id = tid) THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _id IS NULL AND length(p) >= 9 THEN
    SELECT id INTO _id FROM customer_users WHERE tenant_id = tid AND phone IN (p, '0'||substr(p,3), '+'||p) LIMIT 1;
  END IF;
  IF _id IS NULL THEN
    INSERT INTO customer_users(name, phone, email, address, birthday, gender, notes, branch_id, role, member_code, registered_by, registered_by_name, source_channel, tenant_id)
    VALUES (coalesce(clean_name,'Member'), nullif(p,''), nullif(_data->>'email',''), nullif(_data->>'address',''),
      nullif(_data->>'birthday','')::date, nullif(_data->>'gender',''), nullif(_data->>'notes',''), nullif(_data->>'branch_id','')::uuid,
      'customer', CASE WHEN length(p)>=8 THEN 'ZM'||right(p,8) END, auth.uid(),
      (SELECT full_name FROM profiles WHERE user_id = auth.uid() LIMIT 1), coalesce(_data->>'source_channel','backoffice'), tid)
    RETURNING id INTO rid;
    RETURN rid;
  END IF;
  UPDATE customer_users SET
    name = coalesce(clean_name, name),
    phone = coalesce(nullif(p,''), phone),
    email = CASE WHEN _data ? 'email' THEN nullif(_data->>'email','') ELSE email END,
    address = CASE WHEN _data ? 'address' THEN nullif(_data->>'address','') ELSE address END,
    birthday = CASE WHEN _data ? 'birthday' THEN nullif(_data->>'birthday','')::date ELSE birthday END,
    gender = CASE WHEN _data ? 'gender' THEN nullif(_data->>'gender','') ELSE gender END,
    notes = CASE WHEN _data ? 'notes' THEN nullif(_data->>'notes','') ELSE notes END,
    branch_id = CASE WHEN _data ? 'branch_id' THEN nullif(_data->>'branch_id','')::uuid ELSE branch_id END,
    is_active = coalesce((_data->>'is_active')::boolean, is_active),
    updated_at = now()
  WHERE id = _id AND tenant_id = tid;
  RETURN _id;
END $function$;

-- 3. Check whether current tenant has an Owner PIN configured
CREATE OR REPLACE FUNCTION public.crm_has_owner_pin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.tenants t
    WHERE t.id = public.current_tenant_id()
      AND nullif(t.config->>'owner_pin_hash', '') IS NOT NULL
  ) OR EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.tenant_id = public.current_tenant_id()
      AND COALESCE(p.is_active, true)
      AND p.role::text IN ('ho_admin','ho_owner','1_HO_Admin','1_HO_Owner')
      AND p.pos_pin_hash IS NOT NULL
  )
$$;
REVOKE EXECUTE ON FUNCTION public.crm_has_owner_pin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crm_has_owner_pin() TO authenticated;

-- 4. Set or update Owner PIN for the current tenant (only HO Admin / Owner allowed)
CREATE OR REPLACE FUNCTION public.crm_set_owner_pin(_pin text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $function$
DECLARE
  tid uuid := public.current_tenant_id();
  is_owner boolean;
BEGIN
  IF auth.uid() IS NULL OR tid IS NULL THEN RAISE EXCEPTION 'Tidak diizinkan'; END IF;
  IF _pin !~ '^[0-9]{4,6}$' THEN RAISE EXCEPTION 'PIN Owner harus 4-6 digit angka'; END IF;
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = auth.uid()
      AND p.tenant_id = tid
      AND COALESCE(p.is_active, true)
      AND p.role::text IN ('ho_admin','ho_owner','1_HO_Admin','1_HO_Owner')
  ) INTO is_owner;
  IF NOT is_owner THEN RAISE EXCEPTION 'Hanya Owner / HO Admin yang dapat mengatur PIN Owner'; END IF;

  UPDATE public.tenants
  SET config = jsonb_set(coalesce(config, '{}'::jsonb), '{owner_pin_hash}', to_jsonb(crypt(_pin, gen_salt('bf'))))
  WHERE id = tid;

  RETURN true;
END $function$;
REVOKE EXECUTE ON FUNCTION public.crm_set_owner_pin(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crm_set_owner_pin(text) TO authenticated;

-- 5. Server-verified Owner PIN Point Adjustment (+ / -) with atomic audit log in customer_points_history
CREATE OR REPLACE FUNCTION public.crm_adjust_customer_points(
  _customer_id uuid,
  _delta integer,
  _reason text,
  _pin text
)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $function$
DECLARE
  tid uuid := public.current_tenant_id();
  tenant_pin_hash text;
  pin_valid boolean := false;
  actor_name text;
  cur_points integer;
  new_points integer;
BEGIN
  IF NOT public.crm_can_access() OR tid IS NULL THEN RAISE EXCEPTION 'Tidak diizinkan'; END IF;
  IF _delta IS NULL OR _delta = 0 THEN RAISE EXCEPTION 'Jumlah adjustment poin tidak boleh 0'; END IF;
  IF length(trim(coalesce(_reason, ''))) < 2 THEN RAISE EXCEPTION 'Alasan adjustment wajib diisi'; END IF;
  IF coalesce(_pin, '') !~ '^[0-9]{4,6}$' THEN RAISE EXCEPTION 'PIN Owner harus 4-6 digit angka'; END IF;

  SELECT nullif(t.config->>'owner_pin_hash', '') INTO tenant_pin_hash FROM public.tenants t WHERE t.id = tid;
  IF tenant_pin_hash IS NOT NULL THEN
    pin_valid := (tenant_pin_hash = crypt(_pin, tenant_pin_hash));
  ELSE
    SELECT EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.tenant_id = tid
        AND COALESCE(p.is_active, true)
        AND p.role::text IN ('ho_admin','ho_owner','1_HO_Admin','1_HO_Owner')
        AND p.pos_pin_hash IS NOT NULL
        AND p.pos_pin_hash = crypt(_pin, p.pos_pin_hash)
    ) INTO pin_valid;
    IF NOT pin_valid AND NOT public.crm_has_owner_pin() THEN
      RAISE EXCEPTION 'PIN Owner belum diatur. Silakan atur PIN Owner terlebih dahulu.';
    END IF;
  END IF;

  IF NOT pin_valid THEN
    RAISE EXCEPTION 'PIN Owner salah';
  END IF;

  SELECT coalesce(points, 0) INTO cur_points
  FROM public.customer_users
  WHERE id = _customer_id AND tenant_id = tid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pelanggan tidak ditemukan';
  END IF;

  new_points := GREATEST(0, cur_points + _delta);

  UPDATE public.customer_users
  SET points = new_points,
      updated_at = now()
  WHERE id = _customer_id AND tenant_id = tid;

  SELECT coalesce(full_name, 'Owner') INTO actor_name FROM public.profiles WHERE user_id = auth.uid() LIMIT 1;

  INSERT INTO public.customer_points_history (user_id, change, description, source, status)
  VALUES (
    _customer_id,
    new_points - cur_points,
    '[Adjustment] ' || trim(_reason) || ' (oleh ' || coalesce(actor_name, 'Owner') || ')',
    'adjustment',
    CASE WHEN _delta > 0 THEN 'earned' ELSE 'redeemed' END
  );

  RETURN new_points;
END $function$;
REVOKE EXECUTE ON FUNCTION public.crm_adjust_customer_points(uuid, integer, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crm_adjust_customer_points(uuid, integer, text, text) TO authenticated;

