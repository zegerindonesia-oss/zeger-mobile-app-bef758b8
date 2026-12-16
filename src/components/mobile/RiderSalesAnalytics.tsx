import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { POSSalesAnalytics, periodRange, toYmd, type AnalyticsTx, type AnalyticsItem } from '@/components/pos/POSSalesAnalytics';
import { Loader2 } from 'lucide-react';

type P = 'today' | 'yesterday' | 'week' | 'month' | 'custom';

/** Rider sales analytics: same KPI cards, trend, payment/brand/category pies, top menu and peak hours as POS reports. */
export default function RiderSalesAnalytics({ title = 'Analitik Penjualan' }: { title?: string }) {
  const { userProfile } = useAuth() as any;
  const today = toYmd(new Date());
  const [p, setP] = useState<P>('today');
  const [cf, setCf] = useState(today); const [ct, setCt] = useState(today);
  const [txs, setTxs] = useState<AnalyticsTx[]>([]);
  const [items, setItems] = useState<AnalyticsItem[]>([]);
  const [brandOf, setBrandOf] = useState(new Map<string, string>());
  const [catOf, setCatOf] = useState(new Map<string, string>());
  const [loading, setLoading] = useState(false);
  const req = useRef(0);

  const [from, to] = (() => {
    if (p === 'week') { const d = new Date(); d.setDate(d.getDate() - 6); return [toYmd(d), today]; }
    return periodRange(p as any, cf, ct);
  })();

  useEffect(() => {
    const rid = userProfile?.id; if (!rid) return;
    const my = ++req.current; setLoading(true);
    (async () => {
      try {
        const all: any[] = [];
        for (let o = 0; ; o += 1000) {
          const { data, error } = await supabase.from('transactions')
            .select('id, final_amount, transaction_date, payment_method')
            .eq('rider_id', rid).eq('is_voided', false)
            .gte('transaction_date', `${from}T00:00:00+07:00`).lte('transaction_date', `${to}T23:59:59+07:00`)
            .order('transaction_date').range(o, o + 999);
          if (error) throw error; all.push(...(data || [])); if (!data || data.length < 1000) break;
        }
        const ids = all.map((t) => t.id);
        const chunks: Promise<any>[] = [];
        for (let i = 0; i < ids.length; i += 150) chunks.push(supabase.from('transaction_items').select('transaction_id, product_id, quantity, total_price, products(name, brand, category)').in('transaction_id', ids.slice(i, i + 150)) as any);
        const res = await Promise.all(chunks);
        if (my !== req.current) return;
        const b = new Map<string, string>(), c = new Map<string, string>(); const its: AnalyticsItem[] = [];
        res.forEach((r: any) => (r.data || []).forEach((it: any) => {
          if (it.product_id) { if (it.products?.brand) b.set(it.product_id, it.products.brand); if (it.products?.category) c.set(it.product_id, it.products.category); }
          its.push({ transaction_id: it.transaction_id, product_id: it.product_id, product_name: it.products?.name || 'Item', qty: Number(it.quantity || 0), subtotal_item: Number(it.total_price || 0) });
        }));
        setTxs(all.map((t) => ({ id: t.id, total: Number(t.final_amount || 0), created_at: t.transaction_date, payment_method_1: t.payment_method })));
        setItems(its); setBrandOf(b); setCatOf(c);
      } catch (e) { console.error('Rider analytics error', e); }
      finally { if (my === req.current) setLoading(false); }
    })();
  }, [userProfile?.id, from, to]);

  const opts: [P, string][] = [['today', 'Hari Ini'], ['yesterday', 'Kemarin'], ['week', '7 Hari'], ['month', 'Bulan Ini'], ['custom', 'Custom']];
  return (
    <section className="space-y-3">
      <div className="rounded-2xl border bg-card p-3 space-y-2">
        <div className="flex items-center justify-between"><h2 className="font-bold">{title}</h2>{loading && <Loader2 className="h-4 w-4 animate-spin text-primary" />}</div>
        <div className="flex gap-1.5 overflow-x-auto">{opts.map(([k, l]) => (
          <button key={k} onClick={() => setP(k)} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold border ${p === k ? 'bg-primary text-primary-foreground border-primary' : 'bg-background'}`}>{l}</button>))}</div>
        {p === 'custom' && <div className="grid grid-cols-2 gap-2">
          <input type="date" value={cf} onChange={(e) => setCf(e.target.value)} className="h-9 rounded-lg border bg-background px-2 text-sm" />
          <input type="date" value={ct} onChange={(e) => setCt(e.target.value)} className="h-9 rounded-lg border bg-background px-2 text-sm" />
        </div>}
      </div>
      <POSSalesAnalytics txs={txs} items={items} brandOf={brandOf} categoryOf={catOf} from={from} to={to} />
    </section>
  );
}
