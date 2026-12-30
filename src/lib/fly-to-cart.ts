/**
 * GPU-accelerated parabolic Fly-to-Cart animation for the Customer App.
 * Spawns a circular product thumbnail that arcs smoothly into `[data-cart-target]`
 * (the floating "Cek Keranjang" bar) and triggers a spring catch bounce on arrival.
 */
export function launchFlyToCart(opts: {
  imageUrl?: string | null;
  fromEl?: HTMLElement | null;
}) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  const rect = opts.fromEl?.getBoundingClientRect();
  const startX = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
  const startY = rect ? rect.top + rect.height / 2 : window.innerHeight * 0.42;

  const target = document.querySelector('[data-cart-target]') as HTMLElement | null;
  const tRect = target?.getBoundingClientRect();
  const endX = tRect ? tRect.left + Math.min(84, tRect.width * 0.25) : window.innerWidth * 0.5;
  const endY = tRect ? tRect.top + tRect.height / 2 : window.innerHeight - 46;

  const el = document.createElement('div');
  el.style.cssText = [
    'position:fixed',
    'left:0',
    'top:0',
    'width:56px',
    'height:56px',
    'margin-left:-28px',
    'margin-top:-28px',
    'border-radius:9999px',
    'overflow:hidden',
    'z-index:120',
    'pointer-events:none',
    'background:linear-gradient(135deg,#9E1432,#5C091F)',
    'border:2.5px solid #ffffff',
    'box-shadow:0 14px 28px -6px rgba(74,8,24,0.55)',
    'will-change:transform,opacity',
  ].join(';');

  if (opts.imageUrl) {
    const img = document.createElement('img');
    img.src = opts.imageUrl;
    img.alt = '';
    img.style.cssText = 'width:100%;height:100%;object-fit:cover;background:#fff;';
    el.appendChild(img);
  }

  document.body.appendChild(el);

  const duration = 520;
  const startTime = performance.now();
  const arcHeight = Math.min(130, Math.max(70, Math.abs(endY - startY) * 0.35 + 65));

  const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

  const step = (now: number) => {
    const raw = Math.min(1, (now - startTime) / duration);
    const p = easeInOut(raw);
    const x = startX + (endX - startX) * p;
    const y = startY + (endY - startY) * p - Math.sin(raw * Math.PI) * arcHeight;
    const scale = 1 - 0.68 * p;
    const rotate = p * 18;
    const opacity = raw > 0.82 ? Math.max(0, 1 - (raw - 0.82) / 0.18) : 1;

    el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale}) rotate(${rotate}deg)`;
    el.style.opacity = String(opacity);

    if (raw < 1) {
      requestAnimationFrame(step);
    } else {
      el.remove();
      const catchEl = document.querySelector('[data-cart-target]') as HTMLElement | null;
      if (catchEl) {
        catchEl.classList.remove('cx-cart-bump');
        void catchEl.offsetWidth;
        catchEl.classList.add('cx-cart-bump');
      }
    }
  };

  requestAnimationFrame(step);
}
