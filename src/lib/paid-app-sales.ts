import { supabase } from '@/integrations/supabase/client';
import { appHistoryItems, mergeAppHistory } from './pos-app-history';

/** Read-only paid app bills not yet materialized in POS; RPCs authorize each branch.
 * Never assign these orders to an unrelated shift or copy settled records.
 */
export async function fetchPaidAppSales(from: string, to: string, branchId?: string | string[], client = supabase): Promise<any[]> {
  let branches: { id: string }[] = [];
  if (Array.isArray(branchId) ? branchId.length : branchId) branches = (Array.isArray(branchId) ? branchId : [branchId as string]).map((id) => ({ id }));
  else {
    const { data, error } = await client.rpc('pos_app_order_branches');
    if (error) throw error;
    branches = data || [];
  }
  const rows: any[] = [];
  for (const branch of branches) {
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await client.rpc('pos_paid_app_history', {
        _branch: branch.id, _from: `${from}T00:00:00+07:00`, _to: `${to}T23:59:59.999+07:00`, _offset: offset,
      });
      if (error) throw error;
      const page = Array.isArray(data) ? data : [];
      const mapped = mergeAppHistory([], page).map(row => ({ ...row, branch_id: branch.id,
        discount_item: 0, tax: 0, void_at: null, shift_id: null,
        pos_transaction_items: appHistoryItems(row._items || []).map(item => ({ ...item, transaction_id: row.id })),
      }));
      rows.push(...mapped);
      if (page.length < 1000) break;
    }
  }
  return rows;
}