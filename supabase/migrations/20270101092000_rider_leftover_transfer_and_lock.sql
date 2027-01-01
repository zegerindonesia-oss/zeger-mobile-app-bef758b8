-- 1. Transfer Stok Antar Rider (oper sisa stok fisik antar rider agar sistem & fisik cocok)
CREATE TABLE IF NOT EXISTS public.rider_leftover_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL DEFAULT public.current_tenant_id() REFERENCES public.tenants(id),
  hub_branch_id uuid NOT NULL REFERENCES public.branches(id),
  from_rider_id uuid NOT NULL REFERENCES public.profiles(id),
  to_rider_id uuid NOT NULL REFERENCES public.profiles(id),
  source_shift_date date NOT NULL,
  source_shift_id uuid NULL REFERENCES public.shift_management(id),
  notes text NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'consumed', 'cancelled')),
  consumed_request_id uuid NULL REFERENCES public.rider_stock_requests(id),
  consumed_at timestamptz NULL,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (from_rider_id <> to_rider_id)
);

CREATE INDEX IF NOT EXISTS idx_rlt_tenant_hub ON public.rider_leftover_transfers (tenant_id, hub_branch_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rlt_from_rider ON public.rider_leftover_transfers (from_rider_id, status);
CREATE INDEX IF NOT EXISTS idx_rlt_to_rider ON public.rider_leftover_transfers (to_rider_id, status);

CREATE TABLE IF NOT EXISTS public.rider_leftover_transfer_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_id uuid NOT NULL REFERENCES public.rider_leftover_transfers(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id),
  quantity integer NOT NULL CHECK (quantity > 0)
);

CREATE INDEX IF NOT EXISTS idx_rlti_transfer ON public.rider_leftover_transfer_items (transfer_id);

-- 2. Lock table: prevents the same shift's leftover from being pulled twice
CREATE TABLE IF NOT EXISTS public.rider_leftover_consumptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL DEFAULT public.current_tenant_id() REFERENCES public.tenants(id),
  rider_id uuid NOT NULL REFERENCES public.profiles(id),
  source_shift_id uuid NOT NULL REFERENCES public.shift_management(id),
  source_shift_date date NOT NULL,
  consumed_request_id uuid NULL REFERENCES public.rider_stock_requests(id),
  consumed_by uuid NOT NULL DEFAULT auth.uid(),
  consumed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (rider_id, source_shift_id)
);

CREATE INDEX IF NOT EXISTS idx_rlc_rider ON public.rider_leftover_consumptions (rider_id, source_shift_date DESC);

-- RLS
ALTER TABLE public.rider_leftover_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rider_leftover_transfer_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rider_leftover_consumptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Tenant staff view rider_leftover_transfers" ON public.rider_leftover_transfers;
CREATE POLICY "Tenant staff view rider_leftover_transfers"
  ON public.rider_leftover_transfers FOR SELECT
  USING (tenant_id = public.current_tenant_id() AND public.is_staff_user());

DROP POLICY IF EXISTS "Hub or HO manage rider_leftover_transfers" ON public.rider_leftover_transfers;
CREATE POLICY "Hub or HO manage rider_leftover_transfers"
  ON public.rider_leftover_transfers FOR ALL
  USING (tenant_id = public.current_tenant_id() AND (public.is_ho_user() OR public.pos_can_handle_branch(hub_branch_id)))
  WITH CHECK (tenant_id = public.current_tenant_id() AND (public.is_ho_user() OR public.pos_can_handle_branch(hub_branch_id)));

DROP POLICY IF EXISTS "Tenant staff view rider_leftover_transfer_items" ON public.rider_leftover_transfer_items;
CREATE POLICY "Tenant staff view rider_leftover_transfer_items"
  ON public.rider_leftover_transfer_items FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.rider_leftover_transfers t
    WHERE t.id = rider_leftover_transfer_items.transfer_id
      AND t.tenant_id = public.current_tenant_id()
      AND public.is_staff_user()
  ));

DROP POLICY IF EXISTS "Tenant staff view rider_leftover_consumptions" ON public.rider_leftover_consumptions;
CREATE POLICY "Tenant staff view rider_leftover_consumptions"
  ON public.rider_leftover_consumptions FOR SELECT
  USING (tenant_id = public.current_tenant_id() AND public.is_staff_user());

-- 3. RPC: create_rider_leftover_transfer
CREATE OR REPLACE FUNCTION public.create_rider_leftover_transfer(
  _hub_branch_id uuid,
  _from_rider_id uuid,
  _to_rider_id uuid,
  _source_shift_id uuid,
  _source_shift_date date,
  _items jsonb,
  _notes text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_tenant_id uuid := public.current_tenant_id();
  v_transfer_id uuid;
  v_item jsonb;
  v_pid uuid;
  v_qty integer;
  v_count integer := 0;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  IF NOT (public.is_ho_user() OR public.pos_can_handle_branch(_hub_branch_id)) THEN
    RAISE EXCEPTION 'Tidak berwenang melakukan Transfer Stok di cabang ini';
  END IF;
  IF _from_rider_id = _to_rider_id THEN
    RAISE EXCEPTION 'Rider asal dan rider tujuan tidak boleh sama';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.branches WHERE id = _hub_branch_id AND tenant_id = v_tenant_id) THEN
    RAISE EXCEPTION 'Branch Hub tidak ditemukan';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _from_rider_id AND tenant_id = v_tenant_id)
     OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _to_rider_id AND tenant_id = v_tenant_id) THEN
    RAISE EXCEPTION 'Rider tidak ditemukan pada tenant ini';
  END IF;
  IF _items IS NULL OR jsonb_typeof(_items) <> 'array' OR jsonb_array_length(_items) = 0 THEN
    RAISE EXCEPTION 'Pilih minimal 1 menu untuk di-transfer';
  END IF;

  INSERT INTO public.rider_leftover_transfers (
    tenant_id, hub_branch_id, from_rider_id, to_rider_id,
    source_shift_id, source_shift_date, notes, status, created_by
  )
  VALUES (
    v_tenant_id, _hub_branch_id, _from_rider_id, _to_rider_id,
    _source_shift_id, _source_shift_date, NULLIF(trim(COALESCE(_notes, '')), ''), 'pending', auth.uid()
  )
  RETURNING id INTO v_transfer_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(_items)
  LOOP
    v_pid := (v_item->>'product_id')::uuid;
    v_qty := COALESCE((v_item->>'quantity')::integer, 0);
    IF v_pid IS NOT NULL AND v_qty > 0 THEN
      INSERT INTO public.rider_leftover_transfer_items (transfer_id, product_id, quantity)
      VALUES (v_transfer_id, v_pid, v_qty);
      v_count := v_count + 1;
    END IF;
  END LOOP;

  IF v_count = 0 THEN
    RAISE EXCEPTION 'Jumlah item transfer harus lebih dari 0';
  END IF;

  RETURN v_transfer_id;
END;
$$;

-- 4. RPC: cancel_rider_leftover_transfer
CREATE OR REPLACE FUNCTION public.cancel_rider_leftover_transfer(_transfer_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_hub uuid;
  v_status text;
BEGIN
  SELECT hub_branch_id, status INTO v_hub, v_status
  FROM public.rider_leftover_transfers
  WHERE id = _transfer_id AND tenant_id = public.current_tenant_id();

  IF v_hub IS NULL THEN RAISE EXCEPTION 'Data transfer tidak ditemukan'; END IF;
  IF NOT (public.is_ho_user() OR public.pos_can_handle_branch(v_hub)) THEN
    RAISE EXCEPTION 'Tidak berwenang membatalkan transfer ini';
  END IF;
  IF v_status <> 'pending' THEN
    RAISE EXCEPTION 'Transfer sudah dipakai atau dibatalkan';
  END IF;

  UPDATE public.rider_leftover_transfers
  SET status = 'cancelled'
  WHERE id = _transfer_id;
END;
$$;

-- 5. RPC: mark_rider_leftover_consumed (locks own shift leftover + marks incoming transfers consumed)
CREATE OR REPLACE FUNCTION public.mark_rider_leftover_consumed(
  _rider_id uuid,
  _source_shift_id uuid DEFAULT NULL,
  _source_shift_date date DEFAULT NULL,
  _request_id uuid DEFAULT NULL,
  _transfer_ids uuid[] DEFAULT '{}'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_tenant_id uuid := public.current_tenant_id();
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  IF _source_shift_id IS NOT NULL AND _source_shift_date IS NOT NULL THEN
    INSERT INTO public.rider_leftover_consumptions (
      tenant_id, rider_id, source_shift_id, source_shift_date, consumed_request_id, consumed_by
    )
    VALUES (
      v_tenant_id, _rider_id, _source_shift_id, _source_shift_date, _request_id, auth.uid()
    )
    ON CONFLICT (rider_id, source_shift_id) DO NOTHING;
  END IF;

  IF _transfer_ids IS NOT NULL AND array_length(_transfer_ids, 1) > 0 THEN
    UPDATE public.rider_leftover_transfers
    SET status = 'consumed',
        consumed_request_id = _request_id,
        consumed_at = now()
    WHERE id = ANY(_transfer_ids)
      AND to_rider_id = _rider_id
      AND status = 'pending'
      AND tenant_id = v_tenant_id;
  END IF;
END;
$$;

-- 6. Upgrade rider_leftover_source to include consumed_shift_ids, transferred_out, and incoming_transfers
CREATE OR REPLACE FUNCTION public.rider_leftover_source(_rider uuid, _day date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  a timestamptz := (_day::text || ' 00:00:00+07')::timestamptz;
  b timestamptz := a + interval '1 day' + interval '12 hours';
BEGIN
  IF NOT (public.can_manage_rider_stock(_rider) OR EXISTS (
    SELECT 1 FROM profiles me JOIN profiles r ON r.id = _rider
    WHERE me.user_id = auth.uid() AND me.is_active = true
      AND me.role::text IN ('bh_kasir','2_Hub_Kasir','sb_kasir','3_SB_Kasir','branch_manager','2_Hub_Branch_Manager','sb_branch_manager','3_SB_Branch_Manager','bh_staff','2_Hub_Staff')
      AND (me.branch_id = r.branch_id OR EXISTS (SELECT 1 FROM rider_stock_requests q WHERE q.rider_id = _rider AND q.hub_branch_id = me.branch_id))
  )) THEN RAISE EXCEPTION 'forbidden'; END IF;

  RETURN jsonb_build_object(
    'shifts', COALESCE((
      SELECT jsonb_agg(to_jsonb(s) ORDER BY s.id)
      FROM (
        SELECT id, rider_id, shift_date, shift_number, shift_start_time, shift_end_time
        FROM shift_management
        WHERE rider_id = _rider AND shift_date = _day
      ) s
    ), '[]'),
    'movements', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'product_id', m.product_id, 'quantity', m.quantity, 'notes', m.notes, 'created_at', m.created_at,
        'products', jsonb_build_object('name', p.name, 'cost_price', p.cost_price, 'price', p.price, 'ck_price', p.ck_price, 'short_name', p.short_name, 'shelf_life_days', p.shelf_life_days)
      ) ORDER BY m.id)
      FROM stock_movements m LEFT JOIN products p ON p.id = m.product_id
      WHERE m.rider_id = _rider AND m.movement_type IN ('return','out') AND m.created_at >= a AND m.created_at < b
    ), '[]'),
    'waste', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('product_id', w.product_id, 'quantity', w.quantity, 'created_at', w.created_at) ORDER BY w.id)
      FROM product_waste w
      WHERE w.rider_id = _rider AND w.created_at >= a AND w.created_at < b
    ), '[]'),
    'days', COALESCE((
      SELECT jsonb_agg(d)
      FROM (SELECT DISTINCT shift_date d FROM shift_management WHERE rider_id = _rider ORDER BY 1 DESC LIMIT 10) x
    ), '[]'),
    'consumed_shift_ids', COALESCE((
      SELECT jsonb_agg(c.source_shift_id)
      FROM public.rider_leftover_consumptions c
      WHERE c.rider_id = _rider
    ), '[]'),
    'transferred_out', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'transfer_id', t.id,
        'source_shift_id', t.source_shift_id,
        'source_shift_date', t.source_shift_date,
        'product_id', ti.product_id,
        'quantity', ti.quantity
      ))
      FROM public.rider_leftover_transfers t
      JOIN public.rider_leftover_transfer_items ti ON ti.transfer_id = t.id
      WHERE t.from_rider_id = _rider
        AND t.status IN ('pending', 'consumed')
        AND t.source_shift_date = _day
    ), '[]'),
    'incoming_transfers', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'transfer_id', t.id,
        'from_rider_id', t.from_rider_id,
        'from_rider_name', fr.full_name,
        'source_shift_date', t.source_shift_date,
        'notes', t.notes,
        'created_at', t.created_at,
        'items', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'product_id', ti.product_id,
            'quantity', ti.quantity,
            'products', jsonb_build_object('name', p.name, 'cost_price', p.cost_price, 'price', p.price, 'ck_price', p.ck_price, 'short_name', p.short_name, 'shelf_life_days', p.shelf_life_days)
          ))
          FROM public.rider_leftover_transfer_items ti
          LEFT JOIN public.products p ON p.id = ti.product_id
          WHERE ti.transfer_id = t.id
        ), '[]')
      ) ORDER BY t.created_at ASC)
      FROM public.rider_leftover_transfers t
      LEFT JOIN public.profiles fr ON fr.id = t.from_rider_id
      WHERE t.to_rider_id = _rider AND t.status = 'pending'
    ), '[]')
  );
END;
$function$;

GRANT EXECUTE ON FUNCTION public.create_rider_leftover_transfer(uuid, uuid, uuid, uuid, date, jsonb, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_rider_leftover_transfer(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_rider_leftover_consumed(uuid, uuid, date, uuid, uuid[]) TO authenticated;
