import { expect, test } from 'bun:test';
import { mergePrintSettings } from '../src/lib/print-settings-merge';
import type { PrintSettings } from '../src/lib/pos-printing';

const current: PrintSettings = { printers: [], receiptHeader: 'Outlet', receiptFooter: 'Footer', waTemplate: 'Halo kak {nama}', layout: { showCashier: true } };
test('saving the printer editor preserves the saved WhatsApp message', () => {
  const stale = { ...current, waTemplate: 'old' };
  expect(mergePrintSettings(current, stale, 'printers').waTemplate).toBe('Halo kak {nama}');
});
test('saving the receipt design preserves the latest printer configuration', () => {
  const latest = { ...current, printers: [{ id: 'printer-baru' }] } as PrintSettings;
  const saved = mergePrintSettings(latest, { ...current, waTemplate: 'Terima Kasih {nama}' }, 'design');
  expect(saved.printers[0]?.id).toBe('printer-baru');
  expect(saved.waTemplate).toBe('Terima Kasih {nama}');
});