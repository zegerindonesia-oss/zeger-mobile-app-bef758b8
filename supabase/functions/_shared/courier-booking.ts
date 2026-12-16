import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

export const BITESHIP_API = 'https://api.biteship.com/v1'
export const biteshipHeaders = (key: string) => ({
  Authorization: key, 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 FlowFnB-Delivery/1.0',
})

/** Couriers reject phones with separators; send local 08xx digits only. */
export function normalizeIdPhone(value: unknown): string {
  let digits = String(value ?? '').replace(/\D/g, '')
  if (digits.startsWith('62')) digits = `0${digits.slice(2)}`
  else if (digits.startsWith('8')) digits = `0${digits}`
  return digits
}

/** Short typed addresses (e.g. a block number) are completed from the pinned map point. */
export async function completeDestinationAddress(typed: string, lat: number, lng: number): Promise<string> {
  const clean = typed.trim()
  if (clean.length >= 25 || !(globalThis as any).Deno) return clean
  const googleKey = (globalThis as any).Deno?.env?.get?.('GOOGLE_MAPS_API_KEY')
  if (googleKey) {
    try {
      const res = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&language=id&key=${encodeURIComponent(googleKey)}`, { signal: AbortSignal.timeout(8000) })
      const data = await res.json().catch(() => null)
      const formatted = data?.results?.[0]?.formatted_address
      if (typeof formatted === 'string' && formatted) return clean ? `${clean}, ${formatted}` : formatted
    } catch { /* fall back below */ }
  }
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=id`, { headers: { 'User-Agent': 'FlowFnB-Delivery/1.0' }, signal: AbortSignal.timeout(8000) })
    const data = await res.json().catch(() => null)
    if (typeof data?.display_name === 'string' && data.display_name) return clean ? `${clean}, ${data.display_name}` : data.display_name
  } catch { /* keep typed address */ }
  return clean
}

export function canBookCourier(order: Record<string, any>): boolean {
  return order.order_type === 'outlet_delivery'
    && ['pending', 'accepted', 'confirmed', 'preparing', 'ready'].includes(order.status)
    && ['doku', 'voucher'].includes(order.payment_method)
    && ['grab', 'gojek'].includes(order.courier_code)
    && typeof order.courier_service_code === 'string' && order.courier_service_code.length > 0
    && !order.courier_order_id
    && [null, undefined, 'pending', 'booking_failed'].includes(order.courier_status)
}

/** Shared by verified DOKU confirmations and the owner's explicit retry.
 * The database claim is atomic; uncertain provider responses NEVER release the claim.
 */
export async function bookCustomerCourier(admin: SupabaseClient, orderId: string, key: string | undefined,
  request: typeof fetch = fetch, claimedOrder?: Record<string, any>) {
  // claimedOrder comes only from the protected staff recovery RPC, never from request JSON.
  const { data: order, error: readError } = claimedOrder ? { data: claimedOrder, error: null } : await admin.from('customer_orders').select('*').eq('id', orderId).maybeSingle()
  if (readError) throw readError
  if (!order) return { ok: false, error: 'Pesanan tidak ditemukan' }
  if (order.courier_order_id) return { ok: true, already: true }
  if (!claimedOrder && !canBookCourier(order)) return { ok: false, error: 'Pesanan belum dapat memanggil kurir', status: order.courier_status }
  if (!key) return { ok: false, error: 'Pengiriman belum dikonfigurasi' }
  const { data: claimed, error: claimError } = claimedOrder ? { data: true, error: null } : await admin.rpc('claim_customer_courier_booking', { _order: orderId })
  if (claimError) throw claimError
  if (!claimed) return { ok: true, in_progress: true }

  const save = async (patch: Record<string, unknown>) => {
    const { error } = await admin.from('customer_orders').update({ ...patch, courier_updated_at: new Date().toISOString() }).eq('id', orderId)
    if (error) throw error
  }
  let submitted = false
  try {
    const [{ data: outlet, error: outletError }, { data: customer, error: customerError }, { data: items, error: itemsError }] = await Promise.all([
      admin.from('branches').select('name,address,phone,latitude,longitude').eq('id', order.outlet_id).eq('tenant_id', order.tenant_id).maybeSingle(),
      admin.from('customer_users').select('name,phone').eq('id', order.user_id).eq('tenant_id', order.tenant_id).maybeSingle(),
      admin.from('customer_order_items').select('quantity,price,products(name)').eq('order_id', orderId),
    ])
    if (outletError || customerError || itemsError) throw new Error('Data pengiriman belum dapat dimuat')
    if (!outlet || !customer || !items?.length) throw new Error('Data outlet, pelanggan atau menu belum lengkap')
    const outletPhone = normalizeIdPhone(outlet.phone), customerPhone = normalizeIdPhone(customer.phone)
    if (outletPhone.length < 9 || customerPhone.length < 9) throw new Error('Nomor telepon outlet atau pelanggan belum valid')
    if (!outlet.phone || !customer.phone) throw new Error('Nomor telepon outlet atau pelanggan belum diatur')
    if ([outlet.latitude, outlet.longitude, order.latitude, order.longitude].some(v => v == null || !Number.isFinite(Number(v)))) {
      throw new Error('Lokasi outlet atau pengantaran belum diatur')
    }
    if (!order.delivery_address) throw new Error('Alamat pengantaran belum diatur')
    const destinationAddress = await completeDestinationAddress(String(order.delivery_address), Number(order.latitude), Number(order.longitude))
    const body = {
      reference_id: orderId,
      shipper_contact_name: outlet.name, shipper_contact_phone: outletPhone,
      origin_contact_name: outlet.name, origin_contact_phone: outletPhone,
      origin_address: outlet.address || outlet.name,
      origin_coordinate: { latitude: Number(outlet.latitude), longitude: Number(outlet.longitude) },
      destination_contact_name: customer.name || 'Pelanggan', destination_contact_phone: customerPhone,
      destination_address: destinationAddress, destination_note: String(order.delivery_address).slice(0, 200),
      destination_coordinate: { latitude: Number(order.latitude), longitude: Number(order.longitude) },
      courier_company: order.courier_code, courier_type: order.courier_service_code, delivery_type: 'now',
      items: items.map((item: any) => ({ name: item.products?.name || 'Menu', quantity: item.quantity, value: Number(item.price), weight: 500 })),
    }
    submitted = true
    const response = await request(`${BITESHIP_API}/orders`, {
      method: 'POST', headers: biteshipHeaders(key), body: JSON.stringify(body), signal: AbortSignal.timeout(25000),
    })
    const data = await response.json().catch(() => null)
    if (!response.ok || data?.success === false) {
      // A timeout/5xx/malformed reply may hide a created order; require reconciliation, not another POST.
      const definiteRejection = response.status >= 400 && response.status < 500 && data?.success === false
      await save({ courier_status: definiteRejection ? 'booking_failed' : 'booking_unknown' })
      const providerMessage = typeof data?.error === 'string' ? data.error.slice(0, 240) : ''
      console.error('courier booking rejected', { orderId, http_status: response.status, code: data?.code, message: providerMessage })
      return { ok: false, code: data?.code, error: definiteRejection
        ? `Kurir ditolak Biteship${data?.code ? ` (kode ${data.code})` : ''}: ${providerMessage || 'tanpa keterangan'}. Periksa nomor outlet, alamat, dan saldo Biteship lalu coba lagi.`
        : 'Konfirmasi kurir belum diterima. Outlet perlu memeriksa Biteship sebelum memesan ulang.' }
    }
    if (typeof data?.id !== 'string' || !data.id) throw new Error('Konfirmasi kurir tidak lengkap')
    await save({
      courier_order_id: data.id, courier_name: String(data.courier?.company ?? order.courier_code).toUpperCase(),
      courier_waybill: data.courier?.waybill_id ?? null, courier_status: data.status ?? 'confirmed',
      courier_tracking_url: data.courier?.link ?? null, courier_driver_name: data.courier?.name ?? null,
      courier_driver_phone: data.courier?.phone ?? null,
    })
    return { ok: true }
  } catch (error) {
    await save({ courier_status: submitted ? 'booking_unknown' : 'booking_failed' })
    console.error('courier booking error', { orderId, submitted })
    return { ok: false, error: submitted ? 'Konfirmasi kurir belum diterima. Hubungi outlet sebelum memesan ulang.' : (error as Error).message }
  }
}