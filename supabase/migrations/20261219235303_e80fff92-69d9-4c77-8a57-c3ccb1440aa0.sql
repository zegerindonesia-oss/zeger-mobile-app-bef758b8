ALTER POLICY "Members read own onboarding claims" ON public.customer_onboarding_claims USING(user_id=(select auth.uid()));
ALTER POLICY "Managers manage onboarding point settings" ON public.app_settings USING(setting_key IN ('welcome.points','registration.points') AND EXISTS(SELECT 1 FROM public.profiles p WHERE p.user_id=(select auth.uid()) AND p.role::text IN ('ho_admin','ho_owner','1_HO_Admin','1_HO_Owner','branch_manager','2_Hub_Branch_Manager'))) WITH CHECK(setting_key IN ('welcome.points','registration.points') AND setting_type='customer_app' AND EXISTS(SELECT 1 FROM public.profiles p WHERE p.user_id=(select auth.uid()) AND p.role::text IN ('ho_admin','ho_owner','1_HO_Admin','1_HO_Owner','branch_manager','2_Hub_Branch_Manager')));
DO $$
DECLARE uid uuid; mid uuid; result integer; total integer; passed boolean:=false;
BEGIN
 IF has_function_privilege('anon','public.claim_welcome_points()','EXECUTE') THEN RAISE EXCEPTION 'anon must not claim'; END IF;
 SELECT id INTO uid FROM auth.users WHERE NOT EXISTS(SELECT 1 FROM public.customer_users cu WHERE cu.user_id=auth.users.id) AND NOT EXISTS(SELECT 1 FROM public.customer_onboarding_claims c WHERE c.user_id=auth.users.id) LIMIT 1;
 IF uid IS NULL THEN RAISE EXCEPTION 'No isolated existing identity available for rollback-only test'; END IF;
 BEGIN
  PERFORM set_config('request.jwt.claim.sub',uid::text,true);
  UPDATE public.app_settings SET setting_value='{"enabled":true,"points":5}' WHERE setting_key='registration.points';
  UPDATE public.app_settings SET setting_value='{"enabled":true,"points":4}' WHERE setting_key='welcome.points';
  INSERT INTO public.customer_users(user_id,name,role) VALUES(uid,'Member','customer') RETURNING id INTO mid;
  SELECT points INTO total FROM public.customer_users WHERE id=mid;
  IF total<>5 THEN RAISE EXCEPTION 'Registration expected 5, got %',total; END IF;
  BEGIN
   PERFORM public.claim_welcome_points(); RAISE EXCEPTION 'Incomplete profile accepted';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'profil belum lengkap' THEN RAISE; END IF; END;
  UPDATE public.customer_users SET name='Uji Bonus',birthday='2000-01-01',gender='male' WHERE id=mid;
  result:=public.claim_welcome_points(); IF result<>4 THEN RAISE EXCEPTION 'Profile expected 4, got %',result; END IF;
  result:=public.claim_welcome_points(); IF result<>0 THEN RAISE EXCEPTION 'Profile claimed twice'; END IF;
  SELECT points INTO total FROM public.customer_users WHERE id=mid; IF total<>9 THEN RAISE EXCEPTION 'Total expected 9, got %',total; END IF;
  IF (SELECT count(*) FROM public.customer_notifications WHERE user_id=mid)<>2 THEN RAISE EXCEPTION 'Both bonus notifications required'; END IF;
  DELETE FROM public.customer_users WHERE id=mid;
  INSERT INTO public.customer_users(user_id,name,role,birthday,gender) VALUES(uid,'Uji Bonus','customer','2000-01-01','male') RETURNING id INTO mid;
  SELECT points INTO total FROM public.customer_users WHERE id=mid; IF total<>0 OR public.claim_welcome_points()<>0 THEN RAISE EXCEPTION 'Recreated account repeated bonuses'; END IF;
  passed:=true; RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='rollback test';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
 IF NOT passed THEN RAISE EXCEPTION 'Tests did not finish'; END IF;
END $$;