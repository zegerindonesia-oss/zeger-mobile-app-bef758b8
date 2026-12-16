CREATE OR REPLACE FUNCTION public.get_member_portal(_slug text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT jsonb_build_object('id',id,'slug',slug,'name',name,'logo_url',config->>'logo_url') FROM public.tenants
 WHERE slug=lower(trim(_slug)) OR (id='00000000-0000-0000-0000-000000000001' AND lower(trim(_slug))='zegercoffee') LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.get_member_portal(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_member_portal(text) TO anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.member_portal_profile(_slug text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT jsonb_build_object('id',c.id,'name',c.name,'points',c.points,'member_code',c.member_code,'history',coalesce((SELECT jsonb_agg(x) FROM (SELECT change,description,created_at,expires_at,status FROM public.customer_points_history WHERE user_id=c.id ORDER BY created_at DESC LIMIT 100) x),'[]'::jsonb))
 FROM public.customer_users c WHERE c.user_id=auth.uid() AND c.tenant_id=(public.get_member_portal(_slug)->>'id')::uuid AND c.is_active;
$$;
REVOKE ALL ON FUNCTION public.member_portal_profile(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.member_portal_profile(text) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.ensure_portal_phone_customer(_slug text,_name text DEFAULT 'Member')
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE uid uuid:=auth.uid(); tid uuid:=(public.get_member_portal(_slug)->>'id')::uuid; ph text; mid uuid; owner_id uuid; existing_tenant uuid;
BEGIN
 IF uid IS NULL OR tid IS NULL THEN RAISE EXCEPTION 'Halaman atau sesi member tidak valid'; END IF;
 SELECT regexp_replace(phone,'\D','','g') INTO ph FROM auth.users WHERE id=uid AND phone_confirmed_at IS NOT NULL;
 IF ph IS NULL OR ph='' THEN RAISE EXCEPTION 'Nomor HP belum diverifikasi'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(ph,0));
 SELECT id,tenant_id INTO mid,existing_tenant FROM customer_users WHERE user_id=uid;
 IF mid IS NOT NULL THEN
  IF existing_tenant<>tid THEN RAISE EXCEPTION 'Akun ini terdaftar di bisnis lain. Hubungi pengelola untuk pendaftaran terpisah.'; END IF;
  RETURN mid;
 END IF;
 SELECT id,user_id,tenant_id INTO mid,owner_id,existing_tenant FROM customer_users WHERE regexp_replace(phone,'\D','','g') IN (ph,'0'||substr(ph,3)) FOR UPDATE;
 IF mid IS NOT NULL THEN
  IF existing_tenant<>tid OR (owner_id IS NOT NULL AND owner_id<>uid) THEN RAISE EXCEPTION 'Nomor sudah terhubung ke akun lain. Hubungi pengelola.'; END IF;
  UPDATE customer_users SET user_id=uid WHERE id=mid;
 ELSE
  INSERT INTO customer_users(user_id,phone,name,role,tenant_id) VALUES(uid,ph,coalesce(nullif(trim(_name),''),'Member'),'customer',tid) RETURNING id INTO mid;
 END IF;
 RETURN mid;
END $$;
REVOKE ALL ON FUNCTION public.ensure_portal_phone_customer(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ensure_portal_phone_customer(text,text) TO authenticated,service_role;
CREATE TABLE public.crm_message_settings (
 tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id),
 message_template text NOT NULL DEFAULT 'Halo {nama}, terima kasih sudah bertransaksi di {usaha}!\n{transaksi}\n{poin}\nArea member: {member_link}\n{review}',
 google_review_url text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT,INSERT,UPDATE ON public.crm_message_settings TO authenticated;
GRANT ALL ON public.crm_message_settings TO service_role;
ALTER TABLE public.crm_message_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Tenant CRM managers manage message settings" ON public.crm_message_settings FOR ALL TO authenticated USING (tenant_id=public.current_tenant_id() AND public.crm_can_access()) WITH CHECK (tenant_id=public.current_tenant_id() AND public.crm_can_access());
CREATE OR REPLACE FUNCTION public.crm_message_settings_touch() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN NEW.updated_at=now(); RETURN NEW; END $$;
CREATE TRIGGER crm_message_settings_touch BEFORE UPDATE ON public.crm_message_settings FOR EACH ROW EXECUTE FUNCTION public.crm_message_settings_touch();
CREATE OR REPLACE FUNCTION public.get_crm_message_context(_branch_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE tid uuid:=public.current_tenant_id(); result jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Login diperlukan'; END IF;
 IF _branch_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch_id AND tenant_id=tid) THEN RAISE EXCEPTION 'Cabang tidak sesuai bisnis'; END IF;
 SELECT jsonb_build_object('tenant_id',t.id,'name',t.name,'slug',CASE WHEN t.id='00000000-0000-0000-0000-000000000001' THEN 'zegercoffee' ELSE t.slug END,'message_template',s.message_template,'google_review_url',s.google_review_url) INTO result FROM tenants t LEFT JOIN crm_message_settings s ON s.tenant_id=t.id WHERE t.id=tid;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.get_crm_message_context(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_crm_message_context(uuid) TO authenticated,service_role;