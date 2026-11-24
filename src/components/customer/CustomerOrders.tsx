import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import {
  Clock, Package, CheckCircle2, XCircle, MapPin, RefreshCw, Phone, ChevronRight,
  Store, Bike, Receipt, Navigation,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { artworkFor, cxArt, formatRupiah, onArtError } from '@/lib/customer-art';
import { describeCustomizations } from '@/lib/customer-pricing';
import { normalizeImageUrl } from '@/lib/image-url';
import { cn } from '@/lib/utils';
import CustomerOrderTracking from './CustomerOrderTracking';
import { PaymentProof } from './PaymentProof';
import CustomerPickupTracking from './CustomerPickupTracking';
import CustomerCourierTracking from './CustomerCourierTracking';
import { Button } from '@/components/ui/button';
import { appOrderNumber, preserveUnchangedOrders } from '@/lib/order-reference';

export interface ReorderItem {
  product_id: string;
  quantity: number;
  custom_options: any;
}

interface CustomerOrdersProps {
  customerUser: any;
  onReorder?: (items: ReorderItem[]) => void;
}

interface OrderItem {
  id: string;
  product_id: string;
  quantity: number;
  price: number;
  custom_options: any;
  product: { name: string; image_url?: string; category?: string } | null;
}

interface Order {
  id: string;
  _ref?: string;
  status: string;
  total_price: number;
  payment_method: string;
  delivery_address: string;
  created_at: string;
  updated_at: string;
  order_type: string;
  rider_profile_id: string | null;
  latitude: number | null;
  longitude: number | null;
  scheduled_at?: string | null;
  order_items: OrderItem[];
  rider?: { id: string; full_name: string; phone: string; photo_url?: string } | null;
}

type Tone = 'wait' | 'move' | 'done' | 'stop';

const STATUS: Record<string, { label: string; tone: Tone; icon: typeof Clock }> = {
  pending: { label: 'Menunggu konfirmasi', tone: 'wait', icon: Clock },
  accepted: { label: 'Diterima rider', tone: 'move', icon: CheckCircle2 },
  confirmed: { label: 'Dikonfirmasi', tone: 'move', icon: CheckCircle2 },
  preparing: { label: 'Sedang dibuat', tone: 'move', icon: Package },
  in_progress: { label: 'Dalam perjalanan', tone: 'move', icon: Navigation },
  on_the_way: { label: 'Dalam perjalanan', tone: 'move', icon: Navigation },
  on_delivery: { label: 'Dalam pengiriman', tone: 'move', icon: Navigation },
  ready: { label: 'Siap diambil', tone: 'move', icon: Store },
  delivered: { label: 'Selesai', tone: 'done', icon: CheckCircle2 },
  completed: { label: 'Selesai', tone: 'done', icon: CheckCircle2 },
  cancelled: { label: 'Dibatalkan', tone: 'stop', icon: XCircle },
  rejected: { label: 'Ditolak', tone: 'stop', icon: XCircle },
};

const TONE_CLASS: Record<Tone, string> = {
  wait: 'bg-amber-100 text-amber-800',
  move: 'bg-zeger-soft text-zeger',
  done: 'bg-emerald-100 text-emerald-700',
  stop: 'bg-rose-100 text-rose-700',
};

const ACTIVE = ['pending', 'accepted', 'confirmed', 'preparing', 'ready', 'in_progress', 'on_the_way', 'on_delivery'];
const CLOSED = ['delivered', 'completed', 'cancelled', 'rejected'];

const PAYMENT_LABEL: Record<string, string> = {
  cash: 'Tunai', tunai: 'Tunai', qris: 'QRIS', mayar: 'Online (Mayar)', qris_manual: 'QRIS', transfer: 'Transfer bank',
  card: 'Kartu', ewallet: 'E-wallet', va: 'Virtual account', doku: 'QRIS / Bayar online',
  pay_on_arrival: 'Bayar di tempat', edc: 'EDC', debit: 'Debit', gopay: 'GoPay', ovo: 'OVO', dana: 'DANA', shopeepay: 'ShopeePay',
};

const waLink = (phone?: string | null) => {
  if (!phone) return null;
  let n = String(phone).replace(/\D/g, '');
  if (n.startsWith('0')) n = `62${n.slice(1)}`;
  else if (!n.startsWith('62')) n = `62${n}`;
  return `https://wa.me/${n}`;
};

const formatWhen = (iso: string) => {
  const d = new Date(iso);
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short',
    hour: '2-digit', minute: '2-digit',
  }).format(d).replace('.', ':');
};

export function CustomerOrders({ customerUser, onReorder }: CustomerOrdersProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'active' | 'history'>('active');
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();

  const owner = useRef(customerUser?.id);
  owner.current = customerUser?.id;
  const fetchOrders = useCallback(async () => {
    const ownerId = customerUser?.id;
    if (!ownerId) return;
    try {
      let data: any[] = [];
      for (let offset = 0; ; offset += 1000) {
      const { data: page, error } = await supabase
        .from('customer_orders')
        .select(`
          *,
          order_items:customer_order_items(
            *,
            product:products(name, image_url, category)
          ),
          rider:profiles!rider_profile_id(id, full_name, phone, photo_url)
        `)
        .eq('user_id', ownerId)
        .order('created_at', { ascending: false }).range(offset, offset + 999);

      if (error) throw error;
      data.push(...(page || []));
      if (!page || page.length < 1000) break;
      }
      for (let offset = 0; offset < data.length; offset += 200) {
        const { data: refs, error: refError } = await supabase.rpc('order_transaction_references', { _orders: data.slice(offset, offset + 200).map(o => o.id) });
        if (refError) throw refError;
        const byId = new Map((refs || []).map(r => [r.order_id, r.transaction_number]));
        data.slice(offset, offset + 200).forEach(o => { o._ref = byId.get(o.id) || appOrderNumber(o); });
      }
      // In-store cashier purchases linked to this member (Dine In / Take Away)
      let store: any[] = [];
      for (let offset = 0; ; offset += 1000) {
        const { data: page, error: storeError } = await supabase.rpc('customer_store_purchases').range(offset, offset + 999);
        if (storeError) throw storeError;
        store.push(...(page || []));
        if (!page || page.length < 1000) break;
      }
      if (owner.current !== ownerId) return;
      const storeRows = ((store || []) as any[]).map((t) => ({
        id: t.id, _store: true, _ref: t.transaction_number, _branch: t.branch_name, status: 'completed',
        total_price: Number(t.total || 0), payment_method: t.payment_method, delivery_address: '',
        created_at: t.created_at, updated_at: t.created_at, order_type: t.order_type, rider_profile_id: null,
        latitude: null, longitude: null,
        order_items: (t.items || []).map((i: any, k: number) => ({
          id: `${t.id}-${k}`, product_id: i.product_id || '', quantity: Number(i.qty || 1), price: Number(i.price || 0),
          custom_options: null, product: { name: i.name + (i.notes ? ` (${i.notes})` : '') },
        })),
      }));
      const next = [...data, ...storeRows].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))) as Order[];
      setOrders(previous => preserveUnchangedOrders(previous, next));
    } catch (error) {
      console.error('Error fetching orders:', error);
    } finally {
      if (owner.current === ownerId) setLoading(false);
    }
  }, [customerUser?.id]);

  useEffect(() => {
    if (!customerUser?.id) return;
    setLoading(true);
    setOrders([]);
    fetchOrders();

    const channel = supabase
      .channel(`customer-orders-${customerUser.id}-${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'customer_orders', filter: `user_id=eq.${customerUser.id}` },
        (payload) => {
          const updated: any = payload.new;
          if (updated?.status === 'delivered' || updated?.status === 'completed') {
            new Audio('/sounds/zeger-notification.mp3').play().catch(() => {});
            toast({ title: 'Pesanan selesai', description: 'Selamat menikmati Zeger kamu!', duration: 5000 });
          }
          fetchOrders();
        },
      )
      .subscribe();

    const timer = setInterval(fetchOrders, 5000);
    return () => { clearInterval(timer); supabase.removeChannel(channel); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerUser?.id, fetchOrders]);

  const activeOrders = useMemo(() => orders.filter(o => ACTIVE.includes(o.status)), [orders]);
  const pastOrders = useMemo(() => orders.filter(o => CLOSED.includes(o.status)), [orders]);

  const contactRider = useCallback((rider: any) => {
    const link = waLink(rider?.phone);
    if (!link) {
      toast({ title: 'Nomor tidak tersedia', description: 'Nomor rider belum terdaftar.', variant: 'destructive' });
      return;
    }
    window.open(link, '_blank');
  }, [toast]);

  const cancelOrder = useCallback(async (id: string) => {
    if (!confirm('Batalkan pesanan ini?')) return;
    const { error } = await (supabase as any).rpc('customer_cancel_order', { _order: id });
    if (error) { toast({ title: 'Gagal membatalkan', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Pesanan dibatalkan' });
    fetchOrders();
  }, [toast, fetchOrders]);

  const handleReorder = useCallback((order: Order) => {
    const items = (order.order_items || [])
      .filter(i => i.product_id)
      .map(i => ({ product_id: i.product_id, quantity: i.quantity || 1, custom_options: i.custom_options }));
    if (!items.length) {
      toast({ title: 'Tidak bisa diulang', description: 'Menu pesanan ini sudah tidak tersedia.', variant: 'destructive' });
      return;
    }
    if (onReorder) onReorder(items);
    else toast({ title: 'Segera hadir', description: 'Fitur pesan lagi sedang disiapkan.' });
  }, [onReorder, toast]);
  const navigateOrder = useCallback((params: Record<string, string>) => setSearchParams(params), [setSearchParams]);

  /* ---------------- tracking deep-link ---------------- */
  const currentTab = searchParams.get('tab');
  const trackingOrderId = searchParams.get('orderId');

  if (currentTab === 'tracking' && trackingOrderId && !loading) {
    const t = orders.find(o => o.id === trackingOrderId);
    if (t?.order_type === 'outlet_pickup') return <CustomerPickupTracking orderId={t.id} onBack={() => setSearchParams({ tab: 'orders' })} />;
    if (t?.order_type === 'outlet_delivery') return <CustomerCourierTracking orderId={t.id} onBack={() => setSearchParams({ tab: 'orders' })} onCompleted={() => { setSearchParams({ tab: 'orders' }); fetchOrders(); }} />;
    if (t && t.rider && t.latitude && t.longitude) {
      return (
        <CustomerOrderTracking
          orderId={t.id}
          rider={{ id: t.rider.id, full_name: t.rider.full_name, phone: t.rider.phone, photo_url: t.rider.photo_url }}
          customerLat={t.latitude}
          customerLng={t.longitude}
          deliveryAddress={t.delivery_address}
          onBack={() => setSearchParams({ tab: 'orders' })}
          onCompleted={() => { setSearchParams({ tab: 'orders' }); fetchOrders(); }}
        />
      );
    }
  }

  const list = tab === 'active' ? activeOrders : pastOrders;

  return (
    <div className="mx-auto min-h-screen max-w-md bg-[hsl(var(--cx-canvas))] pb-28">
      <header className="sticky top-0 z-20 cx-bar px-5 pb-3 pt-5">
        <h1 className="cx-display text-xl font-extrabold">Pesanan Saya</h1>
        <p className="mt-0.5 text-xs text-muted-foreground">Pantau pesanan berjalan dan riwayat belanjamu</p>

        <div className="cx-seg mt-3 grid grid-cols-2 gap-1">
          <button className="cx-seg-item py-2 text-xs" data-active={tab === 'active'} onClick={() => setTab('active')}>
            Aktif {activeOrders.length > 0 && `(${activeOrders.length})`}
          </button>
          <button className="cx-seg-item py-2 text-xs" data-active={tab === 'history'} onClick={() => setTab('history')}>
            Riwayat {pastOrders.length > 0 && `(${pastOrders.length})`}
          </button>
        </div>
      </header>

      <div className="space-y-3 px-5 pt-4">
        {loading ? (
          [0, 1, 2].map(i => <div key={i} className="cx-shimmer h-44 rounded-[24px]" />)
        ) : list.length === 0 ? (
          <div className="cx-card flex flex-col items-center gap-3 rounded-[26px] px-6 py-10 text-center">
            <img src={tab === 'active' ? cxArt.scooter : cxArt.bag} alt="" className="cx-art cx-float h-24 w-24" />
            <p className="text-base font-extrabold">
              {tab === 'active' ? 'Belum ada pesanan berjalan' : 'Riwayat masih kosong'}
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {tab === 'active'
                ? 'Pesanan yang sedang diproses akan muncul di sini lengkap dengan posisi rider.'
                : 'Setiap pesanan selesai tersimpan di sini supaya gampang dipesan ulang.'}
            </p>
          </div>
        ) : (
          list.map(order => <OrderCard key={order.id} order={order} setSearchParams={navigateOrder} contactRider={contactRider} cancelOrder={cancelOrder} handleReorder={handleReorder} />)
        )}
      </div>
    </div>
  );
}

  /* ---------------- card ---------------- */
const OrderCard = React.memo(function OrderCard({ order, setSearchParams, contactRider, cancelOrder, handleReorder }: {
  order: Order;
  setSearchParams: (params: Record<string, string>) => void;
  contactRider: (rider: Order['rider']) => void;
  cancelOrder: (id: string) => void;
  handleReorder: (order: Order) => void;
}) {
    const meta = (order.order_type === 'outlet_pickup' && order.status === 'accepted' ? { ...STATUS.accepted, label: 'Diterima kasir' } : STATUS[order.status]) || { label: order.status, tone: 'wait' as Tone, icon: Clock };
    const StatusIcon = meta.icon;
    const wheels = order.order_type === 'on_the_wheels';
    const canTrack = wheels && order.rider_profile_id && ['accepted', 'in_progress', 'on_the_way', 'on_delivery'].includes(order.status);
    const canCallRider = wheels && !!order.rider && ACTIVE.includes(order.status);
    const closed = CLOSED.includes(order.status);
    const items = order.order_items || [];
    const store = (order as any)._store;

    return (
      <article className="cx-card cx-rise overflow-hidden rounded-[24px]">
        {/* header */}
        <div className="flex items-start gap-3 p-4 pb-3">
          <span className={cn(
            'flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl',
            wheels ? 'bg-zeger-soft text-zeger' : 'bg-emerald-50 text-emerald-600',
          )}>
            {wheels ? <Bike className="h-5 w-5" /> : <Store className="h-5 w-5" />}
          </span>

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-extrabold">
              {wheels ? 'Zeger On The Wheels' : store ? `${(order as any)._branch || 'Zeger Branch'} · ${/dine/i.test(order.order_type) ? 'Dine In' : 'Take Away'}` : 'Zeger Branch'}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {order._ref || appOrderNumber(order)} • {formatWhen(order.created_at)}
            </p>
          </div>

          <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold', TONE_CLASS[meta.tone])}>
            <StatusIcon className="h-3 w-3" />
            {meta.label}
          </span>
        </div>

        {!closed && <OrderSteps order={order} />}

        {/* items */}
        <div className="space-y-2.5 px-4">
          {items.slice(0, 3).map((item) => {
            const art = artworkFor({ name: item.product?.name, category: item.product?.category });
            const detail = describeCustomizations(item.custom_options);
            return (
              <div key={item.id} className="flex items-center gap-3">
                <div className="cx-stage flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl">
                  <img
                    src={normalizeImageUrl(item.product?.image_url) || art}
                    onError={onArtError(art)}
                    alt=""
                    className="h-10 w-10 object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{item.product?.name || 'Menu Zeger'}</p>
                  {detail && <p className="truncate text-[11px] text-muted-foreground">{detail}</p>}
                  <p className="text-[11px] text-muted-foreground">{item.quantity}× {formatRupiah(item.price)}</p>
                </div>
                <p className="cx-num shrink-0 text-sm font-bold">{formatRupiah(item.price * item.quantity)}</p>
              </div>
            );
          })}
          {items.length > 3 && (
            <p className="text-[11px] font-semibold text-muted-foreground">+{items.length - 3} menu lainnya</p>
          )}
        </div>

        {/* totals */}
        <div className="mt-3 space-y-1.5 border-t border-dashed border-[hsl(var(--cx-line))] px-4 pt-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Total</span>
            <span className="cx-num text-base font-extrabold text-zeger">{formatRupiah(order.total_price)}</span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Pembayaran</span>
            <span className="font-semibold text-foreground">
              {PAYMENT_LABEL[String(order.payment_method || '').toLowerCase()] || order.payment_method || '-'}
            </span>
          </div>
          {order.delivery_address && (
            <p className="flex items-start gap-1.5 text-[11px] leading-snug text-muted-foreground">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span className="line-clamp-2">{order.delivery_address}</span>
            </p>
          )}
        </div>

        {/* actions */}
        <div className="flex flex-wrap gap-2 p-4 pt-3">
          {order.payment_method === 'qris_manual' && <PaymentProof orderId={order.id} />}
          {!store && (
            <button
              onClick={() => setSearchParams({ tab: 'order-detail', id: order.id })}
              className="cx-btn cx-btn-ghost inline-flex h-11 flex-1 items-center justify-center gap-2 px-4 text-xs"
            >
              <Receipt className="h-4 w-4 shrink-0" /><span className="leading-none">Lihat detail</span><ChevronRight className="h-4 w-4 shrink-0" />
            </button>
          )}

          {order.order_type === 'outlet_pickup' && !closed && <Button className="w-full" onClick={() => setSearchParams({ tab: 'tracking', orderId: order.id })}><Store className="mr-2 h-4 w-4" />Pantau Pick Up</Button>}
          {order.order_type === 'outlet_delivery' && !closed && <Button className="w-full" onClick={() => setSearchParams({ tab: 'tracking', orderId: order.id })}><Navigation className="mr-2 h-4 w-4" />Lacak pengiriman</Button>}
          {canTrack && (
            <button
              onClick={() => setSearchParams({ tab: 'tracking', orderId: order.id })}
              className="cx-btn cx-btn-primary inline-flex h-11 w-full items-center justify-center gap-2 px-4 text-xs"
            >
              <Navigation className="h-4 w-4" /> Lacak rider
            </button>
          )}

          {canCallRider && (
            <button onClick={() => contactRider(order.rider)} className="cx-btn cx-btn-ghost inline-flex h-11 flex-1 items-center justify-center gap-2 px-4 text-xs">
              <Phone className="h-4 w-4" /> Hubungi rider
            </button>
          )}

          {(['pending', 'pending_payment', 'accepted'].includes(order.status) || (order.order_type === 'on_the_wheels' && ['in_progress', 'arrived'].includes(order.status))) && (
            <button onClick={() => cancelOrder(order.id)} className="cx-btn cx-btn-ghost inline-flex h-11 w-full items-center justify-center gap-2 px-4 text-xs text-destructive">
              <XCircle className="h-4 w-4" /> Batalkan pesanan
            </button>
          )}

          {closed && !store && !['cancelled', 'rejected'].includes(order.status) && (
            <button onClick={() => handleReorder(order)} className="cx-btn cx-btn-primary inline-flex h-11 flex-1 items-center justify-center gap-2 px-4 text-xs">
              <RefreshCw className="h-4 w-4 shrink-0" /><span className="leading-none">Pesan lagi</span>
            </button>
          )}
        </div>
      </article>
    );
});

/* International-style order tracker: Placed -> Confirmed -> On the way -> Delivered */
function OrderSteps({ order }: { order: Order }) {
  const wheels = order.order_type === 'on_the_wheels';
  const rank = ({ pending: 0, pending_payment: 0, accepted: 1, confirmed: 1, preparing: 1, ready: 2, in_progress: 2, on_the_way: 2, on_delivery: 2, arrived: 2, delivered: 3, completed: 3 } as Record<string, number>)[order.status] ?? 0;
  const steps = wheels
    ? [['Pesanan dibuat', Receipt], ['Dikonfirmasi rider', CheckCircle2], ['Rider menuju lokasimu', Bike], ['Pesanan diterima', Package]]
    : [['Pesanan dibuat', Receipt], ['Dikonfirmasi kasir', CheckCircle2], ['Siap diambil', Store], ['Selesai', Package]];
  const etaIso = (order as any).estimated_arrival as string | null;
  const eta = etaIso ? new Date(etaIso) : null;
  const t = (d: Date) => new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' }).format(d).replace('.', ':');
  return (
    <div className="mx-4 mb-3 rounded-2xl bg-[hsl(var(--cx-rail))] p-3">
      <div className="mb-2 flex items-center justify-between text-[11px]">
        <span className="font-bold">{eta && rank >= 2 ? 'Estimasi tiba' : order.scheduled_at ? 'Jadwal tiba' : 'Estimasi tiba'}</span>
        <span className="cx-num font-extrabold text-zeger">{eta && rank >= 2 ? `${t(eta)} - ${t(new Date(eta.getTime() + 5 * 60000))}` : order.scheduled_at ? formatWhen(order.scheduled_at) : rank >= 2 ? 'Menghitung...' : 'Muncul saat rider berangkat'}</span>
      </div>
      <ol>
        {steps.map(([label, Icon]: any, i) => {
          const done = i <= rank; const active = i === rank;
          return (
            <li key={label} className="relative flex gap-3 pb-3 last:pb-0">
              {i < steps.length - 1 && <span className={cn('absolute left-[11px] top-6 h-[calc(100%-18px)] w-0.5', i < rank ? 'bg-zeger' : 'bg-[hsl(var(--cx-line))]')} />}
              <span className={cn('z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full', done ? 'bg-zeger text-primary-foreground' : 'bg-card text-muted-foreground', active && 'animate-pulse ring-4 ring-zeger/20')}>
                {done ? <CheckCircle2 className="h-3.5 w-3.5" /> : <span className="h-2 w-2 rounded-full bg-current" />}
              </span>
              <span className={cn('flex-1 pt-0.5 text-xs', done ? 'font-bold' : 'text-muted-foreground')}>{label}{i === 0 && <span className="block text-[10px] font-normal text-muted-foreground">{formatWhen(order.created_at)}</span>}</span>
              <Icon className={cn('h-4 w-4', done ? 'text-zeger' : 'text-muted-foreground')} />
            </li>
          );
        })}
      </ol>
    </div>
  );
}
