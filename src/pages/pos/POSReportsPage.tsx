import { POSPageShell } from '@/components/pos/POSPageShell';
import POSBackOfficeReports from '@/pages/reports/POSBackOfficeReports';

/** Cashier sales reports reuse the Back Office report set (branch locked to the cashier's own branch). */
const POSReportsPage = () => (
  <POSPageShell title="Laporan Penjualan">
    {({ branchId }) => branchId ? <div className="p-1"><POSBackOfficeReports key={branchId} embedded branchOverride={branchId} /></div> : <p className="text-sm text-muted-foreground">Pilih cabang untuk melihat laporan.</p>}
  </POSPageShell>
);
export default POSReportsPage;
