import React, { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { ZegerLogo } from '@/components/ui/zeger-logo';
import { useToast } from '@/hooks/use-toast';
import { cxArt } from '@/lib/customer-art';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { normalizeCustomerPhone } from '@/lib/customer-entry';
import { PinInput } from './PinInput';
import { BUSINESS } from '@/pages/legal/BusinessInfo';
import emblemImg from '@/assets/customer/zeger-emblem.png';
import cupAren from '@/assets/customer/cup-aren.png';
import cupMatcha from '@/assets/customer/cup-matcha.png';
import cupPeach from '@/assets/customer/cup-peach.png';
import { passwordResetRedirectUrl } from '@/lib/password-recovery';
import {
  Eye, EyeOff, Mail, Lock, User, Phone, MapPin, ArrowLeft, Loader2,
  Coffee, Gift, Crown, ShieldCheck,
} from 'lucide-react';

interface CustomerAuthProps {
  onAuthSuccess: () => void;
}

type AuthMode = 'phone' | 'pin' | 'pin-register' | 'pin-reset' | 'set-pin' | 'otp' | 'login' | 'register' | 'complete-profile' | 'forgot';

const COUNTRIES = [
  { code: '62', flag: '🇮🇩', name: 'Indonesia' },
  { code: '60', flag: '🇲🇾', name: 'Malaysia' },
  { code: '65', flag: '🇸🇬', name: 'Singapore' },
  { code: '66', flag: '🇹🇭', name: 'Thailand' },
  { code: '63', flag: '🇵🇭', name: 'Philippines' },
  { code: '84', flag: '🇻🇳', name: 'Vietnam' },
  { code: '61', flag: '🇦🇺', name: 'Australia' },
];
/** Phone digits in international form (e.g. 6281234567890) or null. */
export function intlPhoneDigits(country: string, local: string): string | null {
  let d = local.replace(/\D/g, '');
  if (d.startsWith(country)) d = d.slice(country.length);
  d = d.replace(/^0+/, '');
  if (d.length < 7 || d.length > 12) return null;
  if (country === '62' && !d.startsWith('8')) return null;
  return country + d;
}
const pinEmail = (digits: string) => `${digits}@member.zegercoffee.com`;

const PERKS = [
  { icon: Coffee, label: 'Pesan di semua kanal Zeger' },
  { icon: Gift, label: 'Poin & voucher berlaku di mana saja' },
  { icon: Crown, label: 'Benefit MyZeger Plan' },
];

/** Shared text field with the soft inset look used across the customer app. */
function Field({
  id, label, icon: Icon, trailing, ...rest
}: React.InputHTMLAttributes<HTMLInputElement> & {
  id: string; label: string; icon: React.ElementType; trailing?: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block pl-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
        {label}
      </label>
      <div className="relative">
        <Icon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zeger" />
        <input
          id={id}
          {...rest}
          className={cn(
            'h-12 w-full rounded-2xl border border-[hsl(var(--cx-line))] bg-white pl-11 pr-11 text-sm font-semibold text-foreground',
            'shadow-[inset_0_2px_4px_hsl(var(--cx-shadow)/0.08)] outline-none transition',
            'placeholder:font-medium placeholder:text-muted-foreground/70',
            'focus:border-zeger focus:shadow-[inset_0_2px_4px_hsl(var(--cx-shadow)/0.06),0_0_0_4px_hsl(var(--zeger)/0.14)]',
          )}
        />
        {trailing}
      </div>
    </div>
  );
}

export function CustomerAuth({ onAuthSuccess }: CustomerAuthProps) {
  const { toast } = useToast();
  const [mode, setMode] = useState<AuthMode>('pin');
  const [pin, setPin] = useState('');
  const [otp, setOtp] = useState('');
  const [otpPhone, setOtpPhone] = useState('');
  const [retryAt, setRetryAt] = useState(0);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const update = () => setSeconds(Math.max(0, Math.ceil((retryAt - Date.now()) / 1000)));
    update(); const timer = setInterval(update, 1000); return () => clearInterval(timer);
  }, [retryAt]);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState('');

  const [formData, setFormData] = useState({
    email: '',
    password: '',
    confirmPassword: '',
    name: '',
    phone: '',
    address: '',
  });

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const sendPhoneOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const phone = normalizeCustomerPhone(formData.phone);
    if (!phone) { toast({ title: 'Nomor HP tidak valid', description: 'Gunakan format 08xxxxxxxxxx.', variant: 'destructive' }); return; }
    if (seconds > 0 || loading) return;
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({ phone });
      if (error) throw error;
      setOtpPhone(phone); setOtp(''); setRetryAt(Date.now() + 60000); setMode('otp');
    } catch (error: any) {
      toast({ title: 'Kode belum terkirim', description: /provider|phone.*disabled|unsupported|sms/i.test(error.message || '') ? 'Login SMS belum tersedia. Gunakan email untuk akun lama; pesanan QR meja tetap bisa tanpa login.' : error.message, variant: 'destructive' });
    } finally { setLoading(false); }
  };

  const verifyPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true);
    try {
      const { error } = await supabase.auth.verifyOtp({ phone: otpPhone, token: otp, type: 'sms' });
      if (error) throw error;
      const { error: profileError } = await supabase.rpc('ensure_phone_customer', { _name: 'Member' });
      if (profileError) throw profileError;
      const { data: u } = await supabase.auth.getUser();
      if (!u.user?.user_metadata?.pin_set) { setPin(''); setMode('set-pin'); return; }
      onAuthSuccess();
    } catch (error: any) { toast({ title: 'Verifikasi belum berhasil', description: error.message, variant: 'destructive' }); }
    finally { setLoading(false); }
  };

  const [country, setCountry] = useState('62');
  const [pin2, setPin2] = useState('');
  const linkMember = async () => {
    const { error } = await supabase.rpc('ensure_pin_customer' as any, { _name: 'Member' });
    if (error) { await supabase.auth.signOut(); throw error; }
  };
  const loginWithPin = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const digits = intlPhoneDigits(country, formData.phone);
    if (!digits || pin.length !== 6) { toast({ title: 'Lengkapi nomor HP & 6 digit PIN', variant: 'destructive' }); return; }
    setLoading(true);
    try {
      const r = await supabase.auth.signInWithPassword({ email: pinEmail(digits), password: pin });
      if (r.error) {
        // Older accounts created via SMS OTP sign in with their verified phone.
        const legacy = await supabase.auth.signInWithPassword({ phone: `+${digits}`, password: pin });
        if (legacy.error) throw r.error;
      } else await linkMember();
      onAuthSuccess();
    } catch (err: any) {
      const wrong = /invalid login/i.test(err?.message || '');
      toast({ title: wrong ? 'Nomor HP atau PIN salah' : 'Belum bisa masuk', description: wrong ? 'Belum punya akun? Tekan "Daftar sekarang".' : err.message, variant: 'destructive' });
      setPin('');
    } finally { setLoading(false); }
  };
  const registerWithPin = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const digits = intlPhoneDigits(country, formData.phone);
    if (!digits) { toast({ title: 'Nomor HP tidak valid', variant: 'destructive' }); return; }
    if (pin.length !== 6 || pin !== pin2) { toast({ title: 'PIN harus 6 digit dan sama', variant: 'destructive' }); return; }
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signUp({ email: pinEmail(digits), password: pin, options: { data: { phone: digits, pin_set: true } } });
      if (error) throw error;
      if (!data.session) throw new Error('Akun dibuat, silakan masuk.');
      await linkMember();
      toast({ title: 'Selamat datang di Zeger!', description: 'Lengkapi profilmu nanti di menu Akun.' });
      onAuthSuccess();
    } catch (err: any) {
      toast({ title: 'Gagal mendaftar', description: /already|registered/i.test(err?.message || '') ? 'Nomor ini sudah terdaftar. Silakan masuk.' : err.message, variant: 'destructive' });
    } finally { setLoading(false); }
  };
  const resetPin = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const digits = intlPhoneDigits(country, formData.phone);
    if (!digits) { toast({ title: 'Nomor HP tidak valid', variant: 'destructive' }); return; }
    if (pin.length !== 6 || pin !== pin2) { toast({ title: 'PIN harus 6 digit dan sama', variant: 'destructive' }); return; }
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('reset_customer_pin' as any, { _phone: digits, _pin: pin });
      if (error) throw error;
      if (!data) { toast({ title: 'Nomor belum terdaftar', description: 'Silakan daftar dengan nomor ini.' }); setMode('pin-register'); return; }
      const r = await supabase.auth.signInWithPassword({ email: pinEmail(digits), password: pin });
      if (r.error) throw r.error;
      await linkMember();
      toast({ title: 'PIN baru tersimpan' });
      onAuthSuccess();
    } catch (err: any) {
      toast({ title: 'Gagal menyimpan PIN', description: err.message, variant: 'destructive' });
    } finally { setLoading(false); }
  };
  const renderPinReset = () => (
    <form onSubmit={resetPin} className="space-y-4">
      {phoneRow}
      <p className="pl-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">PIN baru (6 digit)</p>
      <PinInput value={pin} onChange={setPin} />
      <p className="pl-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Ulangi PIN baru</p>
      <PinInput value={pin2} onChange={setPin2} />
      <Button type="submit" disabled={loading || pin.length !== 6 || pin2.length !== 6} className="cx-btn cx-btn-primary h-12 w-full">{loading ? 'Menyimpan…' : 'Simpan & Masuk'}</Button>
      <p className="text-center text-xs text-muted-foreground">Ingat PIN?{' '}
        <button type="button" onClick={() => { setPin(''); setMode('pin'); }} className="font-bold text-zeger">Masuk</button></p>
    </form>
  );
  const forgotPinUrl = () => {
    const d = intlPhoneDigits(country, formData.phone);
    return `https://wa.me/${BUSINESS.wa}?text=${encodeURIComponent(`Halo Zeger Care, saya lupa PIN akun member${d ? ` dengan nomor +${d}` : ''}. Mohon bantu reset PIN.`)}`;
  };
  const phoneRow = (
    <div className="space-y-1.5">
      <label htmlFor="pin-phone" className="block pl-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Nomor HP</label>
      <div className="flex gap-2">
        <select aria-label="Kode negara" value={country} onChange={e => setCountry(e.target.value)}
          className="h-12 rounded-2xl border border-[hsl(var(--cx-line))] bg-white px-2 text-sm font-semibold outline-none focus:border-zeger">
          {COUNTRIES.map(c => <option key={c.code} value={c.code}>{c.flag} +{c.code}</option>)}
        </select>
        <input id="pin-phone" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="812xxxxxxx" value={formData.phone}
          onChange={e => handleInputChange('phone', e.target.value)} required
          className="h-12 min-w-0 flex-1 rounded-2xl border border-[hsl(var(--cx-line))] bg-white px-4 text-sm font-semibold outline-none focus:border-zeger" />
      </div>
    </div>
  );
  const savePin = async () => {
    if (pin.length !== 6) return;
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password: pin, data: { pin_set: true } });
    setLoading(false);
    if (error) { toast({ title: 'Gagal menyimpan PIN', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'PIN tersimpan' }); onAuthSuccess();
  };
  const renderPin = () => (
    <form onSubmit={loginWithPin} className="space-y-4">
      {phoneRow}
      <p className="pl-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">PIN (6 digit)</p>
      <PinInput value={pin} onChange={setPin} />
      <Button type="submit" disabled={loading || pin.length !== 6} className="cx-btn cx-btn-primary h-12 w-full">{loading ? 'Masuk…' : 'Masuk'}</Button>
      <button type="button" onClick={() => { setPin(''); setPin2(''); setMode('pin-reset'); }} className="block w-full text-center text-xs font-bold text-zeger">Lupa PIN?</button>
      <p className="text-center text-xs text-muted-foreground">Belum punya akun?{' '}
        <button type="button" onClick={() => { setPin(''); setPin2(''); setMode('pin-register'); }} className="font-bold text-zeger">Daftar sekarang</button></p>
    </form>
  );
  const renderPinRegister = () => (
    <form onSubmit={registerWithPin} className="space-y-4">
      {phoneRow}
      <p className="pl-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Buat PIN (6 digit)</p>
      <PinInput value={pin} onChange={setPin} />
      <p className="pl-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Ulangi PIN</p>
      <PinInput value={pin2} onChange={setPin2} />
      <Button type="submit" disabled={loading || pin.length !== 6 || pin2.length !== 6} className="cx-btn cx-btn-primary h-12 w-full">{loading ? 'Mendaftarkan…' : 'Daftar & Masuk'}</Button>
      <p className="text-center text-xs text-muted-foreground">Sudah punya akun?{' '}
        <button type="button" onClick={() => { setPin(''); setMode('pin'); }} className="font-bold text-zeger">Masuk</button></p>
    </form>
  );
  const renderSetPin = () => (
    <div className="space-y-4">
      <p className="text-center text-sm text-muted-foreground">Buat 6 digit PIN untuk masuk berikutnya</p>
      <PinInput value={pin} onChange={setPin} autoFocus />
      <Button type="button" onClick={savePin} disabled={loading || pin.length !== 6} className="cx-btn cx-btn-primary h-12 w-full">{loading ? 'Menyimpan…' : 'Simpan PIN'}</Button>
    </div>
  );
  const renderPhone = () => (
    <form onSubmit={sendPhoneOtp} className="space-y-4">
      <Field id="login-phone" label="Nomor HP" icon={Phone} type="tel" autoComplete="tel" inputMode="tel" placeholder="08xxxxxxxxxx" value={formData.phone} onChange={e => handleInputChange('phone', e.target.value)} required />
      <Button type="submit" disabled={loading || seconds > 0} className="cx-btn cx-btn-primary h-12 w-full">{loading ? 'Mengirim…' : 'Kirim kode OTP'}</Button>
      <Button type="button" variant="link" className="w-full" onClick={() => setMode('login')}>Masuk dengan email (akun lama)</Button>
    </form>
  );
  const renderOtp = () => (
    <form onSubmit={verifyPhoneOtp} className="space-y-4">
      <p className="text-sm text-muted-foreground">Kode SMS dikirim ke {otpPhone}</p>
      <Field id="login-otp" label="Kode OTP" icon={ShieldCheck} type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" placeholder="6 digit kode" value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, ''))} required />
      <Button type="submit" disabled={loading || otp.length !== 6} className="cx-btn cx-btn-primary h-12 w-full">{loading ? 'Memverifikasi…' : 'Masuk'}</Button>
      <Button type="button" variant="link" disabled={loading || seconds > 0} className="w-full" onClick={() => void sendPhoneOtp()}>{seconds > 0 ? `Kirim ulang dalam ${seconds} detik` : 'Kirim ulang kode'}</Button>
      <Button type="button" variant="ghost" className="w-full" onClick={() => { setMode('phone'); setOtp(''); }}>Ubah nomor HP</Button>
    </form>
  );

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: formData.email.trim(),
        password: formData.password,
      });

      if (error) {
        if (error.message.includes('Email not confirmed')) {
          toast({
            title: 'Email belum diverifikasi',
            description: 'Buka email dari Zeger lalu klik tautan verifikasi.',
            variant: 'destructive',
            duration: 8000,
          });
          setLoading(false);
          return;
        }
        throw error;
      }

      if (data.user) {
        const { data: profile, error: profileError } = await supabase
          .from('customer_users')
          .select('*')
          .eq('user_id', data.user.id)
          .single();

        if (profileError && profileError.code === 'PGRST116') {
          setMode('complete-profile');
        } else if (profileError) {
          throw profileError;
        } else {
          void profile;
          onAuthSuccess();
        }
      }
    } catch (error: any) {
      toast({
        title: 'Gagal masuk',
        description: error.message === 'Invalid login credentials'
          ? 'Email atau kata sandi salah.'
          : error.message || 'Silakan coba lagi.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();

    if (formData.password !== formData.confirmPassword) {
      toast({ title: 'Kata sandi tidak sama', description: 'Ulangi konfirmasi kata sandi.', variant: 'destructive' });
      return;
    }
    if (formData.password.length < 6) {
      toast({ title: 'Kata sandi terlalu pendek', description: 'Minimal 6 karakter.', variant: 'destructive' });
      return;
    }

    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signUp({
        email: formData.email.trim(),
        password: formData.password,
        options: {
          emailRedirectTo: `${window.location.origin}/customer-app`,
        },
      });

      if (error) throw error;

      if (data.user && !data.session) {
        setUnconfirmedEmail(formData.email);
        setEmailSent(true);
      } else if (data.user && data.session) {
        setMode('complete-profile');
        toast({ title: 'Akun dibuat', description: 'Lengkapi profil untuk mulai memesan.' });
      }
    } catch (error: any) {
      toast({
        title: 'Gagal mendaftar',
        description: error.message?.includes('already registered')
          ? 'Email ini sudah terdaftar. Silakan masuk.'
          : error.message || 'Silakan coba lagi.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Sesi berakhir, silakan masuk ulang');

      const { error } = await supabase
        .from('customer_users')
        .upsert({
          user_id: user.id,
          email: formData.email || user.email,
          name: formData.name,
          phone: formData.phone,
          address: formData.address,
          role: 'customer',
          points: 0,
        }, { onConflict: 'user_id' });

      if (error) throw error;

      toast({ title: 'Selamat datang di Zeger!', description: 'Profil kamu sudah siap.' });
      onAuthSuccess();
    } catch (error: any) {
      toast({ title: 'Gagal menyimpan profil', description: error.message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(formData.email.trim(), {
        redirectTo: passwordResetRedirectUrl(),
      });
      if (error) throw error;
      setResetSent(true);
    } catch (error: any) {
      toast({ title: 'Gagal mengirim tautan', description: error.message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const passwordToggle = (
    <button
      type="button"
      onClick={() => setShowPassword(v => !v)}
      aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
      className="absolute right-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-xl text-muted-foreground transition active:scale-90"
    >
      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
    </button>
  );

  const submitLabel = (busy: string, idle: string) =>
    loading ? (<span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />{busy}</span>) : idle;

  const renderLogin = () => (
    <form onSubmit={handleLogin} className="space-y-4">
      <Field
        id="email" label="Email" icon={Mail} type="email" inputMode="email" autoComplete="email"
        value={formData.email} onChange={(e) => handleInputChange('email', e.target.value)}
        placeholder="nama@email.com" required
      />
      <Field
        id="password" label="Kata sandi" icon={Lock} type={showPassword ? 'text' : 'password'}
        autoComplete="current-password" value={formData.password}
        onChange={(e) => handleInputChange('password', e.target.value)}
        placeholder="••••••••" required trailing={passwordToggle}
      />

      <button
        type="button"
        onClick={() => { setResetSent(false); setMode('forgot'); }}
        className="block w-full text-right text-xs font-bold text-zeger"
      >
        Lupa kata sandi?
      </button>

      <button type="submit" disabled={loading} className="cx-btn cx-btn-primary w-full py-3.5 text-sm">
        {submitLabel('Memproses…', 'Masuk')}
      </button>

      <p className="text-center text-xs text-muted-foreground">
        Belum punya akun?{' '}
        <button type="button" onClick={() => setMode('register')} className="font-bold text-zeger">
          Daftar sekarang
        </button>
      </p>
    </form>
  );

  const renderRegister = () => (
    <form onSubmit={handleRegister} className="space-y-4">
      <Field
        id="reg-email" label="Email" icon={Mail} type="email" inputMode="email" autoComplete="email"
        value={formData.email} onChange={(e) => handleInputChange('email', e.target.value)}
        placeholder="nama@email.com" required
      />
      <Field
        id="reg-password" label="Kata sandi" icon={Lock} type={showPassword ? 'text' : 'password'}
        autoComplete="new-password" value={formData.password}
        onChange={(e) => handleInputChange('password', e.target.value)}
        placeholder="Minimal 6 karakter" required trailing={passwordToggle}
      />
      <Field
        id="reg-confirm" label="Ulangi kata sandi" icon={ShieldCheck} type="password" autoComplete="new-password"
        value={formData.confirmPassword} onChange={(e) => handleInputChange('confirmPassword', e.target.value)}
        placeholder="••••••••" required
      />

      <button type="submit" disabled={loading} className="cx-btn cx-btn-primary w-full py-3.5 text-sm">
        {submitLabel('Mendaftarkan…', 'Buat akun')}
      </button>

      <p className="text-center text-xs text-muted-foreground">
        Sudah punya akun?{' '}
        <button type="button" onClick={() => setMode('login')} className="font-bold text-zeger">
          Masuk di sini
        </button>
      </p>
    </form>
  );

  const renderCompleteProfile = () => (
    <form onSubmit={handleCompleteProfile} className="space-y-4">
      <Field
        id="name" label="Nama lengkap" icon={User} type="text" autoComplete="name"
        value={formData.name} onChange={(e) => handleInputChange('name', e.target.value)}
        placeholder="Nama kamu" required
      />
      <Field
        id="phone" label="Nomor WhatsApp" icon={Phone} type="tel" inputMode="tel" autoComplete="tel"
        value={formData.phone} onChange={(e) => handleInputChange('phone', e.target.value)}
        placeholder="08xxxxxxxxxx" required
      />
      <Field
        id="address" label="Alamat" icon={MapPin} type="text" autoComplete="street-address"
        value={formData.address} onChange={(e) => handleInputChange('address', e.target.value)}
        placeholder="Alamat pengantaran" required
      />

      <button type="submit" disabled={loading} className="cx-btn cx-btn-primary w-full py-3.5 text-sm">
        {submitLabel('Menyimpan…', 'Mulai pesan')}
      </button>
    </form>
  );

  const renderForgot = () => (
    resetSent ? (
      <div className="space-y-5 text-center">
        <img src={cxArt.gift} alt="" className="cx-art mx-auto h-24 w-24" />
        <div className="space-y-2">
          <h3 className="text-lg font-extrabold">Tautan terkirim</h3>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Kami kirim tautan ganti kata sandi ke <span className="font-bold text-foreground">{formData.email}</span>.
            Cek inbox atau folder spam, lalu buka tautannya dari HP ini.
          </p>
        </div>
        <button type="button" onClick={() => { setResetSent(false); setMode('login'); }} className="cx-btn cx-btn-primary w-full py-3.5 text-sm">
          Kembali ke halaman masuk
        </button>
      </div>
    ) : (
      <form onSubmit={handleForgot} className="space-y-4">
        <p className="text-xs leading-relaxed text-muted-foreground">
          Masukkan email akunmu. Kami kirim tautan untuk membuat kata sandi baru.
        </p>
        <Field
          id="forgot-email" label="Email" icon={Mail} type="email" inputMode="email"
          value={formData.email} onChange={(e) => handleInputChange('email', e.target.value)}
          placeholder="nama@email.com" required
        />
        <button type="submit" disabled={loading} className="cx-btn cx-btn-primary w-full py-3.5 text-sm">
          {submitLabel('Mengirim…', 'Kirim tautan')}
        </button>
        <button type="button" onClick={() => setMode('login')} className="cx-btn cx-btn-ghost w-full py-3 text-sm">
          Batal
        </button>
      </form>
    )
  );

  const renderEmailSent = () => (
    <div className="space-y-5 text-center">
      <div className="cx-stage mx-auto flex h-24 w-24 items-center justify-center rounded-[28px]">
        <Mail className="h-10 w-10 text-zeger" />
      </div>
      <div className="space-y-2">
        <h3 className="text-lg font-extrabold">Cek email kamu</h3>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Tautan verifikasi dikirim ke
        </p>
        <p className="text-sm font-extrabold text-zeger">{unconfirmedEmail}</p>
        <p className="px-2 text-xs leading-relaxed text-muted-foreground">
          Buka tautan itu untuk mengaktifkan akun. Kalau tidak ada di inbox, cek folder spam.
        </p>
      </div>

      <div className="space-y-2 pt-1">
        <button onClick={() => { setEmailSent(false); setMode('login'); }} className="cx-btn cx-btn-primary w-full py-3.5 text-sm">
          Kembali ke halaman masuk
        </button>
        <button
          onClick={() => {
            setEmailSent(false);
            setMode('register');
            setFormData(prev => ({ ...prev, email: '', password: '', confirmPassword: '' }));
          }}
          className="cx-btn cx-btn-ghost w-full py-3 text-sm"
        >
          Daftar dengan email lain
        </button>
      </div>
    </div>
  );

  const heading =
    emailSent ? 'Verifikasi email'
      : mode === 'pin' ? 'Masuk ke Zeger App' : mode === 'pin-register' ? 'Daftar Member' : mode === 'pin-reset' ? 'Buat PIN Baru' : mode === 'set-pin' ? 'Buat PIN Zeger' : mode === 'phone' ? 'Masuk dengan OTP'
      : mode === 'otp' ? 'Verifikasi nomor HP'
      : mode === 'login' ? 'Selamat datang kembali'
      : mode === 'register' ? 'Gabung Zeger'
      : mode === 'forgot' ? 'Lupa kata sandi'
      : 'Lengkapi profil';

  const subheading =
    emailSent ? 'Satu langkah lagi'
      : mode === 'pin' ? 'Masukkan nomor HP dan PIN kamu' : mode === 'pin-register' ? 'Cukup nomor HP & PIN, selesai' : mode === 'pin-reset' ? 'Masukkan nomor HP, lalu buat PIN baru' : mode === 'set-pin' ? 'PIN dipakai setiap kali masuk' : mode === 'phone' ? 'Nomor HP kamu, satu langkah untuk masuk'
      : mode === 'otp' ? 'Masukkan kode dari SMS'
      : mode === 'login' ? 'Masuk untuk pesan & kumpulkan poin'
      : mode === 'register' ? 'Buat akun dalam satu menit'
      : mode === 'forgot' ? 'Kami bantu pulihkan akunmu'
      : 'Supaya pesananmu sampai dengan tepat';

  const canGoBack = !emailSent && (mode === 'register' || mode === 'pin-register' || mode === 'forgot' || mode === 'login' || mode === 'phone');

  return (
    <div className="cx-app min-h-screen bg-[hsl(var(--cx-canvas))]">
      <div className="mx-auto flex min-h-screen max-w-md flex-col">
        {/* Brand header */}
        <header className="relative overflow-hidden rounded-b-[34px] bg-gradient-to-br from-zeger-dark via-zeger to-[hsl(355_72%_52%)] px-6 pb-44 pt-10 text-white">
          <div className="pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-16 -left-10 h-44 w-44 rounded-full bg-black/20 blur-2xl" />

          {canGoBack && (
            <button
              onClick={() => setMode('pin')}
              aria-label="Kembali"
              className="relative mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 backdrop-blur-sm transition active:scale-90"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          )}

          <div className="relative flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl bg-white shadow-[0_12px_24px_-10px_rgba(0,0,0,.5)]">
              <img src={emblemImg} alt="Zeger Coffee" className="h-11 w-11 object-contain" />
            </div>
            <div className="min-w-0 pr-24">
              <h1 className="cx-display text-2xl font-extrabold leading-tight">{heading}</h1>
              <p className="mt-0.5 text-xs text-white/85">{subheading}</p>
            </div>
          </div>

          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-8 flex items-end justify-center">
            <img src={cupMatcha} alt="" className="h-28 w-auto -mr-5 drop-shadow-[0_14px_14px_rgba(0,0,0,0.35)]" />
            <img src={cupAren} alt="" className="relative z-10 h-36 w-auto drop-shadow-[0_18px_18px_rgba(0,0,0,0.4)]" />
            <img src={cupPeach} alt="" className="h-28 w-auto -ml-5 drop-shadow-[0_14px_14px_rgba(0,0,0,0.35)]" />
          </div>
        </header>

        {/* Form card */}
        <main className="relative z-10 -mt-8 flex-1 px-5 pb-10">
          <div className="cx-card cx-rise rounded-[28px] p-5">
            {emailSent ? renderEmailSent() : (
              <>
                {mode === 'pin' && renderPin()}
                {mode === 'pin-register' && renderPinRegister()}
                {mode === 'pin-reset' && renderPinReset()}
                {mode === 'set-pin' && renderSetPin()}
                {mode === 'phone' && renderPhone()}
                {mode === 'otp' && renderOtp()}
                {mode === 'login' && renderLogin()}
                {mode === 'register' && renderRegister()}
                {mode === 'complete-profile' && renderCompleteProfile()}
                {mode === 'forgot' && renderForgot()}
              </>
            )}
          </div>

          {!emailSent && mode !== 'complete-profile' && (
            <ul className="mt-6 space-y-2.5">
              {PERKS.map(({ icon: Icon, label }) => (
                <li key={label} className="flex items-center gap-3 text-xs font-semibold text-muted-foreground">
                  <span className="cx-stage flex h-9 w-9 items-center justify-center rounded-2xl text-zeger">
                    <Icon className="h-4 w-4" />
                  </span>
                  {label}
                </li>
              ))}
            </ul>
          )}

          <p className="mt-6 text-center text-[11px] leading-relaxed text-muted-foreground">
            Dengan melanjutkan kamu setuju pada Syarat Layanan & Kebijakan Privasi Zeger.
          </p>
        </main>
      </div>
    </div>
  );
}
