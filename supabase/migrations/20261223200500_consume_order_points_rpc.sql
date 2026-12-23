-- Server-side idempotent point deduction for paid customer app orders.
-- Replaces broken client-side UPDATE on customer_users.points (which is revoked from authenticated).

CREATE OR REPLACE FUNCTION public.consume_order_points(_order_id uuid, _points int)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _uid uuid := auth.uid();
  _member_id uuid;
  _cur_points int;
  _order_status text;
  _order_disc numeric;
  _deduct int;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Login diperlukan'; END IF;
  IF _points IS NULL OR _points <= 0 THEN RETURN 0; END IF;

  SELECT o.user_id, o.status, COALESCE(o.discount_amount, 0), COALESCE(c.points, 0)
  INTO _member_id, _order_status, _order_disc, _cur_points
  FROM public.customer_orders o
  JOIN public.customer_users c ON c.id = o.user_id
  WHERE o.id = _order_id
    AND (c.user_id = _uid OR c.id = _uid)
  LIMIT 1;

  IF _member_id IS NULL THEN RAISE EXCEPTION 'Pesanan tidak ditemukan'; END IF;
  IF _order_status = 'pending_payment' THEN RETURN _cur_points; END IF;

  -- Idempotent per order
  IF EXISTS (
    SELECT 1 FROM public.customer_points_history
    WHERE user_id = _member_id AND source = 'order_redeem' AND reference_id = _order_id::text
  ) THEN
    RETURN _cur_points;
  END IF;

  _deduct := LEAST(_points, _cur_points, GREATEST(0, floor(_order_disc / 500)::int));
  IF _deduct <= 0 THEN RETURN _cur_points; END IF;

  INSERT INTO public.customer_points_history (user_id, change, description, source, reference_id, status)
  VALUES (_member_id, -_deduct, 'Tukar poin pada pesanan aplikasi', 'order_redeem', _order_id::text, 'redeemed');

  UPDATE public.customer_users
  SET points = GREATEST(0, COALESCE(points, 0) - _deduct),
      updated_at = now()
  WHERE id = _member_id
  RETURNING points INTO _cur_points;

  RETURN _cur_points;
END;
$$;

GRANT EXECUTE ON FUNCTION public.consume_order_points(uuid, int) TO authenticated;
