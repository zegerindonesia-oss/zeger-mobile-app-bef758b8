import { describe, expect, it } from 'bun:test';
import { memberPortalUrl, thankYouMessage, whatsappDraftUrl, safeReviewUrl } from '../src/lib/member-marketing';
describe('Member messages', () => {
  it('links Zeger to its own member portal', () => { expect(memberPortalUrl('zegercoffee')).toBe('https://flowfnb.flowsstack.com/c/zegercoffee'); });
  it('never invents earned points before the transaction value is read', () => {
    expect(thankYouMessage({ tenant_id: '1', name: 'Zeger Coffee', slug: 'zegercoffee' }, { name: 'Ani' }, { number: 'POS-1', total: 159000 })).not.toContain('mendapat');
  });
  it('uses exact transaction points, not member balance', () => {
    expect(thankYouMessage({ tenant_id: '1', name: 'Zeger Coffee', slug: 'zegercoffee' }, { name: 'Ani', points: 100 }, { number: 'POS-1', total: 159000, earned: 15 })).toContain('mendapat 15 poin');
  });
  it('rejects unsafe review links', () => { expect(safeReviewUrl('javascript:alert(1)')).toBe(''); });
  it('normalizes manual recipient without sending a message', () => { expect(whatsappDraftUrl('081234567890', 'Halo')).toBe('https://wa.me/6281234567890?text=Halo'); expect(whatsappDraftUrl('123','Halo')).toBeNull(); });
});