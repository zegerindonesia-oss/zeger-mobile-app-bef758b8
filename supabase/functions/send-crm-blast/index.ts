import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

const Body = z.object({
  channel: z.enum(['whatsapp_meta', 'email_api']),
  title: z.string().trim().min(2).max(160),
  message_body: z.string().trim().min(2).max(4000),
  template_name: z.string().trim().max(120).optional(),
  template_lang: z.string().trim().max(16).optional(),
  voucher_code: z.string().trim().max(60).optional(),
  targets: z.array(z.object({
    id: z.string().uuid(),
    name: z.string().nullable().optional(),
    destination: z.string().trim().min(4).max(200),
  })).min(1).max(2000),
})

const fillMessage = (template: string, name?: string | null, voucher?: string) =>
  template
    .replace(/\{nama\}/gi, (name || 'Pelanggan').trim().split(/\s+/)[0] || 'Pelanggan')
    .replace(/\{voucher\}/gi, voucher || '')

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Metode tidak didukung' }, 405)

  const url = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !anonKey || !serviceKey) return json({ error: 'Konfigurasi server belum lengkap' }, 503)

  const userSb = createClient(url, anonKey, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const { data: identity, error: authErr } = await userSb.auth.getUser()
  if (authErr || !identity.user) return json({ error: 'Login diperlukan' }, 401)

  const [{ data: canCrm }, { data: tid }] = await Promise.all([
    userSb.rpc('crm_can_access'),
    userSb.rpc('current_tenant_id'),
  ])
  if (!canCrm || !tid) return json({ error: 'Tidak memiliki akses CRM' }, 403)

  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return json({ error: 'Data kampanye tidak valid' }, 400)
  const { channel, title, message_body, template_name, template_lang, voucher_code, targets } = parsed.data

  // Check provider credentials BEFORE deducting any balance
  const metaPhoneId = Deno.env.get('META_WA_PHONE_NUMBER_ID')
  const metaToken = Deno.env.get('META_WA_ACCESS_TOKEN')
  const resendKey = Deno.env.get('RESEND_API_KEY')
  const resendFrom = Deno.env.get('RESEND_FROM_EMAIL') || 'FlowF&B <promo@flowsstack.com>'

  if (channel === 'whatsapp_meta' && (!metaPhoneId || !metaToken)) {
    return json({
      error: 'Kredensial Meta WhatsApp Cloud API (META_WA_PHONE_NUMBER_ID & META_WA_ACCESS_TOKEN) belum diisi di Supabase Secrets. Saldo Anda tidak terpotong.',
      code: 'PROVIDER_NOT_CONFIGURED',
    }, 503)
  }
  if (channel === 'email_api' && !resendKey) {
    return json({
      error: 'Kredensial Email Blast (RESEND_API_KEY) belum diisi di Supabase Secrets. Saldo Anda tidak terpotong.',
      code: 'PROVIDER_NOT_CONFIGURED',
    }, 503)
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

  // Ensure wallet exists and check balance
  await admin.from('tenant_messaging_wallets').upsert({ tenant_id: tid }, { onConflict: 'tenant_id', ignoreDuplicates: true })
  const { data: wallet, error: walletErr } = await admin.from('tenant_messaging_wallets').select('*').eq('tenant_id', tid).single()
  if (walletErr || !wallet) return json({ error: 'Dompet saldo tidak ditemukan' }, 500)

  const unitPrice = channel === 'whatsapp_meta' ? Number(wallet.wa_unit_price_idr || 900) : Number(wallet.email_unit_price_idr || 40)
  const totalCost = targets.length * unitPrice
  const currentBalance = Number(wallet.balance_idr || 0)
  if (currentBalance < totalCost) {
    return json({
      error: `Saldo tidak mencukupi. Dibutuhkan Rp${totalCost.toLocaleString('id-ID')}, saldo saat ini Rp${currentBalance.toLocaleString('id-ID')}.`,
      code: 'INSUFFICIENT_BALANCE',
    }, 402)
  }

  // Debit wallet upfront
  const balanceAfterDebit = currentBalance - totalCost
  const { error: debitErr } = await admin
    .from('tenant_messaging_wallets')
    .update({ balance_idr: balanceAfterDebit, updated_at: new Date().toISOString() })
    .eq('tenant_id', tid)
    .gte('balance_idr', totalCost)
  if (debitErr) return json({ error: 'Gagal memotong saldo' }, 500)

  const { data: campaign, error: campErr } = await admin
    .from('crm_campaigns')
    .insert({
      tenant_id: tid,
      channel,
      title,
      message_body,
      template_name: template_name || null,
      voucher_code: voucher_code || null,
      target_count: targets.length,
      unit_price_idr: unitPrice,
      total_cost_idr: totalCost,
      status: 'sending',
      created_by: identity.user.id,
    })
    .select()
    .single()
  if (campErr || !campaign) return json({ error: 'Gagal membuat catatan kampanye' }, 500)

  await admin.from('messaging_credit_ledger').insert({
    tenant_id: tid,
    change_idr: -totalCost,
    balance_after_idr: balanceAfterDebit,
    kind: 'blast_debit',
    reference_id: campaign.id,
    description: `Blast ${channel === 'whatsapp_meta' ? 'WhatsApp Resmi' : 'Email Resmi'}: ${title} (${targets.length} target)`,
    created_by: identity.user.id,
  })

  let sentCount = 0
  let failedCount = 0
  const recipientRows: any[] = []

  for (const t of targets) {
    const rendered = fillMessage(message_body, t.name, voucher_code)
    try {
      if (channel === 'whatsapp_meta') {
        const waPayload = template_name
          ? {
              messaging_product: 'whatsapp',
              to: t.destination.replace(/\D/g, ''),
              type: 'template',
              template: {
                name: template_name,
                language: { code: template_lang || 'id' },
                components: [
                  {
                    type: 'body',
                    parameters: [
                      { type: 'text', text: (t.name || 'Pelanggan').trim().split(/\s+/)[0] || 'Pelanggan' },
                      ...(voucher_code ? [{ type: 'text', text: voucher_code }] : []),
                    ],
                  },
                ],
              },
            }
          : {
              messaging_product: 'whatsapp',
              to: t.destination.replace(/\D/g, ''),
              type: 'text',
              text: { body: rendered },
            }

        const resp = await fetch(`https://graph.facebook.com/v21.0/${metaPhoneId}/messages`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${metaToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(waPayload),
        })
        const resJson = await resp.json().catch(() => ({}))
        if (!resp.ok) throw new Error(resJson?.error?.message || `Meta API HTTP ${resp.status}`)
        sentCount++
        recipientRows.push({
          campaign_id: campaign.id, tenant_id: tid, customer_id: t.id, customer_name: t.name || null,
          destination: t.destination, status: 'sent', provider_message_id: resJson?.messages?.[0]?.id || null, sent_at: new Date().toISOString(),
        })
      } else {
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: resendFrom,
            to: [t.destination],
            subject: title,
            text: rendered,
          }),
        })
        const resJson = await resp.json().catch(() => ({}))
        if (!resp.ok) throw new Error(resJson?.message || `Resend HTTP ${resp.status}`)
        sentCount++
        recipientRows.push({
          campaign_id: campaign.id, tenant_id: tid, customer_id: t.id, customer_name: t.name || null,
          destination: t.destination, status: 'sent', provider_message_id: resJson?.id || null, sent_at: new Date().toISOString(),
        })
      }
    } catch (e: any) {
      failedCount++
      recipientRows.push({
        campaign_id: campaign.id, tenant_id: tid, customer_id: t.id, customer_name: t.name || null,
        destination: t.destination, status: 'failed', error_message: String(e?.message || 'Gagal kirim').slice(0, 300),
      })
    }
  }

  if (recipientRows.length) {
    await admin.from('crm_campaign_recipients').insert(recipientRows)
  }

  // Automatically refund failed deliveries
  let finalBalance = balanceAfterDebit
  const refundAmount = failedCount * unitPrice
  if (refundAmount > 0) {
    const { data: updatedWallet } = await admin
      .from('tenant_messaging_wallets')
      .update({ balance_idr: balanceAfterDebit + refundAmount, updated_at: new Date().toISOString() })
      .eq('tenant_id', tid)
      .select('balance_idr')
      .single()
    finalBalance = Number(updatedWallet?.balance_idr ?? (balanceAfterDebit + refundAmount))
    await admin.from('messaging_credit_ledger').insert({
      tenant_id: tid,
      change_idr: refundAmount,
      balance_after_idr: finalBalance,
      kind: 'blast_refund',
      reference_id: campaign.id,
      description: `Refund otomatis ${failedCount} pesan gagal kirim (${title})`,
      created_by: identity.user.id,
    })
  }

  const finalCost = sentCount * unitPrice
  await admin
    .from('crm_campaigns')
    .update({
      sent_count: sentCount,
      failed_count: failedCount,
      total_cost_idr: finalCost,
      status: sentCount > 0 ? 'completed' : 'failed',
    })
    .eq('id', campaign.id)

  return json({
    success: true,
    campaign_id: campaign.id,
    sent_count: sentCount,
    failed_count: failedCount,
    total_cost_idr: finalCost,
    refunded_idr: refundAmount,
    balance_idr: finalBalance,
  })
})

