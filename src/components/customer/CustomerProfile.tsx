import React, { useRef, useState } from 'react';
import { AddressBook } from './AddressBook';
import { useAddresses } from '@/lib/customer-addresses';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useCustomerAppConfig } from '@/hooks/useCustomerAppConfig';
import {
  User, Mail, Phone, MapPin, Edit3, Save, X, LogOut, Bell, HelpCircle, Shield, FileText,
  Ticket, Crown, Gift, ChevronRight, CreditCard, Settings, Instagram, MessageCircle, ShoppingBag, Sparkles, Camera, Loader2, CalendarDays,
} from 'lucide-react';
import { CustomerAccountSettings, type AccountScreen } from './CustomerAccountSettings';
import { cxArt } from '@/lib/customer-art';
import { cn } from '@/lib/utils';

interface CustomerProfileProps {
  customerUser: any;
  onUpdateProfile: (user: any) => void;
  onNavigate?: (view: string) => void;
}

const tierFor = (points: number) => {
  if (points >= 1000) return { level: 'Gold', next: null as string | null, target: 1000, from: 1000 };
  if (points >= 500) return { level: 'Silver', next: 'Gold', target: 1000, from: 500 };
  return { level: 'Bronze', next: 'Silver', target: 500, from: 0 };
};

export function CustomerProfile({ customerUser, onUpdateProfile, onNavigate }: CustomerProfileProps) {
  const { toast } = useToast();
  const cfg = useCustomerAppConfig();
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: customerUser?.name || '',
    phone: customerUser?.phone || '',
    address: customerUser?.address || '',
    birthday: customerUser?.birthday || '',
    gender: customerUser?.gender || '',
  });
  React.useEffect(() => {
    try { if (sessionStorage.getItem('cx_edit_profile')) { sessionStorage.removeItem('cx_edit_profile'); setIsEditing(true); } } catch { /* ignore */ }
  }, []);

  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [bookOpen, setBookOpen] = useState(false);
  const [acct, setAcct] = useState<AccountScreen>(null);
  const { list: addresses, active: activeAddr } = useAddresses();
  const memberSince = customerUser?.created_at
    ? new Date(customerUser.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
    : null;

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { toast({ title: 'Foto terlalu besar', description: 'Maksimal 5 MB.', variant: 'destructive' }); return; }
    setUploading(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth.user?.id;
      if (!uid) throw new Error('Silakan masuk ulang.');
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
      const path = `${uid}/customer-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from('avatars').upload(path, file, { upsert: true, contentType: file.type });
      if (upErr) throw upErr;
      const url = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
      const { data, error } = await supabase.from('customer_users').update({ photo_url: url }).eq('id', customerUser.id).select().single();
      if (error) throw error;
      onUpdateProfile(data);
      toast({ title: 'Foto profil diperbarui' });
    } catch (err: any) {
      toast({ title: 'Gagal upload foto', description: err.message, variant: 'destructive' });
    } finally { setUploading(false); }
  };

  const points = customerUser?.points || 0;
  const tier = tierFor(points);
  const progress = tier.next
    ? Math.min(100, Math.max(0, ((points - tier.from) / (tier.target - tier.from)) * 100))
    : 100;

  const handleSaveProfile = async () => {
    if (!formData.name.trim()) {
      toast({ title: 'Nama wajib diisi', variant: 'destructive' });
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('customer_users')
        .update({ name: formData.name.trim(), phone: formData.phone, address: formData.address, birthday: formData.birthday || null, gender: formData.gender || null })
        .eq('id', customerUser.id)
        .select()
        .single();
      if (error) throw error;
      setIsEditing(false);
      let bonus = 0;
      if (cfg.welcome.enabled && data?.birthday && data?.gender && !['Member', 'Customer'].includes(data?.name)) {
        const { data: pts, error: bonusError } = await supabase.rpc('claim_welcome_points');
        if (bonusError) throw new Error('Profil tersimpan, tetapi bonus belum dapat diproses. Silakan simpan profil lagi.');
        bonus = Number(pts) || 0;
      }
      onUpdateProfile({ ...data, points: (data.points || 0) + bonus });
      toast(bonus > 0
        ? { title: `Selamat! +${bonus} poin`, description: 'Poin lengkapi profil sudah masuk. Yuk tukar di menu Poin.' }
        : { title: 'Tersimpan', description: 'Profil berhasil diperbarui.' });
    } catch (error: any) {
      toast({ title: 'Gagal menyimpan', description: error.message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
      toast({ title: 'Sampai jumpa!', description: 'Kamu sudah keluar dari akun.' });
    } catch (error: any) {
      toast({ title: 'Gagal keluar', description: error.message, variant: 'destructive' });
    }
  };

  const shortcuts = [
    { icon: ShoppingBag, label: 'Pesanan', view: 'orders', show: true },
    { icon: Ticket, label: 'Voucher', view: 'vouchers', show: cfg.features.vouchers },
    { icon: Sparkles, label: 'Poin', view: 'loyalty', show: cfg.features.loyalty },
    { icon: Crown, label: 'MyZeger', view: 'subscription', show: cfg.features.subscription },
  ].filter((s) => s.show);

  const menu = [
    { icon: Gift, label: 'Ajak Teman', hint: `+${cfg.referral.reward_points} poin`, view: 'referral', show: cfg.features.referral },
    { icon: Bell, label: 'Notifikasi', view: 'notifications', show: cfg.features.notifications },
    { icon: HelpCircle, label: 'Zeger Care', view: 'care', show: cfg.features.care },
  ].filter((m) => m.show);


  const wa = (cfg.care.whatsapp_number || '').replace(/\D/g, '');

  return (
    <div className="cx-app min-h-screen pb-32">
      {/* Hero */}
      <div className="cx-stage-dark relative px-5 pt-8 pb-16 text-white overflow-hidden">
        <span
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-14 h-48 w-48 rounded-full bg-white/10 blur-2xl"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute -left-10 bottom-[-3rem] h-36 w-36 rounded-full bg-white/[0.07] blur-2xl"
        />
        <div className="flex items-center gap-4 relative">
          <button type="button" onClick={() => fileRef.current?.click()} aria-label="Ganti foto profil" className="relative h-16 w-16 shrink-0">
            <span className="h-16 w-16 rounded-full bg-white/15 backdrop-blur-sm border border-white/30 flex items-center justify-center overflow-hidden">
              {customerUser?.photo_url ? (
                <img src={customerUser.photo_url} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="text-2xl font-extrabold">{(customerUser?.name || 'Z').charAt(0).toUpperCase()}</span>
              )}
            </span>
            <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white text-zeger shadow">
              {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
            </span>
          </button>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handlePhoto} />
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold truncate">{customerUser?.name || 'Zeger Lovers'}</h1>
            <p className="text-xs opacity-85 truncate">{customerUser?.email}</p>
            <span className="inline-flex items-center gap-1 mt-1.5 rounded-full bg-white/18 border border-white/25 px-2.5 py-0.5 text-[11px] font-bold">
              <Crown className="h-3 w-3" /> {tier.level} Member
            </span>
            {memberSince && (
              <p className="mt-1 flex items-center gap-1 text-[11px] opacity-85"><CalendarDays className="h-3 w-3" /> Member sejak {memberSince}</p>
            )}
          </div>
          <button
            onClick={() => setIsEditing((v) => !v)}
            className="h-10 w-10 rounded-full bg-white/15 border border-white/25 flex items-center justify-center shrink-0"
            aria-label="Ubah profil"
          >
            {isEditing ? <X className="h-4 w-4" /> : <Edit3 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <div className="px-4 -mt-10 space-y-4 relative">
        {/* Points card */}
        <div className="cx-card cx-sheen rounded-3xl p-4 cx-rise">
          <div className="flex items-center gap-3">
            <img src={cxArt.coin} alt="" className="cx-coin cx-coin-spin h-11 w-11 object-contain shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="cx-num text-xl font-extrabold leading-none">{points.toLocaleString('id-ID')}</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">Zeger Point • berlaku di semua channel</p>
            </div>
            {cfg.features.loyalty && (
              <button onClick={() => onNavigate?.('loyalty')} className="cx-btn cx-btn-ghost px-4 py-2 text-xs shrink-0">
                Tukar
              </button>
            )}
          </div>
          {tier.next && (
            <div className="mt-3">
              <div className="h-2 rounded-full bg-[hsl(var(--cx-rail))] overflow-hidden">
                <div className="h-full rounded-full bg-gradient-to-r from-zeger to-zeger-dark transition-all duration-700" style={{ width: `${progress}%` }} />
              </div>
              <p className="text-[11px] text-muted-foreground mt-1.5">
                {Math.max(0, tier.target - points)} poin lagi menuju <span className="font-bold text-zeger">{tier.next}</span>
              </p>
            </div>
          )}
        </div>

        {/* Shortcuts */}
        {onNavigate && shortcuts.length > 0 && (
          <div className="cx-card rounded-3xl p-3 grid grid-cols-4 gap-1">
            {shortcuts.map((s) => (
              <button
                key={s.view}
                onClick={() => onNavigate(s.view)}
                className="flex flex-col items-center gap-1.5 py-2.5 rounded-2xl active:scale-95 transition-transform"
              >
                <span className="h-11 w-11 rounded-2xl bg-zeger-soft flex items-center justify-center">
                  <s.icon className="h-[18px] w-[18px] text-zeger" />
                </span>
                <span className="text-[11px] font-semibold">{s.label}</span>
              </button>
            ))}
          </div>
        )}

        {/* Profile info / edit */}
        <div className="cx-card rounded-3xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <User className="h-[18px] w-[18px] text-zeger" />
            <h2 className="text-base font-bold">Informasi Akun</h2>
          </div>

          {isEditing ? (
            <div className="space-y-3">
              <Field label="Nama Lengkap" value={formData.name} onChange={(v) => setFormData((p) => ({ ...p, name: v }))} />
              <Field label="Nomor Telepon" value={formData.phone} onChange={(v) => setFormData((p) => ({ ...p, phone: v }))} type="tel" />
              <Field label="Tanggal Lahir" value={formData.birthday} onChange={(v) => setFormData((p) => ({ ...p, birthday: v }))} type="date" />
              <div>
                <label className="text-xs font-semibold text-muted-foreground">Jenis Kelamin</label>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  {[['male', 'Laki-laki'], ['female', 'Perempuan']].map(([v, l]) => (
                    <button key={v} type="button" onClick={() => setFormData((p) => ({ ...p, gender: v }))}
                      className={cn('rounded-2xl border px-4 py-3 text-sm font-semibold', formData.gender === v ? 'border-zeger bg-zeger-soft text-zeger' : 'border-[hsl(var(--cx-line))] bg-white')}>{l}</button>
                  ))}
                </div>
              </div>
              <button type="button" onClick={() => fileRef.current?.click()} className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-zeger/50 p-3 text-left text-sm font-semibold text-zeger">
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />} {customerUser?.photo_url ? 'Ganti foto profil' : 'Tambah foto profil'}
              </button>
              <div className="flex gap-2 pt-1">
                <button onClick={handleSaveProfile} disabled={loading} className="cx-btn cx-btn-primary flex-1 px-4 py-3 text-sm inline-flex items-center justify-center gap-2">
                  <Save className="h-4 w-4" /> {loading ? 'Menyimpan...' : 'Simpan'}
                </button>
                <button
                  onClick={() => {
                    setIsEditing(false);
                    setFormData({ name: customerUser?.name || '', phone: customerUser?.phone || '', address: customerUser?.address || '', birthday: customerUser?.birthday || '', gender: customerUser?.gender || '' });
                  }}
                  className="cx-btn cx-btn-ghost flex-1 px-4 py-3 text-sm"
                >
                  Batal
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <InfoRow icon={Mail} label="Email" value={customerUser?.email} />
              <InfoRow icon={Phone} label="Nomor Telepon" value={customerUser?.phone} />
              {memberSince && <InfoRow icon={CalendarDays} label="Bergabung sejak" value={memberSince} />}
            </div>
          )}
        </div>

        {/* Menu */}
        {(onNavigate && menu.length > 0) && (
          <div className="cx-card rounded-3xl overflow-hidden">
            {menu.map((m, i) => (
              <button
                key={m.label}
                onClick={() => onNavigate(m.view)}
                className={cn(
                  'w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-[hsl(var(--cx-rail))] transition-colors',
                  i > 0 && 'border-t border-[hsl(var(--cx-line))]'
                )}
              >
                <span className="h-9 w-9 rounded-xl bg-zeger-soft flex items-center justify-center shrink-0">
                  <m.icon className="h-4 w-4 text-zeger" />
                </span>
                <span className="flex-1 text-sm font-semibold">{m.label}</span>
                {m.hint && <span className="text-[11px] font-bold text-zeger">{m.hint}</span>}
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </button>
            ))}
          </div>
        )}

        {/* Saved addresses */}
        <button onClick={() => setBookOpen(true)} className="cx-card w-full rounded-3xl p-4 flex items-center gap-3 text-left">
          <span className="h-10 w-10 rounded-xl bg-zeger-soft flex items-center justify-center shrink-0"><MapPin className="h-[18px] w-[18px] text-zeger" /></span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-bold">Alamat Tersimpan <span className="font-normal text-muted-foreground">({addresses.length})</span></span>
            <span className="block truncate text-xs text-muted-foreground">{activeAddr ? `${activeAddr.label} • ${activeAddr.address}` : 'Tambah alamat rumah, kantor, dll.'}</span>
          </span>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </button>
        <AddressBook open={bookOpen} onClose={() => setBookOpen(false)} selectable={false} />

        {/* Account settings */}
        <div className="cx-card rounded-3xl overflow-hidden">
          {([[CreditCard, 'Pembayaran', 'payment'], [HelpCircle, 'Pusat Bantuan', 'help'], [Settings, 'Pengaturan (PIN, Notifikasi, Bahasa)', 'settings']] as const).map(([I, l, v], i) => (
            <button key={v} onClick={() => setAcct(v)} className={cn('w-full flex items-center gap-3 px-4 py-3.5 text-left', i > 0 && 'border-t border-[hsl(var(--cx-line))]')}>
              <span className="h-9 w-9 rounded-xl bg-zeger-soft flex items-center justify-center shrink-0"><I className="h-4 w-4 text-zeger" /></span>
              <span className="flex-1 text-sm font-semibold">{l}</span><ChevronRight className="h-4 w-4 text-muted-foreground" />
            </button>
          ))}
        </div>
        <CustomerAccountSettings screen={acct} onClose={() => setAcct(null)} customerUser={customerUser} waNumber={wa} />

        {/* Legal */}
        <div className="cx-card rounded-3xl overflow-hidden">
          {([[FileText, 'Syarat dan Ketentuan', '/terms'], [Shield, 'Kebijakan Pengembalian Dana', '/refund-policy'], [HelpCircle, 'FAQ', '/faq'], [Phone, 'Kontak', '/kontak']] as const).map(([I, l, href], i) => (
            <a key={href} href={href} className={cn('w-full flex items-center gap-3 px-4 py-3.5 text-left', i > 0 && 'border-t border-[hsl(var(--cx-line))]')}>
              <span className="h-9 w-9 rounded-xl bg-[hsl(var(--cx-rail))] flex items-center justify-center shrink-0"><I className="h-4 w-4 text-muted-foreground" /></span>
              <span className="flex-1 text-sm font-semibold">{l}</span><ChevronRight className="h-4 w-4 text-muted-foreground" />
            </a>
          ))}
        </div>

        {/* Social + CS */}
        <div className="cx-card rounded-3xl p-4 space-y-3">
          <p className="text-base font-bold">Media Sosial</p>
          <div className="flex items-center justify-between"><span className="text-sm font-semibold">Zeger Coffee</span>
            <a href="https://www.instagram.com/zegercoffee" target="_blank" rel="noreferrer" aria-label="Instagram" className="h-10 w-10 rounded-full bg-zeger flex items-center justify-center text-primary-foreground"><Instagram className="h-5 w-5" /></a></div>
          {wa && <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-2xl border p-3"><MessageCircle className="h-6 w-6 text-zeger" /><span className="flex-1 text-sm font-semibold">Zeger Customer Service (chat)</span><ChevronRight className="h-4 w-4" /></a>}
        </div>

        <button onClick={handleLogout} className="cx-btn cx-btn-ghost w-full px-5 py-3.5 text-sm inline-flex items-center justify-center gap-2">
          <LogOut className="h-4 w-4" /> Keluar
        </button>

        <p className="text-center text-[11px] text-muted-foreground pt-1">Zeger Coffee • versi aplikasi 2.0</p>
      </div>
    </div>
  );
}

function Field({ label, value, onChange, type = 'text' }: { label: string; value: string; onChange: (v: string) => void; type?: string }) {
  return (
    <div>
      <label className="text-xs font-semibold text-muted-foreground">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-2xl border border-[hsl(var(--cx-line))] bg-white px-4 py-3 text-sm outline-none focus:border-zeger/50 focus:ring-4 focus:ring-zeger/10"
      />
    </div>
  );
}

function InfoRow({ icon: Icon, label, value }: { icon: any; label: string; value?: string | null }) {
  return (
    <div className="flex items-start gap-3">
      <span className="h-9 w-9 rounded-xl bg-[hsl(var(--cx-rail))] flex items-center justify-center shrink-0">
        <Icon className="h-4 w-4 text-muted-foreground" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] text-muted-foreground">{label}</p>
        <p className="text-sm font-semibold break-words">{value || 'Belum diisi'}</p>
      </div>
    </div>
  );
}

export default CustomerProfile;
