import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Wallet, PlusCircle, Loader2, RefreshCw, Sparkles, History, Send, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useTenantModules } from "@/hooks/useTenantModules";
import { toast } from "sonner";

export interface MessagingWalletData {
  tenant_id: string;
  balance_idr: number;
  wa_unit_price_idr: number;
  email_unit_price_idr: number;
  recent_ledger: { id: string; change_idr: number; balance_after_idr: number; kind: string; description: string; created_at: string }[];
  recent_campaigns: { id: string; channel: string; title: string; target_count: number; sent_count: number; failed_count: number; total_cost_idr: number; status: string; created_at: string }[];
}

const rp = (n: number) => "Rp" + Math.round(Number(n) || 0).toLocaleString("id-ID");
const PRESETS = [50000, 150000, 500000, 1000000];

export function MessagingWalletCard({ onWalletLoaded }: { onWalletLoaded?: (w: MessagingWalletData) => void }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { isPlatformOwner } = useTenantModules();
  const [wallet, setWallet] = useState<MessagingWalletData | null>(null);
  const [loading, setLoading] = useState(true);
  const [topupOpen, setTopupOpen] = useState(false);
  const [amount, setAmount] = useState<number>(150000);
  const [paying, setPaying] = useState(false);
  const [adminTopupOpen, setAdminTopupOpen] = useState(false);
  const [adminAmount, setAdminAmount] = useState("100000");
  const [adminNote, setAdminNote] = useState("Top-up saldo blast oleh admin FlowF&B");
  const [adminSaving, setAdminSaving] = useState(false);

  const loadWallet = async () => {
    setLoading(true);
    const { data, error } = await (supabase as any).rpc("crm_get_wallet");
    setLoading(false);
    if (error) return;
    if (data) {
      setWallet(data as MessagingWalletData);
      onWalletLoaded?.(data as MessagingWalletData);
    }
  };

  useEffect(() => {
    void loadWallet();
  }, []);

  // Verify DOKU top-up status when returning from DOKU Checkout
  useEffect(() => {
    const topupId = searchParams.get("topup_payment");
    if (!topupId) return;
    (async () => {
      const { data, error } = await supabase.functions.invoke("doku-payment", {
        body: { action: "status_crm_topup", topup_id: topupId },
      });
      if (!error && data?.paid) {
        toast.success("Top-up saldo blast via DOKU berhasil! Saldo Anda sudah bertambah.");
        void loadWallet();
      } else if (!error && data?.status) {
        toast.info(`Status pembayaran DOKU: ${data.status}`);
      }
      const next = new URLSearchParams(searchParams);
      next.delete("topup_payment");
      setSearchParams(next, { replace: true });
    })();
  }, [searchParams]); // eslint-disable-line

  const startDokuTopup = async () => {
    if (amount < 10000) return toast.error("Minimal top-up Rp10.000");
    setPaying(true);
    const { data, error } = await supabase.functions.invoke("doku-payment", {
      body: {
        action: "create_crm_topup",
        amount_idr: amount,
        return_url: `${window.location.origin}/crm/campaigns`,
      },
    });
    setPaying(false);
    if (error || !data?.payment_url) {
      return toast.error(data?.error || error?.message || "Gagal membuat pembayaran DOKU");
    }
    window.open(data.payment_url, "_blank", "noopener");
    toast.success("Halaman pembayaran DOKU dibuka. Setelah bayar, klik Refresh untuk cek saldo.");
    setTopupOpen(false);
  };

  const handleAdminTopup = async () => {
    const amt = Math.round(Number(adminAmount) || 0);
    if (!amt) return toast.error("Masukkan nominal");
    setAdminSaving(true);
    const { error } = await (supabase as any).rpc("crm_superadmin_topup_wallet", {
      _tenant_id: wallet?.tenant_id || null,
      _amount_idr: amt,
      _note: adminNote,
    });
    setAdminSaving(false);
    if (error) return toast.error(error.message);
    toast.success(`Saldo berhasil ditambah ${rp(amt)}`);
    setAdminTopupOpen(false);
    void loadWallet();
  };

  const balance = Number(wallet?.balance_idr || 0);
  const waPrice = Number(wallet?.wa_unit_price_idr || 900);
  const emailPrice = Number(wallet?.email_unit_price_idr || 40);
  const estWa = Math.floor(balance / waPrice);
  const estEmail = Math.floor(balance / emailPrice);

  return (
    <div className="space-y-4">
      <Card className="border-primary/20 bg-gradient-to-br from-primary/5 via-background to-background">
        <CardContent className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-primary uppercase tracking-wide">
              <Wallet className="w-4 h-4" /> Dompet Saldo Blast Resmi (Meta WA & Email)
            </div>
            <div className="text-3xl font-extrabold tabular-nums">
              {loading ? "…" : rp(balance)}
            </div>
            <p className="text-xs text-muted-foreground">
              Estimasi kuota: <b>±{estWa.toLocaleString("id-ID")} WhatsApp Resmi</b> ({rp(waPrice)}/pesan) atau{" "}
              <b>±{estEmail.toLocaleString("id-ID")} Email Resmi</b> ({rp(emailPrice)}/email). Pesan gagal otomatis di-refund.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button onClick={() => setTopupOpen(true)}>
              <PlusCircle className="w-4 h-4 mr-2" /> Isi Saldo via DOKU
            </Button>
            {isPlatformOwner && (
              <Button variant="outline" onClick={() => setAdminTopupOpen(true)}>
                <ShieldCheck className="w-4 h-4 mr-1.5" /> Top-Up Admin
              </Button>
            )}
            <Button variant="ghost" size="icon" onClick={loadWallet} title="Refresh saldo">
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Send className="w-4 h-4 text-primary" /> Riwayat Kampanye Blast Resmi
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-60 overflow-y-auto">
            {!wallet?.recent_campaigns?.length ? (
              <p className="text-xs text-muted-foreground py-4">Belum ada kampanye blast resmi yang dikirim.</p>
            ) : (
              wallet.recent_campaigns.map((c) => (
                <div key={c.id} className="rounded-lg border p-2.5 text-xs flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{c.title}</div>
                    <div className="text-muted-foreground">
                      {c.channel === "whatsapp_meta" ? "WhatsApp Meta" : "Email API"} · Terkirim {c.sent_count}/{c.target_count}
                      {c.failed_count > 0 ? ` (${c.failed_count} gagal)` : ""}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-semibold tabular-nums">{rp(c.total_cost_idr)}</div>
                    <Badge variant={c.status === "completed" ? "secondary" : "destructive"} className="text-[10px]">
                      {c.status}
                    </Badge>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <History className="w-4 h-4 text-primary" /> Mutasi Saldo Blast
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-60 overflow-y-auto">
            {!wallet?.recent_ledger?.length ? (
              <p className="text-xs text-muted-foreground py-4">Belum ada mutasi saldo.</p>
            ) : (
              wallet.recent_ledger.map((l) => (
                <div key={l.id} className="rounded-lg border p-2.5 text-xs flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium truncate">{l.description}</div>
                    <div className="text-muted-foreground">{new Date(l.created_at).toLocaleString("id-ID")}</div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <div className={`font-bold ${l.change_idr >= 0 ? "text-emerald-600" : "text-destructive"}`}>
                      {l.change_idr >= 0 ? `+${rp(l.change_idr)}` : `-${rp(Math.abs(l.change_idr))}`}
                    </div>
                    <div className="text-[10px] text-muted-foreground">Saldo {rp(l.balance_after_idr)}</div>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* DOKU Top-up Dialog */}
      <Dialog open={topupOpen} onOpenChange={setTopupOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-primary" /> Isi Saldo Blast via DOKU
            </DialogTitle>
            <DialogDescription>
              Bayar instan pakai QRIS, Virtual Account, atau e-Wallet via DOKU. Saldo otomatis masuk setelah pembayaran lunas.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2">
            {PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setAmount(p)}
                className={`rounded-xl border p-3 text-left transition ${amount === p ? "border-primary bg-primary/10 ring-1 ring-primary" : "hover:bg-accent"}`}
              >
                <div className="font-bold text-sm">{rp(p)}</div>
                <div className="text-[11px] text-muted-foreground">±{Math.floor(p / waPrice)} WA Resmi</div>
              </button>
            ))}
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Atau Nominal Custom (Rp)</label>
            <Input
              type="number"
              min={10000}
              step={10000}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value) || 0)}
            />
          </div>
          <Button className="w-full" disabled={paying || amount < 10000} onClick={startDokuTopup}>
            {paying && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Lanjut Bayar {rp(amount)} via DOKU
          </Button>
        </DialogContent>
      </Dialog>

      {/* Superadmin Manual Top-Up Dialog */}
      <Dialog open={adminTopupOpen} onOpenChange={setAdminTopupOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Top-Up Manual Admin FlowF&B</DialogTitle>
            <DialogDescription>Tambahkan saldo kredit blast secara langsung untuk tenant aktif ini.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <label className="block text-xs space-y-1">
              <span>Nominal (Rp)</span>
              <Input type="number" value={adminAmount} onChange={(e) => setAdminAmount(e.target.value)} />
            </label>
            <label className="block text-xs space-y-1">
              <span>Catatan</span>
              <Input value={adminNote} onChange={(e) => setAdminNote(e.target.value)} />
            </label>
            <Button className="w-full" disabled={adminSaving} onClick={handleAdminTopup}>
              {adminSaving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Tambahkan Saldo
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

