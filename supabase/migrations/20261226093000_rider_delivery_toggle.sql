-- Rider Delivery On/Off toggle: default ON (true).
-- When turned OFF by a rider, get-nearby-riders hides them from the Customer App.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS delivery_enabled BOOLEAN NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.set_rider_delivery_enabled(_enabled boolean)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _uid uuid := auth.uid();
  _val boolean := COALESCE(_enabled, true);
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Login diperlukan';
  END IF;

  UPDATE public.profiles
  SET delivery_enabled = _val,
      updated_at = now()
  WHERE user_id = _uid;

  RETURN _val;
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_rider_delivery_enabled(boolean) TO authenticated;
