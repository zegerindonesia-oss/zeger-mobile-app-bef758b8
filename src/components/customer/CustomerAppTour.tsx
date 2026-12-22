import { useEffect, useLayoutEffect, useState } from 'react';

const KEY = 'zeger_cx_tour_v1';
const STEPS = [
  { target: 'points', title: 'Kumpulkan Poin Tiap Transaksi', desc: 'Dapatkan Zeger Poin dari setiap pembelian di outlet, booth, rider, maupun aplikasi.' },
  { target: 'plan', title: 'MyZeger Plan', desc: 'Berlangganan untuk dapat voucher & harga lebih hemat setiap bulan.' },
  { target: 'channels', title: 'Pilih Layanan Zeger', desc: 'Branch untuk outlet, Street untuk booth, Wheels untuk layanan keliling.' },
  { target: 'modes', title: 'Pick Up atau Delivery', desc: 'Ambil sendiri tanpa antre, atau pesanan diantar ke lokasimu.' },
];

/** First-launch coach marks that spotlight key home sections. */
export function CustomerAppTour({ welcomePoints = 0, onCompleteProfile }: { welcomePoints?: number; onCompleteProfile?: () => void } = {}) {
  const [step, setStep] = useState(-1);
  const [rect, setRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    if (localStorage.getItem(KEY)) return;
    const t = setTimeout(() => setStep(0), 900);
    return () => clearTimeout(t);
  }, []);

  const all = welcomePoints > 0 ? [...STEPS, { target: 'welcome', title: `Bonus ${welcomePoints} Poin Gratis!`, desc: 'Lengkapi profilmu untuk bonus poin tambahan, lalu kumpulkan poin dari transaksi dan tukarkan hadiah.' }] : STEPS;
  const steps = all.filter((s) => document.querySelector(`[data-tour="${s.target}"]`));
  const cur = step >= 0 ? steps[step] : undefined;

  useLayoutEffect(() => {
    if (!cur) return;
    const el = document.querySelector(`[data-tour="${cur.target}"]`) as HTMLElement | null;
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const update = () => setRect(el.getBoundingClientRect());
    const t = setTimeout(update, 350);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => { clearTimeout(t); window.removeEventListener('resize', update); window.removeEventListener('scroll', update, true); };
  }, [cur?.target]);

  if (!cur || !rect) return null;
  const done = () => { localStorage.setItem(KEY, '1'); setStep(-1); };
  const next = () => {
    if (step + 1 < steps.length) return setStep(step + 1);
    done();
    if (cur.target === 'welcome') onCompleteProfile?.();
  };
  const pad = 8;
  const below = rect.top < window.innerHeight / 2;
  const tipTop = below ? rect.bottom + pad + 14 : undefined;
  const tipBottom = below ? undefined : window.innerHeight - rect.top + pad + 14;

  return (
    <div className="fixed inset-0 z-[100]" onClick={next}>
      <div
        className="absolute rounded-[26px] transition-all duration-300"
        style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2, boxShadow: '0 0 0 9999px hsl(var(--cx-shadow) / 0.6)' }}
      />
      <div
        className="absolute left-4 right-4 mx-auto max-w-md rounded-[22px] bg-card p-5 text-card-foreground shadow-2xl animate-in fade-in zoom-in-95"
        style={{ top: tipTop, bottom: tipBottom }}
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-base font-bold tracking-tight">{cur.title}</p>
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{cur.desc}</p>
        <div className="mt-4 flex items-center justify-between">
          <button onClick={done} className="text-xs font-semibold text-muted-foreground">{step + 1} / {steps.length} · Lewati</button>
          <button onClick={next} className="rounded-full bg-zeger px-6 py-2 text-sm font-bold text-zeger-foreground">
            {step + 1 < steps.length ? 'Lanjut' : cur.target === 'welcome' ? 'Lengkapi Profil' : 'Oke'}
          </button>
        </div>
      </div>
    </div>
  );
}
