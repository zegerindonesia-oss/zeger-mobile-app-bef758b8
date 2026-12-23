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
  ChevronRight,
  Coffee,
  Gift,
  Maximize,
  Minimize,
  ShoppingBag,
  Sparkles,
  Star,
  UserCheck,
  UtensilsCrossed,
  Wifi,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const fmtRp = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`;

const CHEERFUL_GREETINGS = [
  (name: string) => `Halo ${name}, sudah siap semangat untuk hari ini? ☕✨`,
  (name: string) => `Hai ${name}! Semoga harimu penuh energi & keceriaan ya! ☀️`,
  (name: string) => `Halo ${name}, waktunya isi ulang mood dengan menu favoritmu! 🎉`,
  (name: string) => `Semangat terus ${name}! Satu tegukan segar biar makin produktif 🚀`,
  (name: string) => `Hai ${name}, senang banget ketemu lagi — bikin harimu makin seru! ❤️`,
];

const formatCustomerCallout = (raw?: string | null) => {
  const clean = (raw || '').trim().replace(/^kak\.?\s+/i, '');
  return clean ? `Kak ${clean}` : 'Kak';
};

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
  return <div className="h-full w-full bg-gradient-to-br from-[#8F112D] to-[#4A0818]" />;
}

/**
 * Standby Mode: Apple 3D CoverFlow Auto-Slider on Liquid Glass Pearl-Burgundy Stage.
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
        <div
          className="cfd-liquid-card relative w-full max-w-3xl rounded-[2.5rem] p-10 md:p-14 text-center space-y-6"
        >
          <div className="inline-flex items-center gap-2 rounded-full bg-[#6E0D25]/10 text-[#6E0D25] px-4 py-1.5 text-xs font-bold tracking-widest uppercase">
            <Sparkles className="h-3.5 w-3.5 text-primary" /> {branchName || 'Selamat Datang'}
          </div>
          <h1 className="text-4xl md:text-6xl font-bold tracking-tight text-[#2B0A12] leading-[1.08]">
            {welcomeTitle || tenantName}
          </h1>
          <p className="text-base md:text-lg text-[#6E4B53] max-w-xl mx-auto font-medium">
            {welcomeSubtitle || 'Silakan pesan menu favorit Anda — rincian pesanan & total tampil otomatis di layar ini.'}
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/80 backdrop-blur-md border border-white px-4 py-2 text-xs font-semibold text-[#4A0818] shadow-sm">
              <Coffee className="h-4 w-4 text-primary" /> Freshly Made to Order
            </span>
            <span className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#8F112D] to-[#5A081E] px-4 py-2 text-xs font-semibold text-white shadow-md shadow-[#5A081E]/25">
              <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" /> Kumpulkan Poin Member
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
      <div
        className="relative w-full max-w-6xl flex-1 min-h-0 flex items-center justify-center"
        style={{ perspective: '1600px' }}
      >
        {total > 1 && (
          <div
            onClick={() => setIdx(prevIdx)}
            className="hidden md:block absolute left-2 lg:left-6 w-[38%] h-[76%] rounded-[2rem] overflow-hidden border-[5px] border-white/90 bg-white cursor-pointer transition-all duration-700 ease-out opacity-75 hover:opacity-90"
            style={{
              transform: 'translateX(-6%) rotateY(22deg) scale(0.86)',
              boxShadow: '0 26px 60px -18px rgba(74, 8, 24, 0.22)',
              zIndex: 5,
            }}
          >
            <PromoSlideMedia item={items[prevIdx]} active={false} single={false} />
            <div className="absolute inset-0 bg-[#FDF5F5]/20 backdrop-blur-[1px]" />
          </div>
        )}

        {total > 2 && (
          <div
            onClick={() => setIdx(nextIdx)}
            className="hidden md:block absolute right-2 lg:right-6 w-[38%] h-[76%] rounded-[2rem] overflow-hidden border-[5px] border-white/90 bg-white cursor-pointer transition-all duration-700 ease-out opacity-75 hover:opacity-90"
            style={{
              transform: 'translateX(6%) rotateY(-22deg) scale(0.86)',
              boxShadow: '0 26px 60px -18px rgba(74, 8, 24, 0.22)',
              zIndex: 5,
            }}
          >
            <PromoSlideMedia item={items[nextIdx]} active={false} single={false} />
            <div className="absolute inset-0 bg-[#FDF5F5]/20 backdrop-blur-[1px]" />
          </div>
        )}

        <div
          key={`${idx}-${cur.url}`}
          className="relative w-full md:w-[70%] lg:w-[66%] h-[92%] rounded-[2.25rem] overflow-hidden border-[6px] border-white/95 bg-white transition-all duration-700 ease-out animate-[cfdCardEnter_520ms_cubic-bezier(0.22,1,0.36,1)]"
          style={{
            boxShadow:
              '0 38px 90px -20px rgba(74, 8, 24, 0.28), 0 12px 32px -12px rgba(217, 30, 42, 0.18)',
            zIndex: 20,
          }}
        >
          <PromoSlideMedia item={cur} active single={total < 2} onEnded={next} />

          {(cur.title || cur.subtitle || cur.price_label) && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#2A040E]/85 via-[#4A0818]/30 to-transparent" />
          )}

          {cur.badge && (
            <div className="absolute top-5 left-5 z-10 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-primary to-[#6E0D25] text-white px-4 py-1.5 text-xs font-bold tracking-wider uppercase shadow-lg">
              <Sparkles className="h-3.5 w-3.5" /> {cur.badge}
            </div>
          )}

          {(cur.title || cur.subtitle || cur.price_label) && (
            <div className="absolute inset-x-6 bottom-6 z-10 flex items-end justify-between gap-4">
              <div className="min-w-0">
                {cur.title && (
                  <h2 className="text-2xl md:text-4xl font-bold text-white drop-shadow-md leading-tight">
                    {cur.title}
                  </h2>
                )}
                {cur.subtitle && (
                  <p className="text-sm md:text-base text-white/90 mt-1 drop-shadow">
                    {cur.subtitle}
                  </p>
                )}
              </div>
              {cur.price_label && (
                <div className="shrink-0 rounded-full bg-white/95 backdrop-blur-md text-[#4A0818] font-bold pos-number px-5 py-2.5 text-lg md:text-2xl shadow-2xl">
                  {cur.price_label}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {total > 1 && (
        <div className="shrink-0 mt-4 flex items-center gap-2 rounded-full bg-white/75 backdrop-blur-xl border border-white px-3.5 py-2 shadow-md">
          {items.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setIdx(i)}
              aria-label={`Slide ${i + 1}`}
              className={cn(
                'h-2 rounded-full transition-all duration-300',
                i === idx % total ? 'w-7 bg-[#6E0D25]' : 'w-2 bg-[#6E0D25]/25 hover:bg-[#6E0D25]/45'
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
 * Fanned / Stacked 3D Menu Photo Cards inside a Liquid Glass blush-pearl container.
 */
function StackedMenuCards({
  items,
  promos,
}: {
  items: CfdCartItem[];
  promos: CfdPromoItem[];
}) {
  const visible = useMemo(() => items.slice(-4), [items]);
  const [promoIdx, setPromoIdx] = useState(0);
  useEffect(() => {
    if (promos.length < 2) return;
    const t = window.setInterval(() => setPromoIdx((i) => (i + 1) % promos.length), 6000);
    return () => window.clearInterval(t);
  }, [promos.length]);
  const activePromo = promos[promoIdx % Math.max(promos.length, 1)];

  const getCardStyle = (indexInVisible: number, count: number): React.CSSProperties => {
    if (count === 1) {
      return { transform: 'translate(0px, 0px) rotate(0deg) scale(1)', zIndex: 30 };
    }
    const fromFront = count - 1 - indexInVisible;
    if (fromFront === 0) return { transform: 'translate(0px, 14px) rotate(0deg) scale(1)', zIndex: 30 };
    if (fromFront === 1) return { transform: 'translate(-82px, -16px) rotate(-10deg) scale(0.92)', zIndex: 20 };
    if (fromFront === 2) return { transform: 'translate(84px, -10px) rotate(9deg) scale(0.90)', zIndex: 15 };
    return { transform: 'translate(-28px, -30px) rotate(-4deg) scale(0.84)', zIndex: 10 };
  };

  return (
    <div className="h-full min-h-0 flex flex-col justify-between gap-3 p-4 md:p-6">
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center relative">
        {/* Soft crimson + burgundy liquid aura */}
        <div className="pointer-events-none absolute h-80 w-80 rounded-full bg-gradient-to-tr from-[#8F112D]/20 via-primary/15 to-rose-200/30 blur-3xl" />

        <div className="relative w-[310px] h-[380px] sm:w-[360px] sm:h-[435px] lg:w-[420px] lg:h-[500px] xl:w-[460px] xl:h-[545px] max-h-[62vh] flex items-center justify-center">
          {visible.map((it, idx) => {
            const isFront = idx === visible.length - 1;
            return (
              <div
                key={it.line_id || `${it.product_name}-${idx}`}
                style={{
                  ...getCardStyle(idx, visible.length),
                  boxShadow: isFront
                    ? '0 30px 64px -16px rgba(74, 8, 24, 0.28), 0 10px 26px -10px rgba(217, 30, 42, 0.2)'
                    : '0 18px 40px -14px rgba(74, 8, 24, 0.20)',
                }}
                className={cn(
                  'absolute inset-0 rounded-[32px] border-[6px] border-white bg-white overflow-hidden transition-all duration-500 ease-out',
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
                  <div className="h-full w-full bg-gradient-to-br from-[#FFF4F3] via-white to-[#FDE8EA] flex flex-col items-center justify-center p-6 text-center">
                    <div className="h-20 w-20 rounded-3xl bg-[#6E0D25]/10 text-[#6E0D25] flex items-center justify-center mb-3 shadow-inner">
                      <Coffee className="h-10 w-10" />
                    </div>
                    <p className="font-bold text-[#3D0614] text-lg leading-snug line-clamp-3">
                      {it.product_name}
                    </p>
                  </div>
                )}

                {isFront && (
                  <>
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-[#2B040E]/85 via-[#4A0818]/35 to-transparent" />
                    <div className="absolute top-3.5 right-3.5 rounded-full bg-gradient-to-r from-primary to-[#6E0D25] text-white px-3.5 py-1 text-xs font-bold pos-number shadow-lg">
                      {it.qty}×
                    </div>
                    <div className="absolute inset-x-4 bottom-4 text-white">
                      <h3 className="font-bold text-lg md:text-xl leading-tight drop-shadow line-clamp-2">
                        {it.product_name}
                      </h3>
                      {it.modifiers && it.modifiers.length > 0 && (
                        <p className="text-xs text-rose-100/90 mt-0.5 truncate">
                          {it.modifiers.join(' · ')}
                        </p>
                      )}
                      <p className="text-sm font-bold pos-number text-white mt-1">
                        {fmtRp(it.subtotal)}
                      </p>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>

        {/* Liquid glass item counter pill */}
        <div className="mt-8 inline-flex items-center gap-2 rounded-full bg-white/80 backdrop-blur-xl border border-white px-4 py-1.5 text-xs font-semibold text-[#5A081E] shadow-sm">
          <span className="h-2 w-2 rounded-full bg-primary" />
          {items.length} menu dipilih · <span className="pos-number font-bold">{items.reduce((s, i) => s + i.qty, 0)} item</span>
        </div>
      </div>

      {/* Liquid Glass Upsell Strip */}
      {activePromo && (
        <div className="shrink-0 rounded-2xl bg-white/80 backdrop-blur-xl border border-white p-2.5 flex items-center gap-3 shadow-sm">
          <div className="h-14 w-14 rounded-xl overflow-hidden bg-rose-50 shrink-0">
            {activePromo.type === 'image' ? (
              <img src={activePromo.url} alt={activePromo.title || 'Promo'} className="h-full w-full object-cover" />
            ) : (
              <div className="h-full w-full bg-[#6E0D25]/10 text-[#6E0D25] flex items-center justify-center">
                <Sparkles className="h-6 w-6" />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <span className="inline-block rounded-full bg-[#6E0D25]/10 text-[#6E0D25] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">
              {activePromo.badge || 'REKOMENDASI'}
            </span>
            <p className="font-semibold text-sm text-[#2B0A12] truncate mt-0.5">
              {activePromo.title || 'Tambah menu promo spesial hari ini!'}
            </p>
            {activePromo.subtitle && (
              <p className="text-xs text-[#7D5861] truncate">{activePromo.subtitle}</p>
            )}
          </div>
          {activePromo.price_label && (
            <span className="shrink-0 rounded-full bg-gradient-to-r from-primary to-[#6E0D25] text-white px-3.5 py-1.5 text-xs font-bold pos-number shadow-sm">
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
 * - Uses exact POS Kasir typography (`pos-canvas` → Manrope body + Sora headings & `pos-number`)
 * - Liquid Glass surfaces with rich Burgundy & Crimson Red accents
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
  const [greetingIdx, setGreetingIdx] = useState(() => Math.floor(Math.random() * CHEERFUL_GREETINGS.length));
  const paidTimerRef = useRef<number | null>(null);
  const lastLiveTsRef = useRef<number>(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setGreetingIdx((i) => (i + 1) % CHEERFUL_GREETINGS.length);
    }, 9000);
    return () => window.clearInterval(id);
  }, []);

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
      <div className="pos-canvas min-h-screen flex items-center justify-center p-6" style={{ background: 'radial-gradient(60% 50% at 15% 10%, rgba(143,17,45,0.12), transparent 70%), radial-gradient(50% 50% at 85% 90%, rgba(217,30,42,0.10), transparent 70%), #FBF5F6' }}>
        <div
          className="w-full max-w-md rounded-[2rem] bg-white/80 backdrop-blur-2xl border border-white p-8 text-center space-y-5"
          style={{ boxShadow: '0 24px 60px -18px rgba(74, 8, 24, 0.16), inset 0 1px 0 rgba(255,255,255,0.95)' }}
        >
          <div className="mx-auto h-14 w-14 rounded-2xl bg-gradient-to-br from-primary to-[#6E0D25] text-white flex items-center justify-center shadow-lg shadow-[#6E0D25]/25">
            <ShoppingBag className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-[#2B0A12]">Hubungkan Display Pelanggan</h1>
            <p className="text-[#6E4B53] text-sm mt-1">
              Scan QR di POS Kasir → tombol <b>Display</b>, atau masukkan 6 digit kode cabang.
            </p>
          </div>
          <input
            autoFocus
            inputMode="numeric"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
            onKeyDown={(e) => e.key === 'Enter' && codeInput.length === 6 && pairWith(codeInput)}
            className="w-full text-center text-4xl font-bold pos-number tracking-[0.4em] rounded-2xl border-2 border-[#6E0D25]/20 bg-white/90 py-4 text-[#2B0A12] focus:outline-none focus:border-[#6E0D25] focus:ring-4 focus:ring-[#6E0D25]/15"
            placeholder="••••••"
          />
          <div className="grid grid-cols-3 gap-3">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK'].map((d) => (
              <button
                key={d}
                onClick={() => (d === 'OK' ? codeInput.length === 6 && pairWith(codeInput) : press(d))}
                className={cn(
                  'h-15 py-3.5 rounded-2xl text-xl font-bold pos-number transition active:scale-[0.97]',
                  d === 'OK'
                    ? 'bg-gradient-to-r from-primary to-[#6E0D25] text-white shadow-lg shadow-[#6E0D25]/25'
                    : 'bg-white/90 border border-[#6E0D25]/10 text-[#3D0614] hover:bg-rose-50'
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
    <div
      className="pos-canvas relative isolate h-[100dvh] w-screen overflow-hidden flex flex-col select-none"
      style={{
        background:
          'radial-gradient(48% 46% at 8% 12%, rgba(217, 30, 42, 0.12), transparent 72%), radial-gradient(46% 50% at 92% 88%, rgba(106, 11, 36, 0.16), transparent 72%), linear-gradient(155deg, #FDF8F8 0%, #F7EFF1 55%, #F4E9EC 100%)',
      }}
    >
      <style>{`
        .cfd-liquid-card {
          background: linear-gradient(145deg, rgba(255, 255, 255, 0.76) 0%, rgba(255, 248, 249, 0.56) 100%);
          backdrop-filter: blur(28px) saturate(175%);
          -webkit-backdrop-filter: blur(28px) saturate(175%);
          border: 1.5px solid rgba(255, 255, 255, 0.88);
          box-shadow: 0 26px 60px -22px rgba(74, 8, 24, 0.16), inset 0 1.5px 0 rgba(255, 255, 255, 0.95);
        }
        .cfd-burgundy-glass {
          background: linear-gradient(158deg, rgba(138, 16, 46, 0.94) 0%, rgba(92, 9, 31, 0.96) 52%, rgba(62, 5, 21, 0.98) 100%);
          backdrop-filter: blur(30px) saturate(165%);
          -webkit-backdrop-filter: blur(30px) saturate(165%);
          border: 1.5px solid rgba(255, 255, 255, 0.22);
          box-shadow: 0 30px 70px -20px rgba(62, 5, 21, 0.48), inset 0 1.5px 0 rgba(255, 255, 255, 0.28);
        }
        .cfd-blush-summary {
          background: linear-gradient(145deg, rgba(255, 246, 245, 0.96) 0%, rgba(255, 232, 229, 0.92) 100%);
          backdrop-filter: blur(20px);
          -webkit-backdrop-filter: blur(20px);
          border: 1px solid rgba(255, 255, 255, 0.95);
          box-shadow: 0 14px 34px -14px rgba(42, 3, 14, 0.35), inset 0 1px 0 rgba(255, 255, 255, 1);
        }
        @keyframes cfdCardEnter {
          0% { opacity: 0.4; transform: scale(0.95) translateY(8px); }
          100% { opacity: 1; transform: scale(1) translateY(0); }
        }
        @keyframes cfdStackPop {
          0% { opacity: 0; transform: translateY(28px) scale(0.92); }
          100% { opacity: 1; transform: translateY(14px) scale(1); }
        }
      `}</style>

      {/* Hidden SVG clipPaths for silky-smooth organic notches ("lekukan") matching reference */}
      <svg width="0" height="0" className="absolute pointer-events-none" aria-hidden="true">
        <defs>
          {/* Top-center concave dip for the burgundy cart body */}
          <clipPath id="cfd-burgundy-curve" clipPathUnits="objectBoundingBox">
            <path d="M 0,0.055 Q 0,0 0.075,0 L 0.30,0 C 0.36,0 0.37,0.034 0.43,0.034 L 0.57,0.034 C 0.63,0.034 0.64,0 0.70,0 L 0.925,0 Q 1,0 1,0.055 L 1,0.945 Q 1,1 0.925,1 L 0.075,1 Q 0,1 0,0.945 Z" />
          </clipPath>
          {/* Top & bottom concave notches for the blush-cream total card */}
          <clipPath id="cfd-blush-curve" clipPathUnits="objectBoundingBox">
            <path d="M 0,0.16 Q 0,0 0.09,0 L 0.28,0 C 0.35,0 0.36,0.10 0.43,0.10 L 0.57,0.10 C 0.64,0.10 0.65,0 0.72,0 L 0.91,0 Q 1,0 1,0.16 L 1,0.84 Q 1,1 0.91,1 L 0.72,1 C 0.65,1 0.64,0.90 0.57,0.90 L 0.43,0.90 C 0.36,0.90 0.35,1 0.28,1 L 0.09,1 Q 0,1 0,0.84 Z" />
          </clipPath>
        </defs>
      </svg>

      {/* Ambient decorative liquid blobs */}
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-24 -left-20 h-96 w-96 rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute -bottom-24 right-1/3 h-80 w-80 rounded-full bg-[#6E0D25]/12 blur-3xl" />
      </div>

      {/* Liquid Glass Top Header */}
      <header className="shrink-0 mx-3 md:mx-5 mt-3 h-14 px-4 md:px-6 rounded-2xl cfd-liquid-card flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <span className="h-9 w-9 rounded-xl bg-gradient-to-br from-primary to-[#6E0D25] text-white font-bold pos-number text-sm flex items-center justify-center shadow-md shadow-[#6E0D25]/25 shrink-0">
            {tenantName.charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-2">
              <h2 className="text-base md:text-lg font-bold tracking-tight text-[#2B0A12] truncate">
                {tenantName}
              </h2>
              {branchName && (
                <span className="hidden sm:inline text-xs font-medium text-[#7D5861] truncate">
                  · {branchName}
                </span>
              )}
            </div>
            {(live?.member_name || live?.customer_name) && isOrdering && (
              <p className="text-[11px] font-semibold text-[#8F112D] truncate">
                Halo, {live.member_name || live.customer_name} — selamat menikmati!
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-white/75 border border-white px-3 py-1 text-[11px] font-semibold text-[#5A081E] shadow-sm">
            <span className={cn('h-2 w-2 rounded-full', connected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500')} />
            <Wifi className="h-3 w-3" />
            {connected ? 'Live' : 'Sync'}
          </span>
          <div className="text-right leading-tight">
            <p className="text-sm md:text-base font-bold pos-number text-[#2B0A12]">{timeStr}</p>
            <p className="text-[10px] font-medium text-[#7D5861] hidden sm:block">{dateStr}</p>
          </div>
          <button
            onClick={toggleFullscreen}
            className="h-9 w-9 rounded-xl bg-white/80 hover:bg-white border border-white text-[#5A081E] flex items-center justify-center shadow-sm transition"
            title={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
          >
            {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main Stage */}
      <main className="flex-1 min-h-0 relative overflow-hidden">
        {isPaid ? (
          /* Celebratory Burgundy & Liquid Glass Thank-You Card */
          <div className="h-full w-full flex items-center justify-center p-6">
            <div className="cfd-liquid-card max-w-lg w-full rounded-[2.5rem] p-8 md:p-10 text-center space-y-5 animate-[cfdCardEnter_420ms_ease-out]">
              <div className="mx-auto h-20 w-20 rounded-full bg-emerald-500/15 border-2 border-emerald-500/40 flex items-center justify-center">
                <CheckCircle2 className="h-11 w-11 text-emerald-600" />
              </div>
              <div>
                <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-[#2B0A12]">Terima Kasih!</h1>
                <p className="text-[#7D5861] mt-1 text-sm md:text-base">Pembayaran berhasil diproses</p>
              </div>
              <div className="rounded-2xl bg-white/80 border border-white p-5 space-y-2.5 text-left shadow-sm">
                <div className="flex justify-between text-sm text-[#7D5861]">
                  <span>Total Dibayar</span>
                  <span className="font-bold pos-number text-[#2B0A12]">{fmtRp(live?.total || 0)}</span>
                </div>
                {live?.payment_method && (
                  <div className="flex justify-between text-sm text-[#7D5861]">
                    <span>Metode Bayar</span>
                    <span className="font-bold text-[#4A0818] uppercase">{live.payment_method}</span>
                  </div>
                )}
                {(live?.change_amount || 0) > 0 && (
                  <div className="flex justify-between text-lg font-bold pos-number text-emerald-600 pt-2.5 border-t border-rose-100">
                    <span>Kembalian</span>
                    <span>{fmtRp(live?.change_amount || 0)}</span>
                  </div>
                )}
              </div>
              {live?.queue_number && (
                <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-primary to-[#6E0D25] text-white px-6 py-2.5 text-sm font-bold pos-number shadow-lg shadow-[#6E0D25]/30">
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
          /* Ordering Mode: Left Liquid Glass 3D Stacked Cards + Right Burgundy Liquid Glass Cart & Blush Summary */
          <div className="h-full p-3 md:p-5 grid grid-cols-1 md:grid-cols-[1.05fr_1fr] gap-4 md:gap-5 max-w-[1440px] mx-auto">
            {/* LEFT: Liquid Glass 3D Stacked Menu Photo Cards */}
            <section className="hidden md:flex flex-col min-h-0 rounded-[2.25rem] cfd-liquid-card overflow-hidden">
              <StackedMenuCards items={items} promos={promoSlides} />
            </section>

            {/* RIGHT: Sculpted White Liquid-Glass Outer Frame + Curved Burgundy Body (Exact Reference Silhouette) */}
            <section className="h-full min-h-0 rounded-[2.6rem] cfd-liquid-card p-2.5 md:p-3 flex flex-col overflow-hidden">
              {/* Upper Clean White Shelf: Greeting + Badges + Cart Count */}
              <div className="shrink-0 px-3.5 pt-2 pb-2.5 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p
                      key={greetingIdx}
                      className="text-sm md:text-[15px] font-bold text-[#3D0614] leading-snug animate-[cfdCardEnter_380ms_ease-out]"
                    >
                      {CHEERFUL_GREETINGS[greetingIdx](formatCustomerCallout(live?.member_name || live?.customer_name))}
                    </p>
                  </div>
                  {/* Warm Peach-Cream Circular Count Badge (Exact Reference) */}
                  <div className="h-10 min-w-10 px-2.5 rounded-full bg-[#FFE2C8] text-[#4A0818] font-bold pos-number text-sm flex items-center justify-center shadow-sm shrink-0">
                    {totalQty}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {live?.order_type && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-primary to-[#6E0D25] text-white px-3 py-0.5 text-[11px] font-bold shadow-sm">
                      <UtensilsCrossed className="h-3 w-3" />
                      {modeLabel(live.order_type)}
                      {live.table_number ? ` · Meja ${live.table_number}` : ''}
                    </span>
                  )}
                  {live?.member_name ? (
                    <>
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/95 border border-[#6E0D25]/15 text-[#3D0614] px-2.5 py-0.5 text-[11px] font-bold">
                        <UserCheck className="h-3 w-3 text-primary" />
                        {live.member_name}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FFE2C8] text-[#4A0818] px-2.5 py-0.5 text-[11px] font-bold pos-number">
                        <Star className="h-3 w-3 fill-primary text-primary" />
                        {(live.member_points ?? 0).toLocaleString('id-ID')} Poin
                      </span>
                    </>
                  ) : live?.customer_name ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/95 border border-[#6E0D25]/15 text-[#3D0614] px-2.5 py-0.5 text-[11px] font-semibold">
                      <UserCheck className="h-3 w-3 text-[#6E0D25]" />
                      {live.customer_name}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/80 text-[#7D5861] px-2.5 py-0.5 text-[11px] font-medium">
                      <Sparkles className="h-3 w-3 text-primary" /> Sebutkan no. HP untuk kumpulkan poin
                    </span>
                  )}
                </div>
              </div>

              {/* Subtle pill handle sitting right above the sculpted burgundy dip */}
              <div className="shrink-0 flex justify-center -mb-2.5 z-10 pointer-events-none">
                <span className="h-1 w-11 rounded-full bg-[#6E0D25]/20" />
              </div>

              {/* Sculpted Burgundy Liquid-Glass Cart Body (with curved top-center dip!) */}
              <div
                className="flex-1 min-h-0 cfd-burgundy-glass text-white flex flex-col overflow-hidden px-5 pt-7 pb-4 gap-3.5"
                style={{ clipPath: 'url(#cfd-burgundy-curve)' }}
              >
                {/* Borderless Floating Item List (Circular Thumb + Text + White Pill Price) */}
                <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3">
                  {items.map((it, idx) => {
                    const isNewest = idx === items.length - 1;
                    return (
                      <div
                        key={it.line_id || `${it.product_name}-${idx}`}
                        className={cn(
                          'flex items-center gap-3.5 px-2 py-1.5 rounded-2xl transition-all',
                          isNewest && 'bg-white/[0.08]'
                        )}
                      >
                        {/* Glowing circular thumbnail */}
                        <div className="h-12 w-12 rounded-full overflow-hidden bg-white/20 ring-2 ring-white/25 shadow-md shrink-0">
                          {it.image_url ? (
                            <img src={it.image_url} alt={it.product_name} className="h-full w-full object-cover" />
                          ) : (
                            <div className="h-full w-full flex items-center justify-center text-rose-100">
                              <Coffee className="h-5 w-5" />
                            </div>
                          )}
                        </div>

                        {/* Name + modifiers + qty */}
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-sm md:text-[15px] text-white leading-snug truncate">
                            {it.product_name}
                          </p>
                          <p className="text-xs text-rose-200/80 truncate mt-0.5">
                            {it.modifiers && it.modifiers.length > 0 ? `${it.modifiers.join(', ')} ` : ''}
                            <span className="pos-number font-semibold text-[#FFE2C8]">x{it.qty}</span>
                            {it.notes ? ` · ${it.notes}` : ''}
                          </p>
                          {it.discount_item > 0 && (
                            <p className="text-[11px] font-semibold text-emerald-300 mt-0.5">
                              Hemat {fmtRp(it.discount_item * it.qty)}
                            </p>
                          )}
                        </div>

                        {/* Crisp White Pill Price Badge */}
                        <div className="shrink-0 rounded-full bg-white text-[#4A0818] px-3.5 py-1 text-xs md:text-sm font-bold pos-number shadow-md">
                          {fmtRp(it.subtotal)}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Sculpted Blush-Cream Total Card (with top & bottom organic inward notches!) */}
                <div
                  className="shrink-0 cfd-blush-summary px-6 py-5 text-[#3D0614] space-y-2.5"
                  style={{ clipPath: 'url(#cfd-blush-curve)' }}
                >
                  <div className="space-y-1 text-xs md:text-sm">
                    <div className="flex justify-between text-[#7D4B56]">
                      <span>Subtotal ({totalQty} item)</span>
                      <span className="font-semibold pos-number text-[#3D0614]">{fmtRp(live?.subtotal || 0)}</span>
                    </div>
                    {(live?.discount || 0) > 0 && (
                      <div className="flex justify-between font-semibold text-emerald-700">
                        <span className="flex items-center gap-1">
                          <Gift className="h-3.5 w-3.5" />
                          {live?.redemption_name ? `Tukar Poin (${live.redemption_name})` : 'Diskon / Promo'}
                        </span>
                        <span className="pos-number">-{fmtRp(live?.discount || 0)}</span>
                      </div>
                    )}
                    {(live?.service_charge || 0) > 0 && (
                      <div className="flex justify-between text-[#7D4B56]">
                        <span>Service</span>
                        <span className="pos-number">{fmtRp(live?.service_charge || 0)}</span>
                      </div>
                    )}
                    {(live?.tax || 0) > 0 && (
                      <div className="flex justify-between text-[#7D4B56]">
                        <span>Pajak</span>
                        <span className="pos-number">{fmtRp(live?.tax || 0)}</span>
                      </div>
                    )}
                  </div>

                  <div className="pt-2.5 border-t border-[#6E0D25]/15 flex items-end justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#7D4B56]">Total Bayar</p>
                      <p className="text-3xl md:text-4xl font-bold pos-number tracking-tight text-[#3D0614] leading-none mt-1">
                        {fmtRp(live?.total || 0)}
                      </p>
                    </div>
                    {(live?.estimated_points || 0) > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/80 text-[#6E0D25] px-3 py-1 text-xs font-bold shadow-sm">
                        <Star className="h-3.5 w-3.5 fill-primary text-primary" /> +{live?.estimated_points} poin
                      </span>
                    )}
                  </div>
                </div>

                {/* Bottom Floating Pure-White Pill Bar (Exact Reference "Make Payment >>>") */}
                <div className="shrink-0 rounded-full bg-white pl-5 pr-2 py-2 flex items-center justify-between gap-3 shadow-xl">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={cn(
                        'h-2.5 w-2.5 rounded-full shrink-0',
                        live?.status === 'paying' ? 'bg-primary animate-pulse' : 'bg-amber-500'
                      )}
                    />
                    <span className="text-sm font-bold text-[#3D0614] truncate">
                      {live?.total === 0
                        ? 'Gratis / Tukar Poin'
                        : live?.status === 'paying'
                        ? 'Silakan Lakukan Pembayaran'
                        : 'Menunggu Konfirmasi Kasir'}
                    </span>
                  </div>
                  <div className="shrink-0 h-10 px-5 rounded-full bg-[#FFE2C8] text-[#4A0818] text-xs font-bold flex items-center gap-0.5 shadow-inner">
                    <span>{live?.status === 'paying' ? 'Bayar' : 'Flow F&B'}</span>
                    <ChevronRight className="h-4 w-4" />
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Bottom Running Promo Ticker (Rich Burgundy-Crimson Gradient) */}
      {runningText && (
        <footer
          className="shrink-0 h-9 text-white flex items-center overflow-hidden px-4"
          style={{ background: 'linear-gradient(90deg, #5A081E 0%, #B91C1C 50%, #5A081E 100%)' }}
        >
          <p className="tv-marquee whitespace-nowrap text-xs md:text-sm font-semibold tracking-wide">{runningText}</p>
        </footer>
      )}
    </div>
  );
}
