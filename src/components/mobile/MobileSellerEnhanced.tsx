import { MemberBenefitsDialog, type MemberBenefit } from '@/components/loyalty/MemberBenefits';
import { lookupRedemption } from '@/lib/loyalty';
import { memberDiscount } from '@/lib/member-discount';
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, DollarSign, CreditCard, Smartphone, LogOut, AlertCircle, X, MapPin, Users, Package, QrCode } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { MobileSuccessModal } from "./MobileSuccessModal";
import { MobileCustomerQuickAdd } from "./MobileCustomerQuickAdd";
import { MemberSearch } from "@/components/loyalty/MemberSearch";
import { MemberScanDialog, awardLoyaltyPoints, type LoyaltyMember } from "@/components/loyalty/MemberScanDialog";
import { LoyaltyRedeemDialog, type AppliedRedemption } from "@/components/loyalty/LoyaltyRedeemDialog";
import { PointsHistoryList } from "@/components/loyalty/PointsHistoryList";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getLoyaltyEarnSettings, DEFAULT_EARN_SETTINGS, type LoyaltyEarnSettings } from "@/lib/loyalty";
import { cn } from "@/lib/utils";
import { getTodayJakarta } from "@/lib/date";
interface Product {
  id: string;
  name: string;
  price: number;
  stock_quantity: number;
  category: string;
}
interface StockItem {
  id: string;
  product_id: string;
  product: Product;
  rider_stock: number;
}
interface Customer {
  id: string;
  name: string;
  phone?: string;
  address?: string;
}

const MobileSellerEnhanced = () => {
  const {
    userProfile,
    signOut
  } = useAuth();
  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [cart, setCart] = useState<{
    product_id: string;
    quantity: number;
  }[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(false);
  const [pendingStock, setPendingStock] = useState<StockItem[]>([]);
  const [receivedStock, setReceivedStock] = useState<StockItem[]>([]);
  const [activeShift, setActiveShift] = useState<any>(null);
  const [hasActiveShift, setHasActiveShift] = useState(false);
  const [hasPendingStock, setHasPendingStock] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'qris' | 'transfer' | ''>('');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<string>('');
  const [member, setMember] = useState<LoyaltyMember | null>(null);
  const [memberScanOpen, setMemberScanOpen] = useState(false);
  const [redeemOpen, setRedeemOpen] = useState(false);
  const [benefitsOpen,setBenefitsOpen] = useState(false);
  const [pointsHistoryOpen, setPointsHistoryOpen] = useState(false);
  const [redemption, setRedemption] = useState<AppliedRedemption | null>(null);
  const [loyaltySettings, setLoyaltySettings] = useState<LoyaltyEarnSettings>(DEFAULT_EARN_SETTINGS);
  const [currentLocation, setCurrentLocation] = useState<{
    lat: number;
    lng: number;
    name: string;
  } | null>(null);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [discountType, setDiscountType] = useState<'amount' | 'percentage'>('amount');
  const [discountValue, setDiscountValue] = useState<number>(0);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  
  useEffect(() => {
    checkPreConditions();
    fetchSellingStock();
    fetchCustomers();
    getCurrentLocation();
    getLoyaltyEarnSettings().then(setLoyaltySettings);
  }, []);

  // Listen for live updates from stock management
  useEffect(() => {
    const handleStockReceived = () => {
      checkPreConditions();
      fetchSellingStock();
    };

    const handleShiftStarted = () => {
      checkPreConditions();
    };

    window.addEventListener('stock-received', handleStockReceived);
    window.addEventListener('shift-started', handleShiftStarted);
    
    return () => {
      window.removeEventListener('stock-received', handleStockReceived);
      window.removeEventListener('shift-started', handleShiftStarted);
    };
  }, []);

  // Subscribe to real-time inventory updates
  useEffect(() => {
    if (!userProfile?.id) return;

    const inventorySubscription = supabase
      .channel('rider_inventory_changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'inventory',
          filter: `rider_id=eq.${userProfile.id}`
        },
        (payload) => {
          console.log('📦 Inventory changed:', payload);
          fetchSellingStock();
          toast.info('Stok diperbarui!', { duration: 2000 });
        }
      )
      .subscribe();

    return () => {
      inventorySubscription.unsubscribe();
    };
  }, [userProfile?.id]);

  // Subscribe to real-time stock movement updates (so the block screen reacts immediately)
  useEffect(() => {
    if (!userProfile?.id) return;

    const movementSubscription = supabase
      .channel('rider_stock_movements_seller')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'stock_movements',
          filter: `rider_id=eq.${userProfile.id}`
        },
        (payload: any) => {
          console.log('📨 Stock movement changed (seller):', payload);
          checkPreConditions();
          if (payload.eventType === 'INSERT' && payload.new?.movement_type === 'transfer' && payload.new?.status === 'sent') {
            toast.warning('Ada pengiriman stok baru. Konfirmasi semua stok dulu sebelum berjualan.', { duration: 5000 });
          }
        }
      )
      .subscribe();

    return () => {
      movementSubscription.unsubscribe();
    };
  }, [userProfile?.id]);

  const checkPreConditions = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: profile } = await supabase
        .from('profiles')
        .select('id, branch_id')
        .eq('user_id', user.id)
        .maybeSingle();

      if (!profile) return;

      // Check for active shift today using Jakarta timezone
      const today = getTodayJakarta();
      const { data: activeShifts } = await supabase
        .from('shift_management')
        .select('id')
        .eq('rider_id', profile.id)
        .eq('shift_date', today)
        .eq('status', 'active')
        .is('shift_end_time', null)
        .limit(1);

      let hasActiveShiftToday = activeShifts && activeShifts.length > 0;

      // Fallback: Check for any active shift without end time (for riders with wrong shift_date)
      if (!hasActiveShiftToday) {
        const { data: fallbackShifts } = await supabase
          .from('shift_management')
          .select('id, shift_date, shift_start_time')
          .eq('rider_id', profile.id)
          .eq('status', 'active')
          .is('shift_end_time', null)
          .limit(1);
          
        if (fallbackShifts && fallbackShifts.length > 0) {
          console.log('Found fallback active shift:', fallbackShifts[0]);
          hasActiveShiftToday = true;
        }
      }

      setHasActiveShift(hasActiveShiftToday);

      // Check for pending stock transfers
      const { data: pendingTransfers } = await supabase
        .from('stock_movements')
        .select('id')
        .eq('rider_id', profile.id)
        .eq('movement_type', 'transfer')
        .eq('status', 'sent')
        .limit(1);

      setHasPendingStock((pendingTransfers?.length || 0) > 0);

    } catch (error: any) {
      console.error('Error checking preconditions:', error);
    }
  };
  const fetchSellingStock = async () => {
    try {
      const {
        data: {
          user
        }
      } = await supabase.auth.getUser();
      if (!user) {
        console.log('No user found');
        return;
      }
      const {
        data: profile,
        error: profileError
      } = await supabase.from('profiles').select('id, branch_id').eq('user_id', user.id).maybeSingle();
      if (profileError) {
        console.error('Profile fetch error:', profileError);
        toast.error("Gagal memuat profil rider");
        return;
      }
      if (!profile) {
        console.log('No profile found for user');
        return;
      }

      // Fetch rider's inventory with products for selling
      const {
        data: inventory,
        error: inventoryError
      } = await supabase.from('inventory').select(`
          *,
          products!inner(id, name, price, category, is_active)
        `).eq('rider_id', profile.id).eq('products.is_active', true).gt('stock_quantity', 0);
      if (inventoryError) {
        console.error('Inventory fetch error:', inventoryError);
        toast.error("Gagal memuat stok: " + inventoryError.message);
        return;
      }

      // Filter out items with null products and map to StockItem format
      const stockItems = inventory?.filter(item => item.products !== null && item.products !== undefined)?.map(item => ({
        id: item.id,
        product_id: item.product_id,
        product: {
          ...item.products,
          stock_quantity: item.stock_quantity
        },
        rider_stock: item.stock_quantity
      })) || [];
      console.log('Stock items loaded:', stockItems.length);
      setStockItems(stockItems);
    } catch (error: any) {
      console.error('fetchSellingStock error:', error);
      toast.error("Gagal memuat stok penjualan: " + error.message);
    }
  };
  const fetchCustomers = async () => {
    try {
      const {
        data: {
          user
        }
      } = await supabase.auth.getUser();
      if (!user) return;
      const {
        data: profile
      } = await supabase.from('profiles').select('id').eq('user_id', user.id).maybeSingle();
      if (!profile) return;
      const {
        data: customers
      } = await supabase.from('customers').select('id, name, phone, address').eq('rider_id', profile.id).eq('is_active', true).order('name');
      setCustomers(customers || []);
    } catch (error: any) {
      toast.error("Gagal memuat data pelanggan");
    }
  };
  const getCurrentLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(position => {
        const {
          latitude,
          longitude
        } = position.coords;
        setCurrentLocation({
          lat: latitude,
          lng: longitude,
          name: `Lokasi ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`
        });
      }, error => {
        console.log('Location error:', error);
        // Don't show error toast for location, it's optional
      });
    }
  };
  const addToCart = (productId: string) => {
    const stockItem = stockItems.find(item => item.product_id === productId);
    if (!stockItem) return;

    const currentCartItem = cart.find(item => item.product_id === productId);
    const currentQuantity = currentCartItem?.quantity || 0;
    const availableStock = stockItem.rider_stock;

    // Enhanced validation with detailed message
    if (currentQuantity >= availableStock) {
      toast.error(
        `❌ Stok ${stockItem.product.name} tidak cukup!\nTersedia: ${availableStock}, Sudah di cart: ${currentQuantity}`,
        { duration: 4000 }
      );
      return;
    }
    if (currentCartItem) {
      setCart(cart.map(item => item.product_id === productId ? {
        ...item,
        quantity: item.quantity + 1
      } : item));
    } else {
      setCart([...cart, {
        product_id: productId,
        quantity: 1
      }]);
    }

    toast.success(
      `✅ ${stockItem.product.name} ditambahkan (${currentQuantity + 1}/${availableStock})`,
      { duration: 2000 }
    );
  };
  const applyBenefit = async (b:MemberBenefit) => {
    if (b.product_id && !cart.some(i => i.product_id===b.product_id)) { toast.error('Tambahkan menu voucher ke keranjang terlebih dahulu');return; }
    const info=await lookupRedemption(b.code);
    if (!info || info.status!=='active') throw new Error('Voucher tidak aktif');
    const amount=calculateCartTotal();
    const productAmount = cart.filter(i => i.product_id===info.product_id).reduce((n,i) => n + (stockItems.find(s => s.product_id===i.product_id)?.product.price || 0)*i.quantity,0);
    setDiscountValue(0);
    setRedemption({code:b.code,discount:memberDiscount(info,amount,productAmount),terms:info,reward_name:b.reward_name,points_spent:0,remaining_points:member?.points || 0});
  };
  const removeFromCart = (productId: string) => {
    const currentCartItem = cart.find(item => item.product_id === productId);
    if (!currentCartItem) return;
    if (currentCartItem.quantity === 1) {
      setCart(cart.filter(item => item.product_id !== productId));
    } else {
      setCart(cart.map(item => item.product_id === productId ? {
        ...item,
        quantity: item.quantity - 1
      } : item));
    }
    toast.success("Dihapus dari keranjang");
  };
  const processTransaction = async () => {
    if (cart.length === 0) {
      toast.error("Keranjang kosong");
      return;
    }

    if (!paymentMethod) {
      toast.error("Pilih metode pembayaran terlebih dahulu");
      return;
    }

    if (member && loyaltySettings.min_transaction > 0 && calculateFinalTotal() < loyaltySettings.min_transaction) {
      toast.error(
        `Minimal transaksi member Rp${loyaltySettings.min_transaction.toLocaleString('id-ID')}. Tambah item atau lepas member.`
      );
      return;
    }

    // Payment proof is now optional for all payment methods
    const paymentProofInput = document.getElementById('payment-proof') as HTMLInputElement;
    setLoading(true);
    try {
      const {
        data: {
          user
        }
      } = await supabase.auth.getUser();
      const {
        data: profile
      } = await supabase.from('profiles').select('id, branch_id').eq('user_id', user?.id).maybeSingle();

      // Validate stock from database (real-time check)
      console.log('🔍 Validating stock from database...');
      const stockValidationErrors = [];

      for (const cartItem of cart) {
        const { data: currentInventory, error: invError } = await supabase
          .from('inventory')
          .select('stock_quantity, product_id, products(name)')
          .eq('product_id', cartItem.product_id)
          .eq('rider_id', profile?.id)
          .single();

        if (invError || !currentInventory) {
          stockValidationErrors.push(`Gagal validasi stok untuk produk ${cartItem.product_id}`);
          continue;
        }

        if (currentInventory.stock_quantity < cartItem.quantity) {
          stockValidationErrors.push(
            `Stok ${currentInventory.products.name} tidak cukup! Tersedia: ${currentInventory.stock_quantity}, Diminta: ${cartItem.quantity}`
          );
        }
      }

      if (stockValidationErrors.length > 0) {
        toast.error(stockValidationErrors.join('\n'), { duration: 5000 });
        setLoading(false);
        return;
      }

      console.log('✅ Stock validation passed');
      let paymentProofUrl = '';

      // Upload payment proof if exists
      if (paymentProofInput?.files?.[0]) {
        const file = paymentProofInput.files[0];
        const fileExt = file.name.split('.').pop();
        const fileName = `${user?.id}/payment-${Date.now()}.${fileExt}`;
        const {
          error: uploadError
        } = await supabase.storage.from('payment-proofs').upload(fileName, file);
        if (uploadError) throw uploadError;
        const {
          data: {
            publicUrl
          }
        } = supabase.storage.from('payment-proofs').getPublicUrl(fileName);
        paymentProofUrl = publicUrl;
      }

      // Calculate transaction totals
      let totalAmount = 0;
      const transactionItems = cart.map(cartItem => {
        const stockItem = stockItems.find(s => s.product_id === cartItem.product_id);
        if (!stockItem) throw new Error('Menu tidak lagi tersedia; muat ulang stok');
        const itemTotal = stockItem.product.price * cartItem.quantity;
        totalAmount += itemTotal;
        return {
          product_id: cartItem.product_id,
          quantity: cartItem.quantity,
          unit_price: stockItem.product.price,
          total_price: itemTotal
        };
      });

      const discountAmount = calculateDiscount(totalAmount);
      let finalAmount = Math.max(0, totalAmount - discountAmount);
      
      // Safety check: Prevent Rp 0 transactions when items exist
      if (finalAmount === 0 && totalAmount > 0 && !redemption) {
        console.error('Transaction would have Rp 0 final amount. Using total instead.');
        toast.error("Diskon terlalu besar. Diskon dibatalkan untuk transaksi ini.");
        finalAmount = totalAmount;
      }

      // Create transaction
      const transactionNumber = `TRX-${Date.now()}`;
      const txPayload = {
        id: crypto.randomUUID(),

        transaction_number: transactionNumber,
        total_amount: totalAmount,
        discount_amount: discountAmount,
        final_amount: finalAmount,
        payment_method: paymentMethod,
        payment_proof_url: paymentProofUrl,
        status: 'completed' as const,
        rider_id: profile?.id,
        branch_id: profile?.branch_id,
        customer_id: selectedCustomer && selectedCustomer !== 'general' && selectedCustomer !== '' ? selectedCustomer : null,
        transaction_latitude: currentLocation?.lat || null,
        transaction_longitude: currentLocation?.lng || null,
        location_name: currentLocation?.name || null,
        source_type: 'rider',
        member_id: member?.id || null
      };
      let transaction: {id:string};
      if (redemption?.code) {
        const {data,error} = await supabase.rpc('rider_record_member_sale',{_tx:txPayload,_items:transactionItems,_code:redemption.code});
        if (error || !data) throw error || new Error('Transaksi voucher gagal');
        transaction={id:data};
      } else {
        const {data,error} = await supabase.from('transactions').insert(txPayload).select().single();
        if (error || !data) throw error || new Error('Transaksi gagal');
        transaction=data;
      }

      // Award loyalty points for scanned member
      if (member?.id) {
        const pts = await awardLoyaltyPoints({
          memberId: member.id,
          amount: finalAmount,
          source: 'rider',
          referenceId: transaction.id,
          description: `Poin dari transaksi ${transactionNumber}`
        });
        if (pts > 0) {
          await supabase.from('transactions').update({ points_earned: pts } as any).eq('id', transaction.id);
          toast.success(`${member.name || 'Member'} mendapat ${pts} poin`);
        }
      }

      if (!redemption?.code) {
        const itemsWithTransactionId = transactionItems.map(item => ({...item,transaction_id:transaction.id}));
        const {error:itemsError}=await supabase.from('transaction_items').insert(itemsWithTransactionId);
        if (itemsError) throw itemsError;
      }

      // Update rider stock with atomic decrement (prevent negative stock)
      for (const cartItem of redemption?.code ? [] : cart) {
        const { data: updatedInventory, error: updateError } = await supabase.rpc(
          'decrement_rider_stock',
          {
            p_rider_id: profile?.id,
            p_product_id: cartItem.product_id,
            p_quantity: cartItem.quantity
          }
        );

        if (updateError) {
          throw new Error(`Gagal update stok: ${updateError.message}`);
        }

        if (!updatedInventory || updatedInventory.length === 0) {
          throw new Error(`Stok tidak mencukupi untuk produk ${cartItem.product_id}`);
        }
      }
      setCart([]);
      setPaymentMethod(''); // Reset payment method to force selection
      setSelectedCustomer('');
      setMember(null);
      setRedemption(null);
      setDiscountValue(0);
      setShowSuccessModal(true);
      fetchSellingStock(); // Refresh stock
    } catch (error: any) {
      toast.error("Gagal memproses transaksi: " + error.message);
    } finally {
      setLoading(false);
    }
  };
  const calculateCartTotal = () => {
    return cart.reduce((total, cartItem) => {
      const stockItem = stockItems.find(s => s.product_id === cartItem.product_id);
      return total + (stockItem ? stockItem.product.price * cartItem.quantity : 0);
    }, 0);
  };

  const calculateDiscount = (subtotal: number) => {
    if (redemption) {
      const productAmount = cart.filter(i => i.product_id===redemption.terms?.product_id).reduce((n,i) => n+(stockItems.find(s => s.product_id===i.product_id)?.product.price || 0)*i.quantity,0);
      return redemption.terms ? memberDiscount(redemption.terms,subtotal,productAmount) : Math.min(redemption.discount,subtotal);
    }
    if (discountType === 'percentage') {
      const percentageDiscount = (subtotal * discountValue) / 100;
      // Cap percentage discount at 100%
      return Math.min(percentageDiscount, subtotal);
    }
    // Cap amount discount at subtotal (prevent negative final amount)
    return Math.min(discountValue, subtotal);
  };

  const calculateFinalTotal = () => {
    const subtotal = calculateCartTotal();
    const discount = calculateDiscount(subtotal);
    const final = Math.max(0, subtotal - discount);
    
    // Additional safety check: if items exist but final is 0, use subtotal
    if (cart.length > 0 && final === 0 && subtotal > 0 && !redemption) {
      console.warn('Final amount is 0 but cart has items. Using subtotal instead.');
      return subtotal;
    }
    
    return final;
  };
  return <div className="w-full max-w-md mx-auto min-h-screen bg-gradient-to-br from-white via-red-50/30 to-white overflow-x-hidden">
      <div className="bg-white/95 backdrop-blur-md text-gray-800 min-h-screen p-4 pb-32 max-w-full">
        {/* Header */}
        
        {/* Blocking screens for preconditions */}
        {!hasActiveShift ? (
          <div className="text-center py-12">
            <AlertCircle className="w-16 h-16 mx-auto mb-4 text-yellow-500" />
            <h3 className="text-lg font-semibold mb-2">Shift Belum Aktif</h3>
            <p className="text-muted-foreground mb-4">
              Shift akan otomatis dimulai saat Anda konfirmasi penerimaan stok. Silakan ke halaman "Kelola Stok" untuk konfirmasi stok dari branch hub.
            </p>
            <Button onClick={() => window.dispatchEvent(new CustomEvent('navigate-tab', { detail: 'stock' }))}>
              Ke Kelola Stok
            </Button>
          </div>
        ) : hasPendingStock ? (
          <div className="text-center py-12">
            <Package className="w-16 h-16 mx-auto mb-4 text-orange-500" />
            <h3 className="text-lg font-semibold mb-2">Stok Belum Dikonfirmasi Semua</h3>
            <p className="text-muted-foreground mb-4">
              Anda belum bisa berjualan. Silakan terima &amp; konfirmasi <strong>semua</strong> pengiriman stok dari branch hub terlebih dahulu di halaman "Kelola Stok".
            </p>
            <Button onClick={() => window.dispatchEvent(new CustomEvent('navigate-tab', { detail: 'stock' }))}>
              Konfirmasi Stok Sekarang
            </Button>
          </div>
        ) : stockItems.length === 0 ? (
      // No stock available
      <div className="text-center py-12">
            <AlertCircle className="w-16 h-16 mx-auto mb-4 text-muted-foreground" />
            <h3 className="text-lg font-semibold mb-2">Belum Ada Stok</h3>
            <p className="text-muted-foreground mb-4">
              Silakan konfirmasi penerimaan barang di halaman "Kelola Shift" terlebih dahulu
            </p>
            <Button onClick={checkPreConditions} variant="outline">
              Refresh
            </Button>
          </div>
        ) : (
      // Sales interface
      <div className="space-y-6">
            {/* Pending stock warning banner */}
            {hasPendingStock && (
              <Card className="relative z-0 border-orange-200 bg-orange-50">
                <CardContent className="pt-4">
                  <div className="flex items-center gap-2 text-orange-700">
                    <Package className="h-4 w-4" />
                    <p className="text-sm font-medium">
                      Masih ada stok yang belum dikonfirmasi. Konfirmasi segera untuk kelancaran operasional.
                    </p>
                  </div>
                  <Button 
                    size="sm" 
                    variant="outline" 
                    className="mt-2"
                    onClick={() => window.dispatchEvent(new CustomEvent('navigate-tab', { detail: 'stock' }))}
                  >
                    Ke Kelola Stok
                  </Button>
                </CardContent>
              </Card>
            )}

            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold">Zeger Coffee OTW</h2>
                <p className="text-muted-foreground">Produk untuk Dijual</p>
              </div>
              <Badge variant="secondary">{cart.reduce((sum, item) => sum + item.quantity, 0)} item</Badge>
            </div>

            {/* Customer Section - Above Products */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Users className="h-4 w-4" />
                    Pilih Pelanggan
                  </CardTitle>
                  <MobileCustomerQuickAdd onCustomerAdded={fetchCustomers} />
                </div>
              </CardHeader>
              <CardContent>
                <div className="mb-3 flex items-center gap-2">
                  <MemberSearch onSelect={(m) => { setMember(m); setRedemption(null); }} />
                  <Button variant="outline" size="icon" className="h-11 w-11 shrink-0 rounded-xl" aria-label="Scan QR member" onClick={() => setMemberScanOpen(true)}><QrCode className="h-5 w-5" /></Button>
                </div>
                <Select value={selectedCustomer} onValueChange={setSelectedCustomer}>
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih pelanggan atau kosongkan" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="general">Pelanggan Umum</SelectItem>
                    {customers.filter(customer => customer.id && customer.name).map(customer => <SelectItem key={customer.id} value={customer.id}>
                        {customer.name} {customer.phone && `(${customer.phone})`}
                      </SelectItem>)}
                  </SelectContent>
                </Select>

                {/* Member Loyalty */}
                <div className="mt-3">
                  {member ? (
                    <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
                      <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold">{member.name || 'Member'}</p>
                        <p className="text-xs text-muted-foreground">
                          {member.phone} • {member.member_code} • {member.points ?? 0} poin
                        </p>
                      </div>
                      <Button variant="ghost" size="sm" onClick={() => { setMember(null); setRedemption(null); }}>
                        <X className="h-4 w-4" />
                      </Button>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <Button variant="outline" size="sm" onClick={() => setBenefitsOpen(true)}>
                          Benefit & Voucher
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => setPointsHistoryOpen(true)}>
                          Riwayat Poin
                        </Button>
                      </div>
                      {redemption && (
                        <p className="mt-2 text-xs text-destructive">
                          {redemption.reward_name} ({redemption.code}) −Rp {calculateDiscount(calculateCartTotal()).toLocaleString('id-ID')}
                        </p>
                      )}
                      {loyaltySettings.min_transaction > 0 && calculateFinalTotal() < loyaltySettings.min_transaction && (
                        <p className="mt-2 text-xs text-destructive">
                          Minimal transaksi member Rp{loyaltySettings.min_transaction.toLocaleString('id-ID')}
                        </p>
                      )}
                    </div>
                  ) : (
                    <Button variant="outline" className="w-full" onClick={() => setMemberScanOpen(true)}>
                      <QrCode className="mr-2 h-4 w-4" /> Scan atau cari member
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>

            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="Cari produk..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="pl-10" />
            </div>

            {/* Category sidebar + product grid */}
            {(() => {
              const filtered = stockItems
                .filter(item => item.product.name.toLowerCase().includes(searchTerm.toLowerCase()))
                .sort((a, b) => b.rider_stock - a.rider_stock);
              const categories = Array.from(
                new Set(filtered.map(i => i.product.category || 'Lainnya'))
              );
              if (selectedCategory && !categories.includes(selectedCategory)) {
                // selected category has no matches under current search; show all
              }
              const activeCat =
                selectedCategory && categories.includes(selectedCategory)
                  ? selectedCategory
                  : categories[0];
              const visible = filtered.filter(
                i => (i.product.category || 'Lainnya') === activeCat
              );
              return (
                <div className="flex gap-2 h-[70vh] min-h-[520px] border rounded-lg overflow-hidden bg-white">
                  {/* Category sidebar */}
                  <ScrollArea className="w-24 shrink-0 border-r bg-muted/30">
                    <div className="flex flex-col">
                      {categories.map(cat => {
                        const isActive = cat === activeCat;
                        return (
                          <button
                            key={cat}
                            onClick={() => setSelectedCategory(cat)}
                            className={cn(
                              "px-2 py-3 text-left text-xs font-semibold border-l-4 transition-colors",
                              isActive
                                ? "border-red-600 text-red-600 bg-white"
                                : "border-transparent text-gray-600 hover:bg-white/60"
                            )}
                          >
                            {cat}
                          </button>
                        );
                      })}
                    </div>
                  </ScrollArea>

                  {/* Product grid */}
                  <ScrollArea className="flex-1">
                    <div className="p-2">
                      <h3 className="text-sm font-bold text-gray-800 mb-2 px-1">{activeCat}</h3>
                      <div className="grid grid-cols-2 gap-2">
                        {visible.map(item => {
                          const cartItem = cart.find(c => c.product_id === item.product_id);
                          const inCartQuantity = cartItem?.quantity || 0;
                          const outOfStock = item.rider_stock <= 0;
                          return (
                            <div
                              key={item.id}
                              role="button"
                              tabIndex={0}
                              onClick={() => !outOfStock && addToCart(item.product_id)}
                              className={cn(
                                "relative rounded-xl border bg-white shadow-sm overflow-hidden flex flex-col cursor-pointer active:scale-[0.98] transition-transform",
                                outOfStock && "opacity-60 cursor-not-allowed"
                              )}
                            >
                              <div className="flex-1 p-2 pb-1">
                                <p className="text-xs font-semibold leading-tight line-clamp-3 min-h-[2.5rem]">
                                  {item.product.name}
                                </p>
                                <p className="text-[10px] text-muted-foreground mt-1">
                                  Stok: {item.rider_stock}
                                  {inCartQuantity > 0 && ` · Cart: ${inCartQuantity}`}
                                </p>
                              </div>
                              <div
                                className="flex items-center justify-between px-2 py-2 bg-gray-50"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <span className="text-xs font-bold text-gray-900">
                                  Rp{item.product.price.toLocaleString('id-ID')}
                                </span>
                                {inCartQuantity > 0 ? (
                                  <div className="flex items-center gap-1">
                                    <Button
                                      size="icon"
                                      variant="outline"
                                      className="h-7 w-7 rounded-full"
                                      onClick={(e) => { e.stopPropagation(); removeFromCart(item.product_id); }}
                                    >
                                      -
                                    </Button>
                                    <span className="text-xs font-bold w-5 text-center">
                                      {inCartQuantity}
                                    </span>
                                    <Button
                                      size="icon"
                                      className="h-7 w-7 rounded-full bg-red-600 hover:bg-red-700"
                                      disabled={inCartQuantity >= item.rider_stock}
                                      onClick={(e) => { e.stopPropagation(); addToCart(item.product_id); }}
                                    >
                                      +
                                    </Button>
                                  </div>
                                ) : (
                                  <Button
                                    size="icon"
                                    className="h-7 w-7 rounded-full bg-red-600 hover:bg-red-700 shadow"
                                    disabled={outOfStock}
                                    onClick={(e) => { e.stopPropagation(); addToCart(item.product_id); }}
                                  >
                                    +
                                  </Button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </ScrollArea>
                </div>
              );
            })()}

            {/* Cart Summary */}
            {cart.length > 0 && <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Keranjang Belanja</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {cart.map(cartItem => {
              const stockItem = stockItems.find(s => s.product_id === cartItem.product_id);
              if (!stockItem) return null;
              return <div key={cartItem.product_id} className="flex justify-between text-sm">
                        <span>{stockItem.product.name} x{cartItem.quantity}</span>
                        <span>Rp {(stockItem.product.price * cartItem.quantity).toLocaleString('id-ID')}</span>
                      </div>;
            })}
                  <div className="border-t pt-2 space-y-1">
                    <div className="flex justify-between">
                      <span>Subtotal:</span>
                      <span>Rp {calculateCartTotal().toLocaleString('id-ID')}</span>
                    </div>
                    {discountValue > 0 && (
                      <div className="flex justify-between text-red-600">
                        <span>Diskon ({discountType === 'percentage' ? `${discountValue}%` : `Rp ${discountValue.toLocaleString('id-ID')}`}):</span>
                        <span>-Rp {calculateDiscount(calculateCartTotal()).toLocaleString('id-ID')}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold text-lg">
                      <span>Total:</span>
                      <span>Rp {calculateFinalTotal().toLocaleString('id-ID')}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>}


            {/* Discount Section */}
            {cart.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Diskon</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant={discountType === 'amount' ? 'default' : 'outline'}
                      onClick={() => setDiscountType('amount')}
                      size="sm"
                      className="flex-1"
                    >
                      Rp
                    </Button>
                    <Button
                      type="button"
                      variant={discountType === 'percentage' ? 'default' : 'outline'}
                      onClick={() => setDiscountType('percentage')}
                      size="sm"
                      className="flex-1"
                    >
                      %
                    </Button>
                  </div>
                  <Input
                    type="number"
                    placeholder={discountType === 'percentage' ? 'Masukkan persentase' : 'Masukkan jumlah'}
                    value={discountValue || ''}
                    onChange={(e) => setDiscountValue(Number(e.target.value) || 0)}
                    min="0"
                    max={discountType === 'percentage' ? '100' : undefined}
                  />
                </CardContent>
              </Card>
            )}

            {/* Location Info */}
            {currentLocation && <div className="text-xs text-muted-foreground bg-muted p-2 rounded">
                📍 {currentLocation.name}
              </div>}

            {/* Payment Method Selection */}
            <div className="space-y-3">
              <label className="text-sm font-medium">Metode Pembayaran: <span className="text-red-500">*</span></label>
              <div className="flex gap-2 flex-wrap">
                <Button
                  type="button"
                  onClick={() => setPaymentMethod('cash')}
                  className={cn(
                    "flex-1 min-w-[100px] rounded-full h-12 text-sm md:text-base font-semibold transition-all",
                    paymentMethod === 'cash' 
                      ? "bg-red-600 hover:bg-red-700 text-white shadow-[0_4px_14px_0_rgba(220,38,38,0.5)]" 
                      : "bg-red-500 hover:bg-red-600 text-white shadow-md"
                  )}
                >
                  <DollarSign className="h-4 w-4 mr-1" />
                  Tunai
                </Button>
                <Button
                  type="button"
                  onClick={() => setPaymentMethod('qris')}
                  className={cn(
                    "flex-1 min-w-[100px] rounded-full h-12 text-sm md:text-base font-semibold transition-all",
                    paymentMethod === 'qris' 
                      ? "bg-red-600 hover:bg-red-700 text-white shadow-[0_4px_14px_0_rgba(220,38,38,0.5)]" 
                      : "bg-red-500 hover:bg-red-600 text-white shadow-md"
                  )}
                >
                  <Smartphone className="h-4 w-4 mr-1" />
                  QRIS
                </Button>
                <Button
                  type="button"
                  onClick={() => setPaymentMethod('transfer')}
                  className={cn(
                    "flex-1 min-w-[100px] rounded-full h-12 text-sm md:text-base font-semibold transition-all",
                    paymentMethod === 'transfer' 
                      ? "bg-red-600 hover:bg-red-700 text-white shadow-[0_4px_14px_0_rgba(220,38,38,0.5)]" 
                      : "bg-red-500 hover:bg-red-600 text-white shadow-md"
                  )}
                >
                  <CreditCard className="h-4 w-4 mr-1" />
                  Transfer
                </Button>
              </div>
              {!paymentMethod && (
                <p className="text-xs text-red-500">* Pilih metode pembayaran sebelum memproses transaksi</p>
              )}
            </div>

            {/* Payment Proof Upload — opsional untuk Transfer */}
            {paymentMethod === 'transfer' && <div className="space-y-2">
                <label className="text-sm font-medium text-muted-foreground">Bukti Pembayaran (opsional)</label>
                <input type="file" accept="image/*" id="payment-proof" className="block w-full text-sm text-muted-foreground file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-primary/10 file:text-primary hover:file:bg-primary/20" />
                <p className="text-xs text-muted-foreground">
                  Upload bukti pembayaran jika diperlukan (tidak wajib)
                </p>
              </div>}

            {/* Transaction Button */}
            <Button 
              className="w-full h-12 rounded-full bg-gradient-to-r from-red-500 to-red-600 text-white hover:from-red-600 hover:to-red-700 disabled:from-gray-400 disabled:to-gray-500" 
              onClick={processTransaction} 
              disabled={
                cart.length === 0 ||
                loading ||
                !paymentMethod ||
                (!!member && loyaltySettings.min_transaction > 0 && calculateFinalTotal() < loyaltySettings.min_transaction)
              }
            >
              {loading ? "Memproses..." : `Proses Transaksi (Rp ${calculateFinalTotal().toLocaleString('id-ID')})`}
            </Button>

            {/* Success Modal */}
            <MobileSuccessModal
              isOpen={showSuccessModal}
              onClose={() => setShowSuccessModal(false)}
              title="Transaksi Berhasil"
            />
          </div>
        )}

        {/* Customer Quick Add - shown regardless of stock status */}
        <MobileCustomerQuickAdd onCustomerAdded={fetchCustomers} />

        <MemberScanDialog
          open={memberScanOpen}
          onOpenChange={setMemberScanOpen}
          onSelect={setMember}
          amount={calculateFinalTotal()}
        />
        <MemberBenefitsDialog open={benefitsOpen} onOpenChange={setBenefitsOpen} memberId={member?.id} memberName={member?.name} points={member?.points || 0} onRedeemMore={() => {setBenefitsOpen(false);setRedeemOpen(true);}} onUse={b => {applyBenefit(b).catch(e => toast.error(e.message));}} />
        <LoyaltyRedeemDialog
          open={redeemOpen}
          onOpenChange={setRedeemOpen}
          memberId={member?.id}
          memberPoints={member?.points ?? 0}
          amount={calculateCartTotal()}
          onRedeemed={(r) => {
            setDiscountValue(0);
            setRedemption(r);
            setMember(m => (m ? { ...m, points: r.remaining_points } : m));
          }}
        />
        <Dialog open={pointsHistoryOpen} onOpenChange={setPointsHistoryOpen}>
          <DialogContent className="max-w-sm max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Riwayat Poin {member?.name || ''}</DialogTitle>
            </DialogHeader>
            <PointsHistoryList memberId={member?.id} limit={30} />
          </DialogContent>
        </Dialog>
      </div>
    </div>;
};
export default MobileSellerEnhanced;