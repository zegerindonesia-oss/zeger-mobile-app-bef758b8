import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { ModePricingMap } from '@/lib/pos-mode-pricing';
import { DEFAULT_PAYMENT_METHODS, type PaymentMethodConfig } from '@/lib/pos-payment-methods';
import { loadOfflineCache, saveOfflineCache, DATA_SYNCED_EVT } from '@/lib/pos-offline';

export interface POSBranchSettings {
  branch_id: string;
  order_modes: string[];
  hidden_product_ids: string[];
  sold_out_product_ids?: string[];
  cash_in_categories: string[];
  cash_out_categories: string[];
  payment_methods: PaymentMethodConfig[];
  order_mode_pricing: ModePricingMap;
  queue_reset?: 'daily' | 'shift' | 'continuous';
}

export const DEFAULT_BRANCH_SETTINGS: Omit<POSBranchSettings, 'branch_id'> = {
  order_modes: ['dine_in', 'take_away', 'gofood', 'grabfood', 'shopeefood'],
  hidden_product_ids: [],
  cash_in_categories: ['Modal Tambahan', 'Tukar Uang Kecil', 'Pendapatan Lain', 'Lain-lain'],
  cash_out_categories: ['Belanja Bahan Darurat', 'Operasional & Kebersihan', 'Kasbon Staf', 'Setor ke Brankas', 'Lain-lain'],
  payment_methods: DEFAULT_PAYMENT_METHODS,
  order_mode_pricing: {},
  queue_reset: 'daily',
};

export const fetchBranchSettings = async (branchId: string): Promise<POSBranchSettings> => {
  const cacheKey = `branch_pos_settings_${branchId}`;
  try {
    const { data, error } = await (supabase as any).from('pos_branch_settings').select('*').eq('branch_id', branchId).maybeSingle();
    if (error) throw error;
    const merged: POSBranchSettings = { branch_id: branchId, ...DEFAULT_BRANCH_SETTINGS, ...(data || {}) };
    saveOfflineCache(cacheKey, merged);
    return merged;
  } catch {
    return loadOfflineCache<POSBranchSettings>(cacheKey) || { branch_id: branchId, ...DEFAULT_BRANCH_SETTINGS };
  }
};

/** Branch POS config managed from Back Office; cashier apps only read it. */
export const usePOSBranchSettings = (branchId: string | null) => {
  const [settings, setSettings] = useState<POSBranchSettings | null>(() =>
    branchId ? loadOfflineCache<POSBranchSettings>(`branch_pos_settings_${branchId}`) : null
  );
  const load = useCallback(() => { if (branchId) fetchBranchSettings(branchId).then(setSettings); }, [branchId]);
  useEffect(() => {
    load();
    window.addEventListener(DATA_SYNCED_EVT, load);
    return () => window.removeEventListener(DATA_SYNCED_EVT, load);
  }, [load]);
  return { settings: settings || (branchId ? { branch_id: branchId, ...DEFAULT_BRANCH_SETTINGS } : null), reload: load };
};
