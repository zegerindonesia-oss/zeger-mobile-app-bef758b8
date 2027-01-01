import { addDaysYmd, buildShiftPicker } from "@/lib/shift-cycle";
import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Check, Package, CalendarIcon, History, DollarSign, Eye, Plus, Trash2 } from "lucide-react";
import { format } from "date-fns";
import { id } from "date-fns/locale";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface StockMovement {
  id: string;
  product_id: string;
  quantity: number;
  reference_id: string;
  created_at: string;
  rider_id: string;
  branch_id: string;
  status: string;
  verification_photo_url?: string;
  products: {
    name: string;
    category: string;
    price?: number;
  };
  profiles: {
    full_name: string;
  };
}

interface Shift {
  id: string;
  rider_id: string;
  shift_date: string;
  shift_number: number;
  shift_start_time: string | null;
  shift_end_time: string | null;
  total_sales: number;
  cash_collected: number;
  total_transactions: number;
  report_submitted: boolean;
  report_verified: boolean;
  notes?: string;
  operationalExpenses?: Array<{
    shift_id: string;
    amount: number;
    expense_type: string;
    description: string;
  }>;
}

interface Rider {
  id: string;
  full_name: string;
}

interface CombinedRiderReport {
  riderId: string;
  riderName: string;
  stockReturns: StockMovement[];
  cashDeposit?: Shift;
  verificationQuantities: Record<string, number>;
  salesBreakdown?: { cash: number; qris: number; transfer: number; total: number };
}

interface EnhancedShiftReportProps {
  userProfileId: string;
  branchId: string;
  riders: Record<string, Rider>;
}

export const EnhancedShiftReport = ({ userProfileId, branchId, riders }: EnhancedShiftReportProps) => {
  const [combinedReports, setCombinedReports] = useState<CombinedRiderReport[]>([]);
  const [shiftHistory, setShiftHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [newExpense, setNewExpense] = useState<Record<string, { expense_type: string; description: string; amount: string }>>({});
  const [addingExpense, setAddingExpense] = useState<string | null>(null);
  
  // History filters
  const [selectedUser, setSelectedUser] = useState<string>("all");
  // Default to today only for faster initial load
  const [startDate, setStartDate] = useState<Date>(new Date());
  const [endDate, setEndDate] = useState<Date>(new Date());

  useEffect(() => {
    fetchCombinedReports();
    fetchShiftHistory();
  }, [branchId, selectedUser, startDate, endDate]);

  const fetchCombinedReports = async () => {
    try {
      // Fetch stock returns
      const { data: stockData, error: stockError } = await supabase
        .from('stock_movements')
        .select(`
          id,
          product_id,
          quantity,
          reference_id,
          created_at,
          rider_id,
          branch_id,
          status,
          verification_photo_url,
          products!inner(name, category, price, cost_price),
          profiles!stock_movements_rider_id_fkey(full_name)
        `)
        .eq('movement_type', 'return')
        .eq('branch_id', branchId)
        .in('status', ['pending', 'returned'])
        .order('created_at', { ascending: false });

      if (stockError) throw stockError;

      // Fetch shifts with notes
      const { data: shiftData, error: shiftError } = await supabase
        .from('shift_management')
        .select('id, rider_id, shift_date, shift_number, shift_start_time, shift_end_time, total_sales, cash_collected, total_transactions, report_submitted, report_verified, notes, created_at')
        .eq('branch_id', branchId)
        .eq('report_submitted', true)
        .eq('report_verified', false)
        .order('created_at', { ascending: false });

      if (shiftError) throw shiftError;

      // Fetch operational expenses for shifts
      let operationalExpenses: Record<string, any[]> = {};
      if (shiftData && shiftData.length > 0) {
        const shiftIds = shiftData.map(s => s.id);
        const { data: expensesData, error: expensesError } = await supabase
          .from('daily_operational_expenses')
          .select('id, shift_id, amount, expense_type, description')
          .in('shift_id', shiftIds);
        
        if (expensesError) throw expensesError;
        
        // Group expenses by shift_id
        (expensesData || []).forEach((expense: any) => {
          if (!operationalExpenses[expense.shift_id]) {
            operationalExpenses[expense.shift_id] = [];
          }
          operationalExpenses[expense.shift_id].push(expense);
        });
      }

      // Combine data by rider
      const riderMap: Record<string, CombinedRiderReport> = {};

      // Add stock returns to rider reports
      stockData?.forEach((movement) => {
        const riderId = movement.rider_id;
        if (!riderMap[riderId]) {
          riderMap[riderId] = {
            riderId,
            riderName: movement.profiles?.full_name || 'Unknown Rider',
            stockReturns: [],
            verificationQuantities: {}
          };
        }
        riderMap[riderId].stockReturns.push(movement);
        riderMap[riderId].verificationQuantities[movement.id] = movement.quantity;
      });

      // Add cash deposits to rider reports with operational expenses
      shiftData?.forEach((shift) => {
        const riderId = shift.rider_id;
        if (!riderMap[riderId]) {
          riderMap[riderId] = {
            riderId,
            riderName: riders[riderId]?.full_name || 'Unknown Rider',
            stockReturns: [],
            verificationQuantities: {}
          };
        }
        riderMap[riderId].cashDeposit = {
          ...shift,
          operationalExpenses: operationalExpenses[shift.id] || []
        };
      });

      // Fetch sales breakdown per rider per shift_date for pending shifts
      if (shiftData && shiftData.length > 0) {
        for (const shift of shiftData) {
          try {
            const { data: txs } = await supabase
              .from('transactions')
              .select('final_amount, payment_method')
              .eq('status', 'completed')
              .eq('is_voided', false)
              .eq('rider_id', shift.rider_id)
              .gte('transaction_date', `${shift.shift_date}T00:00:00+07:00`)
              .lte('transaction_date', `${shift.shift_date}T23:59:59+07:00`);
            const breakdown = { cash: 0, qris: 0, transfer: 0, total: 0 };
            (txs || []).forEach((t: any) => {
              const amt = Number(t.final_amount || 0);
              const m = (t.payment_method || '').toLowerCase().trim();
              if (m === 'cash' || m === 'tunai') breakdown.cash += amt;
              else if (m === 'qris') breakdown.qris += amt;
              else if (m === 'transfer' || m === 'bank_transfer') breakdown.transfer += amt;
              breakdown.total += amt;
            });
            if (riderMap[shift.rider_id]) {
              riderMap[shift.rider_id].salesBreakdown = breakdown;
            }
          } catch (e) {
            console.error('sales breakdown error', e);
          }
        }
      }

      setCombinedReports(Object.values(riderMap));
    } catch (error: any) {
      console.error('Error fetching combined reports:', error);
      toast.error('Gagal memuat data laporan shift');
    }
  };

  const updateVerificationQuantity = (riderId: string, itemId: string, quantity: number) => {
    setCombinedReports(prev => prev.map(report => 
      report.riderId === riderId 
        ? {
            ...report,
            verificationQuantities: {
              ...report.verificationQuantities,
              [itemId]: quantity
            }
          }
        : report
    ));
  };

  const handleAddExpense = async (shift: Shift) => {
    const form = newExpense[shift.id] || { expense_type: '', description: '', amount: '' };
    const amt = Number(form.amount);
    if (!form.expense_type.trim()) { toast.error('Pilih kategori beban'); return; }
    if (!amt || amt <= 0) { toast.error('Jumlah tidak valid'); return; }
    setAddingExpense(shift.id);
    try {
      const { error } = await supabase.from('daily_operational_expenses').insert({
        rider_id: shift.rider_id,
        shift_id: shift.id,
        expense_type: form.expense_type.trim(),
        amount: amt,
        description: form.description?.trim() || null,
        expense_date: shift.shift_date,
      });
      if (error) throw error;
      toast.success('Beban berhasil ditambahkan');
      setNewExpense(prev => ({ ...prev, [shift.id]: { expense_type: '', description: '', amount: '' } }));
      await fetchCombinedReports();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Gagal menambah beban');
    } finally {
      setAddingExpense(null);
    }
  };

  const handleDeleteExpense = async (expenseId: string) => {
    try {
      const { error } = await supabase.from('daily_operational_expenses').delete().eq('id', expenseId);
      if (error) throw error;
      toast.success('Beban dihapus');
      await fetchCombinedReports();
    } catch (e: any) {
      toast.error(e.message || 'Gagal menghapus beban');
    }
  };

  const updateBranchInventory = async (productId: string, quantity: number) => {
    try {
      const { data: existingInventory } = await supabase
        .from('inventory')
        .select('*')
        .eq('branch_id', branchId)
        .eq('product_id', productId)
        .is('rider_id', null)
        .maybeSingle();

      if (existingInventory) {
        await supabase
          .from('inventory')
          .update({
            stock_quantity: existingInventory.stock_quantity + quantity,
            last_updated: new Date().toISOString()
          })
          .eq('id', existingInventory.id);
      } else {
        await supabase
          .from('inventory')
          .insert([{
            branch_id: branchId,
            product_id: productId,
            stock_quantity: quantity,
            rider_id: null
          }]);
      }
    } catch (error: any) {
      console.error('Error updating branch inventory:', error);
    }
  };

  const [wasteReason, setWasteReason] = useState<Record<string, string>>({});
  const [wasteDone, setWasteDone] = useState<Record<string, boolean>>({});
  const recordWaste = async (riderId: string, item: any, qty: number) => {
    const reason = wasteReason[item.id];
    if (!reason) { toast.error('Pilih alasan waste dulu'); return; }
    const { error } = await supabase.from('product_waste').insert({
      rider_id: riderId, branch_id: branchId, product_id: item.product_id, quantity: qty,
      waste_reason: reason, notes: 'Dari laporan shift pengembalian', hpp: Number(item.products?.cost_price || 0), created_by: userProfileId,
    } as any);
    if (error) { toast.error('Gagal catat waste: ' + error.message); return; }
    setWasteDone((s) => ({ ...s, [item.id]: true }));
    toast.success(`${qty} ${item.products?.name} tercatat sebagai waste`);
  };

  const handleAcceptRiderReport = async (riderId: string) => {
    const report = combinedReports.find(r => r.riderId === riderId);
    if (!report) return;

    setLoading(true);
    try {
      // Confirm stock returns
      for (const item of report.stockReturns) {
        const verifiedQuantity = report.verificationQuantities[item.id] || 0;
        
        await supabase
          .from('stock_movements')
          .update({
            status: 'received',
            actual_delivery_date: new Date().toISOString(),
            notes: `Verified quantity: ${verifiedQuantity} (expected: ${item.quantity})`
          })
          .eq('id', item.id);

        // Update branch inventory with verified quantity
        await updateBranchInventory(item.product_id, verifiedQuantity);
      }

      // Approve cash deposit if exists
      if (report.cashDeposit) {
        const selisihDetail = report.stockReturns
          .map((it) => {
            const fisik = report.verificationQuantities[it.id] ?? it.quantity;
            const kurang = Math.max(0, (it.quantity || 0) - fisik);
            const price = Number((it.products as any).price || 0);
            return kurang > 0
              ? { product_name: it.products?.name || '-', qty: kurang, price, amount: kurang * price }
              : null;
          })
          .filter(Boolean) as any[];
        const selisihAmount = selisihDetail.reduce((s, d) => s + Number(d.amount || 0), 0);

        await supabase
          .from('shift_management')
          .update({
            report_verified: true,
            verified_by: userProfileId,
            verified_at: new Date().toISOString(),
            selisih_stok_amount: selisihAmount,
            selisih_stok_detail: selisihDetail
          })
          .eq('id', report.cashDeposit.id);
      }

      toast.success('Laporan shift berhasil diterima!');
      await fetchCombinedReports();
    } catch (error: any) {
      console.error('Error accepting rider report:', error);
      toast.error('Gagal menerima laporan shift');
    } finally {
      setLoading(false);
    }
  };

  const fetchShiftHistory = async () => {
    try {
      // Fetch shift history based on filters
      let query = supabase
        .from('shift_management')
        .select(`
          id,
          rider_id,
          shift_date,
          shift_number,
          shift_start_time,
          shift_end_time,
          total_sales,
          cash_collected,
          report_verified,
          verified_by,
          verified_at,
          selisih_stok_amount,
          selisih_stok_detail
        `)
        .eq('branch_id', branchId)
        .eq('report_verified', true)
        .gte('shift_date', format(startDate, 'yyyy-MM-dd'))
        .lte('shift_date', format(endDate, 'yyyy-MM-dd'))
        .order('verified_at', { ascending: false });

      if (selectedUser !== "all") {
        query = query.eq('rider_id', selectedUser);
      }

      const { data: shiftsData, error } = await query;
      if (error) throw error;

      const shiftIds = (shiftsData || []).map((s: any) => s.id);
      let returnsByShift: Record<string, any[]> = {};
      let receivedByShift: Record<string, any[]> = {};
      let requestsByShift: Record<string, any[]> = {};
      let photosByShift: Record<string, string[]> = {};

      if (shiftIds.length > 0) {
        const startStrRcv = format(startDate, 'yyyy-MM-dd');
        const endStrRcv = format(endDate, 'yyyy-MM-dd');
        const nextDayRcv = addDaysYmd(endStrRcv, 1);
        const shiftRiderIds = [...new Set(shiftsData.map((s: any) => s.rider_id))];

        // Get stock returns for these shifts WITH date filter (+12h next-day grace for overnight shifts)
        // Previously unfiltered query hit Supabase 1,000-row cap on 19,900+ old rows, showing 0 returns!
        const { data: returnsRes, error: returnsError } = await supabase
          .from('stock_movements')
          .select(`
            id, product_id, quantity, status, verification_photo_url, created_at, rider_id, notes,
            products(name, category)
          `)
          .in('movement_type', ['return', 'out'])
          .in('rider_id', shiftRiderIds)
          .gte('created_at', `${startStrRcv}T00:00:00+07:00`)
          .lte('created_at', `${nextDayRcv}T12:00:00+07:00`)
          .order('created_at', { ascending: false });

        if (returnsError) throw returnsError;

        // One shift = one cycle: each return belongs to exactly one shift (overnight-aware Jakarta)
        const pickShift = buildShiftPicker(shiftsData as any[]);
        shiftIds.forEach((sid) => { returnsByShift[sid] = []; receivedByShift[sid] = []; requestsByShift[sid] = []; });
        (returnsRes || []).forEach((ret: any) => {
          const s = pickShift(ret.rider_id, ret.created_at);
          if (s && returnsByShift[s.id]) returnsByShift[s.id].push(ret);
        });

        // Fetch received stock (BH -> rider) partitioned per shift by time window (with source reference_type)
        const { data: receivedRes, error: receivedErr } = await supabase
          .from('stock_movements')
          .select(`
            id, product_id, quantity, status, actual_delivery_date, created_at, rider_id, reference_type, reference_id, notes,
            products(name, category)
          `)
          .eq('branch_id', branchId)
          .in('movement_type', ['transfer', 'in', 'adjustment'])
          .eq('status', 'received')
          .not('actual_delivery_date', 'is', null)
          .in('rider_id', shiftRiderIds)
          .gte('actual_delivery_date', `${startStrRcv}T00:00:00+07:00`)
          .lte('actual_delivery_date', `${nextDayRcv}T12:00:00+07:00`);
        if (receivedErr) throw receivedErr;

        (receivedRes || []).forEach((rec: any) => {
          const s = pickShift(rec.rider_id, rec.actual_delivery_date);
          if (s && receivedByShift[s.id]) receivedByShift[s.id].push(rec);
        });

        // Fetch rider_stock_requests for audit trail (Order Rider vs Dikirim Hub)
        const { data: reqsRes } = await (supabase as any)
          .from('rider_stock_requests')
          .select('id, rider_id, status, created_at, notes, hub_notes, items:rider_stock_request_items(id, product_id, requested_qty, approved_qty, product:products(name, category))')
          .in('rider_id', shiftRiderIds)
          .gte('created_at', `${startStrRcv}T00:00:00+07:00`)
          .lte('created_at', `${endStrRcv}T23:59:59+07:00`)
          .order('created_at', { ascending: true });
        (reqsRes || []).forEach((req: any) => {
          const s = pickShift(req.rider_id, req.created_at);
          if (s && requestsByShift[s.id]) requestsByShift[s.id].push(req);
        });

        // Get photos from daily_reports
        const { data: reportsRes, error: reportsError } = await supabase
          .from('daily_reports')
          .select('id, shift_id, photos')
          .in('shift_id', shiftIds);

        if (reportsError) throw reportsError;

        reportsRes?.forEach((rep: any) => {
          const photos = Array.isArray(rep.photos) ? rep.photos : [];
          photosByShift[rep.shift_id] = photos as string[];
        });

        // Calculate payment breakdown PER SHIFT (overnight-aware via pickShift)
        const salesByShift: Record<string, { cash: number; qris: number; transfer: number; total: number }> = {};
        shiftIds.forEach((sid) => { salesByShift[sid] = { cash: 0, qris: 0, transfer: 0, total: 0 }; });

        const txIdsByShift: Record<string, string[]> = {};
        shiftIds.forEach((sid) => { txIdsByShift[sid] = []; });

        for (const riderId of shiftRiderIds) {
          try {
            const { data: transData, error: transError } = await supabase
              .from('transactions')
              .select('id, final_amount, payment_method, rider_id, transaction_date')
              .eq('status', 'completed')
              .eq('rider_id', riderId)
              .gte('transaction_date', `${startStrRcv}T00:00:00+07:00`)
              .lte('transaction_date', `${nextDayRcv}T12:00:00+07:00`);
            if (transError) throw transError;

            (transData || []).forEach((t: any) => {
              const chosen = pickShift(riderId, t.transaction_date);
              if (!chosen) return;
              const bucket = salesByShift[chosen.id];
              if (!bucket) return;
              const amt = Number(t.final_amount || 0);
              const method = (t.payment_method || '').toLowerCase().trim();
              if (method === 'cash' || method === 'tunai') bucket.cash += amt;
              else if (method === 'qris') bucket.qris += amt;
              else if (method === 'transfer' || method === 'bank_transfer') bucket.transfer += amt;
              bucket.total += amt;
              if (t.id && txIdsByShift[chosen.id]) txIdsByShift[chosen.id].push(t.id);
            });
          } catch (error) {
            console.error(`Error fetching data for rider ${riderId}:`, error);
          }
        }

        // Fetch transaction items per shift (aggregated by product)
        const soldByShift: Record<string, Record<string, { product_id: string; product_name: string; category: string; qty: number; first_time: string }>> = {};
        shiftIds.forEach((sid) => { soldByShift[sid] = {}; });
        const allTxIds = Object.values(txIdsByShift).flat();
        if (allTxIds.length > 0) {
          // Chunk to avoid URL length limits
          const chunkSize = 200;
          const itemsByTxId: Record<string, any[]> = {};
          for (let i = 0; i < allTxIds.length; i += chunkSize) {
            const chunk = allTxIds.slice(i, i + chunkSize);
            const { data: itemsRes } = await supabase
              .from('transaction_items')
              .select('transaction_id, product_id, quantity, created_at, products(name, category)')
              .in('transaction_id', chunk);
            (itemsRes || []).forEach((it: any) => {
              if (!itemsByTxId[it.transaction_id]) itemsByTxId[it.transaction_id] = [];
              itemsByTxId[it.transaction_id].push(it);
            });
          }
          Object.entries(txIdsByShift).forEach(([sid, txIds]) => {
            txIds.forEach((txid) => {
              (itemsByTxId[txid] || []).forEach((it: any) => {
                const pid = it.product_id;
                if (!pid) return;
                const bucket = soldByShift[sid];
                if (!bucket[pid]) {
                  bucket[pid] = {
                    product_id: pid,
                    product_name: it.products?.name || '-',
                    category: it.products?.category || '-',
                    qty: 0,
                    first_time: it.created_at,
                  };
                }
                bucket[pid].qty += Number(it.quantity || 0);
                if (it.created_at && it.created_at < bucket[pid].first_time) bucket[pid].first_time = it.created_at;
              });
            });
          });
        }
        (window as any).__soldByShift = soldByShift;

        // Get daily operational expenses (exclude food) per shift
        const { data: opsData, error: opsError } = await supabase
          .from('daily_operational_expenses')
          .select('amount, expense_type, shift_id')
          .in('shift_id', shiftIds);
        if (opsError) throw opsError;
        const opsByShift: Record<string, number> = {};
        (opsData || []).forEach((op: any) => {
          if ((op.expense_type || '').toLowerCase() !== 'food') {
            opsByShift[op.shift_id] = (opsByShift[op.shift_id] || 0) + Number(op.amount || 0);
          }
        });

        // Attach aggregates to each shift record below via closure
        (window as any).__salesByShift = salesByShift;
        (window as any).__opsByShift = opsByShift;
      }

        const records = (shiftsData || []).map((shift: any) => {
        const items = returnsByShift[shift.id] || [];
        const unsoldTotal = items.reduce((sum: number, it: any) => sum + (it.quantity || 0), 0);
        // Count all return quantities regardless of verification status
        const returnedVerified = unsoldTotal;
        
        const shiftStartTime = shift.shift_start_time ? 
          new Date(shift.shift_start_time).toLocaleTimeString('id-ID', { 
            hour: '2-digit', 
            minute: '2-digit',
            timeZone: 'Asia/Jakarta'
          }) : '';
        
        const salesMap = (window as any).__salesByShift || {};
        const opsMap = (window as any).__opsByShift || {};
        const soldMap = (window as any).__soldByShift || {};
        const sales = salesMap[shift.id] || { cash: 0, qris: 0, transfer: 0, total: 0 };
        const ops = opsMap[shift.id] || 0;
        return {
          ...shift,
          rider_name: riders[shift.rider_id]?.full_name || 'Unknown Rider',
          return_items: items,
          received_items: receivedByShift[shift.id] || [],
          stock_requests: requestsByShift[shift.id] || [],
          sold_items_by_product: soldMap[shift.id] || {},
          products_unsold: unsoldTotal,
          products_returned: returnedVerified,
          shift_date_time: `${format(new Date(shift.shift_date), 'dd/MM/yyyy')} ${shiftStartTime}`.trim(),
          deposit_photos: photosByShift[shift.id] || [],
          sales_breakdown: sales,
          operational_daily: ops,
          selisih_stok: Number(shift.selisih_stok_amount || 0),
          calculated_cash_deposit: Math.max(0, (sales.cash || 0) + Number(shift.selisih_stok_amount || 0) - (ops || 0))
        };
      });

      setShiftHistory(records);
    } catch (error: any) {
      console.error('Error fetching shift history:', error);
      toast.error('Gagal memuat riwayat shift');
    }
  };

  return (
    <div className="space-y-6">
      {/* Combined Reports Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="h-5 w-5" />
            Laporan Shift - Pengembalian & Setoran
          </CardTitle>
        </CardHeader>
        <CardContent>
          {combinedReports.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              Tidak ada laporan shift yang perlu dikonfirmasi
            </div>
          ) : (
            <div className="space-y-6">
              {combinedReports.map((report) => (
                <Card key={report.riderId} className="border-2">
                  <CardHeader className="bg-muted/30">
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle className="text-lg">{report.riderName}</CardTitle>
                        <p className="text-sm text-muted-foreground">
                          {report.stockReturns.length > 0 
                            ? format(new Date(report.stockReturns[0].created_at), "dd MMM yyyy", { locale: id })
                            : report.cashDeposit 
                              ? format(new Date(report.cashDeposit.shift_date), "dd MMM yyyy", { locale: id })
                              : format(new Date(), "dd MMM yyyy", { locale: id })
                          }
                        </p>
                      </div>
                      <Badge variant="secondary">Menunggu Verifikasi</Badge>
                    </div>
                  </CardHeader>

                  <CardContent className="p-6">
                    {/* Stock Returns Section */}
                    {report.stockReturns.length > 0 && (
                      <div className="mb-6">
                        <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                          <Package className="h-5 w-5" />
                          Pengembalian Barang
                        </h3>

                        {/* Total pengembalian summary */}
                        <div className="mb-3 p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between">
                          <span className="font-medium text-amber-900">Total Pengembalian Stok</span>
                          <span className="font-bold text-amber-900">
                            {report.stockReturns.reduce((s, it) => s + (it.quantity || 0), 0)} item
                          </span>
                        </div>

                        <div className="overflow-x-auto">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Nama Menu</TableHead>
                                <TableHead className="text-right">Harga Menu</TableHead>
                                <TableHead className="text-center">Stok Sistem</TableHead>
                                <TableHead className="text-center">Stok Fisik</TableHead>
                                <TableHead className="text-center">Selisih Jumlah Stok</TableHead>
                                <TableHead className="text-right">Selisih Nilai Stok</TableHead>
                                <TableHead>Waste</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {report.stockReturns.map((item) => {
                                const fisik = report.verificationQuantities[item.id] ?? item.quantity;
                                const selisih = fisik - item.quantity;
                                const price = Number((item.products as any).price || 0);
                                const selisihNilai = selisih * price;
                                return (
                                  <TableRow key={item.id}>
                                    <TableCell>
                                      <div className="flex items-center gap-2">
                                        {item.verification_photo_url && (
                                          <img src={item.verification_photo_url} alt={item.products.name} className="w-10 h-10 object-cover rounded border" />
                                        )}
                                        <span className="font-medium">{item.products.name}</span>
                                      </div>
                                    </TableCell>
                                    <TableCell className="text-right">Rp {price.toLocaleString('id-ID')}</TableCell>
                                    <TableCell className="text-center font-medium">{item.quantity}</TableCell>
                                    <TableCell className="text-center">
                                      <Input
                                        type="number"
                                        min="0"
                                        className="w-20 text-center mx-auto"
                                        value={report.verificationQuantities[item.id] ?? ''}
                                        onChange={(e) => updateVerificationQuantity(report.riderId, item.id, parseInt(e.target.value) || 0)}
                                        placeholder="0"
                                      />
                                    </TableCell>
                                    <TableCell className={`text-center font-semibold ${selisih < 0 ? 'text-red-600' : selisih > 0 ? 'text-green-600' : ''}`}>
                                      {selisih > 0 ? `+${selisih}` : selisih}
                                    </TableCell>
                                    <TableCell className={`text-right font-semibold ${selisihNilai < 0 ? 'text-red-600' : selisihNilai > 0 ? 'text-green-600' : ''}`}>
                                      {selisihNilai < 0 ? '-' : ''}Rp {Math.abs(selisihNilai).toLocaleString('id-ID')}
                                    </TableCell>
                                    <TableCell>
                                      {selisih < 0 && (wasteDone[item.id] ? (
                                        <Badge className="bg-green-600">Waste tercatat</Badge>
                                      ) : (
                                        <div className="flex items-center gap-1 min-w-[220px]">
                                          <Select value={wasteReason[item.id] || ''} onValueChange={(v) => setWasteReason((s) => ({ ...s, [item.id]: v }))}>
                                            <SelectTrigger className="h-8"><SelectValue placeholder="Alasan waste" /></SelectTrigger>
                                            <SelectContent>
                                              {['Tumpah/Pecah', 'Rusak di Jalan', 'Basi/Kualitas Turun', 'Kemasan Bocor/Cacat', 'Kedaluwarsa', 'Lainnya'].map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                                            </SelectContent>
                                          </Select>
                                          <Button size="sm" className="h-8 bg-red-600 hover:bg-red-700" onClick={() => recordWaste(report.riderId, item, -selisih)}>Waste {-selisih}</Button>
                                        </div>
                                      ))}
                                    </TableCell>
                                  </TableRow>
                                );
                              })}
                              {(() => {
                                const totalSistem = report.stockReturns.reduce((s, it) => s + (it.quantity || 0), 0);
                                const totalFisik = report.stockReturns.reduce((s, it) => s + (report.verificationQuantities[it.id] ?? it.quantity), 0);
                                const totalSelisih = totalFisik - totalSistem;
                                const totalNilai = report.stockReturns.reduce((s, it) => {
                                  const fisik = report.verificationQuantities[it.id] ?? it.quantity;
                                  return s + ((fisik - it.quantity) * Number((it.products as any).price || 0));
                                }, 0);
                                return (
                                  <TableRow className="bg-muted/40 font-bold">
                                    <TableCell colSpan={2}>Total</TableCell>
                                    <TableCell className="text-center">{totalSistem}</TableCell>
                                    <TableCell className="text-center">{totalFisik}</TableCell>
                                    <TableCell className={`text-center ${totalSelisih < 0 ? 'text-red-600' : totalSelisih > 0 ? 'text-green-600' : ''}`}>
                                      {totalSelisih > 0 ? `+${totalSelisih}` : totalSelisih}
                                    </TableCell>
                                    <TableCell className={`text-right ${totalNilai < 0 ? 'text-red-600' : totalNilai > 0 ? 'text-green-600' : ''}`}>
                                      {totalNilai < 0 ? '-' : ''}Rp {Math.abs(totalNilai).toLocaleString('id-ID')}
                                    </TableCell>
                                    <TableCell />
                                  </TableRow>
                                );
                              })()}
                            </TableBody>
                          </Table>
                        </div>
                      </div>
                    )}

                    {/* Cash Deposit Section */}
                    {report.cashDeposit && (
                      <div className="mb-6">
                        <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                          <DollarSign className="h-5 w-5" />
                          Laporan Setoran Tunai
                        </h3>

                        {(() => {
                          const sb = report.salesBreakdown || { cash: 0, qris: 0, transfer: 0, total: Number(report.cashDeposit.total_sales || 0) };
                          const penjualan = sb.total || (sb.cash + sb.qris + sb.transfer);
                          // Selisih stok: stok fisik kurang dari stok sistem => rider wajib mengganti (masuk komponen pendapatan)
                          const selisihStok = report.stockReturns.reduce((s, it) => {
                            const fisik = report.verificationQuantities[it.id] ?? it.quantity;
                            const kurang = Math.max(0, (it.quantity || 0) - fisik);
                            return s + kurang * Number((it.products as any).price || 0);
                          }, 0);
                          const totalPenjualan = penjualan + selisihStok;
                          const expenses = report.cashDeposit.operationalExpenses || [];
                          const totalPengeluaran = expenses.reduce((s: number, e: any) => s + Number(e.amount || 0), 0);
                          const setoran = sb.cash + selisihStok - totalPengeluaran;
                          return (
                            <div className="p-5 border rounded-lg bg-white space-y-4">
                              {/* (A) Total Penjualan */}
                              <div>
                                <div className="flex justify-between items-center font-bold border-b pb-2 mb-2">
                                  <span>(A) Total Penjualan</span>
                                  <span>Rp {totalPenjualan.toLocaleString('id-ID')}</span>
                                </div>
                                <div className="pl-4 space-y-1 text-sm">
                                  <div className="flex justify-between"><span>Tunai</span><span>Rp {sb.cash.toLocaleString('id-ID')}</span></div>
                                  <div className="flex justify-between"><span>QRIS</span><span>Rp {sb.qris.toLocaleString('id-ID')}</span></div>
                                  <div className="flex justify-between"><span>Bank Transfer</span><span>Rp {sb.transfer.toLocaleString('id-ID')}</span></div>
                                  <div className={`flex justify-between ${selisihStok > 0 ? 'text-red-600 font-medium' : ''}`}>
                                    <span>Selisih Stok</span>
                                    <span>Rp {selisihStok.toLocaleString('id-ID')}</span>
                                  </div>
                                </div>
                              </div>


                              {/* (B) Total Pengeluaran Tunai */}
                              <div>
                                <div className="flex justify-between items-center font-bold border-b pb-2 mb-2">
                                  <span>(B) Total Pengeluaran Tunai</span>
                                  <span>Rp {totalPengeluaran.toLocaleString('id-ID')}</span>
                                </div>
                                {expenses.length > 0 ? (
                                  <div className="pl-4 space-y-1 text-sm">
                                    <div className="flex justify-between font-medium">
                                      <span>Beban Operasional</span>
                                      <span>Rp {totalPengeluaran.toLocaleString('id-ID')}</span>
                                    </div>
                                    <div className="pl-4 space-y-1 text-muted-foreground">
                                      {expenses.map((e: any, i: number) => (
                                        <div key={e.id || i} className="flex justify-between items-center gap-2">
                                          <span className="flex-1">{e.description || e.expense_type}</span>
                                          <span>Rp {Number(e.amount || 0).toLocaleString('id-ID')}</span>
                                          {e.id && (
                                            <Button
                                              variant="ghost"
                                              size="icon"
                                              className="h-6 w-6 text-red-600 hover:text-red-700"
                                              onClick={() => handleDeleteExpense(e.id)}
                                            >
                                              <Trash2 className="h-3.5 w-3.5" />
                                            </Button>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                ) : (
                                  <div className="pl-4 text-sm text-muted-foreground">Tidak ada pengeluaran</div>
                                )}

                                {/* Inline Add Expense Form */}
                                {report.cashDeposit && (
                                  <div className="mt-3 pl-4 p-3 border border-dashed rounded-lg bg-muted/20">
                                    <div className="flex items-center gap-2 mb-2 text-sm font-medium">
                                      <Plus className="h-4 w-4" />
                                      <span>Tambah Beban Operasional</span>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                                      <div className="md:col-span-3">
                                        <Select
                                          value={newExpense[report.cashDeposit.id]?.expense_type || ''}
                                          onValueChange={(v) =>
                                            setNewExpense(prev => ({
                                              ...prev,
                                              [report.cashDeposit!.id]: { ...(prev[report.cashDeposit!.id] || { description: '', amount: '' }), expense_type: v }
                                            }))
                                          }
                                        >
                                          <SelectTrigger className="h-9">
                                            <SelectValue placeholder="Kategori" />
                                          </SelectTrigger>
                                          <SelectContent>
                                            <SelectItem value="Bensin">Bensin</SelectItem>
                                            <SelectItem value="Makan">Makan</SelectItem>
                                            <SelectItem value="Parkir">Parkir</SelectItem>
                                            <SelectItem value="Pulsa">Pulsa</SelectItem>
                                            <SelectItem value="Service">Service</SelectItem>
                                            <SelectItem value="Beban Operasional Rider">Beban Operasional Rider</SelectItem>
                                            <SelectItem value="Lainnya">Lainnya</SelectItem>
                                          </SelectContent>
                                        </Select>
                                      </div>
                                      <div className="md:col-span-5">
                                        <Input
                                          placeholder="Keterangan (opsional)"
                                          className="h-9"
                                          value={newExpense[report.cashDeposit.id]?.description || ''}
                                          onChange={(e) =>
                                            setNewExpense(prev => ({
                                              ...prev,
                                              [report.cashDeposit!.id]: { ...(prev[report.cashDeposit!.id] || { expense_type: '', amount: '' }), description: e.target.value }
                                            }))
                                          }
                                        />
                                      </div>
                                      <div className="md:col-span-2">
                                        <Input
                                          type="number"
                                          min="0"
                                          placeholder="Jumlah"
                                          className="h-9"
                                          value={newExpense[report.cashDeposit.id]?.amount || ''}
                                          onChange={(e) =>
                                            setNewExpense(prev => ({
                                              ...prev,
                                              [report.cashDeposit!.id]: { ...(prev[report.cashDeposit!.id] || { expense_type: '', description: '' }), amount: e.target.value }
                                            }))
                                          }
                                        />
                                      </div>
                                      <div className="md:col-span-2">
                                        <Button
                                          onClick={() => handleAddExpense(report.cashDeposit!)}
                                          disabled={addingExpense === report.cashDeposit.id}
                                          className="h-9 w-full"
                                          size="sm"
                                        >
                                          <Plus className="h-4 w-4 mr-1" />
                                          Tambah
                                        </Button>
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>

                              {/* (A-B) Total Setoran Tunai */}
                              <div className="border-t-2 pt-3">
                                <div className="flex justify-between items-center font-bold text-base">
                                  <span>(A-B) Total Setoran Tunai</span>
                                  <span className="text-green-600">Rp {setoran.toLocaleString('id-ID')}</span>
                                </div>
                                <div className="pl-4 text-xs text-muted-foreground">Penjualan Tunai + Selisih Stok - Pengeluaran Tunai</div>
                              </div>

                              {report.cashDeposit.notes && (
                                <div className="mt-3 p-3 bg-muted/30 rounded">
                                  <h4 className="font-semibold text-sm mb-1">Catatan:</h4>
                                  <p className="text-sm">{report.cashDeposit.notes}</p>
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    )}

                    {/* Single Accept Button */}
                    <div className="flex justify-center pt-4">
                      <Button 
                        onClick={() => handleAcceptRiderReport(report.riderId)}
                        disabled={loading}
                        className="bg-green-600 hover:bg-green-700 px-8 py-3 text-lg font-semibold"
                        size="lg"
                      >
                        <Check className="w-5 h-5 mr-2" />
                        Terima
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* History Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="h-5 w-5" />
            Riwayat Laporan Shift
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <div>
              <Label>Pilih User</Label>
              <Select value={selectedUser} onValueChange={setSelectedUser}>
                <SelectTrigger>
                  <SelectValue placeholder="Pilih user" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua User</SelectItem>
                  {Object.values(riders).map((rider) => (
                    <SelectItem key={rider.id} value={rider.id}>
                      {rider.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Tanggal Awal</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full justify-start text-left font-normal">
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {format(startDate, "dd/MM/yyyy", { locale: id })}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={startDate}
                    onSelect={(date) => date && setStartDate(date)}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>
            <div>
              <Label>Tanggal Akhir</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full justify-start text-left font-normal">
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {format(endDate, "dd/MM/yyyy", { locale: id })}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={endDate}
                    onSelect={(date) => date && setEndDate(date)}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>
          </div>

          <Button onClick={fetchShiftHistory} className="mb-4">
            Apply Filter
          </Button>

          <div className="hidden md:grid grid-cols-8 gap-2 mb-2 p-2 rounded-lg bg-muted/30">
            <div>No. Transaksi</div>
            <div>Nama Rider</div>
            <div>Shift</div>
            <div>Tanggal</div>
            <div>Produk tidak terjual</div>
            <div>Produk Kembali</div>
            <div>Setoran Tunai</div>
            <div>Status</div>
          </div>
          {(() => {
            // Group shifts by (rider_id + shift_date)
            const groups: Record<string, { rider_id: string; rider_name: string; shift_date: string; shifts: any[] }> = {};
            shiftHistory.forEach((s: any) => {
              const dateKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(s.shift_date));
              const key = `${s.rider_id}__${dateKey}`;
              if (!groups[key]) groups[key] = { rider_id: s.rider_id, rider_name: s.rider_name, shift_date: dateKey, shifts: [] };
              groups[key].shifts.push(s);
            });
            const groupsArr = Object.values(groups).sort((a, b) => (a.shift_date < b.shift_date ? 1 : -1));
            return (
          <Accordion type="multiple" className="w-full space-y-3">
            {groupsArr.map((grp) => {
              const sorted = [...grp.shifts].sort((a, b) => (a.shift_number || 0) - (b.shift_number || 0));
              const dayTotals = sorted.reduce((acc, s: any) => {
                acc.deposit += Number(s.calculated_cash_deposit || 0);
                acc.sales += Number(s.sales_breakdown?.total || 0);
                acc.cash += Number(s.sales_breakdown?.cash || 0);
                acc.qris += Number(s.sales_breakdown?.qris || 0);
                acc.transfer += Number(s.sales_breakdown?.transfer || 0);
                acc.ops += Number(s.operational_daily || 0);
                acc.unsold += Number(s.products_unsold || 0);
                acc.returned += Number(s.products_returned || 0);
                return acc;
              }, { deposit: 0, sales: 0, cash: 0, qris: 0, transfer: 0, ops: 0, unsold: 0, returned: 0 });
              const groupKey = `${grp.rider_id}-${grp.shift_date}`;
              return (
                <div key={groupKey} className="border rounded-lg overflow-hidden">
                  <div className="bg-primary/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold">
                      {grp.rider_name} — {format(new Date(grp.shift_date), 'dd/MM/yyyy')}
                      <span className="ml-2 text-xs text-muted-foreground">({sorted.length} shift)</span>
                    </div>
                    <div className="text-sm">
                      Total Hari Ini: <span className="font-bold text-green-700">Rp {dayTotals.deposit.toLocaleString('id-ID')}</span>
                      <span className="ml-2 text-muted-foreground">(Sales Rp {dayTotals.sales.toLocaleString('id-ID')} • Beban Rp {dayTotals.ops.toLocaleString('id-ID')})</span>
                    </div>
                  </div>
                  <div className="p-2 space-y-1">
                    {sorted.map((shift: any) => (
              <AccordionItem key={shift.id} value={shift.id} className="border rounded">
                <AccordionTrigger className="hover:no-underline px-2">
                  <div className="grid grid-cols-8 gap-2 w-full text-left items-center">
                    <span className="font-mono text-xs md:text-sm">{shift.id}</span>
                    <span>{shift.rider_name}</span>
                    <span className="font-medium">#{shift.shift_number}</span>
                    <span>{shift.shift_date_time}</span>
                    <span>{Number(shift.products_unsold || 0)}</span>
                    <span>{Number(shift.products_returned || 0)}</span>
                    <span className="font-semibold text-green-600">Rp {Number(shift.calculated_cash_deposit || 0).toLocaleString('id-ID')}</span>
                    <Badge variant="default">Telah diterima</Badge>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="px-2">
                  <div className="space-y-4">
                    {(() => {
                      // Merge received / sold / returned per product for this shift (with source & return timestamp)
                      const merged: Record<string, { name: string; category: string; received: number; sold: number; returned: number; time: string; returnTime: string; sources: Set<string> }> = {};
                      (shift.received_items || []).forEach((it: any) => {
                        const pid = it.product_id;
                        if (!merged[pid]) merged[pid] = { name: it.products?.name || '-', category: it.products?.category || '-', received: 0, sold: 0, returned: 0, time: it.actual_delivery_date, returnTime: '', sources: new Set() };
                        merged[pid].received += Number(it.quantity || 0);
                        merged[pid].sources.add(it.reference_type === 'rider_request' ? 'Order Rider' : 'Manual Hub');
                        if (it.actual_delivery_date && (!merged[pid].time || it.actual_delivery_date < merged[pid].time)) merged[pid].time = it.actual_delivery_date;
                      });
                      Object.values(shift.sold_items_by_product || {}).forEach((s: any) => {
                        const pid = s.product_id;
                        if (!merged[pid]) merged[pid] = { name: s.product_name, category: s.category, received: 0, sold: 0, returned: 0, time: s.first_time, returnTime: '', sources: new Set() };
                        merged[pid].sold += Number(s.qty || 0);
                      });
                      (shift.return_items || []).forEach((it: any) => {
                        const pid = it.product_id;
                        if (!merged[pid]) merged[pid] = { name: it.products?.name || '-', category: it.products?.category || '-', received: 0, sold: 0, returned: 0, time: it.created_at, returnTime: it.created_at, sources: new Set() };
                        merged[pid].returned += Number(it.quantity || 0);
                        if (it.created_at) merged[pid].returnTime = it.created_at;
                      });
                      const rows = Object.values(merged).sort((a, b) => a.name.localeCompare(b.name));
                      if (rows.length === 0) return null;
                      const tot = rows.reduce((a, r) => ({ received: a.received + r.received, sold: a.sold + r.sold, returned: a.returned + r.returned }), { received: 0, sold: 0, returned: 0 });
                      return (
                        <div>
                          <h4 className="font-semibold mb-2">Detail Stok per Menu (Shift #{shift.shift_number})</h4>
                          <div className="overflow-x-auto">
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Nama Menu</TableHead>
                                  <TableHead>Sumber</TableHead>
                                  <TableHead className="text-center">Stok Diterima</TableHead>
                                  <TableHead className="text-center">Stok Terjual</TableHead>
                                  <TableHead className="text-center">Stok Kembali</TableHead>
                                  <TableHead className="text-center">Sisa / Selisih</TableHead>
                                  <TableHead>Waktu Terima / Kembali</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {rows.map((r, i) => {
                                  const diff = r.received - r.sold - r.returned;
                                  return (
                                    <TableRow key={i}>
                                      <TableCell className="font-medium">
                                        {r.name}
                                        <span className="block text-[11px] text-muted-foreground">{r.category}</span>
                                      </TableCell>
                                      <TableCell className="text-xs">
                                        {Array.from(r.sources).map((src) => (
                                          <Badge key={src} variant={src === 'Order Rider' ? 'secondary' : 'outline'} className="mr-1 text-[10px]">
                                            {src}
                                          </Badge>
                                        ))}
                                      </TableCell>
                                      <TableCell className="text-center">{r.received}</TableCell>
                                      <TableCell className="text-center text-blue-700 font-semibold">{r.sold}</TableCell>
                                      <TableCell className="text-center text-amber-700 font-semibold">{r.returned}</TableCell>
                                      <TableCell className={`text-center font-semibold ${diff !== 0 ? 'text-red-600' : 'text-emerald-700'}`}>{diff}</TableCell>
                                      <TableCell className="text-xs">
                                        <div>Terima: {r.time ? new Date(r.time).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'short', timeStyle: 'short' }) : '-'}</div>
                                        {r.returnTime && (
                                          <div className="text-amber-700">Kembali: {new Date(r.returnTime).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'short', timeStyle: 'short' })}</div>
                                        )}
                                      </TableCell>
                                    </TableRow>
                                  );
                                })}
                                <TableRow className="bg-muted/40 font-bold">
                                  <TableCell colSpan={2}>Total</TableCell>
                                  <TableCell className="text-center">{tot.received}</TableCell>
                                  <TableCell className="text-center">{tot.sold}</TableCell>
                                  <TableCell className="text-center">{tot.returned}</TableCell>
                                  <TableCell className={`text-center ${tot.received - tot.sold - tot.returned !== 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                                    {tot.received - tot.sold - tot.returned}
                                  </TableCell>
                                  <TableCell></TableCell>
                                </TableRow>
                              </TableBody>
                            </Table>
                          </div>
                        </div>
                      );
                    })()}
                    {shift.stock_requests?.length > 0 && (
                      <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 space-y-2">
                        <h4 className="font-semibold text-sm">Audit Order Rider vs Dikirim Hub (Shift #{shift.shift_number})</h4>
                        {shift.stock_requests.map((req: any, rIdx: number) => (
                          <div key={req.id} className="space-y-1.5 rounded-md border bg-background p-2.5 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold">
                                Order #{rIdx + 1} — {new Date(req.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'short', timeStyle: 'short' })} WIB
                              </span>
                              <Badge variant="outline">{req.status}</Badge>
                            </div>
                            <div className="overflow-x-auto">
                              <Table>
                                <TableHeader>
                                  <TableRow>
                                    <TableHead className="h-8 text-xs">Menu</TableHead>
                                    <TableHead className="h-8 text-center text-xs">Order Rider</TableHead>
                                    <TableHead className="h-8 text-center text-xs">Dikirim Hub</TableHead>
                                    <TableHead className="h-8 text-center text-xs">Selisih / Sisa Shift</TableHead>
                                  </TableRow>
                                </TableHeader>
                                <TableBody>
                                  {(req.items || []).map((it: any) => {
                                    const reqQ = Number(it.requested_qty || 0);
                                    const appQ = Number(it.approved_qty ?? reqQ);
                                    const delta = appQ - reqQ;
                                    return (
                                      <TableRow key={it.id}>
                                        <TableCell className="py-1.5 font-medium">{it.product?.name || '-'}</TableCell>
                                        <TableCell className="py-1.5 text-center">{reqQ}</TableCell>
                                        <TableCell className="py-1.5 text-center font-semibold">{appQ}</TableCell>
                                        <TableCell className={`py-1.5 text-center font-semibold ${delta > 0 ? 'text-amber-700' : delta < 0 ? 'text-red-600' : 'text-muted-foreground'}`}>
                                          {delta > 0 ? `+${delta} (sisa/tambah)` : delta < 0 ? `${delta} (kurang)` : 'Sesuai'}
                                        </TableCell>
                                      </TableRow>
                                    );
                                  })}
                                </TableBody>
                              </Table>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {shift.return_items?.length > 0 && (
                      <div>
                        <h4 className="font-semibold mb-2">Pengembalian Barang ({shift.return_items.reduce((s: number, it: any) => s + Number(it.quantity || 0), 0)} item)</h4>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          {shift.return_items.map((item: any) => (
                            <div key={item.id} className="flex items-center gap-3 p-3 rounded-lg border bg-muted/20">
                              {item.verification_photo_url && (
                                <img src={item.verification_photo_url} alt={item.products?.name || 'Foto pengembalian'} className="w-16 h-16 object-cover rounded-md border" loading="lazy" />
                              )}
                              <div className="flex-1 min-w-0">
                                <div className="font-medium truncate">{item.products?.name}</div>
                                <div className="text-sm font-semibold text-amber-700">Kembali: {item.quantity} cup</div>
                                <div className="text-[11px] text-muted-foreground">
                                  {item.created_at ? new Date(item.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'short', timeStyle: 'short' }) + ' WIB' : '-'}
                                </div>
                                {item.notes && <div className="text-[11px] text-muted-foreground truncate">{item.notes}</div>}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    <div>
                      <h4 className="font-semibold mb-2">Setoran Tunai</h4>
                      {shift.sales_breakdown && (
                        <div className="p-4 border rounded-lg bg-white space-y-4">
                          <div>
                            <div className="flex justify-between items-center font-bold border-b pb-2 mb-2">
                              <span>(A) Total Penjualan</span>
                              <span>Rp {(Number(shift.sales_breakdown.total || 0) + Number(shift.selisih_stok || 0)).toLocaleString('id-ID')}</span>
                            </div>
                            <div className="pl-4 space-y-1 text-sm">
                              <div className="flex justify-between"><span>Tunai</span><span>Rp {Number(shift.sales_breakdown.cash || 0).toLocaleString('id-ID')}</span></div>
                              <div className="flex justify-between"><span>QRIS</span><span>Rp {Number(shift.sales_breakdown.qris || 0).toLocaleString('id-ID')}</span></div>
                              <div className="flex justify-between"><span>Bank Transfer</span><span>Rp {Number(shift.sales_breakdown.transfer || 0).toLocaleString('id-ID')}</span></div>
                              <div className={`flex justify-between ${Number(shift.selisih_stok || 0) > 0 ? 'text-red-600 font-medium' : ''}`}>
                                <span>Selisih Stok</span>
                                <span>Rp {Number(shift.selisih_stok || 0).toLocaleString('id-ID')}</span>
                              </div>
                              {Array.isArray(shift.selisih_stok_detail) && shift.selisih_stok_detail.length > 0 && (
                                <div className="pl-4 space-y-0.5 text-xs text-muted-foreground">
                                  {shift.selisih_stok_detail.map((d: any, i: number) => (
                                    <div key={i} className="flex justify-between">
                                      <span>{d.product_name} (kurang {d.qty})</span>
                                      <span>Rp {Number(d.amount || 0).toLocaleString('id-ID')}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                          <div>
                            <div className="flex justify-between items-center font-bold border-b pb-2 mb-2">
                              <span>(B) Total Pengeluaran Tunai</span>
                              <span>Rp {Number(shift.operational_daily || 0).toLocaleString('id-ID')}</span>
                            </div>
                            <div className="pl-4 text-sm flex justify-between">
                              <span>Beban Operasional</span>
                              <span>Rp {Number(shift.operational_daily || 0).toLocaleString('id-ID')}</span>
                            </div>
                          </div>
                          <div className="border-t-2 pt-3">
                            <div className="flex justify-between items-center font-bold text-base">
                              <span>(A-B) Total Setoran Tunai</span>
                              <span className="text-green-600">Rp {Number(shift.calculated_cash_deposit || 0).toLocaleString('id-ID')}</span>
                            </div>
                            <div className="pl-4 text-xs text-muted-foreground">Penjualan Tunai + Selisih Stok - Pengeluaran Tunai</div>
                          </div>
                        </div>
                      )}
                      {shift.deposit_photos?.length > 0 && (
                        <div className="mt-3 grid grid-cols-3 gap-3">
                          {shift.deposit_photos.map((url: string, idx: number) => (
                            <img key={idx} src={url} alt={`Foto setoran ${idx + 1}`} className="w-full h-24 object-cover rounded-md border" loading="lazy" />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </AccordionContent>
              </AccordionItem>
                    ))}
                  </div>
                </div>
              );
            })}
          </Accordion>
            );
          })()}

          {shiftHistory.length === 0 && (
            <div className="text-center py-8 text-muted-foreground">
              Tidak ada riwayat ditemukan untuk filter yang dipilih
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};