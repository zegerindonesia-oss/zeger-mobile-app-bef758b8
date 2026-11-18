CREATE OR REPLACE FUNCTION public.pos_can_handle_branch(_branch uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT EXISTS (SELECT 1 FROM profiles p WHERE p.user_id = auth.uid() AND p.branch_id = _branch)
      OR has_role('ho_admin'::user_role) OR has_role('ho_owner'::user_role)
$$;

CREATE OR REPLACE FUNCTION public.pos_app_orders(_branch uuid)
RETURNS TABLE(id uuid, status text, order_type text, total_price numeric, payment_method text, created_at timestamptz, customer_name text, customer_phone text, notes text, items jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NOT pos_can_handle_branch(_branch) THEN RAISE EXCEPTION 'not allowed'; END IF;
  RETURN QUERY
  SELECT o.id, o.status::text, o.order_type::text, o.total_price::numeric, o.payment_method::text, o.created_at,
         cu.name::text, cu.phone::text, NULL::text,
         COALESCE((SELECT jsonb_agg(jsonb_build_object('product_id', i.product_id, 'name', pr.name, 'category', pr.category, 'qty', i.quantity, 'price', i.price, 'options', i.custom_options))
                   FROM customer_order_items i LEFT JOIN products pr ON pr.id = i.product_id WHERE i.order_id = o.id), '[]'::jsonb)
  FROM customer_orders o LEFT JOIN customer_users cu ON cu.id = o.user_id
  WHERE o.outlet_id = _branch AND o.table_number IS NULL
    AND o.status IN ('pending','accepted','preparing','ready')
    AND o.created_at > now() - interval '24 hours'
  ORDER BY o.created_at;
END $$;

CREATE OR REPLACE FUNCTION public.pos_app_order_set_status(_order uuid, _status text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b uuid;
BEGIN
  IF _status NOT IN ('preparing','ready','completed','cancelled') THEN RAISE EXCEPTION 'bad status'; END IF;
  SELECT outlet_id INTO b FROM customer_orders WHERE id = _order;
  IF b IS NULL OR NOT pos_can_handle_branch(b) THEN RAISE EXCEPTION 'not allowed'; END IF;
  UPDATE customer_orders SET status = _status WHERE id = _order;
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.notify_customer_order_status() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid; t text; m text;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
  SELECT user_id INTO uid FROM customer_users WHERE id = NEW.user_id;
  IF uid IS NULL THEN RETURN NEW; END IF;
  IF NEW.status = 'pending' AND OLD.status = 'pending_payment' THEN t := 'Pembayaran berhasil'; m := 'Pesananmu sudah dibayar dan dikirim ke outlet.';
  ELSIF NEW.status = 'preparing' THEN t := 'Pesanan sedang dibuat ☕'; m := 'Barista sedang menyiapkan pesananmu.';
  ELSIF NEW.status = 'ready' THEN t := 'Pesananmu sudah siap! 🎉'; m := 'Silakan ambil pesananmu di kasir.';
  ELSIF NEW.status = 'cancelled' THEN t := 'Pesanan dibatalkan'; m := 'Hubungi outlet bila ada pertanyaan.';
  ELSE RETURN NEW; END IF;
  INSERT INTO customer_notifications(user_id, title, body, link, show_popup) VALUES (uid, t, m, '/customer-app?tab=orders', NEW.status = 'ready');
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_notify_customer_order_status ON public.customer_orders;
CREATE TRIGGER trg_notify_customer_order_status AFTER UPDATE OF status ON public.customer_orders
FOR EACH ROW EXECUTE FUNCTION public.notify_customer_order_status();

REVOKE ALL ON FUNCTION public.pos_app_orders(uuid), public.pos_app_order_set_status(uuid,text), public.pos_can_handle_branch(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.pos_app_orders(uuid), public.pos_app_order_set_status(uuid,text), public.pos_can_handle_branch(uuid) TO authenticated, service_role;