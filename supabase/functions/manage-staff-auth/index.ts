import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { canManageAccount } from './access.ts';
import { adminClientOptions, selectAdminKey } from './client-options.ts';

const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('reset'), profileId: z.string().uuid(), password: z.string().min(6).max(72) }),
  z.object({ action: z.literal('create'), email: z.string().email().max(254), password: z.string().min(6).max(72), full_name: z.string().trim().min(1).max(150), phone: z.string().max(30).optional(), role: z.string().max(50), branch_id: z.string().uuid().nullable(), app_access_type: z.enum(['web_backoffice', 'pos_app', 'rider_app']) }),
]);
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return reply(405, { error: 'Metode tidak didukung' });
  try {
    const key = selectAdminKey(Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), Deno.env.get('STAFF_AUTH_ADMIN_KEY'));
    const url = Deno.env.get('SUPABASE_URL');
    const authKey = Deno.env.get('SUPABASE_ANON_KEY');
    if (!key || !url || !authKey) return reply(503, { error: 'Akses admin Supabase belum dikonfigurasi' });
    const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    if (!token) return reply(401, { error: 'Silakan login kembali' });
    const caller = createClient(url, authKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const { data: auth, error: authError } = await caller.auth.getUser(token);
    if (authError || !auth.user) return reply(401, { error: 'Sesi login tidak valid' });
    const admin = createClient(url, key, adminClientOptions(key));
    const [{ data: actor, error: roleError }, { data: profile, error: profileError }] = await Promise.all([
      admin.from('user_roles').select('*').eq('user_id', auth.user.id).maybeSingle(),
      admin.from('profiles').select('is_active,tenant_id').eq('user_id', auth.user.id).maybeSingle(),
    ]);
    if (roleError || profileError) {
      console.error('Staff auth permission lookup failed', { roleCode: roleError?.code, profileCode: profileError?.code });
      return reply(503, { error: 'Pemeriksaan akses admin gagal; silakan coba lagi atau periksa konfigurasi admin Supabase' });
    }
    if (!actor || !profile?.is_active || actor.tenant_id !== profile.tenant_id) return reply(403, { error: 'Anda tidak berwenang mengelola password staf' });
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return reply(400, { error: 'Data tidak valid; password minimal 6 karakter' });
    const body = parsed.data;
    if (body.action === 'reset') {
      const { data: target, error: targetError } = await admin.from('profiles').select('user_id,tenant_id,branch_id,role').eq('id', body.profileId).maybeSingle();
      if (targetError || !target?.user_id) return reply(404, { error: 'Akun staf tidak ditemukan' });
      const { data: targetRole } = await admin.from('user_roles').select('*').eq('user_id', target.user_id).maybeSingle();
      if (!targetRole || !canManageAccount(actor, targetRole) || !canManageAccount(actor, target)) return reply(403, { error: 'Akun ini berada di luar hak pengelolaan Anda' });
      const { error } = await admin.auth.admin.updateUserById(target.user_id, { password: body.password, email_confirm: true });
      if (error) return reply(error.status || 400, { error: error.message });
      return reply(200, { success: true });
    }
    const target = { user_id: '', role: body.role, tenant_id: actor.tenant_id, branch_id: body.branch_id };
    if (!canManageAccount(actor, target)) return reply(403, { error: 'Role atau cabang berada di luar hak pengelolaan Anda' });
    if (!body.branch_id && !['ho_admin', 'ho_owner', 'ho_staff', 'finance', '1_HO_Admin', '1_HO_Owner'].includes(body.role)) return reply(400, { error: 'Pilih cabang untuk staf' });
    if (body.branch_id) {
      const { data: branch } = await admin.from('branches').select('tenant_id,is_active').eq('id', body.branch_id).maybeSingle();
      if (!branch?.is_active || branch.tenant_id !== actor.tenant_id) return reply(403, { error: 'Cabang tidak valid' });
    }
    const { data: created, error } = await admin.auth.admin.createUser({ email: body.email.trim().toLowerCase(), password: body.password, email_confirm: true, user_metadata: { full_name: body.full_name, phone: body.phone } });
    if (error || !created.user) return reply(error?.status || 400, { error: error?.message || 'Akun gagal dibuat' });
    // The existing signup trigger may already have inserted a customer profile.
    const { data: staffProfile, error: saveError } = await admin.from('profiles').upsert({ user_id: created.user.id, full_name: body.full_name, phone: body.phone || null, role: body.role, tenant_id: actor.tenant_id, branch_id: body.branch_id, app_access_type: body.app_access_type, is_active: true }, { onConflict: 'user_id' }).select().single();
    const { error: grantError } = saveError ? { error: saveError } : await admin.from('user_roles').insert({ ...target, user_id: created.user.id });
    if (saveError || grantError) {
      await admin.auth.admin.deleteUser(created.user.id);
      return reply(500, { error: 'Profil staf gagal dibuat; silakan coba lagi' });
    }
    return reply(200, { success: true, profile: staffProfile });
  } catch {
    return reply(500, { error: 'Pengaturan akun gagal; silakan coba lagi' });
  }
});