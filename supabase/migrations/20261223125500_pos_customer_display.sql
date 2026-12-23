-- Customer-Facing Display (CFD / Display Pelanggan)
-- Extends pos_display_settings with per-branch promo slides, layout, welcome copy, and live cart mirror state.

ALTER TABLE public.pos_display_settings
  ADD COLUMN IF NOT EXISTS cfd_layout TEXT NOT NULL DEFAULT 'left',
  ADD COLUMN IF NOT EXISTS cfd_promo_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS cfd_welcome_title TEXT,
  ADD COLUMN IF NOT EXISTS cfd_welcome_subtitle TEXT,
  ADD COLUMN IF NOT EXISTS cfd_running_text TEXT,
  ADD COLUMN IF NOT EXISTS cfd_live_state JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS cfd_updated_at TIMESTAMPTZ;

-- Public, minimal-field read RPC for paired Customer-Facing Display tablets (no staff login on tablet).
CREATE OR REPLACE FUNCTION public.get_customer_display(_branch_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT jsonb_build_object(
    'branch_name', b.name,
    'tenant_name', COALESCE(t.name, b.name, 'Flow F&B'),
    'cfd_layout', COALESCE(s.cfd_layout, 'left'),
    'cfd_promo_items', COALESCE(s.cfd_promo_items, '[]'::jsonb),
    'cfd_welcome_title', s.cfd_welcome_title,
    'cfd_welcome_subtitle', s.cfd_welcome_subtitle,
    'cfd_running_text', COALESCE(NULLIF(s.cfd_running_text, ''), s.running_text),
    'cfd_live_state', COALESCE(s.cfd_live_state, '{}'::jsonb),
    'cfd_updated_at', s.cfd_updated_at,
    'fallback_video_url', s.video_url,
    'fallback_media_items', COALESCE(s.media_items, '[]'::jsonb)
  )
  FROM public.branches b
  LEFT JOIN public.tenants t ON t.id = b.tenant_id
  LEFT JOIN public.pos_display_settings s ON s.branch_id = b.id
  WHERE b.id = _branch_id;
$$;

-- Staff-only RPC for POS terminal to push live cart snapshot to the paired Customer Display.
CREATE OR REPLACE FUNCTION public.push_customer_display_state(_branch_id uuid, _state jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  ok boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.branches b ON b.id = _branch_id
    WHERE p.user_id = auth.uid()
      AND p.is_active = true
      AND p.tenant_id = b.tenant_id
      AND (
        p.role::text IN ('ho_admin','1_HO_Admin','ho_owner','1_HO_Owner','branch_manager','2_Hub_Branch_Manager','sb_branch_manager','3_SB_Branch_Manager')
        OR p.branch_id = _branch_id
      )
  ) INTO ok;
  IF NOT ok THEN
    RAISE EXCEPTION 'Tidak punya akses display cabang ini';
  END IF;

  INSERT INTO public.pos_display_settings (branch_id, cfd_live_state, cfd_updated_at)
  VALUES (_branch_id, COALESCE(_state, '{}'::jsonb), now())
  ON CONFLICT (branch_id) DO UPDATE
    SET cfd_live_state = EXCLUDED.cfd_live_state,
        cfd_updated_at = now();
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_customer_display(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.push_customer_display_state(uuid, jsonb) TO authenticated;

