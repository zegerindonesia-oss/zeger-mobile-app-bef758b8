import { fetchMemberBenefits } from '@/components/loyalty/MemberBenefits';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Check, Clock, Copy, Gift, Percent, Tag, Ticket, Truck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { cxArt, formatRupiah } from '@/lib/customer-art';
import { voucherHeadline, voucherKind, voucherStub } from '@/lib/customer-voucher';

interface Voucher {
  id: string;
  code: string;
  description: string | null;
  discount_type: string;
  discount_value: number;
  min_order: number | null;
  valid_from: string | null;
  valid_until: string;
}

interface UserVoucher {
  id: string;
  voucher_id: string;
  is_used: boolean;
  claimed_at: string;
  used_at?: string | null;
  voucher: Voucher | null;
}

interface Redemption {
  id: string;
  reward_name: string;
  code: string;
  points_spent: number;
  status: string;
  expires_at: string | null;
}

const todayJakarta = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());

const daysLeft = (iso: string) => {
  const end = new Date(`${String(iso).slice(0, 10)}T23:59:59+07:00`).getTime();
  return Math.ceil((end - Date.now()) / 86400000);
};

export function CustomerVouchers({ customerUser }: { customerUser: any }) {
  const { toast } = useToast();
  const [available, setAvailable] = useState<Voucher[]>([]);
  const [mine, setMine] = useState<UserVoucher[]>([]);
  const [rewards, setRewards] = useState<Redemption[]>([]);
  const [tab, setTab] = useState<'available' | 'mine'>('available');
  const [promoCode, setPromoCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const today = todayJakarta();
    const [{ data: av }, { data: mv }, { data: rd }] = await Promise.all([
      supabase.from('customer_vouchers').select('*').eq('is_active', true).gte('valid_until', today).order('discount_value', { ascending: false }),
      customerUser?.id
        ? supabase.from('customer_user_vouchers').select('*, voucher:customer_vouchers(*)').eq('user_id', customerUser.id).order('claimed_at', { ascending: false })
        : Promise.resolve({ data: [] as any[] }),
      customerUser?.id
        ? fetchMemberBenefits(customerUser.id).then(data => ({data:data.map(b => ({...b,points_spent:0}))}))
        : Promise.resolve({ data: [] as any[] }),
    ]);
    setAvailable((av as Voucher[]) || []);
    setMine((mv as UserVoucher[]) || []);
    setRewards((rd as Redemption[]) || []);
    setLoading(false);
  }, [customerUser?.id]);

  useEffect(() => { load(); const timer = setInterval(() => {void load();},15000); const refresh=()=>{void load();}; window.addEventListener('focus',refresh); return () => {clearInterval(timer);window.removeEventListener('focus',refresh);}; }, [load]);

  const claimedIds = useMemo(() => new Set(mine.map((m) => m.voucher_id)), [mine]);
  const activeMine = useMemo(() => mine.filter((m) => !m.is_used && m.voucher && daysLeft(m.voucher.valid_until) > 0), [mine]);
  const usedMine = useMemo(() => mine.filter((m) => m.is_used || !m.voucher || daysLeft(m.voucher.valid_until) <= 0), [mine]);
  const activeRewards = useMemo(() => rewards.filter((r) => r.status === 'active'), [rewards]);

  const claim = async (voucher: Voucher) => {
    if (!customerUser?.id) return;
    if (claimedIds.has(voucher.id)) {
      toast({ title: 'Sudah diklaim', description: 'Voucher ini sudah ada di Voucher Saya' });
      setTab('mine');
      return;
    }
    setBusy(true);
    const { error } = await (supabase as any).rpc('claim_voucher', { _voucher_id: voucher.id });
    setBusy(false);
    if (error) { toast({ title: 'Gagal klaim', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Voucher diklaim!', description: `${voucher.code} siap dipakai di kasir & aplikasi` });
    setTab('mine');
    load();
  };

  const claimByCode = async () => {
    const code = promoCode.trim().toUpperCase();
    if (!code) return;
    setBusy(true);
    const { data, error } = await supabase
      .from('customer_vouchers').select('*')
      .eq('code', code).eq('is_active', true).gte('valid_until', todayJakarta()).maybeSingle();
    setBusy(false);
    if (error || !data) {
      toast({ title: 'Kode tidak berlaku', description: 'Kode promo salah atau masa berlakunya habis', variant: 'destructive' });
      return;
    }
    setPromoCode('');
    claim(data as Voucher);
  };

  const copy = (code: string) => {
    navigator.clipboard?.writeText(code);
    toast({ title: 'Kode disalin', description: code });
  };

  return (
    <div className="mx-auto min-h-screen max-w-md bg-[hsl(var(--cx-canvas))] pb-28">
      <header className="cx-bar sticky top-0 z-20 px-4 pb-3 pt-4">
        <h1 className="text-2xl font-extrabold">Voucher & Promo</h1>
        <p className="mt-0.5 text-xs text-muted-foreground">Klaim sekali, pakai di outlet mana pun</p>
        <div className="cx-seg mt-3 grid grid-cols-2 gap-1">
          <button onClick={() => setTab('available')} data-active={tab === 'available'} className="cx-seg-item py-2.5 text-xs">
            Tersedia ({available.length})
          </button>
          <button onClick={() => setTab('mine')} data-active={tab === 'mine'} className="cx-seg-item py-2.5 text-xs">
            Voucher Saya ({activeMine.length + activeRewards.length})
          </button>
        </div>
      </header>

      {/* Promo code */}
      <section className="px-4 pt-4">
        <div className="cx-card flex items-center gap-2 rounded-[22px] p-2 pl-4">
          <Tag className="h-[18px] w-[18px] shrink-0 text-zeger" />
          <input
            value={promoCode}
            onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
            onKeyDown={(e) => e.key === 'Enter' && claimByCode()}
            placeholder="Punya kode promo? Masukkan di sini"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          <button onClick={claimByCode} disabled={busy || !promoCode.trim()} className="cx-btn cx-btn-primary px-5 py-2 text-xs">
            Klaim
          </button>
        </div>
      </section>

      {loading ? (
        <div className="space-y-3 p-4">{[0, 1, 2].map((i) => <div key={i} className="cx-shimmer h-[118px] rounded-[20px]" />)}</div>
      ) : tab === 'available' ? (
        <section className="space-y-3 p-4">
          {available.length === 0 ? (
            <Empty icon={Ticket} title="Belum ada voucher" desc="Voucher baru biasanya hadir tiap awal bulan. Cek lagi nanti ya!" />
          ) : (
            available.map((v) => (
              <VoucherTicket
                key={v.id}
                voucher={v}
                claimed={claimedIds.has(v.id)}
                busy={busy}
                onClaim={() => claim(v)}
                onCopy={() => copy(v.code)}
              />
            ))
          )}
        </section>
      ) : (
        <section className="space-y-3 p-4">
          {activeRewards.length > 0 && (
            <>
              <h2 className="pt-1 text-sm font-extrabold text-[#2B0A12]">Hadiah dari Poin</h2>
              {activeRewards.map((r) => (
                <article
                  key={r.id}
                  className="relative flex overflow-hidden rounded-[22px] text-white shadow-[0_14px_30px_-14px_rgba(74,8,24,0.45)] transition-transform active:scale-[0.98]"
                  style={{ background: 'linear-gradient(135deg, #9E1432 0%, #6E0D25 58%, #470617 100%)' }}
                >
                  {/* Right-edge semicircular coupon cutout notch */}
                  <span aria-hidden className="pointer-events-none absolute -right-3.5 top-1/2 -translate-y-1/2 h-7 w-7 rounded-full bg-[hsl(var(--cx-canvas))]" />

                  {/* Left stub with dashed vertical perforation */}
                  <div className="flex w-[98px] shrink-0 flex-col items-center justify-center gap-1 border-r-2 border-dashed border-white/25 p-3 text-center">
                    <img src={cxArt.coin} alt="" aria-hidden className="h-12 w-12 object-contain drop-shadow-md" width={640} height={640} />
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#FFE2C8]">REWARD</span>
                  </div>

                  {/* Right body */}
                  <div className="flex min-w-0 flex-1 flex-col justify-between py-3.5 pl-4 pr-6">
                    <div>
                      <p className="text-[15px] font-extrabold leading-tight text-white line-clamp-2">{r.reward_name}</p>
                      <p className="mt-1 text-[11px] text-rose-100/80">
                        {r.expires_at ? `Berlaku s/d ${new Date(r.expires_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Tunjukkan kode ini ke kasir'}
                      </p>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="cx-num text-lg font-extrabold text-white">
                        {r.points_spent > 0 ? `${r.points_spent} pts` : 'Gratis'}
                      </span>
                      <button
                        onClick={() => copy(r.code)}
                        className="inline-flex items-center gap-1 rounded-full bg-white px-3.5 py-1 text-xs font-extrabold text-[#4A0818] shadow-sm active:scale-95 transition"
                      >
                        {r.code} <Copy className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </>
          )}

          <h2 className="pt-1 text-sm font-extrabold">Voucher Belanja</h2>
          {activeMine.length === 0 ? (
            <Empty icon={Gift} title="Belum ada voucher aktif" desc="Klaim dulu voucher di tab Tersedia, lalu pakai saat checkout." />
          ) : (
            activeMine.map((m) => (
              <VoucherTicket key={m.id} voucher={m.voucher!} owned onCopy={() => copy(m.voucher!.code)} />
            ))
          )}

          {usedMine.length > 0 && (
            <>
              <h2 className="pt-3 text-sm font-extrabold text-muted-foreground">Belum Bisa Dipakai</h2>
              {usedMine.map((m) =>
                m.voucher ? (
                  <VoucherTicket key={m.id} voucher={m.voucher} owned dim used={m.is_used} onCopy={() => copy(m.voucher!.code)} />
                ) : null,
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}

function VoucherTicket({
  voucher, claimed, owned, dim, used, busy, onClaim, onCopy,
}: {
  voucher: Voucher; claimed?: boolean; owned?: boolean; dim?: boolean; used?: boolean; busy?: boolean;
  onClaim?: () => void; onCopy?: () => void;
}) {
  const kind = voucherKind(voucher);
  const stub = voucherStub(voucher);
  const left = daysLeft(voucher.valid_until);
  return (
    <article
      className={cn(
        'relative flex overflow-hidden rounded-[22px] text-white transition-transform active:scale-[0.98]',
        dim ? 'opacity-65 grayscale-[0.4]' : 'shadow-[0_14px_30px_-14px_rgba(74,8,24,0.45)]'
      )}
      style={{
        background: dim
          ? 'linear-gradient(135deg, #645359 0%, #4A3B40 100%)'
          : 'linear-gradient(135deg, #9E1432 0%, #6E0D25 58%, #470617 100%)',
      }}
    >
      {/* Signature right-edge semicircular cutout notch (Reference Image #4) */}
      <span
        aria-hidden
        className="pointer-events-none absolute -right-3.5 top-1/2 -translate-y-1/2 h-7 w-7 rounded-full bg-[hsl(var(--cx-canvas))]"
      />

      {/* Left stub with dashed vertical perforation */}
      <div className="flex w-[98px] shrink-0 flex-col items-center justify-center gap-1 border-r-2 border-dashed border-white/25 p-3 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-[#FFE2C8] backdrop-blur-sm">
          {kind === 'percentage' ? (
            <Percent className="h-6 w-6" />
          ) : kind === 'shipping' ? (
            <Truck className="h-6 w-6" />
          ) : (
            <Ticket className="h-6 w-6" />
          )}
        </span>
        <span className="text-[10px] font-bold uppercase tracking-wider text-rose-100/85">
          {stub.sub}
        </span>
      </div>

      {/* Right coupon body */}
      <div className="flex min-w-0 flex-1 flex-col justify-between py-3.5 pl-4 pr-6">
        <div>
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 flex-1 text-[15px] font-extrabold leading-tight text-white line-clamp-2">
              {voucherHeadline(voucher)}
            </p>
            {used && (
              <span className="shrink-0 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold text-white">
                Terpakai
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] text-rose-100/80">
            {(voucher.min_order || 0) > 0 ? `Min. ${formatRupiah(voucher.min_order || 0)} · ` : ''}
            {left > 0 ? `Sisa ${left} hari` : 'Berakhir'}
          </p>
        </div>

        {/* Bottom row: Big Value left + Crisp White Pill CTA right */}
        <div className="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onCopy}
            className="min-w-0 text-left"
            title="Salin kode voucher"
          >
            <span className="cx-num block text-xl font-extrabold leading-none text-white">
              {stub.big}
            </span>
            <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-[#FFE2C8]">
              {voucher.code} <Copy className="h-2.5 w-2.5" />
            </span>
          </button>

          {owned ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-extrabold text-[#4A0818] shadow-sm">
              <Check className="h-3.5 w-3.5 text-emerald-600" /> Siap pakai
            </span>
          ) : (
            <button
              onClick={onClaim}
              disabled={busy || claimed || left <= 0}
              className={cn(
                'shrink-0 rounded-full px-4 py-1.5 text-xs font-extrabold shadow-sm transition active:scale-95 disabled:opacity-60',
                claimed
                  ? 'bg-white/20 text-white'
                  : 'bg-white text-[#4A0818] hover:bg-[#FFF5F4]'
              )}
            >
              {claimed ? 'Diklaim' : 'Klaim'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function Empty({ icon: Icon, title, desc }: { icon: typeof Gift; title: string; desc: string }) {
  return (
    <div className="cx-card flex flex-col items-center rounded-[26px] px-6 py-12 text-center">
      <span className="cx-stage flex h-16 w-16 items-center justify-center rounded-full">
        <Icon className="h-8 w-8 text-zeger" />
      </span>
      <p className="mt-3 text-sm font-extrabold">{title}</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{desc}</p>
    </div>
  );
}

export default CustomerVouchers;
