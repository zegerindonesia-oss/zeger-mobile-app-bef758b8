import { useId } from 'react';
import { RefreshCw, CheckCircle2, CloudOff, Wifi, AlertTriangle, Clock } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { usePOSConnection } from '@/lib/pos-offline';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

/**
 * Photorealistic 3D glossy domed LED indicator lamp inside a brushed metallic bezel.
 * Green = Online, Red = Offline.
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
  const id = useId().replace(/:/g, '');
  const palette = online
    ? {
        core: '#DCFCE7',
        mid: '#4ADE80',
        body: '#16A34A',
        deep: '#064E3B',
        rim: '#052E16',
        glow: '#22C55E',
      }
    : {
        core: '#FFE4E6',
        mid: '#FB7185',
        body: '#DC2626',
        deep: '#7F1D1D',
        rim: '#450A0A',
        glow: '#EF4444',
      };

  return (
    <span
      className={cn(
        'relative inline-flex items-center justify-center shrink-0 pos-lamp3d',
        online ? 'is-online' : 'is-offline',
        syncing && 'is-syncing',
        className
      )}
      style={{ width: size, height: size }}
      aria-hidden
    >
      {/* Ambient LED halo */}
      <span
        className={cn(
          'absolute inset-[-2px] rounded-full pointer-events-none transition-all duration-300',
          online ? 'pos-lamp-halo-green' : 'pos-lamp-halo-red'
        )}
      />
      <svg width={size} height={size} viewBox="0 0 48 48" className="relative z-10 overflow-visible">
        <defs>
          {/* Brushed metallic outer bezel */}
          <linearGradient id={`bez${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="22%" stopColor="#CBD5E1" />
            <stop offset="52%" stopColor="#64748B" />
            <stop offset="78%" stopColor="#94A3B8" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>
          {/* Inner recessed dark collar */}
          <linearGradient id={`col${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0F172A" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>
          {/* Glossy domed glass lens */}
          <radialGradient id={`dom${id}`} cx="38%" cy="32%" r="68%">
            <stop offset="0%" stopColor={palette.core} />
            <stop offset="24%" stopColor={palette.mid} />
            <stop offset="60%" stopColor={palette.body} />
            <stop offset="88%" stopColor={palette.deep} />
            <stop offset="100%" stopColor={palette.rim} />
          </radialGradient>
          {/* Inner subsurface bounce light at bottom */}
          <radialGradient id={`bnc${id}`} cx="52%" cy="82%" r="42%">
            <stop offset="0%" stopColor={palette.mid} stopOpacity="0.65" />
            <stop offset="100%" stopColor={palette.mid} stopOpacity="0" />
          </radialGradient>
          {/* Top crisp specular glass highlight */}
          <linearGradient id={`spc${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.08" />
          </linearGradient>
          <filter id={`shd${id}`} x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="0" dy="2" stdDeviation="2.2" floodColor="#0F172A" floodOpacity="0.38" />
          </filter>
        </defs>

        {/* Metallic outer ring */}
        <circle cx="24" cy="24" r="22" fill={`url(#bez${id})`} filter={`url(#shd${id})`} />
        {/* Fine inner chrome bevel */}
        <circle cx="24" cy="24" r="19" fill={`url(#col${id})`} />
        {/* Glass dome */}
        <circle cx="24" cy="24" r="16.5" fill={`url(#dom${id})`} />
        {/* Subsurface bottom glow */}
        <circle cx="24" cy="24" r="16" fill={`url(#bnc${id})`} />
        {/* Outer specular curve */}
        <ellipse cx="19.5" cy="15.5" rx="7.5" ry="4.4" transform="rotate(-24 19.5 15.5)" fill={`url(#spc${id})`} />
        {/* Pinpoint glint */}
        <circle cx="15" cy="18.5" r="1.7" fill="#FFFFFF" opacity="0.92" />
      </svg>
    </span>
  );
};

interface StatusLamp3DProps {
  compact?: boolean;
  className?: string;
}

/**
 * Header widget combining the 3D Online/Offline lamp, pending badge,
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
            className={cn(
              'pos-raised-control relative h-10 rounded-full flex items-center gap-2 transition-all active:scale-95',
              compact ? 'px-2.5' : 'px-2.5 md:px-3.5',
              conn.online
                ? 'border-emerald-500/35 hover:border-emerald-500/60'
                : 'border-red-500/45 bg-red-50/70 hover:border-red-500/70 dark:bg-red-950/30'
            )}
            title={
              conn.online
                ? conn.pending > 0
                  ? `Online · ${conn.pending} transaksi menunggu sinkron`
                  : 'Online — terhubung ke server'
                : 'Offline — transaksi disimpan lokal'
            }
          >
            <LampBeacon3D online={conn.online} size={compact ? 20 : 22} syncing={conn.syncing} />
            <span
              className={cn(
                'text-xs font-bold tracking-tight whitespace-nowrap',
                compact ? 'hidden sm:inline' : 'hidden md:inline',
                conn.online ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
              )}
            >
              {conn.syncing ? 'Sinkron…' : conn.online ? 'Online' : 'Offline'}
            </span>
            {conn.pending > 0 && (
              <span className="h-5 min-w-5 px-1.5 rounded-full bg-amber-500 text-white text-[10px] font-extrabold grid place-items-center shadow-sm">
                {conn.pending}
              </span>
            )}
          </button>
        </PopoverTrigger>

        <PopoverContent align="end" className="w-[330px] rounded-2xl p-4 shadow-xl border">
          <div className="flex items-center gap-3">
            <LampBeacon3D online={conn.online} size={42} syncing={conn.syncing} />
            <div className="min-w-0 flex-1">
              <div className="font-extrabold text-base flex items-center gap-1.5">
                {conn.online ? 'Online' : 'Offline (Mode Lokal)'}
              </div>
              <p className="text-xs text-muted-foreground leading-snug">
                {conn.online
                  ? 'Terhubung ke server. Data siap disinkronkan.'
                  : 'Transaksi tetap berjalan & disimpan aman di perangkat.'}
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
          className="h-10 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-emerald-600/25 transition-all disabled:opacity-60 shrink-0"
          title="Kirim transaksi offline ke server sekarang"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', conn.syncing && 'animate-spin')} />
          <span>Sinkron ({conn.pending})</span>
        </button>
      )}
    </div>
  );
};
