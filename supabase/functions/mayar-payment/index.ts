import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'

// Mayar headless payment for customer-app orders.
// The Mayar payment description carries the order id; every "paid" decision is re-verified
// against Mayar's API with our secret key, so webhook payloads are never trusted on their own.
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const TAG = 'ZEGER-ORDER:'
const API = Deno.env.get('MAYAR_ENV') === 'sandbox' ? 'https://api.mayar.club/hl/v1' : 'https://api.mayar.id/hl/v1'

// Only send customers back to our own app hosts after payment.
const ALLOWED_RETURN_HOSTS = ['member.zegercoffee.com', 'zeger-mobile-app.lovable.app', 'flowfnb.flowsstack.com']
const DEFAULT_RETURN = 'https://member.zegercoffee.com/customer-app'
const safeReturnUrl = (u?: string) => {
  if (!u) return DEFAULT_RETURN
  try {
    const x = new URL(u)
    const ok = x.protocol === 'https:' && (ALLOWED_RETURN_HOSTS.includes(x.hostname) || x.hostname.endsWith('.lovable.app'))
    return ok ? x.toString() : DEFAULT_RETURN
  } catch { return DEFAULT_RETURN }
}

const Body = z.object({
  action: z.enum(['create', 'status']),
  order_id: z.string().uuid(),
  payment_id: z.string().min(1).max(100).optional(),
  return_url: z.string().url().max(500).optional(),
})

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  const key = Deno.env.get('MAYAR_API_KEY')
  if (!key) return json({ error: 'Pembayaran belum dikonfigurasi' }, 500)
  const url = Deno.env.get('SUPABASE_URL')!
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const mayar = (path: string, init: RequestInit = {}) =>
    fetch(`${API}${path}`, { ...init, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(init.headers || {}) } })

  // Ask Mayar directly whether a payment link is paid, and which order it belongs to.
  const verify = async (paymentId: string) => {
    const r = await mayar(`/payment/${encodeURIComponent(paymentId)}`)
    const d = await r.json().catch(() => ({}))
    const p = d?.data ?? {}
    const desc = String(p.description ?? '')
    const orderId = desc.includes(TAG) ? desc.split(TAG)[1].trim().slice(0, 36) : null
    const status = String(p.status ?? '').toLowerCase()
    return { paid: status === 'paid' || status === 'success', orderId, amount: Number(p.amount) || 0, status }
  }
  const markPaid = async (orderId: string, amount: number) => {
    const { data: o } = await admin.from('customer_orders').select('total_price, status').eq('id', orderId).maybeSingle()
    if (!o || o.status !== 'pending_payment') return
    if (Math.round(Number(o.total_price)) > amount) { console.error('amount mismatch', orderId, amount); return }
    await admin.from('customer_orders').update({ status: 'pending', payment_method: 'mayar' })
      .eq('id', orderId).eq('status', 'pending_payment')
    console.log('mayar paid', orderId)
  }

  try {
    const raw = await req.json().catch(() => ({}))

    // Webhook from Mayar (no Authorization header). Optional shared token check, then re-verify via API.
    if (raw?.event) {
      const tok = Deno.env.get('MAYAR_WEBHOOK_TOKEN')
      const given = new URL(req.url).searchParams.get('token') ?? req.headers.get('x-callback-token') ?? ''
      if (tok && given && given !== tok) return new Response('bad token', { status: 401 })
      const pid = raw?.data?.id ?? raw?.data?.paymentLinkId
      if (pid) {
        const v = await verify(String(pid))
        if (v.paid && v.orderId) await markPaid(v.orderId, v.amount)
      }
      return new Response('OK', { headers: corsHeaders })
    }

    const parsed = Body.safeParse(raw)
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400)
    const { action, order_id, payment_id, return_url } = parsed.data
    // Caller's own session: RLS ensures customers only reach their own order.
    const userSb = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: order } = await userSb.from('customer_orders').select('id, total_price, status, user_id').eq('id', order_id).maybeSingle()
    if (!order) return json({ error: 'Pesanan tidak ditemukan' }, 404)

    if (action === 'status') {
      if (order.status !== 'pending_payment') return json({ paid: true })
      if (!payment_id) return json({ paid: false })
      const v = await verify(payment_id)
      if (v.orderId !== order.id) return json({ paid: false })
      if (v.paid) await markPaid(order.id, v.amount)
      return json({ paid: v.paid, status: v.status })
    }

    if (order.status !== 'pending_payment') return json({ error: 'Pesanan sudah dibayar' }, 400)
    const amount = Math.round(Number(order.total_price))
    const { data: cust } = await admin.from('customer_users').select('name, phone, email').eq('id', order.user_id).maybeSingle()
    const email = cust?.email && !cust.email.endsWith('@member.zegercoffee.com') ? cust.email : 'customer@zegercoffee.com'
    const res = await mayar('/payment/create', {
      method: 'POST',
      body: JSON.stringify({
        name: cust?.name || 'Pelanggan Zeger',
        email,
        mobile: (cust?.phone || '081000000000').replace(/\D/g, ''),
        amount,
        description: `Pesanan Zeger ${TAG}${order.id}`,
        redirectUrl: safeReturnUrl(return_url),
        expiredAt: new Date(Date.now() + 30 * 60_000).toISOString(),
      }),
    })
    const d = await res.json().catch(() => ({}))
    if (!res.ok || !d?.data?.link) {
      console.error('mayar create failed', res.status, d)
      return json({ error: d?.messages || d?.message || 'Gagal membuat pembayaran' }, 502)
    }
    return json({ payment_url: d.data.link, payment_id: d.data.id, amount })
  } catch (e) {
    console.error(e)
    return json({ error: 'Terjadi kesalahan pembayaran' }, 500)
  }
})
