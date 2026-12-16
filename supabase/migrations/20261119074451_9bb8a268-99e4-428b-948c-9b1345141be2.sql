CREATE OR REPLACE FUNCTION public.notify_customer_order_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid;t text;m text;rider boolean;
BEGIN
 IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
 SELECT user_id INTO uid FROM public.customer_users WHERE id=NEW.user_id;
 IF uid IS NULL THEN RETURN NEW; END IF;
 rider := NEW.rider_profile_id IS NOT NULL AND COALESCE(NEW.order_type,'') <> 'outlet_pickup';
 IF NEW.status='pending' AND OLD.status='pending_payment' THEN
  t:=CASE WHEN NEW.payment_method='qris_manual' THEN 'Bukti bayar terkirim' ELSE 'Pembayaran berhasil' END;
  m:=CASE WHEN NEW.payment_method='qris_manual' THEN 'Kasir akan memeriksa pembayaran dan mengonfirmasi pesananmu.' ELSE 'Pesananmu sudah dibayar dan dikirim ke outlet.' END;
 ELSIF rider AND NEW.status='accepted' THEN t:='Rider menerima pesananmu 🛵';m:='Stok sudah dikunci, rider segera berangkat.';
 ELSIF rider AND NEW.status='in_progress' THEN t:='Rider sedang menuju lokasimu';m:='Pantau posisi rider secara live di aplikasi.';
 ELSIF rider AND NEW.status='arrived' THEN t:='Rider sudah sampai! 📍';m:='Rider menunggu di lokasimu. Hubungi rider bila belum bertemu.';
 ELSIF rider AND NEW.status='delivered' THEN t:='Pesanan diterima';m:='Terima kasih, selamat menikmati Zeger!';
 ELSIF rider AND NEW.status='rejected' THEN t:='Rider tidak dapat melayani';m:='Silakan panggil rider lain di sekitarmu.';
 ELSIF NEW.status='preparing' THEN t:='Pesanan diterima & sedang dibuat ☕';m:='Barista sedang menyiapkan pesananmu.';
 ELSIF NEW.status='ready' THEN t:='Pesananmu sudah siap! 🎉';m:=CASE WHEN NEW.order_type='outlet_pickup' THEN 'Silakan ambil pesananmu di kasir.' ELSE 'Pesananmu siap untuk pengantaran.' END;
 ELSIF NEW.status='completed' THEN t:='Pesanan selesai';m:='Terima kasih, selamat menikmati Zeger!';
 ELSIF NEW.status='cancelled' THEN t:='Pesanan dibatalkan';m:='Hubungi outlet bila ada pertanyaan.';
 ELSE RETURN NEW; END IF;
 INSERT INTO public.customer_notifications(user_id,title,body,link,show_popup)
 VALUES(uid,t,m,'/customer-app?tab=orders',NEW.status IN ('ready','arrived'));
 RETURN NEW;
END $$;