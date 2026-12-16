import { useState } from 'react';
import { ShieldCheck, MessageCircle, KeyRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { requestCustomerAccess } from '@/lib/customer-access';
import { waPhone } from '@/lib/crm-segments';

export function MemberAccess({ member }: { member: { id: string; name: string; phone: string | null } }) {
  const [open, setOpen] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ code: string; expires_at: string } | null>(null);
  const [error, setError] = useState('');
  const issue = async () => {
    if (!confirmed || busy) return;
    setBusy(true); setError(''); setResult(null);
    try { setResult(await requestCustomerAccess({ action: 'issue', memberId: member.id, ownershipConfirmed: true })); }
    catch (e) { setError(e instanceof Error ? e.message : 'Kode belum tersedia.'); }
    finally { setBusy(false); }
  };
  const message = result ? `Halo ${member.name}, kode aktivasi / pemulihan akun Zeger kamu: ${result.code}. Berlaku 15 menit, sekali pakai. Masukkan kode di Zeger App lalu buat PIN baru. Jangan bagikan kode atau PIN kepada orang lain.` : '';
  return <>
    <Button variant="outline" className="mt-4" disabled={!member.phone} onClick={() => { setOpen(true); setConfirmed(false); setResult(null); setError(''); }}><KeyRound className="h-4 w-4" />Aktivasi / Reset PIN</Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Bantuan akun member</DialogTitle><DialogDescription>{member.name} · {member.phone}</DialogDescription></DialogHeader>
        <p className="text-sm text-muted-foreground">Konfirmasi melalui WhatsApp dari nomor member atau pemeriksaan kepemilikan nomor langsung. Nama, struk, atau kode QR member saja tidak cukup.</p>
        <label className="flex items-start gap-3 text-sm"><Checkbox checked={confirmed} onCheckedChange={v => setConfirmed(v === true)} /><span>Kepemilikan nomor HP telah saya verifikasi.</span></label>
        {!result && <Button disabled={!confirmed || busy} onClick={issue}><ShieldCheck className="h-4 w-4" />{busy ? 'Menyiapkan…' : 'Buat kode sekali pakai'}</Button>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {result && <div className="space-y-3 border-t pt-4">
          <p className="text-center font-mono text-3xl font-bold text-primary">{result.code}</p>
          <p className="text-center text-xs text-muted-foreground">Berlaku sampai {new Date(result.expires_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })} WIB · Sekali pakai</p>
          <Button asChild className="w-full"><a href={`https://wa.me/${waPhone(member.phone)}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-4 w-4" />Buka pesan WhatsApp</a></Button>
          <p className="text-xs text-muted-foreground">Pesan masih berupa draft, belum terkirim. Poin dan riwayat tidak berubah.</p>
        </div>}
      </DialogContent>
    </Dialog>
  </>;
}