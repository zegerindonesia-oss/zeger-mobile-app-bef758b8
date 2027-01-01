import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { ArrowRight, ArrowRightLeft, RefreshCw, XCircle } from "lucide-react";
import { deductTransferredOut, latestShiftLeftover } from "@/lib/rider-leftover";

const db = supabase as any;
const ymdJkt = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });

interface LeftoverEntry {
  product_id: string;
  name: string;
  available: number;
}

/** Back Office (Hub & HO): Transfer Stok sisa shift antar rider agar fisik & sistem selalu sinkron. */
export function RiderLeftoverTransfer({ branchId }: { branchId?: string }) {
  const { userProfile } = useAuth() as any;
  const isHO = ["ho_admin", "ho_owner", "1_HO_Admin", "1_HO_Owner"].includes(userProfile?.role || "");
  const [hubs, setHubs] = useState<{ id: string; name: string }[]>([]);
  const [selectedHubId, setSelectedHubId] = useState<string>(branchId || userProfile?.branch_id || "");
  const [riders, setRiders] = useState<{ id: string; full_name: string }[]>([]);
  const [fromRiderId, setFromRiderId] = useState<string>("");
  const [toRiderId, setToRiderId] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [sourceShift, setSourceShift] = useState<{ id: string; date: string; number: number } | null>(null);
  const [items, setItems] = useState<LeftoverEntry[]>([]);
  const [transferQty, setTransferQty] = useState<Record<string, number>>({});
  const [loadingSource, setLoadingSource] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [history, setHistory] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Load hubs
  useEffect(() => {
    db.from("branches")
      .select("id, name, branch_type")
      .eq("branch_type", "hub")
      .eq("is_active", true)
      .order("name")
      .then(({ data }: any) => {
        const list = (data || []).map((b: any) => ({ id: b.id, name: b.name }));
        setHubs(list);
        setSelectedHubId((cur) => {
          if (cur && list.some((b: any) => b.id === cur)) return cur;
          if (branchId && list.some((b: any) => b.id === branchId)) return branchId;
          if (userProfile?.branch_id && list.some((b: any) => b.id === userProfile.branch_id)) return userProfile.branch_id;
          return list[0]?.id || cur || "";
        });
      });
  }, [branchId, userProfile?.branch_id]);

  // Load active riders & transfer history for selectedHubId
  const loadHistory = async (hubId: string) => {
    if (!hubId) { setHistory([]); return; }
    setLoadingHistory(true);
    const { data, error } = await db
      .from("rider_leftover_transfers")
      .select(`
        id, status, source_shift_date, notes, created_at, consumed_at,
        from_rider:profiles!rider_leftover_transfers_from_rider_id_fkey(full_name),
        to_rider:profiles!rider_leftover_transfers_to_rider_id_fkey(full_name),
        items:rider_leftover_transfer_items(id, quantity, product:products(name))
      `)
      .eq("hub_branch_id", hubId)
      .order("created_at", { ascending: false })
      .limit(25);
    setLoadingHistory(false);
    if (!error) setHistory(data || []);
  };

  useEffect(() => {
    if (!selectedHubId) return;
    let q = db
      .from("profiles")
      .select("id, full_name")
      .in("role", ["rider", "sb_rider", "bh_rider"])
      .eq("is_active", true)
      .order("full_name");
    if (!isHO) q = q.eq("branch_id", selectedHubId);
    q.then(({ data }: any) => setRiders(data || []));
    void loadHistory(selectedHubId);
  }, [selectedHubId, isHO]);

  // Load latest unconsumed leftover for fromRiderId
  const loadFromRiderLeftover = async (rid: string) => {
    if (!rid) {
      setSourceShift(null);
      setItems([]);
      setTransferQty({});
      return;
    }
    setLoadingSource(true);
    setSourceShift(null);
    setItems([]);
    setTransferQty({});
    try {
      const src = async (day: string) => {
        const { data, error } = await db.rpc("rider_leftover_source", { _rider: rid, _day: day });
        if (error) throw error;
        return data || {};
      };
      const first = await src(ymdJkt(new Date()));
      const days: string[] = first.days || [];
      const consumedSet = new Set<string>(Array.isArray(first.consumed_shift_ids) ? first.consumed_shift_ids : []);

      for (const day of days) {
        const d = await src(day);
        const res = latestShiftLeftover(d.shifts || [], d.movements || [], d.waste || []);
        if (!res) continue;
        if (consumedSet.has(res.shift.id)) {
          toast.info(`Sisa stok shift #${res.shift.shift_number} (${day}) sudah dipakai di order sebelumnya`);
          break;
        }
        const remaining = deductTransferredOut(res.items, res.shift.id, d.transferred_out || []);
        const entries: LeftoverEntry[] = Object.entries(remaining)
          .map(([product_id, v]) => ({ product_id, name: v.name || "-", available: v.qty }))
          .sort((a, b) => a.name.localeCompare(b.name));
        setSourceShift({ id: res.shift.id, date: day, number: res.shift.shift_number || 1 });
        setItems(entries);
        // Default: pre-fill all available quantities so Hub can adjust or submit in 1 click
        const initQty: Record<string, number> = {};
        entries.forEach((e) => { initQty[e.product_id] = e.available; });
        setTransferQty(initQty);
        break;
      }
    } catch (e: any) {
      toast.error(e.message || "Gagal memuat sisa stok rider");
    } finally {
      setLoadingSource(false);
    }
  };

  useEffect(() => {
    void loadFromRiderLeftover(fromRiderId);
    if (toRiderId && toRiderId === fromRiderId) setToRiderId("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromRiderId]);

  const pickedItems = useMemo(
    () => items.filter((it) => (transferQty[it.product_id] || 0) > 0).map((it) => ({
      product_id: it.product_id,
      quantity: Math.min(it.available, Math.max(0, Math.floor(transferQty[it.product_id] || 0))),
    })).filter((it) => it.quantity > 0),
    [items, transferQty]
  );

  const totalPickedCups = useMemo(() => pickedItems.reduce((s, i) => s + i.quantity, 0), [pickedItems]);

  const handleSubmit = async () => {
    if (!selectedHubId || !fromRiderId || !toRiderId || !sourceShift || !pickedItems.length) {
      return toast.error("Pilih rider asal, rider tujuan, dan minimal 1 item untuk di-transfer");
    }
    setSubmitting(true);
    const { error } = await db.rpc("create_rider_leftover_transfer", {
      _hub_branch_id: selectedHubId,
      _from_rider_id: fromRiderId,
      _to_rider_id: toRiderId,
      _source_shift_id: sourceShift.id,
      _source_shift_date: sourceShift.date,
      _items: pickedItems,
      _notes: notes || null,
    });
    setSubmitting(false);
    if (error) return toast.error(error.message || "Gagal memproses Transfer Stok");
    const fromName = riders.find((r) => r.id === fromRiderId)?.full_name || "Rider asal";
    const toName = riders.find((r) => r.id === toRiderId)?.full_name || "Rider tujuan";
    toast.success(`Transfer Stok berhasil: ${totalPickedCups} cup dari ${fromName} → ${toName}`);
    setNotes("");
    await Promise.all([loadFromRiderLeftover(fromRiderId), loadHistory(selectedHubId)]);
  };

  const handleCancel = async (transferId: string) => {
    const { error } = await db.rpc("cancel_rider_leftover_transfer", { _transfer_id: transferId });
    if (error) return toast.error(error.message || "Gagal membatalkan transfer");
    toast.success("Transfer Stok dibatalkan — sisa kembali ke rider asal");
    await Promise.all([loadFromRiderLeftover(fromRiderId), loadHistory(selectedHubId)]);
  };

  const statusBadge = (st: string) => {
    if (st === "consumed") return <Badge className="bg-emerald-600 text-white">Sudah Terkirim</Badge>;
    if (st === "cancelled") return <Badge variant="outline">Dibatalkan</Badge>;
    return <Badge variant="secondary" className="border-amber-500/40 bg-amber-500/15 text-amber-800">Menunggu Order Tujuan</Badge>;
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <ArrowRightLeft className="h-5 w-5 text-primary" />
              Transfer Stok Antar Rider
            </CardTitle>
            <p className="mt-1 text-xs text-muted-foreground">
              Gunakan jika sisa stok shift rider dialihkan/dibawa oleh rider lain. Saldo sisa rider asal otomatis berkurang dan otomatis masuk saat rider tujuan order berikutnya.
            </p>
          </div>
          {isHO && hubs.length > 0 && (
            <div className="min-w-[220px]">
              <Select value={selectedHubId} onValueChange={setSelectedHubId}>
                <SelectTrigger className="h-9">
                  <SelectValue placeholder="Pilih Branch Hub" />
                </SelectTrigger>
                <SelectContent>
                  {hubs.map((h) => (
                    <SelectItem key={h.id} value={h.id}>{h.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1">
            <label className="text-xs font-semibold">Dari Rider (Pemilik Sisa Stok)</label>
            <Select value={fromRiderId} onValueChange={setFromRiderId}>
              <SelectTrigger>
                <SelectValue placeholder="Pilih rider asal…" />
              </SelectTrigger>
              <SelectContent>
                {riders.map((r) => (
                  <SelectItem key={r.id} value={r.id}>{r.full_name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold">Ke Rider (Penerima Stok Fisik)</label>
            <Select value={toRiderId} onValueChange={setToRiderId}>
              <SelectTrigger>
                <SelectValue placeholder="Pilih rider tujuan…" />
              </SelectTrigger>
              <SelectContent>
                {riders.filter((r) => r.id !== fromRiderId).map((r) => (
                  <SelectItem key={r.id} value={r.id}>{r.full_name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {fromRiderId && (
          <div className="space-y-2 rounded-xl border bg-muted/20 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold">
                {loadingSource
                  ? "Memuat sisa stok shift terakhir…"
                  : sourceShift
                    ? `Sisa Stok Shift #${sourceShift.number} (${sourceShift.date}) — ${items.length} menu tersedia`
                    : "Tidak ada sisa stok tersedia untuk di-transfer"}
              </div>
              {items.length > 0 && (
                <div className="flex gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => {
                      const all: Record<string, number> = {};
                      items.forEach((it) => { all[it.product_id] = it.available; });
                      setTransferQty(all);
                    }}
                  >
                    Transfer Semua
                  </Button>
                  <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setTransferQty({})}>
                    Reset
                  </Button>
                </div>
              )}
            </div>

            {items.length > 0 && (
              <div className="grid max-h-64 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
                {items.map((it) => (
                  <div key={it.product_id} className="flex items-center justify-between gap-2 rounded-lg border bg-background p-2 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{it.name}</p>
                      <p className="text-[11px] text-muted-foreground">Sisa tersedia: {it.available} cup</p>
                    </div>
                    <Input
                      type="number"
                      min={0}
                      max={it.available}
                      className="h-8 w-16 text-center"
                      value={transferQty[it.product_id] ?? 0}
                      onChange={(e) => {
                        const v = Math.min(it.available, Math.max(0, Number(e.target.value) || 0));
                        setTransferQty((s) => ({ ...s, [it.product_id]: v }));
                      }}
                    />
                  </div>
                ))}
              </div>
            )}

            {items.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Input
                  className="min-w-[220px] flex-1"
                  placeholder="Catatan (misal: Fajar libur besok, sisa dibawa Pak Tri)"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
                <Button
                  disabled={submitting || !toRiderId || totalPickedCups === 0}
                  onClick={handleSubmit}
                >
                  <ArrowRightLeft className="mr-1.5 h-4 w-4" />
                  Proses Transfer Stok ({totalPickedCups} cup)
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Riwayat Transfer Stok */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold">Riwayat Transfer Stok Antar Rider</h4>
            <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs" onClick={() => selectedHubId && loadHistory(selectedHubId)}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
          </div>
          {loadingHistory && !history.length ? (
            <p className="text-xs text-muted-foreground">Memuat riwayat transfer…</p>
          ) : !history.length ? (
            <p className="text-xs text-muted-foreground">Belum ada riwayat Transfer Stok antar rider.</p>
          ) : (
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {history.map((tr: any) => {
                const total = (tr.items || []).reduce((s: number, i: any) => s + Number(i.quantity || 0), 0);
                return (
                  <div key={tr.id} className="rounded-lg border p-2.5 text-xs space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                        <span>{tr.from_rider?.full_name || "Rider Asal"}</span>
                        <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                        <span>{tr.to_rider?.full_name || "Rider Tujuan"}</span>
                        <span className="font-normal text-muted-foreground">({total} cup)</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {statusBadge(tr.status)}
                        {tr.status === "pending" && (
                          <Button size="sm" variant="ghost" className="h-6 px-2 text-xs text-destructive" onClick={() => handleCancel(tr.id)}>
                            <XCircle className="mr-1 h-3.5 w-3.5" /> Batalkan
                          </Button>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(tr.items || []).map((it: any) => (
                        <Badge key={it.id} variant="outline" className="font-normal">
                          {it.product?.name || "-"}: <b className="ml-1">{it.quantity}</b>
                        </Badge>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span>
                        {new Date(tr.created_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "short", timeStyle: "short" })} WIB
                        {" • "}Sisa shift {tr.source_shift_date}
                      </span>
                      {tr.notes && <span className="italic">Catatan: {tr.notes}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
