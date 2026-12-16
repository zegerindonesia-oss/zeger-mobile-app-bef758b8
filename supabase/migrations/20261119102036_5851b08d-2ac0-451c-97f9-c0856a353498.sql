
-- ===== Stock approvals / alerts: require an authorised caller =====
CREATE OR REPLACE FUNCTION public.can_approve_stock(_branch uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_ho_user() OR EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.user_id = auth.uid() AND p.is_active = true
      AND p.role::text IN ('branch_manager','2_Hub_Branch_Manager','sb_branch_manager','3_SB_Branch_Manager')
      AND (_branch IS NULL OR p.branch_id = _branch))
$$;
REVOKE EXECUTE ON FUNCTION public.can_approve_stock(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_approve_stock(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.approve_stock_opname(opname_uuid uuid, approver_uuid uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE opname_rec RECORD; item_rec RECORD; me uuid;
BEGIN
  SELECT * INTO opname_rec FROM stock_opname WHERE id = opname_uuid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Stock opname not found'; END IF;
  IF NOT public.can_approve_stock(opname_rec.branch_id) THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT id INTO me FROM profiles WHERE user_id = auth.uid() LIMIT 1;
  IF approver_uuid IS DISTINCT FROM auth.uid() AND approver_uuid IS DISTINCT FROM me THEN RAISE EXCEPTION 'Approver must be the signed-in user'; END IF;
  IF opname_rec.status != 'submitted' THEN RAISE EXCEPTION 'Only submitted opname can be approved'; END IF;
  UPDATE stock_opname SET status = 'approved', approved_by = approver_uuid, approved_at = now() WHERE id = opname_uuid;
  FOR item_rec IN SELECT * FROM stock_opname_items WHERE opname_id = opname_uuid AND variance_qty != 0 LOOP
    INSERT INTO stock_movements (product_id, branch_id, rider_id, movement_type, quantity, reference_type, reference_id, notes, status, created_by)
    VALUES (item_rec.product_id, opname_rec.branch_id, opname_rec.rider_id, 'adjustment', item_rec.variance_qty, 'stock_opname', opname_uuid,
      'Stock adjustment from opname: ' || opname_rec.opname_number, 'completed', approver_uuid);
    IF opname_rec.rider_id IS NOT NULL THEN
      UPDATE inventory SET stock_quantity = stock_quantity + item_rec.variance_qty WHERE product_id = item_rec.product_id AND rider_id = opname_rec.rider_id;
    ELSE
      UPDATE inventory SET stock_quantity = stock_quantity + item_rec.variance_qty WHERE product_id = item_rec.product_id AND branch_id = opname_rec.branch_id AND rider_id IS NULL;
    END IF;
  END LOOP;
  RETURN TRUE;
END; $function$;

CREATE OR REPLACE FUNCTION public.approve_stock_adjustment(movement_uuid uuid, approver_uuid uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE movement_rec RECORD; me uuid;
BEGIN
  SELECT * INTO movement_rec FROM stock_movements WHERE id = movement_uuid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Stock movement not found'; END IF;
  IF NOT public.can_approve_stock(movement_rec.branch_id) THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT id INTO me FROM profiles WHERE user_id = auth.uid() LIMIT 1;
  IF approver_uuid IS DISTINCT FROM auth.uid() AND approver_uuid IS DISTINCT FROM me THEN RAISE EXCEPTION 'Approver must be the signed-in user'; END IF;
  IF movement_rec.status != 'pending' THEN RAISE EXCEPTION 'Only pending movements can be approved'; END IF;
  UPDATE stock_movements SET status = 'completed', approved_by = approver_uuid, approved_at = now() WHERE id = movement_uuid;
  IF movement_rec.movement_type = 'adjustment' THEN
    IF movement_rec.rider_id IS NOT NULL THEN
      UPDATE inventory SET stock_quantity = stock_quantity + movement_rec.quantity WHERE product_id = movement_rec.product_id AND rider_id = movement_rec.rider_id;
    ELSE
      UPDATE inventory SET stock_quantity = stock_quantity + movement_rec.quantity WHERE product_id = movement_rec.product_id AND branch_id = movement_rec.branch_id AND rider_id IS NULL;
    END IF;
  ELSIF movement_rec.movement_type = 'return' THEN
    UPDATE inventory SET stock_quantity = stock_quantity - movement_rec.quantity WHERE product_id = movement_rec.product_id AND rider_id = movement_rec.rider_id;
    UPDATE inventory SET stock_quantity = stock_quantity + movement_rec.quantity WHERE product_id = movement_rec.product_id AND branch_id = movement_rec.branch_id AND rider_id IS NULL;
  END IF;
  RETURN TRUE;
END; $function$;

CREATE OR REPLACE FUNCTION public.acknowledge_stock_alert(alert_uuid uuid, user_uuid uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE me uuid; br uuid;
BEGIN
  SELECT branch_id INTO br FROM stock_alerts WHERE id = alert_uuid;
  IF NOT public.can_approve_stock(br) THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT id INTO me FROM profiles WHERE user_id = auth.uid() LIMIT 1;
  IF user_uuid IS DISTINCT FROM auth.uid() AND user_uuid IS DISTINCT FROM me THEN RAISE EXCEPTION 'User must be the signed-in user'; END IF;
  UPDATE stock_alerts SET is_acknowledged = true, acknowledged_by = user_uuid, acknowledged_at = now()
  WHERE id = alert_uuid AND is_acknowledged = false;
  RETURN FOUND;
END; $function$;

-- ===== Rider stock: only the rider themselves or their managers =====
CREATE OR REPLACE FUNCTION public.can_manage_rider_stock(_rider uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = _rider AND p.user_id = auth.uid())
    OR public.is_ho_user()
    OR EXISTS (SELECT 1 FROM public.profiles me JOIN public.profiles r ON r.id = _rider
               WHERE me.user_id = auth.uid() AND me.is_active = true
                 AND me.role::text IN ('branch_manager','2_Hub_Branch_Manager','sb_branch_manager','3_SB_Branch_Manager','bh_staff','2_Hub_Staff')
                 AND me.branch_id = r.branch_id)
$$;
REVOKE EXECUTE ON FUNCTION public.can_manage_rider_stock(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_rider_stock(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.decrement_rider_stock(p_rider_id uuid, p_product_id uuid, p_quantity integer)
RETURNS TABLE(id uuid, stock_quantity integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE v_current_stock INTEGER;
BEGIN
  IF NOT public.can_manage_rider_stock(p_rider_id) THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF p_quantity IS NULL OR p_quantity <= 0 THEN RAISE EXCEPTION 'Invalid quantity'; END IF;
  SELECT inventory.stock_quantity INTO v_current_stock FROM inventory
  WHERE inventory.rider_id = p_rider_id AND inventory.product_id = p_product_id FOR UPDATE;
  IF v_current_stock IS NULL THEN RAISE EXCEPTION 'Inventory not found for rider % and product %', p_rider_id, p_product_id; END IF;
  IF v_current_stock < p_quantity THEN RAISE EXCEPTION 'Insufficient stock. Available: %, Requested: %', v_current_stock, p_quantity; END IF;
  RETURN QUERY UPDATE inventory SET stock_quantity = v_current_stock - p_quantity, last_updated = NOW()
  WHERE inventory.rider_id = p_rider_id AND inventory.product_id = p_product_id
  RETURNING inventory.id, inventory.stock_quantity;
END; $function$;

CREATE OR REPLACE FUNCTION public.confirm_rider_stock_receipt(_movement_ids uuid[])
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE m record; inv_id uuid; cnt integer := 0;
BEGIN
  FOR m IN SELECT * FROM public.stock_movements
    WHERE id = ANY(_movement_ids) AND movement_type = 'transfer' AND rider_id IS NOT NULL AND COALESCE(status, '') <> 'received'
    FOR UPDATE
  LOOP
    -- Only the receiving rider (or their managers) may confirm
    IF NOT public.can_manage_rider_stock(m.rider_id) THEN CONTINUE; END IF;
    UPDATE public.stock_movements SET status = 'received', actual_delivery_date = now(),
      notes = COALESCE(notes, 'Stok diterima dan dikonfirmasi oleh rider') WHERE id = m.id;
    SELECT id INTO inv_id FROM public.inventory WHERE rider_id = m.rider_id AND product_id = m.product_id ORDER BY last_updated DESC NULLS LAST LIMIT 1;
    IF inv_id IS NOT NULL THEN
      UPDATE public.inventory SET stock_quantity = COALESCE(stock_quantity, 0) + m.quantity, last_updated = now() WHERE id = inv_id;
    ELSE
      INSERT INTO public.inventory (rider_id, branch_id, product_id, stock_quantity, last_updated) VALUES (m.rider_id, m.branch_id, m.product_id, m.quantity, now());
    END IF;
    cnt := cnt + 1;
  END LOOP;
  RETURN cnt;
END; $function$;

-- ===== Loyalty points: staff only, within their own tenant =====
CREATE OR REPLACE FUNCTION public.award_loyalty_points(_member_id uuid, _amount numeric, _source text, _reference_id text DEFAULT NULL::text, _description text DEFAULT NULL::text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE cfg JSONB; per_point NUMERIC; min_trx NUMERIC; enabled BOOLEAN; pts INTEGER; existing INTEGER; exp_days INTEGER;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    IF NOT public.is_staff_user() THEN RAISE EXCEPTION 'forbidden'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.customer_users cu WHERE cu.id = _member_id AND cu.tenant_id = public.current_tenant_id()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  END IF;
  IF _member_id IS NULL OR _amount IS NULL OR _amount <= 0 THEN RETURN 0; END IF;
  IF _reference_id IS NOT NULL THEN
    SELECT change INTO existing FROM public.customer_points_history WHERE source = _source AND reference_id = _reference_id LIMIT 1;
    IF existing IS NOT NULL THEN RETURN existing; END IF;
  END IF;
  SELECT setting_value INTO cfg FROM public.app_settings WHERE setting_key = 'loyalty.earning' AND is_active = true LIMIT 1;
  enabled := COALESCE((cfg->>'enabled')::boolean, true);
  per_point := COALESCE((cfg->>'rupiah_per_point')::numeric, 10000);
  min_trx := COALESCE((cfg->>'min_transaction')::numeric, 0);
  exp_days := COALESCE(NULLIF(cfg->>'expiry_days','')::int, 0);
  IF NOT enabled OR per_point <= 0 OR _amount < min_trx THEN RETURN 0; END IF;
  pts := floor(_amount / per_point)::int;
  IF pts <= 0 THEN RETURN 0; END IF;
  INSERT INTO public.customer_points_history (user_id, change, description, source, reference_id, status, expires_at)
  VALUES (_member_id, pts, COALESCE(_description, 'Poin dari transaksi ' || _source), _source, _reference_id, 'earned',
    CASE WHEN exp_days > 0 THEN now() + make_interval(days => exp_days) END)
  ON CONFLICT DO NOTHING;
  UPDATE public.customer_users SET points = COALESCE(points, 0) + pts WHERE id = _member_id;
  RETURN pts;
END; $function$;
REVOKE EXECUTE ON FUNCTION public.award_loyalty_points(uuid,numeric,text,text,text) FROM PUBLIC, anon;

-- ===== Role oracle: only answer about yourself (HO may check anyone) =====
CREATE OR REPLACE FUNCTION public.check_user_role(check_user_id uuid, required_role user_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
  SELECT (check_user_id = auth.uid() OR public.is_ho_user()) AND EXISTS(
    SELECT 1 FROM profiles WHERE user_id = check_user_id AND role = required_role AND is_active = true);
$function$;

-- ===== Tenant fallback: former/other-tenant members never fall back to the default tenant =====
CREATE OR REPLACE FUNCTION public.current_tenant_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT COALESCE(
    (SELECT tenant_id FROM public.tenant_users WHERE user_id = auth.uid() AND is_active ORDER BY created_at LIMIT 1),
    CASE WHEN EXISTS (SELECT 1 FROM public.tenant_users WHERE user_id = auth.uid()) THEN NULL
         ELSE '00000000-0000-0000-0000-000000000001'::uuid END)
$function$;

-- ===== CRM: stay inside the caller's tenant =====
CREATE OR REPLACE FUNCTION public.crm_customer_history(_customer uuid)
RETURNS TABLE(channel text, ref text, at timestamp with time zone, amount numeric, branch_name text, payment text, items jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  IF NOT public.crm_can_access() THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT EXISTS (SELECT 1 FROM customer_users cu WHERE cu.id = _customer AND cu.tenant_id = public.current_tenant_id()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY
  SELECT 'Kasir POS'::text, t.transaction_number::text, t.created_at, t.total::numeric, b.name::text, t.payment_method_1::text,
    coalesce((SELECT jsonb_agg(jsonb_build_object('name', i.product_name, 'qty', i.qty, 'subtotal', i.subtotal_item)) FROM pos_transaction_items i WHERE i.transaction_id = t.id), '[]'::jsonb)
  FROM pos_transactions t LEFT JOIN branches b ON b.id = t.branch_id
  WHERE t.member_id = _customer AND t.status = 'paid' AND t.void_at IS NULL
  UNION ALL
  SELECT 'Aplikasi'::text, left(o.id::text, 8), o.created_at, o.total_price::numeric, b.name::text, o.payment_method::text,
    coalesce((SELECT jsonb_agg(jsonb_build_object('name', p.name, 'qty', i.quantity, 'subtotal', i.price * i.quantity)) FROM customer_order_items i LEFT JOIN products p ON p.id = i.product_id WHERE i.order_id = o.id), '[]'::jsonb)
  FROM customer_orders o LEFT JOIN branches b ON b.id = o.outlet_id
  WHERE o.user_id = _customer AND o.status NOT IN ('cancelled','rejected')
  UNION ALL
  SELECT 'Rider'::text, t.transaction_number::text, coalesce(t.transaction_date, t.created_at), t.final_amount::numeric, b.name::text, t.payment_method::text,
    coalesce((SELECT jsonb_agg(jsonb_build_object('name', p.name, 'qty', i.quantity, 'subtotal', i.total_price)) FROM transaction_items i LEFT JOIN products p ON p.id = i.product_id WHERE i.transaction_id = t.id), '[]'::jsonb)
  FROM transactions t JOIN customers c ON c.id = t.customer_id LEFT JOIN branches b ON b.id = t.branch_id
  WHERE c.customer_user_id = _customer AND coalesce(t.is_voided,false) = false
  ORDER BY 3 DESC LIMIT 300;
END $function$;

CREATE OR REPLACE FUNCTION public.crm_upsert_customer(_id uuid, _data jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE p text; rid uuid; tid uuid := public.current_tenant_id();
BEGIN
  IF NOT public.crm_can_access() OR tid IS NULL THEN RAISE EXCEPTION 'forbidden'; END IF;
  p := regexp_replace(coalesce(_data->>'phone',''), '\D', '', 'g');
  IF p LIKE '0%' THEN p := '62' || substr(p, 2); END IF;
  IF _id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM customer_users WHERE id = _id AND tenant_id = tid) THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _id IS NULL AND length(p) >= 9 THEN SELECT id INTO _id FROM customer_users WHERE tenant_id = tid AND phone IN (p, '0'||substr(p,3), '+'||p) LIMIT 1; END IF;
  IF _id IS NULL THEN
    INSERT INTO customer_users(name, phone, email, address, birthday, gender, notes, branch_id, role, member_code, registered_by, registered_by_name, source_channel, tenant_id)
    VALUES (coalesce(nullif(_data->>'name',''),'Member'), nullif(p,''), nullif(_data->>'email',''), nullif(_data->>'address',''),
      nullif(_data->>'birthday','')::date, nullif(_data->>'gender',''), nullif(_data->>'notes',''), nullif(_data->>'branch_id','')::uuid,
      'customer', CASE WHEN length(p)>=8 THEN 'ZM'||right(p,8) END, auth.uid(),
      (SELECT full_name FROM profiles WHERE user_id = auth.uid() LIMIT 1), coalesce(_data->>'source_channel','backoffice'), tid)
    RETURNING id INTO rid;
    RETURN rid;
  END IF;
  UPDATE customer_users SET
    name = coalesce(nullif(_data->>'name',''), name),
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

-- ===== PIN accounts never take over existing (unverified-phone) member records =====
CREATE OR REPLACE FUNCTION public.ensure_pin_customer(_name text DEFAULT 'Member'::text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE uid uuid:=auth.uid(); em text; ph text; mid uuid;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Login diperlukan'; END IF;
 SELECT lower(email) INTO em FROM auth.users WHERE id=uid;
 IF em !~ '^[0-9]{8,15}@member\.zegercoffee\.com$' THEN RAISE EXCEPTION 'Akun bukan akun PIN'; END IF;
 ph:=split_part(em,'@',1);
 PERFORM pg_advisory_xact_lock(hashtextextended(ph,0));
 SELECT id INTO mid FROM public.customer_users WHERE user_id=uid;
 IF mid IS NOT NULL THEN RETURN mid; END IF;
 IF EXISTS (SELECT 1 FROM public.customer_users WHERE regexp_replace(coalesce(phone,''),'\D','','g') IN (ph,'0'||substr(ph,3))) THEN
   RAISE EXCEPTION 'Nomor ini sudah terdaftar sebagai member. Masuk dengan kode OTP SMS untuk memverifikasi nomor.';
 END IF;
 INSERT INTO public.customer_users(user_id,phone,name,role) VALUES(uid,ph,coalesce(nullif(trim(_name),''),'Member'),'customer') RETURNING id INTO mid;
 RETURN mid;
END $function$;

-- ===== PIN reset without verification is disabled =====
REVOKE EXECUTE ON FUNCTION public.reset_customer_pin(text,text) FROM PUBLIC, anon, authenticated;

-- ===== Customers cannot change their own points balance or role =====
REVOKE UPDATE ON public.customer_users FROM authenticated, anon;
GRANT UPDATE (email, phone, name, photo_url, address, latitude, longitude, is_online, updated_at, birthday, gender, branch_id, notes) ON public.customer_users TO authenticated;

-- ===== Subscriptions: no self-activation; free plans via RPC only =====
DROP POLICY IF EXISTS subs_own_insert ON public.customer_subscriptions;
CREATE OR REPLACE FUNCTION public.subscribe_free_plan(_plan uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE pl record; mid uuid; sid uuid;
BEGIN
  SELECT id INTO mid FROM customer_users WHERE user_id = auth.uid() LIMIT 1;
  IF mid IS NULL THEN RAISE EXCEPTION 'Login diperlukan'; END IF;
  SELECT * INTO pl FROM subscription_plans WHERE id = _plan AND is_active = true;
  IF NOT FOUND THEN RAISE EXCEPTION 'Paket tidak tersedia'; END IF;
  IF coalesce(pl.price,0) > 0 THEN RAISE EXCEPTION 'Paket berbayar diaktifkan oleh kasir setelah pembayaran.'; END IF;
  INSERT INTO customer_subscriptions(user_id, plan_id, status, ends_at, remaining_quota)
  VALUES (mid, pl.id, 'active', now() + make_interval(days => coalesce(pl.period_days,30)), pl.quota) RETURNING id INTO sid;
  RETURN sid;
END $$;
REVOKE EXECUTE ON FUNCTION public.subscribe_free_plan(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.subscribe_free_plan(uuid) TO authenticated;

-- ===== Vouchers: only active, valid vouchers can be claimed =====
DROP POLICY IF EXISTS "Users can claim vouchers" ON public.customer_user_vouchers;
CREATE POLICY "Users can claim active vouchers" ON public.customer_user_vouchers FOR INSERT TO authenticated
WITH CHECK (
  user_id IN (SELECT cu.id FROM customer_users cu WHERE cu.user_id = auth.uid())
  AND EXISTS (SELECT 1 FROM customer_vouchers v WHERE v.id = voucher_id AND v.is_active = true AND v.valid_until >= CURRENT_DATE)
);

-- ===== Replace "everyone signed in" read rules =====
DROP POLICY IF EXISTS "Authenticated view modifier groups" ON public.menu_modifier_groups;
CREATE POLICY "Tenant members view modifier groups" ON public.menu_modifier_groups FOR SELECT TO authenticated
USING (tenant_id = public.current_tenant_id());

DROP POLICY IF EXISTS "Authenticated can view vouchers" ON public.pos_vouchers;
CREATE POLICY "Staff can view vouchers" ON public.pos_vouchers FOR SELECT TO authenticated
USING (public.is_staff_user());

DROP POLICY IF EXISTS "All authenticated users can view branches" ON public.branches;
CREATE POLICY "Staff view all branches, others view active" ON public.branches FOR SELECT TO authenticated
USING (public.is_staff_user() OR is_active = true);

DROP POLICY IF EXISTS "Allow read for authenticated users" ON public.app_settings;
CREATE POLICY "Staff read settings, customers read app settings" ON public.app_settings FOR SELECT TO authenticated
USING (public.is_staff_user() OR (is_active = true AND setting_type IN ('customer_app','delivery','order','payment','loyalty','product','theme','operation','notification','map')));

-- ===== Storage: writes limited to staff / owners =====
DROP POLICY IF EXISTS "Allow authenticated upload to products" ON storage.objects;
CREATE POLICY "Staff upload to products" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'products' AND public.is_staff_user() AND owner_id = (select auth.uid()::text));

DROP POLICY IF EXISTS "Allow authenticated users to upload promo banners" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated users to update promo banners" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated users to delete promo banners" ON storage.objects;
CREATE POLICY "Staff upload promo banners" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'promo-banners' AND public.is_staff_user() AND owner_id = (select auth.uid()::text));
CREATE POLICY "Staff update promo banners" ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'promo-banners' AND public.is_staff_user() AND (owner_id = (select auth.uid()::text) OR public.is_ho_user()))
WITH CHECK (bucket_id = 'promo-banners' AND public.is_staff_user());
CREATE POLICY "Staff delete promo banners" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'promo-banners' AND public.is_staff_user() AND (owner_id = (select auth.uid()::text) OR public.is_ho_user()));

DROP POLICY IF EXISTS "Staff can upload images to product/banner/loyalty buckets" ON storage.objects;
DROP POLICY IF EXISTS "Staff can update images in product/banner/loyalty buckets" ON storage.objects;
DROP POLICY IF EXISTS "Staff can delete images in product/banner/loyalty buckets" ON storage.objects;
DROP POLICY IF EXISTS "Staff can view images in product/banner/loyalty buckets" ON storage.objects;
CREATE POLICY "Staff upload product/banner/loyalty images" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id IN ('product-images','banner-images','loyalty-images') AND public.is_staff_user() AND owner_id = (select auth.uid()::text));
CREATE POLICY "Staff update product/banner/loyalty images" ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id IN ('product-images','banner-images','loyalty-images') AND public.is_staff_user() AND (owner_id = (select auth.uid()::text) OR public.is_ho_user()))
WITH CHECK (bucket_id IN ('product-images','banner-images','loyalty-images') AND public.is_staff_user());
CREATE POLICY "Staff delete product/banner/loyalty images" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id IN ('product-images','banner-images','loyalty-images') AND public.is_staff_user() AND (owner_id = (select auth.uid()::text) OR public.is_ho_user()));
CREATE POLICY "Staff view product/banner/loyalty images" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id IN ('product-images','banner-images','loyalty-images') AND public.is_staff_user());

DROP POLICY IF EXISTS "Authenticated upload attendance photos" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated upload checkpoint photos" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated upload stock photos" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated upload payment proofs" ON storage.objects;
CREATE POLICY "Staff upload attendance/checkpoint/stock photos" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id IN ('attendance-photos','checkpoint-photos','stock-photos') AND public.is_staff_user() AND owner_id = (select auth.uid()::text));
CREATE POLICY "Staff or order owner upload payment proofs" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'payment-proofs' AND owner_id = (select auth.uid()::text) AND (
  public.is_staff_user()
  OR EXISTS (SELECT 1 FROM public.customer_orders o JOIN public.customer_users cu ON cu.id = o.user_id
             WHERE cu.user_id = auth.uid() AND name = 'app-orders/' || o.id::text || '.jpg')));

DROP POLICY IF EXISTS "Users can view expense receipts" ON storage.objects;
CREATE POLICY "Owners and managers view expense receipts" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'expense-receipts' AND (
  (storage.foldername(name))[1] = (select auth.uid()::text) OR public.is_ho_user() OR public.can_approve_stock(NULL)
  OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = auth.uid() AND p.role::text = 'finance')));
