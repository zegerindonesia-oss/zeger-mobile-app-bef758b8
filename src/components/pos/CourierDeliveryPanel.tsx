import { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, Loader2, MapPin, Phone, RefreshCw, Truck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { supabase } from '@/integrations/supabase/client';
import { canManuallyBookCourier, courierStatusText, safeCourierTrackingUrl, type CourierOrder } from '@/lib/courier-tracking';

/** Customer and staff read the same booking; refreshing never creates a shipment. */
export function CourierDeliveryPanel({ orderId }: { orderId: string }) {
  const [order, setOrder] = useState<CourierOrder | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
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
    setOrder(null); setError(''); void refresh();
    const interval = setInterval(() => { if (!document.hidden && !booking.current) void refresh(); }, 20000);
    return () => { request.current++; clearInterval(interval); };
  }, [refresh]);
  const book = async () => {
    if (booking.current || !order || !canManuallyBookCourier(order)) return;
    booking.current = true; setBusy(true); setConfirm(false);
    try {
      const { data, error: failure } = await supabase.functions.invoke('courier-delivery', { body: { action: 'book', order_id: orderId } });
      await refresh();
      if (data?.error || failure) setError(data?.error || 'Kurir belum dapat dipanggil. Periksa status Biteship sebelum mencoba lagi.');
    } finally { booking.current = false; setBusy(false); }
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
      {!order.courier_order_id && !order.courier_code && <p className="text-xs text-destructive">Pilihan kurir belum tersimpan pada pesanan ini. Jangan memesan ulang tanpa konfirmasi pengiriman dengan outlet.</p>}
    </> : !error && <p className="text-sm text-muted-foreground">Memuat pengiriman…</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <AlertDialog open={confirm} onOpenChange={setConfirm}>
      <AlertDialogContent className="bg-background"><AlertDialogHeader><AlertDialogTitle>Panggil kurir untuk pesanan ini?</AlertDialogTitle><AlertDialogDescription>Kurir belum terpesan. Pemanggilan menggunakan layanan {order?.courier_name || order?.courier_code} {order?.courier_service_code} yang dipilih pelanggan dan dikenakan ongkir Biteship. Pesanan yang sudah memiliki kurir tidak akan dipesan ulang.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Batal</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={() => void book()}>Ya, panggil kurir</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
    </AlertDialog>
  </section>;
}