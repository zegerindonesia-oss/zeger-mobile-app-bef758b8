/** Only authorized staff may recover a settled delivery; never retry ambiguous bookings. */
export function canRecoverCourier(order: Record<string, any>): boolean {
  return order.order_type === 'outlet_delivery'
    && ['pending', 'accepted', 'confirmed', 'preparing', 'ready', 'completed'].includes(order.status)
    && ['doku', 'voucher'].includes(order.payment_method)
    && !order.courier_order_id
    && [null, undefined, 'pending', 'booking_failed'].includes(order.courier_status);
}

export interface RecoveryRate { courier_code: string; service_code: string; name: string; price: number; eta?: string }

export async function recoveryRates(admin: any, order: Record<string, any>, key: string, request: typeof fetch = fetch): Promise<RecoveryRate[]> {
  const { data: branch, error } = await admin.from('branches').select('latitude,longitude').eq('id', order.outlet_id).eq('tenant_id', order.tenant_id).maybeSingle();
  if (error || !branch || [branch.latitude, branch.longitude, order.latitude, order.longitude].some(v => v == null || !Number.isFinite(Number(v)))) throw new Error('Lokasi outlet atau alamat pelanggan belum lengkap.');
  const { data: items, error: itemsError } = await admin.from('customer_order_items').select('quantity,price,products(name)').eq('order_id', order.id);
  if (itemsError || !items?.length) throw new Error('Menu pesanan belum dapat dimuat.');
  const { biteshipHeaders, BITESHIP_API } = await import('./courier-booking.ts');
  const response = await request(`${BITESHIP_API}/rates/couriers`, {
    method: 'POST', headers: biteshipHeaders(key), signal: AbortSignal.timeout(15000),
    body: JSON.stringify({ origin_latitude: Number(branch.latitude), origin_longitude: Number(branch.longitude), destination_latitude: Number(order.latitude), destination_longitude: Number(order.longitude), couriers: 'gojek,grab', items: items.map((i: any) => ({ name: i.products?.name || 'Menu', quantity: i.quantity, value: Number(i.price), weight: 500 })) }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.success === false || !Array.isArray(data?.pricing)) throw new Error('Tarif Biteship belum tersedia. Coba lagi sebentar.');
  return data.pricing.filter((p: any) => ['grab', 'gojek'].includes(p.courier_code) && ['instant', 'same_day_instant', 'motor', 'instant_bike'].includes(p.courier_service_code) && Number.isFinite(Number(p.price)))
    .map((p: any) => ({ courier_code: p.courier_code, service_code: p.courier_service_code, name: `${p.courier_name} ${p.courier_service_name}`, price: Number(p.price), eta: String(p.duration || p.shipment_duration_range || '') })).sort((a: RecoveryRate, b: RecoveryRate) => a.price - b.price);
}