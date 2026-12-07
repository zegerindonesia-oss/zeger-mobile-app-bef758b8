import { supabase } from '@/integrations/supabase/client';

export type JournalExpense = { branch_id: string | null; category: string; amount: number };

// This only chooses the report scope; authorization remains in the RPC.
export function journalReportBranch(profile: { role: string; branch_id?: string | null } | null | undefined) {
  return ['ho_admin', 'ho_owner', 'finance', '1_HO_Admin', '1_HO_Owner', '1_HO_Staff', 'ho_staff'].includes(profile?.role || '') ? null : profile?.branch_id || null;
}

export async function fetchJournalExpenses(from: string, to: string, branchId: string | null = null, client = supabase): Promise<JournalExpense[]> {
  const { data, error } = await client.rpc('report_journal_expenses', { _from: from, _to: to, _branch_id: branchId });
  if (error) throw error;
  return (data || []).map(row => ({ ...row, amount: Number(row.amount) }));
}

export function addJournalExpenses<T extends { exp: Record<string, number> }>(rows: JournalExpense[], getUnit: (key: string | null) => T, category: (name: string) => string) {
  rows.forEach(row => {
    const unit = getUnit(row.branch_id ? `b:${row.branch_id}` : null);
    const key = category(row.category);
    unit.exp[key] = (unit.exp[key] || 0) + row.amount;
  });
}