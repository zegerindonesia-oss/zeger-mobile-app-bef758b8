import { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, Loader2, MapPin, Phone, RefreshCw, Truck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { supabase } from '@/integrations/supabase/client';
import { canManuallyBookCourier, courierStatusText, safeCourierTrackingUrl, type CourierOrder } from '@/lib/courier-tracking';

/** Customer and staff read the same booking; refreshing never creates a shipment. */
export function CourierDeliveryPanel({ orderId }: { orderId: string }) {
  const [order, setOrder] = useState<CourierOrder | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [rates, setRates] = useState<Array<{courier_code: string; service_code: string; name: string; price: number; eta?: string}>>([]);
  const [selected, setSelected] = useState('');
  const [deliveryFee, setDeliveryFee] = useState<number | null>(null);
  const rate = rates.find(r => `${r.courier_code}:${r.service_code}` === selected);
  const request = useRef(0);
  const booking = useRef(false);
  const refresh = useCallback(async () => {
    const version = ++request.current;
    const { data, error: failure } = await supabase.functions.invoke('courier-delivery', { body: { action: 'track', order_id: orderId } });
    if (version !== request.current) return;
    setError(data?.error || (failure ? 'Status pengiriman belum dapat dimuat. Coba perbarui.' : ''));
    if (data?.order) setOrder(data.order);
  }, [orderId]);
  useEffect(() => {
    setOrder(null); setError(''); setRates([]); setSelected(''); setConfirm(false); setDeliveryFee(null); void refresh();
    const interval = setInterval(() => { if (!document.hidden && !booking.current) void refresh(); }, 20000);
    return () => { request.current++; clearInterval(interval); };
  }, [refresh]);
  const book = async () => {
    if (booking.current || !order || !(rate ? order.can_recover : canManuallyBookCourier(order))) return;
    booking.current = true; setBusy(true); setConfirm(false);
    try {
      const { data, error: failure } = await supabase.functions.invoke('courier-delivery', { body: rate ? { action: 'recover', order_id: orderId, courier_code: rate.courier_code, service_code: rate.service_code, max_price: rate.price, confirm_not_delivered: true } : { action: 'book', order_id: orderId } });
      await refresh();
      if (data?.error || failure) setError(data?.error || 'Kurir belum dapat dipanggil. Periksa status Biteship sebelum mencoba lagi.');
    } finally { booking.current = false; setBusy(false); }
  };
  const loadRates = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const { data, error: failure } = await supabase.functions.invoke('courier-delivery', { body: { action: 'rates', order_id: orderId } });
      if (failure || data?.error) { setError(data?.error || 'Pilihan kurir belum dapat dimuat. Coba lagi.'); return; }
      setRates(data?.rates || []); setSelected(''); setDeliveryFee(data?.delivery_fee ?? null);
      if (!data?.rates?.length) setError('Belum ada layanan Grab/GoSend Instant untuk alamat ini.');
    } finally { setBusy(false); }
  };
  const link = safeCourierTrackingUrl(order?.courier_tracking_url);
  return <section className="space-y-3 border-t border-border pt-4">
    <div className="flex items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 text-sm font-bold"><Truck className="h-4 w-4 text-primary" />Pengiriman Biteship</h3>
      <Button variant="ghost" size="icon" aria-label="Perbarui status kurir" title="Perbarui status kurir" disabled={busy} onClick={() => void refresh()}><RefreshCw className="h-4 w-4" /></Button>
    </div>
    {order ? <>
      <p className="text-sm font-semibold">{courierStatusText(order)}</p>
      {order.courier_order_id && <p className="break-all text-xs text-muted-foreground">{order.courier_name || order.courier_code} · {order.courier_waybill || order.courier_order_id}</p>}
      {order.courier_driver_name && <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span>{order.courier_driver_name}</span>{order.courier_driver_phone && <Button variant="outline" size="sm" asChild><a href={`tel:${order.courier_driver_phone}`}><Phone className="mr-2 h-4 w-4" />Telepon driver</a></Button>}</div>}
      {order.delivery_address && <p className="flex gap-2 text-sm text-muted-foreground"><MapPin className="h-4 w-4 shrink-0" />{order.delivery_address}</p>}
      {link ? <Button variant="outline" asChild className="w-full"><a href={link} target="_blank" rel="noopener noreferrer"><ExternalLink className="mr-2 h-4 w-4" />Lacak driver</a></Button> : order.courier_order_id && <p className="text-xs text-muted-foreground">Tautan pelacakan belum tersedia dari Biteship.</p>}
      {canManuallyBookCourier(order) && <Button className="w-full" disabled={busy} onClick={() => setConfirm(true)}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Truck className="mr-2 h-4 w-4" />}Panggil kurir cadangan</Button>}
      {order.can_recover && !canManuallyBookCourier(order) && <div className="space-y-3">
        <p className="text-sm text-muted-foreground">{order.status === 'completed' ? 'Pesanan tercatat selesai. Pastikan pelanggan belum menerima pesanan sebelum memanggil kurir cadangan.' : 'Pilih layanan kurir cadangan untuk pesanan ini.'}</p>
        <Button variant="outline" className="w-full" disabled={busy} onClick={() => void loadRates()}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}Cek pilihan & tarif kurir</Button>
        {rates.length > 0 && <><Select value={selected} onValueChange={setSelected} disabled={busy}><SelectTrigger aria-label="Pilih kurir cadangan" className="h-auto min-h-10 bg-background [&>span]:whitespace-normal [&>span]:text-left"><SelectValue placeholder="Pilih Grab / GoSend" /></SelectTrigger><SelectContent className="bg-background">{rates.map(r => <SelectItem key={`${r.courier_code}:${r.service_code}`} value={`${r.courier_code}:${r.service_code}`}>{r.name} · Rp {r.price.toLocaleString('id-ID')}{r.eta ? ` · ${r.eta}` : ''}</SelectItem>)}</SelectContent></Select>
        {rate && <p className="text-xs text-muted-foreground">Ongkir Biteship Rp {rate.price.toLocaleString('id-ID')}{deliveryFee != null ? `; ongkir pada nota Rp ${deliveryFee.toLocaleString('id-ID')}` : ''}. Selisih ditanggung outlet; total pelanggan tidak berubah.</p>}
        <Button className="w-full" disabled={busy || !rate} onClick={() => setConfirm(true)}><Truck className="mr-2 h-4 w-4" />Panggil kurir cadangan</Button></>}
      </div>}
      {!order.can_recover && !order.courier_order_id && !order.courier_code && <p className="text-xs text-destructive">Pilihan kurir belum tersimpan. Hubungi outlet untuk memilih kurir cadangan.</p>}
    </> : !error && <p className="text-sm text-muted-foreground">Memuat pengiriman…</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <AlertDialog open={confirm} onOpenChange={setConfirm}>
      <AlertDialogContent className="bg-background"><AlertDialogHeader><AlertDialogTitle>Pesanan belum diantar?</AlertDialogTitle><AlertDialogDescription>Saya sudah memastikan pesanan belum diantar dan belum ada kurir lain. Panggil {rate ? `${rate.name} dengan ongkir Rp ${rate.price.toLocaleString('id-ID')}` : `${order?.courier_name || order?.courier_code} ${order?.courier_service_code || ''}`} melalui Biteship. Pemanggilan dikenakan biaya; kurir yang sudah diproses tidak akan dipesan ulang.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Batal</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={() => void book()}>Ya, belum diantar — panggil</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
    </AlertDialog>
  </section>;
}