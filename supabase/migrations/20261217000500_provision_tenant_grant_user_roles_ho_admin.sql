-- 1. Backfill user_roles for all existing non-platform tenant owners so they can manage staff & POS cashiers via manage-staff-auth
INSERT INTO public.user_roles (user_id, role, tenant_id, branch_id)
SELECT
  t.owner_user_id,
  'ho_admin',
  t.id,
  (SELECT b.id FROM public.branches b WHERE b.tenant_id = t.id ORDER BY b.created_at LIMIT 1)
FROM public.tenants t
WHERE t.owner_user_id IS NOT NULL
  AND t.is_platform_owner = false
ON CONFLICT (user_id) DO UPDATE
  SET role = 'ho_admin',
      tenant_id = EXCLUDED.tenant_id,
      branch_id = coalesce(EXCLUDED.branch_id, public.user_roles.branch_id);

-- 2. Update provision_tenant so every future SaaS tenant owner also gets user_roles ('ho_admin') scoped to their tenant
CREATE OR REPLACE FUNCTION public.provision_tenant(
  _company_name text, _business_type text, _plan text, _modules text[],
  _outlet_name text, _city text, _phone text, _menu_template text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  _tid uuid; _slug text; _pfx text; _bid uuid;
  _menu jsonb; _p text; _trial_plan text; _full_name text;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  IF length(trim(coalesce(_company_name,''))) < 2 OR length(_company_name) > 120 THEN RAISE EXCEPTION 'invalid company name'; END IF;

  SELECT coalesce(nullif(trim(raw_user_meta_data->>'full_name'), ''), nullif(trim(raw_user_meta_data->>'name'), ''), trim(_company_name))
  INTO _full_name
  FROM auth.users WHERE id = _uid;

  SELECT t.id INTO _tid FROM tenants t WHERE t.owner_user_id = _uid AND NOT t.is_platform_owner LIMIT 1;
  IF _tid IS NOT NULL THEN
    SELECT b.id INTO _bid FROM branches b WHERE b.tenant_id = _tid ORDER BY b.created_at LIMIT 1;
    IF EXISTS (SELECT 1 FROM profiles WHERE user_id = _uid) THEN
      UPDATE profiles
      SET tenant_id = _tid,
          branch_id = coalesce(branch_id, _bid),
          role = 'ho_admin'::user_role,
          full_name = coalesce(nullif(trim(_full_name), ''), full_name),
          phone = coalesce(nullif(trim(_phone), ''), phone),
          app_access_type = 'web_backoffice',
          is_active = true
      WHERE user_id = _uid;
    ELSE
      INSERT INTO profiles (user_id, full_name, phone, role, branch_id, tenant_id, app_access_type, is_active)
      VALUES (_uid, coalesce(_full_name, trim(_company_name)), _phone, 'ho_admin'::user_role, _bid, _tid, 'web_backoffice', true);
    END IF;

    INSERT INTO user_roles (user_id, role, tenant_id, branch_id)
    VALUES (_uid, 'ho_admin', _tid, _bid)
    ON CONFLICT (user_id) DO UPDATE
      SET role = 'ho_admin',
          tenant_id = EXCLUDED.tenant_id,
          branch_id = coalesce(EXCLUDED.branch_id, user_roles.branch_id);

    RETURN _tid;
  END IF;

  _p := CASE _plan WHEN 'starter' THEN 'sme' WHEN 'pro' THEN 'mid_market' ELSE _plan END;
  IF _p NOT IN ('free','sme','mid_market','enterprise') THEN _p := 'mid_market'; END IF;
  _trial_plan := CASE WHEN _p = 'enterprise' THEN 'enterprise' ELSE 'mid_market' END;

  _slug := trim(both '-' from regexp_replace(lower(_company_name), '[^a-z0-9]+', '-', 'g'));
  IF _slug = '' THEN _slug := 'brand'; END IF;
  _slug := _slug || '-' || substr(replace(gen_random_uuid()::text,'-',''),1,5);
  _pfx := upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));

  INSERT INTO tenants (slug, name, business_type, plan, subscription_status, trial_ends_at, modules, owner_user_id, config)
  VALUES (_slug, trim(_company_name), coalesce(_business_type,'coffee_shop'), _trial_plan,
    'trial', now() + interval '7 days', public.plan_modules(_trial_plan),
    _uid, jsonb_build_object('phone', _phone, 'city', _city, 'chosen_plan', _p))
  RETURNING id INTO _tid;

  INSERT INTO tenant_users (tenant_id, user_id, role_code)
  VALUES (_tid, _uid, 'owner')
  ON CONFLICT (tenant_id, user_id) DO NOTHING;

  INSERT INTO branches (name, code, address, phone, is_active, tenant_id)
  VALUES (coalesce(nullif(trim(_outlet_name),''), trim(_company_name)), 'T' || _pfx || '-01', _city, _phone, true, _tid)
  RETURNING id INTO _bid;

  IF EXISTS (SELECT 1 FROM profiles WHERE user_id = _uid) THEN
    UPDATE profiles
    SET tenant_id = _tid,
        branch_id = _bid,
        role = 'ho_admin'::user_role,
        full_name = coalesce(nullif(trim(_full_name), ''), full_name),
        phone = coalesce(nullif(trim(_phone), ''), phone),
        app_access_type = 'web_backoffice',
        is_active = true
    WHERE user_id = _uid;
  ELSE
    INSERT INTO profiles (user_id, full_name, phone, role, branch_id, tenant_id, app_access_type, is_active)
    VALUES (_uid, coalesce(_full_name, trim(_company_name)), _phone, 'ho_admin'::user_role, _bid, _tid, 'web_backoffice', true);
  END IF;

  INSERT INTO user_roles (user_id, role, tenant_id, branch_id)
  VALUES (_uid, 'ho_admin', _tid, _bid)
  ON CONFLICT (user_id) DO UPDATE
    SET role = 'ho_admin',
        tenant_id = EXCLUDED.tenant_id,
        branch_id = coalesce(EXCLUDED.branch_id, user_roles.branch_id);

  _menu := CASE _menu_template
    WHEN 'coffee' THEN '[["Espresso","Coffee",18000],["Americano","Coffee",22000],["Cafe Latte","Coffee",28000],["Kopi Susu Aren","Coffee",25000],["Matcha Latte","Non-Coffee",30000],["Chocolate","Non-Coffee",27000],["Croissant","Snack",22000],["French Fries","Snack",20000]]'
    WHEN 'resto' THEN '[["Nasi Goreng Spesial","Makanan",35000],["Mie Goreng","Makanan",32000],["Ayam Bakar","Makanan",40000],["Sop Buntut","Makanan",65000],["Es Teh Manis","Minuman",8000],["Jus Jeruk","Minuman",18000],["Pisang Goreng","Dessert",15000],["Es Campur","Dessert",20000]]'
    WHEN 'bakery' THEN '[["Roti Tawar","Roti",18000],["Roti Sobek Coklat","Roti",22000],["Croissant Butter","Pastry",20000],["Danish Keju","Pastry",20000],["Brownies","Cake",30000],["Cheesecake Slice","Cake",35000],["Kopi Hitam","Minuman",15000],["Teh Susu","Minuman",15000]]'
    ELSE '[]' END::jsonb;

  INSERT INTO products (name, code, category, price, is_active, tenant_id)
  SELECT e->>0, 'T' || _pfx || '-' || lpad(ord::text, 3, '0'), e->>1, (e->>2)::numeric, true, _tid
  FROM jsonb_array_elements(_menu) WITH ORDINALITY AS x(e, ord);

  RETURN _tid;
END $$;
