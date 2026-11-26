import { useRef } from 'react';
import { cn } from '@/lib/utils';

/** 6-digit PIN slots backed by a real input so the phone's own number keyboard opens. */
export function PinInput({ value, onChange, length = 6, autoFocus, label = 'PIN' }: { value: string; onChange: (v: string) => void; length?: number; autoFocus?: boolean; label?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="relative" onClick={() => ref.current?.focus()}>
      <input ref={ref} autoFocus={autoFocus} type="password" inputMode="numeric" pattern="[0-9]*" autoComplete="one-time-code" maxLength={length}
        value={value} onChange={e => onChange(e.target.value.replace(/\D/g, '').slice(0, length))}
        aria-label={label} className="absolute inset-0 h-full w-full opacity-0" />
      <div className="pointer-events-none flex justify-center gap-3">
        {Array.from({ length }).map((_, i) => (
          <span key={i} className={cn('flex h-11 w-10 items-end justify-center border-b-2 pb-1 text-2xl font-bold', i < value.length ? 'border-zeger' : 'border-muted-foreground/40')}>
            {i < value.length ? '•' : ''}
          </span>
        ))}
      </div>
    </div>
  );
}
