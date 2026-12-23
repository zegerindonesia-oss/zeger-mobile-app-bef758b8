import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import {
  type CfdDisplayPayload,
  type CfdLayout,
  type CfdLiveState,
  type CfdPromoItem,
  cfdChannelName,
} from '@/lib/customer-display';
import { modeLabel } from '@/lib/pos-order-modes';
import { youtubeId } from '@/lib/tv-media';
import {
  CheckCircle2,
  Gift,
  Maximize,
  Minimize,
  ShoppingBag,
  Sparkles,
  UserCheck,
  Wifi,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const fmtRp = (n: number) => `Rp${Math.round(n).toLocaleString('id-ID')}`;

const AutoPromoVideo = ({ src, loop, onEnded }: { src: string; loop?: boolean; onEnded?: () => void }) => {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.muted = true;
    v.defaultMuted = true;
    v.play().catch(() => undefined);
  }, [src]);
  return (
    <video
      ref={ref}
      src={src}
      className="h-full w-full object-cover"
      autoPlay
      muted
      playsInline
      loop={loop}
      onEnded={onEnded}
      onError={onEnded}
    />
  );
};

function PromoShowcase({
  items,
  tenantName,
  branchName,
  welcomeTitle,
  welcomeSubtitle,
  compact = false,
}: {
  items: CfdPromoItem[];
  tenantName: string;
  branchName: string;
  welcomeTitle?: string | null;
  welcomeSubtitle?: string | null;
  compact?: boolean;
}) {
  const [idx, setIdx] = useState(0);
  const next = useCallback(() => setIdx((i) => (i + 1) % Math.max(items.length, 1)), [items.length]);

  useEffect(() => {
    setIdx(0);
  }, [items.length]);

  const cur = items[idx % Math.max(items.length, 1)];

  useEffect(() => {
    if (!cur || items.length < 2) return;
    if (cur.type === 'video') return;
    const sec = Math.max(3, Number(cur.duration || (cur.type === 'image' ? 6 : 30)));
    const t = setTimeout(next, sec * 1000);
    return () => clearTimeout(t);
  }, [cur, items.length, next]);

  if (!cur) {
    return (
      <div className="relative h-full w-full overflow-hidden bg-gradient-to-br from-[#8B0018] via-[#B91C1C] to-[#450A0A] text-white flex flex-col items-center justify-center p-8 text-center">
        <div className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-amber-400/15 blur-3xl" />
        <div className="relative z-10 max-w-xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/15 backdrop-blur-md px-4 py-1.5 text-xs font-bold tracking-widest uppercase border border-white/20">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" /> {branchName || 'Outlet'}
          </div>
          <h1 className={cn('font-black tracking-tight leading-none', compact ? 'text-3xl md:text-4xl' : 'text-5xl md:text-7xl')}>
            {welcomeTitle || tenantName || 'Selamat Datang'}
          </h1>
          <p className={cn('text-white/80 font-medium', compact ? 'text-sm md:text-base' : 'text-lg md:text-2xl')}>
            {welcomeSubtitle || 'Silakan pesan menu favorit Anda — rincian pesanan tampil otomatis di layar ini.'}
          </p>
        </div>
      </div>
    );
  }

  const yt = cur.type === 'youtube' ? youtubeId(cur.url) : null;
  const key = `${idx}-${cur.url}`;

  return (
    <div className="relative h-full w-full overflow-hidden bg-neutral-950 select-none">
      {cur.type === 'image' && (
        <img
          key={key}
          src={cur.url}
          alt={cur.title || 'Promo'}
          className="h-full w-full object-cover animate-[cfdKenBurns_12s_ease-in-out_infinite_alternate]"
        />
      )}
      {cur.type === 'video' && (
        <AutoPromoVideo key={key} src={cur.url} loop={items.length < 2} onEnded={items.length < 2 ? undefined : next} />
      )}
      {cur.type === 'youtube' && yt && (
        <iframe
          key={key}
          className="h-full w-full pointer-events-none scale-[1.06]"
          src={`https://www.youtube.com/embed/${yt}?autoplay=1&mute=1&loop=1&playlist=${yt}&controls=0&modestbranding=1&rel=0`}
          allow="autoplay; encrypted-media"
          title={cur.title || 'Promo Video'}
        />
      )}

      {/* Subtle cinema gradient for crisp legibility */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-black/35" />

      {/* Top badge */}
      {cur.badge && (
        <div className="absolute top-4 left-4 z-10 inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-xs font-extrabold tracking-wider uppercase text-primary-foreground shadow-lg">
          <Sparkles className="h-3.5 w-3.5" /> {cur.badge}
        </div>
      )}

      {/* Bottom caption / upsell card */}
      {(cur.title || cur.subtitle || cur.price_label) && (
        <div className={cn('absolute inset-x-4 bottom-4 z-10 flex items-end justify-between gap-4', compact && 'bottom-3 inset-x-3')}>
          <div className="min-w-0">
            {cur.title && (
              <h2 className={cn('font-black text-white drop-shadow-md leading-tight', compact ? 'text-xl md:text-2xl' : 'text-3xl md:text-5xl')}>
                {cur.title}
              </h2>
            )}
            {cur.subtitle && (
              <p className={cn('text-white/85 mt-1 drop-shadow', compact ? 'text-xs md:text-sm' : 'text-base md:text-xl')}>
                {cur.subtitle}
              </p>
            )}
          </div>
          {cur.price_label && (
            <div className={cn(
              'shrink-0 rounded-2xl bg-white text-neutral-950 font-black shadow-2xl border-2 border-white/60',
              compact ? 'px-3.5 py-1.5 text-sm md:text-base' : 'px-5 py-2.5 text-xl md:text-2xl'
            )}>
              {cur.price_label}
            </div>
          )}
        </div>
      )}

      {/* Slide indicator dots */}
      {items.length > 1 && (
        <div className="absolute top-4 right-4 z-10 flex items-center gap-1.5 rounded-full bg-black/40 backdrop-blur-md px-2.5 py-1.5">
          {items.map((_, i) => (
            <span
              key={i}
              className={cn(
                'h-1.5 rounded-full transition-all duration-300',
                i === idx % items.length ? 'w-5 bg-white' : 'w-1.5 bg-white/40'
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Customer-Facing Display (CFD / Display Pelanggan) — Square / Toast international standard.
 * Pairs login-free via QR (`/display/:code` or `/display?branch=<id>`).
 * Mirrors ONLY the live customer order & totals (never cashier operations) alongside rotating upsell promos.
 */
export default function POSCustomerDisplay() {
  const { userProfile } = useAuth();
  const [params] = useSearchParams();
  const { code: routeCode } = useParams();
  const [paired, setPaired] = useState<string | null>(params.get('branch'));
  const branchId = paired || localStorage.getItem('flow_cfd_branch') || userProfile?.branch_id || null;

  const [codeInput, setCodeInput] = useState('');
  const [pairErr, setPairErr] = useState('');
  const [config, setConfig] = useState<CfdDisplayPayload | null>(null);
  const [live, setLive] = useState<CfdLiveState | null>(null);
  const [connected, setConnected] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [now, setNow] = useState(new Date());
  const paidTimerRef = useRef<number | null>(null);
  const lastLiveTsRef = useRef<number>(0);

  const pairWith = useCallback(async (c: string) => {
    setPairErr('');
    const { data } = await (supabase as any).rpc('tv_pair', { _code: c });
    if (data) {
      setPaired(data);
      localStorage.setItem('flow_cfd_branch', data);
    } else {
      setPairErr('Kode salah. Cek kode di POS Kasir → Pengaturan → Display Pelanggan.');
    }
  }, []);

  useEffect(() => {
    if (routeCode) void pairWith(routeCode);
  }, [routeCode, pairWith]);

  useEffect(() => {
    if (paired) localStorage.setItem('flow_cfd_branch', paired);
  }, [paired]);

  const applyLiveState = useCallback((st: CfdLiveState | null) => {
    if (!st || !st.updated_at) return;
    const ts = new Date(st.updated_at).getTime();
    if (Number.isFinite(ts) && ts < lastLiveTsRef.current) return;
    if (Number.isFinite(ts)) lastLiveTsRef.current = ts;

    // Ignore stale paid screen older than 12s on initial load
    if (st.status === 'paid' && Date.now() - ts > 12000) {
      setLive({ ...st, status: 'idle', items: [], total: 0 });
      return;
    }

    setLive(st);
    if (paidTimerRef.current) {
      window.clearTimeout(paidTimerRef.current);
      paidTimerRef.current = null;
    }
    if (st.status === 'paid') {
      paidTimerRef.current = window.setTimeout(() => {
        setLive((cur) => (cur?.status === 'paid' ? { ...cur, status: 'idle', items: [], total: 0 } : cur));
      }, 7000);
    }
  }, []);

  const loadConfig = useCallback(async () => {
    if (!branchId) return;
    const { data } = await (supabase as any).rpc('get_customer_display', { _branch_id: branchId });
    if (!data) return;
    const payload = data as CfdDisplayPayload;
    setConfig(payload);
    if (payload.cfd_live_state && typeof payload.cfd_live_state === 'object' && 'status' in payload.cfd_live_state) {
      applyLiveState(payload.cfd_live_state);
    }
  }, [branchId, applyLiveState]);

  useEffect(() => {
    void loadConfig();
    const poll = window.setInterval(loadConfig, 8000);
    return () => window.clearInterval(poll);
  }, [loadConfig]);

  // Realtime instant cart mirroring (<100ms)
  useEffect(() => {
    if (!branchId) return;
    const channel = supabase
      .channel(cfdChannelName(branchId))
      .on('broadcast', { event: 'cart' }, ({ payload }) => {
        if (payload) applyLiveState(payload as CfdLiveState);
      })
      .subscribe((status) => {
        setConnected(status === 'SUBSCRIBED');
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [branchId, applyLiveState]);

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('fullscreenchange', onFs);
    };
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => undefined);
    } else {
      document.documentElement.requestFullscreen?.().catch(() => undefined);
    }
  };

  // Resolve promo slides (dedicated CFD promos -> fallback to TV media items -> fallback video)
  const promoSlides: CfdPromoItem[] = useMemo(() => {
    if (!config) return [];
    if (Array.isArray(config.cfd_promo_items) && config.cfd_promo_items.length > 0) {
      return config.cfd_promo_items;
    }
    if (Array.isArray(config.fallback_media_items) && config.fallback_media_items.length > 0) {
      return config.fallback_media_items
        .filter((m) => m.type === 'image' || m.type === 'video' || m.type === 'youtube')
        .map((m) => ({
          type: m.type === 'image' ? 'image' : m.type === 'video' ? 'video' : 'youtube',
          url: m.url,
          duration: m.duration || 8,
        }));
    }
    if (config.fallback_video_url) {
      return [{ type: youtubeId(config.fallback_video_url) ? 'youtube' : 'video', url: config.fallback_video_url }];
    }
    return [];
  }, [config]);

  if (!branchId) {
    const press = (d: string) => setCodeInput((v) => (d === '⌫' ? v.slice(0, -1) : (v + d).slice(0, 6)));
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary/10 via-background to-background p-6">
        <div className="w-full max-w-md rounded-[2rem] bg-card border shadow-2xl p-8 text-center space-y-5">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
            <ShoppingBag className="h-7 w-7" />
          </div>
          <div>
            <p className="text-2xl font-extrabold">Hubungkan Display Pelanggan</p>
            <p className="text-muted-foreground text-sm mt-1">
              Scan QR di POS Kasir → Pengaturan → Display Pelanggan, atau masukkan 6 digit kode cabang.
            </p>
          </div>
          <input
            autoFocus
            inputMode="numeric"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
            onKeyDown={(e) => e.key === 'Enter' && codeInput.length === 6 && pairWith(codeInput)}
            className="w-full text-center text-5xl font-black tracking-[0.4em] rounded-2xl border-2 bg-background py-4 focus:outline-none focus:ring-4 focus:ring-primary/30"
            placeholder="••••••"
          />
          <div className="grid grid-cols-3 gap-3">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK'].map((d) => (
              <button
                key={d}
                onClick={() => (d === 'OK' ? codeInput.length === 6 && pairWith(codeInput) : press(d))}
                className={cn(
                  'h-16 rounded-2xl text-2xl font-bold transition focus:outline-none focus:ring-4 focus:ring-primary/40',
                  d === 'OK' ? 'bg-primary text-primary-foreground' : 'bg-muted hover:bg-muted/70'
                )}
              >
                {d}
              </button>
            ))}
          </div>
          {pairErr && <p className="text-destructive text-sm font-medium">{pairErr}</p>}
        </div>
      </div>
    );
  }

  const layout: CfdLayout = config?.cfd_layout || 'left';
  const tenantName = config?.tenant_name || 'Flow F&B';
  const branchName = config?.branch_name || '';
  const runningText = config?.cfd_running_text || '';
  const items = live?.items || [];
  const isPaid = live?.status === 'paid';
  const isOrdering = !isPaid && items.length > 0;
  const timeStr = now.toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' });

  const orderPanel = (
    <section className="h-full min-h-0 flex flex-col bg-card/95 backdrop-blur-xl border border-border/70 rounded-[1.75rem] shadow-2xl overflow-hidden">
      {/* Header */}
      <div className="shrink-0 px-6 py-4 border-b border-border/60 bg-gradient-to-r from-primary/5 via-background to-background flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 rounded-xl bg-primary text-primary-foreground items-center justify-center shadow-sm">
              <ShoppingBag className="h-4 w-4" />
            </span>
            <h2 className="text-lg md:text-xl font-black tracking-tight truncate">Pesanan Anda</h2>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5 truncate">
            {tenantName}{branchName ? ` · ${branchName}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {live?.order_type && (
            <span className="rounded-full bg-primary/10 text-primary px-3 py-1 text-xs font-bold">
              {modeLabel(live.order_type)}{live.table_number ? ` · Meja ${live.table_number}` : ''}
            </span>
          )}
          <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-bold tabular-nums">
            {items.reduce((s, i) => s + i.qty, 0)} item
          </span>
        </div>
      </div>

      {/* Member banner */}
      {(live?.member_name || live?.customer_name) && (
        <div className="shrink-0 mx-5 mt-3 rounded-2xl bg-primary/8 border border-primary/20 px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <UserCheck className="h-4 w-4 text-primary shrink-0" />
            <span className="text-sm font-bold truncate">
              Halo, {live.member_name || live.customer_name}
            </span>
          </div>
          {live.member_points != null && (
            <span className="shrink-0 rounded-full bg-primary text-primary-foreground px-2.5 py-0.5 text-xs font-extrabold tabular-nums">
              {live.member_points.toLocaleString('id-ID')} poin
            </span>
          )}
        </div>
      )}

      {/* Items list */}
      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-3 space-y-2.5">
        {items.map((it, idx) => (
          <div
            key={it.line_id || `${it.product_name}-${idx}`}
            className={cn(
              'rounded-2xl border px-4 py-3 flex items-start justify-between gap-3 transition-all',
              idx === items.length - 1
                ? 'border-primary/40 bg-primary/[0.04] shadow-sm'
                : 'border-border/60 bg-background/80'
            )}
          >
            <div className="flex items-start gap-3 min-w-0">
              <span className="h-8 min-w-8 px-2 rounded-xl bg-primary text-primary-foreground font-black text-sm flex items-center justify-center tabular-nums shrink-0">
                {it.qty}×
              </span>
              <div className="min-w-0">
                <p className="font-bold text-base md:text-lg leading-snug text-foreground">{it.product_name}</p>
                {it.modifiers && it.modifiers.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {it.modifiers.map((m) => (
                      <span key={m} className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                        {m}
                      </span>
                    ))}
                  </div>
                )}
                {it.notes && <p className="text-xs text-muted-foreground mt-0.5 italic">{it.notes}</p>}
                {it.discount_item > 0 && (
                  <p className="text-xs font-semibold text-emerald-600 mt-0.5">
                    Hemat {fmtRp(it.discount_item * it.qty)}
                  </p>
                )}
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="font-extrabold text-base md:text-lg tabular-nums">{fmtRp(it.subtotal)}</p>
              {it.qty > 1 && (
                <p className="text-[11px] text-muted-foreground tabular-nums">@{fmtRp(it.price)}</p>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Totals footer */}
      <div className="shrink-0 border-t border-border/70 bg-muted/40 px-6 py-4 space-y-2">
        <div className="flex justify-between text-sm text-muted-foreground">
          <span>Subtotal</span>
          <span className="font-semibold tabular-nums">{fmtRp(live?.subtotal || 0)}</span>
        </div>
        {(live?.discount || 0) > 0 && (
          <div className="flex justify-between text-sm font-semibold text-emerald-600">
            <span className="flex items-center gap-1.5">
              <Gift className="h-4 w-4" />
              {live?.redemption_name ? `Tukar Poin (${live.redemption_name})` : 'Diskon / Promo'}
            </span>
            <span className="tabular-nums">-{fmtRp(live?.discount || 0)}</span>
          </div>
        )}
        {(live?.service_charge || 0) > 0 && (
          <div className="flex justify-between text-sm text-muted-foreground">
            <span>Service</span>
            <span className="tabular-nums">{fmtRp(live?.service_charge || 0)}</span>
          </div>
        )}
        {(live?.tax || 0) > 0 && (
          <div className="flex justify-between text-sm text-muted-foreground">
            <span>Pajak</span>
            <span className="tabular-nums">{fmtRp(live?.tax || 0)}</span>
          </div>
        )}
        <div className="pt-2.5 mt-1 border-t border-border flex items-baseline justify-between gap-3">
          <span className="text-base md:text-lg font-extrabold uppercase tracking-wide text-muted-foreground">
            {live?.status === 'paying' ? 'Silakan Bayar' : 'Total Bayar'}
          </span>
          <span className="text-4xl md:text-5xl font-black tracking-tight text-primary tabular-nums">
            {fmtRp(live?.total || 0)}
          </span>
        </div>
      </div>
    </section>
  );

  return (
    <div className="h-[100dvh] w-screen overflow-hidden bg-neutral-950 text-foreground flex flex-col select-none">
      <style>{`
        @keyframes cfdKenBurns {
          0% { transform: scale(1); }
          100% { transform: scale(1.08); }
        }
      `}</style>

      {/* Top subtle floating status bar */}
      <div className="shrink-0 h-11 px-4 bg-neutral-950 text-white/90 flex items-center justify-between border-b border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className={cn('h-2 w-2 rounded-full', connected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400')} />
          <span className="text-sm font-black tracking-wide truncate">{tenantName}</span>
          {branchName && <span className="text-xs text-white/60 truncate hidden sm:inline">· {branchName}</span>}
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="text-xs text-white/60 hidden md:inline-flex items-center gap-1">
            <Wifi className="h-3.5 w-3.5" /> {connected ? 'Live Mirror Aktif' : 'Menghubungkan...'}
          </span>
          <span className="text-sm font-bold tabular-nums">{timeStr}</span>
          <button
            onClick={toggleFullscreen}
            className="h-7 w-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition"
            title={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
          >
            {isFullscreen ? <Minimize className="h-3.5 w-3.5" /> : <Maximize className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 min-h-0 relative">
        {isPaid ? (
          /* Celebratory Payment Complete Screen */
          <div className="h-full w-full flex items-center justify-center bg-gradient-to-br from-emerald-950 via-neutral-950 to-neutral-950 p-6 text-white">
            <div className="max-w-lg w-full rounded-[2rem] bg-white/10 backdrop-blur-xl border border-white/15 p-8 md:p-10 text-center space-y-5 shadow-2xl">
              <div className="mx-auto h-20 w-20 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center">
                <CheckCircle2 className="h-11 w-11 text-emerald-400" />
              </div>
              <div>
                <h1 className="text-3xl md:text-4xl font-black tracking-tight">Terima Kasih!</h1>
                <p className="text-white/75 mt-1">Pembayaran berhasil diproses</p>
              </div>
              <div className="rounded-2xl bg-black/30 p-5 space-y-2">
                <div className="flex justify-between text-sm text-white/70">
                  <span>Total Dibayar</span>
                  <span className="font-bold text-white tabular-nums">{fmtRp(live?.total || 0)}</span>
                </div>
                {live?.payment_method && (
                  <div className="flex justify-between text-sm text-white/70">
                    <span>Metode</span>
                    <span className="font-bold text-white uppercase">{live.payment_method}</span>
                  </div>
                )}
                {(live?.change_amount || 0) > 0 && (
                  <div className="flex justify-between text-lg font-black text-emerald-400 pt-2 border-t border-white/10">
                    <span>Kembalian</span>
                    <span className="tabular-nums">{fmtRp(live?.change_amount || 0)}</span>
                  </div>
                )}
              </div>
              {live?.queue_number && (
                <div className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2 text-sm font-black">
                  Nomor Antrean #{String(live.queue_number).padStart(3, '0')}
                </div>
              )}
            </div>
          </div>
        ) : !isOrdering ? (
          /* Idle Full-Screen Promo Showcase */
          <PromoShowcase
            items={promoSlides}
            tenantName={tenantName}
            branchName={branchName}
            welcomeTitle={config?.cfd_welcome_title}
            welcomeSubtitle={config?.cfd_welcome_subtitle}
          />
        ) : layout === 'top' ? (
          /* Top Promo + Bottom Live Order (Portrait / Stacked) */
          <div className="h-full p-3 flex flex-col gap-3 bg-muted/40">
            <div className="h-[36%] min-h-[180px] rounded-[1.75rem] overflow-hidden shadow-xl">
              <PromoShowcase
                items={promoSlides}
                tenantName={tenantName}
                branchName={branchName}
                welcomeTitle={config?.cfd_welcome_title}
                welcomeSubtitle={config?.cfd_welcome_subtitle}
                compact
              />
            </div>
            <div className="flex-1 min-h-0">{orderPanel}</div>
          </div>
        ) : (
          /* Split-Screen: Promo Left or Promo Right (Square / Toast Standard) */
          <div
            className={cn(
              'h-full p-3 grid gap-3 bg-muted/40',
              layout === 'left' ? 'grid-cols-1 md:grid-cols-[1.15fr_1fr]' : 'grid-cols-1 md:grid-cols-[1fr_1.15fr]'
            )}
          >
            {layout === 'left' ? (
              <>
                <div className="min-h-0 rounded-[1.75rem] overflow-hidden shadow-xl hidden md:block">
                  <PromoShowcase
                    items={promoSlides}
                    tenantName={tenantName}
                    branchName={branchName}
                    welcomeTitle={config?.cfd_welcome_title}
                    welcomeSubtitle={config?.cfd_welcome_subtitle}
                    compact
                  />
                </div>
                <div className="min-h-0">{orderPanel}</div>
              </>
            ) : (
              <>
                <div className="min-h-0">{orderPanel}</div>
                <div className="min-h-0 rounded-[1.75rem] overflow-hidden shadow-xl hidden md:block">
                  <PromoShowcase
                    items={promoSlides}
                    tenantName={tenantName}
                    branchName={branchName}
                    welcomeTitle={config?.cfd_welcome_title}
                    welcomeSubtitle={config?.cfd_welcome_subtitle}
                    compact
                  />
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Bottom Running Promo Ticker */}
      {runningText && (
        <footer className="shrink-0 h-10 bg-primary text-primary-foreground flex items-center overflow-hidden px-4">
          <p className="tv-marquee whitespace-nowrap text-sm font-bold tracking-wide">{runningText}</p>
        </footer>
      )}
    </div>
  );
}

