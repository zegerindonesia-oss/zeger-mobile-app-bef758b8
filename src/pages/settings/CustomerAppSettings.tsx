import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ArrowLeft, Plus, Trash2, Save } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { invalidateCustomerAppConfig } from '@/hooks/useCustomerAppConfig';
import { CategoryOrderSettings } from '@/components/customer/CategoryOrderSettings';
import { normalizeCategoryOrder } from '@/lib/customer-category-order';

const FEATURE_KEYS = [
  ['loyalty', 'Zeger Loyalty'],
  ['subscription', 'Subscription'],
  ['vouchers', 'Voucher'],
  ['promo_reward', 'Promo & Reward'],
  ['referral', 'Referral'],
  ['care', 'Zeger Care'],
  ['notifications', 'Notifications'],
] as const;

const SECTION_KEYS = [
  ['membership', 'Kartu Membership'],
  ['voucher_referral', 'Kartu Voucher & Referral'],
  ['order_types', 'Tombol Order (Branch/Street/Wheels)'],
  ['rider_nearby', 'Rider di Sekitarmu'],
  ['promo_active', 'Promo Aktif'],
  ['big_order', 'Big Order Banner'],
  ['zeger_care', 'Zeger Care Banner'],
] as const;

export default function CustomerAppSettings() {
  const navigate = useNavigate();
  const [features, setFeatures] = useState<Record<string, boolean>>({});
  const [sections, setSections] = useState<Record<string, boolean>>({});
  const [wa, setWa] = useState('');
  const [faq, setFaq] = useState<{ q: string; a: string }[]>([]);
  const [referralPoints, setReferralPoints] = useState(50);
  const [welcome, setWelcome] = useState({ enabled: false, points: 0 });
  const [registration, setRegistration] = useState({ enabled: false, points: 0 });
  const [prefix, setPrefix] = useState('ZG-');
  const [fees, setFees] = useState({ delivery_fee: 25400, delivery_discount_percent: 20, takeaway_charge: 0 });
  const [saving, setSaving] = useState(false);
  const [categoryOrder, setCategoryOrder] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { document.title = 'Customer App Settings | Zeger ERP'; load(); }, []);

  const load = async () => {
    const { data, error } = await supabase.from('app_settings').select('setting_key, setting_value').eq('setting_type', 'customer_app');
    if (error) { toast.error('Pengaturan belum dapat dimuat'); return; }
    const map: Record<string, any> = {};
    (data || []).forEach((r: any) => { map[r.setting_key] = r.setting_value; });
    setFeatures(map['customer_features'] || {});
    setSections(map['customer_home.sections'] || {});
    setWa(typeof map['care.whatsapp_number'] === 'string' ? map['care.whatsapp_number'] : '');
    setFaq(Array.isArray(map['care.faq_items']) ? map['care.faq_items'] : []);
    setReferralPoints(typeof map['referral.reward_points'] === 'number' ? map['referral.reward_points'] : 50);
    setWelcome({ enabled: map['welcome.points']?.enabled ?? false, points: Number(map['welcome.points']?.points ?? 0) });
    setRegistration({ enabled: map['registration.points']?.enabled ?? false, points: Number(map['registration.points']?.points ?? 0) });
    setPrefix(typeof map['referral.code_prefix'] === 'string' ? map['referral.code_prefix'] : 'ZG-');
    setFees(f => ({ ...f, ...(map['order.fees'] || {}) }));
    setCategoryOrder(normalizeCategoryOrder(map['customer_menu.category_order']));
    setLoading(false);
  };

  const upsert = async (key: string, value: any) => {
    const { error } = await supabase.from('app_settings').upsert({ setting_key: key, setting_value: value, setting_type: 'customer_app', is_active: true }, { onConflict: 'setting_key' });
    if (error) throw error;
  };

  const saveAll = async () => {
    setSaving(true);
    try {
      await upsert('customer_features', features);
      await upsert('customer_home.sections', sections);
      await upsert('care.whatsapp_number', wa);
      await upsert('care.faq_items', faq);
      await upsert('referral.reward_points', referralPoints);
      await upsert('referral.code_prefix', prefix);
      await upsert('welcome.points', { enabled: welcome.enabled, points: Math.max(0, welcome.points) });
      await upsert('registration.points', { enabled: registration.enabled, points: Math.max(0, registration.points) });
      await upsert('order.fees', fees);
      await upsert('customer_menu.category_order', categoryOrder);
      invalidateCustomerAppConfig();
      toast.success('Setting disimpan');
    } catch (e: any) { toast.error(e.message); } finally { setSaving(false); }
  };

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-4xl mx-auto">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate('/settings/app-management')}><ArrowLeft className="h-5 w-5" /></Button>
        <h1 className="text-2xl font-bold">Customer App Settings</h1>
        <Button onClick={saveAll} disabled={saving || loading} className="ml-auto"><Save className="h-4 w-4 mr-1" />Simpan</Button>
      </div>

      <Tabs defaultValue="layout">
        <TabsList className="h-auto flex flex-wrap justify-start gap-1">
          <TabsTrigger value="layout">Layout</TabsTrigger>
          <TabsTrigger value="category-order">Urutan Kategori</TabsTrigger>
          <TabsTrigger value="features">Features</TabsTrigger>
          <TabsTrigger value="care">Care</TabsTrigger>
          <TabsTrigger value="welcome">Poin Selamat Datang</TabsTrigger>
          <TabsTrigger value="referral">Ajak Teman</TabsTrigger>
          <TabsTrigger value="fees">Ongkir & Biaya</TabsTrigger>
          <TabsTrigger value="channels">Kanal Outlet</TabsTrigger>
        </TabsList>

        <TabsContent value="category-order">
          <CategoryOrderSettings order={categoryOrder} onChange={setCategoryOrder} />
        </TabsContent>

        <TabsContent value="layout">
          <Card><CardHeader><CardTitle>Section Home</CardTitle></CardHeader><CardContent className="space-y-3">
            {SECTION_KEYS.map(([k, label]) => (
              <div key={k} className="flex items-center justify-between">
                <Label>{label}</Label>
                <Switch checked={!!sections[k]} onCheckedChange={v => setSections(s => ({ ...s, [k]: v }))} />
              </div>
            ))}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="features">
          <Card><CardHeader><CardTitle>Modul Customer App</CardTitle></CardHeader><CardContent className="space-y-3">
            {FEATURE_KEYS.map(([k, label]) => (
              <div key={k} className="flex items-center justify-between">
                <Label>{label}</Label>
                <Switch checked={!!features[k]} onCheckedChange={v => setFeatures(s => ({ ...s, [k]: v }))} />
              </div>
            ))}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="care">
          <Card><CardHeader><CardTitle>Zeger Care</CardTitle></CardHeader><CardContent className="space-y-4">
            <div>
              <Label>Nomor WhatsApp (dengan kode negara, tanpa +)</Label>
              <Input value={wa} onChange={e => setWa(e.target.value)} placeholder="6281330886182" />
            </div>
            <div>
              <div className="flex items-center justify-between mb-2"><Label>FAQ</Label>
                <Button size="sm" variant="outline" onClick={() => setFaq([...faq, { q: '', a: '' }])}><Plus className="h-3 w-3 mr-1" />Tambah</Button>
              </div>
              {faq.map((item, i) => (
                <div key={i} className="border rounded-lg p-3 mb-2 space-y-2">
                  <Input placeholder="Pertanyaan" value={item.q} onChange={e => setFaq(f => f.map((x, j) => j === i ? { ...x, q: e.target.value } : x))} />
                  <Input placeholder="Jawaban" value={item.a} onChange={e => setFaq(f => f.map((x, j) => j === i ? { ...x, a: e.target.value } : x))} />
                  <Button size="sm" variant="ghost" onClick={() => setFaq(f => f.filter((_, j) => j !== i))}><Trash2 className="h-3 w-3 mr-1" />Hapus</Button>
                </div>
              ))}
            </div>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="welcome">
          <Card><CardHeader><CardTitle>Poin Selamat Datang</CardTitle></CardHeader><CardContent className="space-y-4">
            <div className="space-y-3">
              <h3 className="font-semibold">Poin Pendaftaran Member Baru</h3>
              <p className="text-sm text-muted-foreground">Otomatis diberikan saat customer baru mendaftar sebagai member, bukan hanya mengunduh aplikasi. Sekali per akun.</p>
              <div className="flex items-center gap-3"><Switch id="registration-enabled" checked={registration.enabled} onCheckedChange={enabled => setRegistration(r => ({ ...r, enabled }))} /><Label htmlFor="registration-enabled">Aktifkan poin pendaftaran</Label></div>
              <div><Label htmlFor="registration-points">Jumlah poin selamat datang</Label><Input id="registration-points" type="number" min={0} step={1} value={registration.points} onChange={e => setRegistration(r => ({ ...r, points: Math.max(0, parseInt(e.target.value) || 0) }))} /></div>
            </div>
            <div className="space-y-3 border-t pt-4">
              <h3 className="font-semibold">Poin Lengkapi Profil</h3>
              <p className="text-sm text-muted-foreground">Bonus tambahan setelah nama, tanggal lahir, dan jenis kelamin lengkap lalu disimpan. Sekali per akun.</p>
              <div className="flex items-center gap-3"><Switch id="profile-enabled" checked={welcome.enabled} onCheckedChange={enabled => setWelcome(w => ({ ...w, enabled }))} /><Label htmlFor="profile-enabled">Aktifkan poin lengkapi profil</Label></div>
              <div><Label htmlFor="profile-points">Jumlah poin lengkapi profil</Label><Input id="profile-points" type="number" min={0} step={1} value={welcome.points} onChange={e => setWelcome(w => ({ ...w, points: Math.max(0, parseInt(e.target.value) || 0) }))} /></div>
            </div>
            <p className="text-xs text-muted-foreground">Contoh: daftar 5 poin + lengkapi profil 4 poin = 9 poin. Jika transaksi Rp10.000 memberi 1 poin dan reward membutuhkan 10 poin, customer tinggal bertransaksi sekali. Bonus profil yang pernah diberikan tidak diulang; member lama tidak mendapat bonus pendaftaran baru.</p>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="referral">
          <Card><CardHeader><CardTitle>Poin Ajak Teman</CardTitle></CardHeader><CardContent className="space-y-4">
            <div><Label>Prefix kode</Label><Input value={prefix} onChange={e => setPrefix(e.target.value)} /></div>
            <div><Label htmlFor="referral-points">Poin per orang untuk setiap ajakan berhasil</Label><Input id="referral-points" type="number" value={referralPoints} onChange={e => setReferralPoints(parseInt(e.target.value) || 0)} /></div>
            <p className="text-sm text-muted-foreground">Pengajak dan teman yang memakai kode masing-masing mendapat {referralPoints} poin. Poin diberikan ketika kode berhasil digunakan, bukan ketika undangan dibagikan.</p>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="fees">
          <Card><CardHeader><CardTitle>Ongkos kirim & biaya kemasan</CardTitle></CardHeader><CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">Dipakai di halaman checkout aplikasi customer.</p>
            <div>
              <Label>Ongkos kirim (Rp)</Label>
              <Input type="number" value={fees.delivery_fee} onChange={e => setFees(f => ({ ...f, delivery_fee: parseInt(e.target.value) || 0 }))} />
            </div>
            <div>
              <Label>Diskon ongkir (%)</Label>
              <Input type="number" value={fees.delivery_discount_percent} onChange={e => setFees(f => ({ ...f, delivery_discount_percent: parseInt(e.target.value) || 0 }))} />
            </div>
            <div>
              <Label>Biaya kemasan take away (Rp)</Label>
              <Input type="number" value={fees.takeaway_charge} onChange={e => setFees(f => ({ ...f, takeaway_charge: parseInt(e.target.value) || 0 }))} />
            </div>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="channels">
          <OutletChannels />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function OutletChannels() {
  const [rows, setRows] = useState<{ id: string; name: string; customer_channel: string }[]>([]);
  const load = async () => {
    const { data } = await supabase.from('branches').select('id, name, customer_channel').in('branch_type', ['hub', 'small']).eq('is_active', true).order('name');
    setRows((data as any) || []);
  };
  useEffect(() => { load(); }, []);
  const setChannel = async (id: string, customer_channel: string) => {
    const { error } = await supabase.from('branches').update({ customer_channel }).eq('id', id);
    if (error) return toast.error(error.message);
    toast.success('Kanal outlet diperbarui');
    load();
  };
  return (
    <Card><CardHeader><CardTitle>Kanal outlet di aplikasi customer</CardTitle></CardHeader><CardContent className="space-y-2">
      <p className="text-sm text-muted-foreground">Tentukan outlet mana yang muncul di pilihan Zeger Branch atau Zeger On The Street. On The Wheels memakai rider aktif.</p>
      {rows.map(r => (
        <div key={r.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
          <span className="font-medium">{r.name}</span>
          <div className="flex gap-1">
            {[['branch', 'Zeger Branch'], ['street', 'On The Street']].map(([v, l]) => (
              <Button key={v} size="sm" variant={r.customer_channel === v ? 'default' : 'outline'} onClick={() => setChannel(r.id, v)}>{l}</Button>
            ))}
          </div>
        </div>
      ))}
    </CardContent></Card>
  );
}
