import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  Bell, 
  MapPin, 
  Phone, 
  Clock,
  Navigation,
  Package,
  DollarSign,
  AlertCircle
} from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { startOrderChime, stopOrderChime } from '@/lib/order-chime';
import { X, Map as MapIcon, User } from 'lucide-react';
import { useOrderReference } from '@/hooks/useOrderReference';
import { appOrderNumber } from '@/lib/order-reference';

interface OrderItem {
  id: string;
  product_id: string;
  quantity: number;
  price: number;
  products: {
    name: string;
    code: string;
  };
}

interface CustomerOrder {
  id: string;
  user_id: string;
  order_type: string;
  payment_method: string;
  total_price: number;
  delivery_address: string | null;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
  customer_users: {
    name: string;
    phone: string;
  };
  customer_order_items: OrderItem[];
}

interface MobileIncomingOrderProps {
  order: CustomerOrder | null;
  isOpen: boolean;
  onClose: () => void;
  onAccept: (orderId: string) => void;
  onReject: (orderId: string, reason: string) => void;
  riderLocation: { lat: number; lng: number } | null;
}

export function MobileIncomingOrder({
  order,
  isOpen,
  onClose,
  onAccept,
  onReject,
  riderLocation
}: MobileIncomingOrderProps) {
  const reference = useOrderReference(order?.id);
  const [countdown, setCountdown] = useState(60);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [customReason, setCustomReason] = useState('');
  const [distance, setDistance] = useState<number | null>(null);
  const [eta, setEta] = useState<number | null>(null);
  const [isAccepted, setIsAccepted] = useState(false);

  useEffect(() => {
    if (isOpen && order) {
      setCountdown(60);
      setIsAccepted(false); // Reset accepted state
      startOrderChime();
      calculateDistanceAndETA();
      
      const timer = setInterval(() => {
        setCountdown(prev => {
          if (prev <= 1) {
            clearInterval(timer);
            handleAutoReject();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);

      return () => { clearInterval(timer); stopOrderChime(); };
    }
  }, [isOpen, order]);

  const calculateDistanceAndETA = () => {
    if (!order || !order.latitude || !order.longitude || !riderLocation) return;

    // Calculate distance using Haversine formula
    const R = 6371; // Earth radius in km
    const dLat = toRad(order.latitude - riderLocation.lat);
    const dLon = toRad(order.longitude - riderLocation.lng);
    const lat1 = toRad(riderLocation.lat);
    const lat2 = toRad(order.latitude);

    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.sin(dLon/2) * Math.sin(dLon/2) * Math.cos(lat1) * Math.cos(lat2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    const dist = R * c;

    setDistance(dist);
    
    // Calculate ETA (assuming average speed of 30 km/h)
    const estimatedTime = (dist / 30) * 60; // in minutes
    setEta(Math.ceil(estimatedTime));
  };

  const toRad = (value: number) => {
    return value * Math.PI / 180;
  };

  const handleAutoReject = () => {
    if (order) {
      onReject(order.id, 'Tidak ada respon dalam 60 detik');
      onClose();
    }
  };

  const handleAccept = () => {
    if (order) {
      stopOrderChime();
      onAccept(order.id);
      setIsAccepted(true); // Set accepted state, keep dialog open
    }
  };

  const handleReject = () => {
    if (!order) return;
    
    const finalReason = rejectReason === 'other' ? customReason : rejectReason;
    if (!finalReason) return;
    
    onReject(order.id, finalReason);
    setShowRejectModal(false);
    onClose();
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0
    }).format(amount);
  };

  if (!order) return null;

  return (
    <>
      {isOpen && !showRejectModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-foreground/40 p-3 backdrop-blur-md animate-in fade-in">
          <div className="relative flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-[34px] border border-background/60 bg-background/80 shadow-[0_30px_80px_-20px_hsl(var(--foreground)/0.55),inset_0_1px_0_hsl(var(--background))] backdrop-blur-2xl animate-in zoom-in-95">
            {/* Hero */}
            <div className="relative overflow-hidden rx-keep bg-gradient-to-br from-primary to-primary/80 px-6 pb-7 pt-6 text-primary-foreground">
              <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-background/15 blur-2xl" />
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 rounded-full bg-background/20 px-3 py-1 text-xs font-semibold backdrop-blur">
                  <span className="relative flex h-2 w-2"><span className="absolute h-full w-full animate-ping rounded-full bg-background opacity-75" /><span className="relative h-2 w-2 rounded-full bg-background" /></span>
                  {isAccepted ? 'Diterima' : 'Pesanan masuk'}
                </span>
                {!isAccepted && (
                  <span className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-background/70 text-lg font-bold tabular-nums">{countdown}</span>
                )}
              </div>
              <h2 className="mt-4 text-[26px] font-bold leading-tight tracking-tight">Ada pesanan masuk!</h2>
              <p className="mt-1 text-sm opacity-90">{order.order_type === 'outlet_pickup' ? 'Ambil di outlet' : 'Zeger On The Wheels'} · {reference || appOrderNumber(order)}</p>
            </div>

            <div className="-mt-4 flex-1 space-y-3 overflow-y-auto rounded-t-[28px] bg-background/90 px-5 pb-5 pt-5">
              {/* Customer */}
              <div className="flex items-center gap-3 rounded-3xl border border-border/60 bg-card p-4 shadow-[0_8px_24px_-12px_hsl(var(--foreground)/0.25)]">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary"><User className="h-6 w-6" /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted-foreground">Atas nama</p>
                  <p className="truncate text-base font-bold">{order.customer_users?.name}</p>
                  <p className="text-xs text-muted-foreground">{order.customer_users?.phone}</p>
                </div>
                {order.customer_users?.phone && (
                  <a href={`tel:${order.customer_users.phone}`} aria-label="Telepon customer" className="flex h-11 w-11 items-center justify-center rounded-full bg-muted shadow-sm active:scale-95"><Phone className="h-5 w-5" /></a>
                )}
              </div>

              {/* Address + map */}
              <div className="flex items-start gap-3 rounded-3xl border border-border/60 bg-card p-4 shadow-[0_8px_24px_-12px_hsl(var(--foreground)/0.25)]">
                <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium leading-snug">{order.delivery_address || 'Lokasi customer'}</p>
                  {distance !== null && eta !== null && (
                    <p className="mt-1 text-xs text-muted-foreground">{distance.toFixed(1)} km · ~{eta} menit</p>
                  )}
                </div>
                {order.latitude && order.longitude && (
                  <button
                    aria-label="Lihat peta"
                    onClick={() => window.open(`https://www.google.com/maps/dir/?api=1&destination=${order.latitude},${order.longitude}&travelmode=driving`, '_blank')}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg active:scale-95"
                  >
                    <MapIcon className="h-5 w-5" />
                  </button>
                )}
              </div>

              {/* Items */}
              <div className="rounded-3xl border border-border/60 bg-card p-4 shadow-[0_8px_24px_-12px_hsl(var(--foreground)/0.25)]">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Pesanan</p>
                <div className="divide-y divide-border/60">
                  {order.customer_order_items.map(item => (
                    <div key={item.id} className="flex items-center justify-between py-2 text-sm">
                      <span><span className="mr-2 inline-flex h-6 min-w-6 items-center justify-center rounded-lg bg-muted px-1.5 text-xs font-bold">{item.quantity}×</span>{item.products?.name}</span>
                      <span className="font-medium tabular-nums">{formatCurrency(item.price * item.quantity)}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-border/60 pt-3">
                  <span className="text-sm font-semibold">Total</span>
                  <span className="text-xl font-bold text-primary tabular-nums">{formatCurrency(order.total_price)}</span>
                </div>
              </div>
            </div>

            <div className="border-t border-border/60 bg-background/90 p-4">
              {!isAccepted ? (
                <div className="grid grid-cols-[1fr_2fr] gap-3">
                  <Button size="lg" variant="outline" onClick={() => { stopOrderChime(); setShowRejectModal(true); }} className="h-14 rounded-2xl text-base font-semibold">
                    <X className="mr-1 h-5 w-5" /> Tolak
                  </Button>
                  <Button size="lg" onClick={handleAccept} className="h-14 rounded-2xl text-base font-bold shadow-[0_12px_30px_-10px_hsl(var(--primary)/0.8)]">
                    Terima pesanan
                  </Button>
                </div>
              ) : (
                <Button size="lg" onClick={onClose} className="h-14 w-full rounded-2xl text-base font-bold">OK, mulai antar</Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      <Dialog open={showRejectModal} onOpenChange={setShowRejectModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-destructive" />
              Alasan Penolakan
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            <Select value={rejectReason} onValueChange={setRejectReason}>
              <SelectTrigger>
                <SelectValue placeholder="Pilih alasan penolakan" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="stock_unavailable">Stok tidak tersedia</SelectItem>
                <SelectItem value="on_break">Sedang istirahat</SelectItem>
                <SelectItem value="too_far">Terlalu jauh</SelectItem>
                <SelectItem value="other">Lainnya</SelectItem>
              </SelectContent>
            </Select>

            {rejectReason === 'other' && (
              <Textarea
                placeholder="Tulis alasan penolakan..."
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                rows={3}
              />
            )}

            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => setShowRejectModal(false)}
                className="flex-1"
              >
                Batal
              </Button>
              <Button
                variant="destructive"
                onClick={handleReject}
                disabled={!rejectReason || (rejectReason === 'other' && !customReason)}
                className="flex-1"
              >
                Tolak Pesanan
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
