CREATE OR REPLACE FUNCTION public.ensure_pin_customer(_name text DEFAULT 'Member') RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE uid uuid:=auth.uid(); em text; ph text; mid uuid; other_owner uuid;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Login diperlukan'; END IF;
 SELECT lower(email) INTO em FROM auth.users WHERE id=uid;
 IF em !~ '^[0-9]{8,15}@member\.zegercoffee\.com$' THEN RAISE EXCEPTION 'Akun bukan akun PIN'; END IF;
 ph:=split_part(em,'@',1);
 PERFORM pg_advisory_xact_lock(hashtextextended(ph,0));
 SELECT id INTO mid FROM public.customer_users WHERE user_id=uid;
 IF mid IS NOT NULL THEN RETURN mid; END IF;
 SELECT id,user_id INTO mid,other_owner FROM public.customer_users WHERE regexp_replace(phone,'\D','','g') IN (ph,'0'||substr(ph,3)) LIMIT 1 FOR UPDATE;
 IF mid IS NOT NULL THEN
  -- Unverified PIN sign-up must never take over an existing member record (points).
  RAISE EXCEPTION 'Nomor ini sudah tercatat sebagai member. Hubungi Zeger Care via WhatsApp untuk aktivasi akun.';
 END IF;
 INSERT INTO public.customer_users(user_id,phone,name,role) VALUES(uid,ph,coalesce(nullif(trim(_name),''),'Member'),'customer') RETURNING id INTO mid;
 RETURN mid;
END $$;
REVOKE ALL ON FUNCTION public.ensure_pin_customer(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_pin_customer(text) TO authenticated;