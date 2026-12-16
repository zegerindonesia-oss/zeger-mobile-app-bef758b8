import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { adminClientOptions, selectAdminKey } from '../_shared/customer-admin-client.ts';
import { entryState } from '../_shared/customer-access.ts';

const phone = z.string().regex(/^[0-9]{8,15}$/);
const pin = z.string().regex(/^[0-9]{6}$/);
const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('check'), phone }),
  z.object({ action: z.literal('login'), phone, pin }),
  z.object({ action: z.literal('register'), phone, pin, name: z.string().trim().min(2).max(80) }),
  z.object({ action: z.literal('activate'), phone, pin, code: z.string().regex(/^[A-Fa-f0-9]{8}$/).optional() }),
  z.object({ action: z.literal('issue'), memberId: z.string().uuid(), ownershipConfirmed: z.literal(true) }),
]);
const reply = (status: number, body: unknown) => Response.json(body, { status, headers: corsHeaders });
const hash = async (value: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))).map(x => x.toString(16).padStart(2, '0')).join('');

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return reply(405, { error: 'Metode tidak didukung' });
  try {
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return reply(400, { error: 'Periksa nomor HP, PIN 6 digit, atau kode aktivasi.' });
    const body = parsed.data;
    const url = Deno.env.get('SUPABASE_URL');
    const anon = Deno.env.get('SUPABASE_ANON_KEY');
    const key = selectAdminKey(Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), Deno.env.get('STAFF_AUTH_ADMIN_KEY'));
    if (!url || !anon || !key) return reply(503, { error: 'Layanan akun belum tersedia. Hubungi Zeger Care.' });
    const admin = createClient(url, key, adminClientOptions(key));
    const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    if (body.action === 'issue') {
      const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
      if (!token) return reply(401, { error: 'Silakan masuk kembali.' });
      const { data, error } = await auth.auth.getUser(token);
      if (error || !data.user) return reply(401, { error: 'Sesi tidak valid.' });
      const result = await admin.rpc('issue_customer_access_code', { _member: body.memberId, _ownership_confirmed: true, _actor: data.user.id });
      if (result.error) return reply(403, { error: result.error.message });
      return reply(200, result.data);
    }
    const ip = req.headers.get('cf-connecting-ip') || req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const scope = body.action === 'activate' ? 'code' : body.action === 'check' ? 'check' : 'login';
    for (const value of [`ip:${await hash(ip)}`, `${scope}:${await hash(body.phone)}`]) {
      const limited = await admin.rpc('customer_access_rate', { _scope: value });
      if (limited.error) return reply(503, { error: 'Layanan akun belum tersedia. Hubungi Zeger Care.' });
      if (!limited.data) return reply(429, { error: 'Terlalu banyak percobaan. Coba lagi dalam 15 menit.' });
    }
    const lookup = await admin.rpc('customer_access_lookup', { _phone: body.phone });
    if (lookup.error) return reply(503, { error: 'Nomor belum bisa diperiksa. Coba lagi nanti.' });
    let account = lookup.data;
    const state = entryState(account?.state);
    if (body.action === 'check') return reply(200, { state });
    if (state === 'support') return reply(409, { error: 'Hubungi Zeger Care untuk bantuan akun ini.', state });
    if (body.action === 'login' && state !== 'pin') return reply(409, { error: 'Aktifkan akun terlebih dahulu, lalu buat PIN.', state });
    let createdId: string | undefined;
    if (body.action === 'register') {
      if (state !== 'register') return reply(409, { error: 'Nomor sudah tercatat. Lanjutkan melalui aktivasi atau masuk.', state });
      const created = await admin.auth.admin.createUser({ email: `${body.phone}@member.zegercoffee.com`, password: body.pin, email_confirm: true, user_metadata: { phone: body.phone, pin_set: true } });
      if (created.error || !created.data.user) return reply(409, { error: 'Nomor belum dapat didaftarkan. Cek nomor kembali atau hubungi Zeger Care.' });
      createdId = created.data.user.id;
      account = { email: created.data.user.email, user_id: createdId };
    }
    if (body.action === 'activate') {
      if (state !== 'activate') return reply(409, { error: 'Nomor ini sudah punya PIN. Masuk dengan PIN.', state });
      if (!body.code) {
        // First app sign-in for a cashier-registered member: no existing login to take over.
        if (!account?.member_id || account?.user_id) return reply(409, { error: 'Gunakan Lupa PIN untuk akun ini.', state });
        const code = Array.from(crypto.getRandomValues(new Uint8Array(4))).map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase();
        const ins = await admin.from('customer_access_codes').insert({ member_id: account.member_id, token_hash: await hash(code), created_by: account.member_id });
        if (ins.error) return reply(503, { error: 'Belum bisa membuat PIN. Coba lagi.' });
        body.code = code;
      }
      const claim = await admin.rpc('claim_customer_access_code', { _phone: body.phone, _code: body.code.toUpperCase() });
      if (claim.error || !claim.data) return reply(400, { error: 'Kode salah, sudah dipakai, atau kedaluwarsa. Minta kode baru ke Zeger Care.' });
      account = claim.data;
      if (!account.user_id) {
        const created = await admin.auth.admin.createUser({ email: `${body.phone}@member.zegercoffee.com`, password: body.pin, email_confirm: true, user_metadata: { phone: body.phone, pin_set: true } });
        if (created.error || !created.data.user) return reply(409, { error: 'Aktivasi belum berhasil. Minta kode baru ke Zeger Care.' });
        createdId = created.data.user.id;
        account = { ...account, user_id: createdId, email: created.data.user.email };
      } else {
        const updated = await admin.auth.admin.updateUserById(account.user_id, { password: body.pin });
        if (updated.error) return reply(409, { error: 'PIN belum dapat disimpan. Minta kode baru ke Zeger Care.' });
      }
      const finished = await admin.rpc('finish_customer_access', { _claim: account.claim_id, _user: account.user_id });
      if (finished.error) {
        if (createdId) await admin.auth.admin.deleteUser(createdId);
        return reply(409, { error: 'Akun belum dapat dihubungkan. Hubungi Zeger Care; poin tetap tersimpan.' });
      }
    }
    const credentials = account.email ? { email: account.email, password: body.pin } : { phone: account.phone, password: body.pin };
    const signed = await auth.auth.signInWithPassword(credentials);
    if (signed.error || !signed.data.session) {
      if (createdId && body.action === 'register') await admin.auth.admin.deleteUser(createdId);
      return reply(401, { error: body.action === 'login' ? 'PIN belum sesuai. Coba lagi atau pilih Lupa PIN.' : 'Akun sudah disiapkan, tetapi belum dapat masuk. Hubungi Zeger Care.' });
    }
    const verified = await auth.auth.getUser(signed.data.session.access_token);
    if (verified.error || verified.data.user?.id !== account.user_id) return reply(401, { error: 'Sesi belum dapat diverifikasi.' });
    if (body.action === 'register') {
      const linked = await auth.rpc('ensure_pin_customer', { _name: body.name });
      if (linked.error) {
        await auth.auth.signOut();
        if (createdId) await admin.auth.admin.deleteUser(createdId);
        return reply(409, { error: 'Nomor sudah tercatat. Hubungi Zeger Care untuk aktivasi; poin tetap aman.', state: 'activate' });
      }
    }
    return reply(200, { session: { access_token: signed.data.session.access_token, refresh_token: signed.data.session.refresh_token } });
  } catch {
    return reply(500, { error: 'Belum bisa melanjutkan. Coba lagi atau hubungi Zeger Care.' });
  }
});