export interface ChannelSale {
  final_amount: number;
  discount_amount?: number;
  payments?: { method: string; amount: number }[];
  transaction_items?: { quantity: number; products?: { cost_price?: number } }[];
}

export function summarizeChannelSales(rows: ChannelSale[], bucket: (method: string) => string) {
  const netSales = rows.reduce((n,t) => n + Number(t.final_amount),0);
  const totalDiscounts = rows.reduce((n,t) => n + Number(t.discount_amount || 0),0);
  const paymentTotal = (kind: string) => rows.reduce((n,t) => n + (t.payments || []).filter(p => bucket(p.method)===kind).reduce((a,p) => a+Number(p.amount),0),0);
  return {
    netSales, grossSales: netSales+totalDiscounts, totalDiscounts,
    totalTransactions: rows.length, avgPerTransaction: rows.length ? netSales/rows.length : 0,
    totalItemsSold: rows.reduce((n,t) => n+(t.transaction_items || []).reduce((a,i) => a+i.quantity,0),0),
    totalFoodCost: rows.reduce((n,t) => n+(t.transaction_items || []).reduce((a,i) => a+Number(i.products?.cost_price || 0)*i.quantity,0),0),
    cashSales: paymentTotal('cash'), qrisSales: paymentTotal('qris'), transferSales: paymentTotal('transfer'),
  };
}