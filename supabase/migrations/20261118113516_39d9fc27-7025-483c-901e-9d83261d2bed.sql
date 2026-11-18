CREATE OR REPLACE FUNCTION public.pos_can_handle_branch(_branch uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
SELECT auth.uid() IS NOT NULL AND EXISTS (
 SELECT 1 FROM public.branches b JOIN public.user_roles r ON r.tenant_id=b.tenant_id AND r.user_id=auth.uid()
 JOIN public.profiles p ON p.user_id=r.user_id AND p.is_active
 WHERE b.id=_branch AND (
 r.role IN ('ho_admin','ho_owner','1_HO_Admin','1_HO_Owner') OR
 (COALESCE(r.branch_id,p.branch_id)=b.id AND r.role IN ('branch_manager','sb_branch_manager','bh_staff','bh_kasir','sb_kasir','2_Hub_Branch_Manager','2_Hub_Staff','2_Hub_Kasir','3_SB_Branch_Manager','3_SB_Staff','3_SB_Kasir'))));
$$;
REVOKE ALL ON FUNCTION public.pos_can_handle_branch(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pos_can_handle_branch(uuid) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.pos_app_order_branches() RETURNS TABLE(id uuid,name text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT b.id,b.name FROM public.branches b WHERE b.is_active AND public.pos_can_handle_branch(b.id) ORDER BY b.name $$;
REVOKE ALL ON FUNCTION public.pos_app_order_branches() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pos_app_order_branches() TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.submit_customer_qris_proof(_order uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.customer_orders;
BEGIN
 SELECT * INTO o FROM public.customer_orders WHERE id=_order FOR UPDATE;
 IF o.id IS NULL OR NOT EXISTS(SELECT 1 FROM public.customer_users cu WHERE cu.id=o.user_id AND cu.user_id=auth.uid()) THEN RAISE EXCEPTION 'Pesanan tidak ditemukan'; END IF;
 IF o.status='pending' AND o.payment_method='qris_manual' THEN RETURN true; END IF;
 IF o.status<>'pending_payment' THEN RAISE EXCEPTION 'Pesanan sudah diproses'; END IF;
 IF NOT EXISTS(SELECT 1 FROM storage.objects s WHERE s.bucket_id='payment-proofs' AND s.name='app-orders/'||_order::text||'.jpg') THEN RAISE EXCEPTION 'Bukti bayar belum terunggah'; END IF;
 UPDATE public.customer_orders SET payment_method='qris_manual',status='pending' WHERE id=_order;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.submit_customer_qris_proof(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.submit_customer_qris_proof(uuid) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.pos_app_order_set_status(_order uuid,_status text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.customer_orders;
BEGIN
 SELECT * INTO o FROM public.customer_orders WHERE id=_order FOR UPDATE;
 IF o.id IS NULL OR NOT public.pos_can_handle_branch(o.outlet_id) THEN RAISE EXCEPTION 'Cabang tidak diizinkan'; END IF;
 IF o.order_type NOT IN ('outlet_pickup','outlet_delivery') OR o.table_number IS NOT NULL THEN RAISE EXCEPTION 'Jenis pesanan tidak didukung'; END IF;
 IF o.status=_status THEN RETURN false; END IF;
 IF NOT ((o.status IN ('pending','accepted') AND _status='preparing') OR (o.status='preparing' AND _status='ready') OR (o.status='ready' AND _status='completed') OR (o.status='pending' AND _status='cancelled')) THEN RAISE EXCEPTION 'Urutan status pesanan tidak valid'; END IF;
 UPDATE public.customer_orders SET status=_status WHERE id=_order;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.pos_app_order_set_status(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pos_app_order_set_status(uuid,text) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.notify_customer_order_status() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid;t text;m text;
BEGIN
 IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
 SELECT user_id INTO uid FROM public.customer_users WHERE id=NEW.user_id;
 IF uid IS NULL THEN RETURN NEW; END IF;
 IF NEW.status='pending' AND OLD.status='pending_payment' THEN
  t:=CASE WHEN NEW.payment_method='qris_manual' THEN 'Bukti bayar terkirim' ELSE 'Pembayaran berhasil' END;
  m:=CASE WHEN NEW.payment_method='qris_manual' THEN 'Kasir akan memeriksa pembayaran dan mengonfirmasi pesananmu.' ELSE 'Pesananmu sudah dibayar dan dikirim ke outlet.' END;
 ELSIF NEW.status='preparing' THEN t:='Pesanan diterima & sedang dibuat ☕';m:='Barista sedang menyiapkan pesananmu.';
 ELSIF NEW.status='ready' THEN t:='Pesananmu sudah siap! 🎉';m:=CASE WHEN NEW.order_type='outlet_pickup' THEN 'Silakan ambil pesananmu di kasir.' ELSE 'Pesananmu siap untuk pengantaran.' END;
 ELSIF NEW.status='completed' THEN t:='Pesanan selesai';m:='Terima kasih, selamat menikmati Zeger!';
 ELSIF NEW.status='cancelled' THEN t:='Pesanan dibatalkan';m:='Hubungi outlet bila ada pertanyaan.';
 ELSE RETURN NEW; END IF;
 INSERT INTO public.customer_notifications(user_id,title,body,link,show_popup) VALUES(uid,t,m,'/customer-app?tab=orders',NEW.status='ready');
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.notify_customer_order_status() FROM PUBLIC,anon,authenticated;
UPDATE public.customer_orders o SET payment_method='qris_manual',status='pending' WHERE o.status='pending_payment' AND o.order_type IN ('outlet_pickup','outlet_delivery') AND EXISTS(SELECT 1 FROM storage.objects s WHERE s.bucket_id='payment-proofs' AND s.name='app-orders/'||o.id::text||'.jpg');