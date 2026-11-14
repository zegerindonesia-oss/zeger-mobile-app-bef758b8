ALTER TABLE public.pos_transaction_items
  ADD COLUMN IF NOT EXISTS void_qty numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS void_amount numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS void_reason text,
  ADD COLUMN IF NOT EXISTS void_at timestamptz,
  ADD COLUMN IF NOT EXISTS void_by uuid;
ALTER TABLE public.pos_transactions ADD COLUMN IF NOT EXISTS refund_total numeric NOT NULL DEFAULT 0;

-- Partial (per-menu) void: _lines = [{"id": item_id, "qty": n}]
CREATE OR REPLACE FUNCTION public.void_pos_transaction_items(_tx uuid, _lines jsonb, _reason text)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t record; me record; l jsonb; it record; q numeric; unit numeric; ratio numeric; refund numeric := 0; line_ref numeric; remaining numeric;
BEGIN
  IF coalesce(trim(_reason),'') = '' THEN RAISE EXCEPTION 'Alasan wajib diisi'; END IF;
  SELECT id, branch_id, role::text AS role FROM profiles WHERE user_id = auth.uid() INTO me;
  IF me.id IS NULL THEN RAISE EXCEPTION 'Tidak terautentikasi'; END IF;
  SELECT * FROM pos_transactions WHERE id = _tx FOR UPDATE INTO t;
  IF t.id IS NULL THEN RAISE EXCEPTION 'Transaksi tidak ditemukan'; END IF;
  IF t.status IN ('void','voided') THEN RAISE EXCEPTION 'Transaksi sudah dibatalkan'; END IF;
  IF NOT (t.kasir_id = me.id OR public.is_ho_user() OR (t.branch_id = me.branch_id AND me.role IN ('branch_manager','sb_branch_manager','2_Hub_Branch_Manager','3_SB_Branch_Manager'))) THEN
    RAISE EXCEPTION 'Tidak punya akses membatalkan transaksi ini';
  END IF;
  ratio := CASE WHEN coalesce(t.subtotal,0) > 0 THEN t.total / t.subtotal ELSE 1 END;
  FOR l IN SELECT * FROM jsonb_array_elements(coalesce(_lines,'[]'::jsonb)) LOOP
    q := coalesce((l->>'qty')::numeric, 0);
    IF q <= 0 THEN CONTINUE; END IF;
    SELECT * FROM pos_transaction_items WHERE id = (l->>'id')::uuid AND transaction_id = _tx FOR UPDATE INTO it;
    IF it.id IS NULL THEN RAISE EXCEPTION 'Item tidak ditemukan'; END IF;
    IF q > it.qty THEN RAISE EXCEPTION 'Jumlah void % melebihi qty %', it.product_name, it.qty; END IF;
    unit := CASE WHEN it.qty > 0 THEN it.subtotal_item / it.qty ELSE 0 END;
    line_ref := round(unit * q * ratio);
    UPDATE pos_transaction_items SET qty = qty - q, subtotal_item = subtotal_item - round(unit * q),
      void_qty = void_qty + q, void_amount = void_amount + line_ref, void_reason = trim(_reason), void_at = now(), void_by = me.id
      WHERE id = it.id;
    refund := refund + line_ref;
  END LOOP;
  IF refund <= 0 THEN RAISE EXCEPTION 'Pilih minimal satu item'; END IF;

  IF NOT EXISTS (SELECT 1 FROM pos_transaction_items WHERE transaction_id = _tx AND qty > 0) THEN
    UPDATE pos_transactions SET status = 'void', void_at = now(), void_by = me.id, void_reason = trim(_reason), refund_total = refund_total + refund WHERE id = _tx;
    RETURN refund;
  END IF;
  -- reduce payment: non-cash second leg first, then first leg
  remaining := refund;
  UPDATE pos_transactions SET
    amount_2 = greatest(amount_2 - least(remaining, amount_2), 0),
    amount_1 = greatest(amount_1 - greatest(remaining - amount_2, 0), 0),
    subtotal = greatest(subtotal - round(refund / ratio), 0),
    total = greatest(total - refund, 0),
    refund_total = refund_total + refund,
    notes = concat_ws(' | ', nullif(notes,''), 'Void item: ' || trim(_reason))
  WHERE id = _tx;
  RETURN refund;
END $$;
REVOKE ALL ON FUNCTION public.void_pos_transaction_items(uuid, jsonb, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.void_pos_transaction_items(uuid, jsonb, text) TO authenticated;