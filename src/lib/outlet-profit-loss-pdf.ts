import type { ExpensePostRow } from '@/lib/expense-posts';

export type OutletStatement = {
  branch: string; from: string; to: string; bills: number;
  gross: number; discount: number; service: number; hpp: number; expenses: ExpensePostRow[];
};
export type StatementLine = { label: string; value?: number; bold?: boolean; indent?: number; small?: boolean };

export const outletTotals = (s: Pick<OutletStatement, 'gross' | 'discount' | 'service' | 'hpp' | 'expenses'>) => {
  const net = s.gross - s.discount + s.service;
  const gp = net - s.hpp;
  const opex = s.expenses.reduce((sum, e) => sum + e.amount, 0);
  return { net, gp, opex, profit: gp - opex };
};

// The printed statement mirrors the on-screen outlet report line by line, so both always show the same figures.
export function outletStatementLines(s: OutletStatement): StatementLine[] {
  const t = outletTotals(s);
  return [
    { label: 'PENDAPATAN', bold: true },
    { label: 'Penjualan Kotor', value: s.gross, indent: 4 },
    { label: 'Diskon', value: -s.discount, indent: 4 },
    { label: 'Service Charge', value: s.service, indent: 4 },
    { label: 'Penjualan Bersih', value: t.net, bold: true },
    { label: 'HPP (modal produk)', value: -s.hpp, indent: 4 },
    { label: 'LABA KOTOR', value: t.gp, bold: true },
    { label: 'BEBAN OPERASIONAL', bold: true },
    ...s.expenses.flatMap((e): StatementLine[] => [
      { label: e.label, value: e.amount, indent: 4 },
      ...e.details.map((d): StatementLine => ({ label: d.label, value: d.amount, indent: 8, small: true })),
    ]),
    { label: 'Total Beban Operasional', value: t.opex, bold: true },
    { label: 'LABA BERSIH', value: t.profit, bold: true },
  ];
}
