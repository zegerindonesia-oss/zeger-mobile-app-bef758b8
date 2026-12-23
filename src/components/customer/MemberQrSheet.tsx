import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { supabase } from '@/integrations/supabase/client';
import { cxArt } from '@/lib/customer-art';
import { NativeBottomSheet } from './NativeBottomSheet';

interface Props { open: boolean; onClose: () => void; customerUser: any }

/** Member card shown to cashier/booth/rider so they can scan and award points. */
export function MemberQrSheet({ open, onClose, customerUser }: Props) {
  const [code, setCode] = useState<string | null>(customerUser?.member_code || null);
  const [points, setPoints] = useState<number>(customerUser?.points || 0);

  useEffect(() => {
    if (!open || !customerUser?.id) return;
    supabase.from('customer_users').select('member_code, points').eq('id', customerUser.id).maybeSingle()
      .then(({ data }) => {
        if (data?.member_code) setCode(data.member_code);
        if (data) setPoints(data.points || 0);
      });
  }, [open, customerUser?.id]);

  const value = code || customerUser?.id || '';
  return (
    <NativeBottomSheet open={open} onClose={onClose} title="QR Member">
      <p className="text-xs text-muted-foreground">
        Tunjukkan ke kasir outlet, booth Street, atau rider On The Wheels sebelum bayar supaya poin langsung masuk.
      </p>
      <div className="mx-auto mt-5 w-fit rounded-3xl border border-[hsl(var(--cx-line))] bg-white p-4 shadow-sm">
        {value ? <QRCodeSVG value={value} size={220} level="M" /> : <div className="h-[220px] w-[220px]" />}
      </div>
      <p className="cx-num mt-3 text-center text-lg font-extrabold tracking-[0.2em] text-[#3D0614]">{code || '—'}</p>
      <p className="text-center text-sm font-semibold">{customerUser?.name || 'Member'}</p>
      <div className="mt-4 flex items-center justify-center gap-2 rounded-2xl bg-zeger-soft py-2.5">
        <img src={cxArt.coin} alt="" className="h-6 w-6 object-contain" />
        <span className="cx-num text-sm font-bold text-[#4A0818]">{points.toLocaleString('id-ID')} Poin</span>
      </div>
    </NativeBottomSheet>
  );
}
