import { supabase } from '@/integrations/supabase/client';
import { requestCustomerLocation } from '@/lib/customer-location';

export interface NearestOutlet { id: string; name: string; address: string; distance?: string }

const toRad = (v: number) => (v * Math.PI) / 180;
export const distanceKm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

/** Default outlet and default checkout destination both use fresh device GPS, never unrelated saved text. */
export async function findNearestOutlet(channel: string, mode: 'pickup' | 'delivery'): Promise<NearestOutlet | null> {
  const [pos, { data }] = await Promise.all([
    requestCustomerLocation(),
    supabase.from('branches').select('id, name, address, latitude, longitude')
      .in('branch_type', ['hub', 'small']).eq('customer_channel', channel as any).eq('is_active', true).order('name'),
  ]);
  const rows = (data as any[]) || [];
  if (!rows.length) return null;
  const ranked = rows
    .map((o) => ({ ...o, d: pos && o.latitude && o.longitude ? distanceKm(pos.lat, pos.lng, o.latitude, o.longitude) : null }))
    .sort((a, b) => (a.d ?? 9e9) - (b.d ?? 9e9));
  const best = ranked[0];
  if (best.d == null && rows.length > 1) return null; // no location: let the user choose
  return {
    id: best.id, name: best.name, address: best.address || '',
    distance: best.d != null ? `${best.d < 10 ? best.d.toFixed(1) : Math.round(best.d)}km` : undefined,
  };
}
