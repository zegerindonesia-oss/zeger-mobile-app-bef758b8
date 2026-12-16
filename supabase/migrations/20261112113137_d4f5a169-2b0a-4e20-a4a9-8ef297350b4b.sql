CREATE TABLE public.pos_held_bills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL,
  label text NOT NULL,
  order_type text,
  customer_name text,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  discount_bill numeric NOT NULL DEFAULT 0,
  total numeric NOT NULL DEFAULT 0,
  member_id uuid,
  cashier_name text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pos_held_bills TO authenticated;
GRANT ALL ON public.pos_held_bills TO service_role;
ALTER TABLE public.pos_held_bills ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Branch staff manage held bills" ON public.pos_held_bills FOR ALL TO authenticated
  USING (branch_id = public.get_current_user_branch() OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = auth.uid() AND p.role::text IN ('ho_admin','ho_owner','1_HO_Admin','1_HO_Owner')))
  WITH CHECK (branch_id = public.get_current_user_branch() OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = auth.uid() AND p.role::text IN ('ho_admin','ho_owner','1_HO_Admin','1_HO_Owner')));
CREATE INDEX pos_held_bills_branch_idx ON public.pos_held_bills(branch_id, created_at);

ALTER TABLE public.customer_points_history ADD COLUMN IF NOT EXISTS expires_at timestamptz;
ALTER TABLE public.customer_points_history ADD COLUMN IF NOT EXISTS expired_processed boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.award_loyalty_points(_member_id uuid, _amount numeric, _source text, _reference_id text DEFAULT NULL::text, _description text DEFAULT NULL::text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE cfg JSONB; per_point NUMERIC; min_trx NUMERIC; enabled BOOLEAN; pts INTEGER; existing INTEGER; exp_days INTEGER;
BEGIN
  IF _member_id IS NULL OR _amount IS NULL OR _amount <= 0 THEN RETURN 0; END IF;
  IF _reference_id IS NOT NULL THEN
    SELECT change INTO existing FROM public.customer_points_history WHERE source = _source AND reference_id = _reference_id LIMIT 1;
    IF existing IS NOT NULL THEN RETURN existing; END IF;
  END IF;
  SELECT setting_value INTO cfg FROM public.app_settings WHERE setting_key = 'loyalty.earning' AND is_active = true LIMIT 1;
  enabled := COALESCE((cfg->>'enabled')::boolean, true);
  per_point := COALESCE((cfg->>'rupiah_per_point')::numeric, 10000);
  min_trx := COALESCE((cfg->>'min_transaction')::numeric, 0);
  exp_days := COALESCE(NULLIF(cfg->>'expiry_days','')::int, 0);
  IF NOT enabled OR per_point <= 0 OR _amount < min_trx THEN RETURN 0; END IF;
  pts := floor(_amount / per_point)::int;
  IF pts <= 0 THEN RETURN 0; END IF;
  INSERT INTO public.customer_points_history (user_id, change, description, source, reference_id, status, expires_at)
  VALUES (_member_id, pts, COALESCE(_description, 'Poin dari transaksi ' || _source), _source, _reference_id, 'earned',
    CASE WHEN exp_days > 0 THEN now() + make_interval(days => exp_days) END)
  ON CONFLICT DO NOTHING;
  UPDATE public.customer_users SET points = COALESCE(points, 0) + pts WHERE id = _member_id;
  RETURN pts;
END; $function$;

CREATE OR REPLACE FUNCTION public.expire_loyalty_points()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE r RECORD; bal INTEGER; take INTEGER; n INTEGER := 0;
BEGIN
  FOR r IN SELECT id, user_id, change FROM public.customer_points_history
    WHERE change > 0 AND expires_at IS NOT NULL AND expires_at < now() AND NOT expired_processed
    ORDER BY expires_at
  LOOP
    SELECT COALESCE(points,0) INTO bal FROM public.customer_users WHERE id = r.user_id FOR UPDATE;
    take := LEAST(r.change, GREATEST(COALESCE(bal,0),0));
    UPDATE public.customer_points_history SET expired_processed = true WHERE id = r.id;
    IF take > 0 THEN
      UPDATE public.customer_users SET points = bal - take WHERE id = r.user_id;
      INSERT INTO public.customer_points_history (user_id, change, description, source, reference_id, status)
      VALUES (r.user_id, -take, 'Poin kedaluwarsa', 'expiry', 'EXP-' || r.id::text, 'expired');
      n := n + 1;
    END IF;
  END LOOP;
  RETURN n;
END; $function$;
GRANT EXECUTE ON FUNCTION public.expire_loyalty_points() TO authenticated;