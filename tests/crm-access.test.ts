import { describe, expect, it } from 'bun:test';
import { CRM_ROLES, LOYALTY_ROLES, CRM_SECTIONS } from '../src/lib/crm-navigation';

describe('CRM preserves existing access scopes', () => {
  it('HO admin can view CRM and manage loyalty', () => {
    expect(CRM_ROLES.includes('ho_admin')).toBe(true);
    expect(LOYALTY_ROLES.includes('ho_admin')).toBe(true);
  });
  it('finance can read customers without gaining loyalty write access', () => {
    expect(CRM_ROLES.includes('finance')).toBe(true);
    expect(LOYALTY_ROLES.includes('finance')).toBe(false);
    expect(CRM_SECTIONS.find(s => s.id === 'settings')?.roles.includes('finance')).toBe(false);
  });
  it('cashiers do not gain CRM access through new routes', () => {
    expect(CRM_ROLES.includes('sb_kasir')).toBe(false);
    expect(LOYALTY_ROLES.includes('3_SB_Kasir')).toBe(false);
  });
});