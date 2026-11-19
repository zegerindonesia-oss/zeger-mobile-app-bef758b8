import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.55.0';

/** Validates the caller's session token server-side. Returns the auth user id or null. */
export async function getCallerId(req: Request): Promise<string | null> {
  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return null;
  const client = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY')!,
    { global: { headers: { Authorization: auth } }, auth: { persistSession: false } },
  );
  const { data, error } = await client.auth.getUser(auth.slice(7));
  if (error || !data?.user) return null;
  return data.user.id;
}
