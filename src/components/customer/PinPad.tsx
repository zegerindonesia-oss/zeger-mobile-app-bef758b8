import { Delete } from 'lucide-react';
import { cn } from '@/lib/utils';

/** 6-digit PIN entry with underline slots and an on-screen keypad (Fore-style). */
export function PinPad({ value, onChange, length = 6 }: { value: string; onChange: (v: string) => void; length?: number }) {
  const press = (d: string) => value.length < length && onChange(value + d);
  return (
    <div className="space-y-6">
      <div className="flex justify-center gap-3">
        {Array.from({ length }).map((_, i) => (
          <span key={i} className={cn('flex h-10 w-10 items-end justify-center border-b-2 pb-1 text-2xl font-bold', i < value.length ? 'border-zeger' : 'border-muted-foreground/40')}>
            {i < value.length ? '•' : ''}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2 rounded-3xl bg-muted p-2">
        {['1','2','3','4','5','6','7','8','9','','0','del'].map((k, i) =>
          k === '' ? <span key={i} /> : (
            <button key={i} type="button" onClick={() => (k === 'del' ? onChange(value.slice(0, -1)) : press(k))}
              className="flex h-14 items-center justify-center rounded-xl bg-background text-2xl font-semibold shadow-sm active:scale-95" aria-label={k === 'del' ? 'Hapus' : k}>
              {k === 'del' ? <Delete className="h-6 w-6" /> : k}
            </button>
          ))}
      </div>
    </div>
  );
}
