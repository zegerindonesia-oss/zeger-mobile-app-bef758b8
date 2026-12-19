import { useEffect, useState, useCallback, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';

/** Offline POS sale queue: sales are stored locally and pushed when internet returns. */
const KEY = 'pos_offline_sales_v1';
const LAST_SYNC_KEY = 'pos_last_offline_sync_at';
const AUTO_SYNC_KEY = 'pos_auto_sync_enabled';
const EVT = 'pos-offline-queue-changed';
const NET_EVT = 'pos-connectivity-changed';
export const DATA_SYNCED_EVT = 'pos-data-synced';

export interface OfflineSale {
  id: string;
  created_at: string;
  tx: Record<string, any>;
  items: Record<string, any>[];
  branch_id: string;
  stock: { product_id: string; qty: number }[];
  attempts?: number;
  last_error?: string | null;
}

/* ---------- Safe Local Cache Helpers ---------- */
export const saveOfflineCache = (key: string, data: unknown) => {
  try {
    localStorage.setItem(`pos_cache_${key}`, JSON.stringify(data));
  } catch {
    /* ignore quota errors */
  }
};

export const loadOfflineCache = <T>(key: string): T | null => {
  try {
    const raw = localStorage.getItem(`pos_cache_${key}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
};

/* ---------- Network Detection Helpers ---------- */
export const isNetworkError = (err: unknown): boolean => {
  if (!navigator.onLine) return true;
  if (!err) return false;
  const msg = String((err as any)?.message || (err as any)?.details || err).toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('timeout') ||
    msg.includes('aborted') ||
    msg.includes('err_internet_disconnected') ||
    msg.includes('err_name_not_resolved') ||
    msg.includes('err_connection') ||
    msg.includes('fetch failed')
  );
};

let lastKnownOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

const emitConnectivity = (online: boolean) => {
  lastKnownOnline = online;
  window.dispatchEvent(new CustomEvent(NET_EVT, { detail: { online } }));
};

export const reportNetworkFailure = () => {
  if (lastKnownOnline) emitConnectivity(false);
};

export const reportNetworkSuccess = () => {
  if (!lastKnownOnline) emitConnectivity(true);
};

/**
 * Lightweight real reachability check to Supabase (navigator.onLine can falsely stay true
 * on dead Wi-Fi or captive portals).
 */
let checkPromise: Promise<boolean> | null = null;
export const checkServerReachable = async (timeoutMs = 4500): Promise<boolean> => {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    emitConnectivity(false);
    return false;
  }
  if (checkPromise) return checkPromise;
  checkPromise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const { error } = await supabase
        .from('branches')
        .select('id')
        .limit(1)
        .abortSignal(controller.signal);
      if (error && isNetworkError(error)) {
        emitConnectivity(false);
        return false;
      }
      emitConnectivity(true);
      return true;
    } catch {
      emitConnectivity(false);
      return false;
    } finally {
      clearTimeout(timer);
      checkPromise = null;
    }
  })();
  return checkPromise;
};

/* ---------- Queue Storage ---------- */
export const getOfflineSales = (): OfflineSale[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]');
  } catch {
    return [];
  }
};

const saveQueue = (l: OfflineSale[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(l));
  } catch {
    /* ignore quota errors */
  }
  window.dispatchEvent(new Event(EVT));
};

export const enqueueOfflineSale = (s: OfflineSale) => {
  const current = getOfflineSales().filter((x) => x.id !== s.id);
  saveQueue([...current, { ...s, attempts: s.attempts ?? 0, last_error: s.last_error ?? null }]);

  // Optimistically reduce cached local inventory so stock badges stay accurate while offline
  if (s.branch_id && s.stock?.length) {
    const cached = loadOfflineCache<Record<string, number>>(`inventory_${s.branch_id}`);
    if (cached) {
      const next = { ...cached };
      for (const it of s.stock) {
        if (it.product_id && it.product_id in next) {
          next[it.product_id] = Math.max(0, Number(next[it.product_id] || 0) - it.qty);
        }
      }
      saveOfflineCache(`inventory_${s.branch_id}`, next);
    }
  }
};

export const getLastOfflineSync = (): Date | null => {
  try {
    const raw = localStorage.getItem(LAST_SYNC_KEY);
    return raw ? new Date(raw) : null;
  } catch {
    return null;
  }
};

export const getAutoSyncEnabled = (): boolean => {
  try {
    return localStorage.getItem(AUTO_SYNC_KEY) === '1';
  } catch {
    return false;
  }
};

export const setAutoSyncEnabled = (enabled: boolean) => {
  try {
    localStorage.setItem(AUTO_SYNC_KEY, enabled ? '1' : '0');
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(EVT));
};

/* ---------- Sync Worker ---------- */
let syncing = false;
export const syncOfflineSales = async (): Promise<{ ok: number; failed: number; offline?: boolean }> => {
  const snapshot = getOfflineSales();
  if (syncing) return { ok: 0, failed: snapshot.length };
  if (snapshot.length === 0) {
    const now = new Date();
    try { localStorage.setItem(LAST_SYNC_KEY, now.toISOString()); } catch { /* ignore */ }
    window.dispatchEvent(new Event(DATA_SYNCED_EVT));
    return { ok: 0, failed: 0 };
  }

  const reachable = await checkServerReachable();
  if (!reachable) return { ok: 0, failed: snapshot.length, offline: true };

  syncing = true;
  let ok = 0;
  let failed = 0;

  try {
    for (const s of snapshot) {
      try {
        const { data: exists, error: existErr } = await supabase
          .from('pos_transactions')
          .select('id')
          .eq('id', s.id)
          .maybeSingle();
        if (existErr && isNetworkError(existErr)) throw existErr;

        if (!exists) {
          const { error: txErr } = await supabase.from('pos_transactions').insert(s.tx as any);
          // 23505 = unique violation (already saved in a previous interrupted sync)
          if (txErr && (txErr as any).code !== '23505') throw txErr;

          if (!txErr) {
            const { error: itemErr } = await supabase.from('pos_transaction_items').insert(s.items as any);
            if (itemErr && (itemErr as any).code !== '23505') throw itemErr;

            // Update inventory in parallel
            await Promise.allSettled(
              (s.stock || []).map(async (it) => {
                const { data: inv } = await supabase
                  .from('inventory')
                  .select('id, stock_quantity')
                  .eq('branch_id', s.branch_id)
                  .eq('product_id', it.product_id)
                  .is('rider_id', null)
                  .maybeSingle();
                if (inv) {
                  await supabase
                    .from('inventory')
                    .update({
                      stock_quantity: Math.max(0, (inv.stock_quantity || 0) - it.qty),
                      last_updated: new Date().toISOString(),
                    })
                    .eq('id', inv.id);
                }
              })
            );

            try {
              await (supabase as any).rpc('deduct_recipe_for_transaction', { _transaction_id: s.id });
            } catch {
              /* optional recipe deduction */
            }
          }
        }

        // Remove only this synced sale from the live queue so newly added sales aren't lost
        saveQueue(getOfflineSales().filter((x) => x.id !== s.id));
        ok++;
      } catch (e: any) {
        console.error('offline sync failed', e);
        const message = e?.message || 'Gagal mengirim ke server';
        saveQueue(
          getOfflineSales().map((x) =>
            x.id === s.id
              ? { ...x, attempts: (x.attempts || 0) + 1, last_error: message }
              : x
          )
        );
        failed++;
        if (isNetworkError(e)) {
          reportNetworkFailure();
          failed += Math.max(0, snapshot.length - (ok + failed));
          break;
        }
      }
    }

    if (ok > 0 || failed === 0) {
      try { localStorage.setItem(LAST_SYNC_KEY, new Date().toISOString()); } catch { /* ignore */ }
      window.dispatchEvent(new Event(DATA_SYNCED_EVT));
    }
  } finally {
    syncing = false;
  }
  return { ok, failed };
};

/* ---------- React Hook ---------- */
export const usePOSConnection = (opts?: { onReconnectWithPending?: (count: number) => void }) => {
  const [online, setOnline] = useState<boolean>(lastKnownOnline);
  const [checking, setChecking] = useState(false);
  const [sales, setSales] = useState<OfflineSale[]>(getOfflineSales);
  const [syncingNow, setSyncingNow] = useState(false);
  const [lastSync, setLastSync] = useState<Date | null>(getLastOfflineSync);
  const [autoSync, setAutoSyncState] = useState<boolean>(getAutoSyncEnabled);
  const prevOnlineRef = useRef<boolean>(lastKnownOnline);
  const callbackRef = useRef(opts?.onReconnectWithPending);
  callbackRef.current = opts?.onReconnectWithPending;

  const refreshQueue = useCallback(() => {
    setSales(getOfflineSales());
    setLastSync(getLastOfflineSync());
    setAutoSyncState(getAutoSyncEnabled());
  }, []);

  const sync = useCallback(async () => {
    setSyncingNow(true);
    try {
      const r = await syncOfflineSales();
      refreshQueue();
      if (!r.offline && r.failed === 0) {
        setLastSync(getLastOfflineSync() || new Date());
      }
      return r;
    } finally {
      setSyncingNow(false);
    }
  }, [refreshQueue]);

  const checkNow = useCallback(async () => {
    setChecking(true);
    try {
      const ok = await checkServerReachable();
      setOnline(ok);
      return ok;
    } finally {
      setChecking(false);
    }
  }, []);

  const toggleAutoSync = useCallback((val: boolean) => {
    setAutoSyncEnabled(val);
    setAutoSyncState(val);
  }, []);

  useEffect(() => {
    const handleNet = (e: Event) => {
      const next = Boolean((e as CustomEvent<{ online: boolean }>).detail?.online);
      const wasOffline = !prevOnlineRef.current;
      prevOnlineRef.current = next;
      setOnline(next);

      if (next && wasOffline) {
        const count = getOfflineSales().length;
        if (count > 0) {
          if (getAutoSyncEnabled()) {
            void sync();
          } else {
            callbackRef.current?.(count);
          }
        }
      }
    };

    const onBrowserUp = () => { void checkServerReachable(); };
    const onBrowserDown = () => { emitConnectivity(false); };
    const onFocus = () => { void checkServerReachable(); };

    window.addEventListener(NET_EVT, handleNet);
    window.addEventListener('online', onBrowserUp);
    window.addEventListener('offline', onBrowserDown);
    window.addEventListener('focus', onFocus);
    window.addEventListener(EVT, refreshQueue);
    window.addEventListener('storage', refreshQueue);

    // Initial real connectivity check + periodic heartbeat every 25s
    void checkServerReachable();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkServerReachable();
      }
    }, 25000);

    return () => {
      window.removeEventListener(NET_EVT, handleNet);
      window.removeEventListener('online', onBrowserUp);
      window.removeEventListener('offline', onBrowserDown);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener(EVT, refreshQueue);
      window.removeEventListener('storage', refreshQueue);
      window.clearInterval(timer);
    };
  }, [refreshQueue, sync]);

  return {
    online,
    checking,
    pending: sales.length,
    sales,
    syncing: syncingNow,
    lastSync,
    autoSync,
    setAutoSync: toggleAutoSync,
    sync,
    checkNow,
  };
};
