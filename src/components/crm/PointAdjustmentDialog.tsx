import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { ShieldCheck, Plus, Minus, Loader2, KeyRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customer: { id: string; name: string; points: number } | null;
  onAdjusted: () => void;
}

export function PointAdjustmentDialog({ open, onOpenChange, customer, onAdjusted }: Props) {
  const { userProfile } = useAuth();
  const isOwner = ["ho_admin", "ho_owner", "1_HO_Admin", "1_HO_Owner"].includes(userProfile?.role || "");
  const [hasPin, setHasPin] = useState<boolean | null>(null);
  const [setupMode, setSetupMode] = useState(false);
  const [newOwnerPin, setNewOwnerPin] = useState("");
  const [confirmOwnerPin, setConfirmOwnerPin] = useState("");
  const [savingPin, setSavingPin] = useState(false);

  const [mode, setMode] = useState<"add" | "sub">("add");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [pin, setPin] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMode("add");
    setAmount("");
    setReason("");
    setPin("");
    setSetupMode(false);
    setNewOwnerPin("");
    setConfirmOwnerPin("");
    (supabase as any)
      .rpc("crm_has_owner_pin")
      .then(({ data }: any) => {
        const exists = Boolean(data);
        setHasPin(exists);
        if (!exists && isOwner) setSetupMode(true);
      })
      .catch(() => setHasPin(false));
  }, [open, isOwner]);

  if (!customer) return null;

  const qty = Math.max(0, Math.floor(Number(amount) || 0));
  const delta = mode === "add" ? qty : -qty;
  const previewPoints = Math.max(0, (customer.points || 0) + delta);

  const handleSaveOwnerPin = async () => {
    if (!/^[0-9]{4,6}$/.test(newOwnerPin)) {
      return toast.error("PIN Owner harus 4–6 digit angka");
    }
    if (newOwnerPin !== confirmOwnerPin) {
      return toast.error("Konfirmasi PIN Owner tidak cocok");
    }
    setSavingPin(true);
    const { error } = await (supabase as any).rpc("crm_set_owner_pin", { _pin: newOwnerPin });
    setSavingPin(false);
    if (error) return toast.error(error.message || "Gagal menyimpan PIN Owner");
    toast.success("PIN Owner berhasil disimpan");
    setHasPin(true);
    setSetupMode(false);
    setPin(newOwnerPin);
    setNewOwnerPin("");
    setConfirmOwnerPin("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (qty <= 0) return toast.error("Masukkan jumlah poin lebih dari 0");
    if (reason.trim().length < 2) return toast.error("Alasan adjustment wajib diisi");
    if (!/^[0-9]{4,6}$/.test(pin)) return toast.error("Masukkan PIN Owner (4–6 digit angka)");

    setSubmitting(true);
    const { data: newBalance, error } = await (supabase as any).rpc("crm_adjust_customer_points", {
      _customer_id: customer.id,
      _delta: delta,
      _reason: reason.trim(),
      _pin: pin,
    });
    setSubmitting(false);

    if (error) return toast.error(error.message || "Gagal melakukan adjustment poin");
    toast.success(
      `Poin ${customer.name} berhasil ${mode === "add" ? `ditambah +${qty}` : `dikurangi -${qty}`} (Saldo baru: ${newBalance} poin)`
    );
    onAdjusted();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-primary" />
            Adjustment Poin Pelanggan
          </DialogTitle>
          <DialogDescription>
            {customer.name} · Saldo saat ini: <b>{(customer.points || 0).toLocaleString("id-ID")} poin</b>
          </DialogDescription>
        </DialogHeader>

        {setupMode ? (
          <div className="space-y-4 pt-1">
            <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-3 text-xs text-amber-900">
              {hasPin
                ? "Masukkan PIN Owner baru (4–6 digit angka) untuk otorisasi adjustment poin."
                : "PIN Owner belum diatur. Buat PIN Owner (4–6 digit angka) terlebih dahulu sebelum melakukan adjustment poin."}
            </div>
            <div className="space-y-2">
              <Label className="text-xs">PIN Owner Baru (4–6 digit)</Label>
              <Input
                type="password"
                inputMode="numeric"
                maxLength={6}
                placeholder="••••••"
                value={newOwnerPin}
                onChange={(e) => setNewOwnerPin(e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <div className="space-y-2">
              <Label className="text-xs">Konfirmasi PIN Owner</Label>
              <Input
                type="password"
                inputMode="numeric"
                maxLength={6}
                placeholder="••••••"
                value={confirmOwnerPin}
                onChange={(e) => setConfirmOwnerPin(e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <div className="flex gap-2">
              {hasPin && (
                <Button type="button" variant="outline" className="flex-1" onClick={() => setSetupMode(false)}>
                  Batal
                </Button>
              )}
              <Button type="button" className="flex-1" disabled={savingPin} onClick={handleSaveOwnerPin}>
                {savingPin && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Simpan PIN Owner
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 pt-1">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode("add")}
                className={cn(
                  "rounded-xl border p-3 text-sm font-semibold flex items-center justify-center gap-2 transition",
                  mode === "add"
                    ? "border-emerald-600 bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600"
                    : "hover:bg-accent"
                )}
              >
                <Plus className="w-4 h-4" /> Tambah Poin (+)
              </button>
              <button
                type="button"
                onClick={() => setMode("sub")}
                className={cn(
                  "rounded-xl border p-3 text-sm font-semibold flex items-center justify-center gap-2 transition",
                  mode === "sub"
                    ? "border-destructive bg-destructive/10 text-destructive ring-1 ring-destructive"
                    : "hover:bg-accent"
                )}
              >
                <Minus className="w-4 h-4" /> Kurangi Poin (-)
              </button>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Jumlah Poin</Label>
              <Input
                type="number"
                min={1}
                step={1}
                placeholder="cth. 50"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))}
              />
              {qty > 0 && (
                <p className="text-xs text-muted-foreground">
                  Saldo setelah adjustment:{" "}
                  <b className={mode === "add" ? "text-emerald-600" : "text-destructive"}>
                    {previewPoints.toLocaleString("id-ID")} poin
                  </b>{" "}
                  ({mode === "add" ? `+${qty}` : `-${qty}`})
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Alasan / Catatan Adjustment (Wajib)</Label>
              <Textarea
                rows={2}
                placeholder="cth. Kompensasi pesanan terlambat / koreksi transaksi manual"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs flex items-center gap-1">
                  <KeyRound className="w-3.5 h-3.5 text-primary" /> PIN Owner (4–6 digit)
                </Label>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => setSetupMode(true)}
                    className="text-xs text-primary hover:underline font-medium"
                  >
                    {hasPin ? "Ubah PIN Owner" : "Atur PIN Owner"}
                  </button>
                )}
              </div>
              <Input
                type="password"
                inputMode="numeric"
                maxLength={6}
                placeholder="Masukkan PIN Owner"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
              />
            </div>

            <div className="flex gap-2 pt-1">
              <Button type="button" variant="outline" className="flex-1" onClick={() => onOpenChange(false)}>
                Batal
              </Button>
              <Button type="submit" className="flex-1" disabled={submitting || qty <= 0}>
                {submitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Simpan Adjustment
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

