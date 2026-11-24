CREATE OR REPLACE FUNCTION public.voucher_reservation_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
 IF OLD.status<>'used' AND NEW.status='used' AND EXISTS(SELECT 1 FROM public.customer_orders o WHERE o.redemption_code=NEW.code AND o.status NOT IN ('completed','cancelled') AND o.id::text IS DISTINCT FROM NEW.used_reference) THEN RAISE EXCEPTION 'Voucher sedang dipakai pada pesanan aplikasi'; END IF;
 RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.voucher_reservation_guard() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER voucher_reservation_guard BEFORE UPDATE ON public.loyalty_redemptions FOR EACH ROW EXECUTE FUNCTION public.voucher_reservation_guard();
DO $$ DECLARE def text; BEGIN
 SELECT pg_get_functiondef('public.use_redemption(text,numeric,text,text)'::regprocedure) INTO def;
 def:=replace(def,'  IF r.status <>', $g$  IF _channel='rider' AND NOT EXISTS(SELECT 1 FROM public.transactions t WHERE t.id::text=_reference AND t.member_id=r.member_id AND t.is_voided=false AND t.status='completed') THEN RAISE EXCEPTION 'Transaksi rider member tidak sesuai'; END IF;
  IF r.product_id IS NOT NULL AND _channel='rider' AND NOT EXISTS(SELECT 1 FROM public.transaction_items i WHERE i.transaction_id::text=_reference AND i.product_id=r.product_id) THEN RAISE EXCEPTION 'Menu voucher tidak ada pada transaksi rider'; END IF;
  IF r.status <>$g$);
 EXECUTE def;
END $$;