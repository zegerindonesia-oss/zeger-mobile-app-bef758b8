import { expect, test } from 'bun:test';
import { renderWaReceipt } from '../src/lib/wa-receipt';
test('custom WA template fills tags and drops empty lines', () => {
  expect(renderWaReceipt('Halo {pelanggan}\n{diskon}\nTotal {total}', { pelanggan: 'Budi', diskon: '', total: 'Rp10.000' })).toBe('Halo Budi\nTotal Rp10.000');
});
test('nama and nama_member use the selected transaction customer', () => {
  expect(renderWaReceipt('Halo kak {nama}\n{nama_member}', { pelanggan: 'Budi' })).toBe('Halo kak Budi\nBudi');
});
test('additional linked transaction data resolves without literal placeholders', () => {
  expect(renderWaReceipt('{nomor_hp}\n{jumlah_item}\n{total}', { nomor_hp: '081234567890', jumlah_item: '2', total: 'Rp36.000' })).toBe('081234567890\n2\nRp36.000');
});
