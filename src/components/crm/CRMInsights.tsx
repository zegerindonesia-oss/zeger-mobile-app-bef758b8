import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import { SEGMENT_LABEL, segmentOf, type CrmCustomerLike, type Segment } from '@/lib/crm-segments';

interface Customer extends CrmCustomerLike { points: number; spent_30d: number }

export type InsightDrillTarget =
  | { type: 'cohort'; cohort: 'repeat' | 'has_points' | 'spent_30d' | 'freq_0' | 'freq_1' | 'freq_2_3' | 'freq_4_9' | 'freq_10_plus' }
  | { type: 'segment'; segment: Segment };

const colors = ['hsl(var(--primary))', 'hsl(var(--success))', 'hsl(var(--warning))', 'hsl(var(--muted-foreground))', 'hsl(var(--ring))', 'hsl(var(--border))'];

export function CRMInsights({ rows, onDrillDown }: { rows: Customer[]; onDrillDown?: (target: InsightDrillTarget) => void }) {
  const segments = (Object.keys(SEGMENT_LABEL) as Segment[])
    .map((s, i) => ({ key: s, name: SEGMENT_LABEL[s], value: rows.filter(r => segmentOf(r) === s).length, color: colors[i] }))
    .filter(s => s.value);
  const buyers = rows.filter(r => r.order_count > 0);
  const repeat = buyers.filter(r => r.order_count > 1).length;
  const points = rows.reduce((sum, r) => sum + Number(r.points || 0), 0);
  const spend = rows.reduce((sum, r) => sum + Number(r.spent_30d || 0), 0);
  const frequency: { key: 'freq_0' | 'freq_1' | 'freq_2_3' | 'freq_4_9' | 'freq_10_plus'; name: string; jumlah: number }[] = [
    { key: 'freq_0', name: 'Belum belanja', jumlah: rows.filter(r => !r.order_count).length },
    { key: 'freq_1', name: '1 transaksi', jumlah: rows.filter(r => r.order_count === 1).length },
    { key: 'freq_2_3', name: '2–3', jumlah: rows.filter(r => r.order_count >= 2 && r.order_count <= 3).length },
    { key: 'freq_4_9', name: '4–9', jumlah: rows.filter(r => r.order_count >= 4 && r.order_count <= 9).length },
    { key: 'freq_10_plus', name: '10+', jumlah: rows.filter(r => r.order_count >= 10).length },
  ];

  const metrics: { key: 'repeat' | 'has_points' | 'spent_30d'; label: string; value: string; note: string }[] = [
    { key: 'repeat', label: 'Pelanggan Belanja Berulang', value: `${buyers.length ? (repeat / buyers.length * 100).toFixed(1) : '0'}%`, note: `${repeat} dari ${buyers.length} pelanggan yang pernah belanja` },
    { key: 'has_points', label: 'Poin Beredar', value: points.toLocaleString('id-ID'), note: 'Saldo poin member saat ini' },
    { key: 'spent_30d', label: 'Belanja Member · 30 Hari', value: `Rp${spend.toLocaleString('id-ID')}`, note: 'Akumulasi belanja pelanggan' },
  ];

  return (
    <section className="space-y-5">
      <div className="grid sm:grid-cols-3 gap-4 border-y py-4">
        {metrics.map((m) => (
          <button
            key={m.key}
            type="button"
            onClick={() => onDrillDown?.({ type: 'cohort', cohort: m.key })}
            className="text-left rounded-xl p-2 -m-2 transition hover:bg-accent/60 cursor-pointer"
          >
            <p className="text-xs text-muted-foreground">{m.label}</p>
            <p className="text-2xl font-bold break-words mt-1">{m.value}</p>
            <p className="text-xs text-muted-foreground mt-1">{m.note}</p>
          </button>
        ))}
      </div>
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="min-w-0">
          <h2 className="font-semibold mb-2">Komposisi Segmen</h2>
          {!rows.length ? (
            <p className="py-12 text-center text-muted-foreground">Belum ada data pelanggan</p>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie
                  data={segments}
                  dataKey="value"
                  innerRadius={65}
                  outerRadius={95}
                  className="cursor-pointer"
                  onClick={(entry: any) => entry?.key && onDrillDown?.({ type: 'segment', segment: entry.key })}
                >
                  {segments.map(s => <Cell key={s.name} fill={s.color} />)}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          )}
          <div className="grid grid-cols-2 gap-1.5 text-xs">
            {segments.map(s => (
              <button
                key={s.name}
                type="button"
                onClick={() => onDrillDown?.({ type: 'segment', segment: s.key })}
                className="flex justify-between gap-2 rounded-lg px-2 py-1 text-left transition hover:bg-accent cursor-pointer"
              >
                <span>{s.name}</span>
                <b>{s.value}</b>
              </button>
            ))}
          </div>
        </div>
        <div className="min-w-0">
          <h2 className="font-semibold mb-2">Frekuensi Kunjungan</h2>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={frequency}>
              <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} width={38} />
              <Tooltip />
              <Bar
                dataKey="jumlah"
                name="Pelanggan"
                fill="hsl(var(--success))"
                radius={[4, 4, 0, 0]}
                className="cursor-pointer"
                onClick={(entry: any) => entry?.key && onDrillDown?.({ type: 'cohort', cohort: entry.key })}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}
