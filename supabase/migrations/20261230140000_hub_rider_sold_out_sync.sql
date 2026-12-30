-- Enable realtime for pos_branch_settings so Rider App & Back Office sync sold-out toggles instantly
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'pos_branch_settings'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.pos_branch_settings;
  END IF;
END $$;

-- Guard rider_stock_request_items against ordering products marked sold out at the target Hub
CREATE OR REPLACE FUNCTION public.guard_rider_stock_request_sold_out()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_hub_id uuid;
  v_prod_name text;
BEGIN
  -- Only block rider-initiated requested quantities (allow Hub manual adjustments where requested_qty = 0)
  IF COALESCE(NEW.requested_qty, 0) <= 0 THEN
    RETURN NEW;
  END IF;

  SELECT hub_branch_id INTO v_hub_id
  FROM public.rider_stock_requests
  WHERE id = NEW.request_id;

  IF v_hub_id IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.pos_branch_settings s
    WHERE s.branch_id = v_hub_id
      AND NEW.product_id = ANY(COALESCE(s.sold_out_product_ids, '{}'))
  ) THEN
    SELECT name INTO v_prod_name FROM public.products WHERE id = NEW.product_id;
    RAISE EXCEPTION 'Stok menu "%" sedang habis di Hub tujuan', COALESCE(v_prod_name, 'tersebut');
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_rider_stock_request_sold_out ON public.rider_stock_request_items;
CREATE TRIGGER trg_guard_rider_stock_request_sold_out
  BEFORE INSERT ON public.rider_stock_request_items
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_rider_stock_request_sold_out();
