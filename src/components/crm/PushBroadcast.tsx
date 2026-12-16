import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Bell, Loader2, Send, Trash2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface Row { id: string; title: string; body: string | null; image_url: string | null; show_popup: boolean; created_at: string }

/** Back Office broadcast: shows in every member's bell + optional pop-up in PWA/APK. */
export function PushBroadcast() {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [link, setLink] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [popup, setPopup] = useState(true);
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);

  const load = async () => {
    const { data } = await (supabase as any).from('customer_notifications')
      .select('id, title, body, image_url, show_popup, created_at').is('user_id', null)
      .order('created_at', { ascending: false }).limit(20);
    setRows(data || []);
  };
  useEffect(() => { load(); }, []);

  const send = async () => {
    if (!title.trim()) { toast.error('Judul wajib diisi'); return; }
    setBusy(true);
    try {
      let image_url: string | null = null;
      if (file) {
        const path = `broadcast/${Date.now()}-${file.name.replace(/[^a-z0-9.]/gi, '_')}`;
        const { error } = await supabase.storage.from('product-images').upload(path, file, { upsert: true });
        if (error) throw error;
        image_url = supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl;
      }
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await (supabase as any).from('customer_notifications').insert({
        title: title.trim(), body: body.trim() || null, link: link.trim() || null,
        image_url, show_popup: popup, user_id: null, created_by: user?.id ?? null,
      });
      if (error) throw error;
      toast.success('Notifikasi terkirim ke semua member');
      setTitle(''); setBody(''); setLink(''); setFile(null);
      load();
    } catch (e: any) {
      toast.error('Gagal mengirim', { description: e.message });
    } finally { setBusy(false); }
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from('customer_notifications').delete().eq('id', id);
    if (error) toast.error(error.message); else load();
  };

  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><Bell className="h-5 w-5" />Kirim Notifikasi & Pop-up ke Aplikasi Member</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <Input placeholder="Judul, mis. Promo Buy 1 Get 1 hari ini!" value={title} onChange={(e) => setTitle(e.target.value)} />
        <Textarea placeholder="Isi pesan" value={body} onChange={(e) => setBody(e.target.value)} />
        <Input placeholder="Link tujuan (opsional)" value={link} onChange={(e) => setLink(e.target.value)} />
        <div className="space-y-1"><Label>Gambar (opsional)</Label><Input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} /></div>
        <div className="flex items-center gap-2"><Switch checked={popup} onCheckedChange={setPopup} id="bc-popup" /><Label htmlFor="bc-popup">Tampilkan sebagai pop-up saat member membuka aplikasi</Label></div>
        <Button onClick={send} disabled={busy}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}Kirim ke semua member</Button>
        <p className="text-xs text-muted-foreground">Pesan masuk ke lonceng notifikasi di aplikasi (PWA & APK). Pop-up muncul sekali per HP saat aplikasi dibuka.</p>
        {rows.length > 0 && (
          <div className="divide-y rounded-md border">
            {rows.map((r) => (
              <div key={r.id} className="flex items-center gap-3 p-3">
                {r.image_url && <img src={r.image_url} alt="" className="h-10 w-10 rounded object-cover" />}
                <div className="min-w-0 flex-1"><p className="truncate font-medium">{r.title}</p>
                  <p className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString('id-ID')}{r.show_popup ? ' · Pop-up' : ''}</p></div>
                <Button size="icon" variant="ghost" onClick={() => remove(r.id)} aria-label="Hapus"><Trash2 className="h-4 w-4" /></Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
