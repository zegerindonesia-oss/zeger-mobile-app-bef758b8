// Pure helpers for the bulk Excel sheets of menu variants, recipes and WIP compositions.
// They turn sheet rows into a previewable plan; nothing here touches the database.

export type VariantScope = 'all' | 'brand' | 'category' | 'sub_category' | 'product';
export interface VariantOption { name: string; price: number }
export interface VariantPayload {
  name: string; required: boolean; multi: boolean; options: VariantOption[];
  default_option: string | null; scope_type: VariantScope; scope_values: string[]; is_active: boolean;
}
export interface ProductRef { id: string; code: string; name: string; brand?: string | null; category?: string | null; sub_category?: string | null }
export interface MaterialRef { id: string; code?: string | null; name: string; unit: string; material_type?: string | null; yield_quantity?: number | null }
export type PlanStatus = 'new' | 'update' | 'delete' | 'error';
export interface PlanItem<T = any> { label: string; status: PlanStatus; note?: string; data?: T }

export const key = (s: unknown) => String(s ?? '').trim().toLowerCase();
export const cell = (s: unknown) => String(s ?? '').trim();

export const toBool = (v: unknown, fallback: boolean) => {
  const k = key(v);
  if (['true', 'ya', 'y', 'yes', '1', 'aktif'].includes(k)) return true;
  if (['false', 'tidak', 't', 'n', 'no', '0', 'nonaktif'].includes(k)) return false;
  return fallback;
};

/** Quantities: accepts numbers and text such as "0,5". */
export const toNumber = (v: unknown) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const n = Number(cell(v).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

/** Prices: whole rupiah, so "Rp3.000" reads as 3000. */
export const toPrice = (v: unknown) => {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v) : 0;
  const n = Number(cell(v).replace(/[^0-9-]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

export const SCOPE_LABELS: Record<VariantScope, string> = {
  all: 'Semua Menu', brand: 'Per Brand', category: 'Per Kategori Besar', sub_category: 'Per Sub Kategori', product: 'Menu Tertentu',
};

export const parseScope = (v: unknown): VariantScope | null => {
  const k = key(v);
  if (!k || k.includes('semua') || k === 'all') return 'all';
  if (k.includes('sub')) return 'sub_category';
  if (k.includes('brand')) return 'brand';
  if (k.includes('kategori') || k.includes('category')) return 'category';
  if (k.includes('menu') || k.includes('produk') || k.includes('product')) return 'product';
  return null;
};

export const formatOptions = (options: VariantOption[]) => (options || []).map((o) => `${o.name}:${Number(o.price) || 0}`).join('; ');

/** "Regular:0; Large:3000" (also accepts commas or new lines when no semicolon is used). */
export const parseOptions = (v: unknown): VariantOption[] => {
  const text = cell(v);
  if (!text) return [];
  const parts = text.includes(';') || text.includes('\n') ? text.split(/[;\n]/) : text.split(',');
  const out: VariantOption[] = [];
  for (const part of parts) {
    const p = part.trim();
    if (!p) continue;
    const i = p.lastIndexOf(':');
    const name = (i >= 0 ? p.slice(0, i) : p).trim();
    if (!name || out.some((o) => key(o.name) === key(name))) continue;
    out.push({ name, price: i >= 0 ? toPrice(p.slice(i + 1)) : 0 });
  }
  return out;
};

const validQuantity = (v: unknown) => cell(v) !== '' && Number.isFinite(Number(cell(v).replace(',', '.'))) && toNumber(v) >= 0;

const splitList = (v: unknown) => cell(v).split(/[;\n]/).map((x) => x.trim()).filter(Boolean);

export const VARIANT_HEADERS = ['Nama Grup Varian', 'Wajib Dipilih (TRUE/FALSE)', 'Boleh Pilih Banyak (TRUE/FALSE)', 'Pilihan & Tambahan Harga (Nama:Harga; ...)', 'Pilihan Default', 'Terapkan Ke', 'Target (pisah ;)', 'Aktif (TRUE/FALSE)'];

export const variantToRow = (g: VariantPayload, products: ProductRef[]) => {
  const byId = Object.fromEntries(products.map((p) => [p.id, p]));
  const targets = g.scope_type === 'product' ? (g.scope_values || []).map((id) => byId[id]?.code).filter(Boolean) : g.scope_values || [];
  return [g.name, g.required ? 'TRUE' : 'FALSE', g.multi ? 'TRUE' : 'FALSE', formatOptions(g.options || []), g.default_option || '',
    SCOPE_LABELS[g.scope_type] || g.scope_type, g.scope_type === 'all' ? '' : targets.join('; '), g.is_active === false ? 'FALSE' : 'TRUE'];
};

export const planVariantRows = (rows: unknown[][], products: ProductRef[], existingNames: string[]): PlanItem<VariantPayload>[] => {
  const existing = new Set(existingNames.map(key));
  const byCode = Object.fromEntries(products.map((p) => [key(p.code), p]));
  const byName = Object.fromEntries(products.map((p) => [key(p.name), p]));
  const seen = new Set<string>();
  return rows.map((r) => {
    const name = cell(r[0]);
    const fail = (note: string): PlanItem<VariantPayload> => ({ label: name || '(tanpa nama)', status: 'error', note });
    if (!name) return fail('Nama grup varian kosong');
    if (seen.has(key(name))) return fail('Nama grup dobel di file ini');
    const options = parseOptions(r[3]);
    if (!options.length) return fail('Kolom pilihan kosong. Contoh: Regular:0; Large:3000');
    const scope = parseScope(r[5]);
    if (!scope) return fail(`"Terapkan Ke" tidak dikenali: ${cell(r[5])}`);
    const multi = toBool(r[2], false);
    const notes: string[] = [];
    let scope_values: string[] = [];
    if (scope !== 'all') {
      const targets = splitList(r[6]);
      if (!targets.length) return fail('Kolom Target wajib diisi');
      if (scope === 'product') {
        const missing = targets.filter((t) => !byCode[key(t)] && !byName[key(t)]);
        if (missing.length) return fail(`Kode menu tidak ditemukan: ${missing.join(', ')}`);
        scope_values = Array.from(new Set(targets.map((t) => (byCode[key(t)] || byName[key(t)]).id)));
      } else {
        const unknown = targets.filter((t) => !products.some((p) => key(p[scope]) === key(t)));
        if (unknown.length) notes.push(`Belum ada menu dengan ${SCOPE_LABELS[scope].replace('Per ', '')}: ${unknown.join(', ')}`);
        scope_values = Array.from(new Set(targets));
      }
    }
    let default_option: string | null = null;
    const wanted = cell(r[4]);
    if (wanted && !multi) {
      const hit = options.find((o) => key(o.name) === key(wanted));
      if (hit) default_option = hit.name; else notes.push(`Default "${wanted}" tidak ada di pilihan, dikosongkan`);
    }
    seen.add(key(name));
    return {
      label: `${name} (${options.length} pilihan, ${SCOPE_LABELS[scope]})`, status: existing.has(key(name)) ? 'update' : 'new', note: notes.join('. ') || undefined,
      data: { name, required: toBool(r[1], false), multi, options, default_option, scope_type: scope, scope_values, is_active: toBool(r[7], true) },
    };
  });
};

export const RECIPE_HEADERS = ['Kode Menu', 'Nama Menu', 'Nama Bahan (Mentah/WIP)', 'Takaran per Porsi', 'Satuan (info)'];
export interface RecipeLine { product_id: string; material_id: string; quantity: number }

export const planRecipeRows = (rows: unknown[][], products: ProductRef[], materials: MaterialRef[], existing: { product_id: string; material_id: string }[]): PlanItem<RecipeLine>[] => {
  const pByCode = Object.fromEntries(products.map((p) => [key(p.code), p]));
  const pByName = Object.fromEntries(products.map((p) => [key(p.name), p]));
  const mByName = Object.fromEntries(materials.map((m) => [key(m.name), m]));
  const mByCode = Object.fromEntries(materials.filter((m) => m.code).map((m) => [key(m.code), m]));
  const has = new Set(existing.map((e) => `${e.product_id}|${e.material_id}`));
  const seen = new Set<string>();
  return rows.map((r) => {
    const code = cell(r[0]); const menu = cell(r[1]); const bahan = cell(r[2]); const qty = toNumber(r[3]);
    const label = `${menu || code || '(tanpa menu)'} ← ${bahan || '(tanpa bahan)'}`;
    const fail = (note: string): PlanItem<RecipeLine> => ({ label, status: 'error', note });
    const p = (code && pByCode[key(code)]) || (menu && pByName[key(menu)]);
    if (!p) return fail('Menu tidak ditemukan (cek Kode Menu)');
    const m = bahan ? mByName[key(bahan)] || mByCode[key(bahan)] : null;
    if (!m) return fail('Bahan belum ada di Bahan Baku');
    const id = `${p.id}|${m.id}`;
    if (seen.has(id)) return fail('Baris dobel di file ini');
    seen.add(id);
    if (!validQuantity(r[3])) return fail('Takaran wajib angka 0 atau lebih');
    const data = { product_id: p.id, material_id: m.id, quantity: qty };
    const full = `${p.name} ← ${m.name}: ${qty} ${m.unit}`;
    if (!(qty > 0)) return has.has(id) ? { label: `${p.name} ← ${m.name}`, status: 'delete', note: 'Takaran 0: bahan dihapus dari resep', data } : fail('Takaran kosong');
    return { label: full, status: has.has(id) ? 'update' : 'new', data };
  });
};

export const WIP_HEADERS = ['Kode WIP', 'Nama Bahan WIP', 'Satuan WIP', 'Hasil per Batch', 'Nama Bahan Penyusun', 'Takaran per Batch', 'Satuan Penyusun (info)'];
export interface WipDraft { id?: string; name: string; code: string | null; unit: string; yield_quantity: number | null; isNew: boolean }
export interface WipLine { wipKey: string; material_id?: string; quantity?: number }

export const planWipRows = (rows: unknown[][], materials: MaterialRef[], existing: { wip_id: string; material_id: string }[]) => {
  const byName = Object.fromEntries(materials.map((m) => [key(m.name), m]));
  const byCode = Object.fromEntries(materials.filter((m) => m.code).map((m) => [key(m.code), m]));
  const has = new Set(existing.map((e) => `${e.wip_id}|${e.material_id}`));
  const wips: Record<string, WipDraft> = {};
  const seen = new Set<string>();
  const items: PlanItem<WipLine>[] = rows.map((r) => {
    const code = cell(r[0]); const name = cell(r[1]); const unit = cell(r[2]); const yieldQty = toNumber(r[3]); const comp = cell(r[4]); const qty = toNumber(r[5]);
    const label = comp ? `${name || '(tanpa nama)'} ← ${comp}` : name || '(tanpa nama)';
    const fail = (note: string): PlanItem<WipLine> => ({ label, status: 'error', note });
    if (!name) return fail('Nama bahan WIP kosong');
    const k = key(name);
    const ex = byName[k];
    if (ex && ex.material_type !== 'wip') return fail(`"${name}" sudah terdaftar sebagai bahan mentah`);
    if (!wips[k]) wips[k] = { id: ex?.id, name: ex?.name || name, code: code || null, unit: unit || ex?.unit || 'gr', yield_quantity: yieldQty > 0 ? yieldQty : null, isNew: !ex };
    else if (yieldQty > 0 && wips[k].yield_quantity == null) wips[k].yield_quantity = yieldQty;
    const fresh = wips[k].isNew ? 'Bahan WIP baru ikut dibuat' : undefined;
    if (!comp) return { label, status: ex ? 'update' : 'new', note: 'Data WIP saja, tanpa komposisi', data: { wipKey: k } };
    const m = byName[key(comp)] || byCode[key(comp)];
    if (!m) return fail('Bahan penyusun belum ada di Bahan Baku');
    if (m.material_type === 'wip') return fail('Bahan penyusun harus bahan mentah, bukan WIP');
    const id = `${k}|${m.id}`;
    if (seen.has(id)) return fail('Baris dobel di file ini');
    seen.add(id);
    const exists = !!ex && has.has(`${ex.id}|${m.id}`);
    if (!validQuantity(r[5])) return fail('Takaran wajib angka 0 atau lebih');
    const data = { wipKey: k, material_id: m.id, quantity: qty };
    if (!(qty > 0)) return exists ? { label: `${wips[k].name} ← ${m.name}`, status: 'delete', note: 'Takaran 0: bahan dihapus dari komposisi', data } : fail('Takaran kosong');
    return { label: `${wips[k].name} ← ${m.name}: ${qty} ${m.unit}`, status: exists ? 'update' : 'new', note: fresh, data };
  });
  return { items, wips };
};
