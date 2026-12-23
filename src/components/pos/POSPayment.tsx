import { useState, useMemo, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { resolvePaymentMethods, type PaymentMethodConfig } from '@/lib/pos-payment-methods';
import { cn } from '@/lib/utils';

interface Props {
  open: boolean;
  total: number;
  methods?: PaymentMethodConfig[];
  onClose: () => void;
  onConfirm: (payload: {
    method1: string;
    amount1: number;
    method2: string | null;
    amount2: number;
    cashReceived: number;
    change: number;
  }) => Promise<void>;
}

/** Nearest realistic Indonesian cash amounts above the bill (up to 5), e.g. 73rb → 75rb, 80rb, 100rb… */
export const suggestCash = (total: number, max = 5) => {
  const steps = total < 20000 ? [2000, 5000, 10000, 20000, 50000] : [5000, 10000, 20000, 50000, 100000];
  const out = new Set<number>();
  for (const st of steps) { const v = Math.ceil(total / st) * st; if (v > total) out.add(v); }
  for (const v of [50000, 100000, 150000, 200000, 500000, 1000000]) if (v > total) out.add(v);
  return [...out].sort((a, b) => a - b).slice(0, max);
};

const fmtDots = (n: number) => (n ? `Rp ${Math.round(n).toLocaleString('id-ID')}` : '');
const parseRp = (v: string) => Number(v.replace(/\D/g, '')) || 0;

const MethodGrid = ({ items, value, onChange }: { items: { value: string; label: string }[]; value: string; onChange: (v: string) => void }) => (
  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
    {items.map((m) => {
      const active = m.value === value;
      return (
        <button key={m.value} type="button" onClick={() => onChange(m.value)}
          className={cn(
            'h-12 rounded-xl px-2 text-sm font-semibold truncate border-2 transition-all active:scale-[0.97]',
            active
              ? 'bg-primary text-primary-foreground border-primary shadow-lg shadow-primary/30'
              : 'bg-background text-primary border-primary/30 hover:border-primary hover:bg-primary/5',
          )}>
          {m.label}
        </button>
      );
    })}
  </div>
);

export const POSPayment = ({ open, total, methods, onClose, onConfirm, splitMode }: Props & { splitMode?: boolean }) => {
  const METHODS = resolvePaymentMethods(methods).filter((m) => m.enabled);
  const [method1, setMethod1] = useState('cash');
  const [amount1, setAmount1] = useState<number>(0);
  const [mixed, setMixed] = useState(false);
  const [method2, setMethod2] = useState('qris');
  const [amount2, setAmount2] = useState<number>(0);
  const [processing, setProcessing] = useState(false);
  // Cash defaults to exact amount (uang pas) so the cashier can confirm immediately.
  useEffect(() => { if (open) { setMethod1('cash'); setMixed(!!splitMode); setAmount1(total); setAmount2(0); } }, [open, total]);
  useEffect(() => { if (method1 === 'cash' && !mixed) setAmount1(total); }, [method1]);

  const fmt = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`;

  const change = useMemo(() => {
    const paid = (amount1 || 0) + (mixed ? amount2 || 0 : 0);
    if (method1 === 'cash' && !mixed) return Math.max(0, (amount1 || 0) - total);
    return Math.max(0, paid - total);
  }, [amount1, amount2, mixed, method1, total]);

  const handleConfirm = async () => {
    const a1 = mixed ? amount1 || 0 : total;
    const a2 = mixed ? amount2 || 0 : 0;
    const cashReceived = method1 === 'cash' && !mixed ? amount1 || 0 : 0;
    const paid = mixed ? a1 + a2 : (method1 === 'cash' ? amount1 || 0 : total);
    if (mixed && a1 + a2 < total) return;
    if (method1 === 'cash' && !mixed && paid < total) return;
    setProcessing(true);
    try {
      await onConfirm({
        method1,
        amount1: mixed ? a1 : total,
        method2: mixed ? method2 : null,
        amount2: a2,
        cashReceived,
        change,
      });
    } finally {
      setProcessing(false);
    }
  };

  const quickAmounts = suggestCash(total);

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="w-[94vw] md:w-[80vw] max-w-none max-h-[90dvh] overflow-y-auto rounded-3xl p-5 md:p-8">
        <DialogHeader>
          <DialogTitle>Pembayaran</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="bg-muted p-4 rounded-2xl text-center">
            <div className="text-sm font-semibold text-muted-foreground">
              {total === 0 ? 'Tukar Poin / Voucher Gratis' : 'Total Belanja'}
            </div>
            <div className="text-5xl md:text-6xl font-black tracking-tight text-primary tabular-nums">{fmt(total)}</div>
            {total === 0 && (
              <p className="mt-1.5 text-xs font-medium text-emerald-600">
                Tidak ada biaya tambahan — langsung klik tombol konfirmasi di bawah.
              </p>
            )}
          </div>

          {total > 0 && (
          <div className="flex items-center justify-between">
            <Label>Split Bill (1 nota, 2 metode bayar)</Label>
            <Switch checked={mixed} onCheckedChange={setMixed} />
          </div>
          )}

          {total > 0 && (
          <div>
            <Label className="text-xs">Metode 1</Label>
            <MethodGrid items={METHODS} value={method1} onChange={setMethod1} />
            {(mixed || method1 === 'cash') && (
              <>
                <Input
                  type="text"
                  inputMode="numeric"
                  className="mt-2 h-16 text-3xl font-black tabular-nums border-2 border-primary focus-visible:ring-primary shadow-[0_4px_12px_-6px_hsl(var(--primary)/0.5)]"
                  placeholder="Rp 0"
                  value={fmtDots(amount1)}
                  onChange={(e) => setAmount1(parseRp(e.target.value))}
                />
                {method1 === 'cash' && !mixed && (
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mt-3">
                    <button type="button" onClick={() => setAmount1(total)}
                      className="h-14 rounded-xl text-base font-black bg-primary text-primary-foreground shadow-lg shadow-primary/30 active:scale-[0.97] transition-all">UANG PAS</button>
                    {quickAmounts.map((a) => (
                      <button key={a} type="button" onClick={() => setAmount1(a)}
                        className={cn('h-14 rounded-xl text-base font-black tabular-nums shadow-lg shadow-primary/30 active:scale-[0.97] transition-all',
                          amount1 === a ? 'bg-primary/80 text-primary-foreground ring-2 ring-primary ring-offset-2' : 'bg-primary text-primary-foreground')}>
                        {fmt(a)}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
          )}

          {mixed && (
            <div>
              <Label className="text-xs">Metode 2</Label>
              <MethodGrid items={METHODS.filter((m) => m.value !== method1)} value={method2} onChange={setMethod2} />
              <Input
                type="text"
                inputMode="numeric"
                className="mt-2 h-16 text-3xl font-black tabular-nums border-2 border-primary focus-visible:ring-primary"
                placeholder="Rp 0"
                value={fmtDots(amount2)}
                onChange={(e) => setAmount2(parseRp(e.target.value))}
              />
            </div>
          )}

          {(method1 === 'cash' || mixed) && change > 0 && (
            <div className="bg-primary/10 p-4 rounded-2xl flex justify-between items-center">
              <span className="text-lg font-bold">Uang Kembali</span>
              <span className="text-5xl md:text-6xl font-black tracking-tight text-primary tabular-nums">{fmt(change)}</span>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={processing}>Batal</Button>
          <Button onClick={handleConfirm} disabled={processing}>
            {processing ? 'Memproses...' : total === 0 ? 'Selesaikan Tukar Poin (Rp 0)' : 'Konfirmasi Bayar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
