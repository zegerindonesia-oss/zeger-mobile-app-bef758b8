import { describe, expect, it } from 'bun:test';
import { appOrderNumber, preserveUnchangedOrders } from '../src/lib/order-reference';

describe('shared receipt references', () => {
  it('uses Jakarta order date and the same APP number as POS', () => {
    expect(appOrderNumber({ id: '9ccefea1-1111-2222-3333-444444444444', created_at: '2026-11-22T18:00:00Z', order_type: 'outlet_pickup' })).toBe('APP261123-9CCEFE');
  });
  it('uses a rider reference for Wheels instead of a branch POS number', () => {
    expect(appOrderNumber({ id: 'abcdef01-1111-2222-3333-444444444444', created_at: '2026-11-23T06:00:00Z', order_type: 'on_the_wheels' })).toBe('WHL261123-ABCDEF');
  });
  it('retains unchanged history objects on polling and replaces changed status', () => {
    const previous = [{ id: 'a', status: 'pending' }];
    expect(preserveUnchangedOrders(previous, [{ id: 'a', status: 'pending' }])).toBe(previous);
    expect(preserveUnchangedOrders(previous, [{ id: 'a', status: 'completed' }])[0].status).toBe('completed');
  });
});