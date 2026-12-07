import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { fetchPaidAppSales } from '@/lib/paid-app-sales';
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const WIDE = ["ho_admin", "ho_owner", "finance", "1_HO_Admin", "1_HO_Owner"];

const rp = (n: number) => "Rp " + Math.round(n || 0).toLocaleString("id-ID");
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const monthStart = () => today().slice(0, 8) + "01";

async function pageAll(fn: (a: number, b: number) => any) {
  const out: any[] = [];
  for (let i = 0; ; i += 1000) { const { data } = await fn(i, i + 999); out.push(...(data || [])); if (!data || data.length < 1000) break; }
  return out;
}

// POS-based Profit & Loss for one outlet: revenue from paid, non-voided POS bills; HPP from product cost; expenses from cash-out.
export default function POSProfitLoss() {
  const { userProfile } = useAuth();
  const wide = WIDE.includes(userProfile?.role || "");
  const [branches, setBranches] = useState<{ id: string; name: string }[]>([]);
  const [pick, setPick] = useState<string>("");
  useEffect(() => { if (wide) supabase.from("branches").select("id,name").order("name").then(({ data }) => { setBranches(data || []); setPick((p) => p || userProfile?.branch_id || data?.[0]?.id || ""); }); }, [wide]);
  const branchId = wide ? pick : userProfile?.branch_id;
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(today());
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!branchId) return;
    let cancelled = false;
    setD(null);
    setError(null);
    (async () => {
      try {
      const db = supabase as any;
      const a = `${from}T00:00:00+07:00`, b = `${to}T23:59:59+07:00`;
      const [txs, cash] = await Promise.all([
        pageAll((x, y) => db.from("pos_transactions").select("id,status,void_at,subtotal,discount_item,discount_bill,service_charge,tax,total").eq("branch_id", branchId).gte("created_at", a).lte("created_at", b).range(x, y)),
        db.rpc("pos_profit_loss_expenses", { _branch_id: branchId, _from: a, _to: b }).then((r: any) => { if (r.error) throw r.error; return r.data || []; }),
      ]);
      const app = await fetchPaidAppSales(from, to, branchId);
      const paid = [...txs.filter((t: any) => t.status === "paid" && !t.void_at), ...app];
      const ids = paid.filter((t: any) => !t._app).map((t: any) => t.id);
      const items: any[] = app.flatMap(row => row.pos_transaction_items);
      for (let i = 0; i < ids.length; i += 200) {
        const { data } = await db.from("pos_transaction_items").select("product_id,qty").in("transaction_id", ids.slice(i, i + 200));
        items.push(...(data || []));
      }
      const pids = [...new Set(items.map((i) => i.product_id).filter(Boolean))];
      const { data: prods } = pids.length ? await db.from("products").select("id,cost_price").in("id", pids) : { data: [] };
      const cost = new Map((prods || []).map((p: any) => [p.id, Number(p.cost_price || 0)]));
      const sum = (k: string) => paid.reduce((s: number, t: any) => s + Number(t[k] || 0), 0);
      const expMap = new Map<string, number>();
      const label: Record<string, string> = { kasir: "Kasir", finance: "Finance", pembelian: "Back Office", jurnal: "Akuntansi" };
      cash.filter((c: any) => c.movement_type === "out").forEach((c: any) => {
        const k = `[${label[c.source] || c.source}] ${c.category}`; expMap.set(k, (expMap.get(k) || 0) + Number(c.amount || 0));
      });
      const otherIncome = cash.filter((c: any) => c.movement_type === "in").reduce((s: number, c: any) => s + Number(c.amount || 0), 0);
      if (cancelled) return;
      setD({
        bills: paid.length, gross: sum("subtotal"), discount: sum("discount_item") + sum("discount_bill"),
        service: sum("service_charge"), tax: sum("tax"),
        hpp: items.reduce((s, i) => s + Number(i.qty || 0) * (Number(cost.get(i.product_id)) || 0), 0),
        expenses: [...expMap.entries()].sort((x, y) => y[1] - x[1]), otherIncome,
      });
      } catch (err: any) {
        if (!cancelled) setError(err.message || "Gagal memuat laporan laba rugi");
      }
    })();
    return () => { cancelled = true; };
  }, [branchId, from, to]);

  const calc = useMemo(() => {
    if (!d) return null;
    const net = d.gross - d.discount + d.service;
    const gp = net - d.hpp;
    const opex = d.expenses.reduce((s: number, e: any) => s + e[1], 0);
    return { net, gp, opex, profit: gp - opex };
  }, [d]);

  const Row = ({ l, v, bold, neg }: { l: string; v: number; bold?: boolean; neg?: boolean }) => (
    <div className={`flex justify-between py-1.5 text-sm ${bold ? "font-bold border-t mt-1 pt-2" : ""}`}>
      <span>{l}</span><span className={v < 0 ? "text-destructive" : ""}>{neg ? `(${rp(v)})` : rp(v)}</span>
    </div>
  );

  return (
    <div className="space-y-4">
      {wide && <h1 className="text-2xl font-bold">Laba Rugi Outlet (POS)</h1>}
      <div className="flex flex-wrap items-end gap-3">
        {wide && <div><Label>Cabang</Label><Select value={pick} onValueChange={setPick}><SelectTrigger className="w-64"><SelectValue placeholder="Pilih cabang" /></SelectTrigger><SelectContent>{branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent></Select></div>}
        <div><Label>Dari</Label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div><Label>Sampai</Label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
      </div>
      {error ? <p role="alert" className="text-sm text-destructive">Gagal memuat laporan: {error}</p> : !d || !calc ? <p className="text-sm text-muted-foreground">Memuat...</p> : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[["Penjualan Bersih", calc.net], ["Laba Kotor", calc.gp], ["Biaya Operasional", calc.opex], ["Laba Bersih", calc.profit]].map(([l, v]) => (
              <Card key={l as string}><CardContent className="p-4"><p className="text-xs text-muted-foreground">{l}</p><p className={`text-lg font-bold ${(v as number) < 0 ? "text-destructive" : ""}`}>{rp(v as number)}</p></CardContent></Card>
            ))}
          </div>
          <Card>
            <CardHeader><CardTitle className="text-base">Laporan Laba Rugi ({d.bills} transaksi)</CardTitle></CardHeader>
            <CardContent>
              <Row l="Penjualan Kotor" v={d.gross} />
              <Row l="Diskon" v={d.discount} neg />
              <Row l="Service Charge" v={d.service} />
              <Row l="Penjualan Bersih" v={calc.net} bold />
              <Row l="HPP (modal produk)" v={d.hpp} neg />
              <Row l="Laba Kotor" v={calc.gp} bold />
              <p className="pt-3 text-xs font-semibold uppercase text-muted-foreground">Beban Operasional</p>
              {d.expenses.length === 0 && <p className="text-sm text-muted-foreground py-1">Tidak ada beban operasional</p>}
              {d.expenses.map(([k, v]: any) => <Row key={k} l={k} v={v} neg />)}
              <Row l="Total Biaya Operasional" v={calc.opex} bold />
              <Row l="LABA BERSIH" v={calc.profit} bold />
              <p className="pt-3 text-xs text-muted-foreground">Pajak {rp(d.tax)} dicatat terpisah (titipan). Kas masuk lain {rp(d.otherIncome)} bukan pendapatan penjualan. HPP memakai HPP platform (bukan HPP CK).</p>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
