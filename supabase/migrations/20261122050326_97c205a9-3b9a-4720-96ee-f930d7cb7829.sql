CREATE OR REPLACE FUNCTION public.branch_in_my_tenant(_branch uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _branch IS NULL OR EXISTS (SELECT 1 FROM public.branches b WHERE b.id = _branch AND b.tenant_id = public.current_tenant_id())
$$;
GRANT EXECUTE ON FUNCTION public.branch_in_my_tenant(uuid) TO authenticated;

DROP POLICY IF EXISTS "Branches stay within tenant" ON public.branches;
CREATE POLICY "Branches stay within tenant" ON public.branches AS RESTRICTIVE FOR ALL TO authenticated
  USING (tenant_id = public.current_tenant_id()) WITH CHECK (tenant_id = public.current_tenant_id());

DROP POLICY IF EXISTS "POS transactions stay within tenant" ON public.pos_transactions;
CREATE POLICY "POS transactions stay within tenant" ON public.pos_transactions AS RESTRICTIVE FOR ALL TO authenticated
  USING (tenant_id = public.current_tenant_id()) WITH CHECK (tenant_id = public.current_tenant_id());

DROP POLICY IF EXISTS "POS items stay within tenant" ON public.pos_transaction_items;
CREATE POLICY "POS items stay within tenant" ON public.pos_transaction_items AS RESTRICTIVE FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.pos_transactions t WHERE t.id = transaction_id AND t.tenant_id = public.current_tenant_id()));

DROP POLICY IF EXISTS "Transactions stay within tenant" ON public.transactions;
CREATE POLICY "Transactions stay within tenant" ON public.transactions AS RESTRICTIVE FOR ALL TO authenticated
  USING (tenant_id = public.current_tenant_id()) WITH CHECK (tenant_id = public.current_tenant_id());

DROP POLICY IF EXISTS "Shifts stay within tenant" ON public.pos_shifts;
CREATE POLICY "Shifts stay within tenant" ON public.pos_shifts AS RESTRICTIVE FOR ALL TO authenticated
  USING (tenant_id = public.current_tenant_id()) WITH CHECK (tenant_id = public.current_tenant_id());

DROP POLICY IF EXISTS "Cash movements stay within tenant" ON public.pos_cash_movements;
CREATE POLICY "Cash movements stay within tenant" ON public.pos_cash_movements AS RESTRICTIVE FOR SELECT TO authenticated
  USING (public.branch_in_my_tenant(branch_id));

DROP POLICY IF EXISTS "Inventory stays within tenant" ON public.inventory;
CREATE POLICY "Inventory stays within tenant" ON public.inventory AS RESTRICTIVE FOR SELECT TO authenticated
  USING (tenant_id = public.current_tenant_id());

DROP POLICY IF EXISTS "Stock movements stay within tenant" ON public.stock_movements;
CREATE POLICY "Stock movements stay within tenant" ON public.stock_movements AS RESTRICTIVE FOR SELECT TO authenticated
  USING (tenant_id = public.current_tenant_id());

DROP POLICY IF EXISTS "Staff profiles stay within tenant" ON public.profiles;
CREATE POLICY "Staff profiles stay within tenant" ON public.profiles AS RESTRICTIVE FOR SELECT TO authenticated
  USING (tenant_id = public.current_tenant_id() OR user_id = auth.uid());

DROP POLICY IF EXISTS "Customer orders stay within tenant" ON public.customer_orders;
CREATE POLICY "Customer orders stay within tenant" ON public.customer_orders AS RESTRICTIVE FOR SELECT TO authenticated
  USING (tenant_id = public.current_tenant_id());