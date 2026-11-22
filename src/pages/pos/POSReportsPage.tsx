import { POSPageShell } from '@/components/pos/POSPageShell';
import POSBackOfficeReports from '@/pages/reports/POSBackOfficeReports';

/** Cashier sales reports reuse the Back Office report set (branch locked to the cashier's own branch). */
const POSReportsPage = () => (
  <POSPageShell title="Laporan Penjualan">
    {() => <div className="p-1"><POSBackOfficeReports embedded /></div>}
  </POSPageShell>
);
export default POSReportsPage;
