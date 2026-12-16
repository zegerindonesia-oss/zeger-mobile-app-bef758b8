import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import { SEGMENT_LABEL, segmentOf, type CrmCustomerLike, type Segment } from '@/lib/crm-segments';

interface Customer extends CrmCustomerLike { points: number; spent_30d: number }
const colors = ['hsl(var(--primary))', 'hsl(var(--success))', 'hsl(var(--warning))', 'hsl(var(--muted-foreground))', 'hsl(var(--ring))', 'hsl(var(--border))'];
export function CRMInsights({ rows }: { rows: Customer[] }) {
  const segments = (Object.keys(SEGMENT_LABEL) as Segment[]).map((s, i) => ({ name: SEGMENT_LABEL[s], value: rows.filter(r => segmentOf(r) === s).length, color: colors[i] })).filter(s => s.value);
  const buyers = rows.filter(r => r.order_count > 0);
  const repeat = buyers.filter(r => r.order_count > 1).length;
  const points = rows.reduce((sum, r) => sum + Number(r.points || 0), 0);
  const spend = rows.reduce((sum, r) => sum + Number(r.spent_30d || 0), 0);
  const frequency = [{ name: 'Belum belanja', jumlah: rows.filter(r => !r.order_count).length }, { name: '1 transaksi', jumlah: rows.filter(r => r.order_count === 1).length }, { name: '2–3', jumlah: rows.filter(r => r.order_count >= 2 && r.order_count <= 3).length }, { name: '4–9', jumlah: rows.filter(r => r.order_count >= 4 && r.order_count <= 9).length }, { name: '10+', jumlah: rows.filter(r => r.order_count >= 10).length }];
  return <section className="space-y-5">
    <div className="grid sm:grid-cols-3 gap-4 border-y py-4">
      {[['Pelanggan Belanja Berulang', `${buyers.length ? (repeat / buyers.length * 100).toFixed(1) : '0'}%`, `${repeat} dari ${buyers.length} pelanggan yang pernah belanja`], ['Poin Beredar', points.toLocaleString('id-ID'), 'Saldo poin member saat ini'], ['Belanja Member · 30 Hari', `Rp${spend.toLocaleString('id-ID')}`, 'Akumulasi belanja pelanggan']].map(([label, value, note]) => <div key={label}><p className="text-xs text-muted-foreground">{label}</p><p className="text-2xl font-bold break-words mt-1">{value}</p><p className="text-xs text-muted-foreground mt-1">{note}</p></div>)}
    </div>
    <div className="grid lg:grid-cols-2 gap-6">
      <div className="min-w-0"><h2 className="font-semibold mb-2">Komposisi Segmen</h2>
        {!rows.length ? <p className="py-12 text-center text-muted-foreground">Belum ada data pelanggan</p> : <ResponsiveContainer width="100%" height={260}><PieChart><Pie data={segments} dataKey="value" innerRadius={65} outerRadius={95}>{segments.map(s => <Cell key={s.name} fill={s.color} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer>}
        <div className="grid grid-cols-2 gap-2 text-xs">{segments.map(s => <p key={s.name} className="flex justify-between gap-2"><span>{s.name}</span><b>{s.value}</b></p>)}</div>
      </div>
      <div className="min-w-0"><h2 className="font-semibold mb-2">Frekuensi Kunjungan</h2><ResponsiveContainer width="100%" height={260}><BarChart data={frequency}><CartesianGrid stroke="hsl(var(--border))" vertical={false} /><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis allowDecimals={false} width={38} /><Tooltip /><Bar dataKey="jumlah" name="Pelanggan" fill="hsl(var(--success))" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
    </div>
  </section>;
}