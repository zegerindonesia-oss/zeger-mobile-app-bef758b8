CREATE OR REPLACE FUNCTION public.claim_customer_courier_booking(_order uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE claimed uuid;
BEGIN
  UPDATE public.customer_orders
  SET courier_status = 'booking', courier_updated_at = now()
  WHERE id = _order
    AND order_type = 'outlet_delivery'
    AND status IN ('pending', 'accepted', 'confirmed', 'preparing', 'ready')
    AND payment_method IN ('doku', 'voucher')
    AND courier_code IN ('grab', 'gojek')
    AND courier_service_code IS NOT NULL
    AND courier_service_code <> ''
    AND courier_order_id IS NULL
    AND (courier_status IS NULL OR courier_status IN ('pending', 'booking_failed'))
  RETURNING id INTO claimed;
  RETURN claimed IS NOT NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_customer_courier_booking(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_customer_courier_booking(uuid) TO service_role;