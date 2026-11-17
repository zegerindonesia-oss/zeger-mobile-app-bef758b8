import { LegalFooter } from '@/pages/legal/LegalPages';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ZegerLogo } from '@/components/ui/zeger-logo';
import { Gift, LogOut, Loader2, Store, ArrowLeft } from 'lucide-react';
import { normalizeCustomerPhone } from '@/lib/customer-entry';
import { toast } from 'sonner';

type Brand = { id: string; name: string; slug: string; logo_url: string | null };
type Member = { id: string; name: string; points: number; member_code: string; history: { change: number; description: string; created_at: string; expires_at: string | null; status: string }[] };
export default function MemberPortal() {
  const { slug = '' } = useParams();
  const { user, loading: authLoading } = useAuth();
  const [brand, setBrand] = useState<Brand | null>(null);
  const [member, setMember] = useState<Member | null>(null);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<'phone' | 'otp' | 'email'>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [retryAt, setRetryAt] = useState(0);
  const loadMember = async () => {
    const { data, error } = await supabase.rpc('member_portal_profile', { _slug: slug });
    if (error) throw error;
    setMember(data as unknown as Member | null);
  };
  useEffect(() => {
    let active = true;
    setBrand(null); setMember(null); setChecking(true);
    supabase.rpc('get_member_portal', { _slug: slug }).then(({ data, error }) => {
      if (!active) return;
      if (error) toast.error('Halaman member belum dapat dimuat');
      setBrand(data as unknown as Brand | null); setChecking(false);
    });
    return () => { active = false; };
  }, [slug]);
  useEffect(() => {
    setMember(null);
    if (user && brand) void loadMember().catch(() => toast.error('Profil member belum dapat dimuat'));
  }, [user?.id, brand?.id]);
  useEffect(() => { if (brand) document.title = `${brand.name} | Member`; }, [brand]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      if (mode === 'email') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        await loadMember();
      } else if (mode === 'phone') {
        if (Date.now() < retryAt) throw new Error('Tunggu satu menit sebelum meminta kode lagi.');
        const normalized = normalizeCustomerPhone(phone);
        if (!normalized) throw new Error('Nomor HP tidak valid');
        const { error } = await supabase.auth.signInWithOtp({ phone: normalized });
        if (error) throw error;
        setPhone(normalized); setRetryAt(Date.now() + 60000); setMode('otp');
      } else {
        const { error } = await supabase.auth.verifyOtp({ phone, token: otp, type: 'sms' });
        if (error) throw error;
        const { error: profileError } = await supabase.rpc('ensure_portal_phone_customer', { _slug: slug, _name: 'Member' });
        if (profileError) throw profileError;
        await loadMember();
      }
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Silakan coba lagi';
      toast.error(/provider|disabled|unsupported|sms/i.test(msg) ? 'SMS OTP belum tersedia. Akun lama dapat masuk dengan email.' : msg);
    } finally { setBusy(false); }
  };
  if (checking || authLoading) return <div className="min-h-screen flex items-center justify-center bg-background"><Loader2 className="animate-spin text-primary" /></div>;
  if (!brand) return <main className="min-h-screen bg-background flex flex-col items-center justify-center gap-4"><Store className="h-10 w-10 text-muted-foreground" /><h1 className="text-xl font-bold">Bisnis tidak ditemukan</h1><p className="text-muted-foreground">Periksa kembali alamat halaman member Anda.</p></main>;
  return <main className="min-h-screen bg-background text-foreground">
    <div className="mx-auto max-w-lg px-5 py-10 space-y-8">
      <header className="flex items-center gap-4 border-b pb-6">
        {brand.logo_url ? <img src={brand.logo_url} alt={brand.name} className="h-16 w-16 object-contain" /> : brand.id === '00000000-0000-0000-0000-000000000001' ? <ZegerLogo size="sm" className="w-16" /> : <Store className="h-12 w-12 text-primary" />}
        <div className="min-w-0"><p className="text-xs uppercase text-muted-foreground">Member</p><h1 className="text-2xl font-bold break-words">{brand.name}</h1></div>
      </header>
      {member ? <>
        <section className="space-y-4"><h2 className="text-xl font-semibold">Halo, {member.name}</h2><p className="text-sm text-muted-foreground">{member.member_code}</p><div className="border-y py-6 flex justify-between items-center"><div><p className="text-sm text-muted-foreground">Saldo poin</p><p className="text-4xl font-bold">{member.points.toLocaleString('id-ID')}</p></div><Gift className="h-10 w-10 text-primary" /></div></section>
        <section><h2 className="font-semibold mb-3">Riwayat Poin</h2>{!member.history.length && <p className="text-sm text-muted-foreground py-5">Belum ada riwayat poin.</p>}{member.history.map((h, index) => <div key={index} className="border-b py-4 flex gap-3 justify-between"><div className="min-w-0"><p className="text-sm break-words">{h.description}</p><p className="text-xs text-muted-foreground">{new Date(h.created_at).toLocaleString('id-ID')}</p>{h.expires_at && <p className="text-xs text-muted-foreground">Berlaku hingga {new Date(h.expires_at).toLocaleDateString('id-ID')}</p>}</div><span className={h.change > 0 ? 'font-bold text-primary' : 'font-bold text-destructive'}>{h.change > 0 ? '+' : ''}{h.change}</span></div>)}</section>
      </> : user ? <section className="space-y-3"><h2 className="text-lg font-semibold">Belum terdaftar di {brand.name}</h2><p className="text-sm text-muted-foreground">Akun ini belum memiliki profil member pada bisnis ini. Masuk dengan nomor HP terverifikasi atau hubungi pengelola.</p></section> : <section className="space-y-5"><h2 className="text-xl font-semibold">Masuk ke area member</h2><form onSubmit={submit} className="space-y-4">
        {mode === 'email' ? <><label className="block text-sm space-y-2">Email<Input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label><label className="block text-sm space-y-2">Kata sandi<Input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label></> : mode === 'phone' ? <label className="block text-sm space-y-2">Nomor HP<Input type="tel" autoComplete="tel" placeholder="08xxxxxxxxxx" required value={phone} onChange={e => setPhone(e.target.value)} /></label> : <label className="block text-sm space-y-2">Kode SMS untuk {phone}<Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" required value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, ''))} /></label>}
        <Button className="w-full h-12" disabled={busy} type="submit">{busy ? 'Memproses…' : mode === 'phone' ? 'Kirim kode OTP' : 'Masuk'}</Button>
      </form><Button className="w-full" variant="link" onClick={() => setMode(mode === 'email' ? 'phone' : 'email')}>{mode === 'email' ? 'Masuk dengan nomor HP' : 'Masuk dengan email (akun lama)'}</Button>{mode === 'otp' && <Button variant="ghost" onClick={() => { setMode('phone'); setOtp(''); }}><ArrowLeft />Ubah nomor / kirim ulang</Button>}</section>}
      {user && <Button variant="outline" onClick={() => supabase.auth.signOut({ scope: 'local' })}><LogOut />Keluar</Button>}
      <footer className="border-t pt-5 text-center text-xs text-muted-foreground">{brand.name} · Powered by Flow F&B</footer>
    </div>
  <div className="mx-auto max-w-lg px-5"><LegalFooter /></div>
  </main>;
}