import { useOrderReference } from '@/hooks/useOrderReference';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, ChefHat, Clock, Loader2, PackageCheck, RefreshCw, Store } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { pickupStage } from '@/lib/customer-order-flow';
import { cxArt, formatRupiah } from '@/lib/customer-art';
import { describeCustomizations } from '@/lib/customer-pricing';
import { PaymentProof } from './PaymentProof';
import { toast } from 'sonner';

interface PickupOrder {
  id: string; status: string; order_type: string; total_price: number; payment_method: string;
  outlet: { name: string; address: string | null } | null;
  items: { quantity: number; custom_options: unknown; product: { name: string } | null }[];
}

export default function CustomerPickupTracking({ orderId, onBack }: { orderId: string; onBack: () => void }) {
  const reference = useOrderReference(orderId);
  const [order, setOrder] = useState<PickupOrder | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const previous = useRef<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    previous.current = null;
    setOrder(null);
    const load = async () => {
      const { data, error: failure } = await supabase.from('customer_orders')
        .select('id,status,order_type,total_price,payment_method,outlet:branches!outlet_id(name,address),items:customer_order_items(quantity,custom_options,product:products(name))')
        .eq('id', orderId).single();
      if (cancelled) return;
      setError(Boolean(failure));
      if (!data || failure) return;
      const next = data as unknown as PickupOrder;
      if (previous.current && previous.current !== next.status) {
        if (next.status === 'ready') toast.success(next.order_type === 'outlet_pickup' ? 'Pesanan siap diambil di kasir!' : 'Pesanan siap untuk pengantaran');
        if (next.status === 'preparing') toast.success('Pesanan diterima, barista sedang menyiapkan minumanmu');
      }
      previous.current = next.status;
      setOrder(next);
    };
    void load();
    const timer = setInterval(load, 5000);
    const channel = supabase.channel(`pickup-${orderId}-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'customer_orders', filter: `id=eq.${orderId}` }, () => { void load(); }).subscribe();
    return () => { cancelled = true; clearInterval(timer); void supabase.removeChannel(channel); };
  }, [orderId, retry]);

  const stage = pickupStage(order?.status || 'pending');
  const delivery = order?.order_type === 'outlet_delivery';
  const stopped = ['cancelled','rejected'].includes(order?.status || '');
  const steps = [
    { title: 'Menunggu konfirmasi kasir', detail: 'Kasir memeriksa pembayaran dan rincian pesanan.', icon: Clock },
    { title: 'Diterima & sedang dibuat', detail: 'Barista sedang menyiapkan pesananmu.', icon: ChefHat },
    { title: delivery ? 'Siap untuk pengantaran' : 'Siap diambil di kasir!', detail: delivery ? 'Menunggu penyerahan kepada pengantar.' : 'Tunjukkan nomor pesanan saat mengambil minuman.', icon: PackageCheck },
    { title: 'Pesanan selesai', detail: 'Terima kasih, selamat menikmati Zeger!', icon: Check },
  ];
  const current = steps[stage];
  return <main className="cx-app mx-auto min-h-screen max-w-md bg-background pb-8">
    <header className="cx-bar flex items-center gap-3 px-5 py-4">
      <Button variant="ghost" size="icon" onClick={onBack} aria-label="Kembali ke pesanan"><ArrowLeft className="h-5 w-5" /></Button>
      <h1 className="text-base font-bold">{delivery ? 'Status Pesanan' : 'Pick Up'}</h1>
      <Button className="ml-auto" variant="ghost" size="icon" aria-label="Perbarui status" onClick={() => setRetry(n => n + 1)}><RefreshCw className="h-4 w-4" /></Button>
    </header>
    {error && <div role="alert" className="px-5 py-3 text-sm text-destructive">Status belum dapat diperbarui. <Button variant="link" onClick={() => setRetry(n => n + 1)}>Coba lagi</Button></div>}
    {!order && !error && <div className="flex justify-center py-20"><Loader2 className="h-7 w-7 animate-spin" /></div>}
    {order && <div className="space-y-6 px-5 pt-5">
      <section className="space-y-3 text-center" aria-live="polite">
        <img src={cxArt.bag} alt="" className="mx-auto h-28 w-28 object-contain" />
        <p className="text-xs font-semibold text-muted-foreground">NOMOR PESANAN</p>
        <p className="cx-num break-all text-2xl font-extrabold text-primary">{reference || '…'}</p>
        <h2 className="text-xl font-bold">{stopped ? 'Pesanan dibatalkan' : current.title}</h2>
        <p className="text-sm text-muted-foreground">{stopped ? 'Hubungi outlet untuk bantuan pembayaran.' : current.detail}</p>
      </section>
      {!stopped && <ol className="space-y-4 border-y py-5">{steps.map((step, i) => <li key={step.title} className="flex items-center gap-3">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${i <= stage ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}><step.icon className="h-4 w-4" /></span>
        <span className={`text-sm ${i === stage ? 'font-bold text-primary' : 'text-muted-foreground'}`}>{step.title}</span>
        {i < stage && <Check className="ml-auto h-4 w-4 text-primary" />}
      </li>)}</ol>}
      <section className="space-y-2">
        <h2 className="flex items-center gap-2 text-sm font-bold"><Store className="h-4 w-4" />{order.outlet?.name || 'Outlet Zeger'}</h2>
        <p className="text-xs text-muted-foreground">{order.outlet?.address}</p>
        <ul className="space-y-2 pt-2">{order.items.map((item,i) => <li key={i} className="text-sm"><b>{item.quantity}×</b> {item.product?.name || 'Menu Zeger'}<p className="text-xs text-muted-foreground">{describeCustomizations(item.custom_options)}</p></li>)}</ul>
        <p className="flex justify-between border-t pt-3 text-sm font-bold"><span>Total</span><span>{formatRupiah(order.total_price)}</span></p>
        {order.payment_method === 'qris_manual' && <PaymentProof orderId={order.id} />}
      </section>
      <Button variant="outline" className="w-full" onClick={onBack}>Lihat semua pesanan</Button>
    </div>}
  </main>;
}