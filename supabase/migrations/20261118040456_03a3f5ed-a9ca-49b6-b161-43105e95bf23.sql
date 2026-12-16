ALTER TABLE public.customer_notifications
  ADD COLUMN IF NOT EXISTS image_url text,
  ADD COLUMN IF NOT EXISTS show_popup boolean NOT NULL DEFAULT false;
DROP POLICY IF EXISTS notif_insert_crm ON public.customer_notifications;
CREATE POLICY notif_insert_crm ON public.customer_notifications FOR INSERT TO authenticated
  WITH CHECK (public.crm_can_access());
DROP POLICY IF EXISTS notif_delete_crm ON public.customer_notifications;
CREATE POLICY notif_delete_crm ON public.customer_notifications FOR DELETE TO authenticated
  USING (public.crm_can_access());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_notifications TO authenticated;