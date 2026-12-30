-- Remove hard BEFORE INSERT trigger on rider_stock_request_items that could abort
-- multi-item rider orders and leave orphan 0-item pending rows in POS when a rider
-- still has a cached client. Sold-out enforcement remains real-time in RiderStockRequestForm.
DROP TRIGGER IF EXISTS trg_guard_rider_stock_request_sold_out ON public.rider_stock_request_items;
DROP FUNCTION IF EXISTS public.guard_rider_stock_request_sold_out();

UPDATE public.rider_stock_requests r
SET status = 'cancelled',
    hub_notes = COALESCE(hub_notes, 'Dibatalkan otomatis (0 item akibat menu habis)')
WHERE r.status = 'pending'
  AND NOT EXISTS (
    SELECT 1 FROM public.rider_stock_request_items i WHERE i.request_id = r.id
  );
