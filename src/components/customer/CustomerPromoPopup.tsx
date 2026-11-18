import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

const SEEN_KEY = 'zeger_cx_popup_seen_v1';
interface Popup { id: string; title: string; body: string | null; image_url: string | null; link: string | null }

/** Shows the newest Back Office broadcast marked as pop-up, once per device. */
export function CustomerPromoPopup() {
  const [item, setItem] = useState<Popup | null>(null);

  useEffect(() => {
    let alive = true;
    (supabase as any).from('customer_notifications')
      .select('id, title, body, image_url, link')
      .is('user_id', null).eq('show_popup', true)
      .order('created_at', { ascending: false }).limit(1)
      .then(({ data }: any) => {
        const n = data?.[0];
        if (!alive || !n) return;
        const seen: string[] = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]');
        if (seen.includes(n.id)) return;
        setItem(n);
        if ('Notification' in window && Notification.permission === 'granted') {
          try { new Notification(n.title, { body: n.body || undefined, icon: n.image_url || undefined }); } catch { /* ignore */ }
        }
      });
    return () => { alive = false; };
  }, []);

  if (!item) return null;
  const close = () => {
    const seen: string[] = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]');
    localStorage.setItem(SEEN_KEY, JSON.stringify([...seen, item.id].slice(-50)));
    setItem(null);
  };
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[hsl(var(--cx-shadow)/0.6)] p-6" onClick={close}>
      <div className="cx-card cx-rise relative w-full max-w-sm overflow-hidden rounded-[28px]" onClick={(e) => e.stopPropagation()}>
        <button onClick={close} aria-label="Tutup" className="cx-icon-btn absolute right-3 top-3 z-10 h-9 w-9"><X className="h-4 w-4" /></button>
        {item.image_url && <img src={item.image_url} alt="" className="max-h-[60vh] w-full object-cover" />}
        <div className="space-y-2 p-5">
          <p className="text-base font-extrabold">{item.title}</p>
          {item.body && <p className="whitespace-pre-line text-sm text-muted-foreground">{item.body}</p>}
          {item.link && (
            <button onClick={() => { window.open(item.link!, '_blank', 'noopener'); close(); }} className="cx-btn cx-btn-primary mt-2 w-full py-3 text-sm">Lihat promo</button>
          )}
        </div>
      </div>
    </div>
  );
}
