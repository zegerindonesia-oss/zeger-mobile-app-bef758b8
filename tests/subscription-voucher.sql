DO $$
DECLARE mid uuid:=gen_random_uuid(); pid uuid:=gen_random_uuid(); purchase uuid:=gen_random_uuid(); sid uuid; again uuid; failed boolean:=false; voucher uuid; count_v integer;
BEGIN
 BEGIN
  INSERT INTO public.customer_users(id,user_id,name,email,tenant_id) VALUES(mid,NULL,'Regression member','test-'||mid::text||'@example.invalid','00000000-0000-0000-0000-000000000001');
  INSERT INTO public.subscription_plans(id,name,price,period_days,tenant_id,benefits) VALUES(pid,'Regression plan',9000,30,'00000000-0000-0000-0000-000000000001','[{"title":"Potongan","kind":"fixed","value":5000,"qty":2}]');
  INSERT INTO public.plan_purchases(id,member_id,tenant_id,plan_id,amount,plan_name,period_days,benefits) VALUES(purchase,mid,'00000000-0000-0000-0000-000000000001',pid,9000,'Regression plan',30,'[{"title":"Potongan","kind":"fixed","value":5000,"qty":2}]');
  BEGIN PERFORM public.activate_plan_purchase(purchase,8000); EXCEPTION WHEN OTHERS THEN failed:=true; END;
  IF NOT failed THEN RAISE EXCEPTION 'Underpayment must not activate a plan'; END IF;
  IF EXISTS(SELECT 1 FROM public.customer_subscriptions WHERE user_id=mid) THEN RAISE EXCEPTION 'Failed payment created membership'; END IF;
  sid:=public.activate_plan_purchase(purchase,9000);
  again:=public.activate_plan_purchase(purchase,9000);
  IF sid IS DISTINCT FROM again THEN RAISE EXCEPTION 'Duplicate webhook created another membership'; END IF;
  SELECT count(*) INTO count_v FROM public.loyalty_redemptions WHERE subscription_id=sid;
  IF count_v<>2 THEN RAISE EXCEPTION 'Two configured vouchers must issue exactly once'; END IF;
  SELECT id INTO voucher FROM public.loyalty_redemptions WHERE subscription_id=sid LIMIT 1;
  UPDATE public.loyalty_redemptions SET status='used',used_at=now() WHERE id=voucher;
  IF (SELECT remaining_quota FROM public.customer_subscriptions WHERE id=sid)<>1 THEN RAISE EXCEPTION 'Voucher use must decrement shared quota to one'; END IF;
  UPDATE public.loyalty_redemptions SET used_at=now() WHERE id=voucher;
  IF (SELECT remaining_quota FROM public.customer_subscriptions WHERE id=sid)<>1 THEN RAISE EXCEPTION 'Repeat used update must not decrement again'; END IF;
  UPDATE public.loyalty_redemptions SET status='used',used_at=now() WHERE subscription_id=sid AND status='active';
  IF (SELECT remaining_quota FROM public.customer_subscriptions WHERE id=sid)<>0 THEN RAISE EXCEPTION 'Final voucher use must leave zero'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZT001',MESSAGE='regression tests passed; rollback fixtures';
 EXCEPTION WHEN SQLSTATE 'ZT001' THEN RAISE NOTICE 'Six subscription payment/voucher regression rules passed; fixture data rolled back';
 END;
END $$;
