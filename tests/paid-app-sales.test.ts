import { expect, test } from 'bun:test';
import { fetchPaidAppSales } from '../src/lib/paid-app-sales';

test('cashier app sales remain on the requested branch without changing any stored bill', async () => {
  const calls: any[] = [];
  const client: any = { rpc: async (name: string, args: any) => {
    calls.push({ name, args });
    return { data: [{ id: 'delivery', order_type: 'outlet_delivery', total_price: 24000, transaction_number: 'APP261124-DELIVERY', items: [{ name: 'Laksa', qty: 1, price: 24000 }] }], error: null };
  } };
  const [bill] = await fetchPaidAppSales('2026-11-24', '2026-11-24', 'kemiri', client);
  expect(calls).toEqual([{ name: 'pos_paid_app_history', args: { _branch: 'kemiri', _from: '2026-11-24T00:00:00+07:00', _to: '2026-11-24T23:59:59.999+07:00', _offset: 0 } }]);
  expect(bill.total).toBe(24000);
  expect(bill.branch_id).toBe('kemiri');
  expect(bill.shift_id).toBeNull();
  expect(bill.pos_transaction_items[0].subtotal_item).toBe(24000);
});

test('Back Office app sales enumerate only server-authorized branches', async () => {
  const branches: string[] = [];
  const client: any = { rpc: async (name: string, args: any) => {
    if (name === 'pos_app_order_branches') return { data: [{ id: 'kemiri' }, { id: 'street' }], error: null };
    branches.push(args._branch);
    return { data: [], error: null };
  } };
  expect(await fetchPaidAppSales('2026-11-24', '2026-11-24', undefined, client)).toEqual([]);
  expect(branches).toEqual(['kemiri', 'street']);
});

test('app histories continue beyond the 1000-row page', async () => {
  const offsets: number[] = [];
  const client: any = { rpc: async (_name: string, args: any) => {
    offsets.push(args._offset);
    return { data: Array.from({ length: args._offset === 0 ? 1000 : 1 }, (_, i) => ({ id: `order-${args._offset + i}`, created_at: '2026-11-24T03:10:00Z', total_price: 1000, items: [] })), error: null };
  } };
  const rows = await fetchPaidAppSales('2026-11-24', '2026-11-24', 'kemiri', client);
  expect(rows.length).toBe(1001);
  expect(offsets).toEqual([0, 1000]);
  expect(rows.reduce((sum, row) => sum + row.total, 0)).toBe(1001000);
});