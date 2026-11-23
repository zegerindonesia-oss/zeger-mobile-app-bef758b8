/** Matches the server's pre-payment order reference; paid orders always use the stored receipt number. */
export function appOrderNumber(order: { id: string; created_at: string; order_type?: string }) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta', year: '2-digit', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(order.created_at));
  const part = (type: string) => parts.find(p => p.type === type)?.value || '';
  return `${order.order_type === 'on_the_wheels' ? 'WHL' : 'APP'}${part('year')}${part('month')}${part('day')}-${order.id.slice(0, 6).toUpperCase()}`;
}

export function preserveUnchangedOrders<T extends { id: string }>(previous: T[], next: T[]): T[] {
  const byId = new Map(previous.map(row => [row.id, row]));
  const merged = next.map(row => {
    const old = byId.get(row.id);
    return old && JSON.stringify(old) === JSON.stringify(row) ? old : row;
  });
  return merged.length === previous.length && merged.every((row, i) => row === previous[i]) ? previous : merged;
}