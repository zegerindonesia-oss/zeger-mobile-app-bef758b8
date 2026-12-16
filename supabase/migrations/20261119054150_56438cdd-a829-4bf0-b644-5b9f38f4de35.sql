CREATE OR REPLACE FUNCTION public.auto_create_kds_ticket()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE new_ticket_id uuid;
BEGIN
  IF NEW.status NOT IN ('paid','preparing') OR NEW.order_type = 'internal' THEN RETURN NEW; END IF;
  IF NOT EXISTS (SELECT 1 FROM branches b JOIN tenants t ON t.id=b.tenant_id WHERE b.id=NEW.branch_id AND 'kds' = ANY(t.modules)) THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM pos_kds_tickets WHERE transaction_id = NEW.id) THEN RETURN NEW; END IF;
  INSERT INTO pos_kds_tickets (transaction_id, branch_id, status, order_type, table_number,
    external_order_id, customer_name, transaction_number, notes, queue_number)
  VALUES (NEW.id, NEW.branch_id, 'queued', NEW.order_type, NEW.table_number,
    NEW.external_order_id, NEW.customer_name, NEW.transaction_number, NEW.notes, NEW.queue_number)
  RETURNING id INTO new_ticket_id;
  INSERT INTO pos_kds_ticket_items (ticket_id, product_id, product_name, qty, notes)
  SELECT new_ticket_id, ti.product_id, ti.product_name, ti.qty, ti.notes
  FROM pos_transaction_items ti WHERE ti.transaction_id = NEW.id;
  UPDATE pos_transactions SET kitchen_status = 'preparing' WHERE id = NEW.id;
  RETURN NEW;
END $function$;

ALTER TABLE public.pos_branch_settings ADD COLUMN IF NOT EXISTS sold_out_product_ids uuid[] NOT NULL DEFAULT '{}';

CREATE OR REPLACE FUNCTION public.pos_set_product_sold_out(_branch_id uuid, _product_id uuid, _sold_out boolean)
RETURNS uuid[] LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE res uuid[];
BEGIN
  IF NOT public.pos_can_handle_branch(_branch_id) THEN RAISE EXCEPTION 'Tidak berwenang untuk cabang ini'; END IF;
  IF NOT EXISTS (SELECT 1 FROM products p JOIN branches b ON b.tenant_id=p.tenant_id WHERE p.id=_product_id AND b.id=_branch_id) THEN RAISE EXCEPTION 'Menu tidak ditemukan'; END IF;
  INSERT INTO pos_branch_settings(branch_id) VALUES (_branch_id) ON CONFLICT (branch_id) DO NOTHING;
  UPDATE pos_branch_settings SET sold_out_product_ids = CASE WHEN _sold_out
      THEN (SELECT array_agg(DISTINCT x) FROM unnest(array_append(sold_out_product_ids,_product_id)) x)
      ELSE array_remove(sold_out_product_ids,_product_id) END,
    updated_by = auth.uid()
  WHERE branch_id=_branch_id RETURNING sold_out_product_ids INTO res;
  RETURN COALESCE(res,'{}');
END $$;
REVOKE ALL ON FUNCTION public.pos_set_product_sold_out(uuid,uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pos_set_product_sold_out(uuid,uuid,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_table_guest_menu(_branch_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'description',p.description,'price',p.price,'image_url',p.image_url,'category',p.category,'sub_category',p.sub_category,'brand',p.brand,'custom_options',p.custom_options,
   'sold_out', p.id = ANY(COALESCE(s.sold_out_product_ids,'{}'))) ORDER BY p.name),'[]'::jsonb)
 FROM public.products p JOIN public.branches b ON b.id=_branch_id AND b.is_active AND b.tenant_id=p.tenant_id
 LEFT JOIN public.pos_branch_settings s ON s.branch_id=b.id
 WHERE p.is_active AND p.show_in_customer_app AND NOT (p.id = ANY(COALESCE(s.hidden_product_ids,'{}')));
$$;

CREATE OR REPLACE FUNCTION public.reject_sold_out_customer_item()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NEW.product_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM customer_orders o JOIN pos_branch_settings s ON s.branch_id=o.outlet_id
    WHERE o.id=NEW.order_id AND NEW.product_id = ANY(s.sold_out_product_ids)) THEN
    RAISE EXCEPTION 'Menu sedang habis di cabang ini';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS reject_sold_out_customer_item ON public.customer_order_items;
CREATE TRIGGER reject_sold_out_customer_item BEFORE INSERT ON public.customer_order_items FOR EACH ROW EXECUTE FUNCTION public.reject_sold_out_customer_item();