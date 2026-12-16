CREATE POLICY service_access_codes ON public.customer_access_codes FOR ALL TO service_role USING(true) WITH CHECK(true);
CREATE POLICY service_access_limits ON public.customer_access_limits FOR ALL TO service_role USING(true) WITH CHECK(true);
DROP FUNCTION public.issue_customer_access_code(uuid,boolean);
CREATE FUNCTION public.issue_customer_access_code(_member uuid,_ownership_confirmed boolean,_actor uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE m public.customer_users%ROWTYPE; code text; cid uuid; expiry timestamptz;
BEGIN
 IF _actor IS NULL OR NOT coalesce(_ownership_confirmed,false) THEN RAISE EXCEPTION 'Konfirmasi kepemilikan nomor diperlukan'; END IF;
 SELECT * INTO m FROM public.customer_users WHERE id=_member FOR UPDATE;
 IF m.id IS NULL OR NOT coalesce(m.is_active,true) OR m.tenant_id<>'00000000-0000-0000-0000-000000000001'::uuid OR NOT EXISTS(SELECT 1 FROM public.user_roles r JOIN public.profiles p ON p.user_id=r.user_id WHERE r.user_id=_actor AND p.is_active AND r.tenant_id=m.tenant_id AND p.tenant_id=r.tenant_id AND (r.role::text IN ('ho_admin','ho_owner','1_HO_Admin','1_HO_Owner') OR (r.role::text IN ('branch_manager','sb_branch_manager','2_Hub_Branch_Manager','3_SB_Branch_Manager') AND r.branch_id=m.branch_id))) THEN RAISE EXCEPTION 'Tidak berwenang membantu akun member ini'; END IF;
 IF m.user_id IS NOT NULL AND EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=m.user_id AND role::text<>'customer') THEN RAISE EXCEPTION 'Akun staf tidak dapat diubah lewat bantuan member'; END IF;
 IF coalesce(m.phone,'')='' THEN RAISE EXCEPTION 'Nomor member belum diisi'; END IF;
 IF (SELECT count(*) FROM public.customer_access_codes WHERE created_by=_actor AND created_at>now()-interval '15 minutes')>=20 THEN RAISE EXCEPTION 'Terlalu banyak kode, coba lagi nanti'; END IF;
 UPDATE public.customer_access_codes SET consumed_at=now() WHERE member_id=m.id AND consumed_at IS NULL;
 code:=upper(encode(extensions.gen_random_bytes(4),'hex'));
 INSERT INTO public.customer_access_codes(member_id,token_hash,created_by) VALUES(m.id,encode(extensions.digest(code,'sha256'),'hex'),_actor) RETURNING id,expires_at INTO cid,expiry;
 RETURN jsonb_build_object('code',code,'expires_at',expiry);
END $$;
REVOKE ALL ON FUNCTION public.issue_customer_access_code(uuid,boolean,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.issue_customer_access_code(uuid,boolean,uuid) TO service_role;