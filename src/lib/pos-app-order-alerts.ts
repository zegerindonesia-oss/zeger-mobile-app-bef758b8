/** Include waiting orders on first load; never alert again for the same order. */
export function unseenPendingOrders<T extends { id: string; status: string }>(orders: T[], seen: ReadonlySet<string>): T[] {
  return orders.filter(order => order.status === 'pending' && !seen.has(order.id));
}