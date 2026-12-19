import { RefreshCw, CheckCircle2, CloudOff, Wifi, AlertTriangle, Clock } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { usePOSConnection } from '@/lib/pos-offline';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

/**
 * Tactile 3D recessed pill toggle switch with a raised matte white disc knob.
 * Green (knob right) = Online, Red (knob left) = Offline.
 */
export const LampBeacon3D = ({
  online,
  size = 24,
  syncing = false,
  className,
}: {
  online: boolean;
  size?: number;
  syncing?: boolean;
  className?: string;
}) => {
  // Derive pill dimensions proportionally from size (height ≈ size)
  const height = Math.max(24, Math.round(size));
  const width = Math.round(height * 1.88);
  const pad = Math.max(3, Math.round(height * 0.1));
  const knob = height - pad * 2;
  const travel = width - knob - pad * 2;

  return (
    <span
      className={cn(
        'pos-toggle3d relative inline-flex items-center rounded-full shrink-0 select-none transition-all duration-300',
        online ? 'is-online' : 'is-offline',
        syncing && 'is-syncing',
        className
      )}
      style={{ width, height, padding: pad }}
      aria-hidden
    >
      {/* Inner recessed track tint & depth */}
      <span className="pos-toggle3d-track absolute inset-0 rounded-full pointer-events-none" />
      {/* Raised 3D matte white disc knob */}
      <span
        className="pos-toggle3d-knob relative z-10 rounded-full flex items-center justify-center"
        style={{
          width: knob,
          height: knob,
          transform: `translateX(${online ? travel : 0}px)`,
        }}
      >
        {syncing && (
          <RefreshCw
            className="animate-spin text-emerald-600"
            style={{ width: Math.max(10, Math.round(knob * 0.48)), height: Math.max(10, Math.round(knob * 0.48)) }}
          />
        )}
      </span>
    </span>
  );
};

interface StatusLamp3DProps {
  compact?: boolean;
  className?: string;
}

/**
 * Header widget combining the 3D Online/Offline toggle switch, pending badge,
 * one-click Sync button when online, and a detailed sync popover.
 */
export const StatusLamp3D = ({ compact = false, className }: StatusLamp3DProps) => {
  const conn = usePOSConnection({
    onReconnectWithPending: (count) => {
      toast.success(`Koneksi kembali online! Ada ${count} transaksi offline — klik Sinkron untuk mengirim ke server.`, {
        duration: 6000,
      });
    },
  });

  const handleSync = async () => {
    if (!conn.online) {
      const reachable = await conn.checkNow();
      if (!reachable) {
        toast.error('Perangkat masih offline. Coba lagi setelah internet terhubung.');
        return;
      }
    }
    const r = await conn.sync();
    if (r.offline) {
      toast.error('Koneksi terputus saat sinkronisasi. Data tetap aman di perangkat.');
    } else if (r.failed > 0) {
      toast.warning(`${r.ok} terkirim, ${r.failed} gagal disinkronkan.`);
    } else if (r.ok > 0) {
      toast.success(`${r.ok} transaksi offline berhasil disinkronkan ke server!`);
    } else {
      toast.success('Semua data sudah sinkron dengan server.');
    }
  };

  const handleCheck = async () => {
    const ok = await conn.checkNow();
    if (ok) {
      toast.success(
        conn.pending > 0
          ? `Online! ${conn.pending} transaksi siap disinkronkan.`
          : 'Koneksi server normal (Online).'
      );
    } else {
      toast.error('Tidak ada koneksi ke server (Mode Offline aktif).');
    }
  };

  const fmtRp = (n: number) => `Rp${Math.round(Number(n) || 0).toLocaleString('id-ID')}`;

  return (
    <div className={cn('flex items-center gap-1.5 shrink-0', className)}>
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="pos-toggle3d-trigger group relative inline-flex items-center gap-2 rounded-full h-10 px-1.5 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            title={
              conn.online
                ? conn.pending > 0
                  ? `Online · ${conn.pending} transaksi menunggu sinkron`
                  : 'Online — terhubung ke server'
                : 'Offline — transaksi disimpan lokal'
            }
          >
            <LampBeacon3D online={conn.online} size={compact ? 26 : 28} syncing={conn.syncing} />
            <span
              className={cn(
                'text-xs font-extrabold tracking-tight whitespace-nowrap pr-1',
                compact ? 'hidden sm:inline' : 'hidden lg:inline',
                conn.online ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
              )}
            >
              {conn.syncing ? 'Sinkron…' : conn.online ? 'Online' : 'Offline'}
            </span>
            {conn.pending > 0 && (
              <span
                className={cn(
                  'h-5 min-w-5 px-1.5 rounded-full text-white text-[10px] font-extrabold tabular-nums grid place-items-center shadow-sm',
                  conn.online
                    ? 'bg-gradient-to-b from-amber-400 to-orange-500 shadow-orange-500/35'
                    : 'bg-gradient-to-b from-rose-500 to-red-600 shadow-red-600/35 animate-pulse'
                )}
              >
                {conn.pending > 99 ? '99+' : conn.pending}
              </span>
            )}
          </button>
        </PopoverTrigger>

        <PopoverContent align="end" className="w-[330px] rounded-2xl p-4 shadow-xl border">
          <div className="flex items-center gap-3">
            <LampBeacon3D online={conn.online} size={40} syncing={conn.syncing} />
            <div className="min-w-0 flex-1">
              <div className="font-extrabold text-base flex items-center gap-1.5">
                {conn.online ? 'Online' : 'Offline'}
              </div>
              <p className="text-xs text-muted-foreground leading-snug">
                {conn.online
                  ? 'Terhubung ke server. Data siap disinkronkan.'
                  : 'Mode lokal aktif — transaksi tersimpan di perangkat.'}
              </p>
            </div>
          </div>

          <div className="mt-3 rounded-xl border bg-muted/40 p-2.5 flex items-center justify-between text-xs">
            <span className="text-muted-foreground flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              Sinkron terakhir:{' '}
              <strong className="text-foreground">
                {conn.lastSync
                  ? conn.lastSync.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
                  : 'Belum ada'}
              </strong>
            </span>
            <button
              type="button"
              onClick={handleCheck}
              disabled={conn.checking}
              className="font-semibold text-primary hover:underline flex items-center gap-1 disabled:opacity-50"
            >
              <Wifi className={cn('h-3 w-3', conn.checking && 'animate-pulse')} />
              {conn.checking ? 'Cek…' : 'Cek'}
            </button>
          </div>

          <div className="mt-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span>Antrean Transaksi Offline</span>
              <span className={cn(conn.pending > 0 ? 'text-amber-600' : 'text-emerald-600')}>
                {conn.pending > 0 ? `${conn.pending} menunggu` : '0 (Semua sinkron)'}
              </span>
            </div>

            {conn.pending === 0 ? (
              <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/50 dark:bg-emerald-950/20 px-3 py-2.5 text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                Semua transaksi sudah tersimpan di pusat.
              </div>
            ) : (
              <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                {conn.sales.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-xl border bg-background px-3 py-2 text-xs flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold truncate">{s.tx?.transaction_number || s.id.slice(0, 8)}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {new Date(s.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                        {s.tx?.customer_name ? ` · ${s.tx.customer_name}` : ''}
                      </div>
                      {s.last_error && (
                        <div className="mt-0.5 text-[10px] text-destructive flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3 shrink-0" />
                          <span className="truncate">{s.last_error}</span>
                        </div>
                      )}
                    </div>
                    <div className="font-bold tabular-nums shrink-0">{fmtRp(s.tx?.total || 0)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-3 flex items-center justify-between rounded-xl border px-3 py-2">
            <div>
              <div className="text-xs font-semibold">Sinkron otomatis</div>
              <div className="text-[10px] text-muted-foreground">Kirim otomatis saat kembali online</div>
            </div>
            <Switch checked={conn.autoSync} onCheckedChange={conn.setAutoSync} />
          </div>

          <Button
            type="button"
            onClick={handleSync}
            disabled={conn.syncing}
            className={cn(
              'mt-3 w-full h-11 rounded-xl font-bold',
              conn.online
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-muted text-muted-foreground hover:bg-muted/80'
            )}
          >
            {conn.online ? (
              <RefreshCw className={cn('h-4 w-4 mr-2', conn.syncing && 'animate-spin')} />
            ) : (
              <CloudOff className="h-4 w-4 mr-2" />
            )}
            {conn.syncing
              ? 'Menyinkronkan…'
              : conn.pending > 0
                ? `Sinkron Sekarang (${conn.pending})`
                : 'Sinkron Data'}
          </Button>
        </PopoverContent>
      </Popover>

      {/* One-click prominent Sync button whenever online & there are pending offline sales */}
      {conn.online && conn.pending > 0 && (
        <button
          type="button"
          onClick={handleSync}
          disabled={conn.syncing}
          className="h-9 px-3 rounded-full bg-gradient-to-b from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 active:scale-95 text-white text-xs font-bold flex items-center gap-1.5 shadow-[0_4px_12px_rgba(16,185,129,0.35),inset_0_1px_0_rgba(255,255,255,0.35)] transition-all disabled:opacity-60 shrink-0"
          title="Kirim transaksi offline ke server sekarang"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', conn.syncing && 'animate-spin')} />
          <span>Sinkron ({conn.pending})</span>
        </button>
      )}
    </div>
  );
};
