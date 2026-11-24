CREATE OR REPLACE FUNCTION public.rider_record_member_sale(_tx jsonb,_items jsonb,_code text) RETURNS uuid LANGUAGE plpgsql SET search_path=public AS $$
DECLARE t public.transactions;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Login diperlukan'; END IF;
 t:=jsonb_populate_record(NULL::public.transactions,_tx);
 IF t.member_id IS NULL OR t.status<>'completed' OR t.rider_id IS NULL THEN RAISE EXCEPTION 'Transaksi rider member tidak valid'; END IF;
 IF jsonb_typeof(_items)<>'array' OR jsonb_array_length(_items)=0 THEN RAISE EXCEPTION 'Menu wajib diisi'; END IF;
 INSERT INTO public.transactions(id,transaction_number,total_amount,discount_amount,final_amount,payment_method,payment_proof_url,status,rider_id,branch_id,customer_id,transaction_latitude,transaction_longitude,location_name,member_id,source_type)
 VALUES(t.id,t.transaction_number,t.total_amount,t.discount_amount,t.final_amount,t.payment_method,t.payment_proof_url,t.status,t.rider_id,t.branch_id,t.customer_id,t.transaction_latitude,t.transaction_longitude,t.location_name,t.member_id,'rider');
 INSERT INTO public.transaction_items(transaction_id,product_id,quantity,unit_price,total_price)
 SELECT t.id,product_id,quantity,unit_price,total_price FROM jsonb_populate_recordset(NULL::public.transaction_items,_items);
 PERFORM public.use_redemption(_code,t.total_amount,'rider',t.id::text);
 RETURN t.id;
END $$;
REVOKE ALL ON FUNCTION public.rider_record_member_sale(jsonb,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rider_record_member_sale(jsonb,jsonb,text) TO authenticated;