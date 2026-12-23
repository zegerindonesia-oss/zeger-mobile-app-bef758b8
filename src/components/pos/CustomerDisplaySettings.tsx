import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { QRCodeSVG } from 'qrcode.react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { publicOrigin } from '@/lib/table-qr';
import {
  type CfdLayout,
  type CfdPromoItem,
  detectCfdMediaType,
} from '@/lib/customer-display';
import {
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  MonitorSmartphone,
  PanelLeft,
  PanelRight,
  PanelTop,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  Video,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface Props {
  branchId: string | null;
  userId?: string | null;
}

const LAYOUT_OPTIONS: { id: CfdLayout; label: string; desc: string; icon: any }[] = [
  { id: 'left', label: 'Promo di Kiri', desc: 'Standar Square / Toast (tablet landscape)', icon: PanelLeft },
  { id: 'right', label: 'Promo di Kanan', desc: 'Pesanan di kiri, promo upsell di kanan', icon: PanelRight },
  { id: 'top', label: 'Promo di Atas', desc: 'Banner bergerak di atas (cocok tablet portrait)', icon: PanelTop },
];

export function CustomerDisplaySettings({ branchId, userId }: Props) {
  const [pairCode, setPairCode] = useState('');
  const [layout, setLayout] = useState<CfdLayout>('left');
  const [promos, setPromos] = useState<CfdPromoItem[]>([]);
  const [welcomeTitle, setWelcomeTitle] = useState('');
  const [welcomeSubtitle, setWelcomeSubtitle] = useState('');
  const [runningText, setRunningText] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newBadge, setNewBadge] = useState('PROMO');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadCode = async (rotate = false) => {
    if (!branchId) return;
    const { data, error } = await (supabase as any).rpc('tv_pairing_code', {
      _branch_id: branchId,
      _rotate: rotate,
    });
    if (error) return toast.error(error.message);
    setPairCode(data || '');
    if (rotate) toast.success('Kode QR baru dibuat');
  };

  useEffect(() => {
    if (!branchId) return;
    void loadCode(false);
    (supabase as any)
      .from('pos_display_settings')
      .select('cfd_layout,cfd_promo_items,cfd_welcome_title,cfd_welcome_subtitle,cfd_running_text')
      .eq('branch_id', branchId)
      .maybeSingle()
      .then(({ data }: any) => {
        if (!data) return;
        setLayout((data.cfd_layout as CfdLayout) || 'left');
        setPromos(Array.isArray(data.cfd_promo_items) ? data.cfd_promo_items : []);
        setWelcomeTitle(data.cfd_welcome_title || '');
        setWelcomeSubtitle(data.cfd_welcome_subtitle || '');
        setRunningText(data.cfd_running_text || '');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId]);

  const origin = publicOrigin();
  const displayUrl = pairCode ? `${origin}/display/${pairCode}` : '';
  const shortHost = `${origin.replace(/^https?:\/\//, '')}/display`;

  const handleUploadImage = async (file: File) => {
    if (!branchId) return;
    if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
      return toast.error('Pilih file gambar (JPG/PNG/WebP) atau video MP4');
    }
    if (file.size > 15 * 1024 * 1024) {
      return toast.error('Ukuran maksimal 15 MB');
    }
    setUploading(true);
    try {
      const ext = file.name.split('.').pop() || (file.type.startsWith('video/') ? 'mp4' : 'jpg');
      const path = `cfd-promo/${branchId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
      const { error } = await supabase.storage.from('product-images').upload(path, file, {
        cacheControl: '3600',
        upsert: false,
      });
      if (error) throw error;
      const { data: pub } = supabase.storage.from('product-images').getPublicUrl(path);
      const url = pub.publicUrl;
      const type = file.type.startsWith('video/') ? 'video' : 'image';
      setPromos((prev) => [
        ...prev,
        {
          type,
          url,
          title: newTitle.trim() || undefined,
          subtitle: newSubtitle.trim() || undefined,
          price_label: newPrice.trim() || undefined,
          badge: newBadge.trim() || undefined,
          duration: type === 'image' ? 6 : undefined,
        },
      ]);
      setNewTitle('');
      setNewSubtitle('');
      setNewPrice('');
      toast.success(type === 'video' ? 'Video promo diupload — klik Simpan' : 'Gambar promo diupload — klik Simpan');
    } catch (e: any) {
      toast.error('Gagal upload: ' + (e?.message || 'coba tempel link URL'));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const addByUrl = () => {
    const url = newUrl.trim();
    if (!url) return;
    const type = detectCfdMediaType(url);
    setPromos((prev) => [
      ...prev,
      {
        type,
        url,
        title: newTitle.trim() || undefined,
        subtitle: newSubtitle.trim() || undefined,
        price_label: newPrice.trim() || undefined,
        badge: newBadge.trim() || undefined,
        duration: type === 'image' ? 6 : type === 'youtube' ? 30 : undefined,
      },
    ]);
    setNewUrl('');
    setNewTitle('');
    setNewSubtitle('');
    setNewPrice('');
  };

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= promos.length) return;
    setPromos((prev) => {
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const updateSlide = (idx: number, patch: Partial<CfdPromoItem>) => {
    setPromos((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const save = async () => {
    if (!branchId) return;
    setSaving(true);
    const { error } = await (supabase as any).from('pos_display_settings').upsert(
      {
        branch_id: branchId,
        cfd_layout: layout,
        cfd_promo_items: promos,
        cfd_welcome_title: welcomeTitle.trim() || null,
        cfd_welcome_subtitle: welcomeSubtitle.trim() || null,
        cfd_running_text: runningText.trim() || null,
        updated_at: new Date().toISOString(),
        updated_by: userId || null,
      },
      { onConflict: 'branch_id' }
    );
    setSaving(false);
    if (error) toast.error(error.message);
    else toast.success('Pengaturan Display Pelanggan disimpan — tablet akan update otomatis!');
  };

  return (
    <div className="space-y-6">
      {/* QR Pairing Section */}
      <div className="grid lg:grid-cols-[240px_1fr] gap-6 items-start">
        <div className="rounded-2xl border bg-white p-4 text-center shadow-sm">
          {displayUrl ? (
            <div className="mx-auto w-fit rounded-xl bg-white p-2">
              <QRCodeSVG value={displayUrl} size={184} level="M" />
            </div>
          ) : (
            <div className="mx-auto h-48 w-48 rounded-xl bg-muted animate-pulse" />
          )}
          <p className="text-xs text-muted-foreground mt-2 font-medium">
            Scan pakai kamera tablet Display Pelanggan
          </p>
        </div>

        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <MonitorSmartphone className="h-5 w-5 text-primary" />
            <h3 className="text-lg font-bold">Hubungkan Tablet Display Pelanggan (Tanpa Login)</h3>
          </div>
          <ol className="list-decimal pl-5 text-sm space-y-1 text-muted-foreground">
            <li>Siapkan tablet / HP / monitor sekunder menghadap pelanggan di meja kasir.</li>
            <li>
              Scan QR di samping, atau buka <b className="text-foreground">{shortHost}</b> lalu masukkan kode 6 digit di bawah.
            </li>
            <li>
              Tablet otomatis menampilkan <b>promo penuh</b> saat kasir standby, dan langsung menampilkan <b>rincian pesanan &amp; total secara real-time</b> begitu kasir input menu.
            </li>
          </ol>

          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-muted/60 p-4">
            <div className="flex-1 min-w-[160px]">
              <p className="text-[11px] uppercase font-bold tracking-wider text-muted-foreground">Kode Pairing Cabang</p>
              <p className="text-3xl font-black tracking-[0.3em] tabular-nums">{pairCode || '------'}</p>
            </div>
            <Button size="sm" variant="outline" onClick={() => loadCode(true)}>
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Buat Kode Baru
            </Button>
          </div>

          <div className="flex gap-2">
            <Input readOnly value={displayUrl} className="font-mono text-xs" />
            <Button
              variant="outline"
              onClick={() => {
                if (!displayUrl) return;
                navigator.clipboard.writeText(displayUrl);
                toast.success('Link Display Pelanggan disalin');
              }}
            >
              <Copy className="h-4 w-4" />
            </Button>
            <Button variant="default" onClick={() => displayUrl && window.open(displayUrl, '_blank')}>
              <ExternalLink className="h-4 w-4 mr-1.5" /> Buka Preview
            </Button>
          </div>
        </div>
      </div>

      {/* Layout Position */}
      <div className="border-t pt-5 space-y-3">
        <div>
          <h3 className="text-base font-bold">Posisi Area Promo &amp; Upselling</h3>
          <p className="text-xs text-muted-foreground">
            Pilih letak gambar/video promo saat kasir sedang menginput pesanan pelanggan.
          </p>
        </div>
        <div className="grid sm:grid-cols-3 gap-3">
          {LAYOUT_OPTIONS.map((opt) => {
            const active = layout === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLayout(opt.id)}
                className={cn(
                  'rounded-2xl border-2 p-3.5 text-left transition flex items-start gap-3',
                  active ? 'border-primary bg-primary/5 shadow-sm' : 'border-border hover:border-primary/40'
                )}
              >
                <div className={cn('h-10 w-10 rounded-xl flex items-center justify-center shrink-0', active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>
                  <opt.icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-sm">{opt.label}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">{opt.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Promo Slides / Video Manager */}
      <div className="border-t pt-5 space-y-4">
        <div>
          <h3 className="text-base font-bold">Slide Promo Menu &amp; Video Upselling</h3>
          <p className="text-xs text-muted-foreground">
            Upload foto menu promo / video MP4 atau tempel link YouTube. Slide akan berganti otomatis untuk mendorong upselling &amp; cross-selling.
          </p>
        </div>

        <div className="rounded-2xl border bg-muted/30 p-4 space-y-3">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Judul promo (mis. Kopi Aren + Croissant)" />
            <Input value={newSubtitle} onChange={(e) => setNewSubtitle(e.target.value)} placeholder="Deskripsi singkat (opsional)" />
            <Input value={newPrice} onChange={(e) => setNewPrice(e.target.value)} placeholder="Label harga (mis. Hanya Rp25.000)" />
            <Input value={newBadge} onChange={(e) => setNewBadge(e.target.value)} placeholder="Badge (mis. BEST SELLER)" />
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/*,video/mp4,video/webm"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadImage(f);
              }}
            />
            <Button type="button" variant="secondary" disabled={uploading} onClick={() => fileRef.current?.click()}>
              {uploading ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Upload className="h-4 w-4 mr-1.5" />}
              Upload Gambar / Video
            </Button>
            <Input
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addByUrl()}
              placeholder="Atau tempel URL gambar / MP4 / YouTube..."
              className="flex-1"
            />
            <Button type="button" onClick={addByUrl} disabled={!newUrl.trim()}>
              <Plus className="h-4 w-4 mr-1" /> Tambah Link
            </Button>
          </div>
        </div>

        {promos.length > 0 ? (
          <div className="space-y-2">
            {promos.map((p, i) => (
              <div key={`${p.url}-${i}`} className="flex flex-wrap items-center gap-3 rounded-xl border bg-background p-2.5">
                <div className="h-14 w-20 rounded-lg overflow-hidden bg-muted shrink-0 flex items-center justify-center">
                  {p.type === 'image' ? (
                    <img src={p.url} alt={p.title || 'Promo'} className="h-full w-full object-cover" />
                  ) : (
                    <Video className="h-6 w-6 text-primary" />
                  )}
                </div>
                <div className="flex-1 min-w-[200px] grid sm:grid-cols-3 gap-2">
                  <Input
                    value={p.title || ''}
                    onChange={(e) => updateSlide(i, { title: e.target.value })}
                    placeholder="Judul promo"
                    className="h-8 text-xs"
                  />
                  <Input
                    value={p.price_label || ''}
                    onChange={(e) => updateSlide(i, { price_label: e.target.value })}
                    placeholder="Label harga (Rp...)"
                    className="h-8 text-xs"
                  />
                  <div className="flex items-center gap-1.5">
                    <Input
                      value={p.badge || ''}
                      onChange={(e) => updateSlide(i, { badge: e.target.value })}
                      placeholder="Badge"
                      className="h-8 text-xs flex-1"
                    />
                    {p.type !== 'video' && (
                      <div className="flex items-center gap-1 text-xs shrink-0">
                        <Input
                          type="number"
                          min={3}
                          value={p.duration ?? 6}
                          onChange={(e) => updateSlide(i, { duration: Math.max(3, Number(e.target.value) || 6) })}
                          className="h-8 w-14 text-xs text-center"
                        />
                        <span className="text-muted-foreground">dtk</span>
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => move(i, -1)} disabled={i === 0}>
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => move(i, 1)} disabled={i === promos.length - 1}>
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => setPromos((prev) => prev.filter((_, j) => j !== i))}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground flex flex-col items-center gap-1.5">
            <ImageIcon className="h-6 w-6 opacity-40" />
            Belum ada slide promo khusus Display Pelanggan (akan otomatis memakai media Layar TV jika ada, atau tampilan sambutan brand).
          </div>
        )}
      </div>

      {/* Welcome & Running Text */}
      <div className="border-t pt-5 grid sm:grid-cols-2 gap-3">
        <div>
          <Label className="text-xs">Judul Sambutan (opsional)</Label>
          <Input value={welcomeTitle} onChange={(e) => setWelcomeTitle(e.target.value)} placeholder="Selamat Datang!" className="mt-1" />
        </div>
        <div>
          <Label className="text-xs">Subjudul Sambutan (opsional)</Label>
          <Input value={welcomeSubtitle} onChange={(e) => setWelcomeSubtitle(e.target.value)} placeholder="Pesanan Anda akan muncul otomatis di layar ini" className="mt-1" />
        </div>
        <div className="sm:col-span-2">
          <Label className="text-xs">Teks Promo Berjalan di Bawah Layar (opsional)</Label>
          <Input value={runningText} onChange={(e) => setRunningText(e.target.value)} placeholder="✨ Promo hari ini: Tambah Croissant cuma Rp15.000 • Daftar Member gratis & kumpulkan poin!" className="mt-1" />
        </div>
      </div>

      <div className="flex justify-end">
        <Button onClick={save} disabled={saving || !branchId} className="h-11 px-6">
          {saving ? 'Menyimpan...' : 'Simpan Pengaturan Display Pelanggan'}
        </Button>
      </div>
    </div>
  );
}

