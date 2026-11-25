import { useEffect, useState } from 'react';
import { MapPin, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCustomerLocation } from '@/hooks/useCustomerLocation';

export function CustomerLocationNotice() {
  const { status, message, requestLocation } = useCustomerLocation();
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => { void requestLocation(); }, [requestLocation]);
  if (dismissed || !['denied', 'unavailable'].includes(status)) return null;
  return <aside role="alert" className="cx-app fixed inset-x-3 top-4 z-[110] mx-auto max-w-lg rounded-2xl border border-destructive/30 bg-background p-4 shadow-lg">
    <div className="flex items-start gap-3">
      <MapPin className="mt-1 h-5 w-5 shrink-0 text-destructive" />
      <div className="min-w-0 flex-1"><p className="text-sm font-bold">Aktifkan lokasi</p><p className="mt-1 text-xs text-muted-foreground">{message}</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => void requestLocation()}>Coba lokasi lagi</Button>
      </div>
      <Button variant="ghost" size="icon" aria-label="Tutup pemberitahuan lokasi" onClick={() => setDismissed(true)}><X className="h-4 w-4" /></Button>
    </div>
  </aside>;
}