CREATE OR REPLACE FUNCTION public.pos_profit_loss_expenses(_branch_id uuid, _from timestamptz, _to timestamptz)
RETURNS TABLE(source text, category text, amount numeric, movement_type text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE r text := get_current_user_role()::text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  IF NOT (r IN ('ho_admin','ho_owner','finance','1_HO_Admin','1_HO_Owner','1_HO_Staff','ho_staff')
          OR _branch_id = get_current_user_branch()) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  RETURN QUERY
    SELECT 'kasir'::text, COALESCE(NULLIF(c.category,''), NULLIF(c.reason,''), 'Lainnya'), SUM(c.amount)::numeric, c.movement_type::text
    FROM pos_cash_movements c WHERE c.branch_id = _branch_id AND c.created_at BETWEEN _from AND _to
    GROUP BY 2, 4
  UNION ALL
    SELECT 'finance', COALESCE(NULLIF(o.expense_category,''), 'Lainnya'), SUM(o.amount)::numeric, 'out'
    FROM operational_expenses o WHERE o.branch_id = _branch_id
      AND o.expense_date BETWEEN (_from AT TIME ZONE 'Asia/Jakarta')::date AND (_to AT TIME ZONE 'Asia/Jakarta')::date
    GROUP BY 2
  UNION ALL
    SELECT 'pembelian', 'Pembelian bahan baku (dibayar)', SUM(p.amount)::numeric, 'out'
    FROM purchase_payments p JOIN purchase_orders po ON po.id = p.po_id
    WHERE po.branch_id = _branch_id AND p.paid_at BETWEEN _from AND _to
    HAVING SUM(p.amount) > 0;
END $$;
REVOKE EXECUTE ON FUNCTION public.pos_profit_loss_expenses(uuid, timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pos_profit_loss_expenses(uuid, timestamptz, timestamptz) TO authenticated;