ALTER TABLE public.customer_orders ADD COLUMN IF NOT EXISTS scheduled_at timestamptz;
DROP FUNCTION IF EXISTS public.customer_create_wheels_order(uuid,jsonb,double precision,double precision,text,text);
CREATE OR REPLACE FUNCTION public.customer_create_wheels_order(_rider_profile_id uuid, _items jsonb, _lat double precision, _lng double precision, _address text, _note text, _scheduled_at timestamptz DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE mid uuid; tn uuid; oid uuid; it jsonb; pid uuid; q int; pr numeric; st int; total numeric:=0;
BEGIN
 SELECT id INTO mid FROM customer_users WHERE user_id=auth.uid() LIMIT 1;
 IF mid IS NULL THEN RAISE EXCEPTION 'Silakan masuk terlebih dahulu'; END IF;
 SELECT tenant_id INTO tn FROM profiles WHERE id=_rider_profile_id AND is_active IS NOT FALSE;
 IF tn IS NULL THEN RAISE EXCEPTION 'Rider tidak ditemukan'; END IF;
 IF jsonb_typeof(_items)<>'array' OR jsonb_array_length(_items)=0 THEN RAISE EXCEPTION 'Keranjang kosong'; END IF;
 IF _scheduled_at IS NOT NULL AND (_scheduled_at < now()+interval '15 minutes' OR _scheduled_at > now()+interval '7 days') THEN
  RAISE EXCEPTION 'Jadwal minimal 15 menit dan maksimal 7 hari dari sekarang'; END IF;
 IF EXISTS(SELECT 1 FROM customer_orders WHERE user_id=mid AND order_type='on_the_wheels' AND status IN ('pending','accepted','in_progress','arrived')) THEN
  RAISE EXCEPTION 'Kamu masih punya pesanan rider yang aktif'; END IF;
 oid:=gen_random_uuid();
 INSERT INTO customer_orders(id,user_id,rider_profile_id,order_type,status,payment_method,total_price,latitude,longitude,delivery_address,tenant_id,scheduled_at)
 VALUES(oid,mid,_rider_profile_id,'on_the_wheels','pending','pay_on_arrival',0,_lat,_lng,NULLIF(concat_ws(' • Patokan: ',NULLIF(_address,''),NULLIF(_note,'')),''),tn,_scheduled_at);
 FOR it IN SELECT * FROM jsonb_array_elements(_items) LOOP
  pid:=(it->>'product_id')::uuid; q:=GREATEST(1,(it->>'quantity')::int);
  SELECT p.price, i.stock_quantity INTO pr, st FROM products p JOIN inventory i ON i.product_id=p.id AND i.rider_id=_rider_profile_id WHERE p.id=pid FOR UPDATE OF i;
  IF pr IS NULL THEN RAISE EXCEPTION 'Menu tidak tersedia di rider ini'; END IF;
  IF st < q THEN RAISE EXCEPTION 'Stok rider tidak cukup (sisa %)', st; END IF;
  INSERT INTO customer_order_items(order_id,product_id,quantity,price) VALUES(oid,pid,q,pr::int);
  total:=total+pr*q;
 END LOOP;
 UPDATE customer_orders SET total_price=total WHERE id=oid;
 INSERT INTO order_status_history(order_id,status,notes) VALUES(oid,'pending',CASE WHEN _scheduled_at IS NULL THEN 'Customer memanggil rider' ELSE 'Pesanan terjadwal '||to_char(_scheduled_at AT TIME ZONE 'Asia/Jakarta','DD Mon HH24:MI') END);
 RETURN oid;
END $$;
REVOKE ALL ON FUNCTION public.customer_create_wheels_order(uuid,jsonb,double precision,double precision,text,text,timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.customer_create_wheels_order(uuid,jsonb,double precision,double precision,text,text,timestamptz) TO authenticated;