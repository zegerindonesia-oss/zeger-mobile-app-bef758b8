-- Fix redeem_referral: resolve customer_users by user_id/id, honor dynamic prefix/reward_points,
-- isolate by tenant_id, and ACTUALLY credit customer_users.points for both referrer and referee.

CREATE OR REPLACE FUNCTION public.redeem_referral(_code text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _auth_uid uuid := auth.uid();
  _me uuid;
  _tenant uuid;
  _referrer uuid;
  _reward int := 50;
  _prefix text := 'ZG-';
  _clean text := upper(trim(COALESCE(_code, '')));
  _ref uuid;
BEGIN
  IF _auth_uid IS NULL THEN
    RAISE EXCEPTION 'Silakan login terlebih dahulu';
  END IF;

  IF _clean = '' THEN
    RAISE EXCEPTION 'Kode referral tidak boleh kosong';
  END IF;

  -- Resolve current customer record (supports both phone-PIN and legacy auth users)
  SELECT id, tenant_id INTO _me, _tenant
  FROM public.customer_users
  WHERE user_id = _auth_uid OR id = _auth_uid
  ORDER BY (user_id = _auth_uid) DESC
  LIMIT 1;

  IF _me IS NULL THEN
    RAISE EXCEPTION 'Akun member tidak ditemukan';
  END IF;

  IF EXISTS (SELECT 1 FROM public.customer_referrals WHERE referee_id = _me OR referee_id = _auth_uid) THEN
    RAISE EXCEPTION 'Kamu sudah pernah menggunakan kode referral';
  END IF;

  -- Read dynamic prefix & reward points from app_settings
  BEGIN
    SELECT COALESCE(NULLIF(trim(both '"' from setting_value::text), ''), 'ZG-')
    INTO _prefix
    FROM public.app_settings
    WHERE setting_key = 'referral.code_prefix' AND is_active = true
    LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    _prefix := 'ZG-';
  END;

  BEGIN
    SELECT GREATEST(1, COALESCE((setting_value #>> '{}')::int, 50))
    INTO _reward
    FROM public.app_settings
    WHERE setting_key = 'referral.reward_points' AND is_active = true
    LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    _reward := 50;
  END;

  -- Match referrer within the same tenant by prefix+id6, ZG-+id6, or member_code
  SELECT id INTO _referrer
  FROM public.customer_users
  WHERE tenant_id = _tenant
    AND id <> _me
    AND (
      upper(_prefix || substring(id::text from 1 for 6)) = _clean
      OR upper('ZG-' || substring(id::text from 1 for 6)) = _clean
      OR upper(COALESCE(member_code, '')) = _clean
    )
  LIMIT 1;

  IF _referrer IS NULL THEN
    RAISE EXCEPTION 'Kode referral tidak valid atau tidak ditemukan';
  END IF;

  INSERT INTO public.customer_referrals (referrer_id, referee_id, code, reward_points, status)
  VALUES (_referrer, _me, _clean, _reward, 'granted')
  RETURNING id INTO _ref;

  -- Record points history for both owner of the code and the new member
  INSERT INTO public.customer_points_history (user_id, change, description, source, reference_id, status)
  VALUES
    (_referrer, _reward, 'Bonus referral teman', 'referral', _ref::text, 'earned'),
    (_me, _reward, 'Bonus daftar pakai kode referral', 'referral', _ref::text, 'earned');

  -- Credit live points on customer_users (read by Customer App, POS, and CRM)
  UPDATE public.customer_users
  SET points = COALESCE(points, 0) + _reward,
      updated_at = now()
  WHERE id IN (_referrer, _me);

  -- Keep legacy customer_loyalty table in sync if rows exist
  UPDATE public.customer_loyalty
  SET points_balance = COALESCE(points_balance, 0) + _reward,
      total_earned_points = COALESCE(total_earned_points, 0) + _reward,
      updated_at = now()
  WHERE customer_id IN (_referrer, _me);

  RETURN _ref;
END;
$$;
