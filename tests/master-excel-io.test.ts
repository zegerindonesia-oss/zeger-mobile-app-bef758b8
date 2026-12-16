import { test, expect, mock, beforeEach } from 'bun:test';
import * as XLSX from 'xlsx';

let tables: Record<string, any[]> = {};
let writes: string[] = [];
let pages: number[] = [];
const client = {
  from(table: string) {
    let method = 'read', body: any, start = 0, end = Infinity;
    const filters: ((r: any) => boolean)[] = [];
    let one = false, conflict = '';
    const q: any = {
      select: () => q, order: () => q,
      range: (a: number, b: number) => { start = a; end = b; pages.push(a); return q; },
      eq: (k: string, v: any) => { filters.push((r) => r[k] === v); return q; },
      in: (k: string, v: any[]) => { filters.push((r) => v.includes(r[k])); return q; },
      single: () => { one = true; return q; },
      insert: (b: any) => { method = 'insert'; body = b; return q; },
      update: (b: any) => { method = 'update'; body = b; return q; },
      upsert: (b: any, opts: any) => { method = 'upsert'; body = b; conflict = opts.onConflict; return q; },
      delete: () => { method = 'delete'; return q; },
      then: (resolve: any, reject: any) => {
        const rows = tables[table] || (tables[table] = []);
        let result = rows.filter((r) => filters.every((f) => f(r)));
        if (method !== 'read') writes.push(table);
        if (method === 'insert' || method === 'upsert') {
          let r = method === 'upsert' ? rows.find((r) => conflict.split(',').every((k) => r[k] === body[k])) : undefined;
          if (r) Object.assign(r, body); else { r = { ...body, id: table + rows.length }; rows.push(r); }
          result = [r];
        } else if (method === 'update') result.forEach((r) => Object.assign(r, body));
        else if (method === 'delete') tables[table] = rows.filter((r) => !result.includes(r));
        result = result.slice(start, end + 1);
        return Promise.resolve({ data: one ? result[0] : result, error: null }).then(resolve, reject);
      },
    };
    return q;
  },
};
mock.module('../src/integrations/supabase/client', () => ({ supabase: client }));
const { readMasterRows, variantPlanFromRows, recipeExcel, wipExcel } = await import('../src/components/master/master-excel-io');

const file = (name: string, header: string[], rows: any[][]) => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([header, ...rows]), name);
  return new File([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], 'upload.xlsx');
};

beforeEach(() => {
  writes = []; pages = [];
  tables = {
    products: [{ id: 'p1', code: 'KS-001', name: 'Aren Latte' }],
    raw_materials: [{ id: 'm1', name: 'Biji Kopi', material_type: 'raw', unit: 'gr', cost_per_unit: 250, is_active: true }],
    menu_modifier_groups: [], product_recipes: [], wip_components: [],
  };
});

test('bulk reads all rows beyond 1000', async () => {
  tables.products = Array.from({ length: 1001 }, (_, id) => ({ id }));
  expect((await readMasterRows('products', '*')).length).toBe(1001);
  expect(pages).toEqual([0, 1000]);
});

test('variant preparation never writes; apply skips invalid rows', async () => {
  const plan = await variantPlanFromRows([
    ['Size', 'TRUE', 'FALSE', 'Regular:0; Large:3000', 'Regular', 'Menu Tertentu', 'KS-001', 'TRUE'],
    ['Wrong', 'TRUE', 'FALSE', '', '', 'Semua Menu', '', 'TRUE'],
  ], tables.products);
  expect(writes).toEqual([]);
  expect(plan.items.map((i) => i.status)).toEqual(['new', 'error']);
  expect(await plan.apply()).toEqual([]);
  expect(tables.menu_modifier_groups).toHaveLength(1);
  expect(tables.menu_modifier_groups[0].scope_values).toEqual(['p1']);
});

test('recipe import resolves menu and material, writes only when confirmed', async () => {
  const plan = await recipeExcel.parse(file('Resep Menu', ['Kode', 'Menu', 'Bahan', 'Takaran'], [['KS-001', '', 'Biji Kopi', 15]]));
  expect(writes).toEqual([]);
  expect(await plan.apply()).toEqual([]);
  expect(tables.product_recipes[0]).toMatchObject({ product_id: 'p1', material_id: 'm1', quantity: 15 });
});

test('WIP import creates its master, composition and HPP but not stock or production', async () => {
  const plan = await wipExcel.parse(file('Bahan WIP', ['Kode', 'Nama', 'Satuan', 'Hasil', 'Bahan', 'Takaran'], [['WIP-01', 'Espresso Shot', 'ml', 60, 'Biji Kopi', 15]]));
  expect(writes).toEqual([]);
  expect(await plan.apply()).toEqual([]);
  const wip = tables.raw_materials.find((m) => m.name === 'Espresso Shot');
  expect(wip.cost_per_unit).toBe(62.5);
  expect(wip.yield_quantity).toBe(60);
  expect(tables.wip_components[0]).toMatchObject({ wip_id: wip.id, material_id: 'm1', quantity: 15 });
  expect(new Set(writes)).toEqual(new Set(['raw_materials', 'wip_components']));
});
