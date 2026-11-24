import { appOrderNumber } from './order-reference';
import { describeCustomizations } from './customer-pricing';

export function mergeAppHistory(transactions: any[], orders: any[]) {
  const existing = new Set(transactions.map(t => t.external_order_id));
  const missing = orders.filter(o => !existing.has(`APP-${o.id}`));
  return [...transactions, ...missing.map(o => {
    const subtotal = (o.items || []).reduce((sum: number, i: any) => sum + Number(i.price) * Number(i.qty), 0);
    return { id: `app-${o.id}`, _app: true, _orderId: o.id, _service: o.order_type, _items: o.items,
      external_order_id: `APP-${o.id}`, transaction_number: o.transaction_number || appOrderNumber(o),
      created_at: o.created_at, order_type: 'zeger_app', table_number: o.table_number,
      customer_name: o.customer_name, customer_phone: o.customer_phone, cashier_name: 'Zeger App',
      total: Number(o.total_price), subtotal, discount_bill: Number(o.discount_amount || 0),
      service_charge: Number(o.delivery_fee || 0), status: 'paid', payment_method_1: o.payment_method,
      amount_1: Number(o.total_price), notes: o.order_type === 'outlet_delivery' ? 'Zeger App · Delivery' : 'Zeger App · Pick Up' };
  })].sort((a,b) => String(b.created_at).localeCompare(String(a.created_at)));
}

export function appHistoryItems(items: any[]) {
  return items.map((i, index) => ({ id: i.id || `item-${index}`, product_id: i.product_id,
    product_code: i.code, product_name: i.name || 'Menu', category: i.category,
    qty: Number(i.qty), price: Number(i.price), subtotal_item: Number(i.qty) * Number(i.price),
    notes: describeCustomizations(i.options) }));
}