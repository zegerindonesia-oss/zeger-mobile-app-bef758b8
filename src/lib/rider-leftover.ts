import { buildShiftPicker, shiftTimeMs, type ShiftLike } from './shift-cycle';

export interface LeftoverMovement<Product> {
  product_id: string;
  quantity: number;
  notes?: string | null;
  created_at: string;
  products?: Product | null;
}
export interface LeftoverWaste { product_id: string; quantity: number; created_at: string }

/** Return submission time owns the stock cycle; Hub verification only supplies the final quantity. */
export function latestShiftLeftover<Product extends { name?: string }>(
  shifts: ShiftLike[], movements: LeftoverMovement<Product>[], waste: LeftoverWaste[],
) {
  const pick = buildShiftPicker(shifts);
  const withReturns = shifts.filter(s => movements.some(m => pick(s.rider_id, m.created_at)?.id === s.id));
  withReturns.sort((a, b) => b.shift_date.localeCompare(a.shift_date)
    || (shiftTimeMs(b.shift_start_time, b.shift_date) ?? 0) - (shiftTimeMs(a.shift_start_time, a.shift_date) ?? 0)
    || (b.shift_number ?? 0) - (a.shift_number ?? 0));
  const shift = withReturns[0];
  if (!shift) return null;
  const items: Record<string, { qty: number; name: string; product: Product | null | undefined }> = {};
  const unverified: Record<string, number> = {};
  for (const m of movements) {
    if (pick(shift.rider_id, m.created_at)?.id !== shift.id) continue;
    const item = items[m.product_id] ?? { qty: 0, name: m.products?.name ?? '', product: m.products };
    const verified = /Verified quantity:\s*(\d+)/i.exec(m.notes ?? '');
    item.qty += verified ? Number(verified[1]) : Number(m.quantity || 0);
    if (!verified) unverified[m.product_id] = (unverified[m.product_id] ?? 0) + Number(m.quantity || 0);
    items[m.product_id] = item;
  }
  for (const w of waste) {
    if (pick(shift.rider_id, w.created_at)?.id !== shift.id) continue;
    const item = items[w.product_id];
    const deduction = Math.min(unverified[w.product_id] ?? 0, Math.max(0, Number(w.quantity || 0)));
    if (!item || !deduction) continue;
    item.qty = Math.max(0, item.qty - deduction);
    unverified[w.product_id] -= deduction;
  }
  for (const id of Object.keys(items)) if (items[id].qty <= 0) delete items[id];
  // An empty final shift must not resurrect stock from an older shift.
  return { shift, items };
}

export interface TransferredOutItem {
  source_shift_id?: string | null;
  source_shift_date?: string | null;
  product_id: string;
  quantity: number;
}

export interface IncomingTransfer<Product> {
  transfer_id: string;
  from_rider_id: string;
  from_rider_name?: string | null;
  source_shift_date: string;
  notes?: string | null;
  created_at: string;
  items: { product_id: string; quantity: number; products?: Product | null }[];
}

/** Deducts stock already transferred out to another rider from this shift's leftover. */
export function deductTransferredOut<Product extends { name?: string }>(
  items: Record<string, { qty: number; name: string; product: Product | null | undefined }>,
  shiftId: string,
  transferredOut: TransferredOutItem[] = [],
) {
  const next: Record<string, { qty: number; name: string; product: Product | null | undefined }> = {};
  for (const [k, v] of Object.entries(items)) next[k] = { ...v };
  for (const t of transferredOut) {
    if (t.source_shift_id && t.source_shift_id !== shiftId) continue;
    const cur = next[t.product_id];
    if (!cur) continue;
    cur.qty = Math.max(0, cur.qty - Number(t.quantity || 0));
    if (cur.qty <= 0) delete next[t.product_id];
  }
  return next;
}

/** Merges incoming pending Transfer Stok items from other riders into the target rider's leftover map. */
export function mergeIncomingTransfers<Product extends { name?: string }>(
  baseItems: Record<string, { qty: number; name: string; product: Product | null | undefined }>,
  incoming: IncomingTransfer<Product>[] = [],
) {
  const merged: Record<string, { qty: number; name: string; product: Product | null | undefined }> = {};
  for (const [k, v] of Object.entries(baseItems)) merged[k] = { ...v };
  const transferIds: string[] = [];
  const fromNames: string[] = [];
  for (const tr of incoming) {
    if (!tr?.items?.length) continue;
    transferIds.push(tr.transfer_id);
    if (tr.from_rider_name && !fromNames.includes(tr.from_rider_name)) fromNames.push(tr.from_rider_name);
    for (const it of tr.items) {
      const q = Number(it.quantity || 0);
      if (!it.product_id || q <= 0) continue;
      const cur = merged[it.product_id] ?? { qty: 0, name: it.products?.name ?? '', product: it.products };
      cur.qty += q;
      if (!cur.name && it.products?.name) cur.name = it.products.name;
      if (!cur.product && it.products) cur.product = it.products;
      merged[it.product_id] = cur;
    }
  }
  return { items: merged, transferIds, fromNames };
}