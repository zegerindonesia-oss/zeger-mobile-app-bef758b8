import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import riderSplash from '@/assets/splash/rider.jpg';
import customerSplash from '@/assets/splash/customer.jpg';

const POS_VIDEO_SRC = '/splash/pos-splash.mp4';
const POS_POSTER_SRC = '/splash/pos-splash-poster.jpg';
const POS_MAX_MS = 7800;
const IMAGE_MS = 2700;

type SplashKind = 'pos' | 'rider' | 'customer';

const detectKind = (path: string): SplashKind => {
  if (path.startsWith('/mobile-seller') || path.startsWith('/rider')) return 'rider';
  if (path.startsWith('/customer')) return 'customer';
  return 'pos';
};

/** Full-screen launch splash for the native shells (POS video / Rider & Customer image), once per app launch. */
export const NativeSplash = () => {
  const [kind] = useState<SplashKind>(() => detectKind(window.location.pathname));
  const maxDuration = kind === 'pos' ? POS_MAX_MS : IMAGE_MS;

  // Login redirects reload the page, so remember when the splash started and continue it.
  const [remaining] = useState(() => {
    try {
      const forced = new URLSearchParams(window.location.search).has('splash');
      if (!Capacitor.isNativePlatform() && !forced) return 0;
      const started = Number(sessionStorage.getItem('native-splash-start') || 0);
      if (!started) {
        sessionStorage.setItem('native-splash-start', String(Date.now()));
        return maxDuration;
      }
      return Math.max(0, maxDuration - (Date.now() - started));
    } catch { return 0; }
  });

  const show = remaining > 0;
  const [fading, setFading] = useState(false);
  const [gone, setGone] = useState(!show);
  const finishedRef = useRef(false);

  const finish = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    try { sessionStorage.setItem('native-splash-start', '1'); } catch {}
    setFading(true);
    setTimeout(() => setGone(true), 450);
  }, []);

  useEffect(() => {
    if (!show) return;
    import('@capacitor/splash-screen').then((m) => m.SplashScreen.hide()).catch(() => {});
    const timer = setTimeout(finish, Math.max(0, remaining - 450));
    return () => clearTimeout(timer);
  }, [show, remaining, finish]);

  if (gone) return null;

  if (kind === 'pos') {
    return (
      <div
        className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#f4f4f4] transition-opacity duration-500"
        style={{ opacity: fading ? 0 : 1 }}
        aria-hidden
      >
        <video
          src={POS_VIDEO_SRC}
          poster={POS_POSTER_SRC}
          autoPlay
          muted
          playsInline
          preload="auto"
          onEnded={finish}
          onError={finish}
          className="h-full w-full object-cover landscape:object-contain"
        />
        <button
          type="button"
          onClick={finish}
          className="fixed bottom-6 right-6 rounded-full bg-black/25 px-4 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-black/40"
        >
          Lewati
        </button>
      </div>
    );
  }

  const src = kind === 'rider' ? riderSplash : customerSplash;
  return (
    <div
      className="fixed inset-0 z-[9999] bg-background transition-opacity duration-500"
      style={{ opacity: fading ? 0 : 1 }}
      aria-hidden
    >
      <img src={src} alt="" className="h-full w-full object-cover" />
    </div>
  );
};
