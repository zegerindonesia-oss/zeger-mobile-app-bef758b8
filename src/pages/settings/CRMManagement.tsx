import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { CRMNavigation } from "@/components/crm/CRMNavigation";
import { CRMInsights, type InsightDrillTarget } from "@/components/crm/CRMInsights";
import { PointAdjustmentDialog } from "@/components/crm/PointAdjustmentDialog";
import { MessagingWalletCard } from "@/components/crm/MessagingWalletCard";
import * as XLSX from "xlsx";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Users, Search, Download, Upload, Cake, Crown, AlertTriangle, UserPlus, Wallet,
  ShoppingBag, MessageCircle, Loader2, Save, Store, ArrowUpDown, ArrowUp, ArrowDown,
  X, SlidersHorizontal, Share2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { segmentOf, SEGMENT_LABEL, daysToBirthday, waPhone, type Segment } from "@/lib/crm-segments";
import { BlastDialog } from "@/components/crm/BlastDialog";
import { PointsHistoryList } from "@/components/loyalty/PointsHistoryList";
import { ThankYouSettings } from '@/components/crm/ThankYouSettings';
import { PushBroadcast } from '@/components/crm/PushBroadcast';
import { ThankYouDialog } from '@/components/crm/ThankYouDialog';
import { thankYouMessage, type MessageContext } from '@/lib/member-marketing';
import { MemberAccess } from '@/components/crm/MemberAccess';

interface Cust {
  id: string; name: string; phone: string | null; email: string | null; address: string | null; birthday: string | null;
  gender: string | null; member_code: string | null; points: number; branch_id: string | null; branch_name: string | null;
  registered_by_name: string | null; source_channel: string | null; notes: string | null; is_active: boolean; created_at: string;
  order_count: number; total_spent: number; last_order_at: string | null; spent_30d: number;
}
interface Hist { channel: string; ref: string; at: string; amount: number; branch_name: string | null; payment: string | null; items: { name: string; qty: number; subtotal: number }[]; }

const rp = (n: number) => "Rp" + Math.round(Number(n) || 0).toLocaleString("id-ID");
const dt = (s: string | null) => (s ? new Date(s).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" }) : "-");
const stripKak = (name?: string | null) => {
  const cleaned = String(name || "").replace(/^\s*kak(\.|,)?\s+/i, "").trim();
  return cleaned || String(name || "").trim();
};
const CHANNEL: Record<string, string> = { pos: "Kasir POS", app: "Aplikasi", rider: "Rider", qr: "QR Meja", import: "Import Excel", backoffice: "Back Office" };
const SEG_VARIANT: Record<Segment, "default" | "secondary" | "destructive" | "outline"> = { vip: "default", loyal: "secondary", at_risk: "destructive", dormant: "outline", new: "secondary", prospect: "outline" };

type CohortFilter =
  | "all"
  | "new_month"
  | "active_30d"
  | "repeat"
  | "has_points"
  | "spent_30d"
  | "freq_0"
  | "freq_1"
  | "freq_2_3"
  | "freq_4_9"
  | "freq_10_plus"
  | "incomplete_profile"
  | "complete_profile"
  | "missing_phone"
  | "missing_email"
  | "missing_birthday";

const COHORT_LABEL: Record<CohortFilter, string> = {
  all: "Semua",
  new_month: "Baru Bulan Ini",
  active_30d: "Aktif 30 Hari",
  repeat: "Belanja Berulang (>1x)",
  has_points: "Memiliki Poin",
  spent_30d: "Belanja 30 Hari Terakhir",
  freq_0: "Belum Belanja (0x)",
  freq_1: "1 Transaksi",
  freq_2_3: "2–3 Transaksi",
  freq_4_9: "4–9 Transaksi",
  freq_10_plus: "10+ Transaksi",
  incomplete_profile: "Profil Belum Lengkap (<100%)",
  complete_profile: "Profil Lengkap (100%)",
  missing_phone: "Belum Ada No. WhatsApp",
  missing_email: "Belum Ada Email",
  missing_birthday: "Belum Ada Tanggal Lahir",
};

type SortKey = "name" | "branch_name" | "seg" | "completeness" | "order_count" | "total_spent" | "points" | "last_order_at";
const SEG_ORDER: Record<Segment, number> = { vip: 5, loyal: 4, new: 3, at_risk: 2, dormant: 1, prospect: 0 };

const profileCompleteness = (c: Cust) => {
  const checks: [string, boolean][] = [
    ["Nama", Boolean(c.name?.trim() && c.name.trim().toLowerCase() !== "member")],
    ["No. WA", waPhone(c.phone || "").length >= 10],
    ["Email", /\S+@\S+\.\S+/.test(c.email || "")],
    ["Tgl Lahir", Boolean(c.birthday)],
    ["Gender", Boolean(c.gender)],
    ["Alamat", Boolean(c.address?.trim())],
  ];
  const filled = checks.filter(([, ok]) => ok).length;
  const missing = checks.filter(([, ok]) => !ok).map(([label]) => label);
  return { pct: Math.round((filled / checks.length) * 100), filled, total: checks.length, missing };
};

const csvEscape = (v: unknown) => {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export default function CRMManagement() {
  const [rows, setRows] = useState<Cust[]>([]);
  const [branches, setBranches] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [branch, setBranch] = useState("all");
  const [seg, setSeg] = useState<"all" | Segment>("all");
  const [cohort, setCohort] = useState<CohortFilter>("all");
  const [sortKey, setSortKey] = useState<SortKey>("total_spent");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [adjustTarget, setAdjustTarget] = useState<Cust | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const section = location.pathname.split('/').pop();
  const tab = section === 'customers' ? 'data' : ['segments', 'points', 'birthdays', 'campaigns'].includes(section || '') ? section : 'dashboard';
  const setTab = (value: string) => navigate(`/crm/${value === 'data' ? 'customers' : value}`);
  const [pointsMember, setPointsMember] = useState<string>('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [blastOpen, setBlastOpen] = useState(false);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir(key === "name" || key === "branch_name" ? "asc" : "desc");
    }
  };

  const drillToData = (opts: { seg?: "all" | Segment; cohort?: CohortFilter; branch?: string; sort?: SortKey; dir?: "asc" | "desc" }) => {
    setSeg(opts.seg ?? "all");
    setCohort(opts.cohort ?? "all");
    if (opts.branch !== undefined) setBranch(opts.branch);
    if (opts.sort) setSortKey(opts.sort);
    if (opts.dir) setSortDir(opts.dir);
    setSelectedIds(new Set());
    setTab("data");
  };

  const handleInsightDrill = (target: InsightDrillTarget) => {
    if (target.type === "segment") {
      drillToData({ seg: target.segment, cohort: "all", sort: "total_spent", dir: "desc" });
    } else {
      const sortMap: Partial<Record<CohortFilter, SortKey>> = {
        has_points: "points",
        spent_30d: "total_spent",
        repeat: "order_count",
      };
      drillToData({ seg: "all", cohort: target.cohort, sort: sortMap[target.cohort] || "total_spent", dir: "desc" });
    }
  };

  const load = async () => {
    setLoading(true);
    await (supabase as any).rpc("expire_loyalty_points").then(() => null, () => null);
    const data: any[] = [];
    let error: { message: string } | null = null;
    for (let from = 0; ; from += 1000) {
      const result = await (supabase as any).rpc("crm_customer_list").order('id').range(from, from + 999);
      if (result.error) { error = result.error; break; }
      data.push(...(result.data || []));
      if ((result.data || []).length < 1000) break;
    }
    if (error) toast.error("Gagal memuat pelanggan: " + error.message);
    setRows((data || []).map((r: any) => ({ ...r, name: stripKak(r.name), total_spent: Number(r.total_spent), spent_30d: Number(r.spent_30d), order_count: Number(r.order_count) })));
    setLoading(false);
  };
  useEffect(() => {
    document.title = "CRM Pelanggan | Flow F&B";
    load();
    supabase.from("branches").select("id, name").eq("is_active", true).order("name").then(({ data }) => setBranches(data || []));
  }, []);

  const withSeg = useMemo(() => rows.map((r) => ({ ...r, seg: segmentOf(r), prof: profileCompleteness(r) })), [rows]);
  const filtered = useMemo(() => {
    const s = q.toLowerCase();
    const now = Date.now();
    const nowDate = new Date();
    const list = withSeg.filter((r) => {
      if (branch !== "all" && r.branch_id !== branch) return false;
      if (seg !== "all" && r.seg !== seg) return false;
      if (cohort === "new_month") {
        const d = new Date(r.created_at);
        if (d.getMonth() !== nowDate.getMonth() || d.getFullYear() !== nowDate.getFullYear()) return false;
      } else if (cohort === "active_30d") {
        if (!r.last_order_at || now - new Date(r.last_order_at).getTime() >= 30 * 86400000) return false;
      } else if (cohort === "repeat") {
        if (r.order_count <= 1) return false;
      } else if (cohort === "has_points") {
        if ((r.points || 0) <= 0) return false;
      } else if (cohort === "spent_30d") {
        if ((r.spent_30d || 0) <= 0) return false;
      } else if (cohort === "freq_0") {
        if (r.order_count !== 0) return false;
      } else if (cohort === "freq_1") {
        if (r.order_count !== 1) return false;
      } else if (cohort === "freq_2_3") {
        if (r.order_count < 2 || r.order_count > 3) return false;
      } else if (cohort === "freq_4_9") {
        if (r.order_count < 4 || r.order_count > 9) return false;
      } else if (cohort === "freq_10_plus") {
        if (r.order_count < 10) return false;
      } else if (cohort === "incomplete_profile") {
        if (r.prof.pct >= 100) return false;
      } else if (cohort === "complete_profile") {
        if (r.prof.pct < 100) return false;
      } else if (cohort === "missing_phone") {
        if (waPhone(r.phone || "").length >= 10) return false;
      } else if (cohort === "missing_email") {
        if (/\S+@\S+\.\S+/.test(r.email || "")) return false;
      } else if (cohort === "missing_birthday") {
        if (r.birthday) return false;
      }
      if (s && !(r.name?.toLowerCase().includes(s) || r.phone?.includes(s) || r.email?.toLowerCase().includes(s) || r.member_code?.toLowerCase().includes(s))) return false;
      return true;
    });
    const mult = sortDir === "asc" ? 1 : -1;
    return list.sort((a, b) => {
      switch (sortKey) {
        case "name": return mult * (a.name || "").localeCompare(b.name || "", "id");
        case "branch_name": return mult * (a.branch_name || "").localeCompare(b.branch_name || "", "id");
        case "seg": return mult * (SEG_ORDER[a.seg] - SEG_ORDER[b.seg]);
        case "completeness": return mult * (a.prof.pct - b.prof.pct);
        case "order_count": return mult * (a.order_count - b.order_count);
        case "total_spent": return mult * (a.total_spent - b.total_spent);
        case "points": return mult * ((a.points || 0) - (b.points || 0));
        case "last_order_at": {
          const ta = a.last_order_at ? new Date(a.last_order_at).getTime() : 0;
          const tb = b.last_order_at ? new Date(b.last_order_at).getTime() : 0;
          return mult * (ta - tb);
        }
        default: return 0;
      }
    });
  }, [withSeg, q, branch, seg, cohort, sortKey, sortDir]);

  const selectedTargets = useMemo(
    () => (selectedIds.size > 0 ? filtered.filter((r) => selectedIds.has(r.id)) : filtered),
    [filtered, selectedIds]
  );
  const allFilteredSelected = filtered.length > 0 && filtered.every((r) => selectedIds.has(r.id));
  const toggleSelectAll = () => {
    if (allFilteredSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(filtered.map((r) => r.id)));
  };
  const toggleSelectOne = (cid: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(cid) ? next.delete(cid) : next.add(cid);
      return next;
    });
  };

  const scopedRows = useMemo(() => rows.filter(r => branch === "all" || r.branch_id === branch), [rows, branch]);
  const profileStats = useMemo(() => {
    const total = scopedRows.length;
    if (!total) return { avgPct: 0, incomplete: 0, complete: 0, missingPhone: 0, missingEmail: 0, missingBirthday: 0 };
    let sumPct = 0, incomplete = 0, complete = 0, missingPhone = 0, missingEmail = 0, missingBirthday = 0;
    for (const r of scopedRows) {
      const p = profileCompleteness(r);
      sumPct += p.pct;
      if (p.pct < 100) incomplete++; else complete++;
      if (waPhone(r.phone || "").length < 10) missingPhone++;
      if (!/\S+@\S+\.\S+/.test(r.email || "")) missingEmail++;
      if (!r.birthday) missingBirthday++;
    }
    return { avgPct: Math.round(sumPct / total), incomplete, complete, missingPhone, missingEmail, missingBirthday };
  }, [scopedRows]);
  const kpi = useMemo(() => {
    const now = Date.now();
    const newMonth = scopedRows.filter((r) => new Date(r.created_at).getMonth() === new Date().getMonth() && new Date(r.created_at).getFullYear() === new Date().getFullYear()).length;
    const active = scopedRows.filter((r) => r.last_order_at && now - new Date(r.last_order_at).getTime() < 30 * 86400000).length;
    const ltv = scopedRows.reduce((a, r) => a + r.total_spent, 0);
    const orders = scopedRows.reduce((a, r) => a + r.order_count, 0);
    return { total: scopedRows.length, newMonth, active, ltv, aov: orders ? ltv / orders : 0 };
  }, [scopedRows]);
  const segCount = useMemo(() => withSeg.filter(r => branch === "all" || r.branch_id === branch).reduce((a, r) => ({ ...a, [r.seg]: (a[r.seg] || 0) + 1 }), {} as Record<string, number>), [withSeg, branch]);
  const birthdays = useMemo(() => withSeg.filter(r => branch === "all" || r.branch_id === branch).map((r) => ({ r, d: daysToBirthday(r.birthday) })).filter((x) => x.d !== null && x.d <= 7).sort((a, b) => (a.d ?? 0) - (b.d ?? 0)), [withSeg, branch]);
  const byBranch = useMemo(() => {
    const m: Record<string, { n: number; s: number }> = {};
    scopedRows.forEach((r) => { const k = r.branch_name || "Tanpa cabang"; m[k] = m[k] || { n: 0, s: 0 }; m[k].n++; m[k].s += r.total_spent; });
    return Object.entries(m).sort((a, b) => b[1].n - a[1].n);
  }, [scopedRows]);

  const exportXlsx = (source = selectedTargets) => {
    const data = source.map((c) => ({
      "Nama": c.name, "No HP": c.phone || "", "Email": c.email || "", "Alamat": c.address || "", "Tanggal Lahir": c.birthday || "",
      "Gender": c.gender || "", "Kode Member": c.member_code || "", "Poin": c.points, "Cabang": c.branch_name || "",
      "Didaftarkan Oleh": c.registered_by_name || "", "Channel": CHANNEL[c.source_channel || ""] || c.source_channel || "",
      "Segmen": SEGMENT_LABEL[c.seg], "Jumlah Transaksi": c.order_count, "Total Belanja": c.total_spent,
      "Belanja 30 Hari": c.spent_30d, "Terakhir Belanja": c.last_order_at ? c.last_order_at.slice(0, 10) : "", "Terdaftar": c.created_at.slice(0, 10), "Catatan": c.notes || "",
    }));
    const ws = XLSX.utils.json_to_sheet(data); const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Pelanggan");
    const d = new Date();
    XLSX.writeFile(wb, `pelanggan-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}.xlsx`);
  };

  /** Export Meta Ads Custom Audience CSV (ready for Meta Ads Manager → Audiences → Customer List). */
  const exportMetaCsv = (source = selectedTargets) => {
    const header = ["phone", "email", "fn", "ln", "country", "value"];
    const lines = [header.join(",")];
    let validCount = 0;
    source.forEach((c) => {
      const phone = waPhone(c.phone || "");
      const email = (c.email || "").trim().toLowerCase();
      if (!phone && !email) return;
      const parts = stripKak(c.name).split(/\s+/).filter(Boolean);
      const fn = parts[0] || "";
      const ln = parts.slice(1).join(" ");
      lines.push([phone ? `+${phone}` : "", email, fn, ln, "ID", Math.round(c.total_spent || 0)].map(csvEscape).join(","));
      validCount++;
    });
    if (!validCount) return toast.error("Tidak ada pelanggan dengan No HP atau Email valid untuk Meta Ads");
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const d = new Date();
    a.href = url;
    a.download = `meta-custom-audience-${seg !== "all" ? seg : cohort !== "all" ? cohort : "all"}-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`${validCount} pelanggan diekspor ke CSV siap upload di Meta Ads Manager`);
  };

  const sendBirthday = (c: Cust) => {
    const msg = `Halo ${c.name}! 🎉 Selamat ulang tahun dari Zeger Coffee. Ada hadiah spesial menantimu di outlet kami minggu ini ☕`;
    window.open(`https://wa.me/${waPhone(c.phone)}?text=${encodeURIComponent(msg)}`, "_blank");
  };

  return (
    <main className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Users className="w-6 h-6 text-primary" /> CRM & Marketing</h1>
          <p className="text-sm text-muted-foreground">Pelanggan · Loyalty · Marketing</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setImportOpen(true)}><Upload className="w-4 h-4 mr-2" />Import Excel</Button>
          <Button variant="outline" onClick={() => exportXlsx()} disabled={!filtered.length}><Download className="w-4 h-4 mr-2" />Export Excel</Button>
          <Button variant="outline" onClick={() => setBlastOpen(true)} disabled={!filtered.length}><MessageCircle className="w-4 h-4 mr-2" />Kirim Promo</Button>
          <Button onClick={() => setOpenId("new")}><UserPlus className="w-4 h-4 mr-2" />Tambah</Button>
        </div>
      </header>

      <CRMNavigation />
      <Select value={branch} onValueChange={setBranch}><SelectTrigger className="w-full sm:w-64"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Semua Cabang</SelectItem>{branches.map(b => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent></Select>
      <Tabs value={tab} onValueChange={setTab}>


        <TabsContent value="dashboard" className="space-y-4 mt-4">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { l: "Total Pelanggan", v: kpi.total.toLocaleString("id-ID"), i: Users, onClick: () => drillToData({ seg: "all", cohort: "all", sort: "total_spent", dir: "desc" }) },
              { l: "Baru Bulan Ini", v: kpi.newMonth.toLocaleString("id-ID"), i: UserPlus, onClick: () => drillToData({ seg: "all", cohort: "new_month", sort: "last_order_at", dir: "desc" }) },
              { l: "Aktif 30 Hari", v: kpi.active.toLocaleString("id-ID"), i: ShoppingBag, onClick: () => drillToData({ seg: "all", cohort: "active_30d", sort: "last_order_at", dir: "desc" }) },
              { l: "Total Lifetime Value", v: rp(kpi.ltv), i: Wallet, onClick: () => drillToData({ seg: "all", cohort: "all", sort: "total_spent", dir: "desc" }) },
              { l: "Rata-rata per Transaksi", v: rp(kpi.aov), i: Wallet, onClick: () => drillToData({ seg: "all", cohort: "all", sort: "order_count", dir: "desc" }) },
            ].map((k) => (
              <Card
                key={k.l}
                onClick={k.onClick}
                className="cursor-pointer transition hover:border-primary/50 hover:shadow-md active:scale-[0.99]"
              >
                <CardContent className="p-4">
                  <k.i className="w-5 h-5 text-primary mb-2" />
                  <p className="text-xs text-muted-foreground">{k.l}</p>
                  <p className="text-xl font-bold">{loading ? "…" : k.v}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <CRMInsights rows={scopedRows} onDrillDown={handleInsightDrill} />
          <Card><CardHeader className="pb-2"><CardTitle className="text-base">Segmen Pelanggan</CardTitle></CardHeader>
            <CardContent className="grid grid-cols-2 md:grid-cols-6 gap-2">
              {(Object.keys(SEGMENT_LABEL) as Segment[]).map((s) => (
                <Button variant="outline" key={s} onClick={() => drillToData({ seg: s, cohort: "all", sort: "total_spent", dir: "desc" })} className="h-auto flex-col items-start rounded-lg p-3 text-left">
                  <p className="text-xs text-muted-foreground flex items-center gap-1">{s === "vip" && <Crown className="w-3 h-3" />}{s === "at_risk" && <AlertTriangle className="w-3 h-3" />}{SEGMENT_LABEL[s]}</p>
                  <p className="text-2xl font-bold">{segCount[s] || 0}</p>
                </Button>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Kelengkapan Profil & Kesiapan Blast WA / Email</CardTitle>
                  <p className="text-xs text-muted-foreground">Klik baris di bawah untuk melihat daftar pelanggan yang profilnya perlu dilengkapi.</p>
                </div>
                <div className="text-right">
                  <div className="text-xs text-muted-foreground">Rata-rata Kelengkapan</div>
                  <div className="text-xl font-bold text-primary">{profileStats.avgPct}%</div>
                </div>
              </div>
              <div className="h-2 w-full rounded-full bg-muted overflow-hidden mt-2">
                <div
                  className={`h-full rounded-full transition-all ${profileStats.avgPct >= 80 ? "bg-emerald-500" : profileStats.avgPct >= 50 ? "bg-amber-500" : "bg-destructive"}`}
                  style={{ width: `${profileStats.avgPct}%` }}
                />
              </div>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="p-3">Status Data Pelanggan</th>
                    <th className="p-3 text-right">Jumlah</th>
                    <th className="p-3 text-right">Persentase</th>
                    <th className="p-3 w-44">Progress</th>
                  </tr>
                </thead>
                <tbody>
                  {([
                    { label: "Profil Belum Lengkap (<100%)", count: profileStats.incomplete, cohort: "incomplete_profile" as CohortFilter, bar: "bg-amber-500" },
                    { label: "Belum Ada No. WhatsApp (Tidak bisa WA Blast)", count: profileStats.missingPhone, cohort: "missing_phone" as CohortFilter, bar: "bg-destructive" },
                    { label: "Belum Ada Email (Tidak bisa Email Blast)", count: profileStats.missingEmail, cohort: "missing_email" as CohortFilter, bar: "bg-orange-500" },
                    { label: "Belum Ada Tanggal Lahir (Auto-Birthday)", count: profileStats.missingBirthday, cohort: "missing_birthday" as CohortFilter, bar: "bg-sky-500" },
                    { label: "Profil Lengkap 100% (Siap Semua Channel)", count: profileStats.complete, cohort: "complete_profile" as CohortFilter, bar: "bg-emerald-500" },
                  ]).map((row) => {
                    const pct = scopedRows.length ? Math.round((row.count / scopedRows.length) * 100) : 0;
                    return (
                      <tr
                        key={row.cohort}
                        onClick={() => drillToData({ seg: "all", cohort: row.cohort, sort: "completeness", dir: row.cohort === "complete_profile" ? "desc" : "asc" })}
                        className="border-t cursor-pointer hover:bg-accent/50 transition"
                      >
                        <td className="p-3 font-medium">{row.label}</td>
                        <td className="p-3 text-right font-semibold tabular-nums">{row.count.toLocaleString("id-ID")} org</td>
                        <td className="p-3 text-right font-bold tabular-nums">{pct}%</td>
                        <td className="p-3">
                          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                            <div className={`h-full rounded-full ${row.bar}`} style={{ width: `${pct}%` }} />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <div className="grid lg:grid-cols-3 gap-4">
            <Card><CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><Cake className="w-4 h-4 text-primary" />Ulang Tahun 7 Hari ke Depan</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {!birthdays.length && <p className="text-sm text-muted-foreground">Belum ada. Lengkapi tanggal lahir pelanggan.</p>}
                {birthdays.map(({ r, d }) => (
                  <div key={r.id} className="flex items-center justify-between gap-2">
                    <button className="text-left min-w-0" onClick={() => setOpenId(r.id)}>
                      <p className="text-sm font-medium truncate">{r.name}</p>
                      <p className="text-xs text-muted-foreground">{d === 0 ? "Hari ini 🎂" : `${d} hari lagi`} · {r.birthday?.slice(5)}</p>
                    </button>
                    {r.phone && <Button size="sm" variant="outline" onClick={() => sendBirthday(r)}><MessageCircle className="w-4 h-4 mr-1" />Ucapkan</Button>}
                  </div>
                ))}
              </CardContent>
            </Card>
            <Card><CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><Crown className="w-4 h-4 text-primary" />Top Pelanggan</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {[...scopedRows].sort((a, b) => b.total_spent - a.total_spent).slice(0, 6).map((r, i) => (
                  <button key={r.id} onClick={() => setOpenId(r.id)} className="w-full flex justify-between text-sm hover:bg-accent rounded-lg px-2 py-1">
                    <span className="truncate">{i + 1}. {r.name}</span><span className="font-semibold">{rp(r.total_spent)}</span>
                  </button>
                ))}
              </CardContent>
            </Card>
            <Card><CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><Store className="w-4 h-4 text-primary" />Akuisisi per Cabang</CardTitle></CardHeader>
              <CardContent className="space-y-1">
                {byBranch.map(([b, v]) => {
                  const found = branches.find((br) => br.name === b);
                  return (
                    <button
                      key={b}
                      type="button"
                      onClick={() => drillToData({ branch: found?.id || "all", seg: "all", cohort: "all", sort: "total_spent", dir: "desc" })}
                      className="w-full flex justify-between text-sm hover:bg-accent rounded-lg px-2 py-1 text-left transition cursor-pointer"
                    >
                      <span className="truncate">{b}</span>
                      <span className="text-muted-foreground shrink-0">{v.n} org · {rp(v.s)}</span>
                    </button>
                  );
                })}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="segments" className="space-y-5">
          <CRMInsights rows={scopedRows} onDrillDown={handleInsightDrill} />
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="text-left bg-muted"><tr><th className="p-3">Segmen</th><th className="p-3">Pelanggan</th><th className="p-3">Total Belanja</th><th className="p-3">Tindakan</th></tr></thead><tbody>{(Object.keys(SEGMENT_LABEL) as Segment[]).map(s => <tr key={s} className="border-b"><td className="p-3">{SEGMENT_LABEL[s]}</td><td className="p-3">{segCount[s] || 0}</td><td className="p-3">{rp(scopedRows.filter(r => segmentOf(r) === s).reduce((sum, r) => sum + r.total_spent, 0))}</td><td className="p-3"><Button variant="outline" size="sm" onClick={() => drillToData({ seg: s, cohort: 'all' })}>Lihat Pelanggan</Button></td></tr>)}</tbody></table></div>
        </TabsContent>
        <TabsContent value="points" className="space-y-4">
          <h2 className="text-lg font-semibold">Riwayat Perolehan, Penukaran & Kedaluwarsa</h2>
          <Select value={pointsMember} onValueChange={setPointsMember}><SelectTrigger className="w-full sm:max-w-md"><SelectValue placeholder="Pilih pelanggan" /></SelectTrigger><SelectContent>{scopedRows.map(r => <SelectItem key={r.id} value={r.id}>{r.name} · {r.phone || r.member_code || '—'}</SelectItem>)}</SelectContent></Select>
          {pointsMember ? <PointsHistoryList memberId={pointsMember} limit={500} /> : <p className="text-sm text-muted-foreground py-8">Belum ada pelanggan dipilih</p>}
        </TabsContent>
        <TabsContent value="birthdays" className="space-y-4">
          <h2 className="text-lg font-semibold">Ulang Tahun · 7 Hari Mendatang</h2>
          {!birthdays.length && <p className="text-muted-foreground py-8">Tidak ada ulang tahun terdaftar dalam 7 hari mendatang.</p>}
          {birthdays.map(({ r, d }) => <div key={r.id} className="border-b py-3 flex flex-wrap justify-between gap-3"><div><p className="font-medium">{r.name}</p><p className="text-xs text-muted-foreground">{d === 0 ? 'Hari ini' : `${d} hari lagi`} · {r.branch_name || 'Tanpa cabang'} · {r.phone || 'Tanpa nomor HP'}</p></div><Button variant="outline" disabled={!r.phone} onClick={() => sendBirthday(r)}><MessageCircle className="w-4 h-4 mr-2" />Buka WhatsApp</Button></div>)}
        </TabsContent>
        <TabsContent value="campaigns" className="space-y-4">
          <MessagingWalletCard />
          <PushBroadcast />
          <ThankYouSettings />
          <h2 className="text-lg font-semibold">Kampanye WhatsApp & Email</h2>
          <div className="flex flex-wrap items-center gap-3"><Select value={seg} onValueChange={v => setSeg(v as Segment | 'all')}><SelectTrigger className="w-56"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Semua Segmen</SelectItem>{(Object.keys(SEGMENT_LABEL) as Segment[]).map(s => <SelectItem value={s} key={s}>{SEGMENT_LABEL[s]}</SelectItem>)}</SelectContent></Select><Badge variant="secondary">{filtered.length} pelanggan</Badge><Button disabled={!filtered.length} onClick={() => setBlastOpen(true)}><MessageCircle className="w-4 h-4 mr-2" />Susun Pesan</Button><Button variant="outline" disabled={!filtered.length} onClick={() => exportMetaCsv(filtered)}><Share2 className="w-4 h-4 mr-2" />Export Meta Ads (CSV)</Button><Button variant="outline" disabled={!filtered.length} onClick={() => exportXlsx(filtered)}><Download className="w-4 h-4 mr-2" />Export Excel</Button></div>
          <div className="border-y py-4 text-sm space-y-2"><p>Tersedia pilihan <b>Manual Gratis</b> (WA / BCC Email) maupun <b>Blast Resmi 1-Klik</b> (Meta WhatsApp Cloud API & Email API menggunakan Saldo Blast via DOKU).</p><p className="text-muted-foreground">Pesan yang gagal terkirim otomatis di-refund ke saldo blast tenant. Pastikan promo dikirim kepada pelanggan yang bersedia menerima informasi promo.</p></div>
        </TabsContent>

        <TabsContent value="data" className="space-y-3 mt-4">
          <Card><CardContent className="p-3 flex flex-col md:flex-row gap-2">
            <div className="relative flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input className="pl-9" placeholder="Cari nama, No HP, email, kode member…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <Select value={branch} onValueChange={(v) => { setBranch(v); setSelectedIds(new Set()); }}><SelectTrigger className="md:w-52"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">Semua Cabang</SelectItem>{branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent></Select>
            <Select value={seg} onValueChange={(v) => { setSeg(v as any); setSelectedIds(new Set()); }}><SelectTrigger className="md:w-48"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">Semua Segmen</SelectItem>{(Object.keys(SEGMENT_LABEL) as Segment[]).map((s) => <SelectItem key={s} value={s}>{SEGMENT_LABEL[s]}</SelectItem>)}</SelectContent></Select>
          </CardContent></Card>

          {(cohort !== "all" || seg !== "all") && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-muted-foreground">Filter aktif:</span>
              {cohort !== "all" && (
                <Badge variant="secondary" className="gap-1.5 py-1 px-2.5">
                  {COHORT_LABEL[cohort]} ({filtered.length})
                  <button type="button" onClick={() => { setCohort("all"); setSelectedIds(new Set()); }} aria-label="Hapus filter cohort">
                    <X className="w-3 h-3" />
                  </button>
                </Badge>
              )}
              {seg !== "all" && (
                <Badge variant="secondary" className="gap-1.5 py-1 px-2.5">
                  Segmen: {SEGMENT_LABEL[seg]} ({filtered.length})
                  <button type="button" onClick={() => { setSeg("all"); setSelectedIds(new Set()); }} aria-label="Hapus filter segmen">
                    <X className="w-3 h-3" />
                  </button>
                </Badge>
              )}
              <button
                type="button"
                onClick={() => { setCohort("all"); setSeg("all"); setSelectedIds(new Set()); }}
                className="text-primary hover:underline font-medium"
              >
                Reset semua
              </button>
            </div>
          )}

          {selectedIds.size > 0 && (
            <div className="rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Badge>{selectedIds.size} dipilih</Badge>
                <span className="text-xs text-muted-foreground">dari {filtered.length} pelanggan tampil</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" onClick={() => setBlastOpen(true)}>
                  <MessageCircle className="w-4 h-4 mr-1.5" />Kirim Promo WA ({selectedIds.size})
                </Button>
                <Button size="sm" variant="outline" onClick={() => exportMetaCsv(selectedTargets)}>
                  <Share2 className="w-4 h-4 mr-1.5" />Export Meta Ads (CSV)
                </Button>
                <Button size="sm" variant="outline" onClick={() => exportXlsx(selectedTargets)}>
                  <Download className="w-4 h-4 mr-1.5" />Export Excel
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setSelectedIds(new Set())}>
                  Batal
                </Button>
              </div>
            </div>
          )}

          <Card><CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs text-muted-foreground"><tr>
                <th className="p-3 w-10">
                  <Checkbox
                    checked={allFilteredSelected}
                    onCheckedChange={toggleSelectAll}
                    aria-label="Centang semua pelanggan"
                    title={`Centang semua (${filtered.length} pelanggan)`}
                  />
                </th>
                {([
                  { key: "name", label: "Pelanggan", align: "left" },
                  { key: "branch_name", label: "Cabang · Didaftarkan", align: "left" },
                  { key: "seg", label: "Segmen", align: "left" },
                  { key: "completeness", label: "Kelengkapan Profil", align: "left" },
                  { key: "order_count", label: "Transaksi", align: "right" },
                  { key: "total_spent", label: "Total Belanja", align: "right" },
                  { key: "points", label: "Poin", align: "right" },
                  { key: "last_order_at", label: "Terakhir", align: "left" },
                ] as { key: SortKey; label: string; align: "left" | "right" }[]).map((col) => {
                  const active = sortKey === col.key;
                  const Icon = active ? (sortDir === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
                  return (
                    <th key={col.key} className={`p-3 ${col.align === "right" ? "text-right" : ""}`}>
                      <button
                        type="button"
                        onClick={() => toggleSort(col.key)}
                        className={`inline-flex items-center gap-1 font-semibold hover:text-foreground transition cursor-pointer select-none ${active ? "text-foreground" : ""}`}
                      >
                        {col.label}
                        <Icon className={`w-3.5 h-3.5 ${active ? "text-primary" : "opacity-50"}`} />
                      </button>
                    </th>
                  );
                })}
              </tr></thead>
              <tbody>
                {loading && <tr><td colSpan={9} className="p-6 text-center"><Loader2 className="w-5 h-5 animate-spin inline" /></td></tr>}
                {!loading && !filtered.length && <tr><td colSpan={9} className="p-6 text-center text-muted-foreground">Tidak ada pelanggan</td></tr>}
                {filtered.slice(0, 500).map((c) => (
                  <tr key={c.id} onClick={() => setOpenId(c.id)} className="border-t cursor-pointer hover:bg-accent/50">
                    <td className="p-3" onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={selectedIds.has(c.id)}
                        onCheckedChange={() => toggleSelectOne(c.id)}
                        aria-label={`Pilih ${c.name}`}
                      />
                    </td>
                    <td className="p-3"><p className="font-medium">{c.name}</p><p className="text-xs text-muted-foreground">{c.phone || "-"}</p></td>
                    <td className="p-3"><p>{c.branch_name || "-"}</p><p className="text-xs text-muted-foreground">{c.registered_by_name || "-"} · {CHANNEL[c.source_channel || ""] || c.source_channel || "-"}</p></td>
                    <td className="p-3"><Badge variant={SEG_VARIANT[c.seg]}>{SEGMENT_LABEL[c.seg]}</Badge></td>
                    <td className="p-3 min-w-[130px]" title={c.prof.missing.length ? `Belum lengkap: ${c.prof.missing.join(", ")}` : "Profil lengkap 100%"}>
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 rounded-full bg-muted overflow-hidden">
                          <div
                            className={`h-full rounded-full ${c.prof.pct === 100 ? "bg-emerald-500" : c.prof.pct >= 50 ? "bg-amber-500" : "bg-destructive"}`}
                            style={{ width: `${c.prof.pct}%` }}
                          />
                        </div>
                        <span className="text-xs font-semibold tabular-nums w-9 text-right">{c.prof.pct}%</span>
                      </div>
                      {c.prof.missing.length > 0 && (
                        <p className="text-[10px] text-muted-foreground truncate max-w-[140px]">Kurang: {c.prof.missing.slice(0, 2).join(", ")}</p>
                      )}
                    </td>
                    <td className="p-3 text-right">{c.order_count}</td>
                    <td className="p-3 text-right font-semibold">{rp(c.total_spent)}</td>
                    <td className="p-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1.5">
                        <span className="font-medium tabular-nums">{c.points}</span>
                        <button
                          type="button"
                          onClick={() => setAdjustTarget(c)}
                          title="Adjustment Poin (PIN Owner)"
                          className="rounded-md border px-1.5 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/10 transition"
                        >
                          ±
                        </button>
                      </div>
                    </td>
                    <td className="p-3 text-xs">{dt(c.last_order_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filtered.length > 500 && <p className="p-3 text-xs text-muted-foreground">Menampilkan 500 dari {filtered.length}. Gunakan pencarian/filter atau Export Excel.</p>}
          </CardContent></Card>
        </TabsContent>
      </Tabs>

      <CustomerSheet
        id={openId}
        customer={rows.find((r) => r.id === openId) || null}
        branches={branches}
        onClose={() => setOpenId(null)}
        onSaved={load}
        onAdjustPoints={(c) => setAdjustTarget(c)}
      />
      <PointAdjustmentDialog
        open={!!adjustTarget}
        onOpenChange={(o) => !o && setAdjustTarget(null)}
        customer={adjustTarget}
        onAdjusted={load}
      />
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} branches={branches} onDone={load} />
      <BlastDialog open={blastOpen} onOpenChange={setBlastOpen} targets={selectedTargets} />
    </main>
  );
}

function CustomerSheet({ id, customer, branches, onClose, onSaved, onAdjustPoints }: { id: string | null; customer: Cust | null; branches: { id: string; name: string }[]; onClose: () => void; onSaved: () => void; onAdjustPoints: (c: Cust) => void }) {
  const [form, setForm] = useState<any>({});
  const [hist, setHist] = useState<Hist[]>([]);
  const [loadingH, setLoadingH] = useState(false);
  const [saving, setSaving] = useState(false);
  const [waDraft, setWaDraft] = useState<string | null>(null);
  const [preparingWa, setPreparingWa] = useState(false);
  const isNew = id === "new";

  useEffect(() => {
    if (!id) return;
    setForm(customer ? { name: customer.name, phone: customer.phone || "", email: customer.email || "", address: customer.address || "", birthday: customer.birthday || "", gender: customer.gender || "", notes: customer.notes || "", branch_id: customer.branch_id || "" } : { name: "", phone: "" });
    setHist([]);
    if (!isNew) {
      setLoadingH(true);
      (supabase as any).rpc("crm_customer_history", { _customer: id }).then(({ data, error }: any) => {
        if (error) toast.error(error.message);
        setHist((data || []).map((h: any) => ({ ...h, amount: Number(h.amount) })));
        setLoadingH(false);
      });
    }
  }, [id]); // eslint-disable-line

  const favorites = useMemo(() => {
    const m: Record<string, number> = {};
    hist.forEach((h) => (h.items || []).forEach((i) => { if (i.name) m[i.name] = (m[i.name] || 0) + Number(i.qty || 0); }));
    return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [hist]);
  const monthly = useMemo(() => {
    const m: Record<string, { n: number; s: number }> = {};
    hist.forEach((h) => { const d = new Date(h.at); const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; m[k] = m[k] || { n: 0, s: 0 }; m[k].n++; m[k].s += h.amount; });
    return Object.entries(m).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 6);
  }, [hist]);
  const byChannel = useMemo(() => hist.reduce((a, h) => ({ ...a, [h.channel]: (a[h.channel] || 0) + h.amount }), {} as Record<string, number>), [hist]);

  const save = async () => {
    const cleanName = stripKak(form.name);
    if (!cleanName) return toast.error("Nama wajib diisi");
    setSaving(true);
    const { error } = await (supabase as any).rpc("crm_upsert_customer", { _id: isNew ? null : id, _data: { ...form, name: cleanName } });
    setSaving(false);
    if (error) return toast.error("Gagal simpan: " + error.message);
    toast.success("Data pelanggan tersimpan");
    onSaved(); if (isNew) onClose();
  };
  const f = (k: string) => ({ value: form[k] || "", onChange: (e: any) => setForm({ ...form, [k]: e.target.value }) });

  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-2xl overflow-y-auto">
        <SheetHeader><SheetTitle>{isNew ? "Pelanggan Baru" : customer?.name}</SheetTitle></SheetHeader>
        {customer?.phone && <Button className="mt-4" variant="outline" disabled={preparingWa} onClick={async () => {
          setPreparingWa(true);
          const { data, error } = await supabase.rpc('get_crm_message_context', { _branch_id: customer.branch_id || undefined });
          setPreparingWa(false);
          if (error || !data) return toast.error('Pesan belum dapat disiapkan');
          setWaDraft(thankYouMessage(data as unknown as MessageContext, customer));
        }}><MessageCircle />{preparingWa ? 'Menyiapkan…' : 'WhatsApp Poin & Ulasan'}</Button>}
        {waDraft !== null && customer?.phone && <ThankYouDialog phone={customer.phone} message={waDraft} onClose={() => setWaDraft(null)} />}
        {customer && <MemberAccess key={customer.id} member={customer} />}
        {customer && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
            {[["Total Belanja", rp(customer.total_spent)], ["Transaksi", customer.order_count], ["Rata-rata", rp(customer.order_count ? customer.total_spent / customer.order_count : 0)]].map(([l, v]) => (
              <div key={l as string} className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">{l}</p><p className="font-bold">{v}</p></div>
            ))}
            <div className="rounded-xl border p-3 flex flex-col justify-between gap-1">
              <div><p className="text-xs text-muted-foreground">Poin</p><p className="font-bold">{customer.points}</p></div>
              <Button size="sm" variant="outline" className="h-7 text-xs px-2 w-full" onClick={() => onAdjustPoints(customer)}>
                <SlidersHorizontal className="w-3 h-3 mr-1" />Adjust Poin
              </Button>
            </div>
          </div>
        )}
        {customer && (
          <p className="text-xs text-muted-foreground mt-3">
            Kode {customer.member_code || "-"} · Terdaftar {dt(customer.created_at)} di <b>{customer.branch_name || "-"}</b> oleh <b>{customer.registered_by_name || "-"}</b> via {CHANNEL[customer.source_channel || ""] || customer.source_channel || "-"} · Segmen {SEGMENT_LABEL[segmentOf(customer)]}
          </p>
        )}
        <Tabs defaultValue={isNew ? "profil" : "ringkasan"} className="mt-4">
          <TabsList>{!isNew && <TabsTrigger value="ringkasan">Ringkasan</TabsTrigger>}<TabsTrigger value="profil">Profil</TabsTrigger>{!isNew && <TabsTrigger value="riwayat">Riwayat ({hist.length})</TabsTrigger>}{!isNew && <TabsTrigger value="poin">Riwayat Poin</TabsTrigger>}</TabsList>
          <TabsContent value="ringkasan" className="space-y-4 mt-3">
            {loadingH ? <Loader2 className="w-5 h-5 animate-spin" /> : <>
              <div><p className="text-sm font-semibold mb-2">Menu Favorit</p>
                {!favorites.length && <p className="text-sm text-muted-foreground">Belum ada data item.</p>}
                {favorites.map(([n, q]) => <div key={n} className="flex justify-between text-sm py-0.5"><span>{n}</span><span className="text-muted-foreground">{q}×</span></div>)}</div>
              <div><p className="text-sm font-semibold mb-2">Belanja per Bulan</p>
                {monthly.map(([m, v]) => <div key={m} className="flex justify-between text-sm py-0.5"><span>{m}</span><span>{v.n} trx · <b>{rp(v.s)}</b></span></div>)}</div>
              <div><p className="text-sm font-semibold mb-2">Per Channel</p>
                {Object.entries(byChannel).map(([c, s]) => <div key={c} className="flex justify-between text-sm py-0.5"><span>{c}</span><b>{rp(s)}</b></div>)}</div>
            </>}
          </TabsContent>
          <TabsContent value="profil" className="space-y-3 mt-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="text-xs space-y-1">Nama<Input {...f("name")} /></label>
              <label className="text-xs space-y-1">No HP<Input {...f("phone")} inputMode="tel" /></label>
              <label className="text-xs space-y-1">Email<Input {...f("email")} type="email" /></label>
              <label className="text-xs space-y-1">Tanggal Lahir<Input {...f("birthday")} type="date" /></label>
              <label className="text-xs space-y-1">Gender
                <Select value={form.gender || "none"} onValueChange={(v) => setForm({ ...form, gender: v === "none" ? "" : v })}><SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="none">-</SelectItem><SelectItem value="L">Laki-laki</SelectItem><SelectItem value="P">Perempuan</SelectItem></SelectContent></Select></label>
              <label className="text-xs space-y-1">Cabang
                <Select value={form.branch_id || "none"} onValueChange={(v) => setForm({ ...form, branch_id: v === "none" ? "" : v })}><SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="none">-</SelectItem>{branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent></Select></label>
            </div>
            <label className="text-xs space-y-1 block">Alamat<Textarea {...f("address")} rows={2} /></label>
            <label className="text-xs space-y-1 block">Catatan (alergi, preferensi, dll)<Textarea {...f("notes")} rows={2} /></label>
            <Button onClick={save} disabled={saving} className="w-full">{saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}Simpan</Button>
          </TabsContent>
          <TabsContent value="poin" className="mt-3 space-y-3">
            {customer && (
              <div className="flex items-center justify-between rounded-xl border p-3 bg-muted/30">
                <div>
                  <p className="text-xs text-muted-foreground">Saldo Poin Saat Ini</p>
                  <p className="text-lg font-bold">{customer.points.toLocaleString("id-ID")} poin</p>
                </div>
                <Button size="sm" onClick={() => onAdjustPoints(customer)}>
                  <SlidersHorizontal className="w-4 h-4 mr-1.5" />Adjustment Poin (PIN Owner)
                </Button>
              </div>
            )}
            {!isNew && <PointsHistoryList memberId={id} limit={200} />}
          </TabsContent>
          <TabsContent value="riwayat" className="space-y-2 mt-3">
            {loadingH && <Loader2 className="w-5 h-5 animate-spin" />}
            {!loadingH && !hist.length && <p className="text-sm text-muted-foreground">Belum ada transaksi.</p>}
            {hist.map((h, i) => (
              <div key={i} className="rounded-xl border p-3">
                <div className="flex justify-between text-sm"><span className="font-medium">{h.ref}</span><b>{rp(h.amount)}</b></div>
                <p className="text-xs text-muted-foreground">{new Date(h.at).toLocaleString("id-ID")} · <Badge variant="outline" className="text-[10px]">{h.channel}</Badge> · {h.branch_name || "-"} · {h.payment || "-"}</p>
                {!!h.items?.length && <p className="text-xs mt-1">{h.items.map((it) => `${it.qty}× ${it.name}`).join(", ")}</p>}
              </div>
            ))}
          </TabsContent>
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}

function ImportDialog({ open, onOpenChange, branches, onDone }: { open: boolean; onOpenChange: (v: boolean) => void; branches: { id: string; name: string }[]; onDone: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);

  const template = () => {
    const ws = XLSX.utils.json_to_sheet([{ "Nama": "Budi Santoso", "No HP": "081234567890", "Email": "budi@email.com", "Alamat": "Jl. Kemiri 1", "Tanggal Lahir": "1995-08-17", "Gender": "L", "Cabang": branches[0]?.name || "", "Catatan": "" }]);
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Pelanggan"); XLSX.writeFile(wb, "template-pelanggan.xlsx");
  };
  const pick = async (file: File) => {
    const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true });
    const raw: any[] = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" });
    const g = (r: any, ...keys: string[]) => { for (const k of Object.keys(r)) if (keys.some((x) => k.toLowerCase().startsWith(x))) return r[k]; return ""; };
    const toDate = (v: any) => {
      if (v instanceof Date) return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`;
      const s = String(v || "").trim(); const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
      return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : s;
    };
    setRows(raw.map((r) => {
      const bn = String(g(r, "cabang", "branch")).trim().toLowerCase();
      return {
        name: stripKak(String(g(r, "nama", "name"))), phone: String(g(r, "no hp", "hp", "phone", "telepon")).trim(),
        email: String(g(r, "email")).trim(), address: String(g(r, "alamat", "address")).trim(), birthday: toDate(g(r, "tanggal lahir", "ulang", "birthday")),
        gender: String(g(r, "gender", "jenis")).trim().toUpperCase().slice(0, 1), notes: String(g(r, "catatan", "notes")).trim(),
        branch_id: branches.find((b) => b.name.toLowerCase() === bn)?.id || "", source_channel: "import",
      };
    }).filter((r) => r.name || r.phone));
  };
  const run = async () => {
    setBusy(true); let ok = 0, fail = 0;
    for (let i = 0; i < rows.length; i++) {
      const { error } = await (supabase as any).rpc("crm_upsert_customer", { _id: null, _data: rows[i] });
      error ? fail++ : ok++; setProgress(i + 1);
    }
    setBusy(false); toast.success(`${ok} pelanggan tersimpan${fail ? `, ${fail} gagal` : ""}`);
    setRows([]); setProgress(0); onOpenChange(false); onDone();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>Import Pelanggan dari Excel</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">Kolom: Nama, No HP, Email, Alamat, Tanggal Lahir (YYYY-MM-DD), Gender (L/P), Cabang, Catatan. No HP yang sudah ada akan diperbarui, bukan dobel.</p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={template}><Download className="w-4 h-4 mr-2" />Download Template</Button>
          <Button variant="outline" onClick={() => fileRef.current?.click()}><Upload className="w-4 h-4 mr-2" />Pilih File</Button>
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
        </div>
        {!!rows.length && (
          <div className="max-h-64 overflow-auto border rounded-lg text-xs">
            <table className="w-full"><thead className="bg-muted/50"><tr><th className="p-2 text-left">Nama</th><th className="p-2 text-left">No HP</th><th className="p-2 text-left">Lahir</th><th className="p-2 text-left">Cabang</th></tr></thead>
              <tbody>{rows.slice(0, 100).map((r, i) => <tr key={i} className="border-t"><td className="p-2">{r.name}</td><td className="p-2">{r.phone}</td><td className="p-2">{r.birthday}</td><td className="p-2">{branches.find((b) => b.id === r.branch_id)?.name || "-"}</td></tr>)}</tbody></table>
          </div>
        )}
        <Button onClick={run} disabled={!rows.length || busy}>{busy ? `Menyimpan ${progress}/${rows.length}…` : `Import ${rows.length} pelanggan`}</Button>
      </DialogContent>
    </Dialog>
  );
}
