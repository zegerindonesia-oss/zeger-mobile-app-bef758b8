CREATE OR REPLACE FUNCTION public.rider_record_member_sale(_tx jsonb,_items jsonb,_code text) RETURNS uuid LANGUAGE plpgsql SET search_path=public AS $$
DECLARE t public.transactions; r public.loyalty_redemptions; item record; amount numeric; disc numeric;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Login diperlukan'; END IF;
 t:=jsonb_populate_record(NULL::public.transactions,_tx);
 IF t.member_id IS NULL OR t.status<>'completed' OR t.rider_id IS NULL THEN RAISE EXCEPTION 'Transaksi rider member tidak valid'; END IF;
 IF NOT public.is_rider_role() OR NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=t.rider_id AND p.user_id=auth.uid() AND p.is_active AND p.branch_id=t.branch_id AND p.tenant_id=public.current_tenant_id()) THEN RAISE EXCEPTION 'Transaksi hanya boleh dibuat oleh rider sendiri'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.customer_users c WHERE c.id=t.member_id AND c.tenant_id=public.current_tenant_id()) THEN RAISE EXCEPTION 'Member bukan milik bisnis'; END IF;
 IF jsonb_typeof(_items)<>'array' OR jsonb_array_length(_items)=0 THEN RAISE EXCEPTION 'Menu wajib diisi'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_populate_recordset(NULL::public.transaction_items,_items) i LEFT JOIN public.products p ON p.id=i.product_id WHERE i.quantity IS NULL OR i.quantity<=0 OR i.unit_price IS NULL OR i.unit_price<0 OR i.total_price IS DISTINCT FROM i.quantity*i.unit_price OR p.id IS NULL OR p.tenant_id<>public.current_tenant_id()) THEN RAISE EXCEPTION 'Menu atau nominal tidak valid'; END IF;
 SELECT sum(i.total_price) INTO amount FROM jsonb_populate_recordset(NULL::public.transaction_items,_items) i;
 IF t.total_amount IS DISTINCT FROM amount OR t.final_amount IS DISTINCT FROM greatest(0,t.total_amount-t.discount_amount) THEN RAISE EXCEPTION 'Total transaksi tidak sesuai'; END IF;
 SELECT * INTO r FROM public.loyalty_redemptions WHERE code=upper(trim(_code)) AND member_id=t.member_id;
 IF NOT FOUND OR r.status<>'active' OR r.expires_at<now() OR amount<r.min_transaction THEN RAISE EXCEPTION 'Voucher tidak dapat dipakai'; END IF;
 disc:=CASE WHEN r.discount_type='percentage' THEN amount*r.discount_value/100 ELSE r.discount_value END;
 IF r.product_id IS NOT NULL THEN SELECT least(disc,coalesce(sum(i.total_price),0)) INTO disc FROM jsonb_populate_recordset(NULL::public.transaction_items,_items) i WHERE i.product_id=r.product_id; END IF;
 IF r.max_discount IS NOT NULL THEN disc:=least(disc,r.max_discount); END IF;
 disc:=least(greatest(round(disc),0),amount);
 IF disc<=0 OR t.discount_amount IS DISTINCT FROM disc THEN RAISE EXCEPTION 'Potongan harus sesuai reward diskon'; END IF;
 FOR item IN SELECT i.product_id,sum(i.quantity)::integer AS quantity FROM jsonb_populate_recordset(NULL::public.transaction_items,_items) i GROUP BY i.product_id ORDER BY i.product_id LOOP
 PERFORM public.decrement_rider_stock(t.rider_id,item.product_id,item.quantity);
 END LOOP;
 INSERT INTO public.transactions(id,transaction_number,total_amount,discount_amount,final_amount,payment_method,payment_proof_url,status,rider_id,branch_id,customer_id,transaction_latitude,transaction_longitude,location_name,member_id,source_type)
 VALUES(t.id,t.transaction_number,t.total_amount,t.discount_amount,t.final_amount,t.payment_method,t.payment_proof_url,t.status,t.rider_id,t.branch_id,t.customer_id,t.transaction_latitude,t.transaction_longitude,t.location_name,t.member_id,'rider');
 INSERT INTO public.transaction_items(transaction_id,product_id,quantity,unit_price,total_price) SELECT t.id,product_id,quantity,unit_price,total_price FROM jsonb_populate_recordset(NULL::public.transaction_items,_items);
 IF public.use_redemption(_code,amount,'rider',t.id::text) IS DISTINCT FROM disc THEN RAISE EXCEPTION 'Nilai voucher berubah, ulangi pembayaran'; END IF;
 RETURN t.id;
END $$;
CREATE OR REPLACE FUNCTION public.use_redemption(_code text,_amount numeric,_channel text,_reference text DEFAULT NULL) RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.loyalty_redemptions; t public.transactions; disc numeric;
BEGIN
 IF auth.uid() IS NULL OR _channel IS DISTINCT FROM 'rider' THEN RAISE EXCEPTION 'Voucher harus dipakai melalui pembayaran transaksi'; END IF;
 SELECT * INTO r FROM public.loyalty_redemptions WHERE code=upper(trim(_code)) FOR UPDATE;
 IF NOT FOUND OR r.status<>'active' OR r.expires_at<now() THEN RAISE EXCEPTION 'Voucher tidak aktif'; END IF;
 SELECT * INTO t FROM public.transactions WHERE id::text=_reference AND member_id=r.member_id AND status='completed' AND is_voided=false;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.profiles p JOIN public.customer_users c ON c.id=r.member_id WHERE p.id=t.rider_id AND p.user_id=auth.uid() AND p.is_active AND p.tenant_id=c.tenant_id AND c.tenant_id=public.current_tenant_id()) THEN RAISE EXCEPTION 'Transaksi rider tidak sesuai'; END IF;
 IF _amount IS DISTINCT FROM t.total_amount OR _amount<r.min_transaction THEN RAISE EXCEPTION 'Nilai belanja tidak sesuai'; END IF;
 disc:=CASE WHEN r.discount_type='percentage' THEN _amount*r.discount_value/100 ELSE r.discount_value END;
 IF r.product_id IS NOT NULL THEN SELECT least(disc,coalesce(sum(i.total_price),0)) INTO disc FROM public.transaction_items i WHERE i.transaction_id=t.id AND i.product_id=r.product_id; END IF;
 IF r.max_discount IS NOT NULL THEN disc:=least(disc,r.max_discount); END IF;
 disc:=least(greatest(round(disc),0),_amount);
 IF disc<=0 OR t.discount_amount IS DISTINCT FROM disc OR t.final_amount IS DISTINCT FROM _amount-disc THEN RAISE EXCEPTION 'Potongan tidak sesuai voucher'; END IF;
 UPDATE public.loyalty_redemptions SET status='used',used_at=now(),used_channel=_channel,used_reference=_reference,used_amount=disc,updated_at=now() WHERE id=r.id;
 RETURN disc;
END $$;
REVOKE ALL ON FUNCTION public.use_redemption(text,numeric,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.use_redemption(text,numeric,text,text) TO authenticated;
DO $$ DECLARE def text; BEGIN
 SELECT pg_get_functiondef('public.pos_record_member_sale(jsonb,jsonb)'::regprocedure) INTO def;
 def:=replace(def,' IF t.member_id IS NULL',$g$ IF NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=t.kasir_id AND p.user_id=auth.uid() AND p.branch_id=t.branch_id AND p.is_active AND p.tenant_id=public.current_tenant_id()) OR NOT public.staff_can_search_members() THEN RAISE EXCEPTION 'Kasir atau cabang tidak sesuai'; END IF;
 IF EXISTS(SELECT 1 FROM public.pos_transactions WHERE id=t.id AND status='paid') THEN RAISE EXCEPTION 'Transaksi sudah lunas'; END IF;
 IF t.member_id IS NULL$g$);
 EXECUTE def;
 SELECT pg_get_functiondef('public.redeem_loyalty_reward(uuid,uuid)'::regprocedure) INTO def;
 def:=replace(def,'  new_code :=',$g$  IF d_value<=0 OR d_value IS NULL OR (d_type='percentage' AND d_value>100) OR d_min<0 OR d_max<0 OR hrs<=0 THEN RAISE EXCEPTION 'Nilai reward belum dikonfigurasi dengan benar'; END IF;
  IF p_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.products p JOIN public.customer_users c ON c.id=_member_id WHERE p.id=p_id AND p.tenant_id=c.tenant_id) THEN RAISE EXCEPTION 'Menu reward bukan milik bisnis'; END IF;
  new_code :=$g$);
 EXECUTE def;
END $$;