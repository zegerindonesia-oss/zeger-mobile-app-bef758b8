import { expect, test } from 'bun:test';
import { appOrderAutoPrint, appOrderReceipt, autoPrintedFlags, markAutoPrinted } from '../src/lib/pos-app-order-print';
import { mergePrintSettings } from '../src/lib/print-settings-merge';
import type { PrintSettings } from '../src/lib/pos-printing';

const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
const order = { id: 'o1', total_price: 41000, payment_method: 'mayar', created_at: '2026-12-20T00:00:00Z', customer_name: 'Budi',
  items: [{ product_id: 'p1', name: 'Aren Latte', category: 'Kopi', qty: 2, price: 18000, options: null }] };

test('app orders print nothing by themselves until the branch turns a printer on', () => {
  expect(appOrderAutoPrint({})).toEqual({ receipt: false, kitchen: false, sticker: false });
  expect(appOrderAutoPrint(null)).toEqual({ receipt: false, kitchen: false, sticker: false });
});

test('each of the three printers is switched on or off separately', () => {
  expect(appOrderAutoPrint({ appOrder: { receipt: true, kitchen: false, sticker: true } })).toEqual({ receipt: true, kitchen: false, sticker: true });
});

test('an order auto-printed once is remembered after a reload and other orders still print', () => {
  const store = memory();
  expect(autoPrintedFlags(store, 'b1', 'o1')).toBeNull();
  markAutoPrinted(store, 'b1', 'o1', { receipt: true, kitchen: false, sticker: true });
  expect(autoPrintedFlags(store, 'b1', 'o1')).toBe('rs');
  expect(autoPrintedFlags(store, 'b1', 'o2')).toBeNull();
  expect(autoPrintedFlags(store, 'b2', 'o1')).toBeNull();
});

test('receipt total is the amount the customer paid; fees above the menu subtotal are shown, not hidden', () => {
  const r = appOrderReceipt(order, 'APP-1', 'Zeger OTS Bluru', () => '');
  expect(r.subtotal).toBe(36000);
  expect(r.total).toBe(41000);
  expect(r.service_charge).toBe(5000);
  expect(r.discount).toBe(0);
  expect(r.amount_1).toBe(41000);
});

test('a voucher that lowers the paid amount prints as discount', () => {
  const r = appOrderReceipt({ ...order, total_price: 30000 }, 'APP-1', 'Zeger', () => '');
  expect(r.discount).toBe(6000);
  expect(r.service_charge).toBe(0);
});

test('saving printers keeps the app-order switches and does not touch the WhatsApp message', () => {
  const current: PrintSettings = { printers: [], receiptHeader: '', receiptFooter: '', waTemplate: 'Halo' };
  const saved = mergePrintSettings(current, { ...current, waTemplate: 'old', appOrder: { receipt: true, kitchen: true, sticker: false } }, 'printers');
  expect(saved.appOrder).toEqual({ receipt: true, kitchen: true, sticker: false });
  expect(saved.waTemplate).toBe('Halo');
  expect(mergePrintSettings(saved, { ...current, waTemplate: 'Baru' }, 'design').appOrder).toEqual({ receipt: true, kitchen: true, sticker: false });
});
