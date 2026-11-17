import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import s1 from '@/assets/onboarding/onb-v2-1.webp.asset.json';
import s2 from '@/assets/onboarding/onb-v2-2.webp.asset.json';
import s3 from '@/assets/onboarding/onb-v2-3.webp.asset.json';
import s4 from '@/assets/onboarding/onb-v2-4.webp.asset.json';
import { getLang, setLang, type CxLang } from '@/lib/customer-lang';

const SLIDES = [s1.url, s2.url, s3.url, s4.url];
export const ONBOARDING_KEY = 'zeger_cx_onboarded_v2';

/** Full-screen auto-sliding intro with language picker and a Masuk button that opens login. */
export function CustomerOnboarding({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const [lang, setL] = useState<CxLang>(getLang());
  const [picker, setPicker] = useState(false);
  const startX = useRef<number | null>(null);
  useEffect(() => { if (picker) return; const t = setInterval(() => setI((v) => (v + 1) % SLIDES.length), 3500); return () => clearInterval(t); }, [picker, i]);
  const finish = () => { try { localStorage.setItem(ONBOARDING_KEY, '1'); } catch { /* ignore */ } onDone(); };
  const end = (x: number) => {
    if (startX.current == null) return;
    const dx = x - startX.current; startX.current = null;
    if (dx < -40) setI((v) => (v + 1) % SLIDES.length); else if (dx > 40) setI((v) => (v - 1 + SLIDES.length) % SLIDES.length);
  };
  const en = lang === 'en';
  return (
    <div className="fixed inset-0 z-[100] h-[100dvh] w-screen select-none overflow-hidden bg-background touch-pan-y"
      onTouchStart={(e) => { startX.current = e.touches[0].clientX; }} onTouchEnd={(e) => end(e.changedTouches[0].clientX)}
      onMouseDown={(e) => { startX.current = e.clientX; }} onMouseUp={(e) => end(e.clientX)}>
      <div className="flex h-full transition-transform duration-700 ease-out" style={{ transform: `translateX(-${i * 100}%)` }}>
        {SLIDES.map((src, k) => <img key={k} src={src} alt={`Zeger ${k + 1}`} className="h-full w-full shrink-0 object-cover object-center" draggable={false} />)}
      </div>
      <div className="absolute inset-x-0 bottom-0 flex gap-3 bg-gradient-to-t from-background via-background/90 to-transparent px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-10">
        <button onClick={() => setPicker(true)} className="h-12 flex-1 rounded-full border border-zeger bg-background text-sm font-bold text-zeger">
          {en ? '🇬🇧 English' : '🇮🇩 Indonesia'} ▾
        </button>
        <button onClick={finish} className="h-12 flex-1 rounded-full bg-zeger text-sm font-bold text-primary-foreground">{en ? 'Sign In' : 'Masuk'}</button>
      </div>
      {picker && (
        <div className="absolute inset-0 flex items-end bg-foreground/40" onClick={() => setPicker(false)}>
          <div className="w-full rounded-t-3xl bg-background pb-[env(safe-area-inset-bottom)]" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto my-3 h-1.5 w-12 rounded-full bg-zeger" />
            <h3 className="pb-3 text-center text-xl font-bold text-zeger">{en ? 'Choose Language' : 'Pilih Bahasa'}</h3>
            {([['id', 'ID', 'Bahasa Indonesia'], ['en', 'EN', 'English']] as const).map(([v, c, label]) => (
              <button key={v} onClick={() => setL(v)} className="flex w-full items-center gap-4 px-6 py-4 text-left">
                <span className={`flex h-7 w-7 items-center justify-center rounded-full border-2 border-zeger ${lang === v ? 'bg-zeger text-primary-foreground' : ''}`}>{lang === v && <Check className="h-4 w-4" />}</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-zeger text-xs font-bold text-primary-foreground">{c}</span>
                <span className="font-semibold">{label}</span>
              </button>
            ))}
            <button onClick={() => { setLang(lang); setPicker(false); }} className="mt-2 h-14 w-full bg-zeger font-bold text-primary-foreground">{en ? 'SELECT' : 'PILIH'}</button>
          </div>
        </div>
      )}
    </div>
  );
}
