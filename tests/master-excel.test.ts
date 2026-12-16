import { describe, expect, test } from 'bun:test';
import { formatOptions, parseOptions, parseScope, planRecipeRows, planVariantRows, planWipRows, variantToRow } from '../src/lib/master-excel';

const products = [
  { id: 'p1', code: 'KS-001', name: 'Aren Latte', brand: 'Zeger Coffee', category: 'Minuman', sub_category: 'Espresso Based' },
  { id: 'p2', code: 'KS-002', name: 'Americano', brand: 'Zeger Coffee', category: 'Minuman', sub_category: 'Espresso Based' },
];
const materials = [
  { id: 'm1', code: 'BK-01', name: 'Biji Kopi Arabica', unit: 'gr', material_type: 'raw' },
  { id: 'm2', code: 'SU-01', name: 'Fresh Milk', unit: 'ml', material_type: 'raw' },
  { id: 'w1', code: 'WIP-01', name: 'Espresso Shot', unit: 'ml', material_type: 'wip', yield_quantity: 60 },
];

describe('variant sheet', () => {
  test('options survive an export/import round trip', () => {
    const options = [{ name: 'Regular', price: 0 }, { name: 'Large', price: 3000 }];
    expect(parseOptions(formatOptions(options))).toEqual(options);
    expect(parseOptions('Regular:0, Large:Rp3.000')).toEqual(options);
    expect(parseOptions('Less Ice; No Ice')).toEqual([{ name: 'Less Ice', price: 0 }, { name: 'No Ice', price: 0 }]);
  });

  test('scope labels are read back', () => {
    expect(parseScope('Semua Menu')).toBe('all');
    expect(parseScope('Per Sub Kategori')).toBe('sub_category');
    expect(parseScope('Per Kategori Besar')).toBe('category');
    expect(parseScope('Menu Tertentu')).toBe('product');
    expect(parseScope('entah')).toBeNull();
  });

  test('menu targets are written as codes and resolved back to menus', () => {
    const group = { name: 'Upsize', required: true, multi: false, options: [{ name: 'Small', price: 0 }, { name: 'Large', price: 3000 }], default_option: 'Small', scope_type: 'product' as const, scope_values: ['p1', 'p2'], is_active: true };
    const row = variantToRow(group, products);
    expect(row[6]).toBe('KS-001; KS-002');
    const [item] = planVariantRows([row], products, ['upsize']);
    expect(item.status).toBe('update');
    expect(item.data).toEqual(group);
  });

  test('bad rows are rejected instead of half-applied', () => {
    const plan = planVariantRows([
      ['Topping', 'FALSE', 'TRUE', 'Boba:4000', 'Boba', 'Menu Tertentu', 'KS-001; XX-999', 'TRUE'],
      ['Size', 'TRUE', 'FALSE', '', '', 'Semua Menu', '', 'TRUE'],
      ['Ice', 'FALSE', 'FALSE', 'Normal:0; Less:0', 'Normal', 'Per Brand', '', 'TRUE'],
      ['Sugar', 'TRUE', 'FALSE', 'Normal:0; Less:0', 'Banyak', 'Per Brand', 'Zeger Coffee', 'TRUE'],
      ['Sugar', 'TRUE', 'FALSE', 'Normal:0', '', 'Semua Menu', '', 'TRUE'],
    ], products, []);
    expect(plan.map((p) => p.status)).toEqual(['error', 'error', 'error', 'new', 'error']);
    expect(plan[0].note).toContain('XX-999');
    expect(plan[3].data?.default_option).toBeNull();
    expect(plan[3].data?.scope_values).toEqual(['Zeger Coffee']);
  });
});

describe('recipe sheet', () => {
  test('rows become new, updated, deleted or rejected lines', () => {
    const plan = planRecipeRows([
      ['KS-001', 'Aren Latte', 'Espresso Shot', 30],
      ['KS-001', 'Aren Latte', 'Fresh Milk', '150,5'],
      ['', 'Americano', 'BK-01', 0],
      ['KS-002', '', 'Fresh Milk', 0],
      ['KS-009', 'Tidak Ada', 'Fresh Milk', 10],
      ['KS-001', '', 'Gula Aren', 10],
      ['KS-001', '', 'espresso shot', 20],
    ], products, materials, [{ product_id: 'p1', material_id: 'm2' }, { product_id: 'p2', material_id: 'm1' }]);
    expect(plan.map((p) => p.status)).toEqual(['new', 'update', 'delete', 'error', 'error', 'error', 'error']);
    expect(plan[0].data).toEqual({ product_id: 'p1', material_id: 'w1', quantity: 30 });
    expect(plan[1].data?.quantity).toBe(150.5);
    expect(plan[2].data).toMatchObject({ product_id: 'p2', material_id: 'm1' });
  });
});

describe('WIP sheet', () => {
  test('new WIP is created with its composition, existing WIP is updated', () => {
    const { items, wips } = planWipRows([
      ['WIP-02', 'Simple Syrup', 'ml', 1000, 'Fresh Milk', 500],
      ['', 'Simple Syrup', '', '', 'Biji Kopi Arabica', 15],
      ['', 'Espresso Shot', '', 80, 'Biji Kopi Arabica', 18],
      ['', 'Espresso Shot', '', '', 'Fresh Milk', 0],
    ], materials, [{ wip_id: 'w1', material_id: 'm1' }, { wip_id: 'w1', material_id: 'm2' }]);
    expect(items.map((i) => i.status)).toEqual(['new', 'new', 'update', 'delete']);
    expect(wips['simple syrup']).toEqual({ id: undefined, name: 'Simple Syrup', code: 'WIP-02', unit: 'ml', yield_quantity: 1000, isNew: true });
    expect(wips['espresso shot']).toMatchObject({ id: 'w1', isNew: false, yield_quantity: 80 });
  });

  test('raw materials and WIP cannot be mixed up', () => {
    const { items } = planWipRows([
      ['', 'Fresh Milk', '', 1, 'Biji Kopi Arabica', 1],
      ['', 'Cold Brew', 'ml', 500, 'Espresso Shot', 10],
      ['', 'Cold Brew', 'ml', 500, 'Air Zamzam', 10],
      ['', 'Cold Brew', 'ml', 500, 'Fresh Milk', ''],
    ], materials, []);
    expect(items.map((i) => i.status)).toEqual(['error', 'error', 'error', 'error']);
  });
});

 test('invalid quantity never becomes a deletion', () => {
  for (const q of ['', 'abc', -1]) {
    expect(planRecipeRows([['KS-001', '', 'Fresh Milk', q]], products, materials, [{product_id:'p1',material_id:'m2'}])[0].status).toBe('error');
    expect(planWipRows([['', 'Espresso Shot', '', '', 'Fresh Milk', q]], materials, [{wip_id:'w1',material_id:'m2'}]).items[0].status).toBe('error');
  }
});
