import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface NativeBottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  expandable?: boolean;
  children: React.ReactNode;
  className?: string;
}

/**
 * Native-feel bottom sheet rendered via Portal into document.body so it ALWAYS
 * opens immediately in the current viewport while `.cx-app` behind it executes
 * the iOS Card Stack scale-back animation.
 */
export function NativeBottomSheet({
  open,
  onClose,
  title,
  expandable = true,
  children,
  className,
}: NativeBottomSheetProps) {
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const startYRef = useRef(0);
  const startTimeRef = useRef(0);
  const canDragRef = useRef(false);

  // iOS Card-Stack depth: scale back the page behind the sheet cleanly
  useEffect(() => {
    const app = document.querySelector('.cx-app') as HTMLElement | null;
    if (open) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      if (app) {
        app.style.transition = 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1), border-radius 380ms ease, filter 380ms ease';
        app.style.transformOrigin = 'center top';
        app.style.transform = 'scale(0.945) translateY(8px)';
        app.style.borderRadius = '26px';
        app.style.filter = 'brightness(0.92)';
      }
      return () => {
        document.body.style.overflow = prevOverflow;
        if (app) {
          app.style.transform = '';
          app.style.borderRadius = '';
          app.style.filter = '';
        }
      };
    } else {
      setExpanded(false);
      setDragY(0);
    }
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const atTop = !scrollRef.current || scrollRef.current.scrollTop <= 1;
    canDragRef.current = atTop;
    startYRef.current = e.touches[0].clientY;
    startTimeRef.current = performance.now();
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (!canDragRef.current || e.touches.length !== 1) return;
    const dy = e.touches[0].clientY - startYRef.current;
    if (dy < 0) {
      setDragging(true);
      setDragY(dy * 0.25);
    } else if (dy > 4) {
      setDragging(true);
      setDragY(dy);
    }
  };

  const onTouchEnd = () => {
    if (!dragging) return;
    const elapsed = Math.max(1, performance.now() - startTimeRef.current);
    const velocity = dragY / elapsed;
    setDragging(false);

    if (dragY > 110 || (dragY > 45 && velocity > 0.5)) {
      if (expanded) {
        setExpanded(false);
        setDragY(0);
      } else {
        setDragY(0);
        onClose();
      }
      return;
    }

    if (expandable && dragY < -28) {
      setExpanded(true);
    }
    setDragY(0);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-[#2A040E]/55 backdrop-blur-sm animate-[cxFade_220ms_ease-out]"
      onClick={onClose}
    >
      {/* Visual Card-Stack depth layer peeking above the active sheet */}
      <div
        aria-hidden
        className="pointer-events-none fixed bottom-0 left-1/2 -translate-x-1/2 w-[90%] max-w-[408px] h-[68dvh] rounded-t-[28px] bg-white/55 backdrop-blur-md transition-transform duration-300"
        style={{ transform: `translate(-50%, ${Math.max(0, dragY * 0.5) - 10}px)` }}
      />

      <div
        onClick={(e) => e.stopPropagation()}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        style={{
          transform: `translate3d(0, ${dragY}px, 0)`,
          transition: dragging ? 'none' : 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1), max-height 380ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className={cn(
          'relative z-10 w-full max-w-md rounded-t-[32px] bg-white shadow-[0_-20px_60px_-15px_rgba(42,4,14,0.38)] flex flex-col overflow-hidden animate-[cxSheetUp_360ms_cubic-bezier(0.22,1,0.36,1)]',
          expanded ? 'max-h-[94dvh]' : 'max-h-[82dvh]',
          className
        )}
      >
        {/* Drag handle */}
        <div
          className="shrink-0 pt-3 pb-1 flex flex-col items-center cursor-grab active:cursor-grabbing"
          onClick={() => expandable && setExpanded((v) => !v)}
        >
          <span className="h-1.5 w-11 rounded-full bg-[#6E0D25]/25" />
        </div>

        {title && (
          <div className="shrink-0 sticky top-0 z-10 flex items-center justify-between px-6 pt-2 pb-3 border-b border-[hsl(var(--cx-line))]/60 bg-white/95 backdrop-blur-md">
            <p className="text-base font-extrabold text-[#2B0A12]">{title}</p>
            <button
              onClick={onClose}
              aria-label="Tutup"
              className="cx-icon-btn h-9 w-9 flex items-center justify-center rounded-full bg-[#FDF1F3] text-[#6E0D25]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto px-6 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-4">
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}
