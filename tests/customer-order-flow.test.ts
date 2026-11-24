import { expect, test } from 'bun:test';
import { orderTrackingView, pickupStage, canAdvanceAppOrder } from '../src/lib/customer-order-flow';

test('Pick Up never opens rider tracking, even when courier metadata exists', () => {
  expect(orderTrackingView({ order_type: 'outlet_pickup', courier_code: 'courier' })).toBe('pickup-tracking');
});
test('delivery always opens courier tracking, including an order not yet booked', () => {
  expect(orderTrackingView({ order_type: 'outlet_delivery', courier_code: 'courier' })).toBe('courier-tracking');
  expect(orderTrackingView({ order_type: 'outlet_delivery' })).toBe('courier-tracking');
});
test('pickup progresses from confirmation to preparation, ready and handoff', () => {
  expect(['pending','preparing','ready','completed'].map(pickupStage)).toEqual([0,1,2,3]);
});
test('cashier accepts and prepares before marking ready', () => {
  expect(canAdvanceAppOrder('pending','preparing')).toBe(true);
  expect(canAdvanceAppOrder('preparing','ready')).toBe(true);
  expect(canAdvanceAppOrder('pending','ready')).toBe(false);
});
test('handoff only completes a ready order', () => {
  expect(canAdvanceAppOrder('ready','completed')).toBe(true);
  expect(canAdvanceAppOrder('pending','completed')).toBe(false);
  expect(canAdvanceAppOrder('preparing','completed')).toBe(false);
});