import * as XLSX from 'xlsx';
import { supabase } from '@/integrations/supabase/client';
import {
  PlanItem, ProductRef, MaterialRef, VariantPayload, RecipeLine, WipLine,
  VARIANT_HEADERS, RECIPE_HEADERS, WIP_HEADERS, SCOPE_LABELS,
  planVariantRows, planRecipeRows, planWipRows, variantToRow,
} from '@/lib/master-excel';

const db = supabase as any;

export interface ExcelPlan { items: PlanItem[]; apply: () => Promise<string[]> }
export interface ExcelKind {
  template: () => Promise<void>;
  exportData: () => Promise<void>;
  parse: (file: File) => Promise<ExcelPlan>;
}

/** Reads every row of a table, past the 1,000-row page limit. */
export const readMasterRows = async (table: string, select: string, filter?: (q: any) => any) => {
  const out: any[] = [];
  for (let from = 0; ; from += 1000) {
    let q = db.from(table).select(select).order('id').range(from, from + 999);
    if (filter) q = filter(q);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < 1000) return out;
  }
};

const loadProducts = (): Promise<ProductRef[]> => readMasterRows('products', 'id,code,name,brand,category,sub_category,is_active');
const loadMaterials = (): Promise<(MaterialRef & { cost_per_unit: number })[]> => readMasterRows('raw_materials', 'id,code,name,unit,material_type,yield_quantity,cost_per_unit', (q) => q.eq('is_active', true));
const byText = (a: unknown, b: unknown) => String(a || '').localeCompare(String(b || ''));

const addSheet = (wb: XLSX.WorkBook, name: string, rows: any[][], width = 24) => {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = (rows[0] || []).map(() => ({ wch: width }));
  XLSX.utils.book_append_sheet(wb, ws, name);
};

/** Data rows of the named sheet (first sheet when the name is missing), without the header and empty rows. */
export const sheetRows = (wb: XLSX.WorkBook, name: string, fallbackFirst = true): any[][] => {
  const ws = wb.Sheets[name] || (fallbackFirst ? wb.Sheets[wb.SheetNames[0]] : undefined);
  if (!ws) return [];
  return (XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) as any[][]).slice(1).filter((r) => r.some((c) => String(c).trim()));
};
const readFile = async (file: File) => XLSX.read(await file.arrayBuffer());

const menuSheet = (products: ProductRef[]) => [['Kode Menu', 'Nama Menu', 'Brand', 'Kategori Besar', 'Sub Kategori'],
  ...[...products].sort((a, b) => byText(a.name, b.name)).map((p) => [p.code, p.name, p.brand || '', p.category || '', p.sub_category || ''])];
const materialSheet = (materials: MaterialRef[]) => [['Kode Bahan', 'Nama Bahan', 'Tipe', 'Satuan'],
  ...[...materials].sort((a, b) => byText(a.name, b.name)).map((m) => [m.code || '', m.name, m.material_type === 'wip' ? 'WIP' : 'MENTAH', m.unit])];

// ---------- Varian menu ----------
export const VARIANT_SHEET = 'Varian Menu';
const VARIANT_EXAMPLES = [
  ['Size Cup', 'TRUE', 'FALSE', 'Regular:0; Large:5000', 'Regular', 'Semua Menu', '', 'TRUE'],
  ['Sugar Level', 'TRUE', 'FALSE', 'Normal Sugar:0; Less Sugar:0; No Sugar:0', 'Normal Sugar', 'Per Brand', 'Zeger Coffee', 'TRUE'],
  ['Topping', 'FALSE', 'TRUE', 'Extra Shot:4000; Boba:4000', '', 'Menu Tertentu', 'KS-001; KS-002', 'TRUE'],
];
const VARIANT_GUIDE = [
  ['Petunjuk pengisian'],
  ['1. Satu baris = satu grup varian. Nama grup yang sudah ada akan diperbarui, nama baru akan ditambahkan.'],
  ['2. Pilihan & Tambahan Harga: tulis Nama:Harga dipisah titik koma. Contoh: Regular:0; Large:5000'],
  ['3. Pilihan Default: salah satu nama pilihan (kosongkan untuk grup yang boleh pilih banyak).'],
  [`4. Terapkan Ke: ${Object.values(SCOPE_LABELS).join(' / ')}`],
  ['5. Target: nama brand / kategori / sub kategori, atau Kode Menu untuk "Menu Tertentu", dipisah titik koma. Lihat sheet "Daftar Menu".'],
  ['6. Grup yang tidak ada di file tidak diubah dan tidak dihapus.'],
];

export const variantRowsForExport = async (products: ProductRef[]) => {
  const groups = await readMasterRows('menu_modifier_groups', '*');
  groups.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || byText(a.name, b.name));
  return groups.map((g) => variantToRow(g as VariantPayload, products));
};

export const variantPlanFromRows = async (rows: any[][], products: ProductRef[]): Promise<ExcelPlan> => {
  const groups = await readMasterRows('menu_modifier_groups', 'id,name');
  const idByName: Record<string, string> = Object.fromEntries(groups.map((g) => [String(g.name).trim().toLowerCase(), g.id]));
  const items = planVariantRows(rows, products, groups.map((g) => g.name));
  return {
    items,
    apply: async () => {
      const errors: string[] = [];
      let next = groups.length;
      for (const it of items as PlanItem<VariantPayload>[]) {
        if (it.status === 'error' || !it.data) continue;
        const id = idByName[it.data.name.trim().toLowerCase()];
        const { error } = id
          ? await db.from('menu_modifier_groups').update(it.data).eq('id', id)
          : await db.from('menu_modifier_groups').insert({ ...it.data, sort_order: next++ });
        if (error) errors.push(`${it.data.name}: ${error.message}`);
      }
      return errors;
    },
  };
};

export const variantExcel: ExcelKind = {
  template: async () => {
    const wb = XLSX.utils.book_new();
    addSheet(wb, VARIANT_SHEET, [VARIANT_HEADERS, ...VARIANT_EXAMPLES], 30);
    addSheet(wb, 'Petunjuk', VARIANT_GUIDE, 110);
    addSheet(wb, 'Daftar Menu', menuSheet(await loadProducts()));
    XLSX.writeFile(wb, 'Template_Varian_Menu.xlsx');
  },
  exportData: async () => {
    const products = await loadProducts();
    const wb = XLSX.utils.book_new();
    addSheet(wb, VARIANT_SHEET, [VARIANT_HEADERS, ...(await variantRowsForExport(products))], 30);
    addSheet(wb, 'Petunjuk', VARIANT_GUIDE, 110);
    addSheet(wb, 'Daftar Menu', menuSheet(products));
    XLSX.writeFile(wb, 'Export_Varian_Menu.xlsx');
  },
  parse: async (file) => variantPlanFromRows(sheetRows(await readFile(file), VARIANT_SHEET), await loadProducts()),
};

// ---------- Resep menu ----------
export const RECIPE_SHEET = 'Resep Menu';
const RECIPE_GUIDE = [
  ['Petunjuk pengisian'],
  ['1. Satu baris = satu bahan di dalam resep sebuah menu. Menu dengan 5 bahan ditulis 5 baris.'],
  ['2. Kode Menu harus sama dengan kode di Produk / Menu (lihat sheet "Daftar Menu").'],
  ['3. Nama Bahan harus sudah ada di Bahan Baku, boleh bahan mentah atau WIP (lihat sheet "Daftar Bahan").'],
  ['4. Takaran per Porsi memakai satuan dasar bahan (gr, ml, pcs). Kolom Satuan hanya informasi.'],
  ['5. Baris yang sudah ada akan diperbarui takarannya. Isi takaran 0 untuk menghapus bahan dari resep.'],
  ['6. Bahan resep yang tidak ada di file tidak diubah.'],
];

export const recipePlanFromRows = async (rows: any[][], products: ProductRef[], materials: MaterialRef[]): Promise<ExcelPlan> => {
  const existing = await readMasterRows('product_recipes', 'id,product_id,material_id');
  const items = planRecipeRows(rows, products, materials, existing);
  return {
    items,
    apply: async () => {
      const errors: string[] = [];
      for (const it of items as PlanItem<RecipeLine>[]) {
        if (it.status === 'error' || !it.data) continue;
        const { error } = it.status === 'delete'
          ? await db.from('product_recipes').delete().eq('product_id', it.data.product_id).eq('material_id', it.data.material_id)
          : await db.from('product_recipes').upsert(it.data, { onConflict: 'product_id,material_id' });
        if (error) errors.push(`${it.label}: ${error.message}`);
      }
      return errors;
    },
  };
};

export const recipeExcel: ExcelKind = {
  template: async () => {
    const [products, materials] = await Promise.all([loadProducts(), loadMaterials()]);
    const wb = XLSX.utils.book_new();
    addSheet(wb, RECIPE_SHEET, [RECIPE_HEADERS, ['KS-001', 'Aren Latte', 'Espresso Shot', 30, 'ml'], ['KS-001', 'Aren Latte', 'Fresh Milk', 150, 'ml']]);
    addSheet(wb, 'Petunjuk', RECIPE_GUIDE, 110);
    addSheet(wb, 'Daftar Menu', menuSheet(products));
    addSheet(wb, 'Daftar Bahan', materialSheet(materials));
    XLSX.writeFile(wb, 'Template_Resep_Menu.xlsx');
  },
  exportData: async () => {
    const [products, materials, recipes] = await Promise.all([loadProducts(), loadMaterials(), readMasterRows('product_recipes', 'id,product_id,material_id,quantity')]);
    const pm = Object.fromEntries(products.map((p) => [p.id, p]));
    const mm = Object.fromEntries(materials.map((m) => [m.id, m]));
    const rows = recipes.filter((r) => pm[r.product_id] && mm[r.material_id])
      .map((r) => [pm[r.product_id].code, pm[r.product_id].name, mm[r.material_id].name, Number(r.quantity), mm[r.material_id].unit])
      .sort((a, b) => byText(a[1], b[1]) || byText(a[2], b[2]));
    const wb = XLSX.utils.book_new();
    addSheet(wb, RECIPE_SHEET, [RECIPE_HEADERS, ...rows]);
    addSheet(wb, 'Petunjuk', RECIPE_GUIDE, 110);
    addSheet(wb, 'Daftar Menu', menuSheet(products));
    addSheet(wb, 'Daftar Bahan', materialSheet(materials));
    XLSX.writeFile(wb, 'Export_Resep_Menu.xlsx');
  },
  parse: async (file) => {
    const [products, materials] = await Promise.all([loadProducts(), loadMaterials()]);
    return recipePlanFromRows(sheetRows(await readFile(file), RECIPE_SHEET), products, materials);
  },
};

// ---------- Bahan WIP ----------
export const WIP_SHEET = 'Bahan WIP';
const WIP_GUIDE = [
  ['Petunjuk pengisian'],
  ['1. Satu baris = satu bahan penyusun dari sebuah WIP. WIP dengan 3 bahan ditulis 3 baris dengan Nama Bahan WIP yang sama.'],
  ['2. WIP yang belum ada otomatis dibuat (Kode, Satuan dan Hasil per Batch diambil dari baris pertamanya).'],
  ['3. Hasil per Batch = jumlah WIP yang dihasilkan dari satu kali produksi, dalam Satuan WIP.'],
  ['4. Nama Bahan Penyusun harus bahan mentah yang sudah ada di Bahan Baku (lihat sheet "Daftar Bahan").'],
  ['5. Baris yang sudah ada akan diperbarui takarannya. Isi takaran 0 untuk menghapus bahan dari komposisi.'],
  ['6. HPP per satuan WIP dihitung ulang otomatis setelah import.'],
];

export const wipExcel: ExcelKind = {
  template: async () => {
    const wb = XLSX.utils.book_new();
    addSheet(wb, WIP_SHEET, [WIP_HEADERS, ['WIP-01', 'Espresso Shot', 'ml', 60, 'Biji Kopi Arabica', 15, 'gr'], ['WIP-01', 'Espresso Shot', 'ml', 60, 'Air Mineral', 60, 'ml']]);
    addSheet(wb, 'Petunjuk', WIP_GUIDE, 110);
    addSheet(wb, 'Daftar Bahan', materialSheet(await loadMaterials()));
    XLSX.writeFile(wb, 'Template_Bahan_WIP.xlsx');
  },
  exportData: async () => {
    const [materials, comps] = await Promise.all([loadMaterials(), readMasterRows('wip_components', 'id,wip_id,material_id,quantity')]);
    const mm = Object.fromEntries(materials.map((m) => [m.id, m]));
    const rows: any[][] = [];
    materials.filter((m) => m.material_type === 'wip').sort((a, b) => byText(a.name, b.name)).forEach((w) => {
      const head = [w.code || '', w.name, w.unit, Number(w.yield_quantity) || 1];
      const mine = comps.filter((c) => c.wip_id === w.id && mm[c.material_id]);
      if (!mine.length) rows.push([...head, '', '', '']);
      mine.forEach((c) => rows.push([...head, mm[c.material_id].name, Number(c.quantity), mm[c.material_id].unit]));
    });
    const wb = XLSX.utils.book_new();
    addSheet(wb, WIP_SHEET, [WIP_HEADERS, ...rows]);
    addSheet(wb, 'Petunjuk', WIP_GUIDE, 110);
    addSheet(wb, 'Daftar Bahan', materialSheet(materials));
    XLSX.writeFile(wb, 'Export_Bahan_WIP.xlsx');
  },
  parse: async (file) => {
    const [materials, existing] = await Promise.all([loadMaterials(), readMasterRows('wip_components', 'id,wip_id,material_id')]);
    const { items, wips } = planWipRows(sheetRows(await readFile(file), WIP_SHEET), materials, existing);
    return {
      items,
      apply: async () => {
        const errors: string[] = [];
        const ok = (items as PlanItem<WipLine>[]).filter((it) => it.status !== 'error' && it.data);
        const ids: Record<string, string> = {};
        for (const k of Array.from(new Set(ok.map((it) => it.data!.wipKey)))) {
          const w = wips[k];
          if (w.isNew) {
            const { data, error } = await db.from('raw_materials').insert({ code: w.code, name: w.name, material_type: 'wip', category: 'WIP', unit: w.unit, cost_per_unit: 0, min_stock: 0, yield_quantity: w.yield_quantity || 1, is_active: true }).select('id').single();
            if (error) errors.push(`${w.name}: ${error.message}`); else ids[k] = data.id;
          } else {
            ids[k] = w.id!;
            if (w.yield_quantity) {
              const { error } = await db.from('raw_materials').update({ yield_quantity: w.yield_quantity }).eq('id', w.id);
              if (error) errors.push(`${w.name}: ${error.message}`);
            }
          }
        }
        for (const it of ok) {
          const wipId = ids[it.data!.wipKey];
          if (!wipId || !it.data!.material_id) continue;
          const { error } = it.status === 'delete'
            ? await db.from('wip_components').delete().eq('wip_id', wipId).eq('material_id', it.data!.material_id)
            : await db.from('wip_components').upsert({ wip_id: wipId, material_id: it.data!.material_id, quantity: it.data!.quantity }, { onConflict: 'wip_id,material_id' });
          if (error) errors.push(`${it.label}: ${error.message}`);
        }
        // HPP per satuan WIP = biaya komposisi / hasil per batch
        const touched = Object.values(ids);
        if (touched.length) {
          const [fresh, comps] = await Promise.all([loadMaterials(), readMasterRows('wip_components', 'id,wip_id,material_id,quantity', (q) => q.in('wip_id', touched))]);
          const mm = Object.fromEntries(fresh.map((m) => [m.id, m]));
          for (const id of touched) {
            const cost = comps.filter((c) => c.wip_id === id).reduce((s, c) => s + Number(c.quantity) * Number(mm[c.material_id]?.cost_per_unit || 0), 0) / (Number(mm[id]?.yield_quantity) || 1);
            const { error } = await db.from('raw_materials').update({ cost_per_unit: cost }).eq('id', id);
            if (error) errors.push(`HPP ${mm[id]?.name || ''}: ${error.message}`);
          }
        }
        return errors;
      },
    };
  },
};

export const masterExcelLoaders = { loadProducts, loadMaterials };
