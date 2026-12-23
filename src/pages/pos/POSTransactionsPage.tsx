import { mergeAppHistory, appHistoryItems } from '@/lib/pos-app-history';
import { getOfflineSales, DATA_SYNCED_EVT } from '@/lib/pos-offline';
import { CourierDeliveryPanel } from '@/components/pos/CourierDeliveryPanel';
import { renderWaReceipt } from '@/lib/wa-receipt';
import { publicOrigin } from '@/lib/table-qr';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search, Receipt, Printer, ChefHat, Sticker, MessageCircle, FileDown, RotateCcw, Undo2,
  Loader2, X, Utensils, ShoppingBag, Bike, Store, ChevronRight, CalendarDays, User, Hash,
} from 'lucide-react';
import { toast } from 'sonner';
import { POSPageShell } from '@/components/pos/POSPageShell';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import {
  loadPrintSettings, printReceipt, printKitchen, printStickersOnly, printHtml, renderReceipt,
  type PrintSettings, type ReceiptPrint, type PrintItem,
} from '@/lib/pos-printing';

const rp = (n: number) => `Rp${Math.round(Number(n) || 0).toLocaleString('id-ID')}`;
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const PAY: Record<string, string> = { doku: 'QRIS / DOKU', voucher: 'Voucher', cash: 'Tunai', qris: 'QRIS', transfer: 'Transfer', edc: 'EDC', debit: 'Debit', card: 'Kartu', shopeepay: 'ShopeePay', gopay: 'GoPay', ovo: 'OVO', dana: 'DANA' };
const payLabel = (k?: string | null) => (k ? PAY[k] || k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '-');
const typeKind = (t: string, notes?: string) => {
  const s = (t || '').toLowerCase();
  if (s.includes('dine')) return 'dine';
  if (s.includes('zeger')) return notes?.includes('Delivery') ? 'delivery' : 'take';
  if (s.includes('take') || s.includes('pick')) return 'take';
  if (s.includes('deliv') || s.includes('food') || s.includes('grab') || s.includes('gojek') || s.includes('shopee')) return 'delivery';
  return 'other';
};
const TYPE_ICON: Record<string, any> = { dine: Utensils, take: ShoppingBag, delivery: Bike, other: Store };
const timeFmt = (iso: string) => new Date(iso).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });
const CHANNEL: Record<string, [string, string]> = {
  zeger_app: ['Zeger App', 'bg-primary text-primary-foreground'],
  dine_in: ['Dine In', 'bg-secondary text-secondary-foreground'],
  take_away: ['Take Away', 'bg-accent text-accent-foreground'],
  shopeefood: ['ShopeeFood', 'pos-badge-shopee'],
  grabfood: ['GrabFood', 'pos-badge-grab'],
  gofood: ['GoFood', 'pos-badge-gojek'],
};
const ChannelBadge = ({ t }: { t: string }) => {
  const [l, c] = CHANNEL[t] || [(t || '-').replace(/_/g, ' '), 'bg-muted text-muted-foreground'];
  return <span className={cn('text-[10px] font-bold uppercase px-2 py-0.5 rounded-full', c)}>{l}</span>;
};
const isVoid = (s: string) => s === 'void' || s === 'voided';

const Chip = ({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button onClick={onClick}
    className={cn('h-10 px-4 rounded-full text-sm font-semibold whitespace-nowrap border transition-all active:scale-95 flex items-center gap-1.5',
      active ? 'bg-primary text-primary-foreground border-primary shadow-md' : 'bg-card text-foreground/80 border-border hover:border-primary/40')}>
    {children}
  </button>
);

export default function POSTransactionsPage() {
  return (
    <POSPageShell title="Riwayat Transaksi">
      {({ branchId, branchName }) => <TxHistory branchId={branchId} branchName={branchName} />}
    </POSPageShell>
  );
}

function TxHistory({ branchId, branchName }: { branchId: string | null; branchName: string }) {
  const navigate = useNavigate();
  const [range, setRange] = useState<'today' | 'yesterday' | '7d' | 'custom'>('today');
  const [from, setFrom] = useState(ymd(new Date()));
  const [to, setTo] = useState(ymd(new Date()));
  const [txs, setTxs] = useState<any[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState('');
  const [pay, setPay] = useState('all');
  const [kind, setKind] = useState('all');
  const [sel, setSel] = useState<any | null>(null);
  const [reload, setReload] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [compact, setCompact] = useState(() => window.innerWidth < 1024);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 1023px)');
    const change = () => setCompact(media.matches);
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);

  useEffect(() => { setTxs([]); setSel(null); setCounts({}); }, [branchId]);
  useEffect(() => {
    if (!branchId) { setTxs([]); setSel(null); return; }
    let cancelled = false;
    (async () => {
      try {
      setLoading((l) => l || txs.length === 0);
      const now = new Date(); let a = from, b = to;
      if (range === 'today') a = b = ymd(now);
      if (range === 'yesterday') { const y = new Date(now); y.setDate(y.getDate() - 1); a = b = ymd(y); }
      if (range === '7d') { const y = new Date(now); y.setDate(y.getDate() - 6); a = ymd(y); b = ymd(now); }
      let rows: any[] = [];
      const args = { _branch: branchId, _from: `${a}T00:00:00+07:00`, _to: `${b}T23:59:59.999+07:00` };
      for (let i = 0; ; i += 1000) {
        const { data, error } = await supabase.rpc('pos_branch_transaction_history', { ...args, _offset: i });
        if (error) throw error;
        rows = rows.concat(data || []);
        if (!data || data.length < 1000) break;
      }
      let app: any[] = [];
      for (let i = 0; ; i += 1000) {
        const { data, error } = await supabase.rpc('pos_paid_app_history', { ...args, _offset: i });
        if (error) throw error;
        const page = Array.isArray(data) ? data : [];
        app = app.concat(page);
        if (page.length < 1000) break;
      }
      rows = mergeAppHistory(rows, app);
      if (cancelled) return;
      setLoadError('');
      setTxs(rows);
      const c: Record<string, number> = {};
      rows.filter((r) => r._app).forEach((r) => { c[r.id] = (r._items || []).reduce((n: number, i: any) => n + Number(i.qty || 0), 0); });

      // List counts are optional; receipt items use the branch-authorized RPC when opened.
      setCounts(c);
      } catch (error: any) {
        if (!cancelled) {
          if (!navigator.onLine) setLoadError('Sedang offline — menampilkan transaksi lokal yang belum disinkronkan.');
          else setLoadError(error?.message || 'Riwayat belum dapat dimuat');
        }
      }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [branchId, range, from, to, reload]);
  useEffect(() => { const t = setInterval(() => setReload((r) => r + 1), 15000); return () => clearInterval(t); }, []);

  useEffect(() => {
    const onQueue = () => setReload((r) => r + 1);
    window.addEventListener('pos-offline-queue-changed', onQueue);
    window.addEventListener(DATA_SYNCED_EVT, onQueue);
    return () => {
      window.removeEventListener('pos-offline-queue-changed', onQueue);
      window.removeEventListener(DATA_SYNCED_EVT, onQueue);
    };
  }, []);

  const offlineRows = useMemo(() => {
    if (!branchId) return [];
    return getOfflineSales()
      .filter((s) => s.branch_id === branchId)
      .map((s) => ({
        ...s.tx,
        id: s.id,
        created_at: s.created_at,
        status: 'paid',
        _offline: true,
        _offline_items: s.items,
        _offline_error: s.last_error,
      }));
  }, [branchId, reload, txs]);

  const combinedTxs = useMemo(() => {
    const ids = new Set(txs.map((t) => t.id));
    const uniqueOffline = offlineRows.filter((o) => !ids.has(o.id));
    return [...uniqueOffline, ...txs];
  }, [offlineRows, txs]);

  const methods = useMemo(() => Array.from(new Set(combinedTxs.flatMap((t) => [t.payment_method_1, t.payment_method_2]).filter(Boolean))), [combinedTxs]);
  const list = combinedTxs.filter((t) =>
    (pay === 'all' || t.payment_method_1 === pay || t.payment_method_2 === pay) &&
    (kind === 'all' || (kind === 'app' ? t.order_type === 'zeger_app' : typeKind(t.order_type, t.notes) === kind)) &&
    (!q || `${t.transaction_number} ${t.customer_name || ''} ${t.cashier_name || ''}`.toLowerCase().includes(q.toLowerCase())));
  const paid = list.filter((t) => !isVoid(t.status));
  const total = paid.reduce((s, t) => s + Number(t.total || 0), 0);

  const detail = sel && (
    <TxDetail key={sel.id} tx={sel} branchId={branchId} branchName={branchName} onClose={() => setSel(null)}
      onVoided={() => { setSel(null); setReload((r) => r + 1); }}
      onReorder={(items) => { sessionStorage.setItem('pos_reorder', JSON.stringify(items)); navigate('/pos'); }} />
  );

  return (
    <div className="flex gap-4 h-full min-h-0">
      <div className="flex-1 min-w-0 flex flex-col gap-3 min-h-0">
        {loadError && <p role="alert" className="text-sm text-destructive">{loadError}</p>}
        {!branchId && <p className="text-sm text-muted-foreground">Pilih cabang untuk melihat riwayat transaksi.</p>}
        {/* Summary strip */}
        <div className="grid grid-cols-3 gap-2">
          {[['Penjualan', rp(total)], ['Transaksi', String(paid.length)], ['Dibatalkan', String(list.length - paid.length)]].map(([l, v]) => (
            <div key={l} className="rounded-2xl border bg-card px-4 py-3">
              <div className="text-[11px] uppercase tracking-wide text-muted-foreground font-semibold">{l}</div>
              <div className="text-lg md:text-xl font-bold tabular-nums truncate">{v}</div>
            </div>
          ))}
        </div>

        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari no. struk, nama pelanggan, atau kasir…" className="h-12 pl-12 rounded-2xl text-base" />
          {q && <button onClick={() => setQ('')} className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-full hover:bg-muted"><X className="h-4 w-4" /></button>}
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-none items-center">
          <CalendarDays className="h-4 w-4 text-muted-foreground shrink-0" />
          {([['today', 'Hari Ini'], ['yesterday', 'Kemarin'], ['7d', '7 Hari'], ['custom', 'Pilih Tanggal']] as const).map(([k, l]) => (
            <Chip key={k} active={range === k} onClick={() => setRange(k)}>{l}</Chip>
          ))}
          {range === 'custom' && <>
            <Input type="date" className="h-10 w-auto rounded-full" value={from} onChange={(e) => setFrom(e.target.value)} />
            <Input type="date" className="h-10 w-auto rounded-full" value={to} onChange={(e) => setTo(e.target.value)} />
          </>}
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-none">
          <Chip active={pay === 'all'} onClick={() => setPay('all')}>Semua Bayar</Chip>
          {methods.map((m) => <Chip key={m} active={pay === m} onClick={() => setPay(m)}>{payLabel(m)}</Chip>)}
          <span className="w-px bg-border mx-1 shrink-0" />
          {([['all', 'Semua Tipe', Store], ['app', 'Zeger App', Store], ['dine', 'Dine-in', Utensils], ['take', 'Take Away', ShoppingBag], ['delivery', 'Delivery', Bike]] as const).map(([k, l, I]) => (
            <Chip key={k} active={kind === k} onClick={() => setKind(k)}><I className="h-4 w-4" />{l}</Chip>
          ))}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
          {loading ? <div className="py-16 grid place-items-center"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div>
            : !list.length ? (
              <div className="py-16 text-center text-muted-foreground">
                <Receipt className="h-10 w-10 mx-auto mb-2 opacity-40" />Belum ada transaksi di periode ini
              </div>
            ) : list.map((t) => {
              const K = TYPE_ICON[typeKind(t.order_type, t.notes)]; const v = isVoid(t.status); const active = sel?.id === t.id;
              return (
                <Button variant="ghost" key={t.id} onClick={() => setSel(t)}
                  className={cn('h-auto whitespace-normal w-full text-left rounded-2xl border bg-card p-3 md:p-4 flex items-center gap-3 transition-all active:scale-[0.99] hover:border-primary/40 hover:shadow-md',
                    active && 'border-primary ring-2 ring-primary/20', v && 'opacity-60')}>
                  <span className={cn('h-12 w-12 rounded-xl grid place-items-center shrink-0', v ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary')}>
                    <K className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={cn('font-bold text-base tabular-nums', v && 'line-through')}>{rp(t.total)}</span>
                      <ChannelBadge t={t.order_type} />
                      {t._offline && <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">Offline · Belum Sinkron</span>}
                      {v && <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-destructive/10 text-destructive">Dibatalkan</span>}
                    </div>
                    <div className="text-sm text-foreground/80 truncate">{payLabel(t.payment_method_1)}{t.payment_method_2 ? ` + ${payLabel(t.payment_method_2)}` : ''} · {t.customer_name || 'Pelanggan umum'}</div>
                    <div className="text-xs text-muted-foreground">{timeFmt(t.created_at)} · {counts[t.id] != null ? `${counts[t.id]} item` : t.notes || t.transaction_number}</div>
                  </div>
                  <div className="hidden sm:flex flex-col items-end gap-1 shrink-0">
                    <span className="text-[11px] font-mono px-2 py-1 rounded-lg bg-muted text-muted-foreground">{t.transaction_number}</span>
                  </div>
                  <ChevronRight className="h-5 w-5 text-muted-foreground shrink-0" />
                </Button>
              );
            })}
        </div>
      </div>

      {/* Desktop: side panel; mobile: bottom sheet */}
      <aside className={cn('hidden lg:flex w-[440px] shrink-0 rounded-2xl border bg-card overflow-hidden flex-col', !sel && 'items-center justify-center text-muted-foreground')}>
        {!compact && (sel ? detail : <div className="text-center p-8"><Receipt className="h-12 w-12 mx-auto mb-3 opacity-30" /><p className="text-sm">Pilih transaksi untuk melihat detail,<br />cetak ulang, atau kirim struk.</p></div>)}
      </aside>
      <Sheet open={!!sel && compact} onOpenChange={(o) => !o && setSel(null)}>
        <SheetContent side="bottom" className="p-0 h-[92dvh] rounded-t-3xl flex flex-col [&>button]:hidden">{detail}</SheetContent>
      </Sheet>
    </div>
  );
}

function TxDetail({ tx, branchId, branchName, onClose, onVoided, onReorder }: {
  tx: any; branchId: string | null; branchName: string; onClose: () => void; onVoided: () => void; onReorder: (items: any[]) => void;
}) {
  const [items, setItems] = useState<any[]>([]);
  const [settings, setSettings] = useState<PrintSettings | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [voidOpen, setVoidOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [voidMode, setVoidMode] = useState<'bill' | 'item'>('bill');
  const [voidQty, setVoidQty] = useState<Record<string, number>>({});
  const [phone, setPhone] = useState('');
  const v = isVoid(tx.status);

  useEffect(() => {
    if (tx._offline) setItems(tx._offline_items || []);
    else if (tx._app) setItems(appHistoryItems(tx._items || []));
    else supabase.rpc('pos_history_items', { _tx: tx.id }).then(({ data, error }) => { if (error) toast.error('Detail transaksi belum dapat dimuat'); else setItems(data || []); });
    setPhone(tx.customer_phone || '');
    loadPrintSettings(branchId).then(setSettings);
  }, [tx.id, branchId]);

  const printItems: PrintItem[] = items.filter((i) => Number(i.qty) > 0).map((i) => ({ product_id: i.product_id, is_custom: !i.product_id, product_name: i.product_name + (i.size ? ` (${i.size})` : ''), category: i.category, qty: Number(i.qty), price: Number(i.price), subtotal: Number(i.subtotal_item), notes: i.notes || undefined }));
  const receipt: ReceiptPrint = {
    transaction_number: tx.transaction_number, branch_name: branchName, kasir_name: tx.cashier_name || '-', created_at: tx.created_at,
    order_type: tx.order_type, table_number: tx.table_number, customer_name: tx.customer_name, items: printItems, queue_number: tx.queue_number ?? null,
    subtotal: Number(tx.subtotal), discount: Number(tx.discount_item || 0) + Number(tx.discount_bill || 0), service_charge: Number(tx.service_charge || 0), tax: Number(tx.tax || 0), total: Number(tx.total),
    payment_method_1: tx.payment_method_1 || 'cash', amount_1: Number(tx.amount_1 || 0), payment_method_2: tx.payment_method_2, amount_2: Number(tx.amount_2 || 0), change_amount: Number(tx.change_amount || 0),
  };
  const kitchen = { ref: tx.transaction_number, order_type: tx.order_type, table_number: tx.table_number, customer_name: tx.customer_name, created_at: tx.created_at, items: printItems, queue_number: tx.queue_number ?? null };

  const run = async (key: string, fn: () => Promise<any>, ok: string) => {
    if (!settings) return toast.error('Pengaturan printer belum dimuat');
    setBusy(key);
    try { await fn(); toast.success(ok); } catch (e: any) { toast.error(e?.message || 'Gagal'); } finally { setBusy(null); }
  };
  const text = renderWaReceipt(settings?.waTemplate, {
    outlet: branchName, nomor_struk: tx.transaction_number, tanggal: timeFmt(tx.created_at), kasir: tx.cashier_name || '', pelanggan: tx.customer_name || '',
    rincian_item: items.map((i) => `${i.qty}x ${i.product_name}${i.size ? ` (${i.size})` : ''}  ${rp(i.subtotal_item)}`).join('\n'),
    subtotal: rp(receipt.subtotal), diskon: receipt.discount ? `Diskon: -${rp(receipt.discount)}` : '', total: rp(tx.total), pembayaran: payLabel(tx.payment_method_1),
    kembalian: Number(tx.change_amount) > 0 ? `Kembalian: ${rp(Number(tx.change_amount))}` : '', link_struk: tx._app ? '' : `🧾 Struk digital: ${publicOrigin()}/r/${tx.id}`,
    nomor_hp: phone, jumlah_item: String(items.reduce((sum, item) => sum + Number(item.qty), 0)), mode_pesanan: tx.order_type,
    pajak: receipt.tax ? rp(receipt.tax) : '', biaya_layanan: receipt.service_charge ? rp(receipt.service_charge) : '',
  });
  const sendWa = () => {
    let n = phone.replace(/\D/g, ''); if (n.startsWith('0')) n = '62' + n.slice(1);
    window.open(`https://wa.me/${n}?text=${encodeURIComponent(text)}`, '_blank');
  };
  const doVoid = async () => {
    if (tx._offline || tx._app) return;
    setBusy('void');
    if (voidMode === 'item') {
      const lines = Object.entries(voidQty).filter(([, q]) => q > 0).map(([id, qty]) => ({ id, qty }));
      const { data, error } = await (supabase as any).rpc('void_pos_transaction_items', { _tx: tx.id, _lines: lines, _reason: reason });
      setBusy(null);
      if (error) return toast.error(error.message);
      toast.success(`Item dibatalkan · refund ${rp(Number(data || 0))}`); setVoidOpen(false); setVoidQty({}); onVoided();
      return;
    }
    const { error } = await (supabase as any).rpc('void_pos_transaction', { _tx: tx.id, _reason: reason });
    setBusy(null);
    if (error) return toast.error(error.message);
    toast.success('Transaksi dibatalkan'); setVoidOpen(false); onVoided();
  };
  const reorder = () => onReorder(items.map((i) => ({ product_id: i.product_id, product_code: i.product_code || '', product_name: i.product_name, category: i.category, price: Number(i.price), qty: Number(i.qty), notes: i.notes || '' })));

  const actions = [
    { k: 'receipt', l: 'Cetak Struk', I: Printer, f: () => run('receipt', async () => { if (settings) await printReceipt(settings, receipt, false); }, 'Struk dikirim ke printer') },
    { k: 'kot', l: 'Cetak Dapur', I: ChefHat, f: () => run('kot', async () => { if (settings) await printKitchen(settings, kitchen, false); }, 'Tiket dapur dicetak') },
    { k: 'sticker', l: 'Cetak Stiker', I: Sticker, f: () => run('sticker', async () => { if (settings) await printStickersOnly(settings, kitchen); }, 'Stiker dicetak') },
    { k: 'pdf', l: 'Simpan PDF', I: FileDown, f: () => run('pdf', async () => { if (settings) await printHtml(renderReceipt(receipt, settings, '80')); }, 'Pilih "Simpan sebagai PDF"') },
    { k: 'again', l: 'Pesan Lagi', I: RotateCcw, f: reorder },
  ];

  return (
    <div className="flex flex-col h-full min-h-0 w-full">
      <div className="px-5 pt-5 pb-4 border-b bg-gradient-to-b from-primary/10 to-transparent">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap gap-1.5 mb-2">
              <span className="text-[11px] font-mono px-2 py-1 rounded-lg bg-card border">{tx.transaction_number}</span>
              <span className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-primary/10 text-primary capitalize">{tx.order_type?.replace(/_/g, ' ')}</span>
              {tx.table_number && <span className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-muted">Meja {tx.table_number}</span>}
              {tx._offline && <span className="text-[11px] font-bold px-2 py-1 rounded-lg bg-amber-100 text-amber-800 border border-amber-300">OFFLINE · BELUM SINKRON</span>}
              {v && <span className="text-[11px] font-bold px-2 py-1 rounded-lg bg-destructive/10 text-destructive">DIBATALKAN</span>}
            </div>
            <div className={cn('text-3xl font-bold tabular-nums', v && 'line-through text-muted-foreground')}>{rp(tx.total)}</div>
            <div className="text-xs text-muted-foreground mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
              <span>{timeFmt(tx.created_at)}</span>
              <span className="flex items-center gap-1"><User className="h-3 w-3" />{tx.cashier_name || '-'}</span>
              {tx.customer_name && <span className="flex items-center gap-1"><Hash className="h-3 w-3" />{tx.customer_name}</span>}
            </div>
          </div>
          <button onClick={onClose} className="pos-raised-control h-9 w-9 rounded-xl grid place-items-center shrink-0"><X className="h-4 w-4" /></button>
        </div>
        {tx._offline && (
          <div className="mt-3 text-xs rounded-xl bg-amber-50 border border-amber-300 text-amber-800 px-3 py-2">
            Transaksi ini tersimpan lokal di perangkat. Saat online, tekan tombol <strong>Sinkron</strong> di atas untuk mengirim ke server.
          </div>
        )}
        {v && tx.void_reason && <div className="mt-3 text-xs rounded-xl bg-destructive/10 text-destructive px-3 py-2">Alasan: {tx.void_reason}</div>}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-5">
        {(tx.notes?.includes('Delivery') || tx._service === 'outlet_delivery') && tx.external_order_id?.startsWith('APP-') && <CourierDeliveryPanel orderId={tx.external_order_id.slice(4)} />}
        <section>
          <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground mb-2">Item ({items.reduce((s, i) => s + Number(i.qty), 0)})</h3>
          <div className="space-y-2">
            {items.map((i, idx) => (
              <div key={i.id || `${i.product_id || i.product_name}-${idx}`} className="flex gap-3 items-start">
                <span className={cn('h-9 min-w-9 px-2 rounded-lg font-bold text-sm grid place-items-center', Number(i.qty) > 0 ? 'bg-primary/10 text-primary' : 'bg-destructive/10 text-destructive line-through')}>{Number(i.qty) > 0 ? i.qty : i.void_qty}×</span>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm leading-tight">{i.product_name}</div>
                  <div className="flex flex-wrap gap-1 mt-0.5">
                    {i.size && <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-accent text-accent-foreground">{i.size}</span>}
                    <span className="text-[11px] text-muted-foreground">@ {rp(i.price)}</span>
                  </div>
                  {i.notes && <div className="text-[11px] text-muted-foreground italic mt-0.5">"{i.notes}"</div>}
                  {Number(i.void_qty) > 0 && <div className="text-[11px] font-semibold text-destructive mt-0.5">VOID {Number(i.void_qty)}× · -{rp(i.void_amount)}{i.void_reason ? ` · ${i.void_reason}` : ''}</div>}
                </div>
                <span className="font-semibold text-sm tabular-nums">{rp(i.subtotal_item)}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl bg-muted/50 p-4 space-y-1.5 text-sm">
          {[['Subtotal', rp(tx.subtotal)], receipt.discount ? ['Diskon', `-${rp(receipt.discount)}`] : null, receipt.service_charge ? ['Service', rp(receipt.service_charge)] : null, receipt.tax ? ['Pajak', rp(receipt.tax)] : null]
            .filter(Boolean).map(([l, val]: any) => <div key={l} className="flex justify-between"><span className="text-muted-foreground">{l}</span><span className="tabular-nums">{val}</span></div>)}
          {Number(tx.refund_total) > 0 && <div className="flex justify-between text-destructive"><span>Void / Refund item</span><span className="tabular-nums">-{rp(tx.refund_total)}</span></div>}
          <div className="flex justify-between font-bold text-base pt-1.5 border-t border-border"><span>Total</span><span className="tabular-nums">{rp(tx.total)}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">{payLabel(tx.payment_method_1)}</span><span className="tabular-nums">{rp(tx.amount_1)}</span></div>
          {tx.payment_method_2 && <div className="flex justify-between"><span className="text-muted-foreground">{payLabel(tx.payment_method_2)}</span><span className="tabular-nums">{rp(tx.amount_2)}</span></div>}
          {Number(tx.change_amount) > 0 && <div className="flex justify-between"><span className="text-muted-foreground">Kembali</span><span className="tabular-nums">{rp(tx.change_amount)}</span></div>}
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Kirim Struk WhatsApp</h3>
          <div className="flex gap-2">
            <Input inputMode="tel" placeholder="08xx (kosongkan untuk pilih kontak)" value={phone} onChange={(e) => setPhone(e.target.value)} className="h-12 rounded-xl" />
            <Button onClick={sendWa} className="h-12 rounded-xl px-5 gap-2"><MessageCircle className="h-4 w-4" />Kirim</Button>
          </div>
        </section>
      </div>

      <div className="border-t p-4 bg-card">
        <div className="grid grid-cols-3 gap-2">
          {actions.map(({ k, l, I, f }) => (
            <button key={k} onClick={f} disabled={!!busy || !items.length}
              className="h-[72px] rounded-2xl border bg-background flex flex-col items-center justify-center gap-1 text-xs font-semibold hover:border-primary/50 hover:bg-primary/5 active:scale-95 transition-all disabled:opacity-50">
              {busy === k ? <Loader2 className="h-5 w-5 animate-spin text-primary" /> : <I className="h-5 w-5 text-primary" />}{l}
            </button>
          ))}
          <button onClick={() => setVoidOpen(true)} disabled={tx._offline || tx._app || v || !!busy}
            className="h-[72px] rounded-2xl border border-destructive/30 bg-destructive/5 text-destructive flex flex-col items-center justify-center gap-1 text-xs font-semibold hover:bg-destructive/10 active:scale-95 transition-all disabled:opacity-40">
            <Undo2 className="h-5 w-5" />Void / Refund
          </button>
        </div>
      </div>

      <Dialog open={voidOpen} onOpenChange={setVoidOpen}>
        <DialogContent className="w-[94vw] md:w-[80vw] max-w-none max-h-[90dvh] overflow-y-auto rounded-3xl p-5 md:p-8">
          <DialogHeader>
            <DialogTitle>Void {tx.transaction_number}</DialogTitle>
            <DialogDescription>{voidMode === 'bill' ? `Seluruh nota ${rp(tx.total)} dibatalkan dan dikeluarkan dari laporan.` : 'Pilih menu & jumlah yang dibatalkan. Nota tetap berlaku untuk sisanya.'} Tercatat atas nama Anda.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2">
            <Chip active={voidMode === 'bill'} onClick={() => setVoidMode('bill')}>Void Seluruh Nota</Chip>
            <Chip active={voidMode === 'item'} onClick={() => setVoidMode('item')}>Void per Menu</Chip>
          </div>
          {voidMode === 'item' && (() => {
            const live = items.filter((i) => Number(i.qty) > 0);
            const ratio = Number(tx.subtotal) > 0 ? Number(tx.total) / Number(tx.subtotal) : 1;
            const est = live.reduce((s, i) => s + (Number(i.subtotal_item) / Number(i.qty)) * (voidQty[i.id] || 0) * ratio, 0);
            return (
              <div className="space-y-2">
                {live.map((i) => { const q = voidQty[i.id] || 0; const set = (n: number) => setVoidQty((m) => ({ ...m, [i.id]: Math.max(0, Math.min(Number(i.qty), n)) }));
                  return (
                    <div key={i.id} className={cn('flex items-center gap-3 rounded-xl border p-2', q > 0 && 'border-destructive/50 bg-destructive/5')}>
                      <div className="flex-1 min-w-0"><div className="text-sm font-semibold truncate">{i.product_name}{i.size ? ` (${i.size})` : ''}</div><div className="text-[11px] text-muted-foreground">{i.qty}× · {rp(i.subtotal_item)}</div></div>
                      <Button size="sm" variant="outline" className="h-10 w-10" onClick={() => set(q - 1)}>−</Button>
                      <span className="w-8 text-center font-bold tabular-nums">{q}</span>
                      <Button size="sm" variant="outline" className="h-10 w-10" onClick={() => set(q + 1)}>+</Button>
                      <Button size="sm" variant="ghost" className="h-10" onClick={() => set(Number(i.qty))}>Semua</Button>
                    </div>
                  ); })}
                <div className="flex justify-between text-sm font-bold text-destructive px-1"><span>Estimasi refund</span><span className="tabular-nums">{rp(Math.round(est))}</span></div>
              </div>
            );
          })()}
          <div className="flex flex-wrap gap-2">
            {['Salah input', 'Pelanggan batal', 'Pesanan double', 'Refund pelanggan', 'Menu habis', 'Komplain rasa'].map((r) => (
              <Chip key={r} active={reason === r} onClick={() => setReason(r)}>{r}</Chip>
            ))}
          </div>
          <Textarea placeholder="Alasan pembatalan (wajib)" value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={() => setVoidOpen(false)}>Batal</Button>
            <Button variant="destructive" disabled={!reason.trim() || busy === 'void' || (voidMode === 'item' && !Object.values(voidQty).some((q) => q > 0))} onClick={doVoid}>
              {busy === 'void' && <Loader2 className="h-4 w-4 animate-spin" />}{voidMode === 'item' ? 'Void Item Terpilih' : 'Void Seluruh Nota'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
