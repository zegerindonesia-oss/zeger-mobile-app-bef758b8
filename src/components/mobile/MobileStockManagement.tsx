import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { 
  Package, 
  Upload, 
  CheckCircle, 
  Clock,
  AlertCircle,
  Camera,
  Send,
  RefreshCw,
  Plus,
  Trash2,
  FileText,
  Tag,
  X,
  ChevronDown
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { Label } from "@/components/ui/label";
import { getTodayJakarta } from "@/lib/date";
import { MobileSuccessModal } from "@/components/mobile/MobileSuccessModal";

interface StockItem {
  id: string;
  product_id: string;
  product?: {
    id: string;
    name: string;
    category: string;
    price?: number;
  };
  quantity: number;
  status: string;
  created_at: string;
  expected_delivery_date?: string;
  actual_delivery_date?: string;
  verification_photo_url?: string;
  notes?: string;
  reference_id?: string;
}

interface StockGroup {
  reference_id: string;
  notes?: string;
  created_at: string;
  items: StockItem[];
  total_quantity: number;
  total_value: number;
}

interface ShiftSummary {
  totalSales: number;
  cashSales: number;
  qrisSales: number;
  transferSales: number;
  totalTransactions: number;
}

interface DailyShiftBreakdown {
  id: string;
  shift_number: number;
  shift_start_time: string | null;
  shift_end_time: string | null;
  status: string;
  report_submitted: boolean;
  totalSales: number;
  cashSales: number;
  qrisSales: number;
  transferSales: number;
  totalTransactions: number;
  items?: Array<{ product_id: string; name: string; category: string; received: number; sold: number; returned: number; time: string | null }>;
}

interface OperationalExpense {
  type: string;
  amount: string;
  description: string;
}

// Stock Return Component
const StockReturnTab = ({ userProfile, activeShift, onRefresh, onGoToShift }: { 
  userProfile: any; 
  activeShift: any; 
  onRefresh: () => void; 
  onGoToShift: () => void;
}) => {
  const [returnableStock, setReturnableStock] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedReturnIds, setSelectedReturnIds] = useState<Set<string>>(new Set());
  const [returnPhoto, setReturnPhoto] = useState<File | null>(null);
  const returnFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchReturnableStock();
  }, [userProfile?.id, activeShift]);

  const fetchReturnableStock = async () => {
    try {
      if (!userProfile?.id) return;

      // Fetch current inventory (remaining stock that needs to be returned)
      const { data: inventory } = await supabase
        .from('inventory')
        .select(`
          *,
          products(id, name, category, price)
        `)
        .eq('rider_id', userProfile.id)
        .gt('stock_quantity', 0);

      setReturnableStock(inventory || []);
    } catch (error: any) {
      toast.error("Gagal memuat stok untuk dikembalikan");
    }
  };

  // Toggle checkbox selection
  const toggleReturnItem = (itemId: string) => {
    setSelectedReturnIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(itemId)) {
        newSet.delete(itemId);
      } else {
        newSet.add(itemId);
      }
      return newSet;
    });
  };

  // Select all items
  const selectAllReturn = () => {
    setSelectedReturnIds(new Set(returnableStock.map(item => item.id)));
  };

  // Deselect all items
  const deselectAllReturn = () => {
    setSelectedReturnIds(new Set());
  };

  // Handle optional photo selection
  const handleOptionalPhotoSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const photo = e.target.files?.[0];
    if (photo) {
      setReturnPhoto(photo);
    }
    if (returnFileInputRef.current) {
      returnFileInputRef.current.value = '';
    }
  };

  // Remove selected photo
  const removePhoto = () => {
    setReturnPhoto(null);
  };

  // Handle bulk return (photo is optional)
  const handleBulkReturn = async () => {
    if (selectedReturnIds.size === 0) {
      toast.error("Pilih minimal 1 produk untuk dikembalikan");
      return;
    }

    setLoading(true);
    try {
      let photoUrl: string | null = null;
      
      // Upload photo if provided (optional)
      if (returnPhoto) {
        const fileExt = returnPhoto.name.split('.').pop();
        const fileName = `return-bulk-${Date.now()}.${fileExt}`;
        const path = `returns/${userProfile?.id}/${fileName}`;
        
        const { error: uploadError } = await supabase.storage
          .from('stock-photos')
          .upload(path, returnPhoto, { cacheControl: '3600', upsert: true, contentType: returnPhoto.type });

        if (!uploadError) {
          const { data: { publicUrl } } = supabase.storage
            .from('stock-photos')
            .getPublicUrl(path);
          photoUrl = publicUrl;
        }
      }

      // Process all selected items
      for (const itemId of selectedReturnIds) {
        const item = returnableStock.find(s => s.id === itemId);
        if (!item) continue;

        // Create return stock movement record
        await supabase.from('stock_movements').insert([{
          rider_id: userProfile.id,
          branch_id: userProfile.branch_id,
          product_id: item.product_id,
          movement_type: 'return',
          quantity: item.stock_quantity,
          status: 'returned',
          verification_photo_url: photoUrl, // Can be null if no photo
          notes: 'Pengembalian stok di akhir shift',
          actual_delivery_date: new Date().toISOString()
        }]);

        // Update inventory to reduce returned stock
        await supabase.from('inventory')
          .update({ stock_quantity: 0 })
          .eq('id', itemId);
      }

      toast.success(`${selectedReturnIds.size} produk berhasil dikembalikan!`);
      setSelectedReturnIds(new Set());
      setReturnPhoto(null);
      fetchReturnableStock();
      onRefresh();
      window.dispatchEvent(new Event('inventory-updated'));
      
      // Auto-start shift if needed
      if (!activeShift) {
        await supabase
          .from('shift_management')
          .insert([{
            rider_id: userProfile.id,
            branch_id: userProfile.branch_id,
            shift_date: new Date().toISOString().split('T')[0],
            shift_number: 1,
            status: 'active'
          }]);
      }

      // Check remaining stock
      const { data: remainingAfterReturn } = await supabase
        .from('inventory')
        .select('id')
        .eq('rider_id', userProfile.id)
        .gt('stock_quantity', 0);
      
      const remainingCount = remainingAfterReturn?.length || 0;

      if (remainingCount === 0) {
        toast.success("Semua stok telah dikembalikan! Silakan lengkapi laporan shift.");
      }
    } catch (error: any) {
      toast.error("Gagal mengembalikan stok: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <a href="/mobile-seller?tab=stock-request" className="block rounded-xl bg-primary p-3 text-center text-sm font-semibold text-primary-foreground shadow">
        🚚 Order Stok ke Central Kitchen
      </a>
      {/* Hidden file input for optional photo */}
      <input
        ref={returnFileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleOptionalPhotoSelected}
      />
      
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold">Pengembalian Stok</h3>
        <div className="flex gap-2">
          {activeShift && !activeShift.report_submitted && returnableStock.length === 0 && (
            <Button 
              variant="default" 
              size="sm" 
              onClick={onGoToShift}
            >
              <FileText className="h-4 w-4 mr-2" />
              Laporan Shift
            </Button>
          )}
          <Button 
            variant="outline" 
            size="sm" 
            onClick={fetchReturnableStock}
            disabled={loading}
          >
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
        </div>
      </div>
      
      {returnableStock.length > 0 && (
        <>
          {/* Select All / Deselect All buttons */}
          <div className="flex gap-2 mb-2">
            <Button
              variant="outline"
              size="sm"
              onClick={selectAllReturn}
              disabled={selectedReturnIds.size === returnableStock.length}
            >
              Pilih Semua
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={deselectAllReturn}
              disabled={selectedReturnIds.size === 0}
            >
              Batal Pilih
            </Button>
          </div>
          
          <p className="text-sm text-muted-foreground">
            Pilih stok yang akan dikembalikan ke branch:
          </p>
        </>
      )}

      <ScrollArea className="h-72">
        <div className="space-y-3">
          {returnableStock.map((item) => (
            <Card 
              key={item.id} 
              className={`border-l-4 cursor-pointer transition-colors ${
                selectedReturnIds.has(item.id) 
                  ? 'border-l-green-500 bg-green-50 dark:bg-green-950/20' 
                  : 'border-l-orange-500'
              }`}
              onClick={() => toggleReturnItem(item.id)}
            >
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  {/* Checkbox */}
                  <div 
                    className={`w-6 h-6 rounded border-2 flex items-center justify-center transition-colors ${
                      selectedReturnIds.has(item.id)
                        ? 'bg-green-500 border-green-500 text-white'
                        : 'border-muted-foreground'
                    }`}
                  >
                    {selectedReturnIds.has(item.id) && <CheckCircle className="h-4 w-4" />}
                  </div>
                  
                  {/* Product Info */}
                  <div className="flex-1">
                    <h4 className="font-medium">{item.products?.name}</h4>
                    <p className="text-sm text-muted-foreground">
                      Sisa: {item.stock_quantity} | {item.products?.category}
                    </p>
                    <p className="text-xs text-orange-600">
                      Rp {item.products?.price?.toLocaleString('id-ID')}
                    </p>
                  </div>
                  
                  <Badge variant="secondary" className="bg-orange-100 text-orange-800">
                    <Package className="h-3 w-3 mr-1" />
                    Sisa
                  </Badge>
                </div>
              </CardContent>
            </Card>
          ))}

          {returnableStock.length === 0 && (
            <div className="text-center py-8 space-y-4">
              <CheckCircle className="h-12 w-12 text-green-500 mx-auto mb-4" />
              <p className="text-green-600 font-medium">Semua stok sudah terjual atau dikembalikan</p>
              {activeShift && !activeShift.report_submitted && (
                <Button 
                  onClick={onGoToShift}
                  className="mt-4"
                  variant="default"
                >
                  <FileText className="h-4 w-4 mr-2" />
                  Lanjut ke Laporan Shift
                </Button>
              )}
            </div>
          )}
        </div>
      </ScrollArea>

      {/* Bottom section: Optional photo + Return button */}
      {returnableStock.length > 0 && (
        <div className="space-y-3 pt-3 border-t">
          {/* Optional Photo Section */}
          <div className="space-y-2">
            <Label className="text-sm font-medium">Foto Bukti (Opsional)</Label>
            {returnPhoto ? (
              <div className="flex items-center gap-3 p-2 bg-muted rounded-lg">
                <Camera className="h-5 w-5 text-green-500" />
                <span className="text-sm flex-1 truncate">{returnPhoto.name}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={removePhoto}
                  className="h-8 w-8 p-0"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => returnFileInputRef.current?.click()}
                className="w-full"
              >
                <Camera className="h-4 w-4 mr-2" />
                Ambil Foto (Opsional)
              </Button>
            )}
          </div>

          {/* Bulk Return Button */}
          <Button
            onClick={handleBulkReturn}
            disabled={loading || selectedReturnIds.size === 0}
            className="w-full bg-red-600 hover:bg-red-700 text-white"
            size="lg"
          >
            <Package className="h-5 w-5 mr-2" />
            {loading ? 'Memproses...' : `KEMBALIKAN STOCK PRODUCT (${selectedReturnIds.size} item)`}
          </Button>
        </div>
      )}
    </div>
  );
};

const MobileStockManagement = () => {
  const { userProfile } = useAuth();
  
  if (!userProfile) {
    return (
      <div className="p-4">
        <div className="flex items-center justify-center min-h-[200px]">
          <p className="text-muted-foreground">Memuat data pengguna...</p>
        </div>
      </div>
    );
  }
  
  const [pendingStock, setPendingStock] = useState<StockItem[]>([]);
  const [receivedStock, setReceivedStock] = useState<StockItem[]>([]);
  const [riderOrders, setRiderOrders] = useState<any[]>([]);
  const [historyView, setHistoryView] = useState<'orders' | 'received'>('orders');
  const [loading, setLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeShift, setActiveShift] = useState<any>(null);
  const [tab, setTab] = useState<'receive' | 'return' | 'history' | 'shift'>('receive');
  const [cashDepositPhoto, setCashDepositPhoto] = useState<File | undefined>(undefined);
  const [shiftSummary, setShiftSummary] = useState<ShiftSummary>({
    totalSales: 0,
    cashSales: 0,
    qrisSales: 0,
    transferSales: 0,
    totalTransactions: 0
  });
  const [dailyShifts, setDailyShifts] = useState<DailyShiftBreakdown[]>([]);
  const [remainingStockCount, setRemainingStockCount] = useState<number>(0);
  const [operationalExpenses, setOperationalExpenses] = useState<OperationalExpense[]>([
    { type: '', amount: '', description: '' }
  ]);
  const [expensePhotos, setExpensePhotos] = useState<(File | undefined)[]>([undefined]);
  
  // New state for checkbox bulk confirmation
  const [selectedStockIds, setSelectedStockIds] = useState<Set<string>>(new Set());
  const [bulkConfirmPhoto, setBulkConfirmPhoto] = useState<File | undefined>(undefined);
  
  // New state for cash deposit notes
  const [cashDepositNotes, setCashDepositNotes] = useState<string>('');

  // Expanded receive groups (collapsible)
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  
  // State for success modal
  const [showShiftSuccessModal, setShowShiftSuccessModal] = useState(false);

  useEffect(() => {
    fetchStockData();
    fetchShiftData();
  }, []);

  // Listen for inventory and shift updates
  useEffect(() => {
    const handleInventoryUpdate = () => fetchShiftData();
    const handleShiftUpdate = () => fetchShiftData();

    window.addEventListener('inventory-updated', handleInventoryUpdate);
    window.addEventListener('shift-updated', handleShiftUpdate);
    
    return () => {
      window.removeEventListener('inventory-updated', handleInventoryUpdate);
      window.removeEventListener('shift-updated', handleShiftUpdate);
    };
  }, []);
  const fetchStockData = async () => {
    try {
      if (!userProfile?.id) return;

      // Fetch pending stock transfers
      const { data: pending } = await supabase
        .from('stock_movements')
        .select(`
          *,
          product:products(id, name, category, price)
        `)
        .eq('rider_id', userProfile.id)
        .eq('movement_type', 'transfer')
        .eq('status', 'sent')
        .order('created_at', { ascending: false });

      setPendingStock(pending || []);

      // Fetch received stock (increase limit to 50 and include reference_type for audit)
      const { data: received } = await supabase
        .from('stock_movements')
        .select(`
          *,
          product:products(id, name, category, price)
        `)
        .eq('rider_id', userProfile.id)
        .eq('movement_type', 'transfer')
        .eq('status', 'received')
        .order('actual_delivery_date', { ascending: false })
        .limit(50);

      setReceivedStock(received || []);

      // Fetch rider stock order history (Order Rider vs Dikirim Hub)
      const { data: orderRows } = await (supabase as any)
        .from('rider_stock_requests')
        .select(`
          id, status, created_at, notes, hub_notes,
          hub:branches!rider_stock_requests_hub_branch_id_fkey(name),
          items:rider_stock_request_items(id, product_id, requested_qty, approved_qty, product:products(name, category))
        `)
        .eq('rider_id', userProfile.id)
        .order('created_at', { ascending: false })
        .limit(30);

      setRiderOrders(orderRows || []);
    } catch (error: any) {
      toast.error("Gagal memuat data stok");
    }
  };

  const fetchShiftData = async () => {
    try {
      if (!userProfile?.id) return;

      // Get active shift (include yesterday's unclosed overnight shift for riders selling past midnight)
      const today = getTodayJakarta();
      const yesterdayDate = new Date(`${today}T12:00:00+07:00`);
      yesterdayDate.setUTCDate(yesterdayDate.getUTCDate() - 1);
      const yesterday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(yesterdayDate);
      const { data: shifts } = await supabase
        .from('shift_management')
        .select('*')
        .eq('rider_id', userProfile.id)
        .gte('shift_date', yesterday)
        .lte('shift_date', today)
        .eq('status', 'active')
        .is('shift_end_time', null)
        .order('shift_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(1);

      const shift = shifts && shifts.length > 0 ? shifts[0] : null;
      setActiveShift(shift);

      // Get sales summary for entire day (not just from shift start time)
      const startRange = `${today}T00:00:00+07:00`;
      const endRange = `${today}T23:59:59+07:00`;
      
      // Check remaining rider stock that must be returned before report
      // Only count stock that was received today and still has quantity > 0
      // If all stock is sold (quantity = 0), no need to return, shift can proceed
      const { data: inventoryWithStock, error: inventoryError } = await supabase
        .from('inventory')
        .select('id, stock_quantity, product_id')
        .eq('rider_id', userProfile.id)
        .gt('stock_quantity', 0);
      
      if (inventoryError) {
        console.error('Error fetching inventory:', inventoryError);
        setRemainingStockCount(0);
      } else {
        // For each inventory item with stock > 0, check if it was received today
        const remainingItems = [];
        for (const item of inventoryWithStock || []) {
          const { data: movements } = await supabase
            .from('stock_movements')
            .select('id')
            .eq('rider_id', userProfile.id)
            .eq('product_id', item.product_id)
            .eq('movement_type', 'transfer')
            .eq('status', 'received')
            .gte('actual_delivery_date', `${today}T00:00:00+07:00`)
            .lte('actual_delivery_date', `${today}T23:59:59+07:00`)
            .limit(1);
            
          // If there's a stock movement today for this product, it needs to be returned
          if (movements && movements.length > 0) {
            remainingItems.push(item);
          }
        }
        setRemainingStockCount(remainingItems.length);
      }
      
      console.log('Fetching transactions for rider:', userProfile.id);
      console.log('Date range (full day):', { startRange, endRange });

      // Fetch ALL transactions for the entire day (not filtered by shift start time)
      const { data: allTransactions, error: allTransError } = await supabase
        .from('transactions')
        .select('final_amount, payment_method, transaction_date, status, id')
        .eq('rider_id', userProfile.id)
        .gte('transaction_date', startRange)
        .lte('transaction_date', endRange)
        .eq('status', 'completed')  // Only completed transactions
        .eq('is_voided', false)  // Exclude voided transactions
        .order('transaction_date', { ascending: false });

      console.log('All transactions today:', allTransactions);

      if (allTransError) {
        console.error('Transaction query error:', allTransError);
        return;
      }

      // Use ALL daily transactions for shift report (no filtering by shift start time)
      const dailyTransactions = allTransactions || [];

      console.log('Daily transactions for shift report:', dailyTransactions);

      const cashSales = dailyTransactions
        ?.filter(t => (t.payment_method || '').toLowerCase() === 'cash')
        ?.reduce((sum, t) => sum + parseFloat(t.final_amount.toString()), 0) || 0;

      const qrisSales = dailyTransactions
        ?.filter(t => (t.payment_method || '').toLowerCase() === 'qris')
        ?.reduce((sum, t) => sum + parseFloat(t.final_amount.toString()), 0) || 0;

      const transferSales = dailyTransactions
        ?.filter(t => ['transfer', 'bank_transfer', 'bank'].includes((t.payment_method || '').toLowerCase()))
        ?.reduce((sum, t) => sum + parseFloat(t.final_amount.toString()), 0) || 0;

      const totalSales = cashSales + qrisSales + transferSales;

      console.log('Daily sales summary:', { cashSales, qrisSales, transferSales, totalSales, count: dailyTransactions?.length });

      setShiftSummary({
        totalSales,
        cashSales,
        qrisSales,
        transferSales,
        totalTransactions: dailyTransactions?.length || 0
      });

      // Fetch ALL shifts today for per-shift breakdown
      const { data: allShiftsToday } = await supabase
        .from('shift_management')
        .select('id, shift_number, shift_start_time, shift_end_time, status, report_submitted')
        .eq('rider_id', userProfile.id)
        .eq('shift_date', today)
        .order('shift_number', { ascending: true });

      const shiftsList = allShiftsToday || [];
      const sortedByStart = [...shiftsList].sort((a: any, b: any) => {
        const sa = a.shift_start_time ? new Date(a.shift_start_time).getTime() : 0;
        const sb = b.shift_start_time ? new Date(b.shift_start_time).getTime() : 0;
        return sa - sb;
      });

      // Fetch stock movements today (received) & returns for per-shift partitioning
      const { data: receivedToday } = await supabase
        .from('stock_movements')
        .select('id, product_id, quantity, actual_delivery_date, products(name, category)')
        .eq('rider_id', userProfile.id)
        .in('movement_type', ['transfer', 'in', 'adjustment'])
        .eq('status', 'received')
        .not('actual_delivery_date', 'is', null)
        .gte('actual_delivery_date', startRange)
        .lte('actual_delivery_date', endRange);

      const { data: returnsToday } = await supabase
        .from('stock_movements')
        .select('id, product_id, quantity, created_at, products(name, category)')
        .eq('rider_id', userProfile.id)
        .eq('movement_type', 'return')
        .gte('created_at', startRange)
        .lte('created_at', endRange);

      // Fetch transaction items for the day's transactions
      const txIds = (dailyTransactions || []).map((t: any) => t.id).filter(Boolean);
      const itemsByTxId: Record<string, any[]> = {};
      if (txIds.length > 0) {
        const chunkSize = 200;
        for (let i = 0; i < txIds.length; i += chunkSize) {
          const chunk = txIds.slice(i, i + chunkSize);
          const { data: itemsRes } = await supabase
            .from('transaction_items')
            .select('transaction_id, product_id, quantity, created_at, products(name, category)')
            .in('transaction_id', chunk);
          (itemsRes || []).forEach((it: any) => {
            if (!itemsByTxId[it.transaction_id]) itemsByTxId[it.transaction_id] = [];
            itemsByTxId[it.transaction_id].push(it);
          });
        }
      }

      const pickShiftForTime = (tMs: number): any => {
        let chosen = sortedByStart[0];
        for (const s of sortedByStart) {
          const st = s.shift_start_time ? new Date(s.shift_start_time).getTime() : 0;
          if (st <= tMs) chosen = s;
        }
        return chosen;
      };

      const itemsByShift: Record<string, Record<string, { product_id: string; name: string; category: string; received: number; sold: number; returned: number; time: string | null }>> = {};
      sortedByStart.forEach((s: any) => { itemsByShift[s.id] = {}; });

      const ensureBucket = (sid: string, pid: string, name: string, cat: string, time: string | null) => {
        const b = itemsByShift[sid];
        if (!b) return null;
        if (!b[pid]) b[pid] = { product_id: pid, name, category: cat, received: 0, sold: 0, returned: 0, time };
        else if (time && (!b[pid].time || time < b[pid].time)) b[pid].time = time;
        return b[pid];
      };

      (receivedToday || []).forEach((r: any) => {
        if (!r.actual_delivery_date) return;
        const chosen = pickShiftForTime(new Date(r.actual_delivery_date).getTime());
        if (!chosen) return;
        const bucket = ensureBucket(chosen.id, r.product_id, r.products?.name || '-', r.products?.category || '-', r.actual_delivery_date);
        if (bucket) bucket.received += Number(r.quantity || 0);
      });

      (returnsToday || []).forEach((r: any) => {
        const chosen = pickShiftForTime(new Date(r.created_at).getTime());
        if (!chosen) return;
        const bucket = ensureBucket(chosen.id, r.product_id, r.products?.name || '-', r.products?.category || '-', r.created_at);
        if (bucket) bucket.returned += Number(r.quantity || 0);
      });

      (dailyTransactions || []).forEach((t: any) => {
        const chosen = pickShiftForTime(new Date(t.transaction_date).getTime());
        if (!chosen) return;
        (itemsByTxId[t.id] || []).forEach((it: any) => {
          if (!it.product_id) return;
          const bucket = ensureBucket(chosen.id, it.product_id, it.products?.name || '-', it.products?.category || '-', it.created_at || t.transaction_date);
          if (bucket) bucket.sold += Number(it.quantity || 0);
        });
      });

      const breakdown: DailyShiftBreakdown[] = sortedByStart.map((sh: any, idx: number) => {
        const startMs = sh.shift_start_time ? new Date(sh.shift_start_time).getTime() : 0;
        // End boundary: shift's own end OR next shift start OR now
        let endMs: number;
        if (sh.shift_end_time) endMs = new Date(sh.shift_end_time).getTime();
        else if (sortedByStart[idx + 1]?.shift_start_time) endMs = new Date(sortedByStart[idx + 1].shift_start_time).getTime();
        else endMs = Date.now();

        const inShift = (dailyTransactions || []).filter((t: any) => {
          const tMs = new Date(t.transaction_date).getTime();
          return tMs >= startMs && tMs <= endMs;
        });
        const c = inShift.filter((t: any) => (t.payment_method || '').toLowerCase() === 'cash').reduce((s: number, t: any) => s + parseFloat(t.final_amount.toString()), 0);
        const q = inShift.filter((t: any) => (t.payment_method || '').toLowerCase() === 'qris').reduce((s: number, t: any) => s + parseFloat(t.final_amount.toString()), 0);
        const tr = inShift.filter((t: any) => ['transfer', 'bank_transfer', 'bank'].includes((t.payment_method || '').toLowerCase())).reduce((s: number, t: any) => s + parseFloat(t.final_amount.toString()), 0);
        return {
          id: sh.id,
          shift_number: sh.shift_number || (idx + 1),
          shift_start_time: sh.shift_start_time,
          shift_end_time: sh.shift_end_time,
          status: sh.status,
          report_submitted: !!sh.report_submitted,
          cashSales: c,
          qrisSales: q,
          transferSales: tr,
          totalSales: c + q + tr,
          totalTransactions: inShift.length,
          items: Object.values(itemsByShift[sh.id] || {}),
        };
      });
      setDailyShifts(breakdown);
    } catch (error: any) {
      console.error("Error fetching shift data:", error);
    }
  };

  const confirmStockReceival = async (stockId: string) => {
    setLoading(true);
    try {
      const currentTime = new Date().toISOString();
      // NOTE: Allow confirming stocks regardless of the day they were sent to avoid blocking
      // previous pending transfers. This restores previous behavior.
      // (Removed strict same-day validation)
      
      // Atomic: mark received + add to rider inventory in one server-side transaction
      const { error } = await supabase.rpc('confirm_rider_stock_receipt', {
        _movement_ids: [stockId],
      });

      if (error) throw error;

      // AUTO SHIFT IN: Start shift automatically when receiving stock
      if (userProfile?.id) {
        const today = getTodayJakarta();
        // Check if there's already an active shift today - use limit to avoid multiple rows error
        const { data: existingShifts } = await supabase
          .from('shift_management')
          .select('id')
          .eq('rider_id', userProfile.id)
          .eq('shift_date', today)
          .eq('status', 'active')
          .is('shift_end_time', null)
          .limit(1);

        const existingShift = existingShifts && existingShifts.length > 0 ? existingShifts[0] : null;

        if (!existingShift) {
          // Get next shift number
          const { data: lastShift } = await supabase
            .from('shift_management')
            .select('shift_number')
            .eq('rider_id', userProfile.id)
            .eq('shift_date', today)
            .order('shift_number', { ascending: false })
            .limit(1);

          const nextNumber = lastShift && lastShift.length > 0
            ? (lastShift[0].shift_number || 0) + 1
            : 1;

          // Create new active shift
          const { data: newShift } = await supabase
            .from('shift_management')
            .insert([{
              rider_id: userProfile.id,
              branch_id: userProfile.branch_id,
              shift_date: today,
              shift_start_time: currentTime,
              status: 'active',
              shift_number: nextNumber
            }])
            .select()
            .single();
          
          toast.success(`Shift ${nextNumber} otomatis dimulai setelah menerima stok!`);
          fetchShiftData(); // Refresh shift data
          
          // Notify dashboard to update shift status
          window.dispatchEvent(new CustomEvent('shift-started', { detail: newShift }));
        }
      }

      toast.success('Stok dikonfirmasi diterima dan siap dijual!');
      await fetchStockData();
      window.dispatchEvent(new Event('stock-received')); // Trigger notification
      
      // Auto-navigate to selling tab
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent('navigate-tab', { detail: 'selling' }));
      }, 1000);
    } catch (error: any) {
      toast.error('Gagal konfirmasi: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const uploadVerificationPhoto = async (stockId: string, file: File) => {
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `stock-${stockId}-${Date.now()}.${fileExt}`;
      
      const { error: uploadError } = await supabase.storage
        .from('stock-photos')
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('stock-photos')
        .getPublicUrl(fileName);

      const { error: updateError } = await supabase
        .from('stock_movements')
        .update({ 
          verification_photo_url: publicUrl
        })
        .eq('id', stockId);

      if (updateError) throw updateError;

      toast.success("Foto verifikasi berhasil diupload!");
      fetchStockData();
    } catch (error: any) {
      toast.error("Gagal upload foto: " + error.message);
    }
  };

  const addExpense = () => {
    setOperationalExpenses([...operationalExpenses, { type: '', amount: '', description: '' }]);
    setExpensePhotos([...expensePhotos, undefined]);
  };

  const removeExpense = (index: number) => {
    setOperationalExpenses(operationalExpenses.filter((_, i) => i !== index));
    setExpensePhotos(expensePhotos.filter((_, i) => i !== index));
  };

  const updateExpense = (index: number, field: keyof OperationalExpense, value: string) => {
    const updated = [...operationalExpenses];
    updated[index][field] = value;
    setOperationalExpenses(updated);
  };

  const ensureShiftForToday = async () => {
    if (!userProfile?.id) return null;
    
    // If we already have an active shift, return it
    if (activeShift) return activeShift;
    
    try {
      const today = getTodayJakarta();
      const yesterdayDate = new Date(`${today}T12:00:00+07:00`);
      yesterdayDate.setUTCDate(yesterdayDate.getUTCDate() - 1);
      const yesterday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(yesterdayDate);

      // First check if there's an unclosed overnight active shift from yesterday/today
      const { data: openOvernight } = await supabase
        .from('shift_management')
        .select('*')
        .eq('rider_id', userProfile.id)
        .gte('shift_date', yesterday)
        .lte('shift_date', today)
        .eq('status', 'active')
        .is('shift_end_time', null)
        .order('shift_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(1);

      if (openOvernight && openOvernight.length > 0) {
        setActiveShift(openOvernight[0]);
        return openOvernight[0];
      }

      // Check if there are any shifts today - get ALL shifts to properly check status
      const { data: existingShifts } = await supabase
        .from('shift_management')
        .select('*')
        .eq('rider_id', userProfile.id)
        .eq('shift_date', today)
        .order('shift_number', { ascending: false });
      
      if (existingShifts && existingShifts.length > 0) {
        const latestShift = existingShifts[0];
        
        // If the latest shift is already completed/closed and report submitted, don't create new shift
        if ((latestShift.status === 'closed' || latestShift.status === 'completed') && latestShift.report_submitted) {
          setActiveShift(latestShift);
          return latestShift;
        }
        
        // If there's an active shift, use it
        if (latestShift.status === 'active') {
          setActiveShift(latestShift);
          return latestShift;
        }
      }
      
      // Determine next shift number
      const nextShiftNumber = existingShifts && existingShifts.length > 0 
        ? (existingShifts[0].shift_number || 1) + 1 
        : 1;
      
      // Create a new shift with incremented shift number ONLY if no completed shift exists
      const { data: newShift, error: shiftError } = await supabase
        .from('shift_management')
        .insert([{
          rider_id: userProfile.id,
          branch_id: userProfile.branch_id,
          shift_date: today,
          shift_number: nextShiftNumber,
          status: 'active'
        }])
        .select()
        .single();

      if (shiftError) {
        console.error('Shift creation error:', shiftError);
        throw new Error(`Tidak dapat membuat shift: ${shiftError.message}`);
      }
      
      setActiveShift(newShift);
      if (nextShiftNumber > 1) {
        toast.success(`Shift ${nextShiftNumber} dibuat untuk melanjutkan laporan hari ini`);
      } else {
        toast.success("Shift otomatis dibuat untuk laporan hari ini");
      }
      return newShift;
    } catch (error: any) {
      console.error('Failed to create shift:', error);
      toast.error(error.message || "Gagal membuat shift");
      return null;
    }
  };

  const handleSubmitShiftReport = async () => {
    // Prevent double submission - CRITICAL CHECK FIRST
    if (isSubmitting) {
      console.log('Already submitting shift report, ignoring duplicate click');
      return;
    }
    
    if (!userProfile?.id) {
      toast.error("Data pengguna tidak tersedia");
      return;
    }
    
    if (remainingStockCount > 0) {
      toast.error("Masih ada stok tersisa. Kembalikan stok terlebih dahulu sebelum menutup shift.");
      setTab('return');
      return;
    }

    // Ensure we have a shift for today
    const currentShift = activeShift || await ensureShiftForToday();
    if (!currentShift) {
      toast.error("Gagal memuat atau membuat shift");
      return;
    }
    
    // Check if shift is already submitted
    if (currentShift.report_submitted || currentShift.status === 'closed' || currentShift.status === 'completed') {
      toast.error('Laporan shift ini sudah dikirim sebelumnya');
      return;
    }

    // Set submitting state IMMEDIATELY to prevent double clicks
    setIsSubmitting(true);
    setLoading(true);
    try {
      // Calculate totals
      const totalOperationalExpenses = operationalExpenses.reduce((sum, expense) => 
        sum + parseFloat(expense.amount || '0'), 0
      );

      // Cash deposit = Cash Sales - Operational Expenses (auto-calculated, non-editable)
      const cashToDeposit = Math.max(0, shiftSummary.cashSales - totalOperationalExpenses);

      // Upload cash deposit photo if provided
      let cashPhotoUrl: string | undefined;
      if (cashDepositPhoto) {
        const ext = cashDepositPhoto.name.split('.').pop();
        const fileName = `cash-deposit-${currentShift.id}-${Date.now()}.${ext}`;
        const filePath = `shift-deposits/${userProfile.id}/${fileName}`;
        
        const { error: uploadError } = await supabase.storage
          .from('payment-proofs')
          .upload(filePath, cashDepositPhoto, {
            upsert: true,
            cacheControl: '3600',
            contentType: cashDepositPhoto.type
          });

        if (uploadError) {
          console.error('Photo upload error:', uploadError);
        } else {
          const { data: { publicUrl } } = supabase.storage
            .from('payment-proofs')
            .getPublicUrl(filePath);
          cashPhotoUrl = publicUrl;
        }
      }

      // Save operational expenses to daily_operational_expenses table (with optional receipt photo)
      let expenseInserts: any[] = [];
      if (operationalExpenses.length > 0) {
        expenseInserts = await Promise.all(
          operationalExpenses
            .filter(expense => expense.type && expense.amount)
            .map(async (expense, idx) => {
              let receiptPath: string | undefined;
              const photo = expensePhotos[idx];
              if (photo) {
                const ext = photo.name.split('.').pop();
                const fileName = `receipt-${currentShift.id}-${idx}-${Date.now()}.${ext}`;
                receiptPath = `receipts/${userProfile.id}/${fileName}`;
                const { error: recErr } = await supabase.storage
                  .from('expense-receipts')
                  .upload(receiptPath, photo, { upsert: true, cacheControl: '3600', contentType: photo.type });
                if (recErr) console.error('Upload receipt error:', recErr);
              }
              return {
                rider_id: userProfile.id,
                shift_id: currentShift.id,
                expense_type: expense.type,
                amount: parseFloat(expense.amount),
                description: expense.description,
                expense_date: getTodayJakarta(),
                receipt_photo_url: receiptPath
              };
            })
        );
      }

      if (expenseInserts.length > 0) {
        const { error: expenseError } = await supabase
          .from('daily_operational_expenses')
          .insert(expenseInserts);
        if (expenseError) throw expenseError;
      }

      // Create daily report for branch verification once (skip updates due to RLS)
      const { data: existingReport, error: checkError } = await supabase
        .from('daily_reports')
        .select('id')
        .eq('rider_id', userProfile.id)
        .eq('shift_id', currentShift.id)
        .maybeSingle();
      if (checkError) throw checkError;

      if (!existingReport) {
        const { error: reportError } = await supabase
          .from('daily_reports')
          .insert({
            rider_id: userProfile.id,
            shift_id: currentShift.id,
            branch_id: userProfile.branch_id,
            report_date: getTodayJakarta(),
            total_sales: shiftSummary.totalSales,
            cash_collected: cashToDeposit,
            total_transactions: shiftSummary.totalTransactions
          });
        if (reportError) throw reportError;
      }

      // AUTO SHIFT OUT: Complete shift and end automatically
      const updateData: any = {
        status: 'completed',
        report_submitted: true,
        total_sales: shiftSummary.totalSales,
        cash_collected: cashToDeposit,
        total_transactions: shiftSummary.totalTransactions,
        shift_end_time: new Date().toISOString()
      };

      // Store photo URL and notes in notes field
      let notesArray = [];
      if (cashPhotoUrl) {
        notesArray.push(`Cash deposit photo: ${cashPhotoUrl}`);
      }
      if (cashDepositNotes.trim()) {
        notesArray.push(`Cash deposit notes: ${cashDepositNotes.trim()}`);
      }
      if (notesArray.length > 0) {
        updateData.notes = notesArray.join(' | ');
      }

      const { error: shiftError } = await supabase
        .from('shift_management')
        .update(updateData)
        .eq('id', currentShift.id);

      if (shiftError) throw shiftError;

      // Show success modal with clear message
      setShowShiftSuccessModal(true);
      
      setOperationalExpenses([{ type: '', amount: '', description: '' }]);
      setExpensePhotos([undefined]);
      setCashDepositPhoto(undefined);
      setCashDepositNotes('');
      
      // Refresh shift data
      await fetchShiftData();
      
      // Auto-navigate to history tab after 2 seconds (modal will close itself)
      setTimeout(() => {
        setTab('history');
      }, 2000);
      
      window.dispatchEvent(new Event('shift-updated'));
    } catch (error: any) {
      console.error('Shift report submission error:', error);
      toast.error("Gagal kirim laporan: " + error.message);
    } finally {
      setLoading(false);
      setIsSubmitting(false);
    }
  };

  const handleBulkConfirmation = async () => {
    if (selectedStockIds.size === 0) {
      toast.error("Pilih minimal satu stok untuk dikonfirmasi");
      return;
    }

    setLoading(true);
    try {
      const selectedItems = pendingStock.filter(item => selectedStockIds.has(item.id));
      
      for (const item of selectedItems) {
        await confirmStockReceival(item.id);
      }

      // Upload bulk photo if provided
      if (bulkConfirmPhoto) {
        // Upload to first selected item as representative
        const firstItemId = Array.from(selectedStockIds)[0];
        await uploadVerificationPhoto(firstItemId, bulkConfirmPhoto);
      }

      // Clear selections
      setSelectedStockIds(new Set());
      setBulkConfirmPhoto(undefined);
      
      toast.success(`${selectedItems.length} stok berhasil dikonfirmasi!`);
      
      // Auto-navigate to selling tab after bulk confirmation
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent('navigate-tab', { detail: 'selling' }));
      }, 1000);
      
    } catch (error: any) {
      toast.error("Gagal konfirmasi stok: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0
    }).format(amount);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-white via-red-50/30 to-white overflow-x-hidden">
      <div className="w-full max-w-md mx-auto space-y-6 px-4 py-4">
        {/* Header - sticky */}
        <div className="sticky top-0 z-30 bg-white border-b shadow-md p-4 -mx-4 mb-2 rounded-b-2xl">
          <div className="flex items-center gap-2 mb-4">
            <Package className="h-5 w-5" />
            <h1 className="text-lg font-semibold">Kelola Stok & Shift</h1>
          </div>
          
          <Tabs value={tab} onValueChange={(v) => {
            setTab(v as any);
          }} className="w-full">
            <TabsList className="grid w-full grid-cols-4 text-xs bg-muted rounded-full">
              <TabsTrigger value="receive" className="rounded-full">
                Terima
                {pendingStock.length > 0 && (
                  <Badge variant="destructive" className="ml-1 text-xs">
                    {pendingStock.length}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="return">Kembali</TabsTrigger>
              <TabsTrigger value="history">Riwayat</TabsTrigger>
              <TabsTrigger value="shift">
                Shift
                {activeShift && !activeShift.report_submitted && (
                  <Badge variant="destructive" className="ml-1 text-xs">
                    {remainingStockCount > 0 ? remainingStockCount : '!'}
                  </Badge>
                )}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* Tab Content */}
        <Card>
          <CardContent className="p-4">
            <Tabs value={tab} onValueChange={(v) => {
              setTab(v as any);
            }} className="space-y-4">

              {/* Stock Receive Tab - Enhanced with checkbox bulk confirmation */}
              <TabsContent value="receive" className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold">Konfirmasi Stok Masuk</h3>
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={fetchStockData}
                    disabled={loading}
                  >
                    <RefreshCw className="h-4 w-4 mr-2" />
                    Refresh
                  </Button>
                </div>

                <ScrollArea className="h-96">
                  <div className="space-y-4">
                    {(() => {
                      // Group pending stock by reference_id
                      const groups: StockGroup[] = [];
                      const groupMap: Record<string, StockGroup> = {};
                      
                      pendingStock.forEach((item) => {
                        const key = item.reference_id || `single_${item.id}`;
                        if (!groupMap[key]) {
                          groupMap[key] = {
                            reference_id: key,
                            notes: item.notes,
                            created_at: item.created_at,
                            items: [],
                            total_quantity: 0,
                            total_value: 0,
                          };
                          groups.push(groupMap[key]);
                        }
                        groupMap[key].items.push(item);
                        groupMap[key].total_quantity += item.quantity;
                        groupMap[key].total_value += (item.product?.price || 0) * item.quantity;
                      });

                      if (groups.length === 0) {
                        return (
                          <div className="text-center py-8">
                            <Package className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                            <p className="text-muted-foreground">Tidak ada stok pending</p>
                          </div>
                        );
                      }

                      return groups.map((group, groupIndex) => {
                        const shortId = group.reference_id.startsWith('single_') 
                          ? group.reference_id.replace('single_', '').slice(0, 8).toUpperCase()
                          : group.reference_id.slice(0, 8).toUpperCase();
                        const dateStr = new Date(group.created_at).toLocaleString('id-ID', {
                          day: '2-digit', month: '2-digit', year: 'numeric',
                          hour: '2-digit', minute: '2-digit'
                        });
                        const hasCustomNote = group.notes && group.notes !== 'Stok dikirim dari branch ke rider';
                        const isExpanded = expandedGroups.has(group.reference_id);
                        const toggleExpanded = () => {
                          setExpandedGroups(prev => {
                            const next = new Set(prev);
                            if (next.has(group.reference_id)) next.delete(group.reference_id);
                            else next.add(group.reference_id);
                            return next;
                          });
                        };

                        return (
                          <Card key={group.reference_id} className="border rounded-2xl shadow-sm overflow-hidden">
                            <button
                              type="button"
                              onClick={toggleExpanded}
                              className="w-full flex items-center justify-between px-4 py-3 bg-white hover:bg-muted/40 transition-colors"
                            >
                              <div className="flex items-center gap-3 text-left">
                                <span className="text-base font-bold text-foreground">
                                  Pengiriman {groupIndex + 1}
                                </span>
                                <span className="text-sm text-muted-foreground">
                                  {dateStr} WIB
                                </span>
                              </div>
                              <ChevronDown
                                className={`h-5 w-5 text-muted-foreground transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                              />
                            </button>

                            {isExpanded && (
                              <CardContent className="p-4 pt-0 space-y-3 border-t bg-muted/20">
                                {/* Group meta */}
                                <div className="bg-orange-50 p-3 rounded-lg space-y-1 mt-3">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-semibold text-orange-900">
                                      Kode: TRF-{shortId}
                                    </span>
                                    <Badge variant="secondary" className="bg-orange-100 text-orange-800 text-xs">
                                      <Clock className="h-3 w-3 mr-1" />
                                      Menunggu
                                    </Badge>
                                  </div>
                                  <p className="text-xs text-orange-700">
                                    {group.items.length} item(s) • Total: {group.total_quantity} unit • Nilai: Rp {group.total_value.toLocaleString('id-ID')}
                                  </p>
                                  {hasCustomNote && (
                                    <div className="mt-1 p-2 bg-white rounded border border-orange-200">
                                      <p className="text-xs font-medium text-orange-800">📝 Note: {group.notes}</p>
                                    </div>
                                  )}
                                </div>

                                {/* Items in this group */}
                                {group.items.map((item) => (
                                <div key={item.id} className="flex items-start gap-3 bg-muted/50 p-3 rounded-lg">
                                  <input
                                    type="checkbox"
                                    className="w-4 h-4 mt-1 rounded-full border-2 border-primary"
                                    checked={selectedStockIds.has(item.id)}
                                    onChange={(e) => {
                                      const newSelected = new Set(selectedStockIds);
                                      if (e.target.checked) {
                                        newSelected.add(item.id);
                                      } else {
                                        newSelected.delete(item.id);
                                      }
                                      setSelectedStockIds(newSelected);
                                    }}
                                  />
                                  <div className="flex-1">
                                    <h4 className="font-bold text-foreground">
                                      {item.product?.name || `Produk ID: ${item.product_id}`}
                                    </h4>
                                    <div className="flex flex-col gap-0.5 mt-1">
                                      <span className="text-sm text-muted-foreground">
                                        {item.product?.category || 'Tidak diketahui'}
                                      </span>
                                      <div className="flex items-center justify-between">
                                        <span className="text-sm font-semibold text-primary">
                                          {item.quantity} unit
                                        </span>
                                        <span className="text-sm text-green-600 font-medium">
                                          Rp {((item.product?.price || 0) * item.quantity).toLocaleString('id-ID')}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                                ))}

                                {group.items[0]?.expected_delivery_date && (
                                  <p className="text-xs text-muted-foreground">
                                    Target: {new Date(group.items[0].expected_delivery_date).toLocaleString('id-ID')}
                                  </p>
                                )}
                              </CardContent>
                            )}
                          </Card>
                        );
                      });
                    })()}
                  </div>
                </ScrollArea>

                {/* Bulk confirmation section */}
                {selectedStockIds.size > 0 && (
                  <div className="sticky bottom-0 bg-white border-t p-4 -mx-4 space-y-4">
                    <div className="bg-blue-50 p-3 rounded-lg">
                      <p className="text-sm font-medium text-blue-800 mb-2">Total Stok yang Akan Diterima:</p>
                      <div className="text-lg font-bold text-blue-600">
                        {pendingStock
                          .filter(item => selectedStockIds.has(item.id))
                          .reduce((total, item) => total + item.quantity, 0)} items
                      </div>
                      <div className="text-xs text-blue-600 mt-1">
                        {selectedStockIds.size} produk dipilih
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        style={{ display: 'none' }}
                        id="bulk-photo"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            setBulkConfirmPhoto(file);
                            toast.success("Foto bukti berhasil diambil!");
                          }
                        }}
                      />
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => document.getElementById('bulk-photo')?.click()}
                      >
                        <Camera className="h-4 w-4 mr-1" />
                        Foto (Opsional)
                      </Button>
                      
                      <Button
                        className="flex-1 rounded-full"
                        onClick={handleBulkConfirmation}
                        disabled={loading || selectedStockIds.size === 0}
                      >
                        <CheckCircle className="h-4 w-4 mr-2" />
                        Konfirmasi Penerimaan Stok ({selectedStockIds.size})
                      </Button>
                    </div>
                  </div>
                )}
              </TabsContent>

              {/* Stock Return Tab */}
              <TabsContent value="return" className="space-y-4">
                <StockReturnTab 
                  userProfile={userProfile} 
                  activeShift={activeShift}
                  onRefresh={fetchStockData}
                  onGoToShift={() => setTab('shift')}
                />
              </TabsContent>

              {/* Stock History Tab */}
              <TabsContent value="history" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-semibold">Riwayat Stok</h3>
                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      variant={historyView === 'orders' ? 'default' : 'outline'}
                      onClick={() => setHistoryView('orders')}
                    >
                      Order Saya ({riderOrders.length})
                    </Button>
                    <Button
                      size="sm"
                      variant={historyView === 'received' ? 'default' : 'outline'}
                      onClick={() => setHistoryView('received')}
                    >
                      Dikirim Hub ({receivedStock.length})
                    </Button>
                  </div>
                </div>

                {historyView === 'orders' ? (
                  <ScrollArea className="h-[460px]">
                    <div className="space-y-3 pr-2">
                      {riderOrders.map((ord: any) => {
                        const statusMap: Record<string, { label: string; cls: string }> = {
                          pending: { label: 'Menunggu Hub', cls: 'bg-amber-100 text-amber-800' },
                          adjusted: { label: 'Disesuaikan Hub', cls: 'bg-blue-100 text-blue-800' },
                          transferred: { label: 'Dikirim Hub', cls: 'bg-green-100 text-green-800' },
                          cancelled: { label: 'Dibatalkan', cls: 'bg-red-100 text-red-800' },
                          rejected: { label: 'Ditolak', cls: 'bg-red-100 text-red-800' },
                        };
                        const st = statusMap[ord.status] || { label: ord.status, cls: 'bg-muted text-foreground' };
                        const items = ord.items || [];
                        const totReq = items.reduce((s: number, i: any) => s + Number(i.requested_qty || 0), 0);
                        const totApp = items.reduce((s: number, i: any) => s + Number(i.approved_qty ?? i.requested_qty ?? 0), 0);
                        return (
                          <Card key={ord.id} className="border-l-4 border-l-primary">
                            <CardContent className="p-3.5 space-y-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <p className="text-sm font-semibold">
                                    {new Date(ord.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' })} WIB
                                  </p>
                                  {ord.hub?.name && (
                                    <p className="text-xs text-muted-foreground">Hub: {ord.hub.name}</p>
                                  )}
                                </div>
                                <Badge className={st.cls}>{st.label}</Badge>
                              </div>
                              <div className="rounded-md border divide-y text-xs">
                                <div className="grid grid-cols-12 bg-muted/40 px-2 py-1.5 font-semibold">
                                  <span className="col-span-6">Menu</span>
                                  <span className="col-span-2 text-center">Order</span>
                                  <span className="col-span-2 text-center">Dikirim</span>
                                  <span className="col-span-2 text-right">Selisih</span>
                                </div>
                                {items.map((it: any) => {
                                  const rq = Number(it.requested_qty || 0);
                                  const aq = Number(it.approved_qty ?? rq);
                                  const diff = aq - rq;
                                  return (
                                    <div key={it.id} className="grid grid-cols-12 items-center px-2 py-1.5">
                                      <span className="col-span-6 truncate pr-1 font-medium">{it.product?.name || '-'}</span>
                                      <span className="col-span-2 text-center">{rq}</span>
                                      <span className="col-span-2 text-center font-semibold">{aq}</span>
                                      <span className={`col-span-2 text-right font-semibold ${diff > 0 ? 'text-amber-700' : diff < 0 ? 'text-red-600' : 'text-muted-foreground'}`}>
                                        {diff > 0 ? `+${diff}` : diff < 0 ? `${diff}` : '0'}
                                      </span>
                                    </div>
                                  );
                                })}
                                <div className="grid grid-cols-12 bg-muted/30 px-2 py-1.5 font-bold">
                                  <span className="col-span-6">Total</span>
                                  <span className="col-span-2 text-center">{totReq}</span>
                                  <span className="col-span-2 text-center">{totApp}</span>
                                  <span className={`col-span-2 text-right ${totApp - totReq !== 0 ? 'text-amber-700' : ''}`}>
                                    {totApp - totReq > 0 ? `+${totApp - totReq}` : totApp - totReq}
                                  </span>
                                </div>
                              </div>
                              {ord.notes && <p className="text-xs text-muted-foreground">Catatan Rider: {ord.notes}</p>}
                              {ord.hub_notes && <p className="text-xs text-muted-foreground">Catatan Hub: {ord.hub_notes}</p>}
                            </CardContent>
                          </Card>
                        );
                      })}
                      {riderOrders.length === 0 && (
                        <div className="text-center py-8">
                          <AlertCircle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                          <p className="text-muted-foreground">Belum ada riwayat order stok</p>
                        </div>
                      )}
                    </div>
                  </ScrollArea>
                ) : (
                  <ScrollArea className="h-[460px]">
                    <div className="space-y-3 pr-2">
                      {receivedStock.map((item: any) => (
                        <Card key={item.id} className="border-l-4 border-l-green-500">
                          <CardContent className="p-4">
                            <div className="flex items-start justify-between gap-2 mb-2">
                              <div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <h4 className="font-medium">{item.product?.name}</h4>
                                  <Badge variant="outline" className="text-[10px]">
                                    {item.reference_type === 'rider_request' ? 'Dari Order Rider' : 'Kirim Manual Hub'}
                                  </Badge>
                                </div>
                                <p className="text-sm text-muted-foreground">
                                  Jumlah: <b>{item.quantity}</b> | Kategori: {item.product?.category}
                                </p>
                                {item.created_at && (
                                  <p className="text-xs text-muted-foreground">
                                    Dikirim Hub: {new Date(item.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB
                                  </p>
                                )}
                                {item.actual_delivery_date && (
                                  <p className="text-xs text-green-600">
                                    Diterima Rider: {new Date(item.actual_delivery_date).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB
                                  </p>
                                )}
                              </div>
                              <Badge variant="default" className="bg-green-100 text-green-800 shrink-0">
                                <CheckCircle className="h-3 w-3 mr-1" />
                                Diterima
                              </Badge>
                            </div>

                            {item.verification_photo_url && (
                              <div className="mt-3">
                                <img
                                  src={item.verification_photo_url}
                                  alt="Verifikasi stok"
                                  className="max-w-xs rounded-lg border"
                                />
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      ))}

                      {receivedStock.length === 0 && (
                        <div className="text-center py-8">
                          <AlertCircle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                          <p className="text-muted-foreground">Belum ada riwayat penerimaan</p>
                        </div>
                      )}
                    </div>
                  </ScrollArea>
                )}
              </TabsContent>

              {/* Shift Report Tab */}
              <TabsContent value="shift" className="space-y-4">
                {remainingStockCount > 0 ? (
                  <div className="text-center py-8 space-y-4">
                    <AlertCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
                    <h3 className="text-lg font-semibold text-red-700">WAJIB: Kembalikan Stok Tersisa</h3>
                    <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-left">
                      <p className="text-red-700 font-medium mb-2">
                        🚨 Laporan shift diblokir sampai semua stok dikembalikan
                      </p>
                      <p className="text-sm text-red-600">
                        Masih ada <strong>{remainingStockCount} jenis produk</strong> yang harus dikembalikan ke branch hub. 
                        Sistem tidak akan mengizinkan penyelesaian shift sampai semua stok dikembalikan.
                      </p>
                    </div>
                    <Button 
                      onClick={() => setTab('return')}
                      variant="destructive"
                      size="lg"
                      className="w-full"
                    >
                      <Package className="h-4 w-4 mr-2" />
                      Ke Tab Pengembalian Stok
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2">
                      {!activeShift?.report_submitted ? (
                        <>
                          <AlertCircle className="h-5 w-5 text-orange-500" />
                          <h3 className="text-lg font-semibold text-orange-700">
                            Shift Aktif - Laporan Shift
                          </h3>
                        </>
                      ) : (
                        <>
                          <CheckCircle className="h-5 w-5 text-green-500" />
                          <h3 className="text-lg font-semibold text-green-700">
                            Shift Telah Ditutup
                          </h3>
                          <Badge className="ml-2 bg-green-100 text-green-800">
                            Laporan Sudah Dikirim
                          </Badge>
                        </>
                      )}
                    </div>

                    {/* Sales Summary */}
                    <div className="bg-blue-50 p-4 rounded-lg">
                      <p className="text-sm font-medium text-blue-800 mb-2">Resume Penjualan Hari Ini</p>
                      <div className="space-y-1 text-sm">
                        <div className="flex justify-between">
                          <span>Penjualan Tunai:</span>
                          <span className="font-semibold">{formatCurrency(shiftSummary.cashSales)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Penjualan QRIS:</span>
                          <span className="font-semibold">{formatCurrency(shiftSummary.qrisSales)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Penjualan Transfer:</span>
                          <span className="font-semibold">{formatCurrency(shiftSummary.transferSales)}</span>
                        </div>
                        <div className="flex justify-between border-t pt-1">
                          <span className="font-medium">Total Penjualan:</span>
                          <span className="font-semibold text-blue-600">{formatCurrency(shiftSummary.totalSales)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Total Transaksi:</span>
                          <span className="font-semibold">{shiftSummary.totalTransactions}</span>
                        </div>
                      </div>
                    </div>

                    {/* Per-shift breakdown */}
                    {dailyShifts.length > 0 && (
                      <div className="bg-white border rounded-lg p-3 space-y-2">
                        <p className="text-sm font-semibold text-gray-800">Rincian per Shift Hari Ini</p>
                        <Accordion type="multiple" className="w-full">
                          {dailyShifts.map((sh) => {
                            const startLabel = sh.shift_start_time
                              ? new Date(sh.shift_start_time).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })
                              : '-';
                            const endLabel = sh.shift_end_time
                              ? new Date(sh.shift_end_time).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })
                              : 'aktif';
                            return (
                              <AccordionItem key={sh.id} value={sh.id}>
                                <AccordionTrigger className="hover:no-underline text-sm py-2">
                                  <div className="flex-1 flex items-center justify-between pr-2">
                                    <span className="font-medium">Shift #{sh.shift_number} <span className="text-xs text-muted-foreground">({startLabel} - {endLabel})</span></span>
                                    <span className="font-semibold text-blue-600">{formatCurrency(sh.totalSales)}</span>
                                  </div>
                                </AccordionTrigger>
                                <AccordionContent>
                                  <div className="space-y-1 text-xs bg-blue-50/60 rounded p-2">
                                    <div className="flex justify-between"><span>Tunai</span><span className="font-semibold">{formatCurrency(sh.cashSales)}</span></div>
                                    <div className="flex justify-between"><span>QRIS</span><span className="font-semibold">{formatCurrency(sh.qrisSales)}</span></div>
                                    <div className="flex justify-between"><span>Transfer</span><span className="font-semibold">{formatCurrency(sh.transferSales)}</span></div>
                                    <div className="flex justify-between border-t pt-1"><span className="font-medium">Total</span><span className="font-bold text-blue-700">{formatCurrency(sh.totalSales)}</span></div>
                                    <div className="flex justify-between"><span>Transaksi</span><span className="font-semibold">{sh.totalTransactions}</span></div>
                                    <div className="flex justify-between text-muted-foreground"><span>Status</span><span>{sh.report_submitted ? 'Ditutup' : 'Aktif'}</span></div>
                                  </div>
                                  {sh.items && sh.items.length > 0 && (
                                    <div className="mt-2 border rounded overflow-x-auto">
                                      <p className="text-xs font-semibold p-2 bg-gray-50">Detail Stok per Menu</p>
                                      <table className="w-full text-[11px]">
                                        <thead className="bg-gray-100">
                                          <tr>
                                            <th className="text-left p-1.5">Menu</th>
                                            <th className="text-left p-1.5">Kategori</th>
                                            <th className="text-center p-1.5">Diterima</th>
                                            <th className="text-center p-1.5">Terjual</th>
                                            <th className="text-center p-1.5">Kembali</th>
                                            <th className="text-left p-1.5">Waktu</th>
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {sh.items.map((r) => (
                                            <tr key={r.product_id} className="border-t">
                                              <td className="p-1.5 font-medium">{r.name}</td>
                                              <td className="p-1.5">{r.category}</td>
                                              <td className="p-1.5 text-center">{r.received}</td>
                                              <td className="p-1.5 text-center text-blue-700 font-semibold">{r.sold}</td>
                                              <td className="p-1.5 text-center text-amber-700 font-semibold">{r.returned}</td>
                                              <td className="p-1.5">{r.time ? new Date(r.time).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) : '-'}</td>
                                            </tr>
                                          ))}
                                          {(() => {
                                            const tot = sh.items!.reduce((a, r) => ({ received: a.received + r.received, sold: a.sold + r.sold, returned: a.returned + r.returned }), { received: 0, sold: 0, returned: 0 });
                                            return (
                                              <tr className="border-t bg-gray-50 font-bold">
                                                <td colSpan={2} className="p-1.5">Total</td>
                                                <td className="p-1.5 text-center">{tot.received}</td>
                                                <td className="p-1.5 text-center">{tot.sold}</td>
                                                <td className="p-1.5 text-center">{tot.returned}</td>
                                                <td></td>
                                              </tr>
                                            );
                                          })()}
                                        </tbody>
                                      </table>
                                    </div>
                                  )}
                                </AccordionContent>
                              </AccordionItem>
                            );
                          })}
                        </Accordion>
                        <div className="border-t pt-2 flex justify-between text-sm font-bold">
                          <span>Total Hari Ini</span>
                          <span className="text-blue-700">{formatCurrency(shiftSummary.totalSales)}</span>
                        </div>
                      </div>
                    )}

                     {!activeShift?.report_submitted ? (
                      <div className="space-y-4">
                        {/* Operational Expenses - FROZEN for riders */}
                        <Card className="border-amber-300 bg-amber-50">
                          <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-amber-800 text-base">
                              <FileText className="h-5 w-5" />
                              Beban Operasional
                            </CardTitle>
                          </CardHeader>
                          <CardContent className="space-y-2 text-sm text-amber-900">
                            <p className="font-medium">
                              Input beban operasional dinonaktifkan untuk rider.
                            </p>
                            <p className="text-xs leading-relaxed">
                              Beban operasional hanya bisa diinput oleh pihak Outlet / Branch Hub
                              melalui halaman <strong>Stock Management → Laporan Shift</strong>.
                              Silakan koordinasi dengan outlet untuk pencatatan beban Anda.
                            </p>
                          </CardContent>
                        </Card>

                            {/* Auto-calculated cash deposit */}
                            <div className="bg-green-50 p-4 rounded-lg border border-green-200">
                              <p className="text-sm font-medium text-green-800 mb-2">Setoran Tunai (Otomatis)</p>
                              <div className="space-y-1 text-sm">
                                <div className="flex justify-between">
                                  <span>Penjualan Tunai:</span>
                                  <span>{formatCurrency(shiftSummary.cashSales)}</span>
                                </div>
                                <div className="flex justify-between border-t pt-1 font-bold text-green-700">
                                  <span>Yang Harus Disetor:</span>
                                  <span className="text-lg">
                                    {formatCurrency(Math.max(0, shiftSummary.cashSales))}
                                  </span>
                                </div>
                              </div>
                              
                               {/* Optional Cash Deposit Photo */}
                               <div className="mt-3 space-y-2">
                                 <Label className="text-sm font-medium text-green-800">
                                   Foto Setoran Tunai (Opsional)
                                 </Label>
                                 <div className="flex gap-2">
                                   <input
                                     type="file"
                                     accept="image/*"
                                     capture="environment"
                                     style={{ display: 'none' }}
                                     id="cash-deposit-photo"
                                     onChange={(e) => {
                                       const file = e.target.files?.[0];
                                       if (file) {
                                         setCashDepositPhoto(file);
                                         toast.success("Foto setoran berhasil diupload!");
                                       }
                                     }}
                                   />
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => document.getElementById('cash-deposit-photo')?.click()}
                                      className="flex-1"
                                      disabled={activeShift?.report_submitted}
                                    >
                                      <Camera className="h-4 w-4 mr-2" />
                                      {cashDepositPhoto ? 'Ganti Foto' : 'Ambil Foto'}
                                    </Button>
                                   {cashDepositPhoto && (
                                     <Button
                                       variant="destructive"
                                       size="sm"
                                       onClick={() => setCashDepositPhoto(undefined)}
                                     >
                                       <X className="h-4 w-4" />
                                     </Button>
                                   )}
                                 </div>
                                 {cashDepositPhoto && (
                                   <p className="text-xs text-green-700">
                                     ✓ Foto siap: {cashDepositPhoto.name}
                                   </p>
                                 )}
                               </div>

                               {/* Catatan Setoran */}
                               <div className="mt-3 space-y-2">
                                 <Label className="text-sm font-medium text-green-800">
                                   Catatan Setoran (Opsional)
                                 </Label>
                                  <Textarea
                                    placeholder="Catatan tambahan untuk setoran tunai..."
                                    value={cashDepositNotes}
                                    onChange={(e) => setCashDepositNotes(e.target.value)}
                                    rows={2}
                                    className="resize-none"
                                    disabled={activeShift?.report_submitted}
                                  />
                               </div>
                            </div>

                              <Button
                                onClick={handleSubmitShiftReport}
                                disabled={isSubmitting || loading || remainingStockCount > 0 || activeShift?.report_submitted}
                                className="w-full bg-green-600 hover:bg-green-700"
                              >
                                {activeShift?.report_submitted ? "Laporan Sudah Dikirim" : (isSubmitting || loading) ? "Mengirim..." : "Kirim Laporan Shift"}
                              </Button>
                      </div>
                    ) : (
                      <Card className="bg-gray-50 border-gray-200">
                        <CardContent className="p-6 text-center">
                          <CheckCircle className="h-16 w-16 text-green-500 mx-auto mb-4" />
                          <h4 className="text-xl font-semibold text-gray-700 mb-2">Shift Telah Ditutup</h4>
                          <p className="text-sm text-gray-600 mb-6">
                            Laporan shift sudah berhasil dikirim dan shift telah selesai.
                          </p>
                          
                          <div className="bg-white rounded-lg p-4 text-left space-y-4">
                            <div className="text-sm space-y-2">
                              <h5 className="font-semibold text-gray-700 border-b pb-2">Ringkasan Penjualan</h5>
                              <div className="flex justify-between">
                                <span>Total Penjualan:</span>
                                <span className="font-bold">{formatCurrency(activeShift.total_sales)}</span>
                              </div>
                              <div className="flex justify-between">
                                <span>Total Transaksi:</span>
                                <span className="font-bold">{activeShift.total_transactions}</span>
                              </div>
                              <div className="flex justify-between">
                                <span>Kas Disetor:</span>
                                <span className="font-bold">{formatCurrency(activeShift.cash_collected)}</span>
                              </div>
                            </div>
                            
                            <div className="text-xs text-gray-500 text-center pt-4 border-t">
                              Untuk melihat detail lengkap, cek menu History → Shift
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    )}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>
      
      <MobileSuccessModal 
        isOpen={showShiftSuccessModal}
        onClose={() => setShowShiftSuccessModal(false)}
        title="Laporan Shift Berhasil Terkirim!"
        message="Halaman akan beralih ke riwayat..."
      />
    </div>
  );
};

export default MobileStockManagement;