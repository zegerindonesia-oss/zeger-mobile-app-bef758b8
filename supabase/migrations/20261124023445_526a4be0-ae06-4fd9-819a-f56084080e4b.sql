ALTER TABLE public.customer_orders ADD COLUMN redemption_code text;
CREATE UNIQUE INDEX customer_order_voucher_reservation ON public.customer_orders(redemption_code) WHERE redemption_code IS NOT NULL AND status NOT IN ('cancelled','completed');
CREATE OR REPLACE FUNCTION public.apply_order_member_voucher(_order uuid,_member uuid,_code text) RETURNS numeric LANGUAGE plpgsql SET search_path=public AS $$
DECLARE o public.customer_orders; r public.loyalty_redemptions; base numeric; disc numeric;
BEGIN
 SELECT * INTO o FROM public.customer_orders WHERE id=_order AND user_id=_member AND status='pending_payment' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pesanan belum dapat memakai voucher'; END IF;
 IF o.redemption_code IS NOT NULL THEN
 IF o.redemption_code=_code THEN RETURN o.total_price; ELSE RAISE EXCEPTION 'Pesanan sudah memakai voucher'; END IF;
 END IF;
 SELECT * INTO r FROM public.loyalty_redemptions WHERE code=_code AND member_id=_member FOR UPDATE;
 IF NOT FOUND OR r.status<>'active' OR r.expires_at<now() THEN RAISE EXCEPTION 'Voucher tidak tersedia'; END IF;
 IF EXISTS(SELECT 1 FROM public.customer_orders WHERE redemption_code=_code AND status NOT IN ('cancelled','completed')) THEN RAISE EXCEPTION 'Voucher sedang dipakai pada pesanan lain'; END IF;
 SELECT coalesce(sum(price*quantity),0) INTO base FROM public.customer_order_items WHERE order_id=o.id;
 IF base<r.min_transaction THEN RAISE EXCEPTION 'Minimum belanja belum terpenuhi'; END IF;
 IF r.product_id IS NOT NULL THEN
 SELECT coalesce(sum(price*quantity),0) INTO disc FROM public.customer_order_items WHERE order_id=o.id AND product_id=r.product_id;
 IF disc=0 THEN RAISE EXCEPTION 'Tambahkan menu yang sesuai voucher'; END IF;
 disc:=least(disc,r.discount_value);
 ELSE
 disc:=CASE WHEN r.discount_type='percentage' THEN base*r.discount_value/100 ELSE r.discount_value END;
 END IF;
 IF r.max_discount IS NOT NULL THEN disc:=least(disc,r.max_discount); END IF;
 disc:=least(greatest(round(disc),0),o.total_price);
 UPDATE public.customer_orders SET total_price=total_price-disc,discount_amount=coalesce(discount_amount,0)+disc,redemption_code=_code WHERE id=o.id RETURNING total_price INTO base;
 RETURN base;
END $$;
REVOKE ALL ON FUNCTION public.apply_order_member_voucher(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apply_order_member_voucher(uuid,uuid,text) TO service_role;
CREATE OR REPLACE FUNCTION public.customer_consume_member_voucher() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.loyalty_redemptions;
BEGIN
 IF OLD.status='pending_payment' AND NEW.status='pending' AND NEW.redemption_code IS NOT NULL THEN
 SELECT * INTO r FROM public.loyalty_redemptions WHERE code=NEW.redemption_code AND member_id=NEW.user_id FOR UPDATE;
 IF NOT FOUND OR r.status<>'active' OR r.expires_at<now() THEN RAISE EXCEPTION 'Voucher sudah tidak tersedia'; END IF;
 UPDATE public.loyalty_redemptions SET status='used',used_at=now(),used_channel='app',used_reference=NEW.id::text,updated_at=now() WHERE id=r.id;
 END IF; RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.customer_consume_member_voucher() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER customer_consume_member_voucher BEFORE UPDATE ON public.customer_orders FOR EACH ROW EXECUTE FUNCTION public.customer_consume_member_voucher();