import { expect, test } from 'bun:test';
import { renderWaReceipt } from '../src/lib/wa-receipt';
test('custom WA template fills tags and drops empty lines', () => {
  expect(renderWaReceipt('Halo {pelanggan}\n{diskon}\nTotal {total}', { pelanggan: 'Budi', diskon: '', total: 'Rp10.000' })).toBe('Halo Budi\nTotal Rp10.000');
});
