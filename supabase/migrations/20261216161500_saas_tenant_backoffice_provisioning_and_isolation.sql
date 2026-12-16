-- 1. Restrict is_platform_admin to only admins belonging to a platform owner tenant (Zeger Coffee)
CREATE OR REPLACE FUNCTION public.is_platform_admin(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.tenants t ON t.id = p.tenant_id
    WHERE p.user_id = _uid
      AND COALESCE(p.is_active, true)
      AND t.is_platform_owner = true
      AND p.role::text IN ('ho_admin','ho_owner','1_HO_Admin','1_HO_Owner')
  )
$$;

-- 2. Update provision_tenant to also create/update the owner's profile as ho_admin scoped to their new tenant & first branch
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

-- 3. Backfill existing provisioned non-platform tenant owners so their profiles become ho_admin in their own tenant
UPDATE public.profiles p
SET tenant_id = t.id,
    role = 'ho_admin'::user_role,
    branch_id = coalesce(
      (SELECT b.id FROM public.branches b WHERE b.tenant_id = t.id ORDER BY b.created_at LIMIT 1),
      p.branch_id
    ),
    app_access_type = 'web_backoffice',
    is_active = true
FROM public.tenants t
WHERE t.owner_user_id = p.user_id
  AND t.is_platform_owner = false
  AND (p.tenant_id <> t.id OR p.role::text = 'customer');

INSERT INTO public.profiles (user_id, full_name, phone, role, branch_id, tenant_id, app_access_type, is_active)
SELECT
  t.owner_user_id,
  coalesce(nullif(trim(u.raw_user_meta_data->>'full_name'), ''), t.name),
  t.config->>'phone',
  'ho_admin'::user_role,
  (SELECT b.id FROM public.branches b WHERE b.tenant_id = t.id ORDER BY b.created_at LIMIT 1),
  t.id,
  'web_backoffice',
  true
FROM public.tenants t
LEFT JOIN auth.users u ON u.id = t.owner_user_id
WHERE t.owner_user_id IS NOT NULL
  AND t.is_platform_owner = false
  AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = t.owner_user_id);

-- 4. Auto-assign current_tenant_id() on INSERT when tenant_id is omitted
CREATE OR REPLACE FUNCTION public.assign_current_tenant_id()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _cur uuid;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    _cur := public.current_tenant_id();
    IF NEW.tenant_id IS NULL OR NEW.tenant_id = '00000000-0000-0000-0000-000000000001'::uuid THEN
      NEW.tenant_id := _cur;
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- 5. Auto-sync newly created staff profiles into tenant_users
CREATE OR REPLACE FUNCTION public.sync_profile_to_tenant_users()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.user_id IS NOT NULL AND NEW.tenant_id IS NOT NULL AND NEW.tenant_id <> '00000000-0000-0000-0000-000000000001'::uuid THEN
    INSERT INTO public.tenant_users (tenant_id, user_id, role_code, is_active)
    VALUES (NEW.tenant_id, NEW.user_id, coalesce(NEW.role::text, 'staff'), coalesce(NEW.is_active, true))
    ON CONFLICT (tenant_id, user_id) DO UPDATE
      SET role_code = EXCLUDED.role_code,
          is_active = EXCLUDED.is_active;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_sync_profile_to_tenant_users ON public.profiles;
CREATE TRIGGER trg_sync_profile_to_tenant_users
  AFTER INSERT OR UPDATE OF tenant_id, role, is_active ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.sync_profile_to_tenant_users();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'branches','profiles','products','transactions','pos_transactions','customer_orders',
    'customer_users','customers','inventory','stock_movements','raw_materials','pos_tables',
    'pos_promotions','pos_bundles','pos_vouchers','loyalty_rewards','loyalty_tiers',
    'promo_banners','financial_transactions','daily_operational_expenses','operational_expenses',
    'shift_management','pos_shifts','pos_kds_tickets','purchases','purchase_orders',
    'sales_invoices','suppliers','business_customers','accounting_accounts','accounting_journals',
    'bank_statement_transactions','rider_stock_requests','supplier_item_aliases','menu_modifier_groups'
  ]
  LOOP
    IF to_regclass('public.'||t) IS NOT NULL AND EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = t AND column_name = 'tenant_id'
    ) THEN
      EXECUTE format('DROP TRIGGER IF EXISTS trg_assign_tenant_%I ON public.%I', t, t);
      EXECUTE format('CREATE TRIGGER trg_assign_tenant_%I BEFORE INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION public.assign_current_tenant_id()', t, t);
    END IF;
  END LOOP;
END $$;

-- 6. Enforce RESTRICTIVE tenant isolation on profiles (write) and remaining operational tables
DROP POLICY IF EXISTS "Staff profiles write stay within tenant" ON public.profiles;
CREATE POLICY "Staff profiles write stay within tenant" ON public.profiles
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (tenant_id = public.current_tenant_id() OR user_id = auth.uid());

DROP POLICY IF EXISTS "Staff profiles update stay within tenant" ON public.profiles;
CREATE POLICY "Staff profiles update stay within tenant" ON public.profiles
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (tenant_id = public.current_tenant_id() OR user_id = auth.uid())
  WITH CHECK (tenant_id = public.current_tenant_id() OR user_id = auth.uid());

DROP POLICY IF EXISTS "Staff profiles delete stay within tenant" ON public.profiles;
CREATE POLICY "Staff profiles delete stay within tenant" ON public.profiles
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (tenant_id = public.current_tenant_id());

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'raw_materials','pos_kds_tickets','pos_promotions','pos_bundles','pos_vouchers',
    'loyalty_rewards','loyalty_tiers','promo_banners','customers','daily_operational_expenses',
    'operational_expenses','financial_transactions','purchases','purchase_orders',
    'sales_invoices','suppliers','business_customers','accounting_accounts','accounting_journals',
    'bank_statement_transactions','shift_management','rider_stock_requests','supplier_item_aliases'
  ]
  LOOP
    IF to_regclass('public.'||t) IS NOT NULL AND EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = t AND column_name = 'tenant_id'
    ) THEN
      EXECUTE format('DROP POLICY IF EXISTS "Tenant isolation %s" ON public.%I', t, t);
      EXECUTE format(
        'CREATE POLICY "Tenant isolation %s" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (tenant_id = public.current_tenant_id()) WITH CHECK (tenant_id = public.current_tenant_id())',
        t, t
      );
    END IF;
  END LOOP;
END $$;

