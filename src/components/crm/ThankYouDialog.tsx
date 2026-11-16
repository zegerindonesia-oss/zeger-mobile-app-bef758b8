import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { MessageCircle } from 'lucide-react';
import { whatsappDraftUrl } from '@/lib/member-marketing';
import { toast } from 'sonner';
export function ThankYouDialog({ phone, message, onClose }: { phone: string; message: string; onClose: () => void }) {
  const [draft, setDraft] = useState(message);
  return <Dialog open onOpenChange={v => { if (!v) onClose(); }}><DialogContent className="max-w-lg"><DialogHeader><DialogTitle>Nota & Ulasan WhatsApp</DialogTitle></DialogHeader><Textarea aria-label="Pesan WhatsApp" rows={12} value={draft} onChange={e => setDraft(e.target.value)} /><p className="text-xs text-muted-foreground">Pesan belum dikirim. Kirim satu-satu kepada pelanggan yang bersedia menerima pesan; hindari spam.</p><Button disabled={!draft.trim()} onClick={() => { const url = whatsappDraftUrl(phone, draft); if (!url) return toast.error('Nomor WhatsApp tidak valid'); window.open(url, '_blank', 'noopener,noreferrer'); }}><MessageCircle />Buka WhatsApp</Button></DialogContent></Dialog>;
}