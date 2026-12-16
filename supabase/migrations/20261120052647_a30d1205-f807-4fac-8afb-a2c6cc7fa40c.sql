CREATE OR REPLACE FUNCTION public.handle_order_status_change()
RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
  IF NEW.status = 'cancelled' AND OLD.status IS DISTINCT FROM 'cancelled' THEN
    UPDATE stock_reservations SET status='cancelled', cancelled_at=now()
    WHERE reference_type='customer_order' AND reference_id=NEW.id AND status='active';
    UPDATE inventory i SET reserved_quantity = COALESCE((
      SELECT SUM(r.quantity) FROM stock_reservations r
      WHERE r.product_id=i.product_id AND r.status='active'
        AND ((r.rider_id=i.rider_id) OR (r.branch_id=i.branch_id AND r.rider_id IS NULL AND i.rider_id IS NULL))
    ),0)
    WHERE i.product_id IN (SELECT product_id FROM stock_reservations WHERE reference_type='customer_order' AND reference_id=NEW.id);
  END IF;
  IF NEW.status='completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
    PERFORM fulfill_stock_reservation(NEW.id);
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.customer_cancel_order(_order uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE o customer_orders;
BEGIN
 SELECT * INTO o FROM customer_orders WHERE id=_order FOR UPDATE;
 IF o.id IS NULL OR NOT EXISTS(SELECT 1 FROM customer_users WHERE id=o.user_id AND user_id=auth.uid()) THEN RAISE EXCEPTION 'Pesanan tidak ditemukan'; END IF;
 IF NOT (o.status IN ('pending','pending_payment','accepted')
      OR (o.order_type='on_the_wheels' AND o.status IN ('in_progress','arrived'))) THEN
   RAISE EXCEPTION 'Pesanan sudah diproses, tidak bisa dibatalkan';
 END IF;
 UPDATE customer_orders SET status='cancelled' WHERE id=_order;
 INSERT INTO order_status_history(order_id,status,notes) VALUES(_order,'cancelled','Dibatalkan customer');
END $$;
REVOKE ALL ON FUNCTION public.customer_cancel_order(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.customer_cancel_order(uuid) TO authenticated;