import { useState } from 'react';
import { ArrowLeft, Check, ChevronRight, Wallet, CreditCard, Search, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { PinInput } from './PinInput';
import { getLang, setLang, type CxLang } from '@/lib/customer-lang';

export type AccountScreen = 'settings' | 'payment' | 'help' | null;
const NOTIF_KEY = 'zeger_cx_notif_prefs';
const FAQ = [
  ['Siapa yang bisa saya hubungi jika ada kendala pesanan?', 'Hubungi Zeger Customer Care lewat WhatsApp di halaman Akun.'],
  ['Berapa batas maksimal komplain setelah transaksi?', 'Maksimal 1×24 jam setelah pesanan diterima.'],
  ['Apakah bisa menambahkan catatan khusus (contoh: less sugar)?', 'Bisa, isi catatan di halaman detail menu sebelum masuk keranjang.'],
  ['Apakah pesanan bisa diambil nanti?', 'Bisa, pilih Ambil di Outlet dan datang saat pesanan siap.'],
  ['Bagaimana pembelian jumlah banyak / acara?', 'Pilih Zeger On The Wheels atau hubungi Customer Care.'],
  ['Bagaimana cara mendapatkan dan menukar poin?', 'Setiap transaksi member mendapat poin; tukar di menu Poin.'],
];

function Header({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="sticky top-0 z-10 flex items-center border-b bg-background px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))]">
      <button onClick={onBack} aria-label="Kembali" className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-zeger text-zeger"><ArrowLeft className="h-4 w-4" /></button>
      <h1 className="flex-1 pr-9 text-center text-lg font-bold text-zeger">{title}</h1>
    </div>
  );
}
/* Brand marks use each wallet's official colour; colours are brand identity, not theme tokens. */
const WALLETS = [
  { name: 'QRIS', desc: 'Semua e-wallet & m-banking', bg: '#FFFFFF', fg: '#E11D2A', mark: 'QRIS', border: true },
  { name: 'GoPay', desc: 'Bayar via QRIS / aplikasi Gojek', bg: '#00AED6', fg: '#FFFFFF', mark: 'gopay' },
  { name: 'ShopeePay', desc: 'Bayar via QRIS / aplikasi Shopee', bg: '#EE4D2D', fg: '#FFFFFF', mark: 'S' },
  { name: 'DANA', desc: 'Bayar via QRIS / aplikasi DANA', bg: '#118EEA', fg: '#FFFFFF', mark: 'DANA' },
  { name: 'OVO', desc: 'Bayar via QRIS / aplikasi OVO', bg: '#4C3494', fg: '#FFFFFF', mark: 'OVO' },
];
function BrandLogo({ bg, fg, mark, border }: { bg: string; fg: string; mark: string; border?: boolean }) {
  return <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl shadow-sm ${border ? 'border' : ''}`} style={{ background: bg, color: fg }}>
    <span className={`font-black tracking-tight ${mark.length > 3 ? 'text-[10px]' : 'text-sm'}`}>{mark}</span></span>;
}
const Row = ({ label, onClick, right }: { label: string; onClick?: () => void; right?: React.ReactNode }) => (
  <button onClick={onClick} className="flex w-full items-center justify-between border-b px-5 py-4 text-left font-semibold text-zeger">
    <span>{label}</span>{right ?? <ChevronRight className="h-4 w-4 text-muted-foreground" />}
  </button>
);

export function CustomerAccountSettings({ screen, onClose, customerUser, waNumber }: { screen: AccountScreen; onClose: () => void; customerUser: any; waNumber: string }) {
  const { toast } = useToast();
  const [sub, setSub] = useState<'menu' | 'pin' | 'notif' | 'lang'>('menu');
  const [pinStep, setPinStep] = useState<'new' | 'confirm'>('new');
  const [pin, setPin] = useState(''); const [pin1, setPin1] = useState(''); const [saving, setSaving] = useState(false);
  const [lang, setL] = useState<CxLang>(getLang());
  const [notif, setNotif] = useState<Record<string, boolean>>(() => { try { return JSON.parse(localStorage.getItem(NOTIF_KEY) || '') } catch { return { email: false, sms: false, whatsapp: true, push: true }; } });
  const [q, setQ] = useState(''); const [open, setOpen] = useState<number | null>(null);
  if (!screen) return null;

  const back = () => { if (screen === 'settings' && sub !== 'menu') { setSub('menu'); setPin(''); setPin1(''); setPinStep('new'); } else onClose(); };
  const onPin = async (v: string) => {
    setPin(v); if (v.length < 6) return;
    if (pinStep === 'new') { setPin1(v); setPin(''); setPinStep('confirm'); return; }
    if (v !== pin1) { toast({ title: 'PIN tidak sama', description: 'Ulangi membuat PIN.', variant: 'destructive' }); setPin(''); setPin1(''); setPinStep('new'); return; }
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password: v, data: { pin_set: true } });
    setSaving(false);
    if (error) { toast({ title: 'Gagal menyimpan PIN', description: error.message, variant: 'destructive' }); setPin(''); return; }
    toast({ title: 'PIN tersimpan', description: 'Gunakan nomor HP + PIN untuk masuk.' }); back();
  };
  const toggle = (k: string) => { const n = { ...notif, [k]: !notif[k] }; setNotif(n); localStorage.setItem(NOTIF_KEY, JSON.stringify(n)); };

  let title = 'Pengaturan'; let body: React.ReactNode = null;
  if (screen === 'settings' && sub === 'menu') body = (<>
    <Row label="Atur PIN Zeger" onClick={() => setSub('pin')} />
    <Row label="Atur Notifikasi" onClick={() => setSub('notif')} />
    <Row label="Ganti Bahasa" onClick={() => setSub('lang')} right={<span className="text-sm text-muted-foreground">{lang === 'en' ? 'English' : 'Indonesia'}</span>} />
  </>);
  if (screen === 'settings' && sub === 'pin') { title = 'PIN Zeger'; body = (
    <div className="space-y-6 p-5 text-center">
      <div><h2 className="text-lg font-bold text-zeger">{pinStep === 'new' ? 'BUAT PIN BARU' : 'KONFIRMASI PIN'}</h2>
        <p className="text-sm text-muted-foreground">{pinStep === 'new' ? 'Masukkan 6 digit PIN untuk masuk aplikasi' : 'Masukkan ulang PIN kamu'}</p></div>
      {saving ? <Loader2 className="mx-auto h-8 w-8 animate-spin text-zeger" /> : <PinInput value={pin} onChange={onPin} autoFocus />}
    </div>); }
  if (screen === 'settings' && sub === 'notif') { title = 'Atur Notifikasi'; body = (<>
    <div className="px-5 py-4"><h2 className="font-bold text-zeger">Tempat Notifikasi Dikirimkan</h2><p className="text-sm text-muted-foreground">Atur tempat kamu menerima info terkini dari Zeger.</p></div>
    {([['email', 'Email'], ['sms', 'SMS'], ['whatsapp', 'WhatsApp'], ['push', 'Push Notification']] as const).map(([k, l]) => (
      <Row key={k} label={l} onClick={() => toggle(k)} right={<span className={`flex h-7 w-12 items-center rounded-full p-1 transition ${notif[k] ? 'justify-end bg-zeger' : 'bg-muted'}`}><span className="h-5 w-5 rounded-full bg-background shadow" /></span>} />
    ))}</>); }
  if (screen === 'settings' && sub === 'lang') { title = 'Ganti Bahasa'; body = (<>
    {([['id', 'Bahasa Indonesia'], ['en', 'English']] as const).map(([v, l]) => (
      <Row key={v} label={l} onClick={() => { setL(v); setLang(v); toast({ title: v === 'en' ? 'Language saved' : 'Bahasa disimpan' }); }} right={lang === v ? <Check className="h-5 w-5 text-zeger" /> : <span />} />
    ))}</>); }
  if (screen === 'payment') { title = 'Metode Pembayaran'; body = (<>
    <p className="px-5 pt-4 pb-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">E-Wallet</p>
    {WALLETS.map((w) => (
      <div key={w.name} className="flex items-center gap-4 border-b px-5 py-3.5"><BrandLogo {...w} />
        <div className="flex-1"><p className="font-bold">{w.name}</p><p className="text-xs text-muted-foreground">{w.desc}</p></div>
        <span className="rounded-full bg-muted px-3 py-1 text-[11px] font-semibold text-muted-foreground">Segera</span></div>
    ))}
    <p className="px-5 pt-4 pb-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">Lainnya</p>
    {[[CreditCard, 'Kartu Kredit/Debit', 'Visa, Mastercard, JCB'], [Wallet, 'Tunai di Outlet', 'Bayar di kasir saat ambil pesanan']].map(([I, l, d]: any) => (
      <div key={l} className="flex items-center gap-4 border-b px-5 py-3.5"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-zeger-soft"><I className="h-5 w-5 text-zeger" /></span>
        <div><p className="font-bold">{l}</p><p className="text-xs text-muted-foreground">{d}</p></div></div>
    ))}
    <p className="px-5 pt-4 text-xs text-muted-foreground">Hubungkan akun GoPay/ShopeePay (saldo tampil di sini & bayar 1-klik) akan aktif setelah kerja sama payment gateway disetujui. Saat ini semua e-wallet bisa dipakai lewat QRIS saat checkout.</p>
    <p className="p-5 text-xs text-muted-foreground">Metode dipilih saat checkout. Pembayaran online diproses oleh payment gateway resmi; Zeger tidak menyimpan data kartu.</p></>); }
  if (screen === 'help') { title = 'Pusat Bantuan'; const list = FAQ.map((f, i) => [f, i] as const).filter(([f]) => f[0].toLowerCase().includes(q.toLowerCase())); body = (<>
    <div className="flex items-center gap-2 border-b-2 border-zeger mx-5 mt-4 pb-2"><Search className="h-4 w-4 text-zeger" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari Solusi" className="flex-1 bg-transparent outline-none" /></div>
    <h2 className="px-5 py-6 text-3xl font-bold text-zeger">Butuh bantuan,<br />{customerUser?.name || 'Zeger Lovers'}?</h2>
    <p className="bg-muted px-5 py-3 text-sm font-bold text-zeger">PERTANYAAN UMUM</p>
    {list.map(([f, i]) => (<button key={i} onClick={() => setOpen(open === i ? null : i)} className="block w-full border-b px-5 py-4 text-left">
      <p className="font-semibold text-zeger">{f[0]}</p>{open === i && <p className="mt-2 text-sm text-muted-foreground">{f[1]}</p>}</button>))}
    {waNumber && <a href={`https://wa.me/${waNumber}`} target="_blank" rel="noreferrer" className="m-5 block rounded-2xl bg-zeger py-3 text-center font-bold text-primary-foreground">Chat Customer Care</a>}
    <a href="/faq" className="block pb-8 text-center text-sm text-zeger underline">Lihat semua FAQ</a></>); }

  return <div className="fixed inset-0 z-[90] overflow-y-auto bg-background pb-10"><Header title={title} onBack={back} />{body}</div>;
}
