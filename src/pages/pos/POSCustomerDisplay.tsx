import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import {
  type CfdCartItem,
  type CfdDisplayPayload,
  type CfdLiveState,
  type CfdPromoItem,
  cfdChannelName,
} from '@/lib/customer-display';
import { modeLabel } from '@/lib/pos-order-modes';
import { youtubeId } from '@/lib/tv-media';
import {
  CheckCircle2,
  Coffee,
  Gift,
  Maximize,
  Minimize,
  ShoppingBag,
  Sparkles,
  Star,
  UserCheck,
  Wifi,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const fmtRp = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`;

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

function PromoSlideMedia({ item, active, single, onEnded }: { item: CfdPromoItem; active: boolean; single: boolean; onEnded?: () => void }) {
  const yt = item.type === 'youtube' ? youtubeId(item.url) : null;
  if (item.type === 'image') {
    return (
      <img
        src={item.url}
        alt={item.title || 'Promo'}
        className={cn(
          'h-full w-full object-cover transition-transform duration-[7000ms] ease-out',
          active ? 'scale-[1.06]' : 'scale-100'
        )}
      />
    );
  }
  if (item.type === 'video') {
    return active ? (
      <AutoPromoVideo src={item.url} loop={single} onEnded={single ? undefined : onEnded} />
    ) : (
      <video src={item.url} muted playsInline className="h-full w-full object-cover" />
    );
  }
  if (item.type === 'youtube' && yt) {
    return active ? (
      <iframe
        className="h-full w-full pointer-events-none scale-[1.06]"
        src={`https://www.youtube.com/embed/${yt}?autoplay=1&mute=1&loop=1&playlist=${yt}&controls=0&modestbranding=1&rel=0`}
        allow="autoplay; encrypted-media"
        title={item.title || 'Promo Video'}
      />
    ) : (
      <img
        src={`https://img.youtube.com/vi/${yt}/hqdefault.jpg`}
        alt={item.title || 'Promo'}
        className="h-full w-full object-cover"
      />
    );
  }
  return <div className="h-full w-full bg-gradient-to-br from-primary/90 to-rose-700" />;
}

/**
 * Standby Mode: Apple 3D CoverFlow / Spatial Studio Promo Slider on clean light canvas.
 */
function Apple3DPromoSlider({
  items,
  tenantName,
  branchName,
  welcomeTitle,
  welcomeSubtitle,
}: {
  items: CfdPromoItem[];
  tenantName: string;
  branchName: string;
  welcomeTitle?: string | null;
  welcomeSubtitle?: string | null;
}) {
  const [idx, setIdx] = useState(0);
  const total = items.length;
  const next = useCallback(() => setIdx((i) => (i + 1) % Math.max(total, 1)), [total]);

  useEffect(() => {
    setIdx(0);
  }, [total]);

  const cur = items[idx % Math.max(total, 1)];
  useEffect(() => {
    if (!cur || total < 2) return;
    if (cur.type === 'video') return;
    const sec = Math.max(4, Number(cur.duration || (cur.type === 'image' ? 6 : 30)));
    const t = window.setTimeout(next, sec * 1000);
    return () => window.clearTimeout(t);
  }, [cur, total, next]);

  if (total === 0) {
    return (
      <div className="relative h-full w-full flex items-center justify-center p-6 md:p-10 overflow-hidden">
        {/* Soft Apple studio ambient glow */}
        <div className="pointer-events-none absolute -top-24 left-1/4 h-96 w-96 rounded-full bg-primary/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-1/4 h-96 w-96 rounded-full bg-rose-300/20 blur-3xl" />

        <div
          className="relative w-full max-w-3xl rounded-[2.5rem] bg-white border border-white/80 p-10 md:p-14 text-center space-y-6"
          style={{
            boxShadow:
              '0 32px 80px -20px rgba(15, 23, 42, 0.14), 0 10px 28px -10px rgba(217, 30, 42, 0.12), inset 0 1px 0 rgba(255,255,255,0.9)',
          }}
        >
          <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 text-primary px-4 py-1.5 text-xs font-extrabold tracking-widest uppercase">
            <Sparkles className="h-3.5 w-3.5" /> {branchName || 'Selamat Datang'}
          </div>
          <h1 className="text-4xl md:text-6xl font-black tracking-tight text-slate-900 leading-[1.05]">
            {welcomeTitle || tenantName}
          </h1>
          <p className="text-base md:text-xl text-slate-500 max-w-xl mx-auto font-medium">
            {welcomeSubtitle || 'Silakan pesan menu favorit Anda — tampilan pesanan & total akan muncul otomatis di layar ini.'}
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-2xl bg-slate-50 border border-slate-100 px-4 py-2.5 text-xs font-bold text-slate-700 shadow-sm">
              <Coffee className="h-4 w-4 text-primary" /> Freshly Made to Order
            </span>
            <span className="inline-flex items-center gap-2 rounded-2xl bg-primary/5 border border-primary/15 px-4 py-2.5 text-xs font-bold text-primary shadow-sm">
              <Star className="h-4 w-4 fill-primary text-primary" /> Kumpulkan Poin Member
            </span>
          </div>
        </div>
      </div>
    );
  }

  const prevIdx = (idx - 1 + total) % total;
  const nextIdx = (idx + 1) % total;

  return (
    <div className="relative h-full w-full flex flex-col items-center justify-center px-4 py-5 md:px-10 md:py-7 overflow-hidden">
      {/* Studio light ambient glow */}
      <div className="pointer-events-none absolute -top-28 left-1/3 h-96 w-96 rounded-full bg-primary/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 right-1/4 h-80 w-80 rounded-full bg-rose-200/30 blur-3xl" />

      {/* 3D Perspective Stage */}
      <div
        className="relative w-full max-w-6xl flex-1 min-h-0 flex items-center justify-center"
        style={{ perspective: '1600px' }}
      >
        {/* Left peeking 3D card */}
        {total > 1 && (
          <div
            onClick={() => setIdx(prevIdx)}
            className="hidden md:block absolute left-2 lg:left-6 w-[38%] h-[76%] rounded-[2rem] overflow-hidden border-[5px] border-white bg-white cursor-pointer transition-all duration-700 ease-out opacity-70 hover:opacity-85"
            style={{
              transform: 'translateX(-6%) rotateY(22deg) scale(0.86)',
              boxShadow: '0 26px 60px -18px rgba(15, 23, 42, 0.18)',
              zIndex: 5,
            }}
          >
            <PromoSlideMedia item={items[prevIdx]} active={false} single={false} />
            <div className="absolute inset-0 bg-white/15 backdrop-blur-[1px]" />
          </div>
        )}

        {/* Right peeking 3D card */}
        {total > 2 && (
          <div
            onClick={() => setIdx(nextIdx)}
            className="hidden md:block absolute right-2 lg:right-6 w-[38%] h-[76%] rounded-[2rem] overflow-hidden border-[5px] border-white bg-white cursor-pointer transition-all duration-700 ease-out opacity-70 hover:opacity-85"
            style={{
              transform: 'translateX(6%) rotateY(-22deg) scale(0.86)',
              boxShadow: '0 26px 60px -18px rgba(15, 23, 42, 0.18)',
              zIndex: 5,
            }}
          >
            <PromoSlideMedia item={items[nextIdx]} active={false} single={false} />
            <div className="absolute inset-0 bg-white/15 backdrop-blur-[1px]" />
          </div>
        )}

        {/* Center Hero 3D Card */}
        <div
          key={`${idx}-${cur.url}`}
          className="relative w-full md:w-[70%] lg:w-[66%] h-[92%] rounded-[2.25rem] overflow-hidden border-[6px] border-white bg-white transition-all duration-700 ease-out animate-[cfdCardEnter_520ms_cubic-bezier(0.22,1,0.36,1)]"
          style={{
            boxShadow:
              '0 38px 90px -20px rgba(15, 23, 42, 0.25), 0 12px 32px -12px rgba(217, 30, 42, 0.18)',
            zIndex: 20,
          }}
        >
          <PromoSlideMedia item={cur} active single={total < 2} onEnded={next} />

          {/* Subtle bottom cinema gradient only when caption exists */}
          {(cur.title || cur.subtitle || cur.price_label) && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
          )}

          {/* Top Floating Badge */}
          {cur.badge && (
            <div className="absolute top-5 left-5 z-10 inline-flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-4 py-1.5 text-xs font-extrabold tracking-wider uppercase shadow-lg shadow-primary/30">
              <Sparkles className="h-3.5 w-3.5" /> {cur.badge}
            </div>
          )}

          {/* Bottom Floating Caption + Price Pill */}
          {(cur.title || cur.subtitle || cur.price_label) && (
            <div className="absolute inset-x-6 bottom-6 z-10 flex items-end justify-between gap-4">
              <div className="min-w-0">
                {cur.title && (
                  <h2 className="text-2xl md:text-4xl font-black text-white drop-shadow-md leading-tight">
                    {cur.title}
                  </h2>
                )}
                {cur.subtitle && (
                  <p className="text-sm md:text-lg text-white/90 mt-1 drop-shadow">
                    {cur.subtitle}
                  </p>
                )}
              </div>
              {cur.price_label && (
                <div className="shrink-0 rounded-2xl bg-white text-slate-950 font-black px-5 py-2.5 text-lg md:text-2xl shadow-2xl">
                  {cur.price_label}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Apple-style Floating Pill Pagination */}
      {total > 1 && (
        <div className="shrink-0 mt-4 flex items-center gap-2 rounded-full bg-white/90 backdrop-blur-md border border-slate-200/80 px-3.5 py-2 shadow-md">
          {items.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setIdx(i)}
              aria-label={`Slide ${i + 1}`}
              className={cn(
                'h-2 rounded-full transition-all duration-300',
                i === idx % total ? 'w-7 bg-primary' : 'w-2 bg-slate-300 hover:bg-slate-400'
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Left Panel during Ordering:
 * Fanned / Stacked 3D Menu Photo Cards (Polaroid-style rounded white borders + deep shadow)
 * matching the user's reference image #1, plus a compact rotating upsell strip at the bottom.
 */
function StackedMenuCards({
  items,
  promos,
}: {
  items: CfdCartItem[];
  promos: CfdPromoItem[];
}) {
  // Show up to 4 cards in the fanned stack; newest ordered item sits on top in front
  const visible = useMemo(() => {
    const slice = items.slice(-4);
    return slice;
  }, [items]);

  const featured = visible[visible.length - 1];
  const [promoIdx, setPromoIdx] = useState(0);
  useEffect(() => {
    if (promos.length < 2) return;
    const t = window.setInterval(() => setPromoIdx((i) => (i + 1) % promos.length), 6000);
    return () => window.clearInterval(t);
  }, [promos.length]);
  const activePromo = promos[promoIdx % Math.max(promos.length, 1)];

  // Fan geometry: back cards peek out left & right just like reference image #1
  const getCardStyle = (indexInVisible: number, count: number): React.CSSProperties => {
    if (count === 1) {
      return {
        transform: 'translate(0px, 0px) rotate(0deg) scale(1)',
        zIndex: 30,
      };
    }
    const fromFront = count - 1 - indexInVisible; // 0 = front hero, 1 = left back, 2 = right back, 3 = far left
    if (fromFront === 0) {
      return {
        transform: 'translate(0px, 14px) rotate(0deg) scale(1)',
        zIndex: 30,
      };
    }
    if (fromFront === 1) {
      return {
        transform: 'translate(-56px, -14px) rotate(-10deg) scale(0.92)',
        zIndex: 20,
      };
    }
    if (fromFront === 2) {
      return {
        transform: 'translate(58px, -8px) rotate(9deg) scale(0.90)',
        zIndex: 15,
      };
    }
    return {
      transform: 'translate(-22px, -28px) rotate(-4deg) scale(0.84)',
      zIndex: 10,
    };
  };

  return (
    <div className="h-full min-h-0 flex flex-col justify-between gap-4 p-4 md:p-6">
      {/* Stacked 3D Cards Stage */}
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center relative">
        {/* Soft crimson studio aura behind stack */}
        <div className="pointer-events-none absolute h-64 w-64 rounded-full bg-primary/10 blur-3xl" />

        <div className="relative w-[240px] h-[300px] sm:w-[270px] sm:h-[340px] lg:w-[310px] lg:h-[380px] flex items-center justify-center">
          {visible.map((it, idx) => {
            const isFront = idx === visible.length - 1;
            return (
              <div
                key={it.line_id || `${it.product_name}-${idx}`}
                style={{
                  ...getCardStyle(idx, visible.length),
                  boxShadow: isFront
                    ? '0 28px 60px -15px rgba(15, 23, 42, 0.24), 0 8px 24px -8px rgba(217, 30, 42, 0.16)'
                    : '0 18px 40px -14px rgba(15, 23, 42, 0.18)',
                }}
                className={cn(
                  'absolute inset-0 rounded-[30px] border-[6px] border-white bg-white overflow-hidden transition-all duration-500 ease-out',
                  isFront && 'animate-[cfdStackPop_420ms_cubic-bezier(0.22,1,0.36,1)]'
                )}
              >
                {it.image_url ? (
                  <img
                    src={it.image_url}
                    alt={it.product_name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="h-full w-full bg-gradient-to-br from-rose-50 via-white to-red-50 flex flex-col items-center justify-center p-6 text-center">
                    <div className="h-20 w-20 rounded-3xl bg-primary/10 text-primary flex items-center justify-center mb-3 shadow-inner">
                      <Coffee className="h-10 w-10" />
                    </div>
                    <p className="font-extrabold text-slate-800 text-lg leading-snug line-clamp-3">
                      {it.product_name}
                    </p>
                  </div>
                )}

                {/* Subtle glass bottom caption on the front card */}
                {isFront && (
                  <>
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />
                    <div className="absolute top-3.5 right-3.5 rounded-full bg-primary text-primary-foreground px-3 py-1 text-xs font-black shadow-lg tabular-nums">
                      {it.qty}×
                    </div>
                    <div className="absolute inset-x-4 bottom-4 text-white">
                      <p className="font-black text-lg md:text-xl leading-tight drop-shadow line-clamp-2">
                        {it.product_name}
                      </p>
                      {it.modifiers && it.modifiers.length > 0 && (
                        <p className="text-xs text-white/85 mt-0.5 truncate">
                          {it.modifiers.join(' · ')}
                        </p>
                      )}
                      <p className="text-sm font-extrabold text-white mt-1 tabular-nums">
                        {fmtRp(it.subtotal)}
                      </p>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>

        {/* Item counter pill under stack */}
        {items.length > 1 && (
          <div className="mt-7 inline-flex items-center gap-2 rounded-full bg-white border border-slate-200/80 px-4 py-1.5 text-xs font-bold text-slate-600 shadow-sm">
            <span className="h-2 w-2 rounded-full bg-primary" />
            {items.length} menu dipilih · total {items.reduce((s, i) => s + i.qty, 0)} item
          </div>
        )}
      </div>

      {/* Compact Upsell Promo Strip at Bottom-Left */}
      {activePromo && (
        <div
          className="shrink-0 rounded-2xl bg-white border border-slate-100 p-2.5 flex items-center gap-3 transition-all"
          style={{ boxShadow: '0 12px 32px -12px rgba(15, 23, 42, 0.1)' }}
        >
          <div className="h-14 w-14 rounded-xl overflow-hidden bg-slate-100 shrink-0">
            {activePromo.type === 'image' ? (
              <img src={activePromo.url} alt={activePromo.title || 'Promo'} className="h-full w-full object-cover" />
            ) : (
              <div className="h-full w-full bg-primary/10 text-primary flex items-center justify-center">
                <Sparkles className="h-6 w-6" />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="rounded-full bg-primary/10 text-primary px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
                {activePromo.badge || 'REKOMENDASI'}
              </span>
            </div>
            <p className="font-bold text-sm text-slate-900 truncate mt-0.5">
              {activePromo.title || 'Tambah menu promo spesial hari ini!'}
            </p>
            {activePromo.subtitle && (
              <p className="text-xs text-slate-500 truncate">{activePromo.subtitle}</p>
            )}
          </div>
          {activePromo.price_label && (
            <span className="shrink-0 rounded-xl bg-primary text-primary-foreground px-3 py-1.5 text-xs font-black shadow-sm">
              {activePromo.price_label}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Customer-Facing Display (CFD / Display Pelanggan)
 * - Standby: Apple 3D CoverFlow Auto-Slider
 * - Ordering: Left 3D Stacked Menu Photo Cards + Right Clean White Receipt & Floating Invoice Card (Flow F&B crimson accent)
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
      setPairErr('Kode salah. Cek kode di POS Kasir → tombol Display / Pengaturan → Display Pelanggan.');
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
          duration: m.duration || 6,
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
      <div className="min-h-screen flex items-center justify-center bg-[#F6F7FA] p-6">
        <div
          className="w-full max-w-md rounded-[2rem] bg-white border border-slate-100 p-8 text-center space-y-5"
          style={{ boxShadow: '0 24px 60px -18px rgba(15, 23, 42, 0.14)' }}
        >
          <div className="mx-auto h-14 w-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
            <ShoppingBag className="h-7 w-7" />
          </div>
          <div>
            <p className="text-2xl font-black text-slate-900">Hubungkan Display Pelanggan</p>
            <p className="text-slate-500 text-sm mt-1">
              Scan QR di POS Kasir → tombol <b>Display</b>, atau masukkan 6 digit kode cabang.
            </p>
          </div>
          <input
            autoFocus
            inputMode="numeric"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
            onKeyDown={(e) => e.key === 'Enter' && codeInput.length === 6 && pairWith(codeInput)}
            className="w-full text-center text-5xl font-black tracking-[0.4em] rounded-2xl border-2 border-slate-200 bg-slate-50 py-4 text-slate-900 focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/15"
            placeholder="••••••"
          />
          <div className="grid grid-cols-3 gap-3">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK'].map((d) => (
              <button
                key={d}
                onClick={() => (d === 'OK' ? codeInput.length === 6 && pairWith(codeInput) : press(d))}
                className={cn(
                  'h-16 rounded-2xl text-2xl font-bold transition active:scale-[0.97]',
                  d === 'OK'
                    ? 'bg-primary text-primary-foreground shadow-lg shadow-primary/25'
                    : 'bg-slate-100 text-slate-800 hover:bg-slate-200/80'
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

  const tenantName = config?.tenant_name || 'Flow F&B';
  const branchName = config?.branch_name || '';
  const runningText = config?.cfd_running_text || '';
  const items = live?.items || [];
  const totalQty = items.reduce((s, i) => s + i.qty, 0);
  const isPaid = live?.status === 'paid';
  const isOrdering = !isPaid && items.length > 0;
  const timeStr = now.toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' });
  const dateStr = now.toLocaleDateString('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="h-[100dvh] w-screen overflow-hidden bg-[#F6F7FA] text-slate-900 flex flex-col select-none">
      <style>{`
        @keyframes cfdCardEnter {
          0% { opacity: 0.4; transform: scale(0.95) translateY(8px); }
          100% { opacity: 1; transform: scale(1) translateY(0); }
        }
        @keyframes cfdStackPop {
          0% { opacity: 0; transform: translateY(28px) scale(0.92); }
          100% { opacity: 1; transform: translateY(14px) scale(1); }
        }
      `}</style>

      {/* Clean White Modern Top Header (inspired by Hiddenfolk / Apple tablet UI) */}
      <header className="shrink-0 h-14 px-5 md:px-7 bg-white/85 backdrop-blur-xl border-b border-slate-200/70 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <span className="h-8 w-8 rounded-xl bg-primary text-primary-foreground font-black text-sm flex items-center justify-center shadow-sm shadow-primary/30 shrink-0">
            {tenantName.charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-2">
              <span className="text-base md:text-lg font-black tracking-tight text-slate-900 truncate">
                {tenantName}
              </span>
              {branchName && (
                <span className="hidden sm:inline text-xs font-medium text-slate-400 truncate">
                  · {branchName}
                </span>
              )}
            </div>
            {(live?.member_name || live?.customer_name) && isOrdering && (
              <p className="text-[11px] font-semibold text-primary truncate">
                Halo, {live.member_name || live.customer_name} — selamat menikmati!
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-600">
            <span className={cn('h-2 w-2 rounded-full', connected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500')} />
            <Wifi className="h-3 w-3" />
            {connected ? 'Live' : 'Sync'}
          </span>
          <div className="text-right leading-tight">
            <p className="text-sm md:text-base font-black tabular-nums text-slate-900">{timeStr}</p>
            <p className="text-[10px] font-medium text-slate-400 hidden sm:block">{dateStr}</p>
          </div>
          <button
            onClick={toggleFullscreen}
            className="h-9 w-9 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 flex items-center justify-center transition"
            title={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
          >
            {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main Canvas */}
      <main className="flex-1 min-h-0 relative overflow-hidden">
        {isPaid ? (
          /* Clean White & Emerald/Crimson Celebratory Thank-You Screen */
          <div className="h-full w-full flex items-center justify-center p-6">
            <div
              className="max-w-lg w-full rounded-[2.25rem] bg-white border border-slate-100 p-8 md:p-10 text-center space-y-5 animate-[cfdCardEnter_420ms_ease-out]"
              style={{ boxShadow: '0 28px 70px -18px rgba(15, 23, 42, 0.14)' }}
            >
              <div className="mx-auto h-20 w-20 rounded-full bg-emerald-50 border-2 border-emerald-500/30 flex items-center justify-center">
                <CheckCircle2 className="h-11 w-11 text-emerald-600" />
              </div>
              <div>
                <h1 className="text-3xl md:text-4xl font-black tracking-tight text-slate-900">Terima Kasih!</h1>
                <p className="text-slate-500 mt-1 text-sm md:text-base">Pembayaran berhasil diproses</p>
              </div>
              <div className="rounded-2xl bg-slate-50 border border-slate-100 p-5 space-y-2.5 text-left">
                <div className="flex justify-between text-sm text-slate-500">
                  <span>Total Dibayar</span>
                  <span className="font-black text-slate-900 tabular-nums">{fmtRp(live?.total || 0)}</span>
                </div>
                {live?.payment_method && (
                  <div className="flex justify-between text-sm text-slate-500">
                    <span>Metode Bayar</span>
                    <span className="font-bold text-slate-800 uppercase">{live.payment_method}</span>
                  </div>
                )}
                {(live?.change_amount || 0) > 0 && (
                  <div className="flex justify-between text-lg font-black text-emerald-600 pt-2.5 border-t border-slate-200/80">
                    <span>Kembalian</span>
                    <span className="tabular-nums">{fmtRp(live?.change_amount || 0)}</span>
                  </div>
                )}
              </div>
              {live?.queue_number && (
                <div className="inline-flex items-center gap-2 rounded-full bg-primary text-primary-foreground px-6 py-2.5 text-sm font-black shadow-lg shadow-primary/25">
                  Nomor Antrean #{String(live.queue_number).padStart(3, '0')}
                </div>
              )}
            </div>
          </div>
        ) : !isOrdering ? (
          /* Standby Mode: Apple 3D Auto-Slider */
          <Apple3DPromoSlider
            items={promoSlides}
            tenantName={tenantName}
            branchName={branchName}
            welcomeTitle={config?.cfd_welcome_title}
            welcomeSubtitle={config?.cfd_welcome_subtitle}
          />
        ) : (
          /* Ordering Mode: Left 3D Stacked Menu Photo Cards + Right Clean White Receipt & Floating Invoice Card */
          <div className="h-full p-3 md:p-5 grid grid-cols-1 md:grid-cols-[1.05fr_1fr] gap-4 md:gap-6 max-w-[1440px] mx-auto">
            {/* LEFT: 3D Stacked Photo Cards + Compact Upsell Strip */}
            <section
              className="hidden md:flex flex-col min-h-0 rounded-[2rem] bg-white/75 backdrop-blur-xl border border-white overflow-hidden"
              style={{ boxShadow: '0 20px 50px -18px rgba(15, 23, 42, 0.08)' }}
            >
              <StackedMenuCards items={items} promos={promoSlides} />
            </section>

            {/* RIGHT: Clean White Receipt Table + Floating Invoice Card (Reference Image #2) */}
            <section className="h-full min-h-0 flex flex-col gap-3.5">
              {/* Top Clean Receipt Card */}
              <div
                className="flex-1 min-h-0 rounded-[2rem] bg-white border border-slate-100 flex flex-col overflow-hidden"
                style={{ boxShadow: '0 18px 45px -16px rgba(15, 23, 42, 0.08)' }}
              >
                {/* Receipt Header */}
                <div className="shrink-0 px-6 pt-5 pb-3.5 border-b border-dashed border-slate-200 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-primary">
                      {tenantName}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {dateStr} · {timeStr} WIB
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {live?.order_type && (
                      <span className="rounded-full bg-primary/10 text-primary px-3 py-1 text-xs font-bold">
                        {modeLabel(live.order_type)}
                        {live.table_number ? ` · Meja ${live.table_number}` : ''}
                      </span>
                    )}
                  </div>
                </div>

                {/* Member Info Strip */}
                {(live?.member_name || live?.customer_name) && (
                  <div className="shrink-0 mx-6 mt-3 rounded-xl bg-rose-50/70 border border-primary/15 px-3.5 py-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <UserCheck className="h-4 w-4 text-primary shrink-0" />
                      <span className="text-xs font-bold text-slate-800 truncate">
                        {live.member_name || live.customer_name}
                      </span>
                    </div>
                    {live.member_points != null && (
                      <span className="shrink-0 rounded-full bg-primary text-primary-foreground px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums">
                        {live.member_points.toLocaleString('id-ID')} poin
                      </span>
                    )}
                  </div>
                )}

                {/* ORDER Table Header */}
                <div className="shrink-0 px-6 pt-3.5 pb-1.5 grid grid-cols-[1fr_44px_100px] gap-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  <span>Order</span>
                  <span className="text-center">Qty</span>
                  <span className="text-right">Harga</span>
                </div>

                {/* Scrollable Clean Itemized Table */}
                <div className="flex-1 min-h-0 overflow-y-auto px-6 pb-3 divide-y divide-slate-100">
                  {items.map((it, idx) => (
                    <div
                      key={it.line_id || `${it.product_name}-${idx}`}
                      className={cn(
                        'py-2.5 grid grid-cols-[1fr_44px_100px] gap-2 items-start transition-colors',
                        idx === items.length - 1 && 'bg-primary/[0.03] -mx-3 px-3 rounded-xl border-b-0'
                      )}
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-sm md:text-[15px] text-slate-900 leading-snug">
                          {it.product_name}
                        </p>
                        {it.modifiers && it.modifiers.length > 0 && (
                          <p className="text-[11px] text-slate-400 truncate mt-0.5">
                            {it.modifiers.join(', ')}
                          </p>
                        )}
                        {it.notes && (
                          <p className="text-[11px] text-slate-400 italic truncate">{it.notes}</p>
                        )}
                        {it.discount_item > 0 && (
                          <p className="text-[11px] font-semibold text-emerald-600 mt-0.5">
                            Diskon -{fmtRp(it.discount_item * it.qty)}
                          </p>
                        )}
                      </div>
                      <span className="text-center text-sm font-bold text-slate-600 tabular-nums pt-0.5">
                        {it.qty}
                      </span>
                      <span className="text-right text-sm md:text-[15px] font-extrabold text-slate-900 tabular-nums pt-0.5">
                        {fmtRp(it.subtotal)}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Subtotal / Discount / Tax Breakdown */}
                <div className="shrink-0 px-6 py-3 border-t border-dashed border-slate-200 bg-slate-50/60 space-y-1 text-xs">
                  <div className="flex justify-between text-slate-500">
                    <span>Subtotal</span>
                    <span className="font-semibold text-slate-700 tabular-nums">{fmtRp(live?.subtotal || 0)}</span>
                  </div>
                  {(live?.discount || 0) > 0 && (
                    <div className="flex justify-between font-semibold text-emerald-600">
                      <span className="flex items-center gap-1">
                        <Gift className="h-3.5 w-3.5" />
                        {live?.redemption_name ? `Tukar Poin (${live.redemption_name})` : 'Diskon / Promo'}
                      </span>
                      <span className="tabular-nums">-{fmtRp(live?.discount || 0)}</span>
                    </div>
                  )}
                  {(live?.service_charge || 0) > 0 && (
                    <div className="flex justify-between text-slate-500">
                      <span>Service</span>
                      <span className="tabular-nums">{fmtRp(live?.service_charge || 0)}</span>
                    </div>
                  )}
                  {(live?.tax || 0) > 0 && (
                    <div className="flex justify-between text-slate-500">
                      <span>Pajak</span>
                      <span className="tabular-nums">{fmtRp(live?.tax || 0)}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Elevated Floating Invoice & Total Card (Exact Inspiration from Image #2) */}
              <div
                className="shrink-0 rounded-[2rem] bg-white border border-slate-100 p-5 space-y-4"
                style={{
                  boxShadow:
                    '0 22px 50px -14px rgba(15, 23, 42, 0.13), 0 6px 20px -10px rgba(217, 30, 42, 0.14)',
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-lg font-black tracking-tight text-slate-900">Invoice</p>
                    <p className="text-xs text-slate-400">
                      {live?.member_name || live?.customer_name || 'Pelanggan'} · {totalQty} item
                    </p>
                  </div>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-extrabold',
                      live?.status === 'paying'
                        ? 'bg-primary text-primary-foreground shadow-md shadow-primary/25 animate-pulse'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    )}
                  >
                    <span
                      className={cn(
                        'h-1.5 w-1.5 rounded-full',
                        live?.status === 'paying' ? 'bg-white' : 'bg-amber-500'
                      )}
                    />
                    {live?.status === 'paying' ? 'Silakan Bayar' : 'Menunggu'}
                  </span>
                </div>

                {/* Mini Product Thumbnail Strip (like Image #2) */}
                <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                  {items.slice(0, 6).map((it, idx) => (
                    <div
                      key={it.line_id || idx}
                      className="relative h-12 w-12 rounded-xl overflow-hidden bg-slate-100 border border-slate-200/70 shrink-0 shadow-sm"
                    >
                      {it.image_url ? (
                        <img src={it.image_url} alt={it.product_name} className="h-full w-full object-cover" />
                      ) : (
                        <div className="h-full w-full bg-primary/5 text-primary flex items-center justify-center">
                          <Coffee className="h-5 w-5" />
                        </div>
                      )}
                      {it.qty > 1 && (
                        <span className="absolute bottom-0.5 right-0.5 rounded-md bg-slate-900/80 text-white px-1 text-[9px] font-black tabular-nums">
                          {it.qty}
                        </span>
                      )}
                    </div>
                  ))}
                  {items.length > 6 && (
                    <div className="h-12 w-12 rounded-xl bg-slate-100 text-slate-600 text-xs font-extrabold flex items-center justify-center shrink-0">
                      +{items.length - 6}
                    </div>
                  )}
                </div>

                {/* Big Total Row */}
                <div className="flex items-end justify-between gap-3 pt-1">
                  <div>
                    <p className="text-xs font-semibold text-slate-400">Total</p>
                    <p className="text-3xl md:text-4xl font-black tracking-tight text-slate-900 tabular-nums leading-none mt-0.5">
                      {fmtRp(live?.total || 0)}
                    </p>
                  </div>
                  <div className="h-10 px-4 rounded-2xl bg-primary text-primary-foreground text-xs font-extrabold flex items-center gap-1.5 shadow-md shadow-primary/25">
                    <Sparkles className="h-3.5 w-3.5" />
                    {live?.total === 0 ? 'Gratis / Tukar Poin' : 'Flow F&B'}
                  </div>
                </div>

                {/* Bonus Points Bar (exact inspiration from Image #2 bottom pill) */}
                <div className="rounded-xl bg-slate-50 border border-slate-100 px-3.5 py-2 flex items-center justify-center gap-2 text-xs font-bold text-slate-700">
                  <Star className="h-3.5 w-3.5 fill-primary text-primary shrink-0" />
                  {(live?.estimated_points || 0) > 0 ? (
                    <span>
                      Anda akan mendapat <b className="text-primary">+{live?.estimated_points} poin bonus</b> dari transaksi ini
                    </span>
                  ) : live?.member_name ? (
                    <span>
                      Saldo poin member Anda: <b className="text-primary">{(live.member_points ?? 0).toLocaleString('id-ID')} poin</b>
                    </span>
                  ) : (
                    <span>Daftar member gratis di kasir &amp; kumpulkan poin setiap transaksi</span>
                  )}
                </div>
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Bottom Running Promo Ticker (Flow F&B crimson accent) */}
      {runningText && (
        <footer className="shrink-0 h-9 bg-primary text-primary-foreground flex items-center overflow-hidden px-4">
          <p className="tv-marquee whitespace-nowrap text-xs md:text-sm font-bold tracking-wide">{runningText}</p>
        </footer>
      )}
    </div>
  );
}
