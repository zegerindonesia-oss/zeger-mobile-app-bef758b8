export interface CourierOrder {
  id: string; status: string; order_type: string; payment_method: string;
  courier_code?: string | null; courier_service_code?: string | null;
  courier_status?: string | null; courier_order_id?: string | null;
  courier_name?: string | null; courier_tracking_url?: string | null;
  courier_waybill?: string | null; courier_driver_name?: string | null;
  courier_driver_phone?: string | null; delivery_address?: string | null;
  can_recover?: boolean;
}

export function canManuallyBookCourier(order: CourierOrder): boolean {
  return order.order_type === 'outlet_delivery'
    && ['pending', 'accepted', 'confirmed', 'preparing', 'ready'].includes(order.status)
    && ['doku', 'voucher'].includes(order.payment_method)
    && ['grab', 'gojek'].includes(order.courier_code ?? '')
    && Boolean(order.courier_service_code)
    && !order.courier_order_id
    && [null, undefined, 'pending', 'booking_failed'].includes(order.courier_status);
}

export function safeCourierTrackingUrl(url?: string | null): string | null {
  if (!url) return null;
  try { const parsed = new URL(url); return parsed.protocol === 'https:' ? parsed.href : null; }
  catch { return null; }
}

export function courierStep(status?: string | null): number {
  if (['allocated', 'picking_up'].includes(status ?? '')) return 1;
  if (['picked', 'dropping_off', 'on_hold'].includes(status ?? '')) return 2;
  return status === 'delivered' ? 3 : 0;
}

export function courierStatusText(order: { status: string; courier_status?: string | null; courier_order_id?: string | null }): string {
  if (order.status === 'cancelled' || order.courier_status === 'cancelled') return 'Pengantaran dibatalkan. Hubungi outlet.';
  if (order.courier_status === 'booking_failed') return 'Kurir belum berhasil dipesan. Hubungi outlet atau coba panggil kurir lagi.';
  if (['booking_unknown', 'booking'].includes(order.courier_status ?? '')) return 'Konfirmasi kurir sedang diperiksa. Jangan memesan kurir ulang; hubungi outlet jika tertunda.';
  if (!order.courier_order_id) return order.status === 'pending_payment'
    ? 'Menunggu konfirmasi pembayaran'
    : 'Belum ada pemesanan kurir. Hubungi outlet untuk memastikan pengiriman.';
  return ['Kami sedang mencarikan driver untukmu', 'Driver sedang menuju outlet', 'Driver sedang mengantar pesananmu', 'Pesanan sudah sampai. Selamat menikmati!'][courierStep(order.courier_status)];
}