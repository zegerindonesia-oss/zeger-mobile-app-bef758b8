import { useState } from 'react';
import { ImageIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';

/** Same persisted proof used by cashier review and customer order history. */
export function PaymentProof({ orderId, inline }: { orderId: string; inline?: boolean }) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const url = supabase.storage.from('payment-proofs').getPublicUrl(`app-orders/${orderId}.jpg`).data.publicUrl;
  if (inline) return failed ? <p className="text-sm text-destructive p-4">Bukti belum dapat dimuat.</p> :
    <a href={url} target="_blank" rel="noreferrer" className="block w-full"><img src={url} alt="Bukti bayar QRIS" className="max-h-[65dvh] w-full object-contain" onError={() => setFailed(true)} /></a>;
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => { setFailed(false); setOpen(true); }}>
        <ImageIcon className="mr-2 h-4 w-4" /> Lihat bukti bayar
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Bukti bayar QRIS</DialogTitle>
            <DialogDescription>Pesanan #{orderId.slice(0, 8).toUpperCase()} · Bukti yang diunggah pelanggan.</DialogDescription>
          </DialogHeader>
          {failed ? <p role="alert" className="text-sm text-destructive">Bukti belum dapat dimuat. Tutup lalu coba lagi.</p> :
            <img src={url} alt="Foto bukti pembayaran QRIS" className="max-h-[65dvh] w-full rounded-lg bg-muted object-contain" onError={() => setFailed(true)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}