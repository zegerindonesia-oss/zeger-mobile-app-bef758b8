export function orderTrackingView(order: { order_type: string; courier_code?: string | null }) {
  if (order.order_type === 'outlet_pickup') return 'pickup-tracking' as const;
  if (order.order_type === 'outlet_delivery' && order.courier_code) return 'courier-tracking' as const;
  if (order.order_type === 'outlet_delivery') return 'pickup-tracking' as const;
  return 'order-tracking' as const;
}

export function pickupStage(status: string): number {
  if (['completed', 'delivered'].includes(status)) return 3;
  if (status === 'ready') return 2;
  if (['accepted', 'confirmed', 'preparing'].includes(status)) return 1;
  return 0;
}

export function canAdvanceAppOrder(current: string, next: string): boolean {
  return (['pending', 'accepted'].includes(current) && next === 'preparing') ||
    (current === 'preparing' && next === 'ready') ||
    (current === 'ready' && next === 'completed') ||
    (current === 'pending' && next === 'cancelled');
}