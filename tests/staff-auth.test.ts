import { describe, expect, test } from 'bun:test';
import { canManageAccount, type AccountScope } from '../supabase/functions/manage-staff-auth/access';
const actor: AccountScope = { user_id: 'admin', role: 'ho_admin', tenant_id: 'tenant-a', branch_id: 'branch-a' };
const target: AccountScope = { user_id: 'staff', role: 'sb_report', tenant_id: 'tenant-a', branch_id: 'branch-a' };
describe('Staff password permissions', () => {
  test('HO admin can reset a report user in the same company', () => expect(canManageAccount(actor, target)).toBe(true));
  test('HO admin cannot reset another company account', () => expect(canManageAccount(actor, { ...target, tenant_id: 'tenant-b' })).toBe(false));
  test('outlet manager can reset own outlet report staff', () => expect(canManageAccount({ ...actor, role: 'sb_branch_manager' }, target)).toBe(true));
  test('outlet manager cannot reset another outlet staff', () => expect(canManageAccount({ ...actor, role: 'sb_branch_manager' }, { ...target, branch_id: 'branch-b' })).toBe(false));
  test('outlet manager cannot reset a manager', () => expect(canManageAccount({ ...actor, role: 'sb_branch_manager' }, { ...target, role: 'branch_manager' })).toBe(false));
  test('cashier cannot reset passwords', () => expect(canManageAccount({ ...actor, role: 'sb_kasir' }, target)).toBe(false));
  test('admin cannot use staff reset to change own password', () => expect(canManageAccount(actor, { ...actor })).toBe(false));
});