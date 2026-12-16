CREATE OR REPLACE FUNCTION public.customer_store_purchases()
RETURNS TABLE(id uuid, transaction_number text, created_at timestamptz, order_type text, total numeric, payment_method text, branch_name text, items jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT t.id, t.transaction_number, t.created_at, t.order_type, t.total::numeric, t.payment_method_1, b.name::text,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('name', i.product_name, 'qty', i.qty, 'price', i.price, 'notes', i.notes))
              FROM pos_transaction_items i WHERE i.transaction_id = t.id), '[]'::jsonb)
  FROM pos_transactions t LEFT JOIN branches b ON b.id = t.branch_id
  WHERE t.member_id IN (SELECT cu.id FROM customer_users cu WHERE cu.user_id = auth.uid())
    AND t.status = 'paid' AND t.void_at IS NULL
    AND COALESCE(t.external_order_id, '') NOT LIKE 'APP-%'
  ORDER BY t.created_at DESC LIMIT 200
$$;
REVOKE ALL ON FUNCTION public.customer_store_purchases() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.customer_store_purchases() TO authenticated;