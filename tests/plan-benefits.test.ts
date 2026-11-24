import { describe, expect, it } from 'bun:test';
import { validatePlanBenefits, planVoucherCount } from '../src/lib/plan-benefits';
import { salesChannel } from '../src/lib/sales-channel';
import { memberDiscount } from '../src/lib/member-discount';
import { summarizeChannelSales } from '../src/lib/sales-channel-summary';
describe('configured plan benefits', () => {
 it('free cup requires a selected drink', () => expect(validatePlanBenefits([{title:'Free cup',qty:1,kind:'free_product'}])).toBe('Pilih menu gratis'));
 it('voucher balance is the sum of configured benefit quantities', () => expect(planVoucherCount([{title:'Cup',qty:1},{title:'Discount',qty:3}])).toBe(4));
 it('percentage cannot exceed 100', () => expect(validatePlanBenefits([{title:'Discount',qty:1,kind:'percentage',value:101}])).toBe('Nilai diskon tidak valid'));
 it('legacy display-only benefits cannot be sold without executable terms', () => expect(validatePlanBenefits([{title:'Free cup',qty:1}])).toBe('Pilih jenis setiap benefit'));
 it('fixed Rupiah discount has no fabricated point conversion', () => expect(validatePlanBenefits([{title:'Potongan',qty:1,kind:'fixed',value:5000}])).toBe(''));
});
describe('configured reward discounts', () => {
 it('uses the configured Rupiah reward value, not member point balance', () => expect(memberDiscount({discount_type:'fixed',discount_value:5000},24000)).toBe(5000));
 it('recalculates a percent reward when the cart changes', () => expect(memberDiscount({discount_type:'percentage',discount_value:10},50000)).toBe(5000));
 it('free product reward never discounts more than its matching menu', () => expect(memberDiscount({discount_type:'fixed',discount_value:19000,product_id:'menu'},50000,15000)).toBe(15000));
 it('removing the reward menu removes its discount', () => expect(memberDiscount({discount_type:'fixed',discount_value:19000,product_id:'menu'},50000,0)).toBe(0));
 it('honors minimum purchase terms', () => expect(memberDiscount({discount_type:'fixed',discount_value:5000,min_transaction:30000},24000)).toBe(0));
 it('honors the configured maximum discount', () => expect(memberDiscount({discount_type:'percentage',discount_value:20,max_discount:5000},50000)).toBe(5000));
});
describe('sales channel boundaries', () => {
 it('preserves actual amounts for split cash and QRIS payments after channel filtering', () => {
  const total=summarizeChannelSales([{final_amount:24000,discount_amount:5000,payments:[{method:'cash',amount:10000},{method:'qris',amount:14000}]}],m=>m);
  expect(total.netSales).toBe(24000);expect(total.grossSales).toBe(29000);expect(total.cashSales).toBe(10000);expect(total.qrisSales).toBe(14000);
 });
 it('GrabFood is its own channel', () => expect(salesChannel('grabfood')).toBe('grabfood'));
 it('ShopeeFood is its own channel', () => expect(salesChannel('shopeefood')).toBe('shopeefood'));
 it('Wheels cannot be reported as a cashier branch sale', () => expect(salesChannel(null,'wheels')).toBe('on_the_wheels'));
 it('legacy unidentified sales are not silently tagged as Wheels', () => expect(salesChannel()).toBe('other'));
});
