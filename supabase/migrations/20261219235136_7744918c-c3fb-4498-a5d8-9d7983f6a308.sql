CREATE TABLE public.customer_onboarding_claims (user_id uuid NOT NULL, stage text NOT NULL, points integer NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id, stage));
GRANT SELECT ON public.customer_onboarding_claims TO authenticated;
GRANT ALL ON public.customer_onboarding_claims TO service_role;
ALTER TABLE public.customer_onboarding_claims ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read own onboarding claims" ON public.customer_onboarding_claims FOR SELECT TO authenticated USING (user_id=auth.uid());
INSERT INTO public.customer_onboarding_claims(user_id,stage,points) SELECT user_id,'registration',0 FROM public.customer_users WHERE user_id IS NOT NULL ON CONFLICT DO NOTHING;
INSERT INTO public.customer_onboarding_claims(user_id,stage,points) SELECT cu.user_id,'profile',greatest(0,h.change) FROM public.customer_users cu JOIN public.customer_points_history h ON h.user_id=cu.id AND h.source='welcome' WHERE cu.user_id IS NOT NULL ON CONFLICT DO NOTHING;
INSERT INTO public.app_settings(setting_key,setting_value,setting_type,is_active,description) VALUES ('registration.points','{"enabled":true,"points":5}'::jsonb,'customer_app',true,'Bonus sekali saat mendaftar member') ON CONFLICT(setting_key) DO NOTHING;
UPDATE public.app_settings SET setting_value=jsonb_build_object('enabled',true,'points',4), description='Bonus sekali saat melengkapi profil' WHERE setting_key='welcome.points';
CREATE OR REPLACE FUNCTION public.award_customer_registration_points() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE cfg jsonb; pts integer:=0; claimed integer;
BEGIN
 IF NEW.user_id IS NULL OR NEW.role <> 'customer' OR NEW.user_id IS DISTINCT FROM auth.uid() THEN RETURN NEW; END IF;
 SELECT setting_value INTO cfg FROM public.app_settings WHERE setting_key='registration.points' AND is_active=true;
 IF coalesce((cfg->>'enabled')::boolean,false) THEN pts:=greatest(0,coalesce((cfg->>'points')::integer,0)); END IF;
 INSERT INTO public.customer_onboarding_claims(user_id,stage,points) VALUES(NEW.user_id,'registration',pts) ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS claimed=ROW_COUNT;
 IF claimed=0 OR pts=0 THEN RETURN NEW; END IF;
 INSERT INTO public.customer_points_history(user_id,change,description,source,reference_id,status) VALUES(NEW.id,pts,'Poin Selamat Datang (Daftar Member)','registration',NEW.user_id::text,'earned');
 UPDATE public.customer_users SET points=points+pts WHERE id=NEW.id;
 INSERT INTO public.customer_notifications(user_id,title,body) VALUES(NEW.id,'Selamat datang! +'||pts||' poin','Poin pendaftaran member sudah masuk. Lengkapi profil untuk bonus tambahan.');
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.award_customer_registration_points() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER award_member_registration AFTER INSERT ON public.customer_users FOR EACH ROW EXECUTE FUNCTION public.award_customer_registration_points();
CREATE OR REPLACE FUNCTION public.claim_welcome_points() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE m record; cfg jsonb; pts integer; claimed integer;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
 SELECT * INTO m FROM public.customer_users WHERE user_id=auth.uid() AND role='customer' LIMIT 1 FOR UPDATE;
 IF NOT FOUND THEN RETURN 0; END IF;
 IF EXISTS(SELECT 1 FROM public.customer_onboarding_claims WHERE user_id=auth.uid() AND stage='profile') OR EXISTS(SELECT 1 FROM public.customer_points_history WHERE user_id=m.id AND source='welcome') THEN RETURN 0; END IF;
 IF coalesce(trim(m.name),'') IN ('','Member','Customer') OR m.birthday IS NULL OR coalesce(m.gender,'')='' THEN RAISE EXCEPTION 'profil belum lengkap'; END IF;
 SELECT setting_value INTO cfg FROM public.app_settings WHERE setting_key='welcome.points' AND is_active=true;
 IF cfg IS NULL OR NOT coalesce((cfg->>'enabled')::boolean,false) THEN RETURN 0; END IF;
 pts:=greatest(0,coalesce((cfg->>'points')::int,0)); IF pts=0 THEN RETURN 0; END IF;
 INSERT INTO public.customer_onboarding_claims(user_id,stage,points) VALUES(auth.uid(),'profile',pts) ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS claimed=ROW_COUNT; IF claimed=0 THEN RETURN 0; END IF;
 INSERT INTO public.customer_points_history(user_id,change,description,source,reference_id,status) VALUES(m.id,pts,'Poin Lengkapi Profil','welcome',m.id::text,'earned');
 UPDATE public.customer_users SET points=points+pts WHERE id=m.id;
 INSERT INTO public.customer_notifications(user_id,title,body) VALUES(m.id,'Profil lengkap! +'||pts||' poin','Poin lengkapi profil sudah masuk. Yuk kumpulkan dan tukar di menu Poin.');
 RETURN pts;
END $$;
REVOKE ALL ON FUNCTION public.claim_welcome_points() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.claim_welcome_points() TO authenticated;
CREATE POLICY "Managers manage onboarding point settings" ON public.app_settings FOR ALL TO authenticated USING(setting_key IN ('welcome.points','registration.points') AND EXISTS(SELECT 1 FROM public.profiles p WHERE p.user_id=auth.uid() AND p.role::text IN ('ho_admin','ho_owner','1_HO_Admin','1_HO_Owner','branch_manager','2_Hub_Branch_Manager'))) WITH CHECK(setting_key IN ('welcome.points','registration.points') AND setting_type='customer_app' AND EXISTS(SELECT 1 FROM public.profiles p WHERE p.user_id=auth.uid() AND p.role::text IN ('ho_admin','ho_owner','1_HO_Admin','1_HO_Owner','branch_manager','2_Hub_Branch_Manager')));
