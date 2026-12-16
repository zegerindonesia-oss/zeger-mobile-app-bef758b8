-- Read-only regression assertions against the recorded Bluru journals.
DO $$
DECLARE total numeric; n integer; denied boolean := false;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', '', true);
  BEGIN
    PERFORM * FROM public.report_journal_expenses('2026-11-01','2026-11-30',NULL);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'not authenticated' THEN denied := true; ELSE RAISE; END IF;
  END;
  IF NOT denied THEN RAISE EXCEPTION 'Anonymous journal access was allowed'; END IF;
  PERFORM set_config('request.jwt.claim.sub','55942566-3662-482f-b714-2b185f8d0c57',true);
  SELECT sum(amount) INTO total FROM public.report_journal_expenses('2026-11-01','2026-11-30','0ae48c18-8f2a-4efb-827f-828cdb3d4107') WHERE category='Gaji & Upah';
  IF total IS DISTINCT FROM 1400000::numeric THEN RAISE EXCEPTION 'Bluru salary expected 1400000, got %',total; END IF;
  SELECT sum(amount) INTO total FROM public.report_journal_expenses('2026-11-01','2026-11-30','0ae48c18-8f2a-4efb-827f-828cdb3d4107') WHERE category='Listrik, Air & Internet';
  IF total IS DISTINCT FROM 100000::numeric THEN RAISE EXCEPTION 'Bluru electricity expected 100000, got %',total; END IF;
  SELECT sum(amount) INTO total FROM public.pos_profit_loss_expenses('0ae48c18-8f2a-4efb-827f-828cdb3d4107','2026-11-01T00:00:00+07:00','2026-11-30T23:59:59+07:00') WHERE movement_type='out';
  IF total IS DISTINCT FROM 1706900::numeric THEN RAISE EXCEPTION 'Bluru total expected 1706900, got %',total; END IF;
  SELECT count(*) INTO n FROM public.report_journal_expenses('2026-12-01','2026-12-06','0ae48c18-8f2a-4efb-827f-828cdb3d4107');
  IF n <> 0 THEN RAISE EXCEPTION 'November costs leaked into December'; END IF;
END $$;
-- Cashier cash-out feeds the daily operational post.
DO $$
DECLARE total numeric;
BEGIN
  PERFORM set_config('request.jwt.claim.sub','55942566-3662-482f-b714-2b185f8d0c57',true);
  SELECT sum(amount) INTO total FROM public.report_cashier_expenses('2026-11-01','2026-11-30','0ae48c18-8f2a-4efb-827f-828cdb3d4107');
  IF total IS DISTINCT FROM 206900::numeric THEN RAISE EXCEPTION 'Bluru cashier expenses expected 206900, got %',total; END IF;
END $$;
