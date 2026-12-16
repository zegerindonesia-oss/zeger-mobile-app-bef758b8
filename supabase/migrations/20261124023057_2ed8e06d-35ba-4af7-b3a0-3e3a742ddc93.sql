ALTER TABLE public.subscription_plans ADD COLUMN tenant_id uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001';
ALTER TABLE public.customer_subscriptions ADD COLUMN tenant_id uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001';
UPDATE public.customer_subscriptions s SET tenant_id=c.tenant_id FROM public.customer_users c WHERE c.id=s.user_id;
ALTER TABLE public.loyalty_redemptions ADD COLUMN subscription_id uuid REFERENCES public.customer_subscriptions(id), ADD COLUMN benefit_image_url text, ADD COLUMN benefit_terms text;
ALTER TABLE public.pos_transactions ADD COLUMN redemption_code text;
CREATE TABLE public.plan_purchases (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), member_id uuid NOT NULL REFERENCES public.customer_users(id), tenant_id uuid NOT NULL, plan_id uuid NOT NULL REFERENCES public.subscription_plans(id), amount numeric NOT NULL, plan_name text NOT NULL, period_days integer NOT NULL, benefits jsonb NOT NULL, status text NOT NULL DEFAULT 'pending', payment_url text, subscription_id uuid REFERENCES public.customer_subscriptions(id), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.plan_purchases TO authenticated;
GRANT ALL ON public.plan_purchases TO service_role;
ALTER TABLE public.plan_purchases ENABLE ROW LEVEL SECURITY;
CREATE POLICY plan_purchase_read ON public.plan_purchases FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.customer_users c WHERE c.id=member_id AND c.user_id=auth.uid()) OR (tenant_id=public.current_tenant_id() AND public.staff_can_search_members()));
DROP POLICY plans_read_active ON public.subscription_plans;
DROP POLICY plans_manage_admin ON public.subscription_plans;
CREATE POLICY plans_read ON public.subscription_plans FOR SELECT TO anon,authenticated USING (tenant_id=coalesce((SELECT c.tenant_id FROM public.customer_users c WHERE c.user_id=auth.uid() LIMIT 1),public.current_tenant_id()) AND (is_active OR public.crm_can_access()));
CREATE POLICY plans_manage ON public.subscription_plans FOR ALL TO authenticated USING (tenant_id=public.current_tenant_id() AND public.crm_can_access()) WITH CHECK (tenant_id=public.current_tenant_id() AND public.crm_can_access());
DROP POLICY subs_own_select ON public.customer_subscriptions;
DROP POLICY subs_own_update ON public.customer_subscriptions;
CREATE POLICY subs_read ON public.customer_subscriptions FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.customer_users c WHERE c.id=user_id AND c.user_id=auth.uid()) OR (tenant_id=public.current_tenant_id() AND public.staff_can_search_members()));
REVOKE INSERT,UPDATE,DELETE ON public.customer_subscriptions FROM authenticated,anon;
CREATE OR REPLACE FUNCTION public.activate_plan_purchase(_purchase uuid, _amount numeric) RETURNS uuid LANGUAGE plpgsql SET search_path=public AS $$
DECLARE p public.plan_purchases; sid uuid; b jsonb; q integer; total_q integer:=0; val numeric; pid uuid;
BEGIN
 SELECT * INTO p FROM public.plan_purchases WHERE id=_purchase FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pembelian tidak ditemukan'; END IF;
 IF p.status='paid' THEN RETURN p.subscription_id; END IF;
 IF p.status<>'pending' OR p.amount<>_amount THEN RAISE EXCEPTION 'Pembayaran tidak sesuai'; END IF;
 PERFORM 1 FROM public.customer_users WHERE id=p.member_id AND tenant_id=p.tenant_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Member tidak sesuai bisnis'; END IF;
 IF EXISTS(SELECT 1 FROM public.customer_subscriptions WHERE user_id=p.member_id AND status='active' AND ends_at>now()) THEN RAISE EXCEPTION 'Member sudah memiliki paket aktif'; END IF;
 IF jsonb_typeof(p.benefits)<>'array' OR jsonb_array_length(p.benefits)=0 THEN RAISE EXCEPTION 'Benefit paket belum diatur'; END IF;
 FOR b IN SELECT value FROM jsonb_array_elements(p.benefits) LOOP
  q:=coalesce((b->>'qty')::integer,1);
  IF q<1 OR q>1000 THEN RAISE EXCEPTION 'Kuota benefit tidak valid'; END IF;
  total_q:=total_q+q;
  IF b->>'kind' NOT IN ('free_product','fixed','percentage') OR b->>'kind' IS NULL THEN RAISE EXCEPTION 'Jenis benefit belum diatur'; END IF;
  IF b->>'kind'='free_product' THEN
   SELECT price INTO val FROM public.products WHERE id=(b->>'product_id')::uuid AND tenant_id=p.tenant_id;
   IF NOT FOUND THEN RAISE EXCEPTION 'Menu benefit tidak valid'; END IF;
  ELSE
   val:=coalesce((b->>'value')::numeric,0);
   IF val<=0 OR (b->>'kind'='percentage' AND val>100) THEN RAISE EXCEPTION 'Nilai diskon tidak valid'; END IF;
  END IF;
 END LOOP;
 INSERT INTO public.customer_subscriptions(user_id,plan_id,tenant_id,status,ends_at,remaining_quota) VALUES(p.member_id,p.plan_id,p.tenant_id,'active',now()+make_interval(days=>p.period_days),total_q) RETURNING id INTO sid;
 FOR b IN SELECT value FROM jsonb_array_elements(p.benefits) LOOP
  q:=coalesce((b->>'qty')::integer,1); pid:=NULL;
  IF b->>'kind'='free_product' THEN pid:=(b->>'product_id')::uuid; SELECT price INTO val FROM public.products WHERE id=pid; ELSE val:=(b->>'value')::numeric; END IF;
  FOR i IN 1..q LOOP
   INSERT INTO public.loyalty_redemptions(member_id,reward_name,code,points_spent,discount_type,discount_value,max_discount,min_transaction,expires_at,product_id,subscription_id,benefit_image_url,benefit_terms)
   VALUES(p.member_id,b->>'title','PLN'||upper(replace(gen_random_uuid()::text,'-','')),0,CASE WHEN b->>'kind'='percentage' THEN 'percentage' ELSE 'fixed' END,val,nullif(b->>'max_discount','')::numeric,coalesce((b->>'min_transaction')::numeric,0),now()+make_interval(days=>p.period_days),pid,sid,b->>'image_url',b->>'terms');
  END LOOP;
 END LOOP;
 UPDATE public.plan_purchases SET status='paid',subscription_id=sid,updated_at=now() WHERE id=p.id;
 RETURN sid;
END $$;
REVOKE ALL ON FUNCTION public.activate_plan_purchase(uuid,numeric) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.activate_plan_purchase(uuid,numeric) TO service_role;
CREATE OR REPLACE FUNCTION public.subscribe_free_plan(_plan uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE pl public.subscription_plans; c public.customer_users; purchase uuid;
BEGIN
 SELECT * INTO c FROM public.customer_users WHERE user_id=auth.uid() AND is_active LIMIT 1;
 IF NOT FOUND THEN RAISE EXCEPTION 'Login diperlukan'; END IF;
 SELECT * INTO pl FROM public.subscription_plans WHERE id=_plan AND is_active AND tenant_id=c.tenant_id;
 IF NOT FOUND OR pl.price<>0 THEN RAISE EXCEPTION 'Paket gratis tidak tersedia'; END IF;
 INSERT INTO public.plan_purchases(member_id,tenant_id,plan_id,amount,plan_name,period_days,benefits) VALUES(c.id,c.tenant_id,pl.id,0,pl.name,pl.period_days,pl.benefits) RETURNING id INTO purchase;
 RETURN public.activate_plan_purchase(purchase,0);
END $$;
CREATE OR REPLACE FUNCTION public.subscription_voucher_used() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NEW.subscription_id IS NOT NULL AND NEW.status='used' AND OLD.status<>'used' THEN
 UPDATE public.customer_subscriptions SET remaining_quota=greatest(0,remaining_quota-1),updated_at=now() WHERE id=NEW.subscription_id;
 END IF; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.subscription_voucher_used() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER subscription_voucher_used AFTER UPDATE ON public.loyalty_redemptions FOR EACH ROW EXECUTE FUNCTION public.subscription_voucher_used();
CREATE OR REPLACE FUNCTION public.pos_consume_member_voucher() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.loyalty_redemptions; disc numeric; base numeric;
BEGIN
 IF NEW.status<>'paid' OR NEW.redemption_code IS NULL THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN IF OLD.status='paid' AND OLD.redemption_code IS NOT DISTINCT FROM NEW.redemption_code THEN RETURN NEW; END IF; END IF;
 SELECT * INTO r FROM public.loyalty_redemptions WHERE code=NEW.redemption_code FOR UPDATE;
 IF NOT FOUND OR r.member_id IS DISTINCT FROM NEW.member_id OR NOT EXISTS(SELECT 1 FROM public.customer_users c WHERE c.id=r.member_id AND c.tenant_id=NEW.tenant_id) THEN RAISE EXCEPTION 'Voucher bukan milik member/bisnis'; END IF;
 IF r.status<>'active' OR r.expires_at<now() THEN RAISE EXCEPTION 'Voucher tidak aktif atau sudah dipakai'; END IF;
 base:=NEW.subtotal-NEW.discount_item+NEW.tax+NEW.service_charge;
 IF base<r.min_transaction THEN RAISE EXCEPTION 'Minimum belanja voucher belum terpenuhi'; END IF;
 IF r.product_id IS NOT NULL THEN
  IF NOT EXISTS(SELECT 1 FROM public.pos_transaction_items WHERE transaction_id=NEW.id AND product_id=r.product_id) THEN RAISE EXCEPTION 'Menu voucher tidak ada dalam transaksi'; END IF;
 END IF;
 disc:=CASE WHEN r.discount_type='percentage' THEN base*r.discount_value/100 ELSE r.discount_value END;
 IF r.max_discount IS NOT NULL THEN disc:=least(disc,r.max_discount); END IF;
 disc:=least(greatest(0,round(disc)),base);
 IF NEW.discount_bill<disc THEN RAISE EXCEPTION 'Potongan voucher tidak sesuai'; END IF;
 UPDATE public.loyalty_redemptions SET status='used',used_at=now(),used_channel='pos',used_reference=NEW.id::text,used_amount=disc,updated_at=now() WHERE id=r.id;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.pos_consume_member_voucher() FROM PUBLIC,anon,authenticated;
CREATE CONSTRAINT TRIGGER pos_consume_member_voucher AFTER INSERT OR UPDATE ON public.pos_transactions DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.pos_consume_member_voucher();
CREATE OR REPLACE FUNCTION public.member_benefits(_member_id uuid) RETURNS TABLE(id uuid,code text,reward_name text,status text,discount_type text,discount_value numeric,max_discount numeric,min_transaction numeric,expires_at timestamptz,used_at timestamptz,product_id uuid,image_url text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT lr.id,lr.code,lr.reward_name,CASE WHEN lr.status='active' AND lr.expires_at<now() THEN 'expired' ELSE lr.status END,lr.discount_type,lr.discount_value,lr.max_discount,lr.min_transaction,lr.expires_at,lr.used_at,lr.product_id,coalesce(lr.benefit_image_url,rw.image_url)
 FROM public.loyalty_redemptions lr LEFT JOIN public.loyalty_rewards rw ON rw.id=lr.reward_id JOIN public.customer_users c ON c.id=lr.member_id
 WHERE lr.member_id=_member_id AND (c.user_id=auth.uid() OR (c.tenant_id=public.current_tenant_id() AND public.staff_can_search_members())) ORDER BY lr.created_at DESC;
$$;
DO $$ DECLARE def text; BEGIN
 SELECT pg_get_functiondef('public.redeem_loyalty_reward(uuid,uuid)'::regprocedure) INTO def;
 def:=replace(def,'BEGIN', $guard$BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.customer_users c WHERE c.id=_member_id AND (c.user_id=auth.uid() OR (c.tenant_id=public.current_tenant_id() AND public.staff_can_search_members()))) THEN RAISE EXCEPTION 'Akses member ditolak'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.loyalty_rewards rw JOIN public.customer_users c ON c.id=_member_id WHERE rw.id=_reward_id AND rw.tenant_id=c.tenant_id) THEN RAISE EXCEPTION 'Reward bukan milik bisnis'; END IF;
$guard$); EXECUTE def;
 SELECT pg_get_functiondef('public.use_redemption(text,numeric,text,text)'::regprocedure) INTO def;
 def:=replace(def,'BEGIN', $guard$BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.loyalty_redemptions lr JOIN public.customer_users c ON c.id=lr.member_id WHERE lr.code=upper(trim(_code)) AND (c.user_id=auth.uid() OR (c.tenant_id=public.current_tenant_id() AND public.staff_can_search_members()))) THEN RAISE EXCEPTION 'Akses voucher ditolak'; END IF;
$guard$); EXECUTE def;
END $$;