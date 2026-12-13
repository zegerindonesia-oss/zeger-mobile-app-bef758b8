import { useEffect, useMemo, useState } from 'react';
import { DIFF_REASONS_OVER, DIFF_REASONS_SHORT } from '@/components/pos/POSShiftModal';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Printer, Lock, MessageCircle, FileDown, EyeOff, RefreshCw, CalendarDays, LayoutDashboard, CreditCard, ListOrdered, Layers, ShoppingBag, Wallet, History, ArrowLeft, ChevronRight, Search,
} from 'lucide-react';
import { usePOSShift } from '@/hooks/usePOSShift';
import { supabase } from '@/integrations/supabase/client';
import { buildShiftReport, printShiftReport, loadPrintSettings, sendShiftReportWa, saveShiftReportPdf, OWNER_WA_KEY, rp, jkt, type ShiftReportPrint } from '@/lib/pos-printing';
import { cn } from '@/lib/utils';

const METHOD: Record<string, string> = { cash: 'Tunai', qris: 'QRIS', transfer: 'Transfer Bank', debit: 'Kartu Debit', credit: 'Kartu Kredit', edc: 'EDC', gofood: 'GoFood', grabfood: 'GrabFood', shopeefood: 'ShopeeFood', gopay: 'GoPay', shopeepay: 'ShopeePay', ovo: 'OVO', dana: 'DANA' };
const TYPE: Record<string, string> = { dine_in: 'Dine In', take_away: 'Take Away', takeaway: 'Take Away', delivery: 'Delivery', gofood: 'GoFood', grabfood: 'GrabFood', shopeefood: 'ShopeeFood', zeger_app: 'Zeger App' };
const lbl = (m: string, map: Record<string, string>) => map[m] || m.replace(/_/g, ' ').toUpperCase();

type Tab = 'recap' | 'payment' | 'detail' | 'menu' | 'type' | 'drawer' | 'history';
const TABS: { id: Tab; label: string; short: string; icon: any }[] = [
  { id: 'recap', label: 'Rekapitulasi Penjualan', short: 'Rekap', icon: LayoutDashboard },
  { id: 'payment', label: 'Metode Pembayaran', short: 'Pembayaran', icon: CreditCard },
  { id: 'detail', label: 'Rincian Penjualan', short: 'Rincian', icon: ListOrdered },
  { id: 'menu', label: 'Penjualan per Brand & Menu', short: 'Brand & Menu', icon: Layers },
  { id: 'type', label: 'Tipe Pesanan', short: 'Tipe Pesanan', icon: ShoppingBag },
  { id: 'drawer', label: 'Kas Laci & Tutup Shift', short: 'Tutup Shift', icon: Wallet },
  { id: 'history', label: 'Riwayat Shift', short: 'Riwayat', icon: History },
];
/** Column tracks shared by header, rows and totals so narrow screens never need sideways scrolling. */
const COLS = 'grid grid-cols-[minmax(0,1fr)_2.75rem_6.75rem] sm:grid-cols-[minmax(0,1fr)_5rem_8.75rem] gap-x-2';

const Line = ({ l, v, strong, tone }: { l: string; v: string; strong?: boolean; tone?: 'neg' | 'pos' }) => (
  <div className={cn('flex justify-between items-center gap-3 px-3 sm:px-5 py-3.5 border-b last:border-b-0 text-[15px]', strong && 'bg-primary/5 font-bold')}>
    <span className={cn('min-w-0', !strong && 'text-foreground/80')}>{l}</span>
    <span className={cn('shrink-0 whitespace-nowrap tabular-nums font-semibold', tone === 'neg' && 'text-destructive', tone === 'pos' && 'text-success')}>{v}</span>
  </div>
);
const Panel = ({ children }: { children: React.ReactNode }) => <div className="rounded-2xl border bg-card overflow-hidden">{children}</div>;
const TotalBar = ({ cells }: { cells: string[] }) => (
  <div className={cn('mt-3 rounded-2xl bg-primary text-primary-foreground px-3 sm:px-5 py-4 font-bold tabular-nums', cells.length === 3 ? COLS : 'flex justify-between gap-3')}>
    {cells.map((c, i) => <span key={i} className={cn('whitespace-nowrap', i > 0 && 'text-right')}>{c}</span>)}
  </div>
);

const useClock = () => {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(t); }, []);
  return now;
};

/** Full shift recap (ESB-style sections) for the running shift (X) or a closed one (Z), plus shift history. */
export const POSShiftPage = ({ branchId, branchName, kasirName }: { branchId: string | null; branchName: string; kasirName: string }) => {
  const { activeShift, closeShift } = usePOSShift();
  const [r, setR] = useState<ShiftReportPrint | null>(null);
  const [viewShift, setViewShift] = useState<any | null>(null);
  const [tab, setTab] = useState<Tab>('recap');
  const [counted, setCounted] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [extra, setExtra] = useState('');
  const [wa, setWa] = useState(() => localStorage.getItem(OWNER_WA_KEY) || '');
  const shareWa = (rep: ShiftReportPrint) => { localStorage.setItem(OWNER_WA_KEY, wa); sendShiftReportWa(rep, wa); };
  const pdf = async (rep: ShiftReportPrint) => { if (!saveShiftReportPdf(rep, await loadPrintSettings(branchId))) toast.error('Izinkan pop-up untuk menyimpan PDF'); else toast.info('Pilih "Simpan sebagai PDF" di jendela cetak'); };
  const now = useClock();

  const target = viewShift || activeShift;
  const load = () => {
    if (!target) { setR(null); return; }
    setR(null);
    buildShiftReport(target, { kind: target.status === 'closed' || target.closed_at ? 'Z' : 'X', branch_name: branchName, kasir_name: target.cashier_name || kasirName }).then(setR);
  };
  useEffect(load, [target?.id]); // eslint-disable-line

  const print = async (rep: ShiftReportPrint) => {
    try { await printShiftReport(await loadPrintSettings(branchId), { ...rep, printed_at: new Date().toISOString() }); }
    catch (e: any) { toast.error(`Gagal mencetak: ${e?.message || 'printer tidak terhubung'}`); }
  };
  const totalCounted = (counted === '' ? 0 : Number(counted)) + (extra === '' ? 0 : Number(extra));

  const diffNow = counted === '' || !r ? null : totalCounted - r.expected_cash;
  const close = async () => {
    const diff = diffNow;
    if (counted === '') return toast.error('Isi jumlah uang fisik di laci');
    if (!revealed) return toast.error('Tekan "Hitung Selisih" dulu');
    if (diff && !notes.trim()) return toast.error('Ada selisih kas. Isi atau pilih alasan selisih dulu.');
    if (!window.confirm('Tutup shift sekarang? Data shift akan dikunci.')) return;
    setBusy(true);
    try {
      const closed = await closeShift(totalCounted, notes);
      const z = await buildShiftReport(closed, { kind: 'Z', branch_name: branchName, kasir_name: kasirName });
      toast.success('Shift ditutup — mencetak Z-Report');
      await print(z);
      setViewShift(closed); setR(z);
    } catch (e: any) { toast.error(e.message || 'Gagal menutup shift'); }
    setBusy(false);
  };

  const isZ = r?.kind === 'Z';
  const diff = counted === '' || !r ? null : totalCounted - r.expected_cash;
  const cashSales = r?.payments.find((p) => p.method === 'cash')?.amount || 0;
  const brands = useMemo(() => {
    const g: Record<string, { name: string; qty: number; amount: number; category?: string }[]> = {};
    (r?.products || []).forEach((p) => { (g[p.brand || 'Lainnya'] ??= []).push(p); });
    return Object.entries(g).sort((a, b) => b[1].reduce((s, x) => s + x.amount, 0) - a[1].reduce((s, x) => s + x.amount, 0));
  }, [r]);

  const dateStr = now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const timeStr = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="rounded-2xl bg-primary text-primary-foreground p-4 md:p-5 flex flex-wrap items-center justify-between gap-3 shadow-lg shadow-primary/20">
        <div className="min-w-0">
          <div className="text-xs uppercase tracking-wider opacity-80">{viewShift ? 'Detail Shift' : isZ ? 'Z-Report · Shift Ditutup' : 'Ganti Shift / Hari'}</div>
          <div className="text-lg md:text-xl font-bold truncate">{branchName} · {r?.kasir_name || kasirName}</div>
          {r && <div className="text-xs opacity-90">Shift {r.shift_type} · buka {jkt(r.opened_at)}{r.closed_at ? ` · tutup ${jkt(r.closed_at)}` : ' · sedang berlangsung'}</div>}
        </div>
        <div className="hidden sm:flex items-center gap-2 rounded-xl bg-primary-foreground/15 px-4 py-2">
          <CalendarDays className="h-5 w-5" />
          <div className="leading-tight"><div className="font-semibold text-sm capitalize">{dateStr}</div><div className="text-xs opacity-90">{timeStr} WIB</div></div>
        </div>
      </div>

      <div className="grid lg:grid-cols-[260px_minmax(0,1fr)] gap-4 items-start">
        {/* Left nav */}
        <div className="space-y-2 min-w-0">
          {viewShift && activeShift?.id !== viewShift.id && (
            <Button variant="outline" className="w-full h-11 rounded-xl" onClick={() => { setViewShift(null); setTab('recap'); }}><ArrowLeft className="h-4 w-4 mr-1" /> Kembali ke shift aktif</Button>
          )}
          {r && <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2">
            {!isZ && <Button variant="outline" className="h-11 rounded-xl" onClick={load}><RefreshCw className="h-4 w-4 mr-1" />Refresh</Button>}
            <Button variant="outline" className={cn('h-11 rounded-xl', isZ && 'col-span-2')} onClick={() => print(r)}><Printer className="h-4 w-4 mr-1" />Cetak {r.kind}</Button>
            <Button variant="outline" className="h-11 rounded-xl text-success" onClick={() => shareWa(r)}><MessageCircle className="h-4 w-4 mr-1" />WhatsApp</Button>
            <Button variant="outline" className="h-11 rounded-xl" onClick={() => pdf(r)}><FileDown className="h-4 w-4 mr-1" />PDF</Button>
            <Input className="col-span-2 sm:col-span-4 lg:col-span-2 h-11" placeholder="No. WA owner (opsional)" inputMode="tel" value={wa} onChange={(e) => setWa(e.target.value)} />
          </div>}
          <nav className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-1 gap-2">
            {TABS.map((t) => (
              <Button variant="outline" key={t.id} onClick={() => setTab(t.id)} aria-pressed={tab === t.id}
                className={cn('min-w-0 w-full flex items-center gap-2 lg:gap-3 rounded-xl px-3 lg:px-4 h-12 text-[13px] lg:text-sm font-semibold justify-start text-left leading-tight transition border',
                  t.id === 'history' && 'col-span-2 sm:col-span-1 justify-center sm:justify-start',
                  tab === t.id ? 'bg-primary text-primary-foreground border-primary shadow' : 'bg-card hover:border-primary/40')}>
                <t.icon className="h-4 w-4 shrink-0" />
                <span className="truncate lg:hidden">{t.short}</span><span className="truncate hidden lg:inline">{t.label}</span>
              </Button>
            ))}
          </nav>
        </div>

        {/* Content */}
        <div className="min-w-0">
          {tab === 'history' ? <ShiftHistory branchId={branchId} onOpen={(s) => { setViewShift(s); setTab('recap'); }} />
            : !target ? <div className="py-16 text-center text-muted-foreground rounded-2xl border bg-card">Tidak ada shift aktif. Buka tab Riwayat Shift untuk melihat shift sebelumnya.</div>
            : !r ? <div className="py-16 text-center text-muted-foreground rounded-2xl border bg-card">Menghitung rekap...</div>
            : <>
              {tab === 'recap' && <div className="space-y-3">
                <h2 className="text-lg font-bold">Rekapitulasi Penjualan</h2>
                <Panel>
                  <Line l="Penjualan Kotor" v={rp(r.gross)} />
                  <Line l="Total Diskon" v={`-${rp(r.discount)}`} tone="neg" />
                  <Line l="Penjualan Bersih" v={rp(r.gross - r.discount)} strong />
                  <Line l="Service Charge" v={rp(r.service)} />
                  <Line l="Pajak (PB1)" v={rp(r.tax)} />
                  <Line l="Grand Total" v={rp(r.net)} strong />
                </Panel>
                <Panel>
                  <Line l="Jumlah Transaksi" v={String(r.tx_count)} />
                  <Line l="Rata-rata / Transaksi" v={rp(r.tx_count ? r.net / r.tx_count : 0)} />
                  <Line l="Item Terjual" v={String((r.products || []).reduce((s, p) => s + p.qty, 0))} />
                  <Line l="Transaksi Dibatalkan (Void)" v={String(r.void_count)} />
                </Panel>
              </div>}

              {tab === 'payment' && <div>
                <h2 className="text-lg font-bold mb-3">Penjualan Berdasarkan Metode Pembayaran</h2>
                <Panel>
                  <div className={cn(COLS, 'px-3 sm:px-5 py-3 text-xs font-bold uppercase text-muted-foreground border-b')}><span>Metode</span><span className="text-right">Trx</span><span className="text-right">Nominal</span></div>
                  {r.payments.length ? r.payments.map((p) => (
                    <div key={p.method} className={cn(COLS, 'items-center px-3 sm:px-5 py-3.5 border-b last:border-b-0 text-[15px]')}><span className="min-w-0 break-words">{lbl(p.method, METHOD)}</span><span className="text-right tabular-nums">{p.count}</span><span className="text-right font-semibold tabular-nums">{rp(p.amount)}</span></div>
                  )) : <div className="p-5 text-muted-foreground">Belum ada pembayaran</div>}
                </Panel>
                <TotalBar cells={['TOTAL', String(r.payments.reduce((s, p) => s + p.count, 0)), rp(r.payments.reduce((s, p) => s + p.amount, 0))]} />
              </div>}

              {tab === 'detail' && <div>
                <h2 className="text-lg font-bold mb-3">Rincian Penjualan</h2>
                <Panel>
                  <div className={cn(COLS, 'px-3 sm:px-5 py-3 text-xs font-bold uppercase text-muted-foreground border-b')}><span>Menu</span><span className="text-right">Qty</span><span className="text-right">Subtotal</span></div>
                  {(r.products || []).slice().sort((a, b) => a.name.localeCompare(b.name)).map((p, i) => (
                    <div key={p.name} className={cn(COLS, 'items-center px-3 sm:px-5 py-3 border-b last:border-b-0 text-[15px]', i % 2 === 0 && 'bg-primary/[0.03]')}><span className="min-w-0 break-words">{p.name}</span><span className="text-right tabular-nums">{p.qty}</span><span className="text-right font-semibold tabular-nums">{rp(p.amount)}</span></div>
                  ))}
                  {!(r.products || []).length && <div className="p-5 text-muted-foreground">Belum ada penjualan</div>}
                </Panel>
                <TotalBar cells={['TOTAL', `${(r.products || []).reduce((s, p) => s + p.qty, 0)} item`, rp((r.products || []).reduce((s, p) => s + p.amount, 0))]} />
              </div>}

              {tab === 'menu' && <div className="space-y-3">
                <h2 className="text-lg font-bold">Penjualan Berdasarkan Brand & Menu</h2>
                {brands.length ? brands.map(([brand, items]) => {
                  const cats: Record<string, typeof items> = {};
                  items.forEach((p) => { (cats[p.category || 'Lainnya'] ??= []).push(p); });
                  return (
                    <Panel key={brand}>
                      <div className={cn(COLS, 'px-3 sm:px-5 py-3 bg-primary/10 font-bold')}><span className="min-w-0 break-words">{brand}</span><span className="text-right text-xs uppercase self-center">Qty</span><span className="text-right text-xs uppercase self-center">Subtotal</span></div>
                      {Object.entries(cats).map(([cat, ps]) => (
                        <div key={cat} className="px-3 sm:px-5 py-2">
                          <div className="text-xs font-bold uppercase tracking-wide text-muted-foreground py-1">{cat}</div>
                          {ps.map((p) => <div key={p.name} className={cn(COLS, 'items-center py-1.5 text-[15px]')}><span className="min-w-0 flex items-center gap-2"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" /><span className="min-w-0 break-words">{p.name}</span></span><span className="text-right tabular-nums">{p.qty}</span><span className="text-right tabular-nums">{rp(p.amount)}</span></div>)}
                        </div>
                      ))}
                      <div className={cn(COLS, 'px-3 sm:px-5 py-3 border-t font-bold text-primary')}><span className="min-w-0 break-words">TOTAL {brand}</span><span className="text-right tabular-nums">{items.reduce((s, p) => s + p.qty, 0)}</span><span className="text-right tabular-nums">{rp(items.reduce((s, p) => s + p.amount, 0))}</span></div>
                    </Panel>
                  );
                }) : <Panel><div className="p-5 text-muted-foreground">Belum ada penjualan</div></Panel>}
              </div>}

              {tab === 'type' && <div>
                <h2 className="text-lg font-bold mb-3">Penjualan Berdasarkan Tipe Pesanan</h2>
                <Panel>
                  {(r.order_types || []).length ? (r.order_types || []).map((t) => <Line key={t.type} l={`${lbl(t.type, TYPE)} (${t.count})`} v={rp(t.amount)} />) : <div className="p-5 text-muted-foreground">Belum ada penjualan</div>}
                </Panel>
                <TotalBar cells={['TOTAL', rp((r.order_types || []).reduce((s, t) => s + t.amount, 0))]} />
              </div>}

              {tab === 'drawer' && <div className="space-y-3">
                <h2 className="text-lg font-bold">Kas Laci</h2>
                <Panel>
                  <Line l="Total Penjualan" v={rp(r.net)} strong />
                  <Line l="• Penjualan Tunai" v={rp(cashSales)} />
                  <Line l="• Penjualan Non Tunai" v={rp(r.net - cashSales)} />
                </Panel>
                {!isZ && !viewShift && !revealed ? (
                  <div className="rounded-2xl border bg-muted/50 p-4 flex items-start gap-3 text-sm">
                    <EyeOff className="h-5 w-5 shrink-0 text-muted-foreground" />
                    <div><div className="font-bold">Blind Close (anti-fraud)</div>Hitung uang fisik di laci lalu input jumlahnya. Rincian kas laci & uang seharusnya baru muncul setelah Anda menekan "Hitung Selisih".</div>
                  </div>
                ) : (
                <Panel>
                  <Line l="Modal Awal" v={rp(r.opening_cash)} />
                  <Line l="Penjualan Tunai" v={rp(cashSales)} />
                  <Line l="Kas Masuk" v={rp(r.cash_in)} />
                  <Line l="Kas Keluar" v={`-${rp(r.cash_out)}`} tone="neg" />
                  <Line l="Uang Seharusnya di Laci" v={rp(r.expected_cash)} strong />
                  {isZ && r.closing_cash != null && <>
                    <Line l="Fisik Dihitung Kasir" v={rp(r.closing_cash)} />
                    <Line l="Selisih" v={`${(r.difference || 0) >= 0 ? '+' : ''}${rp(r.difference || 0)}`} strong tone={(r.difference || 0) < 0 ? 'neg' : 'pos'} />
                  </>}
                  {!isZ && revealed && <>
                    <Line l="Fisik Dihitung Kasir" v={rp(totalCounted)} />
                    <Line l="Selisih" v={`${(diff || 0) >= 0 ? '+' : ''}${rp(diff || 0)}`} strong tone={(diff || 0) < 0 ? 'neg' : 'pos'} />
                  </>}
                </Panel>
                )}
                {!isZ && !viewShift && (
                  <div className="rounded-2xl border-2 border-destructive/30 bg-card p-4 space-y-3">
                    <div className="font-bold flex items-center gap-2"><Lock className="h-4 w-4 text-destructive" /> Tutup Shift</div>
                    <div className="space-y-3">
                      <Input type="text" inputMode="numeric" disabled={revealed} placeholder="Uang fisik di laci (Rp)" value={counted ? Number(counted).toLocaleString('id-ID') : ''} onChange={(e) => setCounted(e.target.value.replace(/\D/g, ''))} className="h-16 text-2xl font-bold text-center" />
                      {!revealed ? (
                        <Button type="button" className="h-12 text-base w-full" disabled={counted === ''} onClick={() => setRevealed(true)}>Hitung Selisih</Button>
                      ) : <>
                        <div className={cn('rounded-xl p-3 text-center text-lg font-bold', diff === 0 ? 'bg-success/10 text-success' : 'bg-destructive/10 text-destructive')}>
                          {diff === 0 ? 'Pas / Klop ✓' : `Selisih: ${(diff || 0) > 0 ? '+' : ''}${rp(diff || 0)} (${(diff || 0) < 0 ? 'kurang' : 'lebih'})`}
                        </div>
                        {diff !== 0 && <div className="space-y-2">
                          <div className="text-sm text-muted-foreground">Ada uang yang terlewat dihitung? Tambahkan di sini (mis. uang di kantong / laci kedua). Jika selisih tetap ada, wajib isi catatan alasan.</div>
                          <Input type="text" inputMode="numeric" placeholder="Tambahan uang ditemukan (Rp)" value={extra ? Number(extra).toLocaleString('id-ID') : ''} onChange={(e) => setExtra(e.target.value.replace(/\D/g, ''))} className="h-12 text-lg text-center" />
                        </div>}
                      </>}
                      {revealed && !!diff && <div className="flex flex-wrap gap-2">
                        {(diff > 0 ? DIFF_REASONS_OVER : DIFF_REASONS_SHORT).map((x) => <Button key={x} type="button" size="sm" variant={notes === x ? 'default' : 'outline'} onClick={() => setNotes(x)}>{x}</Button>)}
                      </div>}
                      <Input placeholder={diff ? 'Catatan alasan selisih (wajib)' : 'Catatan (opsional)'} value={notes} onChange={(e) => setNotes(e.target.value)} className="h-12 text-base" />
                    </div>
                    <Button variant="destructive" className="h-14 text-base w-full" disabled={busy || !revealed} onClick={close}>{busy ? 'Memproses...' : 'Tutup Shift & Cetak Z-Report'}</Button>
                  </div>
                )}
              </div>}
            </>}
        </div>
      </div>
    </div>
  );
};

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dt = (s: string) => new Date(s).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Detail Rekapitulasi: list of past shifts with opening/closing cash and variance. */
const ShiftHistory = ({ branchId, onOpen }: { branchId: string | null; onOpen: (s: any) => void }) => {
  const today = new Date();
  const [from, setFrom] = useState(ymd(new Date(today.getFullYear(), today.getMonth(), 1)));
  const [to, setTo] = useState(ymd(today));
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => {
    if (!branchId) return;
    setRows(null);
    (supabase as any).from('pos_shifts').select('*').eq('branch_id', branchId)
      .gte('opened_at', `${from}T00:00:00+07:00`).lte('opened_at', `${to}T23:59:59+07:00`)
      .order('opened_at', { ascending: false }).limit(200)
      .then(({ data }: any) => setRows(data || []));
  }, [branchId, from, to]);
  const list = (rows || []).filter((s) => !q || (s.cashier_name || '').toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-3">
      <h2 className="text-lg font-bold">Detail Rekapitulasi Shift</h2>
      <div className="flex flex-wrap gap-2">
        {([['Hari Ini', 0], ['Kemarin', 1], ['Bulan Ini', -1]] as const).map(([l, n]) => (
          <Button key={l} variant="outline" size="sm" className="rounded-xl" onClick={() => {
            const d = new Date();
            if (n === -1) { setFrom(ymd(new Date(d.getFullYear(), d.getMonth(), 1))); setTo(ymd(d)); }
            else { d.setDate(d.getDate() - n); setFrom(ymd(d)); setTo(ymd(d)); }
          }}>{l}</Button>
        ))}
        <span className="basis-full sm:basis-auto text-xs text-muted-foreground self-center">Ketuk shift untuk melihat rekap lengkap, termasuk rincian menu per brand.</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-[auto_auto_1fr] gap-2">
        <Input type="date" aria-label="Dari tanggal" value={from} onChange={(e) => setFrom(e.target.value)} className="h-11 rounded-xl min-w-0" />
        <Input type="date" aria-label="Sampai tanggal" value={to} onChange={(e) => setTo(e.target.value)} className="h-11 rounded-xl min-w-0" />
        <div className="relative col-span-2 sm:col-span-1"><Search className="h-4 w-4 absolute left-3 top-3.5 text-muted-foreground" /><Input placeholder="Cari nama kasir" value={q} onChange={(e) => setQ(e.target.value)} className="h-11 rounded-xl pl-9" /></div>
      </div>
      <div className="2xl:hidden grid gap-2 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        {list.map((s) => {
          const open = !s.closed_at;
          const d = Number(s.cash_difference || 0);
          const cells: [string, string, string?][] = open
            ? [['Kas Awal', rp(s.opening_cash)]]
            : [['Kas Awal', rp(s.opening_cash)], ['Penjualan', rp(s.total_sales)], ['Kas Seharusnya', rp(s.expected_cash || 0)], ['Kas Akhir', rp(s.closing_cash || 0)]];
          return (
            <Button variant="outline" key={s.id} type="button" onClick={() => onOpen(s)} className="block h-auto w-full min-w-0 whitespace-normal text-left text-base font-normal rounded-2xl border bg-card p-3 transition active:bg-primary/5 hover:border-primary/40">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-primary">{dt(s.opened_at)}</div>
                  <div className="text-sm text-muted-foreground truncate">Kasir: {s.cashier_name || '-'}</div>
                </div>
                <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
              </div>
              <div className="mt-1 text-sm">{open ? <span className="font-semibold text-warning">Sedang berlangsung</span> : <span className="text-muted-foreground">Tutup {dt(s.closed_at)}</span>}</div>
              <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 border-t pt-2">
                {cells.map(([l, v]) => <div key={l} className="min-w-0"><div className="text-xs text-muted-foreground">{l}</div><div className="font-semibold tabular-nums">{v}</div></div>)}
              </div>
              {!open && <div className={cn('mt-2 flex justify-between gap-3 rounded-xl px-3 py-2 text-sm font-bold tabular-nums', d < 0 ? 'bg-destructive/10 text-destructive' : d > 0 ? 'bg-success/10 text-success' : 'bg-muted')}><span>Selisih</span><span>{d > 0 ? '+' : ''}{rp(d)}</span></div>}
              {s.notes && <div className="mt-2 text-xs text-muted-foreground break-words">Catatan: {s.notes}</div>}
            </Button>
          );
        })}
      </div>
      {rows === null ? <div className="2xl:hidden p-5 text-muted-foreground rounded-2xl border bg-card">Memuat...</div> : !list.length && <div className="2xl:hidden p-5 text-muted-foreground rounded-2xl border bg-card">Tidak ada shift di rentang ini</div>}
      <div className="hidden 2xl:block">
      <Panel>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs uppercase text-muted-foreground"><tr className="border-b">
              {['Shift Awal', 'Kasir', 'Kas Awal', 'Shift Akhir', 'Penjualan', 'Kas Seharusnya', 'Kas Akhir', 'Selisih', 'Catatan', ''].map((h) => <th key={h} className="px-3 py-3 text-left whitespace-nowrap">{h}</th>)}
            </tr></thead>
            <tbody>
              {list.map((s, i) => {
                const open = !s.closed_at;
                const d = Number(s.cash_difference || 0);
                return (
                  <tr key={s.id} onClick={() => onOpen(s)} className={cn('border-b last:border-b-0 cursor-pointer hover:bg-primary/5', i % 2 === 0 && 'bg-primary/[0.03]')}>
                    <td className="px-3 py-3 whitespace-nowrap font-semibold text-primary">{dt(s.opened_at)}</td>
                    <td className="px-3">{s.cashier_name || '-'}</td>
                    <td className="px-3 tabular-nums">{rp(s.opening_cash)}</td>
                    <td className="px-3 whitespace-nowrap">{open ? <span className="font-semibold text-warning">Sedang berlangsung</span> : dt(s.closed_at)}</td>
                    <td className="px-3 tabular-nums">{open ? '-' : rp(s.total_sales)}</td>
                    <td className="px-3 tabular-nums">{open ? '-' : rp(s.expected_cash || 0)}</td>
                    <td className="px-3 tabular-nums">{open ? '-' : rp(s.closing_cash || 0)}</td>
                    <td className={cn('px-3 tabular-nums font-semibold', !open && d < 0 && 'text-destructive', !open && d > 0 && 'text-success')}>{open ? '-' : `${d > 0 ? '+' : ''}${rp(d)}`}</td>
                    <td className="px-3 max-w-[220px] truncate text-muted-foreground" title={s.notes || ''}>{s.notes || '-'}</td>
                    <td className="px-3"><ChevronRight className="h-4 w-4 text-muted-foreground" /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows === null ? <div className="p-5 text-muted-foreground">Memuat...</div> : !list.length && <div className="p-5 text-muted-foreground">Tidak ada shift di rentang ini</div>}
        </div>
      </Panel>
      </div>
      <p className="text-xs text-muted-foreground">Catatan: shift yang ditutup sebelum perbaikan ini mungkin menyimpan selisih kas yang keliru; buka detailnya untuk melihat hitungan yang sudah diperbaiki.</p>
    </div>
  );
};
