import { useCallback, useEffect, useRef, useState } from 'react';
import { Smartphone, Check, ChefHat, PackageCheck, X, Loader2, RefreshCw, Eye, Truck, Receipt, Sticker } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { unlockAudio } from '@/lib/audio';
import { playRiderJingle } from '@/hooks/useRiderRequestAlerts';
import { describeCustomizations } from '@/lib/customer-pricing';
import { printStickersOnly, printReceipt, printKitchen, loadPrintSettings, type PrintSettings } from '@/lib/pos-printing';
import { appOrderAutoPrint, appOrderItems, appOrderReceipt, autoPrintedFlags, markAutoPrinted } from '@/lib/pos-app-order-print';
import { unseenPendingOrders } from '@/lib/pos-app-order-alerts';
import { PaymentProof } from '@/components/customer/PaymentProof';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { canAdvanceAppOrder } from '@/lib/customer-order-flow';
import { appOrderNumber } from '@/lib/order-reference';
import { useNavigate } from 'react-router-dom';
import { CourierDeliveryPanel } from './CourierDeliveryPanel';

/** Zeger App pick-up/delivery orders for this branch: alarm on new paid order, accept → stickers, ready → customer notified. */
interface AppOrder {
  _ref?: string;
  id: string; status: string; order_type: string; total_price: number; payment_method: string;
  created_at: string; customer_name: string | null; customer_phone: string | null;
  items: { product_id: string; name: string; category: string | null; qty: number; price: number; options: any }[];
}
const rp = (n: number) => `Rp${Math.round(Number(n) || 0).toLocaleString('id-ID')}`;
const STEP: Record<string, { label: string; next?: string; action?: string }> = {
  pending: { label: 'Baru masuk', next: 'preparing', action: 'Terima & Cetak Stiker' },
  accepted: { label: 'Diterima', next: 'preparing', action: 'Terima & Cetak Stiker' },
  preparing: { label: 'Sedang dibuat', next: 'ready', action: 'Tandai Siap' },
  ready: { label: 'Siap diambil', next: 'completed', action: 'Selesai (masuk riwayat)' },
};

export const POSAppOrders = ({ branchId, printSettings }: { branchId: string | null; printSettings: PrintSettings }) => {
  const navigate = useNavigate();
  const [courierId, setCourierId] = useState<string | null>(null);
  const [branches, setBranches] = useState<{ id: string; name: string }[]>([]);
  const [chosenBranch, setChosenBranch] = useState<string>('');
  const effectiveBranch = branchId || chosenBranch;
  const [loadError, setLoadError] = useState<string | null>(null);
  const requestVersion = useRef(0);
  const branchesRef = useRef<{ id: string; name: string }[]>([]);
  useEffect(() => {
    let cancelled = false;
    supabase.rpc('pos_app_order_branches').then(({ data, error }) => {
      if (cancelled) return;
      if (error) { setLoadError(error.message); return; }
      const list = data || [];
      setBranches(list);
      branchesRef.current = list;
      if (!branchId) setChosenBranch(list.find(b => b.id === sessionStorage.getItem('pos_view_branch'))?.id || (list.length === 1 ? list[0].id : ''));
    });
    return () => { cancelled = true; };
  }, [branchId]);
  const [orders, setOrders] = useState<AppOrder[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [proofId, setProofId] = useState<string | null>(null);
  const seen = useRef(new Set<string>());
  const seenBranch = useRef(effectiveBranch);

  const settingsFor = async (branch: string) => (branchId ? printSettings : await loadPrintSettings(branch));
  const kitchenOf = (o: AppOrder) => ({
    ref: o._ref || appOrderNumber(o), order_type: 'zeger_app', created_at: o.created_at, customer_name: o.customer_name,
    items: appOrderItems(o, describeCustomizations),
  });
  const printJob = async (o: AppOrder, role: 'receipt' | 'kitchen' | 'sticker', settings: PrintSettings, branch: string) => {
    if (role === 'receipt') return printReceipt(settings, appOrderReceipt(o, o._ref || appOrderNumber(o), branchesRef.current.find(b => b.id === branch)?.name || 'Zeger', describeCustomizations), false);
    if (role === 'kitchen') return printKitchen(settings, kitchenOf(o), false, ['kitchen']);
    return printStickersOnly(settings, kitchenOf(o));
  };
  const ROLE_LABEL = { receipt: 'Struk', kitchen: 'Tiket dapur', sticker: 'Stiker' } as const;
  const printManual = async (o: AppOrder, role: 'receipt' | 'kitchen' | 'sticker') => {
    try { await printJob(o, role, await settingsFor(effectiveBranch), effectiveBranch); toast.success(`${ROLE_LABEL[role]} dikirim ke printer`); }
    catch (e) { console.error(e); toast.error(`${ROLE_LABEL[role]} gagal dicetak, cek printer`); }
  };
  // New order arrived: print whatever the branch switched on, once per order on this device.
  const autoPrint = useCallback(async (fresh: AppOrder[], branch: string) => {
    const settings = await loadPrintSettings(branch);
    const cfg = appOrderAutoPrint(settings);
    if (!cfg.receipt && !cfg.kitchen && !cfg.sticker) return;
    for (const o of fresh) {
      if (autoPrintedFlags(localStorage, branch, o.id) !== null) continue;
      markAutoPrinted(localStorage, branch, o.id, cfg);
      for (const role of ['receipt', 'kitchen', 'sticker'] as const) {
        if (!cfg[role]) continue;
        try { await printJob(o, role, settings, branch); }
        catch (e) { console.error(e); toast.error(`${ROLE_LABEL[role]} pesanan ${o.customer_name || 'aplikasi'} gagal dicetak otomatis. Cetak manual dari daftar pesanan.`); }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const stickerDone = (o: AppOrder) => !!effectiveBranch && (autoPrintedFlags(localStorage, effectiveBranch, o.id) || '').includes('s');

  const load = useCallback(async () => {
    if (!effectiveBranch) return;
    const version = ++requestVersion.current;
    if (seenBranch.current !== effectiveBranch) {
      seenBranch.current = effectiveBranch;
      seen.current = new Set();
    }
    const { data, error } = await supabase.rpc('pos_app_orders', { _branch: effectiveBranch });
    if (version !== requestVersion.current) return;
    if (error) { setLoadError(error.message); return; }
    setLoadError(null);
    const list = (data || []) as unknown as AppOrder[];
    if (list.length) {
      const { data: refs } = await supabase.rpc('order_transaction_references', { _orders: list.map(o => o.id) });
      if (version !== requestVersion.current) return;
      const numbers = new Map((refs || []).map(r => [r.order_id, r.transaction_number]));
      list.forEach(o => { o._ref = numbers.get(o.id) || appOrderNumber(o); });
    }
    const fresh = unseenPendingOrders(list, seen.current);
    list.forEach((o) => seen.current.add(o.id));
    if (fresh.length) {
      playRiderJingle();
      toast.success(`Pesanan Zeger App masuk: ${fresh[0].customer_name || 'Pelanggan'}`);
      setOpen(true);
      void autoPrint(fresh, effectiveBranch);
    }
    setOrders(list);
  }, [effectiveBranch, autoPrint]);

  useEffect(() => {
    setOrders([]);
    void load();
    const t = setInterval(load, 4000);
    const refresh = () => { if (!document.hidden) void load(); };
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { requestVersion.current++; clearInterval(t); window.removeEventListener('online', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, [load]);
  // Keep ringing while a new order waits to be accepted.
  const waiting = orders.filter((o) => o.status === 'pending').length;
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => playRiderJingle(), 30000);
    return () => clearInterval(t);
  }, [waiting]);

  const advance = async (o: AppOrder, status: string) => {
    if (busy || !canAdvanceAppOrder(o.status, status)) return;
    setBusy(o.id);
    const { data: changed, error } = await supabase.rpc('pos_app_order_set_status', { _order: o.id, _status: status });
    setBusy(null);
    if (error) return toast.error(error.message);
    if (changed && status === 'preparing' && !stickerDone(o)) {
      await printJob(o, 'sticker', await settingsFor(effectiveBranch), effectiveBranch)
        .catch(() => toast.error('Pesanan diterima, tetapi stiker gagal dicetak. Gunakan cetak ulang.'));
    }
    toast.success(status === 'completed' ? 'Pesanan selesai & masuk riwayat transaksi' : status === 'ready' ? 'Pelanggan diberi tahu pesanan siap' : status === 'cancelled' ? 'Pesanan dibatalkan' : 'Status diperbarui');
    load();
  };

  return (
    <>
      <Button variant="outline" onClick={() => { unlockAudio(); setOpen(true); void load(); }} title="Pesanan Zeger App" aria-label="Pesanan Zeger App"
        className={`pos-raised-control relative h-10 px-3 gap-1.5 shrink-0 rounded-xl flex items-center justify-center font-semibold ${waiting ? 'text-destructive' : ''}`}>
        <Smartphone className={`h-5 w-5 ${waiting ? 'animate-bounce' : ''}`} /><span className="hidden sm:inline">Zeger App</span>
        {(orders.length > 0 || loadError || !effectiveBranch) && <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-destructive text-destructive-foreground text-[11px] font-bold flex items-center justify-center">{loadError || !effectiveBranch ? '!' : orders.length}</span>}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="h-[85dvh] w-[92vw] max-w-[80vw] overflow-y-auto">
          <DialogHeader><DialogTitle>Pesanan Zeger App</DialogTitle><DialogDescription>{waiting ? `${waiting} pesanan menunggu diterima` : 'Pesanan aktif cabang ini'}</DialogDescription></DialogHeader>
          {!branchId && <Select value={chosenBranch} onValueChange={id => { setChosenBranch(id); sessionStorage.setItem('pos_view_branch', id); }}><SelectTrigger aria-label="Cabang pesanan app"><SelectValue placeholder="Pilih cabang pesanan" /></SelectTrigger><SelectContent>{branches.map(b => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent></Select>}
          {effectiveBranch && <p className="text-xs font-semibold text-muted-foreground">{branches.find(b => b.id === effectiveBranch)?.name || 'Cabang kasir'} · <Button variant="ghost" size="sm" onClick={() => void load()}><RefreshCw className="mr-1 h-3 w-3" />Perbarui</Button></p>}
          <Button variant="outline" onClick={() => { if (effectiveBranch) sessionStorage.setItem('pos_view_branch', effectiveBranch); setOpen(false); navigate('/pos/transactions'); }}><Receipt className="mr-2 h-4 w-4" />Riwayat transaksi</Button>
          {loadError && <p role="alert" className="text-sm text-destructive">Pesanan belum dapat dimuat: {loadError}</p>}
          <div className="mt-4 overflow-x-auto rounded-xl border">
            {orders.length === 0 && !loadError && <p className="text-sm text-muted-foreground py-10 text-center">{effectiveBranch ? 'Belum ada pesanan aktif' : 'Pilih cabang untuk melihat pesanan'}</p>}
            {orders.length > 0 && <table className="w-full text-sm">
              <thead className="bg-muted/60 text-left text-xs text-muted-foreground"><tr>
                <th className="p-2">Jam</th><th className="p-2">Pelanggan</th><th className="p-2">Jenis</th><th className="p-2">Menu</th><th className="p-2 text-right">Total</th><th className="p-2">Bayar</th><th className="p-2">Status</th><th className="p-2">Aksi</th>
              </tr></thead>
              <tbody>
              {orders.map((o) => {
                const s = STEP[o.status] || { label: o.status };
                return (
                  <tr key={o.id} className={`border-t align-top ${o.status === 'pending' ? 'bg-destructive/5' : ''}`}>
                    <td className="p-2 whitespace-nowrap">{new Date(o.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</td>
                    <td className="p-2"><div className="font-semibold">{o.customer_name || 'Pelanggan'}</div><div className="font-mono text-xs text-muted-foreground">{o._ref || appOrderNumber(o)}</div></td>
                    <td className="p-2">{o.order_type === 'outlet_delivery' ? 'Delivery' : 'Pick Up'}</td>
                    <td className="p-2"><ul className="space-y-0.5">{o.items.map((i, k) => <li key={k}><b>{i.qty}×</b> {i.name}{describeCustomizations(i.options) && <div className="text-xs text-muted-foreground">{describeCustomizations(i.options)}</div>}</li>)}</ul></td>
                    <td className="p-2 text-right font-bold whitespace-nowrap">{rp(o.total_price)}</td>
                    <td className="p-2 whitespace-nowrap">{o.payment_method === 'qris_manual'
                      ? <Button variant="outline" size="sm" onClick={() => setProofId(o.id)}><Eye className="h-4 w-4" />Bukti</Button>
                      : <span className="text-xs">{o.payment_method === 'mayar' ? 'Lunas (Online)' : o.payment_method}</span>}</td>
                    <td className="p-2"><span className="text-xs font-semibold rounded-full bg-primary/10 text-primary px-2 py-1 whitespace-nowrap">{s.label}</span></td>
                    <td className="p-2"><div className="flex flex-wrap gap-1.5">
                      {o.order_type === 'outlet_delivery' && <Button variant="outline" size="sm" onClick={() => setCourierId(o.id)}><Truck className="mr-1 h-4 w-4" />Kurir & Pelacakan</Button>}
                      {s.next && <Button size="sm" className="h-auto min-h-9 whitespace-normal" disabled={busy !== null} onClick={() => { if (s.next) advance(o, s.next); }}>
                        {busy === o.id ? <Loader2 className="h-4 w-4 animate-spin" /> : o.status === 'preparing' ? <PackageCheck className="h-4 w-4" /> : o.status === 'ready' ? <Check className="h-4 w-4" /> : <ChefHat className="h-4 w-4" />}{s.next === 'preparing' && stickerDone(o) ? 'Terima Pesanan' : s.action}</Button>}
                      <Button variant="outline" size="icon" title="Cetak struk" aria-label="Cetak struk" onClick={() => printManual(o, 'receipt')}><Receipt className="h-4 w-4" /></Button>
                      <Button variant="outline" size="icon" title="Cetak tiket dapur" aria-label="Cetak tiket dapur" onClick={() => printManual(o, 'kitchen')}><ChefHat className="h-4 w-4" /></Button>
                      <Button variant="outline" size="icon" title="Cetak stiker" aria-label="Cetak stiker" onClick={() => printManual(o, 'sticker')}><Sticker className="h-4 w-4" /></Button>
                      {o.status === 'pending' && <Button variant="outline" size="icon" title="Tolak" onClick={() => confirm('Tolak pesanan ini?') && advance(o, 'cancelled')}><X className="h-4 w-4" /></Button>}
                    </div></td>
                  </tr>
                );
              })}
              </tbody>
            </table>}
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={!!courierId} onOpenChange={open => { if (!open) setCourierId(null); }}><DialogContent className="max-w-lg max-h-[85dvh] overflow-y-auto bg-card"><DialogHeader><DialogTitle>Pengiriman pesanan</DialogTitle><DialogDescription>Status dan pelacakan kurir Biteship</DialogDescription></DialogHeader>{courierId && <CourierDeliveryPanel orderId={courierId} />}</DialogContent></Dialog>
      <Dialog open={!!proofId} onOpenChange={(v) => !v && setProofId(null)}>
        <DialogContent className="h-[85dvh] w-[92vw] max-w-3xl overflow-y-auto">
          <DialogHeader><DialogTitle>Bukti Pembayaran</DialogTitle><DialogDescription>Cocokkan nominal dengan mutasi bank sebelum terima.</DialogDescription></DialogHeader>
          {proofId && <PaymentProof orderId={proofId} inline />}
        </DialogContent>
      </Dialog>
    </>
  );
};
