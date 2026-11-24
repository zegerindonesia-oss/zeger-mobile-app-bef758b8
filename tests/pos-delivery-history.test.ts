import { describe, expect, test } from 'bun:test';
import { canManuallyBookCourier } from '../src/lib/courier-tracking';
import { mergeAppHistory, appHistoryItems } from '../src/lib/pos-app-history';

const delivery = { id: 'order', status: 'ready', order_type: 'outlet_delivery', payment_method: 'doku', courier_code: 'grab', courier_service_code: 'instant', courier_status: null, courier_order_id: null };
describe('courier fallback only', () => {
  test('paid delivery without booking can use fallback', () => expect(canManuallyBookCourier(delivery)).toBe(true));
  test('existing Biteship order never allows another courier', () => expect(canManuallyBookCourier({ ...delivery, courier_order_id: 'shipment' })).toBe(false));
  test('uncertain provider outcome blocks another courier', () => expect(canManuallyBookCourier({ ...delivery, courier_status: 'booking_unknown' })).toBe(false));
  test('booking in progress blocks another courier', () => expect(canManuallyBookCourier({ ...delivery, courier_status: 'booking' })).toBe(false));
  test('explicitly rejected booking can retry', () => expect(canManuallyBookCourier({ ...delivery, courier_status: 'booking_failed' })).toBe(true));
  test('unpaid orders cannot request fallback', () => expect(canManuallyBookCourier({ ...delivery, status: 'pending_payment' })).toBe(false));
  test('pickup cannot request aggregator', () => expect(canManuallyBookCourier({ ...delivery, order_type: 'outlet_pickup' })).toBe(false));
});
describe('paid app transactions', () => {
  const app = { id: 'order', created_at: '2026-11-24T03:10:00Z', order_type: 'outlet_delivery', total_price: 24000, payment_method: 'doku', transaction_number: 'APP261124-ORDER', items: [{ id: 'item', name: 'Laksa', qty: 1, price: 24000 }] };
  test('paid delivery appears before completion with original number and amount', () => {
    const [row] = mergeAppHistory([], [app]);
    expect(row.total).toBe(24000); expect(row.transaction_number).toBe('APP261124-ORDER'); expect(row._orderId).toBe('order');
  });
  test('completed POS entry is not duplicated by app entry', () => {
    expect(mergeAppHistory([{ id: 'tx', external_order_id: 'APP-order' }], [app]).map(r => r.id)).toEqual(['tx']);
  });
  test('app receipt details contain paid quantity and price', () => {
    expect(appHistoryItems(app.items)[0].subtotal_item).toBe(24000); expect(appHistoryItems(app.items)[0].qty).toBe(1);
  });
});