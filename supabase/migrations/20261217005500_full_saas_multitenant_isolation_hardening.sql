-- 1. Helper: check whether a branch_id belongs to the current authenticated user's tenant
CREATE OR REPLACE FUNCTION public.branch_belongs_to_current_tenant(_branch_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _branch_id IS NULL OR EXISTS (
    SELECT 1 FROM public.branches b
    WHERE b.id = _branch_id AND b.tenant_id = public.current_tenant_id()
  )
$$;
REVOKE EXECUTE ON FUNCTION public.branch_belongs_to_current_tenant(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.branch_belongs_to_current_tenant(uuid) TO authenticated;

-- 2. RESTRICTIVE tenant isolation + BEFORE INSERT auto-assign on remaining tenant_id tables
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['pos_tables','crm_message_settings','subscription_plans','customer_subscriptions','plan_purchases']
  LOOP
    IF to_regclass('public.'||t) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS "Tenant isolation %s" ON public.%I', t, t);
      EXECUTE format(
        'CREATE POLICY "Tenant isolation %s" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (tenant_id = public.current_tenant_id()) WITH CHECK (tenant_id = public.current_tenant_id())',
        t, t
      );
      EXECUTE format('DROP TRIGGER IF EXISTS trg_assign_tenant_%I ON public.%I', t, t);
      EXECUTE format('CREATE TRIGGER trg_assign_tenant_%I BEFORE INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION public.assign_current_tenant_id()', t, t);
    END IF;
  END LOOP;
END $$;

-- customer_users: members can always access their own row; staff only see their tenant's members
DROP POLICY IF EXISTS "Tenant isolation customer_users" ON public.customer_users;
CREATE POLICY "Tenant isolation customer_users" ON public.customer_users
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (tenant_id = public.current_tenant_id() OR user_id = auth.uid())
  WITH CHECK (tenant_id = public.current_tenant_id() OR user_id = auth.uid());

-- 3. RESTRICTIVE branch-tenant isolation on all 18 branch_id-scoped tables
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'attendance','checkpoints','daily_reports','pos_branch_settings','pos_display_settings',
    'pos_held_bills','pos_kds_devices','pos_printer_settings','pos_table_sections',
    'pos_tv_pair_codes','product_waste','production_batches','raw_material_movements',
    'raw_material_stock','stock_alerts','stock_opname','stock_reservations','transaction_void_requests'
  ]
  LOOP
    IF to_regclass('public.'||t) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS "Tenant branch isolation %s" ON public.%I', t, t);
      EXECUTE format(
        'CREATE POLICY "Tenant branch isolation %s" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (public.branch_belongs_to_current_tenant(branch_id)) WITH CHECK (public.branch_belongs_to_current_tenant(branch_id))',
        t, t
      );
    END IF;
  END LOOP;
END $$;

-- 4. RESTRICTIVE parent-tenant isolation on all 19 child/detail tables
DROP POLICY IF EXISTS "Tenant isolation product_recipes" ON public.product_recipes;
CREATE POLICY "Tenant isolation product_recipes" ON public.product_recipes AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND p.tenant_id = public.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND p.tenant_id = public.current_tenant_id()));

DROP POLICY IF EXISTS "Tenant isolation wip_components" ON public.wip_components;
CREATE POLICY "Tenant isolation wip_components" ON public.wip_components AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.raw_materials m WHERE m.id = wip_id AND m.tenant_id = public.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.raw_materials m WHERE m.id = wip_id AND m.tenant_id = public.current_tenant_id()));

DROP POLICY IF EXISTS "Tenant isolation material_units" ON public.material_units;
CREATE POLICY "Tenant isolation material_units" ON public.material_units AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.raw_materials m WHERE m.id = material_id AND m.tenant_id = public.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.raw_materials m WHERE m.id = material_id AND m.tenant_id = public.current_tenant_id()));

DROP POLICY IF EXISTS "Tenant isolation product_price_history" ON public.product_price_history;
CREATE POLICY "Tenant isolation product_price_history" ON public.product_price_history AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND p.tenant_id = public.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND p.tenant_id = public.current_tenant_id()));

DROP POLICY IF EXISTS "Tenant isolation production_items" ON public.production_items;
CREATE POLICY "Tenant isolation production_items" ON public.production_items AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND p.tenant_id = public.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND p.tenant_id = public.current_tenant_id()));

DROP POLICY IF EXISTS "Tenant isolation purchase_items" ON public.purchase_items;
CREATE POLICY "Tenant isolation purchase_items" ON public.purchase_items AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.purchases pu WHERE pu.id = purchase_id AND pu.tenant_id = public.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.purchases pu WHERE pu.id = purchase_id AND pu.tenant_id = public.current_tenant_id()));

DROP POLICY IF EXISTS "Tenant isolation purchase_order_items" ON public.purchase_order_items;
CREATE POLICY "Tenant isolation purchase_order_items" ON public.purchase_order_items AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.purchase_orders po WHERE po.id = po_id AND po.tenant_id = public.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.purchase_orders po WHERE po.id = po_id AND po.tenant_id = public.current_tenant_id()));

DROP POLICY IF EXISTS "Tenant isolation purchase_payments" ON public.purchase_payments;
CREATE POLICY "Tenant isolation purchase_payments" ON public.purchase_payments AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.purchase_orders po WHERE po.id = po_id AND po.tenant_id = public.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.purchase_orders po WHERE po.id = po_id AND po.tenant_id = public.current_tenant_id()));

DROP POLICY IF EXISTS "Tenant isolation sales_invoice_items" ON public.sales_invoice_items;
CREATE POLICY "Tenant isolation sales_invoice_items" ON public.sales_invoice_items AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.sales_invoices si WHERE si.id = invoice_id AND si.tenant_id = public.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.sales_invoices si WHERE si.id = invoice_id AND si.tenant_id = public.current_tenant_id()));

DROP POLICY IF EXISTS "Tenant isolation accounting_journal_lines" ON public.accounting_journal_lines;
CREATE POLICY "Tenant isolation accounting_journal_lines" ON public.accounting_journal_lines AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.accounting_journals j WHERE j.id = journal_id AND j.tenant_id = public.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.accounting_journals j WHERE j.id = journal_id AND j.tenant_id = public.current_tenant_id()));

DROP POLICY IF EXISTS "Tenant isolation transaction_items" ON public.transaction_items;
CREATE POLICY "Tenant isolation transaction_items" ON public.transaction_items AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.transactions tr WHERE tr.id = transaction_id AND tr.tenant_id = public.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.transactions tr WHERE tr.id = transaction_id AND tr.tenant_id = public.current_tenant_id()));

DROP POLICY IF EXISTS "Tenant isolation customer_order_items" ON public.customer_order_items;
CREATE POLICY "Tenant isolation customer_order_items" ON public.customer_order_items AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.customer_orders co WHERE co.id = order_id AND co.tenant_id = public.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.customer_orders co WHERE co.id = order_id AND co.tenant_id = public.current_tenant_id()));

DROP POLICY IF EXISTS "Tenant isolation order_status_history" ON public.order_status_history;
CREATE POLICY "Tenant isolation order_status_history" ON public.order_status_history AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.customer_orders co WHERE co.id = order_id AND co.tenant_id = public.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.customer_orders co WHERE co.id = order_id AND co.tenant_id = public.current_tenant_id()));

DROP POLICY IF EXISTS "Tenant isolation pos_kds_ticket_items" ON public.pos_kds_ticket_items;
CREATE POLICY "Tenant isolation pos_kds_ticket_items" ON public.pos_kds_ticket_items AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.pos_kds_tickets kt WHERE kt.id = ticket_id AND kt.tenant_id = public.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.pos_kds_tickets kt WHERE kt.id = ticket_id AND kt.tenant_id = public.current_tenant_id()));

DROP POLICY IF EXISTS "Tenant isolation rider_stock_request_items" ON public.rider_stock_request_items;
CREATE POLICY "Tenant isolation rider_stock_request_items" ON public.rider_stock_request_items AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.rider_stock_requests rr WHERE rr.id = request_id AND rr.tenant_id = public.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.rider_stock_requests rr WHERE rr.id = request_id AND rr.tenant_id = public.current_tenant_id()));

DROP POLICY IF EXISTS "Tenant isolation stock_opname_items" ON public.stock_opname_items;
CREATE POLICY "Tenant isolation stock_opname_items" ON public.stock_opname_items AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.stock_opname so WHERE so.id = opname_id AND public.branch_belongs_to_current_tenant(so.branch_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.stock_opname so WHERE so.id = opname_id AND public.branch_belongs_to_current_tenant(so.branch_id)));

DROP POLICY IF EXISTS "Tenant isolation rider_kasbon" ON public.rider_kasbon;
CREATE POLICY "Tenant isolation rider_kasbon" ON public.rider_kasbon AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = rider_id AND pr.tenant_id = public.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = rider_id AND pr.tenant_id = public.current_tenant_id()));

DROP POLICY IF EXISTS "Tenant isolation rider_locations" ON public.rider_locations;
CREATE POLICY "Tenant isolation rider_locations" ON public.rider_locations AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = rider_id AND pr.tenant_id = public.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = rider_id AND pr.tenant_id = public.current_tenant_id()));

DROP POLICY IF EXISTS "Tenant isolation cash_deposit_verifications" ON public.cash_deposit_verifications;
CREATE POLICY "Tenant isolation cash_deposit_verifications" ON public.cash_deposit_verifications AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = rider_id AND pr.tenant_id = public.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = rider_id AND pr.tenant_id = public.current_tenant_id()));

-- 5. Scope remaining global UNIQUE constraints per tenant_id
ALTER TABLE public.loyalty_tiers DROP CONSTRAINT IF EXISTS loyalty_tiers_tier_name_key;
ALTER TABLE public.loyalty_tiers ADD CONSTRAINT loyalty_tiers_tenant_id_tier_name_key UNIQUE (tenant_id, tier_name);

ALTER TABLE public.pos_transactions DROP CONSTRAINT IF EXISTS pos_transactions_transaction_number_key;
ALTER TABLE public.pos_transactions ADD CONSTRAINT pos_transactions_tenant_id_tx_num_key UNIQUE (tenant_id, transaction_number);

ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transactions_transaction_number_key;
ALTER TABLE public.transactions ADD CONSTRAINT transactions_tenant_id_tx_num_key UNIQUE (tenant_id, transaction_number);

ALTER TABLE public.purchase_orders DROP CONSTRAINT IF EXISTS purchase_orders_po_number_key;
ALTER TABLE public.purchase_orders ADD CONSTRAINT purchase_orders_tenant_id_po_num_key UNIQUE (tenant_id, po_number);

ALTER TABLE public.sales_invoices DROP CONSTRAINT IF EXISTS sales_invoices_doc_number_key;
ALTER TABLE public.sales_invoices ADD CONSTRAINT sales_invoices_tenant_id_doc_num_key UNIQUE (tenant_id, doc_number);

-- 6. Harden set_cashier_pin and list_branch_cashiers with explicit tenant_id checks
CREATE OR REPLACE FUNCTION public.set_cashier_pin(_profile_id uuid, _pin text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $function$
DECLARE me record; target record;
BEGIN
  IF _pin !~ '^[0-9]{4,6}$' THEN RAISE EXCEPTION 'PIN harus 4-6 digit angka'; END IF;
  SELECT id, role::text AS role, branch_id, tenant_id INTO me FROM profiles WHERE user_id = auth.uid() LIMIT 1;
  SELECT id, branch_id, tenant_id INTO target FROM profiles WHERE id = _profile_id;
  IF me.id IS NULL OR target.id IS NULL OR me.tenant_id <> target.tenant_id THEN RAISE EXCEPTION 'Tidak diizinkan'; END IF;
  IF NOT (me.role IN ('ho_admin','ho_owner','1_HO_Admin','1_HO_Owner')
       OR (me.role IN ('branch_manager','sb_branch_manager','2_Hub_Branch_Manager','3_SB_Branch_Manager') AND me.branch_id = target.branch_id)) THEN
    RAISE EXCEPTION 'Hanya owner/manager yang dapat mengatur PIN';
  END IF;
  IF EXISTS (SELECT 1 FROM profiles p WHERE p.branch_id = target.branch_id AND p.tenant_id = target.tenant_id AND p.id <> _profile_id
             AND p.pos_pin_hash IS NOT NULL AND p.pos_pin_hash = crypt(_pin, p.pos_pin_hash)) THEN
    RAISE EXCEPTION 'PIN sudah dipakai staf lain di cabang ini';
  END IF;
  UPDATE profiles SET pos_pin_hash = crypt(_pin, gen_salt('bf')) WHERE id = _profile_id AND tenant_id = me.tenant_id;
  RETURN true;
END $function$;

CREATE OR REPLACE FUNCTION public.list_branch_cashiers(_branch_id uuid)
RETURNS TABLE(profile_id uuid, full_name text, role text, has_pin boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, p.full_name::text, p.role::text, (p.pos_pin_hash IS NOT NULL)
  FROM public.profiles p
  WHERE p.branch_id = _branch_id
    AND p.tenant_id = public.current_tenant_id()
    AND COALESCE(p.is_active, true)
    AND p.role::text <> 'customer'
  ORDER BY p.full_name;
$$;
