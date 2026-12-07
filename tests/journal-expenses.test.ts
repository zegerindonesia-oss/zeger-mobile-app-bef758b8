import { expect, test } from 'bun:test';
import { addJournalExpenses, fetchJournalExpenses } from '../src/lib/journal-expenses';

const bluru = '0ae48c18-8f2a-4efb-827f-828cdb3d4107';
test('gaji Bluru Rp1.400.000 masuk periode November dan unit cabang', async () => {
  const calls: unknown[] = [];
  const client: any = { rpc: async (name: string, args: unknown) => {
    calls.push({ name, args });
    return { data: [{ branch_id: bluru, category: 'Gaji & Upah', amount: '1400000' }], error: null };
  } };
  const rows = await fetchJournalExpenses('2026-11-01', '2026-11-30', bluru, client);
  expect(calls).toEqual([{ name: 'report_journal_expenses', args: { _from: '2026-11-01', _to: '2026-11-30', _branch_id: bluru } }]);
  const units: Record<string, { exp: Record<string, number> }> = {};
  addJournalExpenses(rows, key => units[key || 'none'] ||= { exp: {} }, () => 'salary');
  expect(units[`b:${bluru}`].exp.salary).toBe(1400000);
  expect(units.none).toBeUndefined();
});

test('listrik Bluru Rp100.000 menambah beban dan mengurangi laba bersih', () => {
  const unit = { exp: { operationalDaily: 206900 } as Record<string, number> };
  addJournalExpenses([{ branch_id: bluru, category: 'Listrik, Air & Internet', amount: 100000 }], () => unit, () => 'household');
  expect(unit.exp.household).toBe(100000);
  expect(1931152 - 1400000 - Object.values(unit.exp).reduce((s, v) => s + v, 0)).toBe(224252);
});

test('kegagalan membaca beban tidak dianggap sebagai beban nol', async () => {
  const client: any = { rpc: async () => ({ data: null, error: new Error('forbidden') }) };
  await expect(fetchJournalExpenses('2026-11-01', '2026-11-30', bluru, client)).rejects.toThrow('forbidden');
});