import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ArrowLeft, Phone, Check, ExternalLink, Store, MapPin } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { canManuallyBookCourier, courierStep, courierStatusText, safeCourierTrackingUrl } from '@/lib/courier-tracking';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
export { courierStep } from '@/lib/courier-tracking';

interface Props { orderId: string; onBack: () => void; onCompleted: () => void }

const STEPS = [
  { key: 'prep', label: 'Pesanan disiapkan outlet' },
  { key: 'driver', label: 'Driver menuju outlet' },
  { key: 'otw', label: 'Pesanan dalam perjalanan' },
  { key: 'done', label: 'Pesanan sampai' },
];

export default function CustomerCourierTracking({ orderId, onBack, onCompleted }: Props) {
  const [order, setOrder] = useState<any>(null);
  const [outlet, setOutlet] = useState<any>(null);
  const [trackingError, setTrackingError] = useState('');
  const [retrying, setRetrying] = useState(false);
  const [confirmBooking, setConfirmBooking] = useState(false);
  const booking = useRef(false);
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const { data } = await supabase.from('customer_orders').select('*').eq('id', orderId).maybeSingle();
      if (!alive || !data) return;
      setOrder(data);
      if (data.outlet_id && !outlet) {
        const { data: b } = await supabase.from('branches').select('name, address, latitude, longitude').eq('id', data.outlet_id).maybeSingle();
        if (alive) setOutlet(b);
      }
    };
    const refresh = async () => {
      const { data, error } = await supabase.functions.invoke('courier-delivery', { body: { action: 'track', order_id: orderId } });
      if (!alive) return;
      setTrackingError(data?.error || (error ? 'Status kurir belum dapat diperbarui. Hubungi outlet jika tertunda.' : ''));
      await load();
    };
    load(); refresh();
    const t = setInterval(refresh, 20000);
    return () => { alive = false; clearInterval(t); };
  }, [orderId]);

  useEffect(() => {
    if (!el.current || !order?.latitude || map.current) return;
    map.current = L.map(el.current, { attributionControl: false }).setView([order.latitude, order.longitude], 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map.current);
    const tokens = getComputedStyle(document.documentElement);
    L.circleMarker([order.latitude, order.longitude], { radius: 9, color: `hsl(${tokens.getPropertyValue('--card')})`, weight: 4, fillColor: `hsl(${tokens.getPropertyValue('--primary')})`, fillOpacity: 1 })
      .addTo(map.current).bindTooltip('Lokasi kamu', { permanent: true, direction: 'top' });
    return () => { map.current?.remove(); map.current = null; };
  }, [order?.latitude]);

  const step = courierStep(order?.courier_status);

  useEffect(() => {
    if (!map.current || !outlet?.latitude || !order?.latitude) return;
    // Display pickup/destination only. Provider status is not a driver's GPS position.
    const layer = L.layerGroup().addTo(map.current);
    L.marker([outlet.latitude, outlet.longitude]).addTo(layer).bindTooltip(outlet.name);
    const tokens = getComputedStyle(document.documentElement);
    L.polyline([[outlet.latitude, outlet.longitude], [order.latitude, order.longitude]], { color: `hsl(${tokens.getPropertyValue('--primary')})`, weight: 4, dashArray: '8 8' }).addTo(layer);
    map.current.fitBounds(L.latLngBounds([[outlet.latitude, outlet.longitude], [order.latitude, order.longitude]]), { padding: [40, 40] });
    return () => { layer.remove(); };
  }, [outlet, order?.latitude, step]);

  const statusText = order ? courierStatusText(order) : 'Memuat…';
  const trackingLink = safeCourierTrackingUrl(order?.courier_tracking_url);
  const retryBooking = async () => {
    if (booking.current || !order || !canManuallyBookCourier(order)) return;
    booking.current = true;
    setConfirmBooking(false);
    setRetrying(true);
    try {
      const { data, error } = await supabase.functions.invoke('courier-delivery', { body: { action: 'book', order_id: orderId } });
      setTrackingError(data?.error || (error ? 'Kurir belum dapat dipanggil. Hubungi outlet.' : ''));
      const { data: fresh } = await supabase.from('customer_orders').select('*').eq('id', orderId).maybeSingle();
      if (fresh) setOrder(fresh);
    } finally { booking.current = false; setRetrying(false); }
  };

  return (
    <div className="cx-app min-h-screen bg-background pb-8">
      <div className="relative isolate z-0">
        <div ref={el} className="relative z-0 h-[52vh] w-full bg-muted" />
        <Button variant="secondary" size="icon" onClick={onBack} aria-label="Kembali" className="absolute left-4 top-4 z-[500] rounded-full bg-card shadow-lg">
          <ArrowLeft className="h-5 w-5" />
        </Button>
      </div>
      <div className="relative -mt-6 z-10 mx-3 rounded-3xl bg-card p-5 shadow-xl space-y-5">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Status pesanan</p>
          <h2 className="text-lg font-bold">{statusText}</h2>
          {trackingError && <p role="alert" className="mt-2 text-sm text-destructive">{trackingError}</p>}
          {order && canManuallyBookCourier(order) && (
            <Button onClick={() => setConfirmBooking(true)} disabled={retrying} className="mt-3 w-full">{retrying ? 'Memanggil kurir…' : 'Panggil kurir cadangan'}</Button>
          )}
        </div>
        <ol className="space-y-3">
          {STEPS.map((s, i) => (
            <li key={s.key} className="flex items-center gap-3">
              <span className={cn('flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-bold',
                i < step || step === 3 ? 'bg-primary border-primary text-primary-foreground'
                  : i === step ? 'border-primary text-primary animate-pulse' : 'border-muted text-muted-foreground')}>
                {i < step || step === 3 ? <Check className="h-4 w-4" /> : i + 1}
              </span>
              <span className={cn('text-sm', i <= step ? 'font-semibold' : 'text-muted-foreground')}>{s.label}</span>
            </li>
          ))}
        </ol>
        {order?.courier_driver_name && (
          <div className="flex items-center justify-between rounded-2xl bg-muted p-3">
            <div>
              <p className="text-sm font-semibold">{order.courier_driver_name}</p>
              <p className="text-xs text-muted-foreground">{order.courier_name}{order.courier_waybill ? ` · ${order.courier_waybill}` : ''}</p>
            </div>
            {order.courier_driver_phone && (
              <a href={`tel:${order.courier_driver_phone}`} className="rounded-full bg-primary p-2.5 text-primary-foreground" aria-label="Telepon driver">
                <Phone className="h-4 w-4" />
              </a>
            )}
          </div>
        )}
        <div className="space-y-2 text-sm">
          <p className="flex gap-2"><Store className="h-4 w-4 shrink-0 text-primary" />{outlet?.name || '-'}</p>
          <p className="flex gap-2"><MapPin className="h-4 w-4 shrink-0 text-primary" />{order?.delivery_address || '-'}</p>
        </div>
        {trackingLink && (
          <a href={trackingLink} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 rounded-2xl border p-3 text-sm font-semibold">
            Lihat posisi driver live <ExternalLink className="h-4 w-4" />
          </a>
        )}
        {step === 3 && (
          <Button onClick={onCompleted} className="w-full rounded-2xl font-bold">Selesai</Button>
        )}
      </div>
      <AlertDialog open={confirmBooking} onOpenChange={setConfirmBooking}>
        <AlertDialogContent className="bg-background"><AlertDialogHeader><AlertDialogTitle>Panggil kurir untuk pesanan ini?</AlertDialogTitle><AlertDialogDescription>Kurir belum terpesan. Pemanggilan memakai layanan {order?.courier_name || order?.courier_code} {order?.courier_service_code} yang kamu pilih dan dikenakan ongkir Biteship. Pesanan yang sudah memiliki kurir tidak dipanggil ulang.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Batal</AlertDialogCancel><AlertDialogAction disabled={retrying} onClick={() => void retryBooking()}>Ya, panggil kurir</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
