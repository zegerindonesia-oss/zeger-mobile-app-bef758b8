import { useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Camera, Search, Loader2, SwitchCamera } from 'lucide-react';
import { MemberSearch } from './MemberSearch';
import { Badge } from '@/components/ui/badge';
import { PointsHistoryList } from './PointsHistoryList';
import {
  awardLoyaltyPoints as awardLoyaltyPointsCore,
  getLoyaltyEarnSettings,
  estimatePoints,
  type LoyaltyEarnSettings,
  DEFAULT_EARN_SETTINGS,
} from '@/lib/loyalty';

export interface LoyaltyMember {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  member_code: string | null;
  points: number | null;
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSelect: (member: LoyaltyMember) => void;
  /** Current bill amount — used to show the estimated points and the minimum-transaction guard. */
  amount?: number;
}

const SCANNER_ID = 'member-qr-reader';

export function MemberScanDialog({ open, onOpenChange, onSelect, amount = 0 }: Props) {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [camError, setCamError] = useState<string | null>(null);
  const [found, setFound] = useState<LoyaltyMember | null>(null);
  const [settings, setSettings] = useState<LoyaltyEarnSettings>(DEFAULT_EARN_SETTINGS);
  const scannerRef = useRef<any>(null);
  const lookupBusy = useRef(false);

  const stopScanner = async () => {
    try {
      if (scannerRef.current) {
        await scannerRef.current.stop();
        await scannerRef.current.clear();
      }
    } catch {
      /* ignore */
    }
    scannerRef.current = null;
    setScanning(false);
  };

  useEffect(() => {
    if (!open) stopScanner();
    if (open) {
      setFound(null);
      setCamError(null);
      getLoyaltyEarnSettings().then(setSettings);
    }
    return () => {
      stopScanner();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const lookup = async (value: string, scanned = false) => {
    let trimmed = value.trim();
    if (!trimmed || lookupBusy.current) return;
    lookupBusy.current = true;
    setLoading(true);
    try {
      // A scanned reward voucher (RDM…) resolves to its owner so the cashier sees all benefits.
      if (/^(RDM|PLN)/i.test(trimmed)) {
        const { data: rd } = await (supabase as any).rpc('lookup_redemption', { _code: trimmed });
        const r = Array.isArray(rd) ? rd[0] : rd;
        if (!r) { toast.error('Voucher tidak ditemukan'); return; }
        trimmed = r.member_id;
      }
      const { data, error } = await (supabase as any).rpc('lookup_member', { _code: trimmed });
      if (error) throw error;
      const member = Array.isArray(data) ? data[0] : data;
      if (!member) {
        toast.error('Member tidak ditemukan');
        return;
      }
      await stopScanner();
      if (scanned) {
        onSelect(member as LoyaltyMember);
        onOpenChange(false);
      } else setFound(member as LoyaltyMember);
      setCode('');
    } catch (e: any) {
      toast.error('Gagal mencari member: ' + e.message);
    } finally {
      lookupBusy.current = false;
      setLoading(false);
    }
  };

  const startScanner = async (preferred: 'environment' | 'user' = facing) => {
    setCamError(null);
    try {
      await stopScanner();
      setScanning(true);
      setFacing(preferred);
      const { Html5Qrcode } = await import('html5-qrcode');
      // Wait for DOM container to mount cleanly
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 80)));
      const el = document.getElementById(SCANNER_ID);
      if (!el) throw new Error('Container kamera belum siap');
      const scanner = new Html5Qrcode(SCANNER_ID);
      scannerRef.current = scanner;
      const cfg = { fps: 10, qrbox: { width: 220, height: 220 } };
      const onHit = (decoded: string) => { void lookup(decoded, true); };
      const fallback: 'environment' | 'user' = preferred === 'environment' ? 'user' : 'environment';

      try {
        await scanner.start({ facingMode: preferred }, cfg, onHit, () => {});
      } catch {
        try {
          await scanner.start({ facingMode: fallback }, cfg, onHit, () => {});
          setFacing(fallback);
        } catch {
          const cams = await Html5Qrcode.getCameras();
          if (!cams || cams.length === 0) throw new Error('Kamera tidak ditemukan di perangkat ini');
          await scanner.start(cams[0].id, cfg, onHit, () => {});
        }
      }
    } catch (e: any) {
      await stopScanner();
      const raw = String(e?.message || e || '');
      const denied = /NotAllowedError|Permission|denied|izin/i.test(raw);
      const msg = denied
        ? 'Izin kamera ditolak. Buka Pengaturan Tablet → Aplikasi → Flow F&B POS → Izin → aktifkan Kamera (atau update APK POS terbaru).'
        : 'Kamera tidak dapat dibuka di perangkat ini. Pastikan izin kamera aktif atau masukkan kode/no. HP manual.';
      setCamError(msg);
      toast.error(msg);
    }
  };

  const earnsPoints = amount >= settings.min_transaction;
  const estimated = estimatePoints(amount, settings);

  const confirmMember = () => {
    if (!found) return;
    onSelect(found);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Scan atau Cari Member</DialogTitle>
        </DialogHeader>
        {found ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
              <p className="font-semibold">{found.name || 'Member'}</p>
              <p className="text-xs text-muted-foreground">
                {found.member_code} {found.phone ? `• ${found.phone}` : ''}
              </p>
              <p className="mt-2 text-3xl font-bold text-primary">{found.points ?? 0}</p>
              <p className="text-xs text-muted-foreground">Saldo poin real-time</p>
              {amount > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <Badge variant="secondary" className="text-[10px]">
                    Estimasi +{estimated} poin
                  </Badge>
                  {!earnsPoints && settings.min_transaction > 0 && (
                    <Badge variant="outline" className="text-[10px] text-muted-foreground">
                      Min. dapat poin Rp{settings.min_transaction.toLocaleString('id-ID')} (tetap bisa tukar poin)
                    </Badge>
                  )}
                </div>
              )}
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold text-muted-foreground">Riwayat Poin Terakhir</p>
              <PointsHistoryList memberId={found.id} limit={5} />
            </div>

            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => setFound(null)}>
                Cari Lagi
              </Button>
              <Button className="flex-1" onClick={confirmMember}>
                Gunakan Member
              </Button>
            </div>
          </div>
        ) : (
        <div className="space-y-4">
          {scanning ? (
            <div className="space-y-2">
              <div id={SCANNER_ID} className="w-full min-h-[240px] overflow-hidden rounded-lg bg-black" />
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onClick={() => startScanner(facing === 'environment' ? 'user' : 'environment')}
                >
                  <SwitchCamera className="mr-1.5 h-4 w-4" />
                  Kamera {facing === 'environment' ? 'Depan' : 'Belakang'}
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => stopScanner()}>
                  Tutup Kamera
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <Button type="button" variant="secondary" className="w-full" onClick={() => startScanner(facing)}>
                <Camera className="mr-2 h-4 w-4" /> Scan QR Member
              </Button>
              {camError && (
                <p className="rounded-lg bg-destructive/10 px-3 py-2 text-[11px] text-destructive leading-snug">
                  {camError}
                </p>
              )}
            </div>
          )}

          <MemberSearch onSelect={(member) => { void stopScanner(); setFound(member); }} />
          <div className="flex gap-2">
            <Input
              placeholder="Kode member / no. HP"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') lookup(code);
              }}
            />
            <Button type="button" onClick={() => lookup(code)} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Scan QR Member / QR Voucher (RDM...) dari app customer pakai kamera atau scanner barcode, atau ketik kode member / nomor HP.
          </p>
        </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Awards points, falling back to the offline queue when there is no connection.
 * Returns the number of points awarded (0 when queued for later sync).
 */
export async function awardLoyaltyPoints(params: {
  memberId: string;
  amount: number;
  source: string;
  referenceId?: string | null;
  description?: string | null;
}): Promise<number> {
  const res = await awardLoyaltyPointsCore(params);
  if (res.queued) {
    toast.info('Offline: poin member akan disinkronkan otomatis saat internet kembali');
  }
  return res.points;
}