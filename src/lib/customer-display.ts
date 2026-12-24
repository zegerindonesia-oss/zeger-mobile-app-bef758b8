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
  is_active?: boolean;
  start_date?: string; // YYYY-MM-DD
  end_date?: string;   // YYYY-MM-DD
  start_time?: string; // HH:mm
  end_time?: string;   // HH:mm
  days?: number[];     // 0=Min, 1=Sen, 2=Sel, 3=Rab, 4=Kam, 5=Jum, 6=Sab (empty = every day)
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

export const CFD_DAY_OPTIONS = [
  { id: 1, short: 'Sen' },
  { id: 2, short: 'Sel' },
  { id: 3, short: 'Rab' },
  { id: 4, short: 'Kam' },
  { id: 5, short: 'Jum' },
  { id: 6, short: 'Sab' },
  { id: 0, short: 'Min' },
] as const;

function jakartaParts(now: Date) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    weekday: 'short',
  });
  const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
  const dateStr = `${parts.year}-${parts.month}-${parts.day}`;
  const hh = parts.hour === '24' ? '00' : parts.hour;
  const timeStr = `${hh}:${parts.minute}`;
  const dayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const dayNum = dayMap[parts.weekday] ?? now.getDay();
  return { dateStr, timeStr, dayNum };
}

/** Checks whether a scheduled promo banner should be displayed right now (Asia/Jakarta). */
export function isCfdPromoActiveNow(item: CfdPromoItem, now: Date = new Date()): boolean {
  if (item.is_active === false) return false;
  const { dateStr, timeStr, dayNum } = jakartaParts(now);

  if (item.start_date && dateStr < item.start_date) return false;
  if (item.end_date && dateStr > item.end_date) return false;

  if (Array.isArray(item.days) && item.days.length > 0 && !item.days.includes(dayNum)) {
    return false;
  }

  if (item.start_time && item.end_time) {
    if (item.start_time <= item.end_time) {
      if (timeStr < item.start_time || timeStr > item.end_time) return false;
    } else {
      // Overnight window e.g. 21:00 - 02:00
      if (timeStr < item.start_time && timeStr > item.end_time) return false;
    }
  } else if (item.start_time && timeStr < item.start_time) {
    return false;
  } else if (item.end_time && timeStr > item.end_time) {
    return false;
  }

  return true;
}

export function getCfdPromoStatus(item: CfdPromoItem, now: Date = new Date()): 'off' | 'expired' | 'scheduled' | 'live' {
  if (item.is_active === false) return 'off';
  const { dateStr } = jakartaParts(now);
  if (item.end_date && dateStr > item.end_date) return 'expired';
  if (isCfdPromoActiveNow(item, now)) return 'live';
  return 'scheduled';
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
