CREATE OR REPLACE FUNCTION public.rider_complete_wheels_order(_order uuid, _payment text, _items jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE o customer_orders; me profiles; tx uuid; r record; tot numeric := 0;
BEGIN
 IF _payment NOT IN ('cash','qris') THEN RAISE EXCEPTION 'Metode bayar tidak valid'; END IF;
 IF _items IS NULL OR jsonb_array_length(_items)=0 THEN RAISE EXCEPTION 'Belum ada menu'; END IF;
 SELECT * INTO me FROM profiles WHERE user_id=auth.uid() LIMIT 1;
 SELECT * INTO o FROM customer_orders WHERE id=_order FOR UPDATE;
 IF o.id IS NULL OR me.id IS NULL OR o.rider_profile_id<>me.id THEN RAISE EXCEPTION 'Pesanan tidak ditemukan'; END IF;
 IF o.status NOT IN ('accepted','in_progress','arrived') THEN RAISE EXCEPTION 'Status pesanan tidak bisa diselesaikan'; END IF;
 CREATE TEMP TABLE _fi ON COMMIT DROP AS
  SELECT p.id product_id, sum(least(greatest((e->>'quantity')::int,0),99))::int q, max(p.price) p
  FROM jsonb_array_elements(_items) e JOIN products p ON p.id=(e->>'product_id')::uuid AND p.tenant_id=o.tenant_id
  GROUP BY p.id HAVING sum((e->>'quantity')::int)>0;
 IF NOT EXISTS(SELECT 1 FROM _fi) THEN RAISE EXCEPTION 'Menu tidak valid'; END IF;
 SELECT sum(p*q) INTO tot FROM _fi;
 DELETE FROM customer_order_items WHERE order_id=_order;
 INSERT INTO customer_order_items(order_id,product_id,quantity,price) SELECT _order,product_id,q,p FROM _fi;
 UPDATE customer_orders SET total_price=tot WHERE id=_order;
 INSERT INTO transactions(transaction_number,total_amount,discount_amount,final_amount,payment_method,status,rider_id,branch_id,member_id,notes,tenant_id,transaction_latitude,transaction_longitude)
 VALUES('APP-'||to_char(now(),'YYYYMMDDHH24MISS')||'-'||left(o.id::text,4),tot,0,tot,_payment,'completed',me.id,me.branch_id,NULL,'Pesanan Zeger App #'||left(o.id::text,8),o.tenant_id,o.latitude,o.longitude)
 RETURNING id INTO tx;
 FOR r IN SELECT * FROM _fi LOOP
  INSERT INTO transaction_items(transaction_id,product_id,quantity,unit_price,total_price) VALUES(tx,r.product_id,r.q,r.p,r.p*r.q);
  PERFORM decrement_rider_stock(me.id,r.product_id,r.q);
 END LOOP;
 UPDATE customer_orders SET status='delivered', payment_method=_payment WHERE id=_order;
 INSERT INTO order_status_history(order_id,status,notes) VALUES(_order,'delivered','Final oleh rider, dibayar '||upper(_payment));
 RETURN tx;
END $$;
REVOKE ALL ON FUNCTION public.rider_complete_wheels_order(uuid,text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rider_complete_wheels_order(uuid,text,jsonb) TO authenticated;