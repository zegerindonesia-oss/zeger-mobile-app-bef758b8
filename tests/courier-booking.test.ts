import { describe, expect, test } from 'bun:test';
import { bookCustomerCourier, canBookCourier } from '../supabase/functions/_shared/courier-booking';
import { courierStep } from '../src/lib/courier-tracking';

const paidDelivery = () => ({ id: 'order-1', tenant_id: 'tenant-1', user_id: 'customer-1', outlet_id: 'branch-1',
  order_type: 'outlet_delivery', status: 'pending', payment_method: 'doku', courier_code: 'grab',
  courier_service_code: 'instant', courier_status: null, courier_order_id: null,
  latitude: -7.44, longitude: 112.72, delivery_address: 'Rumah', total_price: 20000 });

function database(order = paidDelivery()) {
  const state: Record<string, any> = { ...order };
  const records: Record<string, any> = {
    branches: { name: 'Kemiri', phone: '081200000001', address: 'Kemiri', latitude: -7.442, longitude: 112.728 },
    customer_users: { name: 'Customer', phone: '081200000002' },
    customer_order_items: [{ quantity: 1, price: 10000, products: { name: 'Kopi' } }],
  };
  const client = {
    from(table: string) {
      let patch: any;
      const result = () => {
        if (patch) Object.assign(state, patch);
        return { data: table === 'customer_orders' ? { ...state } : records[table], error: null };
      };
      const query: any = {
        select() { return query; }, eq() { return query; }, update(value: any) { patch = value; return query; },
        maybeSingle() { return Promise.resolve(result()); },
        then(resolve: any, reject: any) { return Promise.resolve(result()).then(resolve, reject); },
      };
      return query;
    },
    async rpc() {
      const claimed = canBookCourier(state);
      if (claimed) state.courier_status = 'booking';
      return { data: claimed, error: null };
    },
  };
  return { client: client as any, state, records };
}

describe('paid delivery booking', () => {
  test('protected staff claim books a legacy delivery without changing its completed status or paid total', async () => {
    const db = database(); db.state.status = 'completed'; db.state.courier_status = 'booking';
    const result = await bookCustomerCourier(db.client, 'order-1', 'test', async () => Response.json({success:true,id:'recovered-shipment'}), {...db.state});
    expect(result.ok).toBe(true); expect(db.state.courier_order_id).toBe('recovered-shipment'); expect(db.state.status).toBe('completed'); expect(db.state.total_price).toBe(20000);
  });
  test('DOKU payment books the saved Grab Instant selection and saves tracking', async () => {
    const db = database();
    let payload: any;
    const result = await bookCustomerCourier(db.client, 'order-1', 'test-key', async (_url, options) => {
      payload = JSON.parse(String(options?.body));
      return Response.json({ success: true, id: 'shipment-1', status: 'confirmed', courier: { link: 'https://tracking.biteship.com/1' } });
    });
    expect(result.ok).toBe(true);
    expect(payload.courier_company).toBe('grab');
    expect(payload.courier_type).toBe('instant');
    expect(payload.destination_address).toBe('Rumah');
    expect(db.state.courier_order_id).toBe('shipment-1');
    expect(db.state.courier_tracking_url).toBe('https://tracking.biteship.com/1');
  });
  test('simultaneous payment notifications produce only one provider order', async () => {
    const db = database(); let calls = 0;
    const request: typeof fetch = async () => { calls++; return Response.json({ success: true, id: 'shipment-1' }); };
    await Promise.all([bookCustomerCourier(db.client, 'order-1', 'test', request), bookCustomerCourier(db.client, 'order-1', 'test', request)]);
    expect(calls).toBe(1);
  });
  test('a repeated notification after success does not order again', async () => {
    const db = database(); let calls = 0;
    const request: typeof fetch = async () => { calls++; return Response.json({ success: true, id: 'shipment-1' }); };
    await bookCustomerCourier(db.client, 'order-1', 'test', request);
    await bookCustomerCourier(db.client, 'order-1', 'test', request);
    expect(calls).toBe(1);
  });
  test('pending payment cannot book a courier', () => expect(canBookCourier({ ...paidDelivery(), status: 'pending_payment' })).toBe(false));
  test('manual QRIS proof does not count as verified payment', () => expect(canBookCourier({ ...paidDelivery(), payment_method: 'qris_manual' })).toBe(false));
  test('full voucher settlement can book delivery', () => expect(canBookCourier({ ...paidDelivery(), payment_method: 'voucher' })).toBe(true));
  test('pickup never books a courier', () => expect(canBookCourier({ ...paidDelivery(), order_type: 'outlet_pickup' })).toBe(false));
  test('Wheels never books an aggregator courier', () => expect(canBookCourier({ ...paidDelivery(), order_type: 'on_the_wheels' })).toBe(false));
  test('cancelled orders cannot book a courier', () => expect(canBookCourier({ ...paidDelivery(), status: 'cancelled' })).toBe(false));
  test('completed historic orders cannot trigger late bookings', () => expect(canBookCourier({ ...paidDelivery(), status: 'completed' })).toBe(false));
  test('missing courier selection cannot book a courier', () => expect(canBookCourier({ ...paidDelivery(), courier_code: null })).toBe(false));
  test('provider timeout blocks automatic retry to prevent a duplicate driver', async () => {
    const db = database(); let calls = 0;
    const request: typeof fetch = async () => { calls++; throw new Error('timeout'); };
    await bookCustomerCourier(db.client, 'order-1', 'test', request);
    await bookCustomerCourier(db.client, 'order-1', 'test', request);
    expect(db.state.courier_status).toBe('booking_unknown'); expect(calls).toBe(1);
  });
  test('provider 5xx blocks automatic retry even when it returns JSON', async () => {
    const db = database();
    await bookCustomerCourier(db.client, 'order-1', 'test', async () => Response.json({ success: false }, { status: 500 }));
    expect(db.state.courier_status).toBe('booking_unknown'); expect(canBookCourier(db.state)).toBe(false);
  });
  test('malformed success response does not release the booking claim', async () => {
    const db = database();
    await bookCustomerCourier(db.client, 'order-1', 'test', async () => new Response('not JSON'));
    expect(db.state.courier_status).toBe('booking_unknown');
  });
  test('confirmed provider rejection allows an explicit retry', async () => {
    const db = database();
    await bookCustomerCourier(db.client, 'order-1', 'test', async () => Response.json({ success: false }, { status: 400 }));
    expect(db.state.courier_status).toBe('booking_failed'); expect(canBookCourier(db.state)).toBe(true);
  });
  test('missing real phone number is rejected without contacting the provider', async () => {
    const db = database(); db.records.branches.phone = null; let calls = 0;
    await bookCustomerCourier(db.client, 'order-1', 'test', async () => { calls++; return Response.json({ id: 'shipment-1' }); });
    expect(calls).toBe(0); expect(db.state.courier_status).toBe('booking_failed');
  });
  test('allocated courier is heading to the outlet', () => expect(courierStep('allocated')).toBe(1));
  test('picked parcel is en route to the customer', () => expect(courierStep('picked')).toBe(2));
  test('only provider delivered status completes courier progress', () => {
    expect(courierStep('delivered')).toBe(3); expect(courierStep('booking_failed')).toBe(0);
  });
});
import { normalizeIdPhone } from '../supabase/functions/_shared/courier-booking';
describe('courier phone format', () => {
  test('outlet phone with dashes is sent as plain digits', () => expect(normalizeIdPhone('081-333653444')).toBe('081333653444'));
  test('62 prefix becomes local 08 format', () => expect(normalizeIdPhone('6285126806769')).toBe('085126806769'));
  test('+62 with spaces becomes local 08 format', () => expect(normalizeIdPhone('+62 812 0000 0001')).toBe('081200000001'));
});
