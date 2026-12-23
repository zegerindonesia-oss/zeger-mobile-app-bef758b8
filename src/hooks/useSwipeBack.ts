import { useEffect, useRef, useState } from 'react';

interface SwipeBackOptions {
  enabled: boolean;
  onBack: () => void;
  edgePx?: number;
  thresholdPx?: number;
}

/**
 * Native iOS/Android edge-swipe-right-to-back gesture.
 * Touch near the left edge and drag right to smoothly pop back with live visual feedback.
 */
export function useSwipeBack({
  enabled,
  onBack,
  edgePx = 38,
  thresholdPx = 80,
}: SwipeBackOptions) {
  const [dragX, setDragX] = useState(0);
  const activeRef = useRef(false);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const startTimeRef = useRef(0);
  const lockedAxisRef = useRef<'x' | 'y' | null>(null);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!enabled) {
      setDragX(0);
      activeRef.current = false;
      return;
    }

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      if (t.clientX > edgePx) return;
      activeRef.current = true;
      lockedAxisRef.current = null;
      startXRef.current = t.clientX;
      startYRef.current = t.clientY;
      startTimeRef.current = performance.now();
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!activeRef.current || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - startXRef.current;
      const dy = t.clientY - startYRef.current;

      if (!lockedAxisRef.current) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        lockedAxisRef.current = Math.abs(dx) > Math.abs(dy) * 1.25 && dx > 0 ? 'x' : 'y';
      }
      if (lockedAxisRef.current !== 'x') {
        activeRef.current = false;
        setDragX(0);
        return;
      }
      // Rubber-band resistance past 140px
      const clamped = dx <= 140 ? Math.max(0, dx) : 140 + (dx - 140) * 0.35;
      setDragX(clamped);
    };

    const finish = (e: TouchEvent) => {
      if (!activeRef.current) return;
      activeRef.current = false;
      const endX = e.changedTouches?.[0]?.clientX ?? startXRef.current;
      const dx = endX - startXRef.current;
      const elapsed = Math.max(1, performance.now() - startTimeRef.current);
      const velocity = dx / elapsed; // px/ms
      const triggered = lockedAxisRef.current === 'x' && (dx >= thresholdPx || (dx >= 40 && velocity >= 0.45));
      setDragX(0);
      lockedAxisRef.current = null;
      if (triggered) onBackRef.current();
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', finish, { passive: true });
    window.addEventListener('touchcancel', finish, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', finish);
      window.removeEventListener('touchcancel', finish);
    };
  }, [enabled, edgePx, thresholdPx]);

  return {
    dragX,
    progress: Math.min(1, dragX / thresholdPx),
  };
}
