import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import type { PlanStatus } from '@/lib/master-excel';
import type { ExcelKind, ExcelPlan } from './master-excel-io';

const STATUS: Record<PlanStatus, { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive' }> = {
  new: { label: 'Baru', variant: 'default' },
  update: { label: 'Perbarui', variant: 'secondary' },
  delete: { label: 'Hapus', variant: 'outline' },
  error: { label: 'Dilewati', variant: 'destructive' },
};

/** Template / Export / Import buttons with a row-by-row preview before anything is saved. */
export const ExcelBulkButtons = ({ kind, title, onDone }: { kind: ExcelKind; title: string; onDone: () => void }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState('');
  const [plan, setPlan] = useState<ExcelPlan | null>(null);
  const [failed, setFailed] = useState<string[]>([]);

  const run = async (name: string, fn: () => Promise<void>) => {
    setBusy(name);
    try { await fn(); } catch (e: any) { toast.error(e?.message || 'Gagal memproses file Excel'); }
    setBusy('');
  };

  const pick = (file: File) => run('import', async () => {
    const next = await kind.parse(file);
    if (fileRef.current) fileRef.current.value = '';
    if (!next.items.length) { toast.error('Tidak ada baris data di file ini'); return; }
    setFailed([]); setPlan(next);
  });

  const ready = plan ? plan.items.filter((i) => i.status !== 'error').length : 0;
  const skipped = plan ? plan.items.length - ready : 0;

  const save = () => plan && run('save', async () => {
    const errors = await plan.apply();
    onDone();
    if (errors.length) { setFailed(errors); toast.error(`${errors.length} baris gagal disimpan`); return; }
    toast.success(`${ready} baris tersimpan${skipped ? `, ${skipped} dilewati` : ''}`);
    setPlan(null);
  });

  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" size="sm" disabled={!!busy} onClick={() => run('template', kind.template)}><FileSpreadsheet className="h-4 w-4 mr-1" />Template Excel</Button>
      <Button variant="outline" size="sm" disabled={!!busy} onClick={() => run('export', kind.exportData)}><Download className="h-4 w-4 mr-1" />Export Excel</Button>
      <Button variant="outline" size="sm" disabled={!!busy} onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4 mr-1" />{busy === 'import' ? 'Membaca…' : 'Import Excel'}</Button>
      <input ref={fileRef} type="file" accept=".xlsx,.xls" className="hidden" aria-label={`File Excel ${title}`} onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />

      <Dialog open={!!plan} onOpenChange={(o) => !o && busy !== 'save' && setPlan(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Periksa Import {title}</DialogTitle>
            <DialogDescription>{ready} baris siap disimpan{skipped ? `, ${skipped} baris dilewati karena perlu diperbaiki` : ''}. Belum ada yang berubah sampai Anda menekan Simpan.</DialogDescription>
          </DialogHeader>
          {failed.length > 0 && (
            <div className="rounded-lg border border-destructive/40 p-3 text-sm max-h-32 overflow-auto">
              <p className="font-medium mb-1">{failed.length} baris gagal disimpan:</p>
              {failed.map((l, i) => <p key={i} className="text-muted-foreground break-words">• {l}</p>)}
            </div>
          )}
          <div className="flex-1 min-h-0 overflow-y-auto rounded-md border divide-y">
            {plan?.items.map((it, i) => (
              <div key={i} className="flex items-start gap-2 p-2 text-sm">
                <Badge variant={STATUS[it.status].variant} className="shrink-0">{STATUS[it.status].label}</Badge>
                <div className="min-w-0">
                  <p className="break-words">{it.label}</p>
                  {it.note && <p className={`text-xs break-words ${it.status === 'error' ? 'text-destructive' : 'text-muted-foreground'}`}>{it.note}</p>}
                </div>
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" disabled={busy === 'save'} onClick={() => setPlan(null)}>{failed.length ? 'Tutup' : 'Batal'}</Button>
            {!failed.length && <Button disabled={!ready || busy === 'save'} onClick={save}>{busy === 'save' ? 'Menyimpan…' : `Simpan ${ready} baris`}</Button>}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};
