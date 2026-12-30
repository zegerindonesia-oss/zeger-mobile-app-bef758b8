/**
 * GPU-accelerated parabolic Fly-to-Cart animation for the Customer App.
 * Launches a crisp 68px circular product thumbnail from the hero / tap position
 * along a visible 780ms curved arc directly into `[data-cart-target]` ("Cek Keranjang"),
 * then triggers a spring catch bounce on arrival.
 */
export function launchFlyToCart(opts: {
  imageUrl?: string | null;
  fromEl?: HTMLElement | null;
}) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  const rect = opts.fromEl?.getBoundingClientRect();
  const startX = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
  const startY = rect ? rect.top + rect.height / 2 : window.innerHeight * 0.28;

  const el = document.createElement('div');
  el.style.cssText = [
    'position:fixed',
    'left:0',
    'top:0',
    'width:68px',
    'height:68px',
    'margin-left:-34px',
    'margin-top:-34px',
    'border-radius:9999px',
    'overflow:hidden',
    'z-index:130',
    'pointer-events:none',
    'background:linear-gradient(135deg,#9E1432,#5C091F)',
    'border:3px solid #ffffff',
    'box-shadow:0 18px 36px -6px rgba(74,8,24,0.6), 0 0 0 4px rgba(158,20,50,0.22)',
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

  const duration = 780;
  const startTime = performance.now();

  const easeInOutCubic = (t: number) =>
    t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  const step = (now: number) => {
    const raw = Math.min(1, (now - startTime) / duration);
    const p = easeInOutCubic(raw);

    // Re-query target on the fly so even if the cart bar just mounted, we land right on it
    const target = document.querySelector('[data-cart-target]') as HTMLElement | null;
    const tRect = target?.getBoundingClientRect();
    const endX = tRect ? tRect.left + Math.min(110, tRect.width * 0.3) : window.innerWidth * 0.42;
    const endY = tRect ? tRect.top + tRect.height / 2 : window.innerHeight - 46;
    const arcHeight = Math.min(130, Math.max(85, Math.abs(endY - startY) * 0.25 + 60));

    const x = startX + (endX - startX) * p;
    const y = startY + (endY - startY) * p - Math.sin(raw * Math.PI) * arcHeight;
    const scale = 1.05 - 0.72 * p;
    const rotate = p * 22;
    const opacity = raw > 0.85 ? Math.max(0, 1 - (raw - 0.85) / 0.15) : 1;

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
