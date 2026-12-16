import RiderSalesAnalytics from '@/components/mobile/RiderSalesAnalytics';
import { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { 
  TrendingUp, Package, DollarSign, ShoppingCart, Calendar, 
  BarChart3, Receipt, Filter, ChevronRight, Eye, MapPin, X, FileText, Ban
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { EReceipt } from './EReceipt';
import { TargetProgressCard } from './TargetProgressCard';

interface TransactionDetail {
  id: string;
  transaction_number: string;
  transaction_date: string;
  final_amount: number;
  total_transactions: number;
  shift_number: number;
  shift_date: string;
  status: string;
  payment_method: string;
  location_name?: string;
  transaction_latitude?: number;
  transaction_longitude?: number;
  customer_name?: string;
  is_voided?: boolean;
  void_reason?: string | null;
  voided_at?: string | null;
  items: {
    product_name: string;
    quantity: number;
    unit_price: number;
    total_price: number;
  }[];
}

interface LocationSales {
  location_name: string;
  transaction_count: number;
  total_sales: number;
  transactions: TransactionDetail[];
}

interface DashboardAnalytics {
  todaySales: number;
  totalTransactions: number;
  averageTransaction: number;
  stockStatus: {
    total_items: number;
    low_stock: number;
    out_of_stock: number;
  };
  transactions: TransactionDetail[];
  locationSales: LocationSales[];
  chartData?: { date: string; sales: number }[];
  productsSold?: { name: string; quantity: number; revenue: number }[];
}

interface ShiftInfo {
  id: string;
  shift_number: number;
  shift_date: string;
  shift_start_time?: string;
  shift_end_time?: string;
  status: string;
}

const MobileRiderAnalyticsEnhanced = () => {
  const [analytics, setAnalytics] = useState<DashboardAnalytics>({
    todaySales: 0,
    totalTransactions: 0,
    averageTransaction: 0,
    stockStatus: { total_items: 0, low_stock: 0, out_of_stock: 0 },
    transactions: [],
    locationSales: [],
    chartData: [],
    productsSold: []
  });
  const [loading, setLoading] = useState(true);
  const [filterPeriod, setFilterPeriod] = useState<string>("today");
  const [startDate, setStartDate] = useState(() => {
    // Set to Jakarta timezone (UTC+7) - current date for today
    const now = new Date();
    const jakartaDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit', 
      day: '2-digit'
    }).format(now);
    
    return jakartaDate;
  });
  const [endDate, setEndDate] = useState(() => {
    // Set to current date in Jakarta timezone
    const now = new Date();
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit', 
      day: '2-digit'
    }).format(now);
  });
  const [showTransactionDetail, setShowTransactionDetail] = useState<string | null>(null);
  const [showLocationDetail, setShowLocationDetail] = useState<string | null>(null);
  const [selectedReceipt, setSelectedReceipt] = useState<TransactionDetail | null>(null);
  const [riderName, setRiderName] = useState<string>('');
  const [voidingTransaction, setVoidingTransaction] = useState<TransactionDetail | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [submittingVoid, setSubmittingVoid] = useState(false);
  const [voidedTransactions, setVoidedTransactions] = useState<TransactionDetail[]>([]);
  const [pendingVoidIds, setPendingVoidIds] = useState<string[]>([]);

  const { user: authUser, userProfile: authProfile } = useAuth();

  const reqIdRef = useRef(0);
  useEffect(() => {
    if (!authUser || !authProfile?.id) return;
    fetchAnalytics();
  }, [startDate, endDate, authUser?.id, authProfile?.id]);

  const handleFilterChange = (period: string) => {
    setFilterPeriod(period);
    const now = new Date();
    const jakartaToday = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit', 
      day: '2-digit'
    }).format(now);
    
    switch (period) {
      case "today":
        setStartDate(jakartaToday);
        setEndDate(jakartaToday);
        break;
      case "yesterday":
        const yesterday = new Date(now);
        yesterday.setDate(now.getDate() - 1);
        const yesterdayStr = new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Jakarta',
          year: 'numeric',
          month: '2-digit', 
          day: '2-digit'
        }).format(yesterday);
        setStartDate(yesterdayStr);
        setEndDate(yesterdayStr);
        break;
      case "weekly":
        const weekStart = new Date(now);
        weekStart.setDate(now.getDate() - 6); // Last 7 days
        const weekStartStr = new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Jakarta',
          year: 'numeric',
          month: '2-digit', 
          day: '2-digit'
        }).format(weekStart);
        setStartDate(weekStartStr);
        setEndDate(jakartaToday);
        break;
        case "monthly":
          const [year, month] = jakartaToday.split('-');
          const monthStart = `${year}-${month}-01`;
          setStartDate(monthStart);
          setEndDate(jakartaToday);
          break;
        case "custom":
          // Don't change dates, let user select manually
          break;
    }
  };

  const calculatePaymentSummary = () => {
    const paymentSummary = analytics.transactions.reduce((acc, transaction) => {
      const method = transaction.payment_method === 'cash' ? 'Tunai' : 'QRIS/Transfer';
      if (!acc[method]) {
        acc[method] = { count: 0, total: 0 };
      }
      acc[method].count += 1;
      acc[method].total += transaction.final_amount;
      return acc;
    }, {} as Record<string, { count: number; total: number }>);
    
    return Object.entries(paymentSummary).map(([method, data]) => ({
      method,
      count: data.count,
      total: data.total
    }));
  };

  const fetchAnalytics = async () => {
    const myReq = ++reqIdRef.current;
    try {
      setLoading(true);
      let profile: any = authProfile?.id
        ? { id: authProfile.id, branch_id: (authProfile as any).branch_id, full_name: (authProfile as any).full_name }
        : null;
      if (!profile) {
        const { data: { session } } = await supabase.auth.getSession();
        const uid = session?.user?.id || authUser?.id;
        if (!uid) return;
        const { data } = await supabase
          .from('profiles')
          .select('id, branch_id, full_name')
          .eq('user_id', uid)
          .maybeSingle();
        profile = data;
      }

      if (!profile) return;
      
      setRiderName(profile.full_name || 'Unknown Rider');

      const startDateTime = `${startDate}T00:00:00+07:00`;
      const endDateTime = `${endDate}T23:59:59+07:00`;

      const txSelect = `id, transaction_number, transaction_date, final_amount, status, payment_method,
          location_name, transaction_latitude, transaction_longitude, customer_id, is_voided, void_reason, voided_at,
          transaction_items ( quantity, unit_price, total_price, products (name) )`;
      const [activeRes, voidRes, pendingRes, shiftsRes, invRes] = await Promise.all([
        supabase.from('transactions').select(txSelect)
          .eq('rider_id', profile.id).eq('is_voided', false)
          .gte('transaction_date', startDateTime).lte('transaction_date', endDateTime)
          .order('transaction_date', { ascending: false }),
        supabase.from('transactions').select(txSelect)
          .eq('rider_id', profile.id).eq('is_voided', true)
          .gte('transaction_date', startDateTime).lte('transaction_date', endDateTime)
          .order('transaction_date', { ascending: false }),
        supabase.from('transaction_void_requests').select('transaction_id')
          .eq('rider_id', profile.id).eq('status', 'pending'),
        supabase.from('shift_management')
          .select('id, shift_date, shift_number, shift_start_time, shift_end_time, status')
          .eq('rider_id', profile.id).gte('shift_date', startDate).lte('shift_date', endDate)
          .order('shift_start_time', { ascending: true }),
        supabase.from('inventory').select('stock_quantity, min_stock_level').eq('rider_id', profile.id),
      ]);
      if (myReq !== reqIdRef.current) return;

      const transactions: any[] = activeRes.data || [];
      const voidedRaw: any[] = voidRes.data || [];
      const allTransactions = [...transactions, ...voidedRaw];
      setPendingVoidIds((pendingRes.data || []).map((r: any) => r.transaction_id));
      const shifts = shiftsRes.data;
      const inventory = invRes.data;

      const customerIds = Array.from(new Set(allTransactions.filter(t => t.customer_id).map(t => t.customer_id)));
      const { data: customers } = customerIds.length > 0 ? await supabase
        .from('customers').select('id, name').in('id', customerIds) : { data: [] as any[] };
      if (myReq !== reqIdRef.current) return;
      const customerMap = new Map((customers || []).map((c: any) => [c.id, c.name]));

      /* legacy sequential queries removed
      const { data: allTransactions_ } = await supabase
        .from('transactions')
        .select(`
          id,
          transaction_number,
          transaction_date,
          final_amount,
          status,
          payment_method,
          location_name,
          transaction_latitude,
          transaction_longitude,
          customer_id,
          is_voided,
          void_reason,
          voided_at,
          transaction_items (
            quantity,
            unit_price,
            total_price,
            products (name)
          )
        `)
        .eq('rider_id', profile.id)
        .gte('transaction_date', startDateTime)
        .lte('transaction_date', endDateTime)
        .order('transaction_date', { ascending: false });

      // Pisahkan transaksi aktif vs transaksi yang sudah di-void
      const transactions = (allTransactions || []).filter((t: any) => !t.is_voided);
      const voidedRaw = (allTransactions || []).filter((t: any) => t.is_voided);

      // Ambil daftar pengajuan void yang masih pending agar tidak dobel
      const { data: pendingReqs } = await supabase
        .from('transaction_void_requests')
        .select('transaction_id')
        .eq('rider_id', profile.id)
        .eq('status', 'pending');
      setPendingVoidIds((pendingReqs || []).map((r: any) => r.transaction_id));

      // Get customer data separately
      const customerIds = (allTransactions || []).filter(t => t.customer_id).map(t => t.customer_id);
      const { data: customers } = customerIds.length > 0 ? await supabase
        .from('customers')
        .select('id, name')
        .in('id', customerIds) : { data: [] };

      const customerMap = new Map((customers || []).map(c => [c.id, c.name]));

      // Get shifts in date range with times
      const { data: shifts } = await supabase
        .from('shift_management')
        .select('id, shift_date, shift_number, shift_start_time, shift_end_time, status')
        .eq('rider_id', profile.id)
        .gte('shift_date', startDate)
        .lte('shift_date', endDate)
        .order('shift_start_time', { ascending: true });
      */

      const findShiftNumber = (dateStr: string) => {
        const t = new Date(dateStr).getTime();
        const match = (shifts || []).find((s: any) => {
          const start = s.shift_start_time ? new Date(s.shift_start_time).getTime() : null;
          const end = s.shift_end_time ? new Date(s.shift_end_time).getTime() : Infinity;
          return start !== null && t >= start && t <= end;
        });
        return match?.shift_number || (shifts && shifts.length > 0 ? shifts[0].shift_number : 1);
      };

      const todaySales = transactions?.reduce((sum, t) => sum + Number(t.final_amount), 0) || 0;
      const totalTransactions = transactions?.length || 0;
      const averageTransaction = totalTransactions > 0 ? todaySales / totalTransactions : 0;

      // Format transaction details
      const toDetail = (transaction: any): TransactionDetail => ({
        id: transaction.id,
        transaction_number: transaction.transaction_number,
        transaction_date: transaction.transaction_date,
        final_amount: Number(transaction.final_amount),
        total_transactions: totalTransactions,
        shift_number: findShiftNumber(transaction.transaction_date),
        shift_date: new Date(transaction.transaction_date).toISOString().split('T')[0],
        status: transaction.status,
        payment_method: transaction.payment_method || 'cash',
        location_name: transaction.location_name,
        transaction_latitude: transaction.transaction_latitude,
        transaction_longitude: transaction.transaction_longitude,
        customer_name: customerMap.get(transaction.customer_id),
        is_voided: transaction.is_voided,
        void_reason: transaction.void_reason,
        voided_at: transaction.voided_at,
        items: transaction.transaction_items?.map((item: any) => ({
          product_name: item.products?.name || 'Unknown',
          quantity: item.quantity,
          unit_price: Number(item.unit_price),
          total_price: Number(item.total_price)
        })) || []
      });

      const transactionDetails: TransactionDetail[] = (transactions || []).map(toDetail);
      setVoidedTransactions(voidedRaw.map(toDetail));

      // Group transactions by location for location-based analytics
      const locationSalesMap = new Map<string, LocationSales>();
      
      transactionDetails.forEach(transaction => {
        const locationKey = transaction.location_name || 'Lokasi Tidak Diketahui';
        
        if (!locationSalesMap.has(locationKey)) {
          locationSalesMap.set(locationKey, {
            location_name: locationKey,
            transaction_count: 0,
            total_sales: 0,
            transactions: []
          });
        }
        
        const locationData = locationSalesMap.get(locationKey)!;
        locationData.transaction_count += 1;
        locationData.total_sales += transaction.final_amount;
        locationData.transactions.push(transaction);
      });

      const locationSales = Array.from(locationSalesMap.values())
        .sort((a, b) => b.total_sales - a.total_sales);

      // Create chart data by grouping transactions by date
      const dailySalesMap = new Map<string, number>();
      transactionDetails.forEach(transaction => {
        const date = new Date(transaction.transaction_date).toLocaleDateString('id-ID', {
          month: 'short',
          day: 'numeric'
        });
        dailySalesMap.set(date, (dailySalesMap.get(date) || 0) + transaction.final_amount);
      });

      const chartData = Array.from(dailySalesMap.entries())
        .map(([date, sales]) => ({ date, sales }))
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

      // Fetch stock status and product sales summary

      const stockStatus = {
        total_items: inventory?.length || 0,
        low_stock: inventory?.filter(item => item.stock_quantity <= item.min_stock_level && item.stock_quantity > 0).length || 0,
        out_of_stock: inventory?.filter(item => item.stock_quantity === 0).length || 0
      };

      // Calculate products sold summary
      const productSalesMap = new Map<string, { name: string; quantity: number; revenue: number }>();
      transactionDetails.forEach(transaction => {
        transaction.items.forEach(item => {
          const key = item.product_name;
          if (!productSalesMap.has(key)) {
            productSalesMap.set(key, { name: key, quantity: 0, revenue: 0 });
          }
          const product = productSalesMap.get(key)!;
          product.quantity += item.quantity;
          product.revenue += item.total_price;
        });
      });
      
      const productsSold = Array.from(productSalesMap.values())
        .sort((a, b) => b.quantity - a.quantity);

      setAnalytics({
        todaySales,
        totalTransactions,
        averageTransaction,
        stockStatus,
        transactions: transactionDetails,
        locationSales: locationSales,
        chartData: chartData,
        productsSold: productsSold
      });

    } catch (error: any) {
      toast.error("Gagal memuat data analytics");
    } finally {
      if (myReq === reqIdRef.current) setLoading(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0
    }).format(amount);
  };

  const formatTime = (dateString: string) => {
    return new Date(dateString).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-red-600 mx-auto"></div>
          <p className="mt-2 text-muted-foreground">Memuat analytics...</p>
        </div>
      </div>
    );
  }

  return (
    <ScrollArea className="h-full">
      <div className="p-4 space-y-6">
        <RiderSalesAnalytics title="Dashboard Analitik" />

        {/* Filter Period Dropdown */}
        <Card>
          <CardContent className="p-4 space-y-4">
            <div className="flex items-center gap-2">
              <Filter className="h-5 w-5 text-red-600" />
              <Label className="text-base font-medium">Filter Periode</Label>
            </div>
            
            <Select value={filterPeriod} onValueChange={handleFilterChange}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="today">Hari Ini</SelectItem>
                <SelectItem value="yesterday">Kemarin</SelectItem>
                <SelectItem value="weekly">Minggu Ini</SelectItem>
                <SelectItem value="monthly">Bulan Ini</SelectItem>
                <SelectItem value="custom">Custom</SelectItem>
              </SelectContent>
            </Select>
            
            {/* Custom Date Range */}
            {filterPeriod === "custom" && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-sm">Dari Tanggal</Label>
                  <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label className="text-sm">Sampai Tanggal</Label>
                  <Input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="mt-1"
                  />
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Target Progress Card */}
        <TargetProgressCard 
          currentSales={analytics.todaySales}
          filterPeriod={filterPeriod}
          startDate={startDate}
          endDate={endDate}
        />

        {/* Sales Overview */}
        <div className="grid grid-cols-2 gap-3">
          <Card className="min-w-0 overflow-hidden">
            <CardContent className="p-3">
              <div className="flex flex-col items-center text-center">
                <div className="p-2 bg-green-100 rounded-lg mb-2">
                  <DollarSign className="h-5 w-5 text-green-600" />
                </div>
                <p className="text-base font-bold truncate w-full">{formatCurrency(analytics.todaySales)}</p>
                <p className="text-xs text-muted-foreground">Total Penjualan</p>
              </div>
            </CardContent>
          </Card>

          <Card className="min-w-0 overflow-hidden">
            <CardContent className="p-3">
              <div className="flex flex-col items-center text-center">
                <div className="p-2 bg-blue-100 rounded-lg mb-2">
                  <ShoppingCart className="h-5 w-5 text-blue-600" />
                </div>
                <p className="text-base font-bold">{analytics.totalTransactions}</p>
                <p className="text-xs text-muted-foreground">Total Transaksi</p>
              </div>
            </CardContent>
          </Card>

          <Card className="min-w-0 overflow-hidden">
            <CardContent className="p-3">
              <div className="flex flex-col items-center text-center">
                <div className="p-2 bg-purple-100 rounded-lg mb-2">
                  <TrendingUp className="h-5 w-5 text-purple-600" />
                </div>
                <p className="text-base font-bold truncate w-full">{formatCurrency(analytics.averageTransaction)}</p>
                <p className="text-xs text-muted-foreground">Rata-rata</p>
              </div>
            </CardContent>
          </Card>

          <Card className="min-w-0 overflow-hidden">
            <CardContent className="p-3">
              <div className="flex flex-col items-center text-center">
                <div className="p-2 bg-orange-100 rounded-lg mb-2">
                  <Package className="h-5 w-5 text-orange-600" />
                </div>
                <p className="text-base font-bold">{analytics.productsSold.reduce((total, product) => total + product.quantity, 0)}</p>
                <p className="text-xs text-muted-foreground">Produk Terjual</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Payment Method Summary Table */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Receipt className="h-5 w-5" />
              Ringkasan Metode Pembayaran
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Metode Pembayaran</TableHead>
                  <TableHead className="text-center">Jumlah Transaksi</TableHead>
                  <TableHead className="text-right">Total Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {calculatePaymentSummary().map((payment) => (
                  <TableRow key={payment.method}>
                    <TableCell className="font-medium">{payment.method}</TableCell>
                    <TableCell className="text-center">{payment.count} transaksi</TableCell>
                    <TableCell className="text-right font-bold">{formatCurrency(payment.total)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Items Sold Summary Table */}
        {analytics.productsSold && analytics.productsSold.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Package className="h-5 w-5" />
                Ringkasan Produk Terjual
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">No</TableHead>
                    <TableHead>Nama Produk</TableHead>
                    <TableHead className="text-center">Qty Terjual</TableHead>
                    <TableHead className="text-right">Revenue</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {analytics.productsSold.map((product, index) => (
                    <TableRow key={product.name}>
                      <TableCell>
                        <Badge variant="outline">#{index + 1}</Badge>
                      </TableCell>
                      <TableCell className="font-medium">{product.name}</TableCell>
                      <TableCell className="text-center">{product.quantity} pcs</TableCell>
                      <TableCell className="text-right font-bold">{formatCurrency(product.revenue)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}

        {/* Sales Growth Chart */}
        {analytics.chartData && analytics.chartData.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="h-5 w-5" />
                Grafik Penjualan Periode
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={analytics.chartData}>
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip 
                      formatter={(value: number) => [formatCurrency(value), 'Penjualan']}
                      labelFormatter={(label) => `Tanggal: ${label}`}
                    />
                    <Line 
                      type="monotone" 
                      dataKey="sales" 
                      stroke="#dc2626" 
                      strokeWidth={2}
                      dot={{ fill: '#dc2626', strokeWidth: 2, r: 4 }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Products Sold Summary */}
        {analytics.productsSold && analytics.productsSold.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Package className="h-5 w-5" />
                Total Produk Terjual
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-64">
                <div className="space-y-2">
                  {analytics.productsSold.map((product, index) => (
                    <div key={product.name} className="flex items-center justify-between p-3 border rounded-lg">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">#{index + 1}</Badge>
                        <div>
                          <p className="font-medium">{product.name}</p>
                          <p className="text-sm text-muted-foreground">
                            Revenue: {formatCurrency(product.revenue)}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-red-600">{product.quantity}</p>
                        <p className="text-xs text-muted-foreground">pcs</p>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        )}

        {/* Transaction History */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Receipt className="h-5 w-5" />
              History Transaksi - {new Date(startDate).toLocaleDateString('id-ID')} s/d {new Date(endDate).toLocaleDateString('id-ID')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {analytics.transactions.length > 0 ? (
                analytics.transactions.map((transaction) => (
                  <div key={transaction.id}>
                    <div 
                      className="flex items-center justify-between p-4 bg-gradient-to-r from-red-50 to-red-100 rounded-lg cursor-pointer hover:shadow-md transition-all"
                      onClick={() => setShowTransactionDetail(
                        showTransactionDetail === transaction.id ? null : transaction.id
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-red-200 rounded-lg">
                          <Receipt className="h-4 w-4 text-red-600" />
                        </div>
                        <div>
                          <p className="font-medium">#{transaction.transaction_number}</p>
                          <p className="text-sm text-muted-foreground">
                            {formatTime(transaction.transaction_date)} • Shift {transaction.shift_number}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {transaction.payment_method.toUpperCase()} • {transaction.status}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="text-right">
                          <p className="font-semibold text-red-600">{formatCurrency(transaction.final_amount)}</p>
                          <p className="text-xs text-muted-foreground">{transaction.items.length} item</p>
                        </div>
                        <ChevronRight 
                          className={`h-4 w-4 text-muted-foreground transition-transform ${
                            showTransactionDetail === transaction.id ? 'rotate-90' : ''
                          }`} 
                        />
                      </div>
                    </div>
                    
                    {/* Transaction Detail */}
                    {showTransactionDetail === transaction.id && (
                      <div className="mt-2 p-4 bg-white border rounded-lg ml-4">
                        <h4 className="font-medium mb-3 flex items-center gap-2">
                          <Eye className="h-4 w-4" />
                          Detail Item
                        </h4>
                        <div className="space-y-2">
                          {transaction.items.map((item, index) => (
                            <div key={index} className="flex justify-between items-center p-2 bg-gray-50 rounded">
                              <div>
                                <p className="font-medium text-sm">{item.product_name}</p>
                                <p className="text-xs text-muted-foreground">
                                  {item.quantity}x @ {formatCurrency(item.unit_price)}
                                </p>
                              </div>
                              <p className="font-semibold text-sm">{formatCurrency(item.total_price)}</p>
                            </div>
                          ))}
                          <div className="border-t pt-2 mt-2">
                            <div className="flex justify-between items-center font-semibold">
                              <p>Total:</p>
                              <p className="text-red-600">{formatCurrency(transaction.final_amount)}</p>
                            </div>
                            <div className="flex gap-2 mt-3">
                              <Button 
                                variant="outline" 
                                size="sm" 
                                className="flex-1"
                                onClick={() => setSelectedReceipt(transaction)}
                              >
                                <FileText className="h-4 w-4 mr-2" />
                                E-Receipt
                              </Button>
                              <Button 
                                variant="outline" 
                                size="sm"
                                onClick={() => setVoidingTransaction(transaction)}
                                className="flex-1 text-orange-600 hover:text-orange-700 border-orange-200"
                                disabled={transaction.is_voided || pendingVoidIds.includes(transaction.id)}
                              >
                                <Ban className="h-4 w-4 mr-2" />
                                {transaction.is_voided
                                  ? 'Dibatalkan'
                                  : pendingVoidIds.includes(transaction.id)
                                    ? 'Menunggu Persetujuan'
                                    : 'Void'}
                              </Button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div className="text-center py-8">
                  <Receipt className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <p className="text-muted-foreground">Belum ada transaksi pada tanggal ini</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Riwayat Transaksi Void */}
        {voidedTransactions.length > 0 && (
          <Card className="border-orange-200">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2 text-orange-600">
                <Ban className="h-5 w-5" />
                Riwayat Void ({voidedTransactions.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {voidedTransactions.map((transaction) => (
                  <div key={transaction.id} className="p-4 rounded-lg bg-orange-50 border border-orange-200">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-medium line-through">#{transaction.transaction_number}</p>
                        <p className="text-sm text-muted-foreground">
                          {formatTime(transaction.transaction_date)} • Shift {transaction.shift_number}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {transaction.items.map((i) => `${i.quantity}x ${i.product_name}`).join(', ')}
                        </p>
                        {transaction.void_reason && (
                          <p className="text-xs text-orange-700 mt-1">Alasan: {transaction.void_reason}</p>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-semibold text-muted-foreground line-through">
                          {formatCurrency(transaction.final_amount)}
                        </p>
                        <Badge variant="outline" className="text-orange-600 border-orange-300 mt-1">
                          Void
                        </Badge>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground mt-3">
                Transaksi void tidak dihitung pada omzet, dan stoknya sudah dikembalikan ke stok rider.
              </p>
            </CardContent>
          </Card>
        )}

        {/* Location-Based Sales Analysis */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MapPin className="h-5 w-5" />
              Analisis Penjualan per Lokasi
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-64">
              <div className="space-y-3">
                {analytics.locationSales.map((location, index) => (
                  <div 
                    key={location.location_name} 
                    className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50 cursor-pointer transition-colors"
                    onClick={() => setShowLocationDetail(showLocationDetail === location.location_name ? null : location.location_name)}
                  >
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge variant="outline">#{index + 1}</Badge>
                        <h4 className="font-medium">{location.location_name}</h4>
                      </div>
                       <div className="flex items-center gap-4 text-sm text-muted-foreground">
                         <span>{location.transaction_count} Transaksi</span>
                         <span>{location.transactions.reduce((sum, t) => sum + t.items.reduce((itemSum, item) => itemSum + item.quantity, 0), 0)} item</span>
                         <span>Rp {location.total_sales.toLocaleString('id-ID')}</span>
                       </div>
                    </div>
                    <ChevronRight className={`h-4 w-4 transition-transform ${showLocationDetail === location.location_name ? 'rotate-90' : ''}`} />
                  </div>
                ))}
                
                {analytics.locationSales.length === 0 && (
                  <div className="text-center py-4 text-muted-foreground">
                    <MapPin className="h-8 w-8 mx-auto mb-2 opacity-50" />
                    <p>Belum ada data lokasi penjualan</p>
                  </div>
                )}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>

        {/* Location Detail Modal */}
        {showLocationDetail && (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <MapPin className="h-5 w-5" />
                  Detail: {showLocationDetail}
                </CardTitle>
                <Button 
                  variant="ghost" 
                  size="sm" 
                  onClick={() => setShowLocationDetail(null)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-64">
                <div className="space-y-3">
                  {analytics.locationSales
                    .find(loc => loc.location_name === showLocationDetail)
                    ?.transactions.map((transaction) => (
                      <div key={transaction.id} className="border rounded-lg p-3">
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-medium">{transaction.transaction_number}</span>
                          <Badge variant={transaction.status === 'completed' ? 'default' : 'secondary'}>
                            {transaction.status}
                          </Badge>
                        </div>
                        <div className="text-sm text-muted-foreground space-y-1">
                          <p>💰 Rp {transaction.final_amount.toLocaleString('id-ID')}</p>
                          <p>💳 {transaction.payment_method.toUpperCase()}</p>
                          {transaction.customer_name && (
                            <p>👤 {transaction.customer_name}</p>
                          )}
                          <p>🕒 {new Date(transaction.transaction_date).toLocaleTimeString('id-ID', {
                            hour: '2-digit',
                            minute: '2-digit'
                          })}</p>
                        </div>
                      </div>
                    ))
                  }
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        )}
      </div>
      
      {/* E-Receipt Modal */}
      {selectedReceipt && (
        <EReceipt 
          transaction={{
            ...selectedReceipt,
            transaction_items: selectedReceipt.items.map(item => ({
              id: crypto.randomUUID(),
              product_id: crypto.randomUUID(),
              quantity: item.quantity,
              unit_price: item.unit_price,
              total_price: item.total_price,
              products: { name: item.product_name }
            }))
          }}
          cashierName={riderName}
          onClose={() => setSelectedReceipt(null)}
        />
      )}

      <Dialog open={!!voidingTransaction} onOpenChange={(open) => !open && setVoidingTransaction(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Permohonan Pembatalan Transaksi</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">
                Nomor Transaksi: <span className="font-medium text-foreground">{voidingTransaction?.transaction_number}</span>
              </p>
              <p className="text-sm text-muted-foreground">
                Total: <span className="font-medium text-foreground">Rp {voidingTransaction?.final_amount.toLocaleString('id-ID')}</span>
              </p>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Alasan Pembatalan</label>
              <Textarea
                placeholder="Contoh: ada kesalahan input"
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                rows={4}
              />
            </div>
          </div>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setVoidingTransaction(null);
                setVoidReason('');
              }}
              disabled={submittingVoid}
            >
              Batal
            </Button>
            <Button
              onClick={async () => {
                if (!voidingTransaction || !voidReason.trim()) {
                  toast.error('Harap isi alasan pembatalan');
                  return;
                }

                setSubmittingVoid(true);
                try {
                  const { data: { user } } = await supabase.auth.getUser();
                  if (!user) throw new Error('User not authenticated');

                  const { data: profile } = await supabase
                    .from('profiles')
                    .select('id, branch_id')
                    .eq('user_id', user.id)
                    .single();

                  if (!profile) throw new Error('Profile not found');

                  // Cegah pengajuan ganda
                  const { data: existing } = await supabase
                    .from('transaction_void_requests')
                    .select('id')
                    .eq('transaction_id', voidingTransaction.id)
                    .eq('status', 'pending')
                    .maybeSingle();
                  if (existing) {
                    toast.info('Pengajuan void untuk transaksi ini sudah ada dan menunggu persetujuan.');
                    setVoidingTransaction(null);
                    setVoidReason('');
                    return;
                  }

                  const { error } = await supabase
                    .from('transaction_void_requests')
                    .insert({
                      transaction_id: voidingTransaction.id,
                      rider_id: profile.id,
                      branch_id: profile.branch_id,
                      reason: voidReason.trim()
                    });

                  if (error) throw error;

                  toast.success('Permohonan pembatalan berhasil diajukan!');
                  setVoidingTransaction(null);
                  setVoidReason('');
                  fetchAnalytics(); // Refresh data
                } catch (error: any) {
                  console.error('Error submitting void request:', error);
                  toast.error('Gagal mengajukan permohonan: ' + error.message);
                } finally {
                  setSubmittingVoid(false);
                }
              }}
              disabled={!voidReason.trim() || submittingVoid}
            >
              {submittingVoid ? 'Mengirim...' : 'Ajukan Permohonan'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ScrollArea>
  );
};

export default MobileRiderAnalyticsEnhanced;