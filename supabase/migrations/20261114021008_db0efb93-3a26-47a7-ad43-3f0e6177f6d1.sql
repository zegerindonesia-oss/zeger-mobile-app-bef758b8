CREATE TABLE public.user_roles (user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE, role text NOT NULL, tenant_id uuid NOT NULL, branch_id uuid, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own protected account role" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());
INSERT INTO public.user_roles(user_id, role, tenant_id, branch_id) SELECT user_id, role::text, tenant_id, branch_id FROM public.profiles WHERE user_id IS NOT NULL AND role::text <> 'customer' ON CONFLICT (user_id) DO NOTHING;