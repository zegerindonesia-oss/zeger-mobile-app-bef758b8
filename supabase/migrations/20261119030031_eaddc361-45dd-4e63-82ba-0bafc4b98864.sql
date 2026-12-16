DROP POLICY IF EXISTS "Allow read access to all authenticated users" ON public.products;
DROP POLICY IF EXISTS "All authenticated users can view products" ON public.products;
CREATE POLICY "Tenant members view own products" ON public.products FOR SELECT TO authenticated
  USING (tenant_id = public.current_tenant_id());
CREATE POLICY "Products stay within tenant" ON public.products AS RESTRICTIVE FOR ALL TO authenticated
  USING (tenant_id = public.current_tenant_id()) WITH CHECK (tenant_id = public.current_tenant_id());