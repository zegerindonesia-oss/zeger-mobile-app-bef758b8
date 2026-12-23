export const MEMBER_ORIGIN = 'https://zeger-mobile-app.lovable.app';
export const memberPortalUrl = (slug: string) => `${MEMBER_ORIGIN}/c/${encodeURIComponent(slug)}`;
export const DEFAULT_THANK_YOU = 'Halo {nama}, terima kasih sudah bertransaksi di {usaha}!\n{transaksi}\n{poin}\nArea member: {member_link}\n{review}';
export interface MessageContext { tenant_id: string; name: string; slug: string; message_template?: string | null; google_review_url?: string | null }
export const safeReviewUrl = (value: string) => {
  try { const u = new URL(value); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; }
};
export function thankYouMessage(context: MessageContext, customer: { name?: string | null; points?: number }, transaction?: { number: string; total: number; earned?: number | null }) {
  const values: Record<string, string> = {
    nama: customer.name?.trim() || 'Kak', usaha: context.name,
    transaksi: transaction ? `Nota ${transaction.number} · Rp${Math.round(transaction.total).toLocaleString('id-ID')}` : '',
    poin: transaction?.earned != null ? `Transaksi ini mendapat ${transaction.earned} poin.` : customer.points != null ? `Saldo poin Anda: ${customer.points}.` : '',
    member_link: memberPortalUrl(context.slug),
    review: safeReviewUrl(context.google_review_url || '') ? `Bagikan ulasan jujur Anda tentang pelayanan, produk dan kebersihan: ${safeReviewUrl(context.google_review_url || '')}` : '',
  };
  return (context.message_template || DEFAULT_THANK_YOU).replace(/\{(nama|usaha|transaksi|poin|member_link|review)\}/g, (_, key) => values[key]).split('\n').filter(line => line.trim()).join('\n');
}
export function whatsappDraftUrl(phone: string, message: string) {
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
  if (!/^\d{10,15}$/.test(digits)) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}