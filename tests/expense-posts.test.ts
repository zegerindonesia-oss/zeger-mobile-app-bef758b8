import { expect, test } from 'bun:test';
import { EXPENSE_POSTS, addCashierExpenses, expensePostRows, fetchCashierExpenses, groupOutletExpenses } from '../src/lib/expense-posts';

const bluru = '0ae48c18-8f2a-4efb-827f-828cdb3d4107';
const amount = (rows: { key: string; amount: number }[], key: string) => rows.find(r => r.key === key)!.amount;

test('semua pos beban standar tetap tampil walau Rp 0', () => {
  const rows = expensePostRows({});
  expect(rows.map(r => r.key)).toEqual(EXPENSE_POSTS.map(p => p.key));
  expect(rows.every(r => r.amount === 0)).toBe(true);
  expect(rows.map(r => r.label)).toContain('Beban Sewa Tempat');
});

test('kas keluar kasir Bluru November Rp206.900 masuk Beban Operasional Harian', async () => {
  const calls: unknown[] = [];
  const client = { rpc: async (name: string, args: unknown) => {
    calls.push({ name, args });
    return { data: [
      { branch_id: bluru, category: 'Beban Es Batu', amount: '114000' },
      { branch_id: bluru, category: 'Belanja Bahan Darurat', amount: '64000' },
      { branch_id: bluru, category: 'Bahan Baku Darurat', amount: '23500' },
      { branch_id: bluru, category: 'Beban Operasional Lainya', amount: '5400' },
    ], error: null };
  } };
  const rows = await fetchCashierExpenses('2026-11-01', '2026-11-30', bluru, client);
  expect(calls).toEqual([{ name: 'report_cashier_expenses', args: { _from: '2026-11-01', _to: '2026-11-30', _branch_id: bluru } }]);
  const units: Record<string, { exp: Record<string, number> }> = {};
  addCashierExpenses(rows, key => units[key || 'none'] ||= { exp: {} });
  expect(units[`b:${bluru}`].exp).toEqual({ operationalDaily: 206900 });
});

test('laba rugi outlet Bluru: harian 206.900, gaji 1.400.000, listrik 100.000, sewa Rp 0', () => {
  const rows = groupOutletExpenses([
    { source: 'kasir', category: 'Beban Es Batu', amount: 114000, movement_type: 'out' },
    { source: 'kasir', category: 'Belanja Bahan Darurat', amount: 64000, movement_type: 'out' },
    { source: 'kasir', category: 'Bahan Baku Darurat', amount: 28900, movement_type: 'out' },
    { source: 'kasir', category: 'Pendapatan Es Batu', amount: 50000, movement_type: 'in' },
    { source: 'jurnal', category: 'Gaji & Upah', amount: 1400000, movement_type: 'out' },
    { source: 'jurnal', category: 'Listrik, Air & Internet', amount: 100000, movement_type: 'out' },
  ]);
  expect(amount(rows, 'operationalDaily')).toBe(206900);
  expect(amount(rows, 'salary')).toBe(1400000);
  expect(amount(rows, 'household')).toBe(100000);
  expect(amount(rows, 'rent')).toBe(0);
  expect(amount(rows, 'rawMaterial')).toBe(0);
  expect(rows.reduce((s, r) => s + r.amount, 0)).toBe(1706900);
  expect(rows.find(r => r.key === 'operationalDaily')!.details[0]).toEqual({ label: '[Kasir] Beban Es Batu', amount: 114000 });
});

test('kegagalan membaca kas keluar kasir tidak dianggap beban nol', async () => {
  const client = { rpc: async () => ({ data: null, error: new Error('forbidden') }) };
  await expect(fetchCashierExpenses('2026-11-01', '2026-11-30', bluru, client)).rejects.toThrow('forbidden');
});
