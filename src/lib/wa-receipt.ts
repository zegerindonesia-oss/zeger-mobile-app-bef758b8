// Editable WhatsApp receipt message; stored per branch in PrintSettings.waTemplate.
export const DEFAULT_WA_TEMPLATE = '*{outlet}*\nStruk: {nomor_struk}\n{tanggal}\nKasir: {kasir}\n\n{rincian_item}\n\n{diskon}\n*TOTAL: {total}*\nBayar: {pembayaran}\n{kembalian}\n\n{link_struk}\n\nTerima kasih!';
export const WA_TAGS = ['outlet', 'nomor_struk', 'tanggal', 'kasir', 'pelanggan', 'rincian_item', 'subtotal', 'diskon', 'total', 'pembayaran', 'kembalian', 'link_struk'] as const;
export type WaValues = Partial<Record<(typeof WA_TAGS)[number], string>>;
export function renderWaReceipt(template: string | undefined | null, v: WaValues) {
  const lines = (template?.trim() || DEFAULT_WA_TEMPLATE).split('\n').flatMap((line) => {
    const filled = line.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k as keyof WaValues] ?? '' : m));
    // Hide lines that only held tags which turned out empty (e.g. no discount).
    return line.trim() !== '' && filled.trim() === '' ? [] : filled.split('\n');
  });
  return lines.filter((l, i, a) => l.trim() !== '' || (i > 0 && a[i - 1].trim() !== '')).join('\n').trim();
}
