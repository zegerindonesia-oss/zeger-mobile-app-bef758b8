CREATE OR REPLACE FUNCTION public.rider_leftover_source(_rider uuid, _day date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE a timestamptz := (_day::text || ' 00:00:00+07')::timestamptz; b timestamptz := a + interval '1 day';
BEGIN
  IF NOT (public.can_manage_rider_stock(_rider) OR EXISTS (
    SELECT 1 FROM profiles me JOIN profiles r ON r.id = _rider
    WHERE me.user_id = auth.uid() AND me.is_active = true
      AND me.role::text IN ('bh_kasir','2_Hub_Kasir','sb_kasir','3_SB_Kasir','branch_manager','2_Hub_Branch_Manager','sb_branch_manager','3_SB_Branch_Manager','bh_staff','2_Hub_Staff')
      AND (me.branch_id = r.branch_id OR EXISTS (SELECT 1 FROM rider_stock_requests q WHERE q.rider_id = _rider AND q.hub_branch_id = me.branch_id))
  )) THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN jsonb_build_object(
    'shifts', COALESCE((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.id) FROM (SELECT id, rider_id, shift_date, shift_number, shift_start_time, shift_end_time FROM shift_management WHERE rider_id = _rider AND shift_date = _day) s), '[]'),
    'movements', COALESCE((SELECT jsonb_agg(jsonb_build_object('product_id', m.product_id, 'quantity', m.quantity, 'notes', m.notes, 'created_at', m.created_at,
        'products', jsonb_build_object('name', p.name, 'cost_price', p.cost_price, 'price', p.price, 'ck_price', p.ck_price, 'short_name', p.short_name, 'shelf_life_days', p.shelf_life_days)) ORDER BY m.id)
      FROM stock_movements m LEFT JOIN products p ON p.id = m.product_id
      WHERE m.rider_id = _rider AND m.movement_type IN ('return','out') AND m.created_at >= a AND m.created_at < b), '[]'),
    'waste', COALESCE((SELECT jsonb_agg(jsonb_build_object('product_id', w.product_id, 'quantity', w.quantity, 'created_at', w.created_at) ORDER BY w.id)
      FROM product_waste w WHERE w.rider_id = _rider AND w.created_at >= a AND w.created_at < b), '[]'),
    'days', COALESCE((SELECT jsonb_agg(d) FROM (SELECT DISTINCT shift_date d FROM shift_management WHERE rider_id = _rider ORDER BY 1 DESC LIMIT 10) x), '[]'));
END $$;
REVOKE EXECUTE ON FUNCTION public.rider_leftover_source(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rider_leftover_source(uuid, date) TO authenticated;