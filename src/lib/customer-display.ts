import { supabase } from '@/integrations/supabase/client';
import type { TvMediaItem } from '@/lib/tv-media';

export type CfdLayout = 'left' | 'right' | 'top';

export interface CfdPromoItem {
  type: 'image' | 'video' | 'youtube';
  url: string;
  title?: string;
  subtitle?: string;
  price_label?: string;
  badge?: string;
  duration?: number; // seconds for images/youtube
}

export interface CfdCartItem {
  line_id: string;
  product_name: string;
  qty: number;
  price: number;
  discount_item: number;
  subtotal: number;
  image_url?: string | null;
  modifiers?: string[];
  notes?: string;
}

export interface CfdLiveState {
  status: 'idle' | 'ordering' | 'paying' | 'paid';
  items: CfdCartItem[];
  subtotal: number;
  discount: number;
  service_charge: number;
  tax: number;
  total: number;
  order_type?: string;
  table_number?: string | null;
  customer_name?: string | null;
  member_name?: string | null;
  member_points?: number | null;
  estimated_points?: number;
  redemption_name?: string | null;
  payment_method?: string | null;
  change_amount?: number;
  queue_number?: number | null;
  updated_at: string;
}

export interface CfdDisplayPayload {
  branch_name: string;
  tenant_name: string;
  cfd_layout: CfdLayout;
  cfd_promo_items: CfdPromoItem[];
  cfd_welcome_title: string | null;
  cfd_welcome_subtitle: string | null;
  cfd_running_text: string | null;
  cfd_live_state: CfdLiveState | null;
  cfd_updated_at: string | null;
  fallback_video_url: string | null;
  fallback_media_items: TvMediaItem[];
}

export const cfdChannelName = (branchId: string) => `cfd-live-${branchId}`;

export function detectCfdMediaType(url: string): 'image' | 'video' | 'youtube' {
  const u = url.trim().toLowerCase();
  if (/youtube\.com|youtu\.be/.test(u)) return 'youtube';
  if (/\.(mp4|webm|ogg|mov)(\?|$)/.test(u)) return 'video';
  return 'image';
}

export async function pushCfdStateToDb(branchId: string, state: CfdLiveState) {
  try {
    await (supabase as any).rpc('push_customer_display_state', {
      _branch_id: branchId,
      _state: state,
    });
  } catch {
    // Non-fatal: cashier checkout must never fail because of display mirroring.
  }
}

