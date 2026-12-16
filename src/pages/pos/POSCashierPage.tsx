import { useState } from 'react';
import { Wallet, FileBarChart } from 'lucide-react';
import { POSPageShell } from '@/components/pos/POSPageShell';
import { POSCashPage } from '@/components/pos/POSCashPage';
import { POSShiftPage } from '@/components/pos/POSShiftPage';
import { useAuth } from '@/hooks/useAuth';
import { getActiveCashier } from '@/lib/pos-cashier';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

type Tab = 'kas' | 'shift';

/** Pengaturan Kasir: kas masuk/keluar, laporan X dan tutup shift dalam satu halaman. */
const POSCashierPage = () => {
  const { userProfile } = useAuth();
  const [tab, setTab] = useState<Tab>((new URLSearchParams(window.location.search).get('tab') as Tab) || 'kas');
  const tabs = [
    { id: 'kas' as Tab, label: 'Kas Masuk / Keluar', icon: Wallet },
    { id: 'shift' as Tab, label: 'Laporan X & Tutup Shift', icon: FileBarChart },
  ];
  return (
    <POSPageShell title="Pengaturan Kasir">
      {({ branchId, branchName }) => (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:flex gap-2">
            {tabs.map((t) => (
              <Button variant="outline" key={t.id} onClick={() => setTab(t.id)}
                className={cn('min-w-0 flex items-center justify-center gap-2 rounded-xl px-2 sm:px-4 h-12 sm:h-11 text-[13px] sm:text-sm font-semibold whitespace-normal leading-tight transition', tab === t.id ? 'bg-primary text-primary-foreground shadow' : 'pos-raised-control')}>
                <t.icon className="h-4 w-4 shrink-0" /> <span className="min-w-0">{t.label}</span>
              </Button>
            ))}
          </div>
          {tab === 'kas' && <POSCashPage branchId={branchId} />}
          {tab === 'shift' && <POSShiftPage branchId={branchId} branchName={branchName} kasirName={getActiveCashier(branchId)?.name || userProfile?.full_name || 'Kasir'} />}
        </div>
      )}
    </POSPageShell>
  );
};
export default POSCashierPage;
