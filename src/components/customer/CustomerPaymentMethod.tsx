import { compressImage } from '@/lib/compress-image';
import { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowLeft, Check, Loader2, QrCode, ShieldCheck, Wallet, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { formatRupiah } from '@/lib/customer-art';
import { cn } from '@/lib/utils';
import qrisAsset from '@/assets/qris-zeger-kemiri.jpeg.asset.json';
import { Button } from '@/components/ui/button';
import { prepareQrImage, saveQrImage } from '@/lib/save-qr-image';
import { useCustomerOverlay } from '@/hooks/useCustomerNavigation';

interface CustomerPaymentMethodProps {
  orderId: string;
  totalAmount: number;
  orderType?: string;
  onBack: () => void;
  onSuccess: (paymentMethod?: string, invoiceUrl?: string) => void | Promise<void>;
}

const E_WALLETS = [
  { id: 'GOPAY', name: 'GoPay', note: 'Bayar lewat aplikasi Gojek', ring: 'from-emerald-400 to-emerald-600' },
  { id: 'SHOPEEPAY', name: 'ShopeePay / SPayLater', note: 'Saldo atau cicilan Shopee', ring: 'from-orange-400 to-orange-600' },
  { id: 'OVO', name: 'OVO', note: 'Saldo OVO & OVO Points', ring: 'from-violet-400 to-violet-600' },
  { id: 'JENIUSPAY', name: 'Jenius Pay', note: 'Bayar dengan $cashtag', ring: 'from-sky-400 to-sky-600' },
];

export default function CustomerPaymentMethod({
  orderId,
  totalAmount,
  orderType,
  onBack,
  onSuccess,
}: CustomerPaymentMethodProps) {
  const { toast } = useToast();
  const [selectedMethod, setSelectedMethod] = useState<string>('DOKU');
  const [loading, setLoading] = useState(false);
  const [showQRISModal, setShowQRISModal] = useState(false);
  const [qrString, setQrString] = useState('');
  const [qrState, setQrState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const doneRef = useRef(false);
  const [payUrl, setPayUrl] = useState('');
  const [payId, setPayId] = useState('');
  const [showStatic, setShowStatic] = useState(false);
  const [proof, setProof] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [qrFile, setQrFile] = useState<File | null>(null);
  const [savingQr, setSavingQr] = useState(false);
  const [qrRetry, setQrRetry] = useState(0);
  const [payStage, setPayStage] = useState<'idle' | 'loading' | 'done'>('idle');

  // Smooth Load -> Done morphing confirmation before navigating to success screen
  const finishWithDoneAnim = async (method?: string, invoiceUrl?: string) => {
    setPayStage('done');
    await new Promise((r) => window.setTimeout(r, 950));
    await onSuccess(method, invoiceUrl);
    setPayStage('idle');
  };
  useCustomerOverlay('payment-frame', Boolean(payUrl || showStatic || showQRISModal), () => { setPayUrl(''); setShowStatic(false); setShowQRISModal(false); });
  useEffect(() => {
    if (!showStatic) return;
    let cancelled = false;
    prepareQrImage(qrisAsset.url).then(file => { if (!cancelled) setQrFile(file); }).catch(() => { if (!cancelled) toast({ title: 'Gambar QR belum dapat diunduh', variant: 'destructive' }); });
    return () => { cancelled = true; };
  }, [showStatic, qrRetry]);
  const downloadQr = async () => {
    if (!qrFile) { setQrRetry(n => n + 1); return; }
    setSavingQr(true);
    try { await saveQrImage(qrFile); } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) toast({ title: 'Gambar QR gagal disimpan', description: 'Coba lagi.', variant: 'destructive' });
    } finally { setSavingQr(false); }
  };
  const proofInput = useRef<HTMLInputElement>(null);

  const confirmPaid = async () => {
    if (sending || doneRef.current) return;
    if (!proof) { toast({ title: 'Upload bukti bayar dulu', description: 'Lampirkan screenshot pembayaran ya.', variant: 'destructive' }); return; }
    setSending(true);
    setPayStage('loading');
    const small = await compressImage(proof).catch(() => proof);
    const { error } = await supabase.storage.from('payment-proofs').upload(`app-orders/${orderId}.jpg`, small, { upsert: true, contentType: 'image/jpeg' });
    if (error) { setSending(false); setPayStage('idle'); toast({ title: 'Upload gagal', description: error.message, variant: 'destructive' }); return; }
    const { error: submitError } = await supabase.rpc('submit_customer_qris_proof', { _order: orderId });
    if (submitError) { setSending(false); setPayStage('idle'); toast({ title: 'Pesanan belum terkirim', description: submitError.message, variant: 'destructive' }); return; }
    doneRef.current = true;
    setShowStatic(false);
    setSending(false);
    await finishWithDoneAnim('qris_manual');
  };

  // While the in-app checkout is open, confirm payment server-side and continue automatically.
  useEffect(() => {
    if (!payUrl || !payId) return;
    const t = setInterval(async () => {
      if (doneRef.current) return;
      const isDoku = selectedMethod === 'DOKU';
      const { data } = await supabase.functions.invoke(isDoku ? 'doku-payment' : 'mayar-payment', { body: isDoku ? { action: 'status', order_id: orderId } : { action: 'status', order_id: orderId, payment_id: payId } });
      if (data?.paid && !doneRef.current) { doneRef.current = true; setPayUrl(''); void finishWithDoneAnim(isDoku ? 'doku' : 'mayar'); }
    }, 3000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payUrl, payId]);

  const createQris = async () => {
    setQrState('loading');
    const { data, error } = await supabase.functions.invoke('midtrans-qris', { body: { action: 'create', order_id: orderId } });
    if (error || !data?.qr_string) {
      setQrState('error');
      toast({ title: 'QRIS gagal dibuat', description: data?.error || 'Coba lagi sebentar.', variant: 'destructive' });
      return;
    }
    setQrString(data.qr_string);
    setQrState('ready');
  };

  const checkStatus = async (manual = false) => {
    if (doneRef.current) return;
    const { data } = await supabase.functions.invoke('midtrans-qris', { body: { action: 'status', order_id: orderId } });
    if (data?.paid && !doneRef.current) {
      doneRef.current = true;
      setShowQRISModal(false);
      void finishWithDoneAnim('qris');
    } else if (manual) {
      toast({ title: 'Belum terbayar', description: 'Pembayaran belum kami terima. Tunggu sebentar ya.' });
    }
  };

  // Returning from Mayar: confirm payment and continue automatically.
  useEffect(() => {
    const pid = localStorage.getItem(`mayar_pay_${orderId}`);
    if (!pid) return;
    let n = 0;
    const tick = async () => {
      const { data } = await supabase.functions.invoke('mayar-payment', { body: { action: 'status', order_id: orderId, payment_id: pid } });
      if (data?.paid && !doneRef.current) { doneRef.current = true; localStorage.removeItem(`mayar_pay_${orderId}`); void finishWithDoneAnim('mayar'); }
    };
    tick();
    const t = setInterval(() => { if (++n > 40 || doneRef.current) clearInterval(t); else tick(); }, 4000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  const closeQris = () => { setShowQRISModal(false); setQrState('idle'); };

  // Poll payment status while the QR is shown, so the order continues automatically.
  useEffect(() => {
    if (!showQRISModal || qrState !== 'ready') return;
    const t = setInterval(() => checkStatus(), 4000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showQRISModal, qrState]);

  const handlePayment = async () => {
    if (!selectedMethod) {
      toast({ title: 'Pilih metode dulu', description: 'Tentukan cara pembayaran kamu.', variant: 'destructive' });
      return;
    }

    if (selectedMethod === 'QRIS') { setShowStatic(true); return; }
    if (selectedMethod === 'DOKU') {
      setLoading(true);
      setPayStage('loading');
      const returnUrl = `${window.location.origin}${window.location.pathname}?doku_order=${encodeURIComponent(orderId)}`;
      const { data, error } = await supabase.functions.invoke('doku-payment', {
        body: { action: 'create', order_id: orderId, return_url: returnUrl },
      });
      setLoading(false);
      if (data?.paid && !error) { void finishWithDoneAnim('voucher'); return; }
      setPayStage('idle');
      if (error || !data?.payment_url) {
        toast({ title: 'Pembayaran gagal dibuat', description: data?.error || 'Coba lagi sebentar.', variant: 'destructive' });
        return;
      }
      // Open DOKU Checkout as a top-level page (Akamai WAF on checkout.doku.com blocks cross-origin iframes on iOS/mobile)
      try {
        const existing = JSON.parse(localStorage.getItem('doku_pending_order') || '{}');
        localStorage.setItem('doku_pending_order', JSON.stringify({ ...existing, orderId, orderType: orderType || existing.orderType || 'outlet_pickup' }));
      } catch { /* ignore */ }
      window.location.assign(data.payment_url);
      return;
    }
    if (selectedMethod === 'MAYAR') {
      // Mayar hosted checkout: QRIS, e-wallet & VA; paid status confirmed server-side via webhook.
      setLoading(true);
      const { data, error } = await supabase.functions.invoke('mayar-payment', {
        body: { action: 'create', order_id: orderId, return_url: `${window.location.origin}/customer-app` },
      });
      if (error || !data?.payment_url) {
        setLoading(false);
        toast({ title: 'Pembayaran gagal dibuat', description: data?.error || 'Coba lagi sebentar.', variant: 'destructive' });
        return;
      }
      // Keep the customer inside the member app: show the Mayar checkout in an in-app frame.
      setPayId(data.payment_id);
      setPayUrl(data.payment_url);
      setLoading(false);
      return;
    }

    setLoading(true);

    try {
      const { data, error } = await supabase.functions.invoke('create-xendit-invoice', {
        body: { order_id: orderId, amount: totalAmount, payment_method: selectedMethod },
      });

      if (error) throw error;

      if (data?.invoice_url) {
        window.location.href = data.invoice_url;
      } else {
        onSuccess(selectedMethod);
      }
    } catch (error: any) {
      toast({
        title: 'Pembayaran gagal diproses',
        description: error.message || 'Coba lagi beberapa saat.',
        variant: 'destructive',
      });
      setLoading(false);
    }
  };

  return (
    <div className="cx-app min-h-screen bg-[hsl(var(--cx-canvas))]">
      <div className="mx-auto flex min-h-screen max-w-md flex-col">
        {/* Header */}
        <header className="cx-bar sticky top-0 z-20 flex items-center gap-3 px-4 py-3">
          <Button variant="ghost" size="icon" onClick={onBack} aria-label="Kembali" className="cx-icon-btn h-12 w-12 shrink-0 [&_svg]:size-5">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-extrabold">Metode Pembayaran</h1>
            <p className="text-[11px] text-muted-foreground">
              {orderType === 'outlet_delivery' ? 'Pesanan diantar' : 'Pesanan diambil di outlet'}
            </p>
          </div>
        </header>

        <main className="flex-1 space-y-5 px-5 pb-40 pt-4">
          {/* Amount */}
          <section className="cx-card cx-rise relative overflow-hidden rounded-[26px] bg-gradient-to-br from-zeger-dark to-zeger p-5 text-white">
            <div className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/10 blur-2xl" />
            <p className="relative text-[11px] font-semibold uppercase tracking-wide text-white/80">Total bayar</p>
            <p className="cx-num relative mt-1 text-3xl font-extrabold">{formatRupiah(totalAmount)}</p>
            <p className="relative mt-2 inline-flex items-center gap-1.5 text-[11px] text-white/85">
              <ShieldCheck className="h-3.5 w-3.5" /> Transaksi aman & terenkripsi
            </p>
          </section>

          {/* QRIS */}
          <section className="space-y-2.5">
            <h2 className="flex items-center gap-2 pl-1 text-sm font-extrabold">
              <QrCode className="h-4 w-4 text-zeger" /> QRIS
            </h2>
            <button
              type="button"
              onClick={() => setSelectedMethod('DOKU')}
              data-active={selectedMethod === 'DOKU'}
              className="cx-opt flex w-full items-center gap-3 rounded-[22px] p-3.5 text-left"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-zeger to-zeger-dark text-white shadow-md">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold">QRIS & Bayar Online (Otomatis)</span>
                <span className="block text-[11px] opacity-70">Semua bank & e-wallet (GoPay, OVO, DANA, ShopeePay), VA. Lunas otomatis</span>
              </span>
              <span className={cn(
                'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition',
                selectedMethod === 'DOKU' ? 'border-white bg-white/25' : 'border-[hsl(var(--cx-line))]',
              )}>
                {selectedMethod === 'DOKU' && <Check className="h-3.5 w-3.5" />}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedMethod('QRIS')}
              data-active={selectedMethod === 'QRIS'}
              className="cx-opt flex w-full items-center gap-3 rounded-[22px] p-3.5 text-left"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-md">
                <QrCode className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold">QRIS Alternatif (Upload Bukti)</span>
                <span className="block text-[11px] opacity-70">Scan / simpan QRIS langsung di aplikasi jika halaman bayar otomatis terkendala jaringan</span>
              </span>
              <span className={cn(
                'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition',
                selectedMethod === 'QRIS' ? 'border-white bg-white/25' : 'border-[hsl(var(--cx-line))]',
              )}>
                {selectedMethod === 'QRIS' && <Check className="h-3.5 w-3.5" />}
              </span>
            </button>
          </section>

          <p className="rounded-2xl bg-amber-50 px-4 py-3 text-[11px] leading-relaxed text-amber-900">
            <span className="font-bold">Pastikan saldo cukup.</span> Pesanan diproses setelah pembayaran berhasil dikonfirmasi.
          </p>
        </main>

        {/* Sticky footer */}
        <footer className="cx-bar fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md px-5 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-3">
          <button
            onClick={handlePayment}
            disabled={!selectedMethod || loading}
            className="cx-btn cx-btn-primary cx-btn-shimmer w-full py-4 text-sm"
          >
            {loading
              ? (<><Loader2 className="h-4 w-4 animate-spin" /> Memproses…</>)
              : (<>Bayar {formatRupiah(totalAmount)}</>)}
          </button>
        </footer>
      </div>

      {showStatic && (
        <div className="fixed inset-0 z-[70] flex flex-col overflow-y-auto bg-background">
          <div className="cx-bar cx-screen-header sticky top-0 z-10 flex items-center gap-3 px-4 py-3">
            <Button variant="ghost" size="icon" onClick={() => setShowStatic(false)} aria-label="Kembali" className="cx-icon-btn h-12 w-12 shrink-0 [&_svg]:size-5"><ArrowLeft className="h-5 w-5" /></Button>
            <p className="flex-1 text-sm font-extrabold">Bayar dengan QRIS</p>
          </div>
          <div className="mx-auto w-full max-w-md space-y-4 p-5 pb-[calc(env(safe-area-inset-bottom)+24px)]">
            <div className="rounded-[22px] bg-[hsl(var(--cx-rail))] p-4 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Transfer tepat</p>
              <p className="cx-num mt-1 text-3xl font-extrabold text-zeger">{formatRupiah(totalAmount)}</p>
              <button onClick={() => { navigator.clipboard?.writeText(String(Math.round(totalAmount))); toast({ title: 'Nominal disalin' }); }} className="cx-btn cx-btn-ghost mt-2 px-4 py-1.5 text-xs">Salin nominal</button>
            </div>
            <img src={qrisAsset.url} alt="QRIS Zeger Coffee" className="w-full rounded-[22px] border" />
            <Button variant="outline" onClick={downloadQr} disabled={savingQr} className="h-auto w-full py-3 text-sm">{savingQr ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}{qrFile ? 'Simpan gambar QR' : 'Siapkan unduhan QR'}</Button>
            <ol className="space-y-1.5 text-xs text-muted-foreground">
              <li>1. Scan / pilih gambar QR dari galeri di aplikasi bank atau e-wallet.</li>
              <li>2. Masukkan nominal <b>{formatRupiah(totalAmount)}</b> lalu bayar.</li>
              <li>3. Upload screenshot bukti bayar di bawah.</li>
            </ol>
            <input ref={proofInput} type="file" accept="image/*" className="hidden" onChange={(e) => setProof(e.target.files?.[0] || null)} />
            <Button variant="outline" disabled={sending} onClick={() => proofInput.current?.click()} className="h-auto w-full flex-col gap-1 border-2 border-dashed p-5 text-center text-sm">
              {proof ? <><Check className="h-5 w-5 text-zeger" /><span className="max-w-full break-all whitespace-normal font-bold">{proof.name}</span><span className="text-[11px] text-muted-foreground">Ketuk untuk ganti</span></> : <><span className="font-bold">Upload bukti bayar</span><span className="text-[11px] text-muted-foreground">Screenshot dari galeri</span></>}
            </Button>
            <Button onClick={confirmPaid} disabled={sending || !proof} className="cx-btn cx-btn-primary h-auto w-full py-4 text-sm">
              {sending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Mengirim bukti…</> : 'Kirim bukti & pesanan'}
            </Button>
            <p className="text-center text-xs text-muted-foreground">Menunggu pemeriksaan pembayaran oleh kasir.</p>
          </div>
        </div>
      )}

      {payUrl && (
        <div className="fixed inset-0 z-[70] flex flex-col bg-background">
          <div className="cx-bar cx-screen-header flex items-center gap-3 px-4 py-3">
            <Button variant="ghost" size="icon" onClick={() => setPayUrl('')} aria-label="Kembali" className="cx-icon-btn h-12 w-12 shrink-0 [&_svg]:size-5"><ArrowLeft className="h-5 w-5" /></Button>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-extrabold">Pembayaran Zeger</p>
              <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" /> Pesanan lanjut otomatis setelah bayar</p>
            </div>
            <p className="cx-num text-sm font-extrabold text-zeger">{formatRupiah(totalAmount)}</p>
          </div>
          <iframe src={payUrl} title="Pembayaran" className="w-full flex-1 border-0" allow="payment; clipboard-write" />
        </div>
      )}

      {/* QRIS modal */}
      {showQRISModal && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55 backdrop-blur-sm sm:items-center">
          <div className="cx-pop-in max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-[30px] bg-white sm:rounded-[30px]">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[hsl(var(--cx-line))] bg-white/90 px-5 py-4 backdrop-blur">
              <h2 className="text-base font-extrabold">Pembayaran QRIS</h2>
              <button
                onClick={closeQris}
                aria-label="Tutup"
                className="cx-icon-btn h-9 w-9"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-5 p-5">
              <div className="cx-card flex min-h-[260px] items-center justify-center rounded-[24px] bg-white p-4">
                {qrState === 'loading' && <Loader2 className="h-8 w-8 animate-spin text-zeger" />}
                {qrState === 'ready' && qrString && <QRCodeSVG value={qrString} size={240} level="M" includeMargin />}
                {qrState === 'error' && (
                  <div className="text-center text-sm text-muted-foreground">
                    <p>QRIS belum bisa dibuat.</p>
                    <button onClick={createQris} className="cx-btn cx-btn-ghost mt-3 px-4 py-2 text-xs">Coba lagi</button>
                  </div>
                )}
              </div>

              <div className="rounded-[22px] bg-[hsl(var(--cx-rail))] p-4 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Total pembayaran</p>
                <p className="cx-num mt-1 text-3xl font-extrabold text-zeger">{formatRupiah(totalAmount)}</p>
                {qrState === 'ready' && (
                  <p className="mt-2 flex items-center justify-center gap-2 text-xs font-semibold text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Menunggu pembayaran… berlaku 15 menit
                  </p>
                )}
              </div>

              <ol className="space-y-2 rounded-[22px] border border-[hsl(var(--cx-line))] p-4 text-xs leading-relaxed text-muted-foreground">
                {[
                  'Buka aplikasi e-wallet atau m-banking kamu',
                  'Pilih Scan QR lalu arahkan ke kode di atas (nominal otomatis)',
                  'Selesaikan pembayaran — pesanan langsung diproses otomatis',
                ].map((step, i) => (
                  <li key={i} className="flex gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-zeger text-[10px] font-bold text-white">{i + 1}</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>

              <div className="space-y-2 pb-[calc(env(safe-area-inset-bottom)+4px)]">
                <button
                  onClick={() => checkStatus(true)}
                  disabled={qrState !== 'ready'}
                  className="cx-btn cx-btn-primary w-full py-4 text-sm"
                >
                  Cek pembayaran
                </button>
                <button
                  onClick={closeQris}
                  className="cx-btn cx-btn-ghost w-full py-3 text-sm"
                >
                  Batal
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Load -> Done Morphing Payment Confirmation Overlay */}
      {payStage !== 'idle' && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-[#2A040E]/60 backdrop-blur-md animate-[cxFade_200ms_ease-out]">
          <div className="w-64 rounded-[30px] bg-white p-7 text-center shadow-2xl space-y-4">
            <div
              className={cn(
                'mx-auto flex h-20 w-20 items-center justify-center rounded-full transition-all duration-500',
                payStage === 'done'
                  ? 'bg-emerald-500 scale-105 shadow-[0_12px_30px_-8px_rgba(16,185,129,0.6)]'
                  : 'bg-[#FDF1F3]'
              )}
            >
              {payStage === 'loading' ? (
                <Loader2 className="h-10 w-10 animate-spin text-[#6E0D25]" />
              ) : (
                <svg viewBox="0 0 36 36" className="h-11 w-11 text-white" fill="none">
                  <path
                    d="M8 18.5 L15 25.5 L28.5 11.5"
                    stroke="currentColor"
                    strokeWidth="3.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="cx-check-draw"
                  />
                </svg>
              )}
            </div>
            <div>
              <p className="text-base font-extrabold text-[#2B0A12]">
                {payStage === 'loading' ? 'Memproses Pembayaran…' : 'Pembayaran Berhasil!'}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {payStage === 'loading' ? 'Mohon tunggu sebentar' : 'Pesanan kamu segera disiapkan'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
