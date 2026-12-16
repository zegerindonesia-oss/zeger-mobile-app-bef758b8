import { supabase } from '@/integrations/supabase/client';
import { mapExpenseToCategory } from '@/lib/financial-utils';

// Standard expense posts of the profit/loss statement, in display order. Every post is always shown, even at Rp 0.
export const EXPENSE_POSTS = [
  { key: 'rawMaterial', label: 'Beban Bahan Baku' },
  { key: 'operationalDaily', label: 'Beban Operasional Harian' },
  { key: 'salary', label: 'Beban Gaji Karyawan' },
  { key: 'rent', label: 'Beban Sewa Tempat' },
  { key: 'household', label: 'Beban Listrik, Air & Internet' },
  { key: 'environment', label: 'Beban Kebersihan & Lingkungan' },
  { key: 'marketing', label: 'Beban Pemasaran & Promosi' },
  { key: 'administration', label: 'Beban Administrasi' },
  { key: 'depreciation', label: 'Beban Penyusutan' },
  { key: 'interest', label: 'Beban Bunga' },
  { key: 'tax', label: 'Beban Pajak' },
  { key: 'other', label: 'Beban Lain-lain' },
] as const;

// Cashier cash-out is tagged as daily operational expense, whatever its cashier category.
export const CASHIER_EXPENSE_POST = 'operationalDaily';

export type ExpenseDetail = { label: string; amount: number };
export type ExpensePostRow = { key: string; label: string; amount: number; details: ExpenseDetail[] };

export function expensePostRows(exp: Record<string, number>, details: Record<string, ExpenseDetail[]> = {}): ExpensePostRow[] {
  const known = new Set<string>(EXPENSE_POSTS.map(p => p.key));
  const stray = Object.entries(exp).filter(([k]) => !known.has(k)).reduce((s, [, v]) => s + (v || 0), 0);
  return EXPENSE_POSTS.map(p => ({
    key: p.key, label: p.label,
    amount: (exp[p.key] || 0) + (p.key === 'other' ? stray : 0),
    details: (details[p.key] || []).slice().sort((a, b) => b.amount - a.amount),
  }));
}

export type CashierExpense = { branch_id: string | null; category: string; amount: number };

export async function fetchCashierExpenses(from: string, to: string, branchId: string | null = null, client: any = supabase): Promise<CashierExpense[]> {
  const { data, error } = await client.rpc('report_cashier_expenses', { _from: from, _to: to, _branch_id: branchId });
  if (error) throw error;
  return (data || []).map((row: any) => ({ ...row, amount: Number(row.amount) }));
}

export function addCashierExpenses<T extends { exp: Record<string, number> }>(rows: CashierExpense[], getUnit: (key: string | null) => T) {
  rows.forEach(row => {
    const unit = getUnit(row.branch_id ? `b:${row.branch_id}` : null);
    unit.exp[CASHIER_EXPENSE_POST] = (unit.exp[CASHIER_EXPENSE_POST] || 0) + row.amount;
  });
}

const SOURCE_LABEL: Record<string, string> = { kasir: 'Kasir', finance: 'Finance', pembelian: 'Back Office', jurnal: 'Akuntansi' };

// Groups the outlet report's expense rows (cashier, finance, purchases, journals) into the standard posts.
export function groupOutletExpenses(rows: { source: string; category: string; amount: number | string; movement_type?: string }[]): ExpensePostRow[] {
  const exp: Record<string, number> = {};
  const details: Record<string, ExpenseDetail[]> = {};
  rows.filter(r => !r.movement_type || r.movement_type === 'out').forEach(r => {
    const key = r.source === 'kasir' ? CASHIER_EXPENSE_POST : r.source === 'pembelian' ? 'rawMaterial' : mapExpenseToCategory(r.category || '');
    const amount = Number(r.amount || 0);
    const label = `[${SOURCE_LABEL[r.source] || r.source}] ${r.category}`;
    exp[key] = (exp[key] || 0) + amount;
    const list = (details[key] ||= []);
    const hit = list.find(d => d.label === label);
    if (hit) hit.amount += amount; else list.push({ label, amount });
  });
  return expensePostRows(exp, details);
}
