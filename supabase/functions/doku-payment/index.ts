import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'
import { bookCustomerCourier } from '../_shared/courier-booking.ts'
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
  action: z.enum(['create', 'status', 'create_plan', 'status_plan', 'apply_order_voucher', 'create_crm_topup', 'status_crm_topup']),
  order_id: z.string().uuid().optional(),
  plan_id: z.string().uuid().optional(),
  purchase_id: z.string().uuid().optional(),
  topup_id: z.string().uuid().optional(),
  amount_idr: z.number().int().min(10000).max(50000000).optional(),
  voucher_code: z.string().min(3).max(80).optional(),
  return_url: z.string().url().max(500).optional(),
})

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  const clientId = Deno.env.get('DOKU_CLIENT_ID')
  const secret = Deno.env.get('DOKU_SECRET_KEY')
  if (!clientId || !secret) return json({ error: 'Pembayaran DOKU belum dikonfigurasi' }, 500)
  const API = Deno.env.get('DOKU_ENV') === 'sandbox' ? 'https://api-sandbox.doku.com' : 'https://api.doku.com'
  const url = Deno.env.get('SUPABASE_URL')
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !service) return json({ error: 'Pembayaran belum dikonfigurasi' }, 503)
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } })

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
    const { data: crmTopup } = await admin.from('crm_credit_topups').select('id,amount_idr,status').eq('id', orderId).maybeSingle()
    if (crmTopup) {
      if (crmTopup.status !== 'paid') {
        const { error } = await admin.rpc('crm_complete_credit_topup', { _topup_id: orderId, _paid_amount: amount })
        if (error) throw error
      }
      return
    }
    const { data: purchase } = await admin.from('plan_purchases').select('id,amount,status').eq('id',orderId).maybeSingle()
    if (purchase) {
      if (purchase.status !== 'paid') {
        const { error } = await admin.rpc('activate_plan_purchase', {_purchase:orderId,_amount:amount})
        if (error) throw error
      }
      return
    }
    const { data: o } = await admin.from('customer_orders').select('total_price, status').eq('id', orderId).maybeSingle()
    if (!o) return
    if (Math.round(Number(o.total_price)) !== amount) throw new Error('Nominal pembayaran tidak sesuai pesanan');
    if (o.status === 'pending_payment') {
      const { error } = await admin.from('customer_orders').update({ status: 'pending', payment_method: 'doku' })
        .eq('id', orderId).eq('status', 'pending_payment')
      if (error) throw error
    }
    // Await durable booking here, independent of the customer's browser/payment callback.
    // Duplicate status checks and notifications share the atomic booking claim.
    await bookCustomerCourier(admin, orderId, Deno.env.get('BITESHIP_API_KEY'))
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
        return new Response('bad signature', { status: 401, headers: corsHeaders })
      }
      const n = JSON.parse(rawBody || '{}')
      const inv = String(n?.order?.invoice_number ?? '')
      if (/^[0-9a-f-]{36}$/i.test(inv)) {
        const s = await checkPaid(inv)
        if (s.paid) await markPaid(inv, s.amount)
      }
      return new Response('OK', { headers: corsHeaders })
    }

    const parsed = Body.safeParse(JSON.parse(rawBody || '{}'))
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400)
    const { action, order_id, return_url, plan_id, purchase_id, topup_id, amount_idr, voucher_code } = parsed.data

    // Caller must be able to see the order under their own RLS.
    const userSb = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: identity, error: authError } = await userSb.auth.getUser()
    if (authError || !identity.user) return json({error:'Login diperlukan'},401)
    if (action === 'create_crm_topup' || action === 'status_crm_topup') {
      const [{ data: canCrm }, { data: tid }] = await Promise.all([
        userSb.rpc('crm_can_access'),
        userSb.rpc('current_tenant_id'),
      ])
      if (!canCrm || !tid) return json({ error: 'Tidak memiliki akses CRM' }, 403)
      if (action === 'status_crm_topup') {
        if (!topup_id) return json({ error: 'ID top-up wajib' }, 400)
        const { data: tp } = await admin.from('crm_credit_topups').select('id,tenant_id,status').eq('id', topup_id).eq('tenant_id', tid).maybeSingle()
        if (!tp) return json({ error: 'Top-up tidak ditemukan' }, 404)
        if (tp.status === 'paid') return json({ paid: true, status: 'SUCCESS' })
        const state = await checkPaid(tp.id)
        if (state.paid) await markPaid(tp.id, state.amount)
        return json({ paid: state.paid, status: state.status })
      }
      const amt = Math.round(Number(amount_idr || 0))
      if (amt < 10000 || amt > 50000000) return json({ error: 'Nominal top-up Rp10.000 – Rp50.000.000' }, 400)
      const { data: tenant } = await admin.from('tenants').select('name').eq('id', tid).maybeSingle()
      const { data: topup, error: topupErr } = await admin.from('crm_credit_topups').insert({
        tenant_id: tid, amount_idr: amt, status: 'pending', payment_method: 'doku', created_by: identity.user.id,
      }).select().single()
      if (topupErr || !topup) throw topupErr || new Error('Gagal membuat top-up')
      const callback = new URL(safeReturnUrl(return_url || 'https://zeger-mobile-app.lovable.app/crm/campaigns'))
      callback.searchParams.set('topup_payment', topup.id)
      const { ok, data } = await doku('POST', '/checkout/v1/payment', {
        order: { amount: amt, invoice_number: topup.id, currency: 'IDR', callback_url: callback.toString(), auto_redirect: true },
        payment: { payment_due_date: 30 },
        customer: { id: String(tid).slice(0, 50), name: (tenant?.name || 'Tenant FlowF&B').slice(0, 255), email: identity.user.email || undefined },
      })
      const paymentUrl = data?.response?.payment?.url
      if (!ok || !paymentUrl) return json({ error: 'Pembayaran DOKU belum dapat dibuat' }, 502)
      await admin.from('crm_credit_topups').update({ payment_url: paymentUrl }).eq('id', topup.id)
      return json({ payment_url: paymentUrl, topup_id: topup.id, amount_idr: amt })
    }
    if (action === 'create_plan' || action === 'status_plan') {
      const { data: member } = await userSb.from('customer_users').select('id,tenant_id,name,phone,email').eq('user_id',identity.user.id).eq('is_active',true).maybeSingle()
      if (!member) return json({error:'Member tidak ditemukan'},403)
      if (action === 'status_plan') {
        if (!purchase_id) return json({error:'Pembelian wajib'},400)
        const { data: purchase } = await userSb.from('plan_purchases').select('id,status').eq('id',purchase_id).eq('member_id',member.id).maybeSingle()
        if (!purchase) return json({error:'Pembelian tidak ditemukan'},404)
        if (purchase.status === 'paid') return json({paid:true,status:'SUCCESS'})
        const state = await checkPaid(purchase.id)
        if (state.paid) await markPaid(purchase.id,state.amount)
        return json({paid:state.paid,status:state.status})
      }
      if (!plan_id) return json({error:'Paket wajib'},400)
      const { data: plan } = await userSb.from('subscription_plans').select('*').eq('id',plan_id).eq('tenant_id',member.tenant_id).eq('is_active',true).maybeSingle()
      if (!plan || Number(plan.price)<=0) return json({error:'Paket berbayar tidak tersedia'},400)
      const benefits = Array.isArray(plan.benefits) ? plan.benefits as any[] : []
      if (!benefits.length || benefits.some(b => !['free_product','fixed','percentage'].includes(b.kind) || !Number.isInteger(b.qty) || b.qty<1 || b.qty>1000 || (b.kind==='free_product' ? !b.product_id : Number(b.value)<=0))) return json({error:'Benefit paket belum lengkap. Hubungi pengelola untuk mengatur menu dan nilai benefit.'},400)
      if (!Number.isInteger(plan.period_days) || plan.period_days < 1 || benefits.some(b => b.kind==='percentage' && Number(b.value)>100 || Number(b.min_transaction || 0)<0 || Number(b.max_discount || 0)<0)) return json({error:'Aturan paket tidak valid'},400)
      for (const b of benefits.filter(b => b.kind==='free_product')) {
        const {data:product} = await admin.from('products').select('id').eq('id',b.product_id).eq('tenant_id',member.tenant_id).eq('is_active',true).maybeSingle()
        if (!product) return json({error:'Menu benefit tidak tersedia untuk bisnis ini'},400)
      }
      const { data: active } = await userSb.from('customer_subscriptions').select('id').eq('user_id',member.id).eq('status','active').gt('ends_at',new Date().toISOString()).limit(1)
      if (active?.length) return json({error:'Paket member masih aktif'},409)
      // Reuse one checkout so repeat taps cannot create duplicate payments.
      const { data: existing } = await admin.from('plan_purchases').select('*').eq('member_id',member.id).eq('plan_id',plan.id).eq('status','pending').gt('created_at',new Date(Date.now()-25*60000).toISOString()).order('created_at',{ascending:false}).limit(1).maybeSingle()
      if (existing?.payment_url) return json({payment_url:existing.payment_url,payment_id:existing.id,amount:existing.amount})
      const { data: purchase, error: createError } = await admin.from('plan_purchases').insert({member_id:member.id,tenant_id:member.tenant_id,plan_id:plan.id,amount:Number(plan.price),plan_name:plan.name,period_days:plan.period_days,benefits:plan.benefits}).select().single()
      if (createError || !purchase) throw createError || new Error('Pembelian gagal')
      const callback = new URL(safeReturnUrl(return_url)); callback.searchParams.set('tab','subscription'); callback.searchParams.set('plan_payment',purchase.id)
      const {ok,data} = await doku('POST','/checkout/v1/payment', {order:{amount:purchase.amount,invoice_number:purchase.id,currency:'IDR',callback_url:callback.toString(),auto_redirect:true},payment:{payment_due_date:30},customer:{id:member.id,name:member.name || 'Member Zeger',phone:member.phone || undefined,email:member.email || undefined}})
      const paymentUrl = data?.response?.payment?.url
      if (!ok || !paymentUrl) return json({error:'Pembayaran DOKU belum dapat dibuat'},502)
      const {error: saveError} = await admin.from('plan_purchases').update({payment_url:paymentUrl,updated_at:new Date().toISOString()}).eq('id',purchase.id)
      if (saveError) throw saveError
      return json({payment_url:paymentUrl,payment_id:purchase.id,amount:purchase.amount})
    }
    if (!order_id) return json({error:'Pesanan wajib'},400)
    const { data: order } = await userSb.from('customer_orders').select('id, total_price, status, user_id').eq('id', order_id).maybeSingle()
    if (!order) return json({ error: 'Pesanan tidak ditemukan' }, 404)

    if (action === 'apply_order_voucher') {
      if (!voucher_code) return json({error:'Voucher wajib'},400)
      const {data:member} = await userSb.from('customer_users').select('id').eq('user_id',identity.user.id).eq('id',order.user_id).maybeSingle()
      if (!member) return json({error:'Pesanan bukan milik member'},403)
      const {data:total,error} = await admin.rpc('apply_order_member_voucher',{_order:order.id,_member:member.id,_code:voucher_code})
      if (error) return json({error:error.message},400)
      return json({total_price:total})
    }
    if (action === 'status') {
      const s = await checkPaid(order.id)
      if (s.paid) await markPaid(order.id, s.amount)
      return json({ paid: s.paid, status: s.status })
    }

    if (order.status !== 'pending_payment') return json({ error: 'Pesanan sudah dibayar atau tidak menunggu pembayaran' }, 400)
    const amount = Math.round(Number(order.total_price))
    if (amount === 0) {
      const {error} = await admin.from('customer_orders').update({status:'pending',payment_method:'voucher'}).eq('id',order.id).eq('status','pending_payment')
      if (error) throw error
      await bookCustomerCourier(admin, order.id, Deno.env.get('BITESHIP_API_KEY'))
      return json({paid:true,amount:0})
    }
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
