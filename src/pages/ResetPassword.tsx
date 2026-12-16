import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ZegerLogo } from "@/components/ui/zeger-logo";
import { canResetPassword, isRecoveryLink } from "@/lib/password-recovery";
import { Loader2 } from "lucide-react";

const ResetPassword = () => {
  const [status, setStatus] = useState<'checking' | 'ready' | 'invalid'>('checking');
  const recovery = useRef(isRecoveryLink(window.location.hash));
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const verify = async () => {
      try {
        // getUser waits for URL/session initialization and validates with Auth.
        const { data, error } = await supabase.auth.getUser();
        if (active) setStatus(!error && canResetPassword(recovery.current, data.user?.id) ? 'ready' : 'invalid');
      } catch {
        if (active) setStatus('invalid');
      }
    };
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        recovery.current = true;
        // Never await another auth call inside the auth-state callback.
        timers.push(setTimeout(() => { void verify(); }, 0));
      }
      if (event === 'SIGNED_OUT' && active) setStatus('invalid');
    });
    void verify();
    return () => {
      active = false;
      timers.forEach(clearTimeout);
      sub.subscription.unsubscribe();
    };
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (status !== 'ready' || saving) return;
    if (password.length < 6) return toast.error("Password minimal 6 karakter");
    if (password !== confirm) return toast.error("Konfirmasi password tidak sama");
    setSaving(true);
    try {
      const { data, error: userError } = await supabase.auth.getUser();
      if (userError || !canResetPassword(recovery.current, data.user?.id)) {
        setStatus('invalid');
        return toast.error('Sesi reset berakhir. Silakan minta tautan baru.');
      }
      const { error } = await supabase.auth.updateUser({ password });
      if (error) return toast.error(`Gagal menyimpan password: ${error.message}`);
      toast.success("Password berhasil diubah. Silakan login.");
      await supabase.auth.signOut({ scope: 'local' });
      window.location.replace("/auth");
    } catch {
      toast.error('Tidak dapat menyimpan password. Periksa koneksi dan coba lagi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted p-4">
      <div className="w-full max-w-sm bg-background rounded-3xl shadow-2xl p-8 space-y-6">
        <div className="text-center space-y-2">
          <ZegerLogo size="md" className="text-primary mx-auto" />
          <h1 className="text-2xl font-bold text-foreground">Buat Password Baru</h1>
        </div>
        {status === 'checking' ? (
          <div role="status" className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> Memeriksa tautan reset...
          </div>
        ) : status === 'invalid' ? (
          <p role="alert" className="text-center text-muted-foreground text-sm">
            Link reset tidak valid atau sudah kedaluwarsa. Silakan minta link baru dari halaman login.
            <a href="/auth" className="block mt-4 text-primary font-medium">Kembali ke Login</a>
          </p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <Input type="password" aria-label="Password baru" autoComplete="new-password" minLength={6} disabled={saving} placeholder="Password baru" value={password} onChange={(e) => setPassword(e.target.value)} className="rounded-full py-6 px-4" required />
            <Input type="password" aria-label="Ulangi password baru" autoComplete="new-password" minLength={6} disabled={saving} placeholder="Ulangi password baru" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="rounded-full py-6 px-4" required />
            <Button type="submit" disabled={saving} className="w-full rounded-full py-6 font-semibold">
              {saving ? "Menyimpan..." : "Simpan Password"}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
};

export default ResetPassword;
