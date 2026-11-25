import { expect, test } from 'bun:test';
import { deliveryQuoteKey, deliveryReady, validDeliveryPoint, requestCustomerLocation, getCustomerLocation } from '../src/lib/customer-location';

test('no GPS or selected pin means no destination and no shipping quote', () => {
  expect(validDeliveryPoint(null)).toBe(false);
  expect(deliveryQuoteKey('outlet', null, 15000)).toBe('');
  expect(deliveryReady(null, true, '', '', 'Kemiri')).toBe(false);
});
test('a confirmed Kemiri pin can proceed only with its own shipping quote', () => {
  const point = { lat: -7.4478, lng: 112.7183 };
  const key = deliveryQuoteKey('outlet', point, 15000);
  expect(deliveryReady(point, true, key, key, 'Perum Kemiri Indah')).toBe(true);
  expect(deliveryReady(point, false, key, key, 'Perum Kemiri Indah')).toBe(false);
});
test('moving from default Surabaya to customer GPS invalidates old fare', () => {
  const kemiri = { lat: -7.4478, lng: 112.7183 };
  const old = deliveryQuoteKey('outlet', { lat: -7.2575, lng: 112.7521 }, 15000);
  expect(deliveryReady(kemiri, true, old, deliveryQuoteKey('outlet', kemiri, 15000), 'Kemiri')).toBe(false);
});
test('changing outlet or item value invalidates fare', () => {
  const point = { lat: -7.4478, lng: 112.7183 };
  const old = deliveryQuoteKey('one', point, 15000);
  expect(deliveryReady(point, true, old, deliveryQuoteKey('two', point, 15000), 'Kemiri')).toBe(false);
  expect(deliveryReady(point, true, old, deliveryQuoteKey('one', point, 30000), 'Kemiri')).toBe(false);
});
test('permission denied leaves destination empty, never Surabaya', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { geolocation: {
    getCurrentPosition: (_success: unknown, fail: (e: { code: number }) => void) => fail({ code: 1 }),
  } } });
  try {
    expect(await requestCustomerLocation()).toBeNull();
    expect(getCustomerLocation().status).toBe('denied');
    expect(getCustomerLocation().point).toBeNull();
  } finally { if (original) Object.defineProperty(globalThis, 'navigator', original); else Reflect.deleteProperty(globalThis, 'navigator'); }
});
test('startup requests fresh high-accuracy GPS coordinates', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  let options: PositionOptions | undefined;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { geolocation: {
    getCurrentPosition: (success: (p: unknown) => void, _fail: unknown, opts: PositionOptions) => {
      options = opts; success({ coords: { latitude: -7.4478, longitude: 112.7183 } });
    },
  } } });
  try {
    expect(await requestCustomerLocation()).toEqual({ lat: -7.4478, lng: 112.7183 });
    expect(options).toEqual({ enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
    expect(getCustomerLocation().status).toBe('ready');
  } finally { if (original) Object.defineProperty(globalThis, 'navigator', original); else Reflect.deleteProperty(globalThis, 'navigator'); }
});