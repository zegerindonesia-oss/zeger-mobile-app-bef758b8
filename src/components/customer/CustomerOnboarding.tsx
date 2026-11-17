import { useRef, useState } from 'react';
import s1 from '@/assets/onboarding/onb-v2-1.webp.asset.json';
import s2 from '@/assets/onboarding/onb-v2-2.webp.asset.json';
import s3 from '@/assets/onboarding/onb-v2-3.webp.asset.json';
import s4 from '@/assets/onboarding/onb-v2-4.webp.asset.json';

const SLIDES = [s1.url, s2.url, s3.url, s4.url];
export const ONBOARDING_KEY = 'zeger_cx_onboarded_v2';

/** Full-screen swipe-only intro posters; swiping past the last slide (or Lewati) opens login. Same on APK, PWA and web. */
export function CustomerOnboarding({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const startX = useRef<number | null>(null);
  const finish = () => { try { localStorage.setItem(ONBOARDING_KEY, '1'); } catch { /* ignore */ } onDone(); };
  const next = () => (i < SLIDES.length - 1 ? setI(i + 1) : finish());
  const prev = () => i > 0 && setI(i - 1);
  const start = (x: number) => { startX.current = x; };
  const end = (x: number) => {
    if (startX.current == null) return;
    const dx = x - startX.current;
    if (dx < -40) next(); else if (dx > 40) prev();
    startX.current = null;
  };

  return (
    <div
      className="fixed inset-0 z-[100] h-[100dvh] w-screen select-none overflow-hidden bg-background touch-pan-y"
      onTouchStart={(e) => start(e.touches[0].clientX)}
      onTouchEnd={(e) => end(e.changedTouches[0].clientX)}
      onMouseDown={(e) => start(e.clientX)}
      onMouseUp={(e) => end(e.clientX)}
    >
      <div className="flex h-full transition-transform duration-500 ease-out" style={{ transform: `translateX(-${i * 100}%)` }}>
        {SLIDES.map((src, k) => (
          <img key={k} src={src} alt={`Zeger ${k + 1}`} className="h-full w-full shrink-0 object-cover object-center" draggable={false} />
        ))}
      </div>
      <button onClick={finish} className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] rounded-full bg-background/80 px-4 py-1.5 text-sm font-semibold text-foreground backdrop-blur">
        Lewati
      </button>
    </div>
  );
}
