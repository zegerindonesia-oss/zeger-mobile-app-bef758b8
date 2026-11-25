export type DeliveryPoint = { lat: number; lng: number };
export type LocationState = { status: 'idle' | 'locating' | 'ready' | 'denied' | 'unavailable'; point: DeliveryPoint | null; message: string };

export function validDeliveryPoint(point: DeliveryPoint | null | undefined): point is DeliveryPoint {
  return !!point && Number.isFinite(point.lat) && Number.isFinite(point.lng)
    && Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180 && !(point.lat === 0 && point.lng === 0);
}

export function deliveryQuoteKey(outlet: string, point: DeliveryPoint | null, value: number): string {
  return validDeliveryPoint(point) ? `${outlet}:${point.lat}:${point.lng}:${Math.round(value)}` : '';
}

export function deliveryReady(point: DeliveryPoint | null, confirmed: boolean, quoteKey: string, currentKey: string, address: string): boolean {
  return validDeliveryPoint(point) && confirmed && !!currentKey && quoteKey === currentKey && !!address.trim();
}

let state: LocationState = { status: 'idle', point: null, message: '' };
const listeners = new Set<() => void>();
let pending: Promise<DeliveryPoint | null> | null = null;
export const getCustomerLocation = () => state;
export const subscribeCustomerLocation = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const publish = (next: LocationState) => { state = next; listeners.forEach(listener => listener()); };

/** Device location is ephemeral, not a saved delivery address or a fabricated fallback. */
export function requestCustomerLocation(): Promise<DeliveryPoint | null> {
  if (pending) return pending;
  if (!navigator.geolocation) {
    publish({ status: 'unavailable', point: null, message: 'Lokasi tidak tersedia di perangkat ini. Pilih titik pengiriman di peta.' });
    return Promise.resolve(null);
  }
  publish({ status: 'locating', point: null, message: '' });
  pending = new Promise<DeliveryPoint | null>(resolve => {
    navigator.geolocation.getCurrentPosition(position => {
      const point = { lat: position.coords.latitude, lng: position.coords.longitude };
      if (validDeliveryPoint(point)) {
        publish({ status: 'ready', point, message: '' }); resolve(point);
      } else {
        publish({ status: 'unavailable', point: null, message: 'Titik lokasi belum ditemukan. Tentukan titik pengiriman di peta.' }); resolve(null);
      }
    }, error => {
      publish({ status: error.code === 1 ? 'denied' : 'unavailable', point: null,
        message: error.code === 1 ? 'Izinkan lokasi untuk Zeger di pengaturan perangkat atau browser, lalu coba lagi.' : 'Lokasi belum ditemukan. Aktifkan layanan lokasi atau pilih titik pengiriman di peta.' });
      resolve(null);
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  }).finally(() => { pending = null; });
  return pending;
}