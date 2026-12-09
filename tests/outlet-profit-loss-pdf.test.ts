import { expect, test } from 'bun:test';
import { EXPENSE_POSTS, groupOutletExpenses } from '../src/lib/expense-posts';
import { outletStatementLines, outletTotals } from '../src/lib/outlet-profit-loss-pdf';

const expenses = groupOutletExpenses([
  { source: 'kasir', category: 'Beban Es Batu', amount: 206900, movement_type: 'out' },
  { source: 'jurnal', category: 'Gaji & Upah', amount: 1200000, movement_type: 'out' },
  { source: 'jurnal', category: 'Listrik, Air & Internet', amount: 100000, movement_type: 'out' },
]);
const statement = { branch: 'Zeger OTS - Bluru Kidul', from: '2026-11-01', to: '2026-11-30', bills: 10, gross: 3832000, discount: 0, service: 0, hpp: 1900848, expenses };

test('PDF laba rugi outlet memuat angka yang sama dengan layar', () => {
  const totals = outletTotals(statement);
  expect(totals).toEqual({ net: 3832000, gp: 1931152, opex: 1506900, profit: 424252 });
  const lines = outletStatementLines(statement);
  expect(lines.find(l => l.label === 'LABA BERSIH')!.value).toBe(424252);
  expect(lines.find(l => l.label === 'Total Beban Operasional')!.value).toBe(1506900);
});

test('PDF menampilkan semua pos beban standar walau Rp 0', () => {
  const labels = outletStatementLines({ ...statement, expenses: groupOutletExpenses([]) }).map(l => l.label);
  EXPENSE_POSTS.forEach(p => expect(labels).toContain(p.label));
});
