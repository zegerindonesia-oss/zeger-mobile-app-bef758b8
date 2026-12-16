CREATE OR REPLACE FUNCTION public.pos_management_orders(_offset integer DEFAULT 0,_branch uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Login diperlukan'; END IF;
 SELECT coalesce(jsonb_agg(x.payload),'[]'::jsonb) INTO result FROM (
 SELECT to_jsonb(o)||jsonb_build_object('customer_users',jsonb_build_object('name',cu.name,'phone',cu.phone),'rider',CASE WHEN ru.id IS NULL THEN NULL ELSE jsonb_build_object('name',ru.name,'phone',ru.phone) END,'order_items',coalesce((SELECT jsonb_agg(jsonb_build_object('quantity',i.quantity,'product',jsonb_build_object('name',p.name))) FROM public.customer_order_items i LEFT JOIN public.products p ON p.id=i.product_id AND p.tenant_id=o.tenant_id WHERE i.order_id=o.id),'[]'::jsonb)) AS payload
 FROM public.customer_orders o JOIN public.branches b ON b.id=o.outlet_id AND b.tenant_id=o.tenant_id LEFT JOIN public.customer_users cu ON cu.id=o.user_id AND cu.tenant_id=o.tenant_id LEFT JOIN public.customer_users ru ON ru.id=o.rider_id AND ru.tenant_id=o.tenant_id
 WHERE public.pos_can_handle_branch(b.id) AND (_branch IS NULL OR b.id=_branch)
 ORDER BY o.created_at DESC,o.id LIMIT 1000 OFFSET greatest(_offset,0)
 ) x;
 RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.pos_management_orders(integer,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pos_management_orders(integer,uuid) TO authenticated,service_role;