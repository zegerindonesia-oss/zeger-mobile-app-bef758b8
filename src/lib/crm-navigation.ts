export const CRM_ROLES = ['ho_admin', 'ho_owner', 'branch_manager', 'sb_branch_manager', 'finance', '1_HO_Admin', '1_HO_Owner', '2_Hub_Branch_Manager', '3_SB_Branch_Manager'];
export const LOYALTY_ROLES = ['ho_admin', 'branch_manager', '1_HO_Admin', '1_HO_Owner', '1_HO_Staff', '2_Hub_Branch_Manager'];
export const CRM_SECTIONS = [
  { id: 'dashboard', label: 'Ringkasan CRM & Marketing', path: '/crm/dashboard', roles: CRM_ROLES },
  { id: 'data', label: 'Database Pelanggan', path: '/crm/customers', roles: CRM_ROLES },
  { id: 'segments', label: 'Segmentasi Pelanggan', path: '/crm/segments', roles: CRM_ROLES },
  { id: 'settings', label: 'Pengaturan Loyalty & Poin', path: '/crm/loyalty/settings', roles: LOYALTY_ROLES },
  { id: 'tiers', label: 'Tingkatan Member', path: '/crm/loyalty/tiers', roles: LOYALTY_ROLES },
  { id: 'rewards', label: 'Katalog Reward', path: '/crm/loyalty/rewards', roles: LOYALTY_ROLES },
  { id: 'points', label: 'Riwayat Poin', path: '/crm/points', roles: CRM_ROLES },
  { id: 'birthdays', label: 'Ulang Tahun Pelanggan', path: '/crm/birthdays', roles: CRM_ROLES },
  { id: 'campaigns', label: 'Kampanye WhatsApp & Email', path: '/crm/campaigns', roles: CRM_ROLES },
];