import { supabase } from '@/integrations/supabase/client';
export { intlPhoneDigits, validCustomerPin, entryState } from '../../supabase/functions/_shared/customer-access';

export class CustomerAccessError extends Error {
  constructor(message: string, public state?: string) { super(message); }
}

export async function requestCustomerAccess(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('customer-access', { body });
  if (error) {
    const response = 'context' in error && error.context instanceof Response ? await error.context.json().catch(() => null) : null;
    throw new CustomerAccessError(response?.error || 'Layanan akun belum tersedia. Coba lagi atau hubungi Zeger Care.', response?.state);
  }
  if (data?.error) throw new CustomerAccessError(data.error, data.state);
  return data;
}

export async function acceptCustomerSession(data: { session?: { access_token: string; refresh_token: string } }) {
  if (!data?.session) throw new CustomerAccessError('Sesi belum tersedia. Coba masuk kembali.');
  const { error } = await supabase.auth.setSession(data.session);
  if (error) throw new CustomerAccessError('Sesi belum dapat disimpan. Coba masuk kembali.');
  const verified = await supabase.auth.getUser();
  if (verified.error || !verified.data.user) {
    await supabase.auth.signOut();
    throw new CustomerAccessError('Sesi berakhir. Silakan masuk kembali.');
  }
}