CREATE OR REPLACE FUNCTION public.staff_can_search_members()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT auth.uid() IS NOT NULL AND EXISTS (
 SELECT 1 FROM public.user_roles r JOIN public.profiles p ON p.user_id=r.user_id
 WHERE r.user_id=auth.uid() AND r.tenant_id=public.current_tenant_id()
 AND p.tenant_id=r.tenant_id AND p.is_active AND r.role::text <> 'customer');
$$;
REVOKE ALL ON FUNCTION public.staff_can_search_members() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.staff_can_search_members() TO authenticated;

CREATE OR REPLACE FUNCTION public.search_members(_query text)
RETURNS TABLE(id uuid, name text, phone text, email text, member_code text, points integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE q text := btrim(coalesce(_query,'')); digits text;
BEGIN
 IF NOT public.staff_can_search_members() THEN RAISE EXCEPTION 'Akses member tidak diizinkan' USING ERRCODE='42501'; END IF;
 IF length(q)<2 THEN RETURN; END IF;
 digits := regexp_replace(q,'[^0-9]','','g');
 IF digits LIKE '0%' THEN digits := '62'||substr(digits,2); END IF;
 RETURN QUERY SELECT cu.id,cu.name,cu.phone,cu.email,cu.member_code,coalesce(cu.points,0)
 FROM public.customer_users cu WHERE cu.tenant_id=public.current_tenant_id() AND coalesce(cu.is_active,true)
 AND (strpos(lower(coalesce(cu.name,'')),lower(q))>0
 OR strpos(lower(coalesce(cu.member_code,'')),lower(q))>0 OR cu.id::text=q
 OR (length(digits)>=3 AND strpos(CASE WHEN regexp_replace(coalesce(cu.phone,''),'[^0-9]','','g') LIKE '0%' THEN '62'||substr(regexp_replace(cu.phone,'[^0-9]','','g'),2) ELSE regexp_replace(coalesce(cu.phone,''),'[^0-9]','','g') END,digits)>0))
 ORDER BY (lower(coalesce(cu.member_code,''))=lower(q) OR cu.id::text=q) DESC,cu.name,cu.id LIMIT 10;
END; $$;
REVOKE ALL ON FUNCTION public.search_members(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_members(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.lookup_member(_code text)
RETURNS TABLE(id uuid, name text, phone text, email text, member_code text, points integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE q text := btrim(coalesce(_code,'')); digits text;
BEGIN
 IF NOT public.staff_can_search_members() THEN RAISE EXCEPTION 'Akses member tidak diizinkan' USING ERRCODE='42501'; END IF;
 digits:=regexp_replace(q,'[^0-9]','','g');
 IF digits LIKE '0%' THEN digits:='62'||substr(digits,2); END IF;
 RETURN QUERY SELECT cu.id,cu.name,cu.phone,cu.email,cu.member_code,coalesce(cu.points,0)
 FROM public.customer_users cu WHERE cu.tenant_id=public.current_tenant_id() AND coalesce(cu.is_active,true)
 AND (upper(cu.member_code)=upper(q) OR cu.id::text=q OR (length(digits)>=9 AND CASE WHEN regexp_replace(coalesce(cu.phone,''),'[^0-9]','','g') LIKE '0%' THEN '62'||substr(regexp_replace(cu.phone,'[^0-9]','','g'),2) ELSE regexp_replace(coalesce(cu.phone,''),'[^0-9]','','g') END=digits)) LIMIT 1;
END; $$;
REVOKE ALL ON FUNCTION public.lookup_member(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lookup_member(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.app_order_number(_id uuid,_created timestamptz,_type text)
RETURNS text LANGUAGE sql STABLE SET search_path = public AS $$
 SELECT CASE WHEN _type='on_the_wheels' THEN 'WHL' ELSE 'APP' END || to_char(_created AT TIME ZONE 'Asia/Jakarta','YYMMDD') || '-' || upper(substr(_id::text,1,6));
$$;
REVOKE ALL ON FUNCTION public.app_order_number(uuid,timestamptz,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.app_order_number(uuid,timestamptz,text) TO authenticated;

-- Link legacy Wheels sales only when the existing rider/tenant/order note uniquely identifies an order.
WITH matches AS (
 SELECT t.id, min(o.id::text)::uuid oid,count(*) n FROM public.transactions t JOIN public.customer_orders o
 ON o.tenant_id=t.tenant_id AND o.rider_profile_id=t.rider_id AND o.order_type='on_the_wheels'
 AND t.notes='Pesanan Zeger App #'||left(o.id::text,8)
 WHERE t.source_id IS NULL GROUP BY t.id
)
UPDATE public.transactions t SET source_id=m.oid,source_type='customer_order',member_id=coalesce(t.member_id,o.user_id)
FROM matches m JOIN public.customer_orders o ON o.id=m.oid WHERE t.id=m.id AND m.n=1;

-- Both rider completion overloads retain their stock/payment logic and now stamp the source order + member.
DO $$ DECLARE f record; def text; changed text; BEGIN
 FOR f IN SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='rider_complete_wheels_order' LOOP
 def:=pg_get_functiondef(f.oid);
 changed:=replace(def,'member_id,notes,tenant_id,transaction_latitude,transaction_longitude)','member_id,notes,tenant_id,transaction_latitude,transaction_longitude,source_id,source_type)');
 changed:=replace(changed,'''APP-''||to_char(now(),''YYYYMMDDHH24MISS'')||''-''||left(o.id::text,4)','public.app_order_number(o.id,o.created_at,o.order_type)');
 changed:=replace(changed,'me.branch_id,NULL,','me.branch_id,o.user_id,');
 changed:=replace(changed,'o.tenant_id,o.latitude,o.longitude)','o.tenant_id,o.latitude,o.longitude,o.id,''customer_order'')');
 IF changed=def THEN RAISE EXCEPTION 'Rider completion source did not match'; END IF;
 EXECUTE changed;
 END LOOP;
 def:=pg_get_functiondef('public.pos_app_order_set_status(uuid,text)'::regprocedure);
 changed:=replace(def,'''APP''||to_char(now() at time zone ''Asia/Jakarta'',''YYMMDD'')||''-''||upper(substr(o.id::text,1,6))','public.app_order_number(o.id,o.created_at,o.order_type)');
 IF changed=def THEN RAISE EXCEPTION 'POS reference source did not match'; END IF;
 EXECUTE changed;
END $$;

CREATE OR REPLACE FUNCTION public.order_transaction_references(_orders uuid[])
RETURNS TABLE(order_id uuid,transaction_number text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT o.id,coalesce(
 (SELECT p.transaction_number FROM public.pos_transactions p WHERE p.external_order_id='APP-'||o.id::text AND p.tenant_id=o.tenant_id AND p.status='paid' AND p.void_at IS NULL ORDER BY p.created_at LIMIT 1),
 (SELECT t.transaction_number FROM public.transactions t WHERE t.source_type='customer_order' AND t.source_id=o.id AND t.tenant_id=o.tenant_id AND t.status='completed' AND t.is_voided=false ORDER BY t.created_at LIMIT 1),
 public.app_order_number(o.id,o.created_at,o.order_type))
 FROM public.customer_orders o WHERE o.id=ANY(_orders) AND (
 EXISTS(SELECT 1 FROM public.customer_users cu WHERE cu.id=o.user_id AND cu.user_id=auth.uid() AND cu.tenant_id=o.tenant_id)
 OR (o.tenant_id=public.current_tenant_id() AND public.pos_can_handle_branch(o.outlet_id))
 OR EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=o.rider_profile_id AND p.user_id=auth.uid() AND p.is_active AND p.tenant_id=o.tenant_id));
$$;
REVOKE ALL ON FUNCTION public.order_transaction_references(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.order_transaction_references(uuid[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.customer_store_purchases()
RETURNS TABLE(id uuid,transaction_number text,created_at timestamptz,order_type text,total numeric,payment_method text,branch_name text,items jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT * FROM (
 SELECT t.id,t.transaction_number,t.created_at,t.order_type,t.total::numeric,t.payment_method_1,b.name::text,
 coalesce((SELECT jsonb_agg(jsonb_build_object('product_id',i.product_id,'name',i.product_name,'qty',i.qty,'price',i.price,'notes',i.notes)) FROM public.pos_transaction_items i WHERE i.transaction_id=t.id),'[]'::jsonb)
 FROM public.pos_transactions t JOIN public.customer_users cu ON cu.id=t.member_id AND cu.user_id=auth.uid() AND cu.tenant_id=t.tenant_id
 LEFT JOIN public.branches b ON b.id=t.branch_id AND b.tenant_id=t.tenant_id
 WHERE t.status='paid' AND t.void_at IS NULL AND NOT EXISTS(SELECT 1 FROM public.customer_orders o WHERE t.external_order_id='APP-'||o.id::text AND o.user_id=cu.id AND o.tenant_id=cu.tenant_id)
 UNION ALL
 SELECT t.id,t.transaction_number,t.created_at,'on_the_wheels'::text,t.final_amount::numeric,t.payment_method,b.name::text,
 coalesce((SELECT jsonb_agg(jsonb_build_object('product_id',i.product_id,'name',p.name,'qty',i.quantity,'price',i.unit_price)) FROM public.transaction_items i LEFT JOIN public.products p ON p.id=i.product_id WHERE i.transaction_id=t.id),'[]'::jsonb)
 FROM public.transactions t JOIN public.customer_users cu ON cu.id=t.member_id AND cu.user_id=auth.uid() AND cu.tenant_id=t.tenant_id
 LEFT JOIN public.branches b ON b.id=t.branch_id AND b.tenant_id=t.tenant_id
 WHERE t.status='completed' AND t.is_voided=false AND NOT EXISTS(SELECT 1 FROM public.customer_orders o WHERE t.source_type='customer_order' AND t.source_id=o.id AND o.user_id=cu.id AND o.tenant_id=cu.tenant_id)
 ) purchases ORDER BY created_at DESC;
$$;
REVOKE ALL ON FUNCTION public.customer_store_purchases() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.customer_store_purchases() TO authenticated;