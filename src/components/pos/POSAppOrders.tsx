import { useCallback, useEffect, useRef, useState } from 'react';
import { Smartphone, Check, ChefHat, PackageCheck, X, Printer, Loader2, RefreshCw } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { playAlertBeep, unlockAudio } from '@/lib/audio';
import { describeCustomizations } from '@/lib/customer-pricing';
import { printStickersOnly, type PrintSettings } from '@/lib/pos-printing';
import { unseenPendingOrders } from '@/lib/pos-app-order-alerts';
import { PaymentProof } from '@/components/customer/PaymentProof';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { canAdvanceAppOrder } from '@/lib/customer-order-flow';

/** Zeger App pick-up/delivery orders for this branch: alarm on new paid order, accept → stickers, ready → customer notified. */
interface AppOrder {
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
  const [branches, setBranches] = useState<{ id: string; name: string }[]>([]);
  const [chosenBranch, setChosenBranch] = useState<string>('');
  const effectiveBranch = branchId || chosenBranch;
  const [loadError, setLoadError] = useState<string | null>(null);
  const requestVersion = useRef(0);
  useEffect(() => {
    let cancelled = false;
    supabase.rpc('pos_app_order_branches').then(({ data, error }) => {
      if (cancelled) return;
      if (error) { setLoadError(error.message); return; }
      const list = data || [];
      setBranches(list);
      if (!branchId && list.length === 1) setChosenBranch(list[0].id);
    });
    return () => { cancelled = true; };
  }, [branchId]);
  const [orders, setOrders] = useState<AppOrder[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const seen = useRef(new Set<string>());
  const seenBranch = useRef(effectiveBranch);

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
    const fresh = unseenPendingOrders(list, seen.current);
    list.forEach((o) => seen.current.add(o.id));
    if (fresh.length) {
      playAlertBeep({ times: 4, freq: 1000 });
      toast.success(`Pesanan Zeger App masuk: ${fresh[0].customer_name || 'Pelanggan'}`);
      setOpen(true);
    }
    setOrders(list);
  }, [effectiveBranch]);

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
    const t = setInterval(() => playAlertBeep({ times: 2, freq: 1000 }), 20000);
    return () => clearInterval(t);
  }, [waiting]);

  const printFor = async (o: AppOrder) => printStickersOnly(branchId ? printSettings : await import('@/lib/pos-printing').then(m => m.loadPrintSettings(effectiveBranch)), {
    ref: `APP-${o.id.slice(0, 8).toUpperCase()}`, order_type: 'zeger_app', created_at: o.created_at,
    customer_name: o.customer_name,
    items: o.items.map((i) => ({ product_name: i.name, qty: i.qty, category: i.category, notes: describeCustomizations(i.options) } as any)),
  }).catch((e) => { console.error(e); toast.error('Stiker gagal dicetak, cek printer'); });

  const advance = async (o: AppOrder, status: string) => {
    if (busy || !canAdvanceAppOrder(o.status, status)) return;
    setBusy(o.id);
    const { data: changed, error } = await supabase.rpc('pos_app_order_set_status', { _order: o.id, _status: status });
    setBusy(null);
    if (error) return toast.error(error.message);
    if (changed && status === 'preparing') {
      const settings = branchId ? printSettings : await import('@/lib/pos-printing').then(m => m.loadPrintSettings(effectiveBranch));
      await printStickersOnly(settings, {
        ref: `APP-${o.id.slice(0, 8).toUpperCase()}`, order_type: 'zeger_app', created_at: o.created_at,
        customer_name: o.customer_name,
        items: o.items.map(i => ({ product_name: i.name, qty: i.qty, category: i.category, notes: describeCustomizations(i.options) })),
      }).catch(() => toast.error('Pesanan diterima, tetapi stiker gagal dicetak. Gunakan cetak ulang.'));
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
          {!branchId && <Select value={chosenBranch} onValueChange={setChosenBranch}><SelectTrigger aria-label="Cabang pesanan app"><SelectValue placeholder="Pilih cabang pesanan" /></SelectTrigger><SelectContent>{branches.map(b => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent></Select>}
          {effectiveBranch && <p className="text-xs font-semibold text-muted-foreground">{branches.find(b => b.id === effectiveBranch)?.name || 'Cabang kasir'} · <Button variant="ghost" size="sm" onClick={() => void load()}><RefreshCw className="mr-1 h-3 w-3" />Perbarui</Button></p>}
          {loadError && <p role="alert" className="text-sm text-destructive">Pesanan belum dapat dimuat: {loadError}</p>}
          <div className="mt-4 space-y-3">
            {orders.length === 0 && !loadError && <p className="text-sm text-muted-foreground py-10 text-center">{effectiveBranch ? 'Belum ada pesanan aktif' : 'Pilih cabang untuk melihat pesanan'}</p>}
            {orders.map((o) => {
              const s = STEP[o.status] || { label: o.status };
              return (
                <div key={o.id} className={`rounded-2xl border p-4 grid gap-4 md:grid-cols-[1.2fr_1fr] ${o.status === 'pending' ? 'border-destructive ring-2 ring-destructive/20' : ''}`}>
                  <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold">{o.customer_name || 'Pelanggan'} <span className="font-mono text-xs text-muted-foreground">#{o.id.slice(0, 8).toUpperCase()}</span></div>
                      <div className="text-xs text-muted-foreground">{o.order_type === 'outlet_delivery' ? 'Delivery' : 'Pick Up'} · {new Date(o.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} · {o.payment_method === 'mayar' ? 'Lunas (Online)' : o.payment_method === 'qris_manual' ? 'QRIS – cek bukti' : o.payment_method}</div>
                    </div>
                    <span className="text-xs font-semibold rounded-full bg-primary/10 text-primary px-2 py-1">{s.label}</span>
                  </div>
                  {o.payment_method === 'qris_manual' && <p className="mt-2 text-xs font-semibold text-primary">Cocokkan bukti bayar dengan mutasi bank sebelum terima.</p>}
                  
                  <ul className="mt-2 space-y-1 text-sm">
                    {o.items.map((i, k) => (
                      <li key={k}><b>{i.qty}×</b> {i.name}{describeCustomizations(i.options) && <div className="text-xs text-muted-foreground pl-5">{describeCustomizations(i.options)}</div>}</li>
                    ))}
                  </ul>
                  <div className="mt-2 flex justify-between text-sm font-bold"><span>Total</span><span>{rp(o.total_price)}</span></div>
                  <div className="mt-3 flex gap-2">
                    {s.next && (
                      <Button className="h-auto min-h-10 flex-1 whitespace-normal" disabled={busy !== null} onClick={() => { if (s.next) advance(o, s.next); }}>
                        {busy === o.id ? <Loader2 className="h-4 w-4 animate-spin" /> : o.status === 'preparing' ? <PackageCheck className="h-4 w-4" /> : o.status === 'ready' ? <Check className="h-4 w-4" /> : <ChefHat className="h-4 w-4" />}
                        {s.action}
                      </Button>
                    )}
                    {o.status !== 'pending' && <Button variant="outline" size="icon" title="Cetak ulang stiker" onClick={() => printFor(o)}><Printer className="h-4 w-4" /></Button>}
                    {o.status === 'pending' && <Button variant="outline" size="icon" title="Tolak" onClick={() => confirm('Tolak pesanan ini?') && advance(o, 'cancelled')}><X className="h-4 w-4" /></Button>}
                  </div>
                  </div>
                  <div className="rounded-xl bg-muted/50 min-h-48 flex items-center justify-center overflow-hidden">
                    {o.payment_method === 'qris_manual' ? <PaymentProof orderId={o.id} inline /> : <p className="text-sm text-muted-foreground p-4 text-center">{o.payment_method === 'mayar' ? 'Lunas online — terverifikasi otomatis' : 'Tidak ada bukti bayar'}</p>}
                  </div>
                </div>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};
