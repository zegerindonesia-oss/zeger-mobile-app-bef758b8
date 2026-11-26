import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ZegerLogo } from '@/components/ui/zeger-logo';
import { PinInput } from '@/components/customer/PinInput';
import { supabase } from '@/integrations/supabase/client';
import { requestCustomerAccess, validCustomerPin } from '@/lib/customer-access';

export default function ResetCustomerPin() {
  const [status, setStatus] = useState<'checking' | 'ready' | 'invalid' | 'done'>('checking');
  const [pin, setPin] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const phone = useRef(new URLSearchParams(window.location.search).get('phone') || '');
  const intent = useRef(['recovery', 'magiclink', 'signup'].includes(new URLSearchParams(window.location.hash.slice(1)).get('type') || ''));
  useEffect(() => {
    let alive = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const check = async () => {
      const verified = await supabase.auth.getUser();
      if (!alive) return;
      if (!intent.current || verified.error || !verified.data.user || !/^\d{8,15}$/.test(phone.current)) { setStatus('invalid'); return; }
      try {
        await requestCustomerAccess({ action: 'verify_email', phone: phone.current });
        if (alive) setStatus('ready');
      } catch { if (alive) setStatus('invalid'); }
    };
    const listener = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') intent.current = true;
      if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') timers.push(setTimeout(() => { void check(); }, 0));
      if (event === 'SIGNED_OUT' && alive) setStatus('invalid');
    });
    void check();
    return () => { alive = false; timers.forEach(clearTimeout); listener.data.subscription.unsubscribe(); };
  }, []);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (status !== 'ready' || saving) return;
    if (!validCustomerPin(pin, confirmation)) { setError('PIN harus 6 digit dan sama.'); return; }
    setSaving(true); setError('');
    try {
      await requestCustomerAccess({ action: 'finish_email', phone: phone.current, pin, pinConfirm: confirmation });
      setPin(''); setConfirmation(''); setStatus('done');
    } catch (e) { setError(e instanceof Error ? e.message : 'PIN belum dapat disimpan.'); }
    finally { setSaving(false); }
  };
  return <main className="cx-app min-h-screen bg-background px-5 py-12">
    <div className="mx-auto max-w-sm space-y-7">
      <ZegerLogo size="lg" />
      <h1 className="text-2xl font-bold">{status === 'done' ? 'PIN tersimpan' : 'Buat PIN baru'}</h1>
      {status === 'checking' && <p role="status" className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Memeriksa tautan…</p>}
      {status === 'invalid' && <div className="space-y-4"><p role="alert" className="text-muted-foreground">Tautan tidak valid atau sudah kedaluwarsa. Minta tautan baru dari Lupa PIN.</p><Button asChild className="w-full"><a href="/customer-app">Kembali ke masuk</a></Button></div>}
      {status === 'done' && <div className="space-y-4"><p className="text-muted-foreground">Nama, poin, dan riwayat tetap tersimpan.</p><Button asChild className="cx-btn cx-btn-primary h-12 w-full"><a href="/customer-app">Masuk ke Zeger</a></Button></div>}
      {status === 'ready' && <form onSubmit={submit} className="space-y-5">
        <p className="text-sm font-semibold">PIN baru (6 digit)</p>
        <PinInput value={pin} onChange={setPin} autoFocus label="PIN baru" />
        <p className="text-sm font-semibold">Ulangi PIN baru</p>
        <PinInput value={confirmation} onChange={setConfirmation} label="Ulangi PIN baru" />
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={saving || pin.length !== 6 || confirmation.length !== 6} className="cx-btn cx-btn-primary h-12 w-full">{saving ? 'Menyimpan…' : 'Simpan PIN & Masuk'}</Button>
      </form>}
    </div>
  </main>;
}