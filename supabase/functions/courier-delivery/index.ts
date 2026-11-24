import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'

import { BITESHIP_API, biteshipHeaders, bookCustomerCourier } from '../_shared/courier-booking.ts'
import { canRecoverCourier, recoveryRates } from '../_shared/courier-recovery.ts'

const Body = z.object({ action: z.enum(['book', 'track', 'rates', 'recover']), order_id: z.string().uuid(), courier_code: z.enum(['grab','gojek']).optional(), service_code: z.string().max(60).optional(), max_price: z.number().nonnegative().optional(), confirm_not_delivered: z.boolean().optional() })
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
})

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const url = Deno.env.get('SUPABASE_URL')
    const anon = Deno.env.get('SUPABASE_ANON_KEY')
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const key = Deno.env.get('BITESHIP_API_KEY')
    if (!url || !anon || !service || !key) return json({ error: 'Pengiriman belum dikonfigurasi' }, 503)
    const userSb = createClient(url, anon, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: identity, error: authError } = await userSb.auth.getUser()
    if (authError || !identity.user) return json({ error: 'Login diperlukan' }, 401)
    const parsed = Body.safeParse(await req.json())
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400)
    const { action, order_id } = parsed.data
    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data: visible } = await userSb.from('customer_orders').select('*').eq('id', order_id).maybeSingle()
    const { data: member } = visible ? await userSb.from('customer_users').select('id').eq('id', visible.user_id)
      .eq('user_id', identity.user.id).eq('tenant_id', visible.tenant_id).maybeSingle() : { data: null }
    const { data: allowed } = await userSb.rpc('pos_can_handle_order', { _order: order_id })
    const staff = allowed === true
    if (!member && !staff) return json({ error: 'Pesanan tidak diizinkan' }, 403)
    const { data: order } = await admin.from('customer_orders').select('*').eq('id', order_id).maybeSingle()
    if (!order) return json({ error: 'Pesanan tidak ditemukan' }, 404)
    if (order.order_type !== 'outlet_delivery') return json({ error: 'Bukan pesanan antar' }, 400)
    if (action === 'rates' || action === 'recover') {
      if (!staff) return json({ error: 'Hanya staf outlet yang dapat memilih kurir cadangan.' }, 403)
      if (!canRecoverCourier(order)) return json({ error: 'Kurir sudah diproses atau pesanan tidak memenuhi syarat.' }, 409)
      const rates = await recoveryRates(admin, order, key)
      if (action === 'rates') return json({ rates, delivery_fee: order.delivery_fee })
      const rate = rates.find(r => r.courier_code === parsed.data.courier_code && r.service_code === parsed.data.service_code)
      if (!rate || parsed.data.max_price == null || rate.price > parsed.data.max_price) return json({ error: 'Tarif atau layanan berubah. Periksa pilihan dan konfirmasi kembali.', rates }, 409)
      if (parsed.data.confirm_not_delivered !== true) return json({ error: 'Konfirmasi pesanan belum diantar diperlukan.' }, 400)
      const { data: claimed, error: claimError } = await admin.rpc('staff_claim_courier_recovery', {
        _order: order.id, _courier: rate.courier_code, _service: rate.service_code, _name: rate.name,
        _confirm_not_delivered: true, _actor: identity.user.id,
      })
      if (claimError || !claimed) return json({ error: 'Kurir sudah diproses atau izin pesanan berubah. Perbarui status sebelum mencoba lagi.' }, 409)
      return json(await bookCustomerCourier(admin, order.id, key, fetch, claimed))
    }
    if (action === 'book') {
      const result: Record<string, any> = await bookCustomerCourier(admin, order.id, key)
      // Provider details (codes, balance hints) are for outlet staff only.
      if (!staff && result.ok === false && result.code) result.error = 'Kurir belum berhasil dipesan. Outlet sudah dapat mencoba memanggil kurir lagi.'
      return json(result)
    }

    // Tracking is read-only at the provider: it must never silently order a new driver.
    let trackingError: string | undefined
    if (order.courier_order_id && !['delivered', 'cancelled', 'rejected', 'refunded', 'closed'].includes(order.status) && !['delivered','cancelled'].includes(order.courier_status)) {
      const response = await fetch(`${BITESHIP_API}/orders/${encodeURIComponent(order.courier_order_id)}`, {
        headers: biteshipHeaders(key), signal: AbortSignal.timeout(15000),
      })
      const data = await response.json().catch(() => null)
      if (response.ok && data?.success !== false && typeof data?.status === 'string') {
        const patch: Record<string, unknown> = {
          courier_status: data.status, courier_updated_at: new Date().toISOString(),
          courier_waybill: data.courier?.waybill_id ?? order.courier_waybill,
          courier_tracking_url: data.courier?.link ?? order.courier_tracking_url,
          courier_driver_name: data.courier?.name ?? order.courier_driver_name,
          courier_driver_phone: data.courier?.phone ?? order.courier_driver_phone,
        }
        if (data.status === 'delivered' && !['cancelled', 'completed', 'delivered'].includes(order.status)) patch.status = 'delivered'
        const { error } = await admin.from('customer_orders').update(patch).eq('id', order.id)
        if (error) throw error
      } else trackingError = 'Status kurir belum dapat diperbarui. Coba lagi sebentar.'
    }
    const { data: fresh, error } = await admin.from('customer_orders').select(
      'id,status,order_type,payment_method,delivery_address,courier_code,courier_service_code,courier_order_id,courier_name,courier_status,courier_waybill,courier_tracking_url,courier_driver_name,courier_driver_phone',
    ).eq('id', order.id).maybeSingle()
    if (error) throw error
    return json({ order: fresh ? { ...fresh, can_recover: staff && canRecoverCourier(fresh) } : null, error: trackingError })
  } catch (error) {
    console.error('courier delivery error', { name: (error as Error).name })
    return json({ error: 'Pengiriman belum dapat diperbarui. Coba lagi atau hubungi outlet.' }, 500)
  }
})
