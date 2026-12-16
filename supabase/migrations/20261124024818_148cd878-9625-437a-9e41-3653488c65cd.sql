DROP FUNCTION public.lookup_redemption(text);
CREATE FUNCTION public.lookup_redemption(_code text) RETURNS TABLE(id uuid,code text,member_id uuid,member_name text,reward_name text,discount_type text,discount_value numeric,max_discount numeric,min_transaction numeric,status text,product_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT lr.id,lr.code,lr.member_id,cu.name,lr.reward_name,lr.discount_type,lr.discount_value,lr.max_discount,lr.min_transaction,CASE WHEN lr.status='active' AND lr.expires_at<now() THEN 'expired' ELSE lr.status END,lr.product_id FROM public.loyalty_redemptions lr JOIN public.customer_users cu ON cu.id=lr.member_id WHERE lr.code=upper(trim(_code)) AND (cu.user_id=auth.uid() OR (cu.tenant_id=public.current_tenant_id() AND public.staff_can_search_members())) LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.lookup_redemption(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.lookup_redemption(text) TO authenticated;