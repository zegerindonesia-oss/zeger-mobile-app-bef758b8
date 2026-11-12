DROP POLICY IF EXISTS "Users can view relevant transaction items" ON public.transaction_items;
CREATE POLICY "Users can view relevant transaction items" ON public.transaction_items FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.transactions t WHERE t.id = transaction_items.transaction_id AND (
  has_role('ho_admin'::user_role)
  OR ((has_role('branch_manager'::user_role) OR has_role('sb_branch_manager'::user_role)) AND t.branch_id = get_current_user_branch())
  OR (is_rider_role() AND t.rider_id = (SELECT p.id FROM public.profiles p WHERE p.user_id = (SELECT auth.uid())))
)));
DROP POLICY IF EXISTS "Riders can view their transaction items" ON public.transaction_items;
CREATE POLICY "Riders can view their transaction items" ON public.transaction_items FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.transactions t WHERE t.id = transaction_items.transaction_id
  AND t.rider_id = (SELECT p.id FROM public.profiles p WHERE p.user_id = (SELECT auth.uid()))));
DROP POLICY IF EXISTS "BH Report users can view assigned rider transaction items" ON public.transaction_items;
CREATE POLICY "BH Report users can view assigned rider transaction items" ON public.transaction_items FOR SELECT TO authenticated
USING (has_role('bh_report'::user_role) AND EXISTS (SELECT 1 FROM public.transactions t WHERE t.id = transaction_items.transaction_id AND t.rider_id = get_assigned_rider_id()));
CREATE INDEX IF NOT EXISTS idx_transaction_items_transaction_id ON public.transaction_items(transaction_id);