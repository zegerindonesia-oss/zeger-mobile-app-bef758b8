import { expect, test } from 'bun:test';
import { unseenPendingOrders } from '../src/lib/pos-app-order-alerts';

test('waiting payment submissions alert even when the cashier opens POS afterwards', () => {
  expect(unseenPendingOrders([{ id: 'proof-uploaded', status: 'pending' }], new Set())).toEqual([{ id: 'proof-uploaded', status: 'pending' }]);
});

test('one payment submission alerts once, while a subsequent order alerts separately', () => {
  expect(unseenPendingOrders([{ id: 'first', status: 'pending' }, { id: 'second', status: 'pending' }], new Set(['first']))).toEqual([{ id: 'second', status: 'pending' }]);
});

test('preparing and completed orders do not trigger a new-order alert', () => {
  expect(unseenPendingOrders([{ id: 'accepted', status: 'preparing' }, { id: 'done', status: 'completed' }], new Set())).toEqual([]);
});