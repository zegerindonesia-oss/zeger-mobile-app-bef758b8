-- Speed up Stock Card Rider queries filtering stock_movements by rider_id + created_at
CREATE INDEX IF NOT EXISTS idx_stock_movements_rider_created
  ON public.stock_movements (rider_id, created_at);
