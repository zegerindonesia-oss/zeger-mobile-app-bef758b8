import { describe, expect, test } from 'bun:test';
import { canManuallyBookCourier, safeCourierTrackingUrl } from '../src/lib/courier-tracking';
import { mergeAppHistory, appHistoryItems } from '../src/lib/pos-app-history';
import { canRecoverCourier } from '../supabase/functions/_shared/courier-recovery';

const delivery = { id: 'order', status: 'ready', order_type: 'outlet_delivery', payment_method: 'doku', courier_code: 'grab', courier_service_code: 'instant', courier_status: null, courier_order_id: null };
describe('courier fallback only', () => {
  test('staff recovery permits the paid legacy completed delivery with missing selection', () => {
    expect(canRecoverCourier({ ...delivery, status: 'completed', courier_code: null, courier_service_code: null })).toBe(true);
  });
  test('staff recovery never permits existing or ambiguous bookings', () => {
    for (const patch of [{courier_order_id: 'shipment'}, {courier_status: 'booking'}, {courier_status: 'booking_unknown'}]) expect(canRecoverCourier({...delivery,...patch})).toBe(false);
  });
  test('staff recovery excludes delivered, cancelled, unpaid, pickup and Wheels', () => {
    for (const patch of [{status:'delivered'}, {status:'cancelled'}, {status:'pending_payment'}, {order_type:'outlet_pickup'}, {order_type:'on_the_wheels'}]) expect(canRecoverCourier({...delivery,...patch})).toBe(false);
  });
  test('paid delivery without booking can use fallback', () => expect(canManuallyBookCourier(delivery)).toBe(true));
  test('existing Biteship order never allows another courier', () => expect(canManuallyBookCourier({ ...delivery, courier_order_id: 'shipment' })).toBe(false));
  test('uncertain provider outcome blocks another courier', () => expect(canManuallyBookCourier({ ...delivery, courier_status: 'booking_unknown' })).toBe(false));
  test('booking in progress blocks another courier', () => expect(canManuallyBookCourier({ ...delivery, courier_status: 'booking' })).toBe(false));
  test('explicitly rejected booking can retry', () => expect(canManuallyBookCourier({ ...delivery, courier_status: 'booking_failed' })).toBe(true));
  test('unpaid orders cannot request fallback', () => expect(canManuallyBookCourier({ ...delivery, status: 'pending_payment' })).toBe(false));
  test('pickup cannot request aggregator', () => expect(canManuallyBookCourier({ ...delivery, order_type: 'outlet_pickup' })).toBe(false));
  test('closed deliveries never offer fallback even when the courier is missing', () => {
    for (const status of ['completed', 'delivered', 'cancelled', 'rejected']) {
      expect(canManuallyBookCourier({ ...delivery, status })).toBe(false);
    }
  });
  test('saved courier selection is required for fallback', () => {
    expect(canManuallyBookCourier({ ...delivery, courier_code: null })).toBe(false);
    expect(canManuallyBookCourier({ ...delivery, courier_service_code: null })).toBe(false);
  });
  test('customer and staff links accept only secure provider URLs', () => {
    expect(safeCourierTrackingUrl('https://example.com/track/order')).toBe('https://example.com/track/order');
    expect(safeCourierTrackingUrl('javascript:alert(1)')).toBeNull();
    expect(safeCourierTrackingUrl('http://example.com/track/order')).toBeNull();
  });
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
  test('all sales views can merge app bills without doubling a materialized POS bill', () => {
    const pickup = { ...app, id: 'pickup', order_type: 'outlet_pickup', total_price: 15000 };
    const rows = mergeAppHistory([{ id: 'tx', external_order_id: 'APP-order', total: 24000 }], [app, pickup]);
    expect(rows.reduce((sum, row) => sum + row.total, 0)).toBe(39000);
    expect(rows.filter(row => row._app).map(row => row._orderId)).toEqual(['pickup']);
  });
});