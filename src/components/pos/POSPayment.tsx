import { useState, useMemo, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
        <button
          key={m.value}
          type="button"
          onClick={() => onChange(m.value)}
          className={cn(
            'h-12 rounded-2xl px-3 text-sm font-bold truncate border transition-all active:scale-[0.97]',
            active
              ? 'bg-gradient-to-r from-[#FFF9F8] to-[#FFEAE6] text-[#3D0614] border-white shadow-lg shadow-black/20'
              : 'bg-white/12 text-white border-white/20 hover:bg-white/22 hover:border-white/35',
          )}
        >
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
  useEffect(() => { if (open) { setMethod1('cash'); setMixed(!!splitMode); setAmount1(total); setAmount2(0); } }, [open, total, splitMode]);
  useEffect(() => { if (method1 === 'cash' && !mixed) setAmount1(total); }, [method1, mixed, total]);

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
      <DialogContent className="pos-canvas w-[94vw] md:w-[82vw] max-w-4xl max-h-[92dvh] overflow-y-auto rounded-[2.25rem] bg-white/95 backdrop-blur-2xl border border-white p-2.5 md:p-3.5 shadow-2xl">
        {/* SVG clipPaths for sculpted Burgundy & Blush notches */}
        <svg width="0" height="0" className="absolute pointer-events-none" aria-hidden="true">
          <defs>
            <clipPath id="pos-pay-burgundy-curve" clipPathUnits="objectBoundingBox">
              <path d="M 0,0.05 Q 0,0 0.05,0 L 0.34,0 C 0.39,0 0.40,0.028 0.44,0.028 L 0.56,0.028 C 0.60,0.028 0.61,0 0.66,0 L 0.95,0 Q 1,0 1,0.05 L 1,0.95 Q 1,1 0.95,1 L 0.05,1 Q 0,1 0,0.95 Z" />
            </clipPath>
            <clipPath id="pos-pay-blush-curve" clipPathUnits="objectBoundingBox">
              <path d="M 0,0.16 Q 0,0 0.06,0 L 0.34,0 C 0.39,0 0.40,0.09 0.45,0.09 L 0.55,0.09 C 0.60,0.09 0.61,0 0.66,0 L 0.94,0 Q 1,0 1,0.16 L 1,0.84 Q 1,1 0.94,1 L 0.66,1 C 0.61,1 0.60,0.91 0.55,0.91 L 0.45,0.91 C 0.40,0.91 0.39,1 0.34,1 L 0.06,1 Q 0,1 0,0.84 Z" />
            </clipPath>
          </defs>
        </svg>

        {/* Upper Clean White Shelf */}
        <DialogHeader className="px-4 pt-2 pb-1">
          <DialogTitle className="text-lg md:text-xl font-bold text-[#2B0A12]">
            Pembayaran
          </DialogTitle>
        </DialogHeader>

        {/* Subtle center pill handle */}
        <div className="flex justify-center -mb-2 z-10 pointer-events-none">
          <span className="h-1 w-12 rounded-full bg-[#6E0D25]/20" />
        </div>

        {/* Sculpted Burgundy Liquid-Glass Payment Body */}
        <div
          className="text-white px-5 md:px-7 pt-7 pb-6 space-y-4"
          style={{
            background: 'linear-gradient(158deg, #8A102E 0%, #5C091F 52%, #3E0515 100%)',
            clipPath: 'url(#pos-pay-burgundy-curve)',
          }}
        >
          {/* Sculpted Blush-Cream Total Card */}
          <div
            className="px-6 py-5 text-center text-[#3D0614]"
            style={{
              background: 'linear-gradient(145deg, rgba(255, 246, 245, 0.98) 0%, rgba(255, 232, 229, 0.94) 100%)',
              clipPath: 'url(#pos-pay-blush-curve)',
            }}
          >
            <div className="text-xs md:text-sm font-semibold text-[#7D4B56]">
              {total === 0 ? 'Tukar Poin / Voucher Gratis' : 'Total Belanja'}
            </div>
            <div className="text-4xl md:text-6xl font-bold pos-number tracking-tight text-[#4A0818] mt-1">
              {fmt(total)}
            </div>
            {total === 0 && (
              <p className="mt-1.5 text-xs font-semibold text-emerald-700">
                Tidak ada biaya tambahan — langsung klik tombol konfirmasi di bawah.
              </p>
            )}
          </div>

          {total > 0 && (
            <div className="flex items-center justify-between rounded-2xl bg-white/10 border border-white/15 px-4 py-2.5">
              <Label className="text-sm font-semibold text-white cursor-pointer">
                Split Bill (1 nota, 2 metode bayar)
              </Label>
              <Switch checked={mixed} onCheckedChange={setMixed} />
            </div>
          )}

          {total > 0 && (
            <div className="space-y-2.5">
              <Label className="text-xs font-semibold uppercase tracking-wider text-rose-200/90">
                Metode 1
              </Label>
              <MethodGrid items={METHODS} value={method1} onChange={setMethod1} />
              {(mixed || method1 === 'cash') && (
                <>
                  <Input
                    type="text"
                    inputMode="numeric"
                    className="mt-2 h-15 py-3 rounded-2xl text-2xl md:text-3xl font-bold pos-number bg-white text-[#3D0614] placeholder:text-[#8E6570] border-2 border-white focus-visible:ring-[#FFE2C8] shadow-lg"
                    placeholder="Rp 0"
                    value={fmtDots(amount1)}
                    onChange={(e) => setAmount1(parseRp(e.target.value))}
                  />
                  {method1 === 'cash' && !mixed && (
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setAmount1(total)}
                        className={cn(
                          'h-12 md:h-14 rounded-2xl text-sm md:text-base font-bold transition-all active:scale-[0.97] shadow-md',
                          amount1 === total
                            ? 'bg-[#FFE2C8] text-[#3D0614] ring-2 ring-white'
                            : 'bg-white/95 text-[#3D0614] hover:bg-white'
                        )}
                      >
                        UANG PAS
                      </button>
                      {quickAmounts.map((a) => (
                        <button
                          key={a}
                          type="button"
                          onClick={() => setAmount1(a)}
                          className={cn(
                            'h-12 md:h-14 rounded-2xl text-sm md:text-base font-bold pos-number transition-all active:scale-[0.97] shadow-md',
                            amount1 === a
                              ? 'bg-[#FFE2C8] text-[#3D0614] ring-2 ring-white'
                              : 'bg-white/95 text-[#3D0614] hover:bg-white'
                          )}
                        >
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
            <div className="space-y-2.5 pt-1">
              <Label className="text-xs font-semibold uppercase tracking-wider text-rose-200/90">
                Metode 2
              </Label>
              <MethodGrid items={METHODS.filter((m) => m.value !== method1)} value={method2} onChange={setMethod2} />
              <Input
                type="text"
                inputMode="numeric"
                className="mt-2 h-15 py-3 rounded-2xl text-2xl md:text-3xl font-bold pos-number bg-white text-[#3D0614] placeholder:text-[#8E6570] border-2 border-white focus-visible:ring-[#FFE2C8] shadow-lg"
                placeholder="Rp 0"
                value={fmtDots(amount2)}
                onChange={(e) => setAmount2(parseRp(e.target.value))}
              />
            </div>
          )}

          {(method1 === 'cash' || mixed) && change > 0 && (
            <div className="rounded-2xl bg-[#FFE2C8] text-[#3D0614] px-5 py-3.5 flex justify-between items-center shadow-lg">
              <span className="text-base md:text-lg font-bold">Uang Kembali</span>
              <span className="text-3xl md:text-5xl font-bold pos-number tracking-tight">{fmt(change)}</span>
            </div>
          )}

          {/* Footer Action Pills */}
          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={processing}
              className="h-12 px-6 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/25 font-semibold text-sm transition active:scale-[0.97] disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={processing}
              className="h-12 px-7 rounded-full bg-gradient-to-r from-[#FFF9F8] to-[#FFEAE6] hover:from-white hover:to-[#FFF0EE] text-[#3D0614] font-extrabold text-sm md:text-base shadow-xl border border-white transition active:scale-[0.97] disabled:opacity-50"
            >
              {processing ? 'Memproses...' : total === 0 ? 'Selesaikan Tukar Poin (Rp 0)' : 'Konfirmasi Bayar ›'}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
