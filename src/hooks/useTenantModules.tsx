import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';

export const ALL_MODULES = ['pos', 'table', 'kds', 'queue', 'bom', 'loyalty', 'rider', 'customer_app', 'voice', 'invoice', 'finance'];

interface TenantInfo {
  uid: string;
  modules: string[];
  isPlatformOwner: boolean;
  tenantName: string | null;
  plan: string | null;
  subscriptionStatus: string | null;
  trialEndsAt: string | null;
}

let cache: TenantInfo | null = null;

/**
 * Active SaaS modules and tenant metadata for the signed-in user's tenant.
 * Falls back to all modules (Zeger pilot behaviour) when the tenant row is unreadable.
 */
export const useTenantModules = () => {
  const { user } = useAuth();
  const [info, setInfo] = useState<TenantInfo>(
    cache && cache.uid === user?.id
      ? cache
      : {
          uid: user?.id || '',
          modules: ALL_MODULES,
          isPlatformOwner: false,
          tenantName: null,
          plan: null,
          subscriptionStatus: null,
          trialEndsAt: null,
        }
  );

  useEffect(() => {
    if (!user) return;
    if (cache?.uid === user.id) { setInfo(cache); return; }
    let alive = true;
    (async () => {
      const { data: tid } = await (supabase.rpc as any)('current_tenant_id');
      if (!tid) return;
      // Freemium fallback: expired trials drop to Free on the server.
      await (supabase.rpc as any)('downgrade_expired_trials');
      const { data } = await (supabase.from as any)('tenants')
        .select('name, plan, modules, subscription_status, trial_ends_at, is_platform_owner')
        .eq('id', tid)
        .maybeSingle();
      const trialOver = data?.subscription_status === 'trial' && data?.trial_ends_at && new Date(data.trial_ends_at).getTime() < Date.now();
      const mods: string[] = trialOver ? ['pos'] : data?.modules?.length ? data.modules : ALL_MODULES;
      const next: TenantInfo = {
        uid: user.id,
        modules: mods,
        isPlatformOwner: Boolean(data?.is_platform_owner),
        tenantName: data?.name ?? null,
        plan: data?.plan ?? null,
        subscriptionStatus: data?.subscription_status ?? null,
        trialEndsAt: data?.trial_ends_at ?? null,
      };
      cache = next;
      if (alive) setInfo(next);
    })();
    return () => { alive = false; };
  }, [user?.id]);

  const hasModule = (m?: string) => !m || info.modules.includes(m);
  return {
    modules: info.modules,
    hasModule,
    isPlatformOwner: info.isPlatformOwner,
    tenantName: info.tenantName,
    plan: info.plan,
    subscriptionStatus: info.subscriptionStatus,
    trialEndsAt: info.trialEndsAt,
  };
};
