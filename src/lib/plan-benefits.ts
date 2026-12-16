export interface PlanBenefit { title: string; subtitle?: string; qty?: number; kind?: 'free_product' | 'fixed' | 'percentage'; product_id?: string; value?: number; max_discount?: number; min_transaction?: number; image_url?: string; terms?: string; }
export function validatePlanBenefits(benefits: PlanBenefit[]) {
  if (!benefits.length) return 'Tambahkan minimal satu benefit';
  for (const b of benefits) {
    if (!b.title?.trim()) return 'Judul benefit wajib';
    if (!Number.isInteger(b.qty) || Number(b.qty) < 1 || Number(b.qty) > 1000) return 'Kuota benefit harus 1–1000';
    if (!b.kind) return 'Pilih jenis setiap benefit';
    if (b.kind === 'free_product' && !b.product_id) return 'Pilih menu gratis';
    if (b.kind !== 'free_product' && (!Number.isFinite(b.value) || Number(b.value) <= 0 || (b.kind === 'percentage' && Number(b.value) > 100))) return 'Nilai diskon tidak valid';
    if (Number(b.min_transaction || 0) < 0 || Number(b.max_discount || 0) < 0) return 'Batas diskon/belanja tidak boleh negatif';
  }
  return '';
}
export function planVoucherCount(benefits: PlanBenefit[]) { return benefits.reduce((n,b) => n + Number(b.qty || 0),0); }
