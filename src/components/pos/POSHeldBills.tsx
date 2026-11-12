import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Clock, Trash2, Play } from 'lucide-react';

export interface HeldBill {
  id: string; label: string; order_type: string | null; customer_name: string | null;
  items: any[]; discount_bill: number; total: number; member_id: string | null; cashier_name: string | null; created_at: string;
}

const fmt = (n: number) => `Rp${Math.round(Number(n) || 0).toLocaleString('id-ID')}`;
const ago = (s: string) => { const m = Math.floor((Date.now() - new Date(s).getTime()) / 60000); return m < 1 ? 'baru saja' : m < 60 ? `${m} mnt lalu` : `${Math.floor(m / 60)} jam ${m % 60} mnt lalu`; };

/** Ask a label (customer name / tab name) before parking a non-table order. */
export function SaveHeldBillDialog({ open, onOpenChange, defaultLabel, onSave }: { open: boolean; onOpenChange: (o: boolean) => void; defaultLabel: string; onSave: (label: string) => Promise<void> }) {
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setLabel(defaultLabel); }, [open, defaultLabel]);
  const submit = async () => {
    if (!label.trim()) return toast.error('Isi nama pelanggan / nama bill');
    setBusy(true); try { await onSave(label.trim()); onOpenChange(false); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>Simpan sebagai Open Bill</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">Pesanan disimpan & dikirim ke dapur. Bayar nanti dari tombol Open Bill.</p>
        <Input autoFocus value={label} onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} placeholder="Contoh: Kak Budi / Tab 2" className="h-12" />
        <Button className="h-12" onClick={submit} disabled={busy}>Simpan Bill</Button>
      </DialogContent>
    </Dialog>
  );
}

/** List of parked bills for the branch — resume to cart or delete. */
export function HeldBillsDialog({ open, onOpenChange, branchId, onResume, refreshKey }: { open: boolean; onOpenChange: (o: boolean) => void; branchId: string | null; onResume: (b: HeldBill) => void; refreshKey: number }) {
  const [rows, setRows] = useState<HeldBill[]>([]);
  const load = async () => {
    if (!branchId) return;
    const { data, error } = await (supabase as any).from('pos_held_bills').select('*').eq('branch_id', branchId).order('created_at');
    if (error) toast.error(error.message); else setRows(data || []);
  };
  useEffect(() => { if (open) load(); }, [open, branchId, refreshKey]); // eslint-disable-line
  const remove = async (b: HeldBill) => {
    if (!window.confirm(`Hapus bill "${b.label}"?`)) return;
    await (supabase as any).from('pos_held_bills').delete().eq('id', b.id);
    load();
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>Open Bill ({rows.length})</DialogTitle></DialogHeader>
        {!rows.length && <p className="py-8 text-center text-sm text-muted-foreground">Belum ada bill tersimpan</p>}
        <div className="space-y-2">
          {rows.map((b) => (
            <div key={b.id} className="rounded-2xl border p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold truncate">{b.label}</p>
                  <p className="text-xs text-muted-foreground flex items-center gap-1"><Clock className="h-3 w-3" />{ago(b.created_at)} · {b.order_type || '-'} · {b.cashier_name || '-'}</p>
                  <p className="text-xs mt-1 line-clamp-2">{(b.items || []).map((i: any) => `${i.qty}× ${i.product_name}`).join(', ')}</p>
                </div>
                <p className="font-bold shrink-0">{fmt(b.total)}</p>
              </div>
              <div className="flex gap-2 mt-2">
                <Button className="flex-1 h-11" onClick={() => onResume(b)}><Play className="h-4 w-4 mr-1" />Lanjutkan / Bayar</Button>
                <Button variant="outline" className="h-11" onClick={() => remove(b)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
