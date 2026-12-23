-- 1. Tenant Messaging Wallet (Prepaid credits for official WhatsApp Meta API & Email Blast)
CREATE TABLE IF NOT EXISTS public.tenant_messaging_wallets (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  balance_idr bigint NOT NULL DEFAULT 0 CHECK (balance_idr >= 0),
  wa_unit_price_idr integer NOT NULL DEFAULT 900,
  email_unit_price_idr integer NOT NULL DEFAULT 40,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.tenant_messaging_wallets ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.tenant_messaging_wallets TO authenticated;
GRANT ALL ON public.tenant_messaging_wallets TO service_role;

DROP POLICY IF EXISTS "Tenant view own messaging wallet" ON public.tenant_messaging_wallets;
CREATE POLICY "Tenant view own messaging wallet" ON public.tenant_messaging_wallets
  FOR SELECT TO authenticated
  USING (tenant_id = public.current_tenant_id() OR public.is_platform_admin(auth.uid()));

-- 2. DOKU / Manual Top-up Orders
CREATE TABLE IF NOT EXISTS public.crm_credit_topups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES public.tenants(id) ON DELETE CASCADE,
  amount_idr integer NOT NULL CHECK (amount_idr >= 10000),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed','expired')),
  payment_method text NOT NULL DEFAULT 'doku',
  payment_url text,
  created_by uuid,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_crm_credit_topups_tenant ON public.crm_credit_topups(tenant_id, created_at DESC);
ALTER TABLE public.crm_credit_topups ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.crm_credit_topups TO authenticated;
GRANT ALL ON public.crm_credit_topups TO service_role;

DROP POLICY IF EXISTS "Tenant view own credit topups" ON public.crm_credit_topups;
CREATE POLICY "Tenant view own credit topups" ON public.crm_credit_topups
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (tenant_id = public.current_tenant_id() OR public.is_platform_admin(auth.uid()))
  WITH CHECK (tenant_id = public.current_tenant_id() OR public.is_platform_admin(auth.uid()));

DROP POLICY IF EXISTS "CRM users read own topups" ON public.crm_credit_topups;
CREATE POLICY "CRM users read own topups" ON public.crm_credit_topups
  FOR SELECT TO authenticated
  USING (public.crm_can_access());

-- 3. Immutable Credit Ledger
CREATE TABLE IF NOT EXISTS public.messaging_credit_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  change_idr integer NOT NULL,
  balance_after_idr bigint NOT NULL,
  kind text NOT NULL CHECK (kind IN ('topup','blast_debit','blast_refund','manual_adjustment')),
  reference_id text,
  description text NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_messaging_credit_ledger_tenant ON public.messaging_credit_ledger(tenant_id, created_at DESC);
ALTER TABLE public.messaging_credit_ledger ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.messaging_credit_ledger TO authenticated;
GRANT ALL ON public.messaging_credit_ledger TO service_role;

DROP POLICY IF EXISTS "Tenant isolation messaging_credit_ledger" ON public.messaging_credit_ledger;
CREATE POLICY "Tenant isolation messaging_credit_ledger" ON public.messaging_credit_ledger
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (tenant_id = public.current_tenant_id() OR public.is_platform_admin(auth.uid()))
  WITH CHECK (tenant_id = public.current_tenant_id() OR public.is_platform_admin(auth.uid()));

DROP POLICY IF EXISTS "CRM users read credit ledger" ON public.messaging_credit_ledger;
CREATE POLICY "CRM users read credit ledger" ON public.messaging_credit_ledger
  FOR SELECT TO authenticated
  USING (public.crm_can_access());

-- 4. CRM Blast Campaigns & Recipients
CREATE TABLE IF NOT EXISTS public.crm_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES public.tenants(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('whatsapp_meta','email_api','manual')),
  title text NOT NULL,
  message_body text NOT NULL,
  template_name text,
  voucher_code text,
  target_count integer NOT NULL DEFAULT 0,
  sent_count integer NOT NULL DEFAULT 0,
  failed_count integer NOT NULL DEFAULT 0,
  unit_price_idr integer NOT NULL DEFAULT 0,
  total_cost_idr integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('draft','queued','sending','completed','failed')),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_crm_campaigns_tenant ON public.crm_campaigns(tenant_id, created_at DESC);
ALTER TABLE public.crm_campaigns ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.crm_campaigns TO authenticated;
GRANT ALL ON public.crm_campaigns TO service_role;

DROP POLICY IF EXISTS "Tenant isolation crm_campaigns" ON public.crm_campaigns;
CREATE POLICY "Tenant isolation crm_campaigns" ON public.crm_campaigns
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (tenant_id = public.current_tenant_id())
  WITH CHECK (tenant_id = public.current_tenant_id());

DROP POLICY IF EXISTS "CRM users read campaigns" ON public.crm_campaigns;
CREATE POLICY "CRM users read campaigns" ON public.crm_campaigns
  FOR SELECT TO authenticated
  USING (public.crm_can_access());

CREATE TABLE IF NOT EXISTS public.crm_campaign_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.crm_campaigns(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  customer_id uuid,
  customer_name text,
  destination text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','delivered','read','failed')),
  provider_message_id text,
  error_message text,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_crm_campaign_recipients_campaign ON public.crm_campaign_recipients(campaign_id);
ALTER TABLE public.crm_campaign_recipients ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.crm_campaign_recipients TO authenticated;
GRANT ALL ON public.crm_campaign_recipients TO service_role;

DROP POLICY IF EXISTS "Tenant isolation crm_campaign_recipients" ON public.crm_campaign_recipients;
CREATE POLICY "Tenant isolation crm_campaign_recipients" ON public.crm_campaign_recipients
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (tenant_id = public.current_tenant_id())
  WITH CHECK (tenant_id = public.current_tenant_id());

DROP POLICY IF EXISTS "CRM users read campaign recipients" ON public.crm_campaign_recipients;
CREATE POLICY "CRM users read campaign recipients" ON public.crm_campaign_recipients
  FOR SELECT TO authenticated
  USING (public.crm_can_access());

-- 5. RPC: Get or initialize current tenant's messaging wallet + recent activity
CREATE OR REPLACE FUNCTION public.crm_get_wallet()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  tid uuid := public.current_tenant_id();
  w record;
BEGIN
  IF NOT public.crm_can_access() OR tid IS NULL THEN RAISE EXCEPTION 'forbidden'; END IF;
  INSERT INTO public.tenant_messaging_wallets (tenant_id) VALUES (tid) ON CONFLICT (tenant_id) DO NOTHING;
  SELECT * INTO w FROM public.tenant_messaging_wallets WHERE tenant_id = tid;
  RETURN jsonb_build_object(
    'tenant_id', w.tenant_id,
    'balance_idr', w.balance_idr,
    'wa_unit_price_idr', w.wa_unit_price_idr,
    'email_unit_price_idr', w.email_unit_price_idr,
    'updated_at', w.updated_at,
    'recent_ledger', coalesce((
      SELECT jsonb_agg(row_to_json(l)) FROM (
        SELECT id, change_idr, balance_after_idr, kind, description, created_at
        FROM public.messaging_credit_ledger
        WHERE tenant_id = tid ORDER BY created_at DESC LIMIT 20
      ) l
    ), '[]'::jsonb),
    'recent_campaigns', coalesce((
      SELECT jsonb_agg(row_to_json(c)) FROM (
        SELECT id, channel, title, target_count, sent_count, failed_count, total_cost_idr, status, created_at
        FROM public.crm_campaigns
        WHERE tenant_id = tid ORDER BY created_at DESC LIMIT 15
      ) c
    ), '[]'::jsonb)
  );
END $function$;
REVOKE EXECUTE ON FUNCTION public.crm_get_wallet() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crm_get_wallet() TO authenticated;

-- 6. RPC: Atomically complete a paid DOKU top-up (called by service_role in doku-payment)
CREATE OR REPLACE FUNCTION public.crm_complete_credit_topup(_topup_id uuid, _paid_amount integer)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  t record;
  new_bal bigint;
BEGIN
  SELECT * INTO t FROM public.crm_credit_topups WHERE id = _topup_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Top-up tidak ditemukan'; END IF;
  IF t.status = 'paid' THEN
    SELECT balance_idr INTO new_bal FROM public.tenant_messaging_wallets WHERE tenant_id = t.tenant_id;
    RETURN coalesce(new_bal, 0);
  END IF;
  IF _paid_amount IS NOT NULL AND _paid_amount <> t.amount_idr THEN
    RAISE EXCEPTION 'Nominal pembayaran tidak sesuai';
  END IF;

  INSERT INTO public.tenant_messaging_wallets (tenant_id, balance_idr) VALUES (t.tenant_id, 0) ON CONFLICT (tenant_id) DO NOTHING;

  UPDATE public.tenant_messaging_wallets
  SET balance_idr = balance_idr + t.amount_idr,
      updated_at = now()
  WHERE tenant_id = t.tenant_id
  RETURNING balance_idr INTO new_bal;

  UPDATE public.crm_credit_topups
  SET status = 'paid', paid_at = now()
  WHERE id = _topup_id;

  INSERT INTO public.messaging_credit_ledger (tenant_id, change_idr, balance_after_idr, kind, reference_id, description, created_by)
  VALUES (t.tenant_id, t.amount_idr, new_bal, 'topup', _topup_id::text, 'Isi Saldo Blast via DOKU', t.created_by);

  RETURN new_bal;
END $function$;
REVOKE EXECUTE ON FUNCTION public.crm_complete_credit_topup(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crm_complete_credit_topup(uuid, integer) TO service_role;

-- 7. RPC: Superadmin manual top-up for any tenant
CREATE OR REPLACE FUNCTION public.crm_superadmin_topup_wallet(_tenant_id uuid, _amount_idr integer, _note text DEFAULT 'Top-up manual oleh admin FlowF&B')
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  tid uuid := coalesce(_tenant_id, public.current_tenant_id());
  new_bal bigint;
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'Hanya Superadmin FlowF&B yang dapat melakukan top-up manual'; END IF;
  IF _amount_idr IS NULL OR _amount_idr = 0 THEN RAISE EXCEPTION 'Nominal tidak boleh 0'; END IF;

  INSERT INTO public.tenant_messaging_wallets (tenant_id, balance_idr) VALUES (tid, 0) ON CONFLICT (tenant_id) DO NOTHING;

  UPDATE public.tenant_messaging_wallets
  SET balance_idr = GREATEST(0, balance_idr + _amount_idr),
      updated_at = now()
  WHERE tenant_id = tid
  RETURNING balance_idr INTO new_bal;

  INSERT INTO public.messaging_credit_ledger (tenant_id, change_idr, balance_after_idr, kind, description, created_by)
  VALUES (tid, _amount_idr, new_bal, 'manual_adjustment', coalesce(nullif(trim(_note), ''), 'Top-up manual oleh admin FlowF&B'), auth.uid());

  RETURN new_bal;
END $function$;
REVOKE EXECUTE ON FUNCTION public.crm_superadmin_topup_wallet(uuid, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crm_superadmin_topup_wallet(uuid, integer, text) TO authenticated;

