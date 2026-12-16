import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { DEFAULT_THANK_YOU, memberPortalUrl, safeReviewUrl, type MessageContext } from '@/lib/member-marketing';
import { toast } from 'sonner';
import { Save, Copy } from 'lucide-react';
export function ThankYouSettings() {
  const [context, setContext] = useState<MessageContext | null>(null);
  const [template, setTemplate] = useState(DEFAULT_THANK_YOU);
  const [review, setReview] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { supabase.rpc('get_crm_message_context', {}).then(({ data, error }) => {
    if (error) return toast.error('Pengaturan pesan belum dapat dimuat');
    const c = data as unknown as MessageContext; setContext(c); setTemplate(c?.message_template || DEFAULT_THANK_YOU); setReview(c?.google_review_url || '');
  }); }, []);
  return <section className="border-y py-5 space-y-4"><h3 className="font-semibold">Pesan Terima Kasih & Ulasan</h3>
    {context && <div className="flex flex-wrap items-center gap-2"><a className="text-primary break-all text-sm" href={memberPortalUrl(context.slug)} target="_blank" rel="noreferrer">{memberPortalUrl(context.slug)}</a><Button size="icon" variant="ghost" aria-label="Salin link member" onClick={() => { navigator.clipboard.writeText(memberPortalUrl(context.slug)); toast.success('Link member disalin'); }}><Copy /></Button></div>}
    <label className="block text-sm space-y-2">Link Google Review<Input type="url" placeholder="https://…" value={review} onChange={e => setReview(e.target.value)} /></label>
    <label className="block text-sm space-y-2">Pesan<Textarea rows={7} value={template} onChange={e => setTemplate(e.target.value)} /></label>
    <p className="text-xs text-muted-foreground">{'{nama} · {usaha} · {transaksi} · {poin} · {member_link} · {review}'}</p>
    <Button disabled={!context || busy || !template.trim()} onClick={async () => {
      if (!context) return;
      if (review.trim() && !safeReviewUrl(review.trim())) return toast.error('Link ulasan harus menggunakan HTTPS');
      setBusy(true);
      const { error } = await supabase.from('crm_message_settings').upsert({ tenant_id: context.tenant_id, message_template: template.trim(), google_review_url: review.trim() });
      setBusy(false); if (error) toast.error('Tidak dapat menyimpan: ' + error.message); else toast.success('Pesan tersimpan');
    }}><Save />{busy ? 'Menyimpan…' : 'Simpan Pesan'}</Button>
  </section>;
}