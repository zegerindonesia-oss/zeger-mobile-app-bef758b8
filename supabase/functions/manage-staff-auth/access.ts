export type AccountScope = { user_id: string; role: string; tenant_id: string; branch_id: string | null };
const HO = ['ho_admin', 'ho_owner', '1_HO_Admin', '1_HO_Owner'];
const HUB = ['branch_manager', '2_Hub_Branch_Manager'];
const OUTLET = ['sb_branch_manager', '3_SB_Branch_Manager'];
const hubStaff = ['bh_staff', 'bh_kasir', 'bh_rider', 'bh_report', 'sb_branch_manager', 'sb_kasir', 'sb_rider', 'sb_report', 'rider'];
const outletStaff = ['sb_kasir', 'sb_rider', 'sb_report'];
const allStaff = [...HO, ...HUB, ...OUTLET, ...hubStaff, 'ho_staff', 'finance'];

export function canManageAccount(actor: AccountScope, target: AccountScope): boolean {
  if (actor.user_id === target.user_id || actor.tenant_id !== target.tenant_id) return false;
  if (HO.includes(actor.role)) return allStaff.includes(target.role);
  if (!actor.branch_id || actor.branch_id !== target.branch_id) return false;
  if (HUB.includes(actor.role)) return hubStaff.includes(target.role);
  if (OUTLET.includes(actor.role)) return outletStaff.includes(target.role);
  return false;
}