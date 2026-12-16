GRANT EXECUTE ON FUNCTION public.has_role(user_role) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_procurement_access() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_material_manager() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_tenant_id() TO authenticated, service_role;