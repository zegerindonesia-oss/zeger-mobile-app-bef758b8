import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Check, Copy, Mail, MessageCircle, Send, Zap, Wallet, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { waPhone } from "@/lib/crm-segments";
import { supabase } from "@/integrations/supabase/client";

type Target = { id: string; name: string | null; phone: string | null; email: string | null };

const rp = (n: number) => "Rp" + Math.round(Number(n) || 0).toLocaleString("id-ID");
const fill = (t: string, c: Target) => t.replace(/\{nama\}/gi, (c.name || "Pelanggan").split(" ")[0]);

export function BlastDialog({ open, onOpenChange, targets }: { open: boolean; onOpenChange: (v: boolean) => void; targets: Target[] }) {
  const [msg, setMsg] = useState("Halo {nama}! Ada promo spesial minggu ini ☕ Tunjukkan pesan ini ke kasir ya.");
  const [subject, setSubject] = useState("Promo Spesial Minggu Ini");
  const [templateName, setTemplateName] = useState("");
  const [voucherCode, setVoucherCode] = useState("");
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [wallet, setWallet] = useState<{ balance_idr: number; wa_unit_price_idr: number; email_unit_price_idr: number } | null>(null);
  const [sendingApi, setSendingApi] = useState(false);

  const wa = useMemo(() => targets.filter((c) => waPhone(c.phone || "").length >= 10), [targets]);
  const mail = useMemo(() => targets.filter((c) => /\S+@\S+\.\S+/.test(c.email || "")), [targets]);

  useEffect(() => {
    if (!open) return;
    (supabase as any)
      .rpc("crm_get_wallet")
      .then(({ data }: any) => {
        if (data) setWallet({ balance_idr: Number(data.balance_idr || 0), wa_unit_price_idr: Number(data.wa_unit_price_idr || 900), email_unit_price_idr: Number(data.email_unit_price_idr || 40) });
      })
      .catch(() => null);
  }, [open]);

  const openWa = (c: Target) => {
    window.open(`https://wa.me/${waPhone(c.phone || "")}?text=${encodeURIComponent(fill(msg, c))}`, "_blank");
    setSent((s) => new Set(s).add(c.id));
  };
  const nextWa = () => {
    const c = wa.find((x) => !sent.has(x.id));
    if (c) openWa(c);
    else toast.success("Semua percakapan sudah dibuka; pengiriman belum diverifikasi");
  };
  const emails = mail.map((c) => c.email).join(",");
  const plain = msg.replace(/\{nama\}/gi, "Pelanggan");

  const waPrice = wallet?.wa_unit_price_idr ?? 900;
  const emailPrice = wallet?.email_unit_price_idr ?? 40;
  const waTotalCost = wa.length * waPrice;
  const emailTotalCost = mail.length * emailPrice;
  const balance = wallet?.balance_idr ?? 0;

  const sendOfficialBlast = async (channel: "whatsapp_meta" | "email_api") => {
    const list = channel === "whatsapp_meta"
      ? wa.map((c) => ({ id: c.id, name: c.name, destination: waPhone(c.phone || "") }))
      : mail.map((c) => ({ id: c.id, name: c.name, destination: (c.email || "").trim() }));
    if (!list.length) return toast.error("Tidak ada target valid untuk channel ini");

    setSendingApi(true);
    const { data, error } = await supabase.functions.invoke("send-crm-blast", {
      body: {
        channel,
        title: subject.trim() || "Promo Spesial",
        message_body: msg.trim(),
        template_name: channel === "whatsapp_meta" && templateName.trim() ? templateName.trim() : undefined,
        voucher_code: voucherCode.trim() || undefined,
        targets: list,
      },
    });
    setSendingApi(false);

    if (error || data?.error) {
      return toast.error(data?.error || error?.message || "Gagal mengirim blast resmi");
    }
    toast.success(
      `Blast selesai! Terkirim ${data.sent_count}/${list.length}${data.failed_count ? ` (${data.failed_count} gagal & saldo otomatis di-refund)` : ""}.`
    );
    if (typeof data.balance_idr === "number") {
      setWallet((w) => (w ? { ...w, balance_idr: data.balance_idr } : w));
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) setSent(new Set()); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Send className="w-5 h-5 text-primary" /> Kirim Promo ({targets.length} Pelanggan)
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>Gunakan <b>{"{nama}"}</b> untuk nama depan & <b>{"{voucher}"}</b> untuk kode promo.</span>
            <span className="inline-flex items-center gap-1 font-semibold text-foreground">
              <Wallet className="w-3.5 h-3.5 text-primary" /> Saldo Blast: {rp(balance)}
            </span>
          </div>
          <Textarea rows={3} value={msg} onChange={(e) => setMsg(e.target.value)} />
        </div>

        <Tabs defaultValue="wa_manual">
          <TabsList className="grid grid-cols-3 w-full">
            <TabsTrigger value="wa_manual" className="text-xs">
              <MessageCircle className="w-3.5 h-3.5 mr-1" /> Manual Gratis ({wa.length})
            </TabsTrigger>
            <TabsTrigger value="wa_meta" className="text-xs">
              <Zap className="w-3.5 h-3.5 mr-1" /> WA Resmi API ({wa.length})
            </TabsTrigger>
            <TabsTrigger value="email_api" className="text-xs">
              <Mail className="w-3.5 h-3.5 mr-1" /> Email ({mail.length})
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: Manual Free */}
          <TabsContent value="wa_manual" className="space-y-3 pt-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm">Percakapan dibuka {sent.size}/{wa.length} · <Badge variant="secondary">Rp0 (Gratis)</Badge></span>
              <Button onClick={nextWa} disabled={!wa.length}><Send className="w-4 h-4 mr-2" />Kirim ke berikutnya</Button>
            </div>
            <div className="max-h-64 overflow-y-auto divide-y rounded-md border">
              {wa.map((c) => (
                <div key={c.id} className="flex items-center justify-between p-2 text-sm">
                  <div><div className="font-medium">{c.name || "-"}</div><div className="text-xs text-muted-foreground">{c.phone}</div></div>
                  {sent.has(c.id) ? (
                    <Badge variant="secondary"><Check className="w-3 h-3 mr-1" />Dibuka</Badge>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => openWa(c)}>Kirim</Button>
                  )}
                </div>
              ))}
              {!wa.length && <p className="p-4 text-center text-sm text-muted-foreground">Tidak ada nomor WA valid</p>}
            </div>
          </TabsContent>

          {/* TAB 2: Official Meta WA Cloud API */}
          <TabsContent value="wa_meta" className="space-y-3 pt-2">
            <div className="grid sm:grid-cols-2 gap-2">
              <label className="text-xs space-y-1">
                <span>Judul Kampanye</span>
                <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="cth. Promo Winback 91 Pelanggan" />
              </label>
              <label className="text-xs space-y-1">
                <span>Kode Voucher (opsional)</span>
                <Input value={voucherCode} onChange={(e) => setVoucherCode(e.target.value)} placeholder="cth. KANGEN15" />
              </label>
            </div>
            <label className="block text-xs space-y-1">
              <span>Nama Template Meta (opsional — kosongkan jika kirim teks sesi)</span>
              <Input value={templateName} onChange={(e) => setTemplateName(e.target.value)} placeholder="cth. promo_winback_id" />
            </label>
            <div className="rounded-xl border bg-muted/40 p-3 text-xs space-y-1">
              <div className="flex justify-between"><span>Target WhatsApp valid</span><b>{wa.length} pelanggan</b></div>
              <div className="flex justify-between"><span>Tarif WhatsApp Resmi (Meta API)</span><b>{rp(waPrice)} / pesan</b></div>
              <div className="flex justify-between border-t pt-1.5 text-sm">
                <span className="font-semibold">Total Estimasi Biaya</span>
                <b className="text-primary">{rp(waTotalCost)}</b>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Saldo saat ini</span>
                <span className={balance < waTotalCost ? "text-destructive font-semibold" : "text-emerald-600 font-semibold"}>
                  {rp(balance)} {balance < waTotalCost ? "(Saldo kurang — isi saldo di tab Kampanye)" : "(Cukup)"}
                </span>
              </div>
            </div>
            <Button
              className="w-full"
              disabled={!wa.length || sendingApi || balance < waTotalCost}
              onClick={() => sendOfficialBlast("whatsapp_meta")}
            >
              {sendingApi ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Zap className="w-4 h-4 mr-2" />}
              Kirim Blast WA Resmi ke {wa.length} Pelanggan ({rp(waTotalCost)})
            </Button>
          </TabsContent>

          {/* TAB 3: Email (Manual BCC + Official API) */}
          <TabsContent value="email_api" className="space-y-3 pt-2">
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subjek email" />
            <div className="rounded-xl border bg-muted/40 p-3 text-xs space-y-1">
              <div className="flex justify-between"><span>Target Email valid</span><b>{mail.length} pelanggan</b></div>
              <div className="flex justify-between"><span>Tarif Blast Email Resmi (1-Klik)</span><b>{rp(emailPrice)} / email</b></div>
              <div className="flex justify-between border-t pt-1.5 text-sm">
                <span className="font-semibold">Total Estimasi Biaya</span>
                <b className="text-primary">{rp(emailTotalCost)}</b>
              </div>
            </div>
            <Button
              className="w-full"
              disabled={!mail.length || sendingApi || balance < emailTotalCost}
              onClick={() => sendOfficialBlast("email_api")}
            >
              {sendingApi ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Zap className="w-4 h-4 mr-2" />}
              Kirim Blast Email Resmi ke {mail.length} Pelanggan ({rp(emailTotalCost)})
            </Button>
            <div className="flex flex-wrap gap-2 pt-1 border-t">
              <Button variant="outline" size="sm" disabled={!mail.length} onClick={() => { window.location.href = `mailto:?bcc=${encodeURIComponent(emails)}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(plain)}`; }}>
                <Mail className="w-4 h-4 mr-1.5" />Manual BCC (Gratis)
              </Button>
              <Button variant="outline" size="sm" disabled={!mail.length} onClick={() => { navigator.clipboard.writeText(emails); toast.success("Daftar email disalin"); }}>
                <Copy className="w-4 h-4 mr-1.5" />Salin Daftar Email
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
