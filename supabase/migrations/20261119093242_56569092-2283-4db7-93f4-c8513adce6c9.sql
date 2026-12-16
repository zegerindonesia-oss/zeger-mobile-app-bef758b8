CREATE OR REPLACE FUNCTION public.customer_create_wheels_order(_rider_profile_id uuid, _items jsonb, _lat double precision, _lng double precision, _address text, _note text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE mid uuid; tn uuid; oid uuid; it jsonb; pid uuid; q int; pr numeric; st int; total numeric:=0;
BEGIN
 SELECT id INTO mid FROM customer_users WHERE user_id=auth.uid() LIMIT 1;
 IF mid IS NULL THEN RAISE EXCEPTION 'Silakan masuk terlebih dahulu'; END IF;
 SELECT tenant_id INTO tn FROM profiles WHERE id=_rider_profile_id AND is_active IS NOT FALSE;
 IF tn IS NULL THEN RAISE EXCEPTION 'Rider tidak ditemukan'; END IF;
 IF jsonb_typeof(_items)<>'array' OR jsonb_array_length(_items)=0 THEN RAISE EXCEPTION 'Keranjang kosong'; END IF;
 IF EXISTS(SELECT 1 FROM customer_orders WHERE user_id=mid AND order_type='on_the_wheels' AND status IN ('pending','accepted','in_progress','arrived')) THEN
  RAISE EXCEPTION 'Kamu masih punya pesanan rider yang aktif'; END IF;
 oid:=gen_random_uuid();
 INSERT INTO customer_orders(id,user_id,rider_profile_id,order_type,status,payment_method,total_price,latitude,longitude,delivery_address,tenant_id)
 VALUES(oid,mid,_rider_profile_id,'on_the_wheels','pending','pay_on_arrival',0,_lat,_lng,NULLIF(concat_ws(' • Patokan: ',NULLIF(_address,''),NULLIF(_note,'')),''),tn);
 FOR it IN SELECT * FROM jsonb_array_elements(_items) LOOP
  pid:=(it->>'product_id')::uuid; q:=GREATEST(1,(it->>'quantity')::int);
  SELECT p.price, i.stock_quantity INTO pr, st FROM products p JOIN inventory i ON i.product_id=p.id AND i.rider_id=_rider_profile_id WHERE p.id=pid;
  IF pr IS NULL THEN RAISE EXCEPTION 'Menu tidak tersedia di rider ini'; END IF;
  IF st < q THEN RAISE EXCEPTION 'Stok rider tidak cukup (sisa %)', st; END IF;
  INSERT INTO customer_order_items(order_id,product_id,quantity,price) VALUES(oid,pid,q,pr::int);
  total:=total+pr*q;
 END LOOP;
 UPDATE customer_orders SET total_price=total WHERE id=oid;
 INSERT INTO order_status_history(order_id,status,notes) VALUES(oid,'pending','Customer memanggil rider');
 RETURN oid;
END $$;

CREATE OR REPLACE FUNCTION public.customer_cancel_order(_order uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE o customer_orders;
BEGIN
 SELECT * INTO o FROM customer_orders WHERE id=_order FOR UPDATE;
 IF o.id IS NULL OR NOT EXISTS(SELECT 1 FROM customer_users WHERE id=o.user_id AND user_id=auth.uid()) THEN RAISE EXCEPTION 'Pesanan tidak ditemukan'; END IF;
 IF o.status NOT IN ('pending','pending_payment') THEN RAISE EXCEPTION 'Pesanan sudah diproses, tidak bisa dibatalkan'; END IF;
 UPDATE customer_orders SET status='cancelled' WHERE id=_order;
 INSERT INTO order_status_history(order_id,status,notes) VALUES(_order,'cancelled','Dibatalkan customer');
END $$;

CREATE OR REPLACE FUNCTION public.rider_complete_wheels_order(_order uuid, _payment text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE o customer_orders; me profiles; tx uuid; r record;
BEGIN
 IF _payment NOT IN ('cash','qris') THEN RAISE EXCEPTION 'Metode bayar tidak valid'; END IF;
 SELECT * INTO me FROM profiles WHERE user_id=auth.uid() LIMIT 1;
 SELECT * INTO o FROM customer_orders WHERE id=_order FOR UPDATE;
 IF o.id IS NULL OR me.id IS NULL OR o.rider_profile_id<>me.id THEN RAISE EXCEPTION 'Pesanan tidak ditemukan'; END IF;
 IF o.status NOT IN ('accepted','in_progress','arrived') THEN RAISE EXCEPTION 'Status pesanan tidak bisa diselesaikan'; END IF;
 INSERT INTO transactions(transaction_number,total_amount,discount_amount,final_amount,payment_method,status,rider_id,branch_id,member_id,notes,tenant_id,transaction_latitude,transaction_longitude)
 VALUES('APP-'||to_char(now(),'YYYYMMDDHH24MISS')||'-'||left(o.id::text,4),o.total_price,0,o.total_price,_payment,'completed',me.id,me.branch_id,NULL,'Pesanan Zeger App #'||left(o.id::text,8),o.tenant_id,o.latitude,o.longitude)
 RETURNING id INTO tx;
 FOR r IN SELECT product_id, sum(quantity)::int q, max(price) p FROM customer_order_items WHERE order_id=_order GROUP BY product_id LOOP
  INSERT INTO transaction_items(transaction_id,product_id,quantity,unit_price,total_price) VALUES(tx,r.product_id,r.q,r.p,r.p*r.q);
  PERFORM decrement_rider_stock(me.id,r.product_id,r.q);
 END LOOP;
 UPDATE customer_orders SET status='delivered', payment_method=_payment WHERE id=_order;
 INSERT INTO order_status_history(order_id,status,notes) VALUES(_order,'delivered','Dibayar '||upper(_payment)||' & diserahkan');
 RETURN tx;
END $$;

REVOKE ALL ON FUNCTION public.customer_create_wheels_order(uuid,jsonb,double precision,double precision,text,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.customer_cancel_order(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rider_complete_wheels_order(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.customer_create_wheels_order(uuid,jsonb,double precision,double precision,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.customer_cancel_order(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rider_complete_wheels_order(uuid,text) TO authenticated;