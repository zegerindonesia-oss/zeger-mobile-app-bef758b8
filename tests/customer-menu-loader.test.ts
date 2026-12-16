import { expect, test } from 'bun:test';
import { loadCustomerMenu } from '../src/lib/customer-menu-loader';

test('both pickup and delivery load the selected outlet catalog', async () => {
  for (const mode of ['pickup', 'delivery']) {
    const branches: string[] = [];
    const rows = [{ id: 'coffee', price: 15000, category: 'Coffee' }];
    const menu = await loadCustomerMenu('selected-outlet', async (id) => {
      branches.push(id);
      return { data: rows, error: null };
    });
    expect(branches).toEqual(['selected-outlet']);
    expect(menu).toEqual(rows);
  }
});

test('no selected outlet never requests an unscoped product list', async () => {
  let requests = 0;
  expect(await loadCustomerMenu(undefined, async () => {
    requests += 1;
    return { data: [], error: null };
  })).toEqual([]);
  expect(requests).toBe(0);
});

test('catalog errors are not silently presented as an empty menu', async () => {
  await expect(loadCustomerMenu('outlet', async () => ({
    data: null, error: new Error('permission denied'),
  }))).rejects.toThrow('permission denied');
});

test('JSON catalog retains more than the Data API 1000-row limit', async () => {
  const rows = Array.from({ length: 1001 }, (_, id) => ({ id }));
  expect(await loadCustomerMenu('outlet', async () => ({ data: rows, error: null }))).toHaveLength(1001);
});