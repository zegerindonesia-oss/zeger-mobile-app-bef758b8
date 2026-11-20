import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'
import { encodeBase64 } from 'https://deno.land/std@0.224.0/encoding/base64.ts'

// DOKU Checkout for customer-app orders (QRIS, VA, e-wallet, card on DOKU's hosted page).
// invoice_number = customer_orders.id. "Paid" is always re-checked against DOKU's status API,
// and DOKU notifications are verified with the HMAC-SHA256 request signature.
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const enc = new TextEncoder()
const sha256b64 = async (s: string) => encodeBase64(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s))))
const hmacb64 = async (key: string, s: string) => {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return encodeBase64(new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(s))))
}
const safeEq = (a: string, b: string) => {
  if (a.length !== b.length) return false
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return r === 0
}

const ALLOWED_RETURN_HOSTS = ['member.zegercoffee.com', 'zeger-mobile-app.lovable.app', 'flowfnb.flowsstack.com']
const DEFAULT_RETURN = 'https://member.zegercoffee.com/customer-app'
const safeReturnUrl = (u?: string) => {
  if (!u) return DEFAULT_RETURN
  try {
    const x = new URL(u)
    return x.protocol === 'https:' && (ALLOWED_RETURN_HOSTS.includes(x.hostname) || x.hostname.endsWith('.lovable.app')) ? x.toString() : DEFAULT_RETURN
  } catch { return DEFAULT_RETURN }
}

const Body = z.object({
  action: z.enum(['create', 'status']),
  order_id: z.string().uuid(),
  return_url: z.string().url().max(500).optional(),
})

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  const clientId = Deno.env.get('DOKU_CLIENT_ID')
  const secret = Deno.env.get('DOKU_SECRET_KEY')
  if (!clientId || !secret) return json({ error: 'Pembayaran DOKU belum dikonfigurasi' }, 500)
  const API = Deno.env.get('DOKU_ENV') === 'sandbox' ? 'https://api-sandbox.doku.com' : 'https://api.doku.com'
  const url = Deno.env.get('SUPABASE_URL')!
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  const doku = async (method: 'GET' | 'POST', target: string, body?: unknown) => {
    const requestId = crypto.randomUUID()
    const ts = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
    const raw = body ? JSON.stringify(body) : ''
    let comp = `Client-Id:${clientId}\nRequest-Id:${requestId}\nRequest-Timestamp:${ts}\nRequest-Target:${target}`
    if (body) comp += `\nDigest:${await sha256b64(raw)}`
    const r = await fetch(API + target, {
      method,
      headers: {
        'Client-Id': clientId, 'Request-Id': requestId, 'Request-Timestamp': ts,
        Signature: 'HMACSHA256=' + (await hmacb64(secret, comp)), 'Content-Type': 'application/json',
      },
      body: body ? raw : undefined,
    })
    return { ok: r.ok, data: await r.json().catch(() => ({})) }
  }

  const checkPaid = async (orderId: string) => {
    const { data } = await doku('GET', `/orders/v1/status/${orderId}`)
    const status = String(data?.transaction?.status ?? '').toUpperCase()
    return { paid: status === 'SUCCESS', status, amount: Number(data?.order?.amount) || 0 }
  }
  const markPaid = async (orderId: string, amount: number) => {
    const { data: o } = await admin.from('customer_orders').select('total_price, status').eq('id', orderId).maybeSingle()
    if (!o || o.status !== 'pending_payment') return
    if (Math.round(Number(o.total_price)) > amount) { console.error('doku amount mismatch', orderId); return }
    await admin.from('customer_orders').update({ status: 'pending', payment_method: 'doku' })
      .eq('id', orderId).eq('status', 'pending_payment')
    console.log('doku paid', orderId)
  }

  try {
    const rawBody = await req.text()

    // DOKU HTTP notification (server-to-server, signed).
    const sig = req.headers.get('Signature')
    if (sig && req.headers.get('Client-Id')) {
      const target = new URL(req.url).pathname.replace(/^\/doku-payment/, '/functions/v1/doku-payment')
      const comp = `Client-Id:${req.headers.get('Client-Id')}\nRequest-Id:${req.headers.get('Request-Id')}\nRequest-Timestamp:${req.headers.get('Request-Timestamp')}\nRequest-Target:${target}\nDigest:${await sha256b64(rawBody)}`
      const expected = 'HMACSHA256=' + (await hmacb64(secret, comp))
      if (req.headers.get('Client-Id') !== clientId || !safeEq(expected, sig)) {
        console.error('doku bad signature', target)
        return new Response('bad signature', { status: 401 })
      }
      const n = JSON.parse(rawBody || '{}')
      const inv = String(n?.order?.invoice_number ?? '')
      if (/^[0-9a-f-]{36}$/i.test(inv)) {
        const s = await checkPaid(inv)
        if (s.paid) await markPaid(inv, s.amount)
      }
      return new Response('OK')
    }

    const parsed = Body.safeParse(JSON.parse(rawBody || '{}'))
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400)
    const { action, order_id, return_url } = parsed.data

    // Caller must be able to see the order under their own RLS.
    const userSb = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: order } = await userSb.from('customer_orders').select('id, total_price, status, user_id').eq('id', order_id).maybeSingle()
    if (!order) return json({ error: 'Pesanan tidak ditemukan' }, 404)

    if (action === 'status') {
      const s = await checkPaid(order.id)
      if (s.paid) await markPaid(order.id, s.amount)
      return json({ paid: s.paid, status: s.status })
    }

    if (order.status !== 'pending_payment') return json({ error: 'Pesanan sudah dibayar atau tidak menunggu pembayaran' }, 400)
    const amount = Math.round(Number(order.total_price))
    const { data: cust } = await admin.from('customer_users').select('name, phone, email').eq('id', order.user_id).maybeSingle()
    const { ok, data } = await doku('POST', '/checkout/v1/payment', {
      order: {
        amount, invoice_number: order.id, currency: 'IDR',
        callback_url: safeReturnUrl(return_url), auto_redirect: true,
      },
      payment: { payment_due_date: 30 },
      customer: {
        id: String(order.user_id ?? order.id).slice(0, 50),
        name: (cust?.name || 'Pelanggan Zeger').slice(0, 255),
        phone: cust?.phone || undefined, email: cust?.email || undefined,
      },
    })
    const payUrl = data?.response?.payment?.url
    if (!ok || !payUrl) {
      console.error('doku create failed', JSON.stringify(data?.error ?? data?.message ?? data).slice(0, 500))
      return json({ error: 'Gagal membuat pembayaran DOKU' }, 502)
    }
    return json({ payment_url: payUrl, payment_id: order.id, amount })
  } catch (e) {
    console.error(e)
    return json({ error: 'Terjadi kesalahan pembayaran' }, 500)
  }
})
