import { describe, expect, test } from 'bun:test';
import { canManageAccount, type AccountScope } from '../supabase/functions/manage-staff-auth/access';
import { adminClientOptions, selectAdminKey } from '../supabase/functions/manage-staff-auth/client-options';
import { createClient } from '@supabase/supabase-js';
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
  for (const role of ['3_SB_Kasir', '3_SB_Rider', '3_SB_Report']) {
    test(`HO can manage ${role} in the same tenant`, () => expect(canManageAccount(actor, { ...target, role })).toBe(true));
    test(`outlet manager can manage ${role} only in their branch`, () => {
      const manager = { ...actor, role: '3_SB_Branch_Manager' };
      expect(canManageAccount(manager, { ...target, role })).toBe(true);
      expect(canManageAccount(manager, { ...target, role, branch_id: 'branch-b' })).toBe(false);
      expect(canManageAccount(manager, { ...target, role, tenant_id: 'tenant-b' })).toBe(false);
    });
  }
  test('new-format cashier cannot manage staff', () => expect(canManageAccount({ ...actor, role: '3_SB_Kasir' }, target)).toBe(false));
  test('canonical service key takes precedence over a stale custom key', () => {
    expect(selectAdminKey('canonical-test-key', 'stale-test-key')).toBe('canonical-test-key');
    expect(selectAdminKey('', 'fallback-test-key')).toBe('fallback-test-key');
    expect(selectAdminKey(undefined, undefined)).toBeUndefined();
  });
  for (const key of ['sb_secret_test_only', 'legacy-test-jwt']) {
    test(`service identity survives real SDK requests (${key.startsWith('sb_secret_') ? 'opaque' : 'legacy'})`, async () => {
      const requests: { path: string; apiKey: string | null; authorization: string | null }[] = [];
      const transport: typeof fetch = async (input, init) => {
        const headers = new Headers(init?.headers);
        const path = String(input);
        requests.push({ path, apiKey: headers.get('apikey'), authorization: headers.get('authorization') });
        return new Response(JSON.stringify(path.includes('/auth/') ? { user: { id: 'staff' } } : []), { status: 200, headers: { 'Content-Type': 'application/json' } });
      };
      const admin = createClient('https://test.invalid', key, adminClientOptions(key, transport));
      await admin.from('user_roles').select('*');
      await admin.from('profiles').update({ is_active: true }).eq('user_id', 'staff');
      await admin.auth.admin.updateUserById('00000000-0000-4000-8000-000000000002', { password: 'test-only-password' });
      expect(requests).toHaveLength(3);
      for (const request of requests) {
        expect(request.apiKey).toBe(key);
        expect(request.authorization).toBe(key.startsWith('sb_secret_') ? null : `Bearer ${key}`);
      }
    });
  }
});