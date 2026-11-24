DROP POLICY "Members can view own redemptions" ON public.loyalty_redemptions;
DROP POLICY "Staff can update redemptions" ON public.loyalty_redemptions;
CREATE POLICY member_redemptions_read ON public.loyalty_redemptions FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.customer_users c WHERE c.id=member_id AND (c.user_id=auth.uid() OR (c.tenant_id=public.current_tenant_id() AND public.staff_can_search_members()))));
ALTER TABLE public.pos_transactions ADD COLUMN member_discount_amount numeric NOT NULL DEFAULT 0;
DO $$ DECLARE def text; BEGIN
 SELECT pg_get_functiondef('public.pos_record_member_sale(jsonb,jsonb)'::regprocedure) INTO def;
 def:=replace(def,'member_id,redemption_code)', 'member_id,redemption_code,member_discount_amount)');
 def:=replace(def,'t.member_id,t.redemption_code)', 't.member_id,t.redemption_code,t.member_discount_amount)');
 def:=replace(def,'redemption_code=excluded.redemption_code;', 'redemption_code=excluded.redemption_code,member_discount_amount=excluded.member_discount_amount;');
 EXECUTE def;
 SELECT pg_get_functiondef('public.pos_consume_member_voucher()'::regprocedure) INTO def;
 def:=replace(def,'base:=NEW.subtotal-NEW.discount_item+NEW.tax+NEW.service_charge;', 'base:=NEW.total+NEW.member_discount_amount;');
 def:=replace(def,'IF NEW.discount_bill<disc THEN', 'IF r.product_id IS NOT NULL THEN SELECT least(disc,coalesce(sum(subtotal_item),0)) INTO disc FROM public.pos_transaction_items WHERE transaction_id=NEW.id AND product_id=r.product_id; END IF; IF NEW.member_discount_amount<>disc OR NEW.discount_bill<disc THEN');
 EXECUTE def;
END $$;