import type { AppOrderAutoPrint, PrintItem, PrintSettings, ReceiptPrint } from './pos-printing';

/** What prints by itself the moment a customer-app order arrives; everything stays off until the branch turns it on. */
export const appOrderAutoPrint = (s?: Pick<PrintSettings, 'appOrder'> | null): AppOrderAutoPrint => ({
  receipt: s?.appOrder?.receipt === true,
  kitchen: s?.appOrder?.kitchen === true,
  sticker: s?.appOrder?.sticker === true,
});

export interface AppOrderForPrint {
  id: string; total_price: number; payment_method: string; created_at: string; customer_name: string | null;
  items: { product_id: string; name: string; category: string | null; qty: number; price: number; options: unknown }[];
}

export const appOrderItems = (o: AppOrderForPrint, notesOf: (options: any) => string): PrintItem[] =>
  o.items.map((i) => {
    const qty = Number(i.qty) || 0, price = Number(i.price) || 0;
    return { product_id: i.product_id, product_name: i.name, category: i.category, qty, price, subtotal: qty * price, notes: notesOf(i.options) || undefined };
  });

/** Receipt of an app order: the paid total is authoritative; the gap to the menu subtotal prints as discount or delivery/other fees. */
export function appOrderReceipt(o: AppOrderForPrint, ref: string, branchName: string, notesOf: (options: any) => string): ReceiptPrint {
  const items = appOrderItems(o, notesOf);
  const subtotal = items.reduce((a, i) => a + (i.subtotal || 0), 0);
  const total = Number(o.total_price) || 0;
  return {
    transaction_number: ref, branch_name: branchName, kasir_name: 'Zeger App', created_at: o.created_at,
    order_type: 'zeger_app', customer_name: o.customer_name, items, subtotal,
    discount: Math.max(0, subtotal - total), service_charge: Math.max(0, total - subtotal), service_label: 'Ongkir & biaya lain', tax: 0, total,
    payment_method_1: o.payment_method === 'mayar' ? 'Online' : (o.payment_method || 'Online'), amount_1: total, change_amount: 0,
  };
}

// Per-device memory of orders already auto-printed, so a reload or the 4-second refresh never prints an order twice.
type Store = Pick<Storage, 'getItem' | 'setItem'>;
const key = (branchId: string) => `zeger_app_order_printed_${branchId}`;
const read = (store: Store, branchId: string): Record<string, string> => {
  try { const v = JSON.parse(store.getItem(key(branchId)) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
};
const flagsOf = (c: AppOrderAutoPrint) => `${c.receipt ? 'r' : ''}${c.kitchen ? 'k' : ''}${c.sticker ? 's' : ''}`;

/** Flags ('r','k','s') auto-printed for this order on this device, or null when nothing was. */
export const autoPrintedFlags = (store: Store, branchId: string, orderId: string): string | null => read(store, branchId)[orderId] ?? null;

export function markAutoPrinted(store: Store, branchId: string, orderId: string, c: AppOrderAutoPrint) {
  const all = read(store, branchId);
  all[orderId] = flagsOf(c);
  const keep = Object.entries(all).slice(-300);
  try { store.setItem(key(branchId), JSON.stringify(Object.fromEntries(keep))); } catch { /* storage full: worst case one reprint after reload */ }
}
