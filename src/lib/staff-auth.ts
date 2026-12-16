import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

export async function manageStaffAuth(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('manage-staff-auth', { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const details = await error.context.json().catch(() => null);
      throw new Error(details?.error || 'Pengaturan akun gagal');
    }
    throw new Error(error.message);
  }
  if (!data?.success) throw new Error(data?.error || 'Pengaturan akun gagal');
  return data;
}