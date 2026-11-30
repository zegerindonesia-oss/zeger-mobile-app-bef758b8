import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, PieChart, Pie, Cell } from "recharts";
import { ArrowDownCircle, ArrowUpCircle, Scale, Percent } from "lucide-react";

const db = supabase as any;
const rp = (n: number) => "Rp " + Math.round(n || 0).toLocaleString("id-ID");
const short = (n: number) => { const a = Math.abs(n); const s = n < 0 ? "-" : ""; return s + (a >= 1e6 ? (a / 1e6).toFixed(1) + "jt" : a >= 1e3 ? (a / 1e3).toFixed(0) + "rb" : String(Math.round(a))); };
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const jkDay = (iso: string) => (iso && iso.length <= 10 ? iso : ymd(new Date(new Date(iso).toLocaleString("en-US", { timeZone: "Asia/Jakarta" }))));
const PIE = ["hsl(var(--destructive))", "hsl(var(--warning))", "hsl(var(--primary))", "hsl(var(--success))", "hsl(var(--primary-dark))", "hsl(var(--primary-light))", "hsl(var(--muted-foreground))"];

const pageAll = async (build: () => any) => {
  const out: any[] = [];
  for (let f = 0; ; f += 1000) {
    const { data, error } = await build().range(f, f + 999);
    if (error) { console.error(error); break; }
    if (!data?.length) break;
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
};

interface Out { date: string; source: string; who: string; category: string; note: string; amount: number }
interface Props { start: string; end: string; branchIds: string[] | null; sales: { transaction_date: string; final_amount: number }[]; refreshKey?: number }

export const RealCashFlow = ({ start, end, branchIds, sales, refreshKey = 0 }: Props) => {
  const [loading, setLoading] = useState(true);
  const [field, setField] = useState<Out[]>([]);
  const [finance, setFinance] = useState<Out[]>([]);
  const [cashIn, setCashIn] = useState<{ date: string; amount: number }[]>([]);

  useEffect(() => {
    let off = false;
    (async () => {
      setLoading(true);
      const a = `${start}T00:00:00+07:00`, b = `${end}T23:59:59+07:00`;
      const [{ data: br }, { data: prof }] = await Promise.all([
        db.from("branches").select("id,name"),
        db.from("profiles").select("id,user_id,full_name,branch_id"),
      ]);
      const bName = new Map<string, string>((br || []).map((x: any) => [x.id, x.name]));
      const pById = new Map<string, any>();
      (prof || []).forEach((p: any) => { pById.set(p.id, p); if (p.user_id) pById.set(p.user_id, p); });
      const [mv, rider, opx, pay] = await Promise.all([
        pageAll(() => { let q = db.from("pos_cash_movements").select("amount,movement_type,category,reason,created_at,branch_id,kasir_id").gte("created_at", a).lte("created_at", b); if (branchIds) q = q.in("branch_id", branchIds); return q; }),
        pageAll(() => db.from("daily_operational_expenses").select("amount,expense_type,description,expense_date,rider_id").gte("expense_date", start).lte("expense_date", end)),
        pageAll(() => { let q = db.from("operational_expenses").select("amount,expense_category,description,expense_date,branch_id").gte("expense_date", start).lte("expense_date", end); if (branchIds) q = q.in("branch_id", branchIds); return q; }),
        pageAll(() => db.from("purchase_payments").select("amount,method,notes,paid_at,purchase_orders(po_number,invoice_number,branch_id,suppliers(name))").gte("paid_at", a).lte("paid_at", b)),
      ]);
      if (off) return;
      const f: Out[] = [], fin: Out[] = [], ci: { date: string; amount: number }[] = [];
      mv.forEach((m: any) => {
        if (m.movement_type === "in") { ci.push({ date: jkDay(m.created_at), amount: Number(m.amount || 0) }); return; }
        if (m.movement_type !== "out") return;
        f.push({ date: jkDay(m.created_at), source: "Kasir POS", who: `${bName.get(m.branch_id) || "-"} · ${pById.get(m.kasir_id)?.full_name || "Kasir"}`, category: m.category || "Lainnya", note: m.reason || "", amount: Number(m.amount || 0) });
      });
      rider.forEach((r: any) => {
        const p = pById.get(r.rider_id);
        if (branchIds && !branchIds.includes(p?.branch_id)) return;
        f.push({ date: r.expense_date, source: "Rider", who: p?.full_name || "Rider", category: r.expense_type || "Lainnya", note: r.description || "", amount: Number(r.amount || 0) });
      });
      pay.forEach((p: any) => {
        const po = p.purchase_orders;
        if (branchIds && !branchIds.includes(po?.branch_id)) return;
        fin.push({ date: jkDay(p.paid_at), source: "Bahan Baku", who: po?.suppliers?.name || "Supplier", category: "Pembelian Bahan Baku", note: [po?.po_number, po?.invoice_number, p.notes].filter(Boolean).join(" · "), amount: Number(p.amount || 0) });
      });
      opx.forEach((o: any) => fin.push({ date: o.expense_date, source: "Finance", who: bName.get(o.branch_id) || "Kantor Pusat", category: o.expense_category || "Lainnya", note: o.description || "", amount: Number(o.amount || 0) }));
      f.sort((x, y) => y.date.localeCompare(x.date)); fin.sort((x, y) => y.date.localeCompare(x.date));
      setField(f); setFinance(fin); setCashIn(ci); setLoading(false);
    })();
    return () => { off = true; };
  }, [start, end, branchIds?.join(','), refreshKey]);

  const daily = useMemo(() => {
    const m = new Map<string, { masuk: number; keluar: number }>();
    for (let d = new Date(start + "T00:00:00"); d <= new Date(end + "T00:00:00"); d.setDate(d.getDate() + 1)) m.set(ymd(d), { masuk: 0, keluar: 0 });
    const add = (k: string, key: "masuk" | "keluar", v: number) => { const r = m.get(k); if (r) r[key] += v; };
    sales.forEach((t) => add(jkDay(t.transaction_date), "masuk", Number(t.final_amount || 0)));
    cashIn.forEach((c) => add(c.date, "masuk", c.amount));
    [...field, ...finance].forEach((o) => add(o.date, "keluar", o.amount));
    let cum = 0;
    return Array.from(m, ([date, v]) => { cum += v.masuk - v.keluar; return { date: date.slice(8) + "/" + date.slice(5, 7), ...v, net: v.masuk - v.keluar, saldo: cum }; });
  }, [sales, cashIn, field, finance, start, end]);

  const totIn = daily.reduce((s, d) => s + d.masuk, 0);
  const totOut = daily.reduce((s, d) => s + d.keluar, 0);
  const net = totIn - totOut;

  const cats = useMemo(() => {
    const m: Record<string, number> = {};
    [...field, ...finance].forEach((o) => { const k = o.source === "Bahan Baku" ? "Pembelian Bahan Baku" : `${o.category} (${o.source})`; m[k] = (m[k] || 0) + o.amount; });
    return Object.entries(m).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [field, finance]);

  const kpi = [
    { label: "Total Uang Masuk", value: rp(totIn), icon: ArrowDownCircle, cls: "text-success bg-success/10" },
    { label: "Total Uang Keluar", value: rp(totOut), icon: ArrowUpCircle, cls: "text-destructive bg-destructive/10" },
    { label: "Arus Kas Bersih", value: rp(net), icon: Scale, cls: net < 0 ? "text-destructive bg-destructive/10" : "text-success bg-success/10" },
    { label: "Rasio Keluar / Masuk", value: totIn ? ((totOut / totIn) * 100).toFixed(1) + "%" : "-", icon: Percent, cls: "text-primary bg-primary/10" },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpi.map((k) => (
          <div key={k.label} className="bo-card p-5">
            <div className="flex items-center justify-between mb-3"><span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{k.label}</span><span className={`h-9 w-9 rounded-xl grid place-items-center ${k.cls}`}><k.icon className="h-4 w-4" /></span></div>
            {loading ? <Skeleton className="h-7 w-32" /> : <div className="text-xl md:text-2xl font-bold">{k.value}</div>}
          </div>
        ))}
      </div>
      <div className="grid lg:grid-cols-5 gap-4">
        <div className="bo-card p-5 lg:col-span-3">
          <h3 className="font-semibold">Arus Kas Riil — Uang Masuk vs Uang Keluar</h3>
          <p className="text-xs text-muted-foreground mb-3">Batang hijau = masuk (penjualan + kas masuk), merah = keluar (kasir, rider, bahan baku, finance). Garis = saldo kumulatif.</p>
          {loading ? <Skeleton className="h-80 w-full" /> : (
            <ResponsiveContainer width="100%" height={340}>
              <ComposedChart data={daily}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tickFormatter={short} tick={{ fontSize: 11 }} width={52} />
                <Tooltip formatter={(v: number) => rp(v)} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="masuk" name="Uang Masuk" fill="hsl(var(--success))" radius={[4, 4, 0, 0]} />
                <Bar dataKey="keluar" name="Uang Keluar" fill="hsl(var(--destructive))" radius={[4, 4, 0, 0]} />
                <Line type="monotone" dataKey="saldo" name="Saldo Kumulatif" stroke="hsl(var(--primary))" strokeWidth={2.5} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
        <div className="bo-card p-5 lg:col-span-2">
          <h3 className="font-semibold">Komposisi Pengeluaran</h3>
          <p className="text-xs text-muted-foreground mb-2">Kategori pengeluaran terbesar dan persentasenya</p>
          {loading ? <Skeleton className="h-80 w-full" /> : cats.length === 0 ? <p className="text-sm text-muted-foreground py-20 text-center">Belum ada pengeluaran</p> : (
            <>
              <div className="relative">
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart>
                    <Pie data={cats} dataKey="value" nameKey="name" innerRadius={60} outerRadius={90} paddingAngle={3} cornerRadius={6} stroke="none">
                      {cats.map((_, i) => <Cell key={i} fill={PIE[i % PIE.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v: number) => rp(v)} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 grid place-items-center pointer-events-none text-center"><div><div className="text-[10px] uppercase text-muted-foreground">Keluar</div><div className="font-bold">{short(totOut)}</div></div></div>
              </div>
              <div className="space-y-2 mt-2 max-h-48 overflow-auto">
                {cats.map((c, i) => { const pct = totOut ? (c.value / totOut) * 100 : 0; return (
                  <div key={c.name}>
                    <div className="flex justify-between text-xs mb-1 gap-2"><span className="flex items-center gap-2 font-medium"><span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: PIE[i % PIE.length] }} />{c.name}</span><span className="text-muted-foreground whitespace-nowrap">{rp(c.value)} · <b className="text-foreground">{pct.toFixed(1)}%</b></span></div>
                    <div className="h-1.5 rounded-full bg-muted overflow-hidden"><div className="h-full" style={{ width: `${pct}%`, background: PIE[i % PIE.length] }} /></div>
                  </div>); })}
              </div>
            </>
          )}
        </div>
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <OutTable title="Kas Keluar Kasir & Rider" sub="Diinput kasir POS dan rider di lapangan" rows={field} loading={loading} />
        <OutTable title="Kas Keluar Bahan Baku & Finance" sub="Pembayaran supplier bahan baku dan biaya yang diinput finance" rows={finance} loading={loading} />
      </div>
    </div>
  );
};

const OutTable = ({ title, sub, rows, loading }: { title: string; sub: string; rows: Out[]; loading: boolean }) => {
  const total = rows.reduce((s, r) => s + r.amount, 0);
  return (
    <div className="bo-card p-5">
      <div className="flex items-start justify-between mb-3"><div><h3 className="font-semibold">{title}</h3><p className="text-xs text-muted-foreground">{sub}</p></div><div className="text-right"><div className="text-[10px] uppercase text-muted-foreground">Total</div><div className="font-bold text-destructive">{rp(total)}</div></div></div>
      {loading ? <Skeleton className="h-56 w-full" /> : rows.length === 0 ? <p className="text-sm text-muted-foreground py-12 text-center">Tidak ada data</p> : (
        <div className="overflow-auto max-h-80">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-card"><tr className="text-muted-foreground text-left"><th className="py-2">Tanggal</th><th>Sumber</th><th>Kategori</th><th>Keterangan</th><th className="text-right">Nominal</th></tr></thead>
            <tbody>{rows.slice(0, 200).map((r, i) => (
              <tr key={i} className="border-t border-border"><td className="py-1.5 whitespace-nowrap">{r.date.slice(8)}/{r.date.slice(5, 7)}</td><td><div className="font-medium">{r.source}</div><div className="text-muted-foreground">{r.who}</div></td><td>{r.category}</td><td className="text-muted-foreground max-w-[180px] truncate">{r.note || "-"}</td><td className="text-right font-semibold whitespace-nowrap">{rp(r.amount)}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
};
