import { expect, test } from 'bun:test';
import { filterRiderProducts, initialRiderBrand, riderBrands, UNBRANDED_RIDER_PRODUCTS } from '../src/lib/rider-brand-filter';
const products = [
  { id: 'wheel', name: 'Americano', brand: 'Zeger On The Wheels' },
  { id: 'coffee', name: 'Americano', brand: 'Zeger Coffee' },
  { id: 'none', name: 'Air Mineral', brand: null },
];
test('rider shipping starts with On The Wheels when available', () => {
  expect(initialRiderBrand(products)).toBe('Zeger On The Wheels');
});
test('search never crosses selected brands even when menu names match', () => {
  expect(filterRiderProducts(products, 'Zeger On The Wheels', 'americano').map(p => p.id)).toEqual(['wheel']);
  expect(filterRiderProducts(products, 'Zeger Coffee', 'americano').map(p => p.id)).toEqual(['coffee']);
});
test('all brands and unbranded remain selectable', () => {
  expect(riderBrands(products)).toEqual(['Zeger Coffee', 'Zeger On The Wheels']);
  expect(filterRiderProducts(products, '__all')).toHaveLength(3);
  expect(filterRiderProducts(products, UNBRANDED_RIDER_PRODUCTS).map(p => p.id)).toEqual(['none']);
});