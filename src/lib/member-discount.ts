export interface MemberDiscountTerms {
  discount_type: string;
  discount_value: number;
  max_discount?: number | null;
  min_transaction?: number | null;
  product_id?: string | null;
}

export function memberDiscount(terms: MemberDiscountTerms, amount: number, productAmount = 0): number {
  if (amount < Number(terms.min_transaction || 0)) return 0;
  let discount = terms.discount_type === 'percentage'
    ? amount * Number(terms.discount_value) / 100
    : Number(terms.discount_value);
  if (terms.product_id) discount = Math.min(discount, productAmount);
  if (terms.max_discount != null) discount = Math.min(discount, Number(terms.max_discount));
  return Math.max(0, Math.min(Math.round(discount), amount));
}