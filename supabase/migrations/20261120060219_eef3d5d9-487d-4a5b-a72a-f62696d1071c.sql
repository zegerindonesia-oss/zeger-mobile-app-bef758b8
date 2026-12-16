CREATE OR REPLACE FUNCTION public.customer_order_tracking(_order uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE o record; r jsonb; h jsonb; it jsonb;
BEGIN
  SELECT co.* INTO o FROM customer_orders co
  JOIN customer_users cu ON cu.id = co.user_id
  WHERE co.id = _order AND cu.user_id = auth.uid();
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT jsonb_build_object('id',p.id,'full_name',p.full_name,'phone',p.phone,'photo_url',p.photo_url)
    INTO r FROM profiles p WHERE p.id = o.rider_profile_id;
  SELECT coalesce(jsonb_agg(jsonb_build_object('status',status,'created_at',created_at) ORDER BY created_at),'[]')
    INTO h FROM order_status_history WHERE order_id = _order;
  SELECT coalesce(jsonb_agg(jsonb_build_object('name',pr.name,'image_url',pr.image_url,'quantity',i.quantity,'price',i.price)),'[]')
    INTO it FROM customer_order_items i LEFT JOIN products pr ON pr.id=i.product_id WHERE i.order_id=_order;
  RETURN jsonb_build_object('id',o.id,'status',o.status,'created_at',o.created_at,'total_price',o.total_price,
    'rider',r,'history',h,'items',it);
END $$;
REVOKE ALL ON FUNCTION public.customer_order_tracking(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.customer_order_tracking(uuid) TO authenticated;