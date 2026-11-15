import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from "@/components/ui/table";
import { LineChart, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { format, startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth } from "date-fns";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { CalendarIcon, ChevronDown } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";

interface TransactionData {
  date: string;
  productName: string;
  productsSold: number;
  totalSales: number;
  totalCKPrice: number;
  totalHPP: number;
  profitCK: number;
}

interface ResumeData {
  dateRange: string;
  riderName: string;
  totalProductsSold: number;
  totalSales: number;
  totalCKPrice: number;
  totalHPP: number;
  totalProfitCK: number;
}

interface DailyChartData {
  date: string; // DD/MM format
  sales: number;
  hpp: number;
  foodCost: number;
  profitCK: number;
}

export default function CentralKitchenAnalytics() {
  const { userProfile } = useAuth();
  const [selected, setSelected] = useState<string[] | null>(null); // null = semua
  const [outlets, setOutlets] = useState<any[]>([]);
  const [dateFilter, setDateFilter] = useState<string>("today");
  const [customDateRange, setCustomDateRange] = useState<{ from: Date; to?: Date } | undefined>();
  const [riders, setRiders] = useState<any[]>([]);
  const [transactionData, setTransactionData] = useState<TransactionData[]>([]);
  const [resumeData, setResumeData] = useState<ResumeData | null>(null);
  const [chartData, setChartData] = useState<DailyChartData[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    document.title = "Branch Hub Analytics | Zeger ERP";
    fetchRiders();
  }, []);

  useEffect(() => {
    fetchSalesData();
  }, [selected, dateFilter, customDateRange, userProfile, riders, outlets]);

  const fetchRiders = async () => {
    if (!userProfile) return;

    try {
      let query = supabase
        .from('profiles')
        .select('id, full_name')
        .eq('is_active', true)
        .in('role', ['rider', 'bh_rider', 'sb_rider']);

      if (userProfile.role === 'branch_manager') {
        query = query.eq('branch_id', userProfile.branch_id);
      }

      const { data, error } = await query.order('full_name');
      
      if (error) throw error;
      setRiders(data || []);
      let bq = supabase.from('branches').select('id, name').eq('is_active', true).in('branch_type', ['small', 'small_branch']);
      const { data: br } = await bq.order('name');
      setOutlets(br || []);
    } catch (error) {
      console.error('Error fetching riders:', error);
    }
  };

  const getDateRange = () => {
    const now = new Date();
    
    switch (dateFilter) {
      case 'today':
        return { start: startOfDay(now), end: endOfDay(now) };
      case 'yesterday':
        const yesterday = new Date(now);
        yesterday.setDate(now.getDate() - 1);
        return { start: startOfDay(yesterday), end: endOfDay(yesterday) };
      case 'week':
        return { start: startOfWeek(now, { weekStartsOn: 1 }), end: endOfWeek(now, { weekStartsOn: 1 }) };
      case 'month':
        return { start: startOfMonth(now), end: endOfMonth(now) };
      case 'custom':
        if (customDateRange?.from && customDateRange?.to) {
          return { start: startOfDay(customDateRange.from), end: endOfDay(customDateRange.to) };
        }
        return { start: startOfDay(now), end: endOfDay(now) };
      default:
        return { start: startOfDay(now), end: endOfDay(now) };
    }
  };

  const fetchSalesData = async () => {
    if (!userProfile) return;
    
    setLoading(true);
    try {
      const { start, end } = getDateRange();

      const all = selected === null;
      const riderIds = all ? riders.map(r => r.id) : selected.filter(k => k.startsWith('r:')).map(k => k.slice(2));
      const outletIds = all ? outlets.map(b => b.id) : selected.filter(k => k.startsWith('b:')).map(k => k.slice(2));
      let transactions: any[] = [];
      if (riderIds.length) {
        for (let i = 0; ; i += 1000) {
          let q: any = supabase.from('transactions').select(`id, transaction_date, rider_id, transaction_items ( quantity, unit_price, products ( id, name, ck_price, cost_price, price ) )`)
            .gte('transaction_date', start.toISOString()).lte('transaction_date', end.toISOString())
            .eq('status', 'completed').eq('is_voided', false).in('rider_id', riderIds);
          if (userProfile.role === 'branch_manager') q = q.eq('branch_id', userProfile.branch_id);
          const { data, error } = await q.range(i, i + 999);
          if (error) throw error;
          transactions.push(...(data || []));
          if (!data || data.length < 1000) break;
        }
      }
      if (outletIds.length) {
        const pos: any[] = [];
        for (let i = 0; ; i += 1000) {
          const { data } = await (supabase as any).from('pos_transactions').select('id, created_at, status, void_at')
            .in('branch_id', outletIds).eq('status', 'paid').is('void_at', null)
            .gte('created_at', start.toISOString()).lte('created_at', end.toISOString()).range(i, i + 999);
          pos.push(...(data || []));
          if (!data || data.length < 1000) break;
        }
        const items: any[] = [];
        for (let i = 0; i < pos.length; i += 200) {
          const { data } = await (supabase as any).from('pos_transaction_items').select('transaction_id, product_id, qty, price').in('transaction_id', pos.slice(i, i + 200).map(t => t.id));
          items.push(...(data || []));
        }
        const pids = [...new Set(items.map(i => i.product_id).filter(Boolean))];
        const prodMap = new Map<string, any>();
        for (let i = 0; i < pids.length; i += 200) {
          const { data } = await supabase.from('products').select('id, name, ck_price, cost_price, price').in('id', pids.slice(i, i + 200));
          (data || []).forEach((p: any) => prodMap.set(p.id, p));
        }
        const byTx = new Map<string, any[]>();
        items.forEach(it => { const p = prodMap.get(it.product_id); if (!p || !it.qty) return; (byTx.get(it.transaction_id) || byTx.set(it.transaction_id, []).get(it.transaction_id)!).push({ quantity: Number(it.qty), unit_price: Number(it.price), products: p }); });
        pos.forEach(t => transactions.push({ id: t.id, transaction_date: t.created_at, transaction_items: byTx.get(t.id) || [] }));
      }

      if (!transactions || transactions.length === 0) {
        setTransactionData([]);
        setResumeData(null);
        setChartData([]);
        setLoading(false);
        return;
      }

      // Process transaction data - breakdown per product
      const transactionArray: TransactionData[] = [];
      let totalCKPrice = 0;

      transactions.forEach((transaction: any) => {
        const transactionDate = format(new Date(transaction.transaction_date), 'yyyy-MM-dd');
        const items = transaction.transaction_items || [];
        
        // Create separate row for each product
        items.forEach((item: any) => {
          const product = item.products;
          if (!product) return;

          const quantity = item.quantity;
          const ckPrice = Number(product.ck_price || 0);
          const costPrice = Number(product.cost_price || 0);
          const sellingPrice = Number(item.unit_price || product.price || 0);

          const itemTotalSales = quantity * sellingPrice;
          const itemTotalCKPrice = quantity * ckPrice;
          const itemTotalHPP = quantity * costPrice;
          const itemProfitCK = itemTotalHPP - itemTotalCKPrice;

          transactionArray.push({
            date: transactionDate,
            productName: product.name,
            productsSold: quantity,
            totalSales: itemTotalSales,
            totalCKPrice: itemTotalCKPrice,
            totalHPP: itemTotalHPP,
            profitCK: itemProfitCK
          });

          totalCKPrice += itemTotalCKPrice;
        });
      });

      // Sort by date then product name
      transactionArray.sort((a, b) => {
        const dateCompare = a.date.localeCompare(b.date);
        if (dateCompare !== 0) return dateCompare;
        return a.productName.localeCompare(b.productName);
      });
      setTransactionData(transactionArray);

      // Prepare resume data using Dashboard calculation functions
      const dateRangeText = customDateRange?.from && customDateRange?.to
        ? `${format(customDateRange.from, 'dd/MM/yyyy')} - ${format(customDateRange.to, 'dd/MM/yyyy')}`
        : dateFilter === 'today'
        ? format(new Date(), 'dd/MM/yyyy')
        : dateFilter === 'week'
        ? `${format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'dd/MM/yyyy')} - ${format(endOfWeek(new Date(), { weekStartsOn: 1 }), 'dd/MM/yyyy')}`
        : `${format(startOfMonth(new Date()), 'dd/MM/yyyy')} - ${format(endOfMonth(new Date()), 'dd/MM/yyyy')}`;

      const riderNameText = selected === null ? 'Semua Rider & Outlet' : `${riderIds.length} Rider, ${outletIds.length} Outlet`;

      setResumeData({
        dateRange: dateRangeText,
        riderName: riderNameText,
        totalProductsSold: transactionArray.reduce((s, r) => s + r.productsSold, 0),
        totalSales: transactionArray.reduce((s, r) => s + r.totalSales, 0),
        totalCKPrice,
        totalHPP: transactionArray.reduce((s, r) => s + r.totalHPP, 0),
        totalProfitCK: transactionArray.reduce((s, r) => s + r.profitCK, 0)
      });

      // Prepare chart data per date
      const dailyDataMap = new Map<string, DailyChartData>();
      
      transactionArray.forEach(txn => {
        const dateKey = format(new Date(txn.date), 'dd/MM');
        
        if (dailyDataMap.has(dateKey)) {
          const existing = dailyDataMap.get(dateKey)!;
          existing.sales += txn.totalSales;
          existing.hpp += txn.totalHPP;
          existing.foodCost += txn.totalCKPrice;
          existing.profitCK += txn.profitCK;
        } else {
          dailyDataMap.set(dateKey, {
            date: dateKey,
            sales: txn.totalSales,
            hpp: txn.totalHPP,
            foodCost: txn.totalCKPrice,
            profitCK: txn.profitCK
          });
        }
      });

      const dailyChartData = Array.from(dailyDataMap.values()).sort((a, b) => {
        // Sort by date (parse DD/MM format)
        const [dayA, monthA] = a.date.split('/').map(Number);
        const [dayB, monthB] = b.date.split('/').map(Number);
        return monthA !== monthB ? monthA - monthB : dayA - dayB;
      });

      setChartData(dailyChartData);

    } catch (error) {
      console.error('Error fetching sales data:', error);
      toast.error('Gagal memuat data transaksi');
    } finally {
      setLoading(false);
    }
  };

  const totals = transactionData.reduce((acc, row) => ({
    productsSold: acc.productsSold + row.productsSold,
    totalSales: acc.totalSales + row.totalSales,
    totalCKPrice: acc.totalCKPrice + row.totalCKPrice,
    totalHPP: acc.totalHPP + row.totalHPP,
    profitCK: acc.profitCK + row.profitCK
  }), { productsSold: 0, totalSales: 0, totalCKPrice: 0, totalHPP: 0, profitCK: 0 });

  const averages = transactionData.length > 0 ? {
    avgProductsSold: totals.productsSold / transactionData.length,
    avgSales: totals.totalSales / transactionData.length,
    avgCKPrice: totals.totalCKPrice / transactionData.length,
    avgHPP: totals.totalHPP / transactionData.length,
    avgProfit: totals.profitCK / transactionData.length
  } : { avgProductsSold: 0, avgSales: 0, avgCKPrice: 0, avgHPP: 0, avgProfit: 0 };

  if (!userProfile) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Branch Hub Analytics</h1>
        <p className="text-muted-foreground">Analisis transaksi dan profit branch hub</p>
      </div>

      {/* Filters */}
      <Card className="p-6 bg-white">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="text-sm font-medium mb-2 block">Rider & Zeger OTS</label>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className="w-full justify-between">
                  {selected === null ? 'Semua (All)' : `${selected.filter(k => k.startsWith('r:')).length} Rider, ${selected.filter(k => k.startsWith('b:')).length} Outlet`}
                  <ChevronDown className="h-4 w-4" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-72 p-3 max-h-96 overflow-auto" align="start">
                {(() => {
                  const keys = [...riders.map(r => 'r:' + r.id), ...outlets.map(o => 'b:' + o.id)];
                  const cur = selected ?? keys;
                  const set = (n: string[]) => setSelected(n.length === keys.length ? null : n);
                  const toggle = (k: string) => set(cur.includes(k) ? cur.filter(x => x !== k) : [...cur, k]);
                  const group = (pre: string, on: boolean) => { const g = keys.filter(k => k.startsWith(pre)); set(on ? [...new Set([...cur, ...g])] : cur.filter(k => !k.startsWith(pre))); };
                  const Item = ({ k, label }: { k: string; label: string }) => (
                    <label className="flex items-center gap-2 py-1 text-sm cursor-pointer"><Checkbox checked={cur.includes(k)} onCheckedChange={() => toggle(k)} />{label}</label>
                  );
                  return (
                    <div className="space-y-2">
                      <div className="flex gap-2"><Button size="sm" variant="secondary" onClick={() => setSelected(null)}>All</Button><Button size="sm" variant="ghost" onClick={() => setSelected([])}>Reset</Button></div>
                      <label className="flex items-center gap-2 text-xs font-semibold uppercase text-muted-foreground"><Checkbox checked={riders.every(r => cur.includes('r:' + r.id))} onCheckedChange={(v) => group('r:', !!v)} />Semua Rider</label>
                      {riders.map(r => <Item key={r.id} k={'r:' + r.id} label={r.full_name} />)}
                      <label className="flex items-center gap-2 pt-2 text-xs font-semibold uppercase text-muted-foreground"><Checkbox checked={outlets.length > 0 && outlets.every(o => cur.includes('b:' + o.id))} onCheckedChange={(v) => group('b:', !!v)} />Semua Zeger OTS / Outlet</label>
                      {outlets.map(o => <Item key={o.id} k={'b:' + o.id} label={o.name} />)}
                    </div>
                  );
                })()}
              </PopoverContent>
            </Popover>
          </div>

          <div>
            <label className="text-sm font-medium mb-2 block">Periode</label>
            <Select value={dateFilter} onValueChange={setDateFilter}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="today">Hari Ini</SelectItem>
                <SelectItem value="yesterday">Kemarin</SelectItem>
                <SelectItem value="week">Minggu Ini</SelectItem>
                <SelectItem value="month">Bulan Ini</SelectItem>
                <SelectItem value="custom">Custom</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {dateFilter === 'custom' && (
            <div>
              <label className="text-sm font-medium mb-2 block">Tanggal Custom</label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full justify-start text-left">
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {customDateRange?.from ? (
                      customDateRange?.to ? (
                        <>
                          {format(customDateRange.from, "dd/MM/yyyy")} - {format(customDateRange.to, "dd/MM/yyyy")}
                        </>
                      ) : (
                        format(customDateRange.from, "dd/MM/yyyy")
                      )
                    ) : (
                      "Pilih tanggal"
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="range"
                    selected={customDateRange}
                    onSelect={setCustomDateRange}
                    numberOfMonths={2}
                  />
                </PopoverContent>
              </Popover>
            </div>
          )}
        </div>
      </Card>

      {/* Chart */}
      <Card className="p-6 bg-white">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-semibold">Grafik Sales vs HPP vs Food Cost vs Profit BH</h2>
          {resumeData && (
            <div className="text-right">
              <div className="text-sm text-muted-foreground">Profit BH</div>
              <div className="text-2xl font-bold text-green-600">
                {((resumeData.totalProfitCK / resumeData.totalSales) * 100).toFixed(2)}%
              </div>
              <div className="text-xs text-muted-foreground">dari total sales</div>
            </div>
          )}
        </div>
        {loading ? (
          <div className="h-80 flex items-center justify-center">
            <p className="text-muted-foreground">Memuat data...</p>
          </div>
        ) : chartData.length > 0 ? (
          <ResponsiveContainer width="100%" height={400}>
            <LineChart data={chartData}>
              <XAxis 
                dataKey="date" 
                label={{ value: 'Tanggal', position: 'insideBottom', offset: -5 }}
              />
              <YAxis 
                label={{ value: 'Nominal (Rp)', angle: -90, position: 'insideLeft' }}
                tickFormatter={(value) => `${(value / 1000)}k`}
              />
              <Tooltip formatter={(value: any) => `Rp ${Number(value).toLocaleString()}`} />
              <Legend />
              <Line type="monotone" dataKey="sales" stroke="#22c55e" strokeWidth={2} name="Sales" />
              <Line type="monotone" dataKey="hpp" stroke="#ef4444" strokeWidth={2} name="HPP" />
              <Line type="monotone" dataKey="foodCost" stroke="#f97316" strokeWidth={2} name="Food Cost" />
              <Line type="monotone" dataKey="profitCK" stroke="#3b82f6" strokeWidth={2} name="Profit BH" />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-80 flex items-center justify-center">
            <p className="text-muted-foreground">Tidak ada data transaksi</p>
          </div>
        )}
      </Card>

      {/* Resume Analytics Table */}
      {resumeData && (
        <Card className="p-6 bg-white">
          <h2 className="text-xl font-semibold mb-4">Resume Analytic Branch Hub</h2>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tanggal</TableHead>
                  <TableHead>Nama Rider</TableHead>
                  <TableHead className="text-right">Produk Terjual</TableHead>
                  <TableHead className="text-right">Total Sales</TableHead>
                  <TableHead className="text-right">Harga BH</TableHead>
                  <TableHead className="text-right">HPP</TableHead>
                  <TableHead className="text-right">Profit BH</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell className="font-medium">{resumeData.dateRange}</TableCell>
                  <TableCell className="font-medium">{resumeData.riderName}</TableCell>
                  <TableCell className="text-right">{resumeData.totalProductsSold.toLocaleString()}</TableCell>
                  <TableCell className="text-right">Rp {resumeData.totalSales.toLocaleString()}</TableCell>
                  <TableCell className="text-right">Rp {resumeData.totalCKPrice.toLocaleString()}</TableCell>
                  <TableCell className="text-right">Rp {resumeData.totalHPP.toLocaleString()}</TableCell>
                  <TableCell className="text-right font-semibold text-green-600">
                    Rp {resumeData.totalProfitCK.toLocaleString()}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      {/* Transaction Detail Table */}
      <Card className="p-6 bg-white">
        <h2 className="text-xl font-semibold mb-4">Transaction Branch Hub</h2>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16">No</TableHead>
                <TableHead>Tanggal</TableHead>
                <TableHead>Nama Produk</TableHead>
                <TableHead className="text-right">Produk Terjual</TableHead>
                <TableHead className="text-right">Total Sales</TableHead>
                <TableHead className="text-right">Harga BH</TableHead>
                <TableHead className="text-right">HPP</TableHead>
                <TableHead className="text-right">Profit BH</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center">
                    Memuat data...
                  </TableCell>
                </TableRow>
              ) : transactionData.length > 0 ? (
                transactionData.map((row, index) => (
                  <TableRow key={`${row.date}-${index}`}>
                    <TableCell>{index + 1}</TableCell>
                    <TableCell>{format(new Date(row.date), 'dd/MM/yyyy')}</TableCell>
                    <TableCell>{row.productName}</TableCell>
                    <TableCell className="text-right">{row.productsSold.toLocaleString()}</TableCell>
                    <TableCell className="text-right">Rp {row.totalSales.toLocaleString()}</TableCell>
                    <TableCell className="text-right">Rp {row.totalCKPrice.toLocaleString()}</TableCell>
                    <TableCell className="text-right">Rp {row.totalHPP.toLocaleString()}</TableCell>
                    <TableCell className="text-right font-semibold">
                      Rp {row.profitCK.toLocaleString()}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground">
                    Tidak ada data transaksi
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
            {transactionData.length > 0 && (
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={3} className="font-bold">Total</TableCell>
                  <TableCell className="text-right font-bold">{totals.productsSold.toLocaleString()}</TableCell>
                  <TableCell className="text-right font-bold">Rp {totals.totalSales.toLocaleString()}</TableCell>
                  <TableCell className="text-right font-bold">Rp {totals.totalCKPrice.toLocaleString()}</TableCell>
                  <TableCell className="text-right font-bold">Rp {totals.totalHPP.toLocaleString()}</TableCell>
                  <TableCell className="text-right font-bold">Rp {totals.profitCK.toLocaleString()}</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell colSpan={3} className="font-bold">Average</TableCell>
                  <TableCell className="text-right font-bold">{Math.round(averages.avgProductsSold).toLocaleString()}</TableCell>
                  <TableCell className="text-right font-bold">Rp {Math.round(averages.avgSales).toLocaleString()}</TableCell>
                  <TableCell className="text-right font-bold">Rp {Math.round(averages.avgCKPrice).toLocaleString()}</TableCell>
                  <TableCell className="text-right font-bold">Rp {Math.round(averages.avgHPP).toLocaleString()}</TableCell>
                  <TableCell className="text-right font-bold">Rp {Math.round(averages.avgProfit).toLocaleString()}</TableCell>
                </TableRow>
              </TableFooter>
            )}
          </Table>
        </div>
      </Card>
    </div>
  );
}
