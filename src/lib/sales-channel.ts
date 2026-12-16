import { ALL_ORDER_MODES } from './pos-order-modes';
export const SALES_CHANNELS = [...ALL_ORDER_MODES, { id: 'on_the_wheels', label: 'On The Wheels' }, { id: 'street', label: 'On The Street' }, { id: 'pickup', label: 'Pick Up' }, { id: 'delivery', label: 'Delivery' }, { id: 'other', label: 'Lainnya / Tidak tercatat' }];
export function salesChannel(mode?: string | null, source?: string | null) {
  if (mode && SALES_CHANNELS.some(c => c.id === mode)) return mode;
  if (source === 'wheels' || source === 'on_the_wheels' || source === 'rider') return 'on_the_wheels';
  if (source === 'street') return 'street';
  return 'other';
}
export const salesChannelLabel = (id?: string | null) => SALES_CHANNELS.find(c => c.id === id)?.label || 'Lainnya / Tidak tercatat';
