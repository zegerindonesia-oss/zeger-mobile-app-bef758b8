CREATE OR REPLACE FUNCTION public.report_journal_expenses(_from date, _to date, _branch_id uuid DEFAULT NULL)
RETURNS TABLE(branch_id uuid, category text, amount numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE r text := get_current_user_role()::text; wide boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  wide := coalesce(r IN ('ho_admin','ho_owner','finance','1_HO_Admin','1_HO_Owner','1_HO_Staff','ho_staff'),false);
  IF NOT wide AND (_branch_id IS NULL OR _branch_id IS DISTINCT FROM get_current_user_branch()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _from IS NULL OR _to IS NULL OR _from > _to THEN RAISE EXCEPTION 'invalid period'; END IF;
  RETURN QUERY
  SELECT j.branch_id, a.name, sum(l.debit-l.credit)::numeric
  FROM public.accounting_journals j
  JOIN public.accounting_journal_lines l ON l.journal_id=j.id
  JOIN public.accounting_accounts a ON a.id=l.account_id AND a.tenant_id=j.tenant_id
  WHERE j.tenant_id=current_tenant_id() AND j.status='posted'
    AND j.source IN ('manual','bank') AND a.account_type='expense'
    AND j.journal_date BETWEEN _from AND _to
    AND (_branch_id IS NULL OR j.branch_id=_branch_id)
  GROUP BY j.branch_id,a.name HAVING sum(l.debit-l.credit) <> 0;
END $$;
REVOKE ALL ON FUNCTION public.report_journal_expenses(date,date,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.report_journal_expenses(date,date,uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.pos_profit_loss_expenses(_branch_id uuid, _from timestamptz, _to timestamptz)
RETURNS TABLE(source text, category text, amount numeric, movement_type text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE r text := get_current_user_role()::text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  IF NOT coalesce(r IN ('ho_admin','ho_owner','finance','1_HO_Admin','1_HO_Owner','1_HO_Staff','ho_staff') OR _branch_id=get_current_user_branch(),false) THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT EXISTS(SELECT 1 FROM branches b WHERE b.id=_branch_id AND b.tenant_id=current_tenant_id()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY
    SELECT 'kasir'::text,COALESCE(NULLIF(c.category,''),NULLIF(c.reason,''),'Lainnya'),sum(c.amount)::numeric,c.movement_type::text
    FROM pos_cash_movements c WHERE c.branch_id=_branch_id AND c.created_at BETWEEN _from AND _to GROUP BY 2,4
  UNION ALL
    SELECT 'finance',COALESCE(NULLIF(o.expense_category,''),'Lainnya'),sum(o.amount)::numeric,'out'
    FROM operational_expenses o WHERE o.branch_id=_branch_id AND o.tenant_id=current_tenant_id()
      AND o.expense_date BETWEEN (_from AT TIME ZONE 'Asia/Jakarta')::date AND (_to AT TIME ZONE 'Asia/Jakarta')::date GROUP BY 2
  UNION ALL
    SELECT 'pembelian','Pembelian bahan baku (dibayar)',sum(p.amount)::numeric,'out'
    FROM purchase_payments p JOIN purchase_orders po ON po.id=p.po_id
    WHERE po.branch_id=_branch_id AND p.paid_at BETWEEN _from AND _to HAVING sum(p.amount)>0
  UNION ALL
    SELECT 'jurnal',j.category,j.amount,'out'
    FROM report_journal_expenses((_from AT TIME ZONE 'Asia/Jakarta')::date,(_to AT TIME ZONE 'Asia/Jakarta')::date,_branch_id) j;
END $$;
REVOKE ALL ON FUNCTION public.pos_profit_loss_expenses(uuid,timestamptz,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pos_profit_loss_expenses(uuid,timestamptz,timestamptz) TO authenticated,service_role;