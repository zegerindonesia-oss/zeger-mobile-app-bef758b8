import { useNavigate, useLocation } from 'react-router-dom';
import {
  ShoppingCart, Monitor, Tv, LayoutDashboard, Package, Users, BarChart3, Tag, Gift,
  Settings, LogOut, Banknote, DoorClosed, Boxes, Headphones, UserCog, Receipt, Printer, FileBarChart, Truck, MonitorSmartphone,
} from 'lucide-react';
import { FlowMark, FlowLogo } from '@/components/flow/FlowLogo';
import { cn } from '@/lib/utils';
import { useTenantModules } from '@/hooks/useTenantModules';
import { usePOSConnection } from '@/lib/pos-offline';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

type Level = 'ho' | 'manager' | 'kasir' | 'finance';

const levelOf = (role?: string): Level => {
  if (!role) return 'kasir';
  if (['ho_admin', 'ho_owner', '1_HO_Admin', '1_HO_Owner', 'ho_staff', '1_HO_Staff'].includes(role)) return 'ho';
  if (['branch_manager', 'sb_branch_manager', '2_Hub_Branch_Manager', '3_SB_Branch_Manager'].includes(role)) return 'manager';
  if (role === 'finance') return 'finance';
  return 'kasir';
};

interface Item { label: string; icon: any; path?: string; action?: () => void; levels: Level[]; module?: string; badge?: boolean; }

interface Props {
  collapsed: boolean;
  role?: string;
  userName: string;
  branchName: string;
  onCashMovement: () => void;
  onCloseShift: () => void;
  onPrinterSettings?: () => void;
  onXReport?: () => void;
  onLogout: () => void;
  onRiderOrders?: () => void;
  riderCount?: number;
}

export const POSSidebar = ({ collapsed, role, userName, branchName, onCashMovement, onCloseShift, onPrinterSettings, onXReport, onLogout, onRiderOrders, riderCount = 0 }: Props) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const lvl = levelOf(role);
  const all: Level[] = ['ho', 'manager', 'kasir', 'finance'];

  const { hasModule } = useTenantModules();
  const conn = usePOSConnection();
  const doSync = async () => {
    if (!conn.online) return toast.error('Masih offline — penjualan tersimpan aman di perangkat');
    const r = await conn.sync();
    if (r.offline) toast.error('Koneksi terputus — penjualan tetap aman di perangkat');
    else if (r.failed) toast.error(`${r.failed} transaksi gagal disinkronkan`);
    else toast.success(r.ok > 0 ? `${r.ok} transaksi berhasil disinkronkan` : 'Semua penjualan tersinkronisasi');
  };
  const items = ([
    { label: 'Dashboard Kasir', icon: BarChart3, path: '/pos/dashboard', levels: all },
    { label: 'Kasir (POS)', icon: ShoppingCart, path: '/pos', levels: all },
    ...(onRiderOrders ? [{ label: 'Pesanan Rider', icon: Truck, action: onRiderOrders, levels: all, badge: true }] : []),
    { label: 'Kitchen Display', icon: Monitor, path: '/pos/kds', levels: all, module: 'kds' },
    { label: 'Layar Antrean TV', icon: Tv, path: '/pos/queue', levels: all, module: 'queue' },
    { label: 'Display Pelanggan', icon: MonitorSmartphone, path: '/pos/settings?tab=cfd', levels: all },
    { label: 'Riwayat Transaksi', icon: Receipt, path: '/pos/transactions', levels: all },
    { label: 'Laporan Penjualan', icon: FileBarChart, path: '/pos/reports', levels: all },
    { label: 'Pengaturan Kasir', icon: Banknote, path: '/pos/cashier', levels: all },
    { label: 'Pengaturan POS', icon: Printer, path: '/pos/settings', levels: all },
    { label: 'Dashboard ERP', icon: LayoutDashboard, path: '/admin', levels: ['ho', 'manager', 'finance'] },
    { label: 'Transaksi', icon: Receipt, path: '/transactions', levels: ['ho', 'manager', 'finance'] },
    { label: 'Produk', icon: Package, path: '/master/products', levels: ['ho', 'manager'] },
    { label: 'Stok', icon: Boxes, path: '/inventory', levels: ['ho', 'manager'] },
    { label: 'Bahan & Resep', icon: Package, path: '/inventory/raw-materials', levels: ['ho', 'manager'], module: 'bom' },
    { label: 'Pelanggan', icon: Users, path: '/settings/app-management/crm', levels: ['ho', 'manager'], module: 'loyalty' },
    { label: 'Promo', icon: Tag, path: '/settings/promo-management', levels: ['ho', 'manager'] },
    { label: 'Loyalty', icon: Gift, path: '/settings/app-management/loyalty', levels: ['ho', 'manager'], module: 'loyalty' },
    { label: 'Laporan', icon: BarChart3, path: '/finance/profit-loss', levels: ['ho', 'finance'], module: 'finance' },
    { label: 'Pengguna', icon: UserCog, path: '/settings/users', levels: ['ho', 'manager'] },
    { label: 'Pengaturan', icon: Settings, path: '/settings/app-management', levels: ['ho'] },
  ] as Item[]).filter((i) => i.levels.includes(lvl) && hasModule(i.module));

  return (
    <aside className={cn('glass-sidebar m-2 mr-0 h-[calc(100dvh-1rem)] rounded-[1.75rem] overflow-hidden flex flex-col text-primary-foreground transition-all duration-300 shrink-0 z-20', collapsed ? 'w-[76px]' : 'w-[248px]')}>
      <div className={cn('flex items-center gap-3 px-4 h-20 shrink-0 border-b border-primary-foreground/10', collapsed && 'justify-center px-0')}>
        {collapsed
          ? <span className="h-11 w-11 rounded-full bg-background grid place-items-center shadow-md"><FlowMark className="h-7 w-7" /></span>
          : <span className="rounded-full bg-background px-4 py-2 shadow-md"><FlowLogo size="sm" /></span>}
      </div>
      <div className="px-3 pt-3">
        <button onClick={doSync} title={conn.pending > 0 ? `Sinkronkan ${conn.pending} transaksi tertunda` : 'Sinkronkan Penjualan'}
          className={cn(
            'relative w-full rounded-full bg-primary-foreground text-primary font-bold text-sm flex items-center gap-2 h-11 shadow-md transition-all active:translate-y-px',
            collapsed ? 'justify-center' : 'px-3.5'
          )}>
          <RefreshCw className={cn('h-4 w-4 shrink-0', conn.syncing && 'animate-spin')} />
          {!collapsed && <span className="truncate flex-1 text-left">Sinkronkan Penjualan</span>}
          {conn.pending > 0 && (
            <span
              className={cn(
                'pos-sync-badge rounded-full text-white font-extrabold tabular-nums grid place-items-center leading-none transition-all',
                !conn.online && 'is-offline animate-pulse',
                collapsed
                  ? 'absolute -top-1.5 -right-1.5 h-5 min-w-5 px-1 text-[10px] ring-2 ring-primary'
                  : 'h-6 min-w-6 px-2 text-[11px] shrink-0'
              )}
            >
              {conn.pending > 99 ? '99+' : conn.pending}
            </span>
          )}
        </button>
        {(conn.pending > 0 || !conn.online) && (
          <div className={cn('mt-2 rounded-xl px-3 py-1.5 text-[11px] font-semibold flex items-center gap-2', collapsed && 'justify-center px-0', conn.online ? 'bg-amber-500/90 text-white shadow-sm' : 'bg-destructive text-destructive-foreground')}>
            <span className={cn('h-2 w-2 rounded-full bg-current shrink-0', !conn.online && 'animate-pulse')} />
            {!collapsed && <span className="truncate">{!conn.online ? `Offline · ${conn.pending} tertunda` : `${conn.pending} trx belum sinkron`}</span>}
          </div>
        )}
      </div>
      <nav className="flex-1 overflow-y-auto px-3 space-y-1 py-2">
        {items.map((it) => {
          const active = it.path && pathname === it.path;
          const Icon = it.icon;
          return (
            <button
              key={it.label}
              title={it.label}
              onClick={() => (it.action ? it.action() : navigate(it.path!))}
              className={cn(
                'w-full flex items-center gap-3 rounded-full px-3 py-2.5 text-sm font-semibold transition-all duration-200 active:translate-y-px',
                collapsed && 'justify-center px-0 h-11 w-11 mx-auto',
                active ? 'glass-pill-active' : 'text-primary-foreground/80 hover:bg-primary-foreground/15 hover:text-primary-foreground',
              )}
            >
              <span className="relative shrink-0">
                <Icon className="h-[18px] w-[18px]" />
                {it.badge && riderCount > 0 && collapsed && <span className="absolute -top-2 -right-2 h-4 min-w-4 px-0.5 rounded-full bg-primary-foreground text-primary text-[10px] font-bold grid place-items-center animate-pulse">{riderCount}</span>}
              </span>
              {!collapsed && <span className="truncate flex-1 text-left">{it.label}</span>}
              {!collapsed && it.badge && riderCount > 0 && <span className="h-5 min-w-5 px-1.5 rounded-full bg-primary-foreground text-primary text-[11px] font-bold grid place-items-center animate-pulse">{riderCount}</span>}
            </button>
          );
        })}
      </nav>
      <div className="p-3 space-y-2">
        {!collapsed && (
          <div className="rounded-xl bg-primary-foreground/12 border border-primary-foreground/20 px-3 py-2 flex items-center gap-2">
            <Headphones className="h-4 w-4" />
            <div className="leading-tight">
              <div className="text-xs font-semibold">Butuh bantuan?</div>
              <div className="text-[11px] opacity-80">{branchName}</div>
            </div>
          </div>
        )}
        <div className={cn('rounded-xl bg-primary-foreground/12 border border-primary-foreground/20 p-2 flex items-center gap-2', collapsed && 'justify-center')}>
          <div className="h-8 w-8 rounded-full bg-primary-foreground text-primary flex items-center justify-center text-sm font-bold shrink-0">
            {userName.charAt(0).toUpperCase()}
          </div>
          {!collapsed && (
            <div className="flex-1 min-w-0 leading-tight">
              <div className="text-sm font-semibold truncate">{userName}</div>
              <div className="text-[11px] opacity-80 truncate">{role}</div>
            </div>
          )}
          {!collapsed && (
            <button onClick={onLogout} title="Keluar" className="p-1.5 rounded-lg hover:bg-primary-foreground/20">
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
};
