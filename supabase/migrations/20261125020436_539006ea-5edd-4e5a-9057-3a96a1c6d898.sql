CREATE TABLE public.customer_access_limits (scope text PRIMARY KEY, window_started timestamptz NOT NULL DEFAULT now(), attempts integer NOT NULL DEFAULT 0);
GRANT ALL ON public.customer_access_limits TO service_role;
ALTER TABLE public.customer_access_limits ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.customer_access_codes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), member_id uuid NOT NULL REFERENCES public.customer_users(id) ON DELETE CASCADE, token_hash text NOT NULL, created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL DEFAULT now()+interval '15 minutes', consumed_at timestamptz);
GRANT ALL ON public.customer_access_codes TO service_role;
ALTER TABLE public.customer_access_codes ENABLE ROW LEVEL SECURITY;
CREATE INDEX customer_access_codes_member_idx ON public.customer_access_codes(member_id,created_at DESC);
CREATE OR REPLACE FUNCTION public.customer_access_rate(_scope text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE n integer; lim integer := CASE WHEN _scope LIKE 'code:%' THEN 5 WHEN _scope LIKE 'login:%' THEN 10 ELSE 30 END;
BEGIN
 IF length(_scope)>160 OR _scope !~ '^(ip|check|login|code):[a-f0-9]{64}$' THEN RETURN false; END IF;
 INSERT INTO public.customer_access_limits(scope,attempts) VALUES(_scope,1) ON CONFLICT(scope) DO UPDATE SET attempts=CASE WHEN customer_access_limits.window_started<now()-interval '15 minutes' THEN 1 ELSE customer_access_limits.attempts+1 END,window_started=CASE WHEN customer_access_limits.window_started<now()-interval '15 minutes' THEN now() ELSE customer_access_limits.window_started END RETURNING attempts INTO n;
 RETURN n<=lim;
END $$;
REVOKE ALL ON FUNCTION public.customer_access_rate(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.customer_access_rate(text) TO service_role;
CREATE OR REPLACE FUNCTION public.customer_access_lookup(_phone text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE m public.customer_users%ROWTYPE; u auth.users%ROWTYPE; ph text;
BEGIN
 IF _phone !~ '^[0-9]{8,15}$' THEN RAISE EXCEPTION 'Nomor HP tidak valid'; END IF;
 SELECT * INTO m FROM public.customer_users WHERE CASE WHEN regexp_replace(coalesce(phone,''),'\D','','g') LIKE '0%' THEN '62'||substr(regexp_replace(phone,'\D','','g'),2) ELSE regexp_replace(coalesce(phone,''),'\D','','g') END=_phone ORDER BY created_at LIMIT 1;
 IF m.id IS NOT NULL AND (m.tenant_id<>'00000000-0000-0000-0000-000000000001'::uuid OR NOT coalesce(m.is_active,true)) THEN RETURN jsonb_build_object('state','support'); END IF;
 IF m.user_id IS NOT NULL THEN SELECT * INTO u FROM auth.users WHERE id=m.user_id; ELSE SELECT * INTO u FROM auth.users WHERE lower(email)=_phone||'@member.zegercoffee.com' OR (regexp_replace(coalesce(phone,''),'\D','','g')=_phone AND phone_confirmed_at IS NOT NULL) ORDER BY created_at LIMIT 1; END IF;
 IF u.id IS NOT NULL AND EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=u.id AND role::text<>'customer') THEN RETURN jsonb_build_object('state','support'); END IF;
 RETURN jsonb_build_object('state',CASE WHEN m.id IS NOT NULL AND m.user_id=u.id THEN 'pin' WHEN m.id IS NOT NULL OR u.id IS NOT NULL THEN 'activate' ELSE 'register' END,'member_id',m.id,'user_id',u.id,'email',u.email,'phone',u.phone);
END $$;
REVOKE ALL ON FUNCTION public.customer_access_lookup(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.customer_access_lookup(text) TO service_role;
CREATE OR REPLACE FUNCTION public.issue_customer_access_code(_member uuid,_ownership_confirmed boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE m public.customer_users%ROWTYPE; code text; cid uuid; expiry timestamptz;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(_ownership_confirmed,false) THEN RAISE EXCEPTION 'Konfirmasi kepemilikan nomor diperlukan'; END IF;
 SELECT * INTO m FROM public.customer_users WHERE id=_member FOR UPDATE;
 IF m.id IS NULL OR NOT coalesce(m.is_active,true) OR m.tenant_id<>'00000000-0000-0000-0000-000000000001'::uuid OR NOT EXISTS(SELECT 1 FROM public.user_roles r JOIN public.profiles p ON p.user_id=r.user_id WHERE r.user_id=auth.uid() AND p.is_active AND r.tenant_id=m.tenant_id AND p.tenant_id=r.tenant_id AND (r.role::text IN ('ho_admin','ho_owner','1_HO_Admin','1_HO_Owner') OR (r.role::text IN ('branch_manager','sb_branch_manager','2_Hub_Branch_Manager','3_SB_Branch_Manager') AND r.branch_id=m.branch_id))) THEN RAISE EXCEPTION 'Tidak berwenang membantu akun member ini'; END IF;
 IF m.user_id IS NOT NULL AND EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=m.user_id AND role::text<>'customer') THEN RAISE EXCEPTION 'Akun staf tidak dapat diubah lewat bantuan member'; END IF;
 IF coalesce(m.phone,'')='' THEN RAISE EXCEPTION 'Nomor member belum diisi'; END IF;
 IF (SELECT count(*) FROM public.customer_access_codes WHERE created_by=auth.uid() AND created_at>now()-interval '15 minutes')>=20 THEN RAISE EXCEPTION 'Terlalu banyak kode, coba lagi nanti'; END IF;
 UPDATE public.customer_access_codes SET consumed_at=now() WHERE member_id=m.id AND consumed_at IS NULL;
 code:=upper(encode(extensions.gen_random_bytes(4),'hex'));
 INSERT INTO public.customer_access_codes(member_id,token_hash,created_by) VALUES(m.id,encode(extensions.digest(code,'sha256'),'hex'),auth.uid()) RETURNING id,expires_at INTO cid,expiry;
 RETURN jsonb_build_object('code',code,'expires_at',expiry);
END $$;
REVOKE ALL ON FUNCTION public.issue_customer_access_code(uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.issue_customer_access_code(uuid,boolean) TO authenticated;
CREATE OR REPLACE FUNCTION public.claim_customer_access_code(_phone text,_code text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE account jsonb; cid uuid; mid uuid;
BEGIN
 IF _code !~ '^[A-Fa-f0-9]{8}$' THEN RAISE EXCEPTION 'Kode tidak valid atau sudah kedaluwarsa'; END IF;
 account:=public.customer_access_lookup(_phone);
 IF account->>'state'='support' OR account->>'member_id' IS NULL THEN RAISE EXCEPTION 'Kode tidak valid atau sudah kedaluwarsa'; END IF;
 mid:=(account->>'member_id')::uuid;
 UPDATE public.customer_access_codes SET consumed_at=now() WHERE member_id=mid AND token_hash=encode(extensions.digest(upper(_code),'sha256'),'hex') AND consumed_at IS NULL AND expires_at>now() RETURNING id INTO cid;
 IF cid IS NULL THEN RAISE EXCEPTION 'Kode tidak valid atau sudah kedaluwarsa'; END IF;
 RETURN account||jsonb_build_object('claim_id',cid);
END $$;
REVOKE ALL ON FUNCTION public.claim_customer_access_code(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_customer_access_code(text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.finish_customer_access(_claim uuid,_user uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE mid uuid; owner_id uuid; tenant uuid;
BEGIN
 SELECT member_id INTO mid FROM public.customer_access_codes WHERE id=_claim AND consumed_at IS NOT NULL AND expires_at>now();
 IF mid IS NULL THEN RAISE EXCEPTION 'Aktivasi tidak valid'; END IF;
 SELECT user_id,tenant_id INTO owner_id,tenant FROM public.customer_users WHERE id=mid FOR UPDATE;
 IF tenant<>'00000000-0000-0000-0000-000000000001'::uuid OR (owner_id IS NOT NULL AND owner_id<>_user) OR EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user AND role::text<>'customer') OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=_user) THEN RAISE EXCEPTION 'Akun tidak dapat dihubungkan'; END IF;
 UPDATE public.customer_users SET user_id=_user,updated_at=now() WHERE id=mid;
 RETURN mid;
END $$;
REVOKE ALL ON FUNCTION public.finish_customer_access(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finish_customer_access(uuid,uuid) TO service_role;