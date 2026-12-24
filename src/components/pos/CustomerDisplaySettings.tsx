import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { QRCodeSVG } from 'qrcode.react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { publicOrigin } from '@/lib/table-qr';
import { normalizeImageUrl } from '@/lib/image-url';
import {
  CFD_DAY_OPTIONS,
  type CfdPromoItem,
  detectCfdMediaType,
  getCfdPromoStatus,
} from '@/lib/customer-display';
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  Clock,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Info,
  Loader2,
  MonitorSmartphone,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface Props {
  branchId: string | null;
  userId?: string | null;
}

const STATUS_BADGE: Record<'live' | 'scheduled' | 'expired' | 'off', { label: string; cls: string }> = {
  live: { label: 'Tayang Sekarang', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  scheduled: { label: 'Terjadwal', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  expired: { label: 'Periode Berakhir', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  off: { label: 'Nonaktif', cls: 'bg-rose-100 text-rose-700 border-rose-200' },
};

export function CustomerDisplaySettings({ branchId, userId }: Props) {
  const [pairCode, setPairCode] = useState('');
  const [promos, setPromos] = useState<CfdPromoItem[]>([]);
  const [welcomeTitle, setWelcomeTitle] = useState('');
  const [welcomeSubtitle, setWelcomeSubtitle] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newStartDate, setNewStartDate] = useState('');
  const [newEndDate, setNewEndDate] = useState('');
  const [newStartTime, setNewStartTime] = useState('');
  const [newEndTime, setNewEndTime] = useState('');
  const [defaultDuration, setDefaultDuration] = useState(5);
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
      .select('cfd_promo_items,cfd_welcome_title,cfd_welcome_subtitle')
      .eq('branch_id', branchId)
      .maybeSingle()
      .then(({ data }: any) => {
        if (!data) return;
        setPromos(Array.isArray(data.cfd_promo_items) ? data.cfd_promo_items : []);
        setWelcomeTitle(data.cfd_welcome_title || '');
        setWelcomeSubtitle(data.cfd_welcome_subtitle || '');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId]);

  const origin = publicOrigin();
  const displayUrl = pairCode ? `${origin}/display/${pairCode}` : '';
  const shortHost = `${origin.replace(/^https?:\/\//, '')}/display`;

  const buildNewItem = (type: CfdPromoItem['type'], url: string): CfdPromoItem => ({
    type,
    url,
    title: newTitle.trim() || undefined,
    price_label: newPrice.trim() || undefined,
    duration: type === 'image' ? defaultDuration : type === 'youtube' ? 30 : undefined,
    is_active: true,
    start_date: newStartDate || undefined,
    end_date: newEndDate || undefined,
    start_time: newStartTime || undefined,
    end_time: newEndTime || undefined,
    days: [],
  });

  const resetNewFields = () => {
    setNewUrl('');
    setNewTitle('');
    setNewPrice('');
    setNewStartDate('');
    setNewEndDate('');
    setNewStartTime('');
    setNewEndTime('');
  };

  const handleUploadMedia = async (file: File) => {
    if (!branchId) return;
    if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
      return toast.error('Pilih file gambar (JPG/PNG/WebP) atau video MP4');
    }
    if (file.size > 25 * 1024 * 1024) {
      return toast.error('Ukuran maksimal 25 MB');
    }
    setUploading(true);
    try {
      const ext = file.name.split('.').pop() || (file.type.startsWith('video/') ? 'mp4' : 'jpg');
      const path = `cfd-promo/${branchId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
      const { error } = await supabase.storage.from('promo-banners').upload(path, file, {
        cacheControl: '3600',
        upsert: false,
      });
      if (error) throw error;
      const { data: pub } = supabase.storage.from('promo-banners').getPublicUrl(path);
      const type = file.type.startsWith('video/') ? 'video' : 'image';
      setPromos((prev) => [...prev, buildNewItem(type, pub.publicUrl)]);
      resetNewFields();
      toast.success(type === 'video' ? 'Video promo diupload — klik Simpan' : 'Banner promo diupload — klik Simpan');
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
    setPromos((prev) => [...prev, buildNewItem(type, url)]);
    resetNewFields();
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

  const toggleDay = (idx: number, dayId: number) => {
    const cur = promos[idx]?.days || [];
    const next = cur.includes(dayId) ? cur.filter((d) => d !== dayId) : [...cur, dayId];
    updateSlide(idx, { days: next });
  };

  const save = async () => {
    if (!branchId) return;
    setSaving(true);
    const { error } = await (supabase as any).from('pos_display_settings').upsert(
      {
        branch_id: branchId,
        cfd_layout: 'left',
        cfd_promo_items: promos,
        cfd_welcome_title: welcomeTitle.trim() || null,
        cfd_welcome_subtitle: welcomeSubtitle.trim() || null,
        updated_at: new Date().toISOString(),
        updated_by: userId || null,
      },
      { onConflict: 'branch_id' }
    );
    setSaving(false);
    if (error) toast.error(error.message);
    else toast.success('Pengaturan Display Pelanggan disimpan — tablet otomatis update!');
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
            <li>Siapkan tablet / monitor sekunder menghadap pelanggan di meja kasir.</li>
            <li>
              Scan QR di samping, atau buka <b className="text-foreground">{shortHost}</b> lalu masukkan kode 6 digit di bawah.
            </li>
            <li>
              Layar penuh menampilkan <b>banner promo terjadwal</b> bergaya Apple 3D di sebelah kiri, dan <b>rincian pesanan real-time</b> di sebelah kanan saat kasir input.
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

      {/* Promo Banners + Scheduling Manager */}
      <div className="border-t pt-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold">Banner Promo &amp; Jadwal Tayang (Kiri / Standby)</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Atur banner promo bergaya Apple 3D lengkap dengan periode tanggal, jam tayang, dan hari aktif (mis. Promo Pagi, Weekend, atau Promo Akhir Tahun).
            </p>
          </div>
        </div>

        {/* Recommended Ratio Info Banner + Global Slider Speed Control */}
        <div className="grid lg:grid-cols-[1fr_auto] gap-3">
          <div className="rounded-2xl border border-primary/20 bg-primary/[0.04] px-4 py-3 flex items-start gap-3 text-xs">
            <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold text-foreground">
                Rekomendasi Ukuran Banner Full-Page: <span className="text-primary">1920 × 1080 px</span> (16:9) atau <span className="text-primary">1440 × 1080 px</span> (4:3 Landscape)
              </p>
              <p className="text-muted-foreground">
                Format JPG, PNG, WebP, atau Video MP4 (maks. 25 MB). Jika jadwal tanggal/jam/hari dikosongkan, banner otomatis tayang <b>setiap hari 24 jam</b>.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border bg-muted/30 px-4 py-3 flex flex-wrap items-center gap-2 text-xs">
            <Clock className="h-4 w-4 text-primary shrink-0" />
            <span className="font-bold text-foreground">Kecepatan Slider:</span>
            <div className="flex items-center gap-1">
              {[3, 5, 8, 10, 15].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => {
                    setDefaultDuration(sec);
                    setPromos((prev) => prev.map((it) => (it.type === 'video' ? it : { ...it, duration: sec })));
                  }}
                  className={cn(
                    'rounded-full px-2.5 py-1 text-[11px] font-bold border transition',
                    defaultDuration === sec
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-background text-muted-foreground hover:bg-muted'
                  )}
                >
                  {sec} dtk
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <Input
                type="number"
                min={2}
                max={120}
                value={defaultDuration}
                onChange={(e) => {
                  const sec = Math.max(2, Math.min(120, Number(e.target.value) || 5));
                  setDefaultDuration(sec);
                  setPromos((prev) => prev.map((it) => (it.type === 'video' ? it : { ...it, duration: sec })));
                }}
                className="h-7 w-16 text-xs text-center bg-background"
              />
              <span className="text-muted-foreground">detik</span>
            </div>
          </div>
        </div>

        {/* Add New Banner Form */}
        <div className="rounded-2xl border bg-muted/30 p-4 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Tambah Banner Baru</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Judul promo (opsional)" />
            <Input value={newPrice} onChange={(e) => setNewPrice(e.target.value)} placeholder="Label harga (mis. Rp18.000)" />
            <div className="flex items-center gap-1.5">
              <Input type="date" value={newStartDate} onChange={(e) => setNewStartDate(e.target.value)} title="Tanggal mulai" className="text-xs" />
              <span className="text-xs text-muted-foreground">–</span>
              <Input type="date" value={newEndDate} onChange={(e) => setNewEndDate(e.target.value)} title="Tanggal selesai" className="text-xs" />
            </div>
            <div className="flex items-center gap-1.5">
              <Input type="time" value={newStartTime} onChange={(e) => setNewStartTime(e.target.value)} title="Jam mulai" className="text-xs" />
              <span className="text-xs text-muted-foreground">–</span>
              <Input type="time" value={newEndTime} onChange={(e) => setNewEndTime(e.target.value)} title="Jam selesai" className="text-xs" />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/*,video/mp4,video/webm"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadMedia(f);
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

        {/* Banner List with Per-Banner Schedule Controls */}
        {promos.length > 0 ? (
          <div className="space-y-3">
            {promos.map((p, i) => {
              const st = getCfdPromoStatus(p);
              const badge = STATUS_BADGE[st];
              const activeDays = p.days || [];
              return (
                <div key={`${p.url}-${i}`} className="rounded-2xl border bg-background p-3.5 space-y-3 shadow-sm">
                  <div className="flex flex-wrap items-start gap-3">
                    {/* Landscape preview */}
                    <div className="h-20 w-28 rounded-xl overflow-hidden bg-muted border shrink-0 flex items-center justify-center">
                      {p.type === 'image' ? (
                        <img src={normalizeImageUrl(p.url) || p.url} alt={p.title || `Banner ${i + 1}`} className="h-full w-full object-cover" />
                      ) : (
                        <Video className="h-6 w-6 text-primary" />
                      )}
                    </div>

                    <div className="flex-1 min-w-[220px] space-y-2.5">
                      {/* Header row: Banner # + Status + Active Toggle + Order/Delete */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm">Banner {i + 1}</span>
                          <span className={cn('rounded-full border px-2.5 py-0.5 text-[11px] font-semibold', badge.cls)}>
                            {badge.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <label className="flex items-center gap-1.5 text-xs text-muted-foreground mr-1 cursor-pointer">
                            <span>Aktif</span>
                            <Switch
                              checked={p.is_active !== false}
                              onCheckedChange={(v) => updateSlide(i, { is_active: v })}
                            />
                          </label>
                          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => move(i, -1)} disabled={i === 0} title="Naikkan">
                            <ArrowUp className="h-3.5 w-3.5" />
                          </Button>
                          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => move(i, 1)} disabled={i === promos.length - 1} title="Turunkan">
                            <ArrowDown className="h-3.5 w-3.5" />
                          </Button>
                          <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => setPromos((prev) => prev.filter((_, j) => j !== i))} title="Hapus">
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>

                      {/* Title, Price, Type, Duration */}
                      <div className="grid sm:grid-cols-4 gap-2">
                        <Input
                          value={p.title || ''}
                          onChange={(e) => updateSlide(i, { title: e.target.value })}
                          placeholder="Judul di kapsul bawah (opsional)"
                          className="h-8 text-xs"
                        />
                        <Input
                          value={p.price_label || ''}
                          onChange={(e) => updateSlide(i, { price_label: e.target.value })}
                          placeholder="Harga / tag (mis. Rp18rb)"
                          className="h-8 text-xs"
                        />
                        <select
                          value={p.type}
                          onChange={(e) => updateSlide(i, { type: e.target.value as CfdPromoItem['type'] })}
                          className="h-8 rounded-md border bg-background px-2 text-xs font-medium"
                        >
                          <option value="image">Gambar</option>
                          <option value="video">Video (MP4 / Drive)</option>
                          <option value="youtube">YouTube</option>
                        </select>
                        <div className="flex items-center gap-1.5 text-xs">
                          <span className="text-muted-foreground shrink-0">Durasi:</span>
                          <Input
                            type="number"
                            min={2}
                            max={120}
                            value={p.duration ?? defaultDuration}
                            onChange={(e) => updateSlide(i, { duration: Math.max(2, Math.min(120, Number(e.target.value) || 5)) })}
                            className="h-8 w-16 text-xs text-center"
                          />
                          <span className="text-muted-foreground">dtk</span>
                        </div>
                      </div>

                      {/* Schedule Row: Date Period + Time Window */}
                      <div className="grid sm:grid-cols-2 gap-2 pt-1">
                        <div className="flex items-center gap-1.5 rounded-xl bg-muted/40 px-2.5 py-1.5">
                          <Calendar className="h-3.5 w-3.5 text-primary shrink-0" />
                          <span className="text-[11px] font-semibold text-muted-foreground shrink-0">Periode:</span>
                          <Input
                            type="date"
                            value={p.start_date || ''}
                            onChange={(e) => updateSlide(i, { start_date: e.target.value || undefined })}
                            className="h-7 text-[11px] bg-background px-2"
                          />
                          <span className="text-xs text-muted-foreground">s/d</span>
                          <Input
                            type="date"
                            value={p.end_date || ''}
                            onChange={(e) => updateSlide(i, { end_date: e.target.value || undefined })}
                            className="h-7 text-[11px] bg-background px-2"
                          />
                        </div>

                        <div className="flex items-center gap-1.5 rounded-xl bg-muted/40 px-2.5 py-1.5">
                          <Clock className="h-3.5 w-3.5 text-primary shrink-0" />
                          <span className="text-[11px] font-semibold text-muted-foreground shrink-0">Jam:</span>
                          <Input
                            type="time"
                            value={p.start_time || ''}
                            onChange={(e) => updateSlide(i, { start_time: e.target.value || undefined })}
                            className="h-7 text-[11px] bg-background px-2"
                          />
                          <span className="text-xs text-muted-foreground">–</span>
                          <Input
                            type="time"
                            value={p.end_time || ''}
                            onChange={(e) => updateSlide(i, { end_time: e.target.value || undefined })}
                            className="h-7 text-[11px] bg-background px-2"
                          />
                        </div>
                      </div>

                      {/* Weekday Selector */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-muted-foreground mr-1">Hari tayang:</span>
                        <button
                          type="button"
                          onClick={() => updateSlide(i, { days: [] })}
                          className={cn(
                            'rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition',
                            activeDays.length === 0
                              ? 'bg-primary text-primary-foreground border-primary'
                              : 'bg-background text-muted-foreground hover:bg-muted'
                          )}
                        >
                          Semua Hari
                        </button>
                        {CFD_DAY_OPTIONS.map((d) => {
                          const on = activeDays.includes(d.id);
                          return (
                            <button
                              key={d.id}
                              type="button"
                              onClick={() => toggleDay(i, d.id)}
                              className={cn(
                                'rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition',
                                on
                                  ? 'bg-primary text-primary-foreground border-primary'
                                  : 'bg-background text-muted-foreground hover:bg-muted'
                              )}
                            >
                              {d.short}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground flex flex-col items-center gap-1.5">
            <ImageIcon className="h-6 w-6 opacity-40" />
            Belum ada banner promo. Upload banner ukuran <b>900 × 1200 px</b> (rasio 3:4) di atas agar tampil besar di Display Pelanggan.
          </div>
        )}
      </div>

      {/* Optional Standby Welcome Fallback */}
      <div className="border-t pt-5 grid sm:grid-cols-2 gap-3">
        <div>
          <Label className="text-xs">Judul Sambutan (saat belum ada banner aktif)</Label>
          <Input value={welcomeTitle} onChange={(e) => setWelcomeTitle(e.target.value)} placeholder="Selamat Datang!" className="mt-1" />
        </div>
        <div>
          <Label className="text-xs">Subjudul Sambutan (opsional)</Label>
          <Input value={welcomeSubtitle} onChange={(e) => setWelcomeSubtitle(e.target.value)} placeholder="Silakan pesan menu favorit Anda" className="mt-1" />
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
