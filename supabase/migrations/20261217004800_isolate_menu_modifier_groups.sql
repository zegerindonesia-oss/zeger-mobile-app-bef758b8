-- Enforce RESTRICTIVE tenant isolation on menu_modifier_groups so HO admins cannot view/toggle another tenant's variants
DROP POLICY IF EXISTS "Tenant isolation menu_modifier_groups" ON public.menu_modifier_groups;
CREATE POLICY "Tenant isolation menu_modifier_groups" ON public.menu_modifier_groups
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (tenant_id = public.current_tenant_id())
  WITH CHECK (tenant_id = public.current_tenant_id());
