import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import {
  type CfdDisplayPayload,
  type CfdLiveState,
  type CfdPromoItem,
  cfdChannelName,
  isCfdPromoActiveNow,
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
  Plus,
  ShoppingBag,
  Sparkles,
  Star,
  UserCheck,
  UtensilsCrossed,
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

function PromoSlideMedia({
  item,
  active,
  single,
  onEnded,
}: {
  item: CfdPromoItem;
  active: boolean;
  single: boolean;
  onEnded?: () => void;
}) {
  const yt = item.type === 'youtube' ? youtubeId(item.url) : null;
  if (item.type === 'image') {
    return (
      <img
        src={item.url}
        alt={item.title || 'Promo'}
        className={cn(
          'h-full w-full object-cover transition-transform duration-[6000ms] ease-out',
          active ? 'scale-[1.03]' : 'scale-100'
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
 * Apple-style Large 3-Card Spatial Deck Carousel (modeled frame-by-frame after user's reference video).
 * Used in BOTH full-screen Standby Mode and Left Column during Ordering Mode.
 */
function ApplePromoDeck({
  items,
  tenantName,
  branchName,
  welcomeTitle,
  welcomeSubtitle,
  standby = false,
}: {
  items: CfdPromoItem[];
  tenantName: string;
  branchName: string;
  welcomeTitle?: string | null;
  welcomeSubtitle?: string | null;
  standby?: boolean;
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
    const sec = Math.max(2, Number(cur.duration || (cur.type === 'image' ? 5 : 30)));
    const t = window.setTimeout(next, sec * 1000);
    return () => window.clearTimeout(t);
  }, [cur, total, next]);

  if (total === 0) {
    return (
      <div className="relative h-full w-full flex items-center justify-center p-6">
        <div className="cfd-liquid-card relative w-full max-w-xl rounded-[2.5rem] p-10 md:p-14 text-center space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#6E0D25]/10 text-[#6E0D25] px-4 py-1.5 text-xs font-bold tracking-widest uppercase">
            <Sparkles className="h-3.5 w-3.5 text-primary" /> {branchName || 'Selamat Datang'}
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-[#2B0A12] leading-[1.08]">
            {welcomeTitle || tenantName}
          </h1>
          <p className="text-base md:text-lg text-[#6E4B53] max-w-md mx-auto font-medium">
            {welcomeSubtitle || 'Silakan pesan menu favorit Anda — rincian pesanan tampil otomatis di layar ini.'}
          </p>
        </div>
      </div>
    );
  }

  const activeIdx = idx % total;

  const getSlot = (i: number): 'center' | 'left' | 'right' | 'hidden' => {
    if (i === activeIdx) return 'center';
    if (total === 2) return 'right';
    const diff = (i - activeIdx + total) % total;
    if (diff === 1) return 'right';
    if (diff === total - 1) return 'left';
    return 'hidden';
  };

  return (
    <div className="relative h-full w-full flex flex-col items-center justify-center px-4 py-6 overflow-hidden">
      {/* Large Apple 3-Card Spatial Stage */}
      <div
        className={cn(
          'relative flex-1 min-h-0 w-full flex items-center justify-center',
          standby ? 'max-w-5xl' : 'max-w-3xl'
        )}
      >
        <div
          className={cn(
            'relative aspect-[3/4]',
            standby
              ? 'h-[82vh] max-h-[760px] max-w-[78vw]'
              : 'h-[82vh] max-h-[720px] max-w-[74%]'
          )}
        >
          {items.map((item, i) => {
            const slot = getSlot(i);
            const isCenter = slot === 'center';
            const transform =
              slot === 'center'
                ? 'translate3d(0%, 0%, 0) scale(1) rotate(0deg)'
                : slot === 'left'
                ? 'translate3d(-44%, 2%, 0) scale(0.82) rotate(-2.5deg)'
                : slot === 'right'
                ? 'translate3d(44%, 2%, 0) scale(0.82) rotate(2.5deg)'
                : 'translate3d(0%, 4%, 0) scale(0.72) rotate(0deg)';

            return (
              <div
                key={`${item.url}-${i}`}
                onClick={() => !isCenter && setIdx(i)}
                style={{
                  transform,
                  opacity: isCenter ? 1 : slot === 'hidden' ? 0 : 0.86,
                  zIndex: isCenter ? 30 : slot === 'hidden' ? 0 : 15,
                  pointerEvents: slot === 'hidden' ? 'none' : 'auto',
                  transition:
                    'transform 720ms cubic-bezier(0.22, 1, 0.36, 1), opacity 620ms ease, box-shadow 620ms ease',
                  boxShadow: isCenter
                    ? '0 36px 84px -20px rgba(74, 8, 24, 0.28), 0 12px 30px -12px rgba(15, 23, 42, 0.14)'
                    : '0 22px 48px -18px rgba(74, 8, 24, 0.16)',
                }}
                className={cn(
                  'absolute inset-0 rounded-[34px] overflow-hidden bg-white border-[4px] border-white/95',
                  !isCenter && 'cursor-pointer'
                )}
              >
                <PromoSlideMedia item={item} active={isCenter} single={total < 2} onEnded={next} />

                {/* Floating Apple-style bottom white frosted caption pill + circular price/action badge (exact video detail!) */}
                {(item.title || item.price_label) && (
                  <div className="absolute inset-x-5 bottom-5 z-10 flex items-center justify-between gap-3">
                    {item.title ? (
                      <div className="min-w-0 max-w-[75%] rounded-full bg-white/92 backdrop-blur-xl px-4 py-2 text-xs md:text-sm font-semibold text-[#2B0A12] shadow-lg truncate">
                        {item.title}
                      </div>
                    ) : (
                      <span />
                    )}
                    {item.price_label ? (
                      <div className="shrink-0 rounded-full bg-white/95 backdrop-blur-xl px-4 py-2 text-xs md:text-sm font-bold pos-number text-[#4A0818] shadow-lg">
                        {item.price_label}
                      </div>
                    ) : (
                      <div className="shrink-0 h-9 w-9 rounded-full bg-white/92 backdrop-blur-xl text-[#2B0A12] flex items-center justify-center shadow-lg">
                        <Plus className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Minimal Apple Dot-Pill Indicator */}
      {total > 1 && (
        <div className="shrink-0 mt-3 flex items-center gap-2">
          {items.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setIdx(i)}
              aria-label={`Banner ${i + 1}`}
              className={cn(
                'h-2 rounded-full transition-all duration-500 ease-out',
                i === activeIdx ? 'w-7 bg-[#6E0D25]' : 'w-2 bg-[#6E0D25]/25 hover:bg-[#6E0D25]/45'
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Full-Screen Customer-Facing Display (CFD / Display Pelanggan)
 * - No header / no footer — only a minimal floating date & time pill at top-left
 * - Left (and Standby): Large Apple 3-Card Spatial Promo Carousel filtered by real-time Jakarta schedule
 * - Right (when ordering): Sculpted Burgundy Liquid-Glass Cart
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

  // Re-evaluate scheduled promos every minute
  const minuteBucket = Math.floor(now.getTime() / 60000);
  const promoSlides: CfdPromoItem[] = useMemo(() => {
    if (!config) return [];
    if (Array.isArray(config.cfd_promo_items) && config.cfd_promo_items.length > 0) {
      return config.cfd_promo_items.filter((item) => isCfdPromoActiveNow(item, now));
    }
    if (Array.isArray(config.fallback_media_items) && config.fallback_media_items.length > 0) {
      return config.fallback_media_items
        .filter((m) => m.type === 'image' || m.type === 'video' || m.type === 'youtube')
        .map((m) => ({
          type: m.type === 'image' ? 'image' : m.type === 'video' ? 'video' : 'youtube',
          url: m.url,
          duration: m.duration || 5,
        }));
    }
    if (config.fallback_video_url) {
      return [{ type: youtubeId(config.fallback_video_url) ? 'youtube' : 'video', url: config.fallback_video_url }];
    }
    return [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, minuteBucket]);

  if (!branchId) {
    const press = (d: string) => setCodeInput((v) => (d === '⌫' ? v.slice(0, -1) : (v + d).slice(0, 6)));
    return (
      <div
        className="pos-canvas min-h-screen flex items-center justify-center p-6"
        style={{
          background:
            'radial-gradient(60% 50% at 15% 10%, rgba(143,17,45,0.12), transparent 70%), radial-gradient(50% 50% at 85% 90%, rgba(217,30,42,0.10), transparent 70%), #FBF5F6',
        }}
      >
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
  const items = live?.items || [];
  const totalQty = items.reduce((s, i) => s + i.qty, 0);
  const isPaid = live?.status === 'paid';
  const isOrdering = !isPaid && items.length > 0;
  const timeStr = now.toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' });
  const dateStr = now.toLocaleDateString('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div
      className="pos-canvas relative isolate h-[100dvh] w-screen overflow-hidden flex flex-col select-none"
      style={{
        background:
          'radial-gradient(48% 46% at 8% 12%, rgba(217, 30, 42, 0.10), transparent 72%), radial-gradient(46% 50% at 92% 88%, rgba(106, 11, 36, 0.14), transparent 72%), linear-gradient(155deg, #FDF8F8 0%, #F7EFF1 55%, #F4E9EC 100%)',
      }}
    >
      <style>{`
        .cfd-liquid-card {
          background: linear-gradient(145deg, rgba(255, 255, 255, 0.78) 0%, rgba(255, 248, 249, 0.58) 100%);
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
      `}</style>

      {/* Hidden SVG clipPaths for sculpted organic notches */}
      <svg width="0" height="0" className="absolute pointer-events-none" aria-hidden="true">
        <defs>
          <clipPath id="cfd-burgundy-curve" clipPathUnits="objectBoundingBox">
            <path d="M 0,0.055 Q 0,0 0.075,0 L 0.30,0 C 0.36,0 0.37,0.034 0.43,0.034 L 0.57,0.034 C 0.63,0.034 0.64,0 0.70,0 L 0.925,0 Q 1,0 1,0.055 L 1,0.945 Q 1,1 0.925,1 L 0.075,1 Q 0,1 0,0.945 Z" />
          </clipPath>
          <clipPath id="cfd-blush-curve" clipPathUnits="objectBoundingBox">
            <path d="M 0,0.16 Q 0,0 0.09,0 L 0.28,0 C 0.35,0 0.36,0.10 0.43,0.10 L 0.57,0.10 C 0.64,0.10 0.65,0 0.72,0 L 0.91,0 Q 1,0 1,0.16 L 1,0.84 Q 1,1 0.91,1 L 0.72,1 C 0.65,1 0.64,0.90 0.57,0.90 L 0.43,0.90 C 0.36,0.90 0.35,1 0.28,1 L 0.09,1 Q 0,1 0,0.84 Z" />
          </clipPath>
        </defs>
      </svg>

      {/* Minimal Floating Date & Time Pill Only (Full-Screen, No Header/Footer) */}
      <div className="fixed top-3 left-4 z-40 flex items-center gap-2 rounded-full bg-white/75 backdrop-blur-xl border border-white/90 px-3.5 py-1.5 shadow-sm">
        <span className={cn('h-1.5 w-1.5 rounded-full', connected ? 'bg-emerald-500' : 'bg-amber-500')} />
        <span className="text-[11px] font-semibold text-[#5A081E]">{dateStr}</span>
        <span className="text-[#6E0D25]/30">·</span>
        <span className="text-xs font-bold pos-number text-[#2B0A12]">{timeStr}</span>
        <button
          onClick={toggleFullscreen}
          className="ml-1 h-5 w-5 rounded-full hover:bg-[#6E0D25]/10 text-[#5A081E] flex items-center justify-center transition"
          title={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
        >
          {isFullscreen ? <Minimize className="h-3 w-3" /> : <Maximize className="h-3 w-3" />}
        </button>
      </div>

      {/* Full-Screen Main Stage */}
      <main className="flex-1 min-h-0 relative overflow-hidden">
        {isPaid ? (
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
          /* Full-Screen Standby Mode: Large Apple 3-Card Spatial Promo Deck */
          <ApplePromoDeck
            items={promoSlides}
            tenantName={tenantName}
            branchName={branchName}
            welcomeTitle={config?.cfd_welcome_title}
            welcomeSubtitle={config?.cfd_welcome_subtitle}
            standby
          />
        ) : (
          /* Ordering Mode: Left Large Apple 3-Card Promo Deck + Right Sculpted Burgundy Cart */
          <div className="h-full p-3 md:p-4 grid grid-cols-1 md:grid-cols-[1.18fr_1fr] gap-3.5 md:gap-5">
            {/* LEFT: Large Apple 3-Card Scheduled Promo Carousel */}
            <section className="hidden md:flex flex-col min-h-0 overflow-hidden">
              <ApplePromoDeck
                items={promoSlides}
                tenantName={tenantName}
                branchName={branchName}
                welcomeTitle={config?.cfd_welcome_title}
                welcomeSubtitle={config?.cfd_welcome_subtitle}
              />
            </section>

            {/* RIGHT: Sculpted White Liquid-Glass Frame + Curved Burgundy Cart */}
            <section className="h-full min-h-0 rounded-[2.5rem] cfd-liquid-card p-2.5 md:p-3 flex flex-col overflow-hidden">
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

              {/* Subtle pill handle */}
              <div className="shrink-0 flex justify-center -mb-2.5 z-10 pointer-events-none">
                <span className="h-1 w-11 rounded-full bg-[#6E0D25]/20" />
              </div>

              {/* Sculpted Burgundy Liquid-Glass Cart Body */}
              <div
                className="flex-1 min-h-0 cfd-burgundy-glass text-white flex flex-col overflow-hidden px-5 pt-7 pb-4 gap-3.5"
                style={{ clipPath: 'url(#cfd-burgundy-curve)' }}
              >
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
                        <div className="h-12 w-12 rounded-full overflow-hidden bg-white/20 ring-2 ring-white/25 shadow-md shrink-0">
                          {it.image_url ? (
                            <img src={it.image_url} alt={it.product_name} className="h-full w-full object-cover" />
                          ) : (
                            <div className="h-full w-full flex items-center justify-center text-rose-100">
                              <Coffee className="h-5 w-5" />
                            </div>
                          )}
                        </div>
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
                        <div className="shrink-0 rounded-full bg-white text-[#4A0818] px-3.5 py-1 text-xs md:text-sm font-bold pos-number shadow-md">
                          {fmtRp(it.subtotal)}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Sculpted Blush-Cream Total Card */}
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

                {/* Bottom Floating Pure-White Pill Bar */}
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
    </div>
  );
}
