import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useSearchParams } from 'react-router-dom';
import { useCustomerNavigation } from '@/hooks/useCustomerNavigation';
import { useSwipeBack } from '@/hooks/useSwipeBack';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { NativeBottomSheet } from '@/components/customer/NativeBottomSheet';
import { thumbImageUrl } from '@/lib/image-url';
import { artworkFor, formatRupiah, onArtError } from '@/lib/customer-art';
import { launchFlyToCart } from '@/lib/fly-to-cart';
import { isGuestBrowseView } from '@/lib/customer-entry';
import { readTableContext } from '@/lib/table-qr';
import { findNearestOutlet } from '@/lib/nearest-outlet';
import { isStoreOpen } from '@/lib/store-hours';
import { useCustomerAppConfig } from '@/hooks/useCustomerAppConfig';
import { StoreClosedSheet } from '@/components/customer/StoreClosedSheet';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ZegerLogo } from '@/components/ui/zeger-logo';
import { 
  Home, 
  Ticket, 
  ClipboardList, 
  User,
  MapPin,
  ShoppingCart,
  Star,
  Gift,
  Plus,
  Minus,
  Phone,
  Package
} from 'lucide-react';
import { CustomerOnboarding, ONBOARDING_KEY } from '@/components/customer/CustomerOnboarding';
import { cn } from '@/lib/utils';
import { CustomerAuth } from '@/components/customer/CustomerAuth';
import { CustomerHome } from '@/components/customer/CustomerHome';
import { CustomerLoyalty } from '@/components/customer/CustomerLoyalty';
import { CustomerPromoReward } from '@/components/customer/CustomerPromoReward';
import { CustomerVouchers } from '@/components/customer/CustomerVouchers';
import { CustomerOrders } from '@/components/customer/CustomerOrders';
import { CustomerProfile } from '@/components/customer/CustomerProfile';
import CustomerMap from '@/components/customer/CustomerMap';
import { CustomerMenu } from '@/components/customer/CustomerMenu';
import { CustomerCartNew } from '@/components/customer/CustomerCartNew';
import { CustomerProductDetail } from '@/components/customer/CustomerProductDetail';
import { BottomNavigation } from '@/components/customer/BottomNavigation';
import { CustomerOutletList } from '@/components/customer/CustomerOutletList';
import { CustomerStreetComingSoon } from '@/components/customer/CustomerStreetComingSoon';
import { OrderDetail } from '@/components/customer/OrderDetail';
import CustomerCheckout from '@/components/customer/CustomerCheckout';
import CustomerOrderSuccess from '@/components/customer/CustomerOrderSuccess';
import CustomerOrderWaiting from '@/components/customer/CustomerOrderWaiting';
import CustomerOrderTracking from '@/components/customer/CustomerOrderTracking';
import CustomerPickupTracking from '@/components/customer/CustomerPickupTracking';
import { orderTrackingView } from '@/lib/customer-order-flow';
import CustomerCourierTracking from '@/components/customer/CustomerCourierTracking';
import CustomerPaymentMethod from '@/components/customer/CustomerPaymentMethod';
import { CustomerSubscription } from '@/components/customer/CustomerSubscription';
import { CustomerReferral } from '@/components/customer/CustomerReferral';
import { CustomerCare } from '@/components/customer/CustomerCare';
import { CustomerNotifications } from '@/components/customer/CustomerNotifications';
import { useToast } from '@/hooks/use-toast';
import { cartSubtotal, cartItemCount, unitPrice } from '@/lib/customer-pricing';
import { loadCustomerMenu } from '@/lib/customer-menu-loader';
import { CustomerLocationNotice } from '@/components/customer/CustomerLocationNotice';

interface CustomerUser {
  id: string;
  name?: string;
  full_name?: string;
  email: string;
  phone: string;
  points: number;
  address: string;
  photo_url?: string;
  membership_level?: string;
}

interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  image_url: string;
  category: string;
  custom_options: any;
}

interface CartItem extends Product {
  quantity: number;
  customizations: any;
}

type View = 'home' | 'loyalty' | 'promo-reward' | 'vouchers' | 'orders' | 'profile' | 'map' | 'menu' | 'product-detail' | 'cart' | 'outlets' | 'checkout' | 'payment' | 'order-success' | 'waiting' | 'order-tracking' | 'courier-tracking' | 'pickup-tracking' | 'guest-success' | 'street' | 'subscription' | 'referral' | 'care' | 'notifications';

/** Screens that keep the floating bottom dock visible. */
const DOCK_VIEWS: View[] = ['home', 'vouchers', 'promo-reward', 'orders', 'profile', 'loyalty', 'map'];

function CustomerAppInner() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  
  // Authentication state
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [customerUser, setCustomerUser] = useState<CustomerUser | null>(null);
  
  // App state
  const tableCtx = useMemo(() => readTableContext(), []);
  const { view: activeView, setView: setActiveView, goBack, setOrderParams: setSearchParams } = useCustomerNavigation<View>(tableCtx ? 'menu' : 'home');
  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [productsError, setProductsError] = useState(false);
  const [menuRetry, setMenuRetry] = useState(0);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [guestSubmitting, setGuestSubmitting] = useState(false);
  const [guestReceipt, setGuestReceipt] = useState<{ order_id: string; table: string; total: number } | null>(null);
  const [guestRequestId, setGuestRequestId] = useState(() => crypto.randomUUID());
  const [activeOrdersCount, setActiveOrdersCount] = useState(0);
  
  // Outlet selection state
  const [selectedOutlet, setSelectedOutlet] = useState<{
    id: string;
    name: string;
    address: string;
    distance?: string;
  } | null>(tableCtx ? { id: tableCtx.branchId, name: tableCtx.branchName, address: tableCtx.branchAddress } : null);
  
  // Order success state
  const [lastOrderId, setLastOrderId] = useState<string>('');
  const [lastOrderNumber, setLastOrderNumber] = useState<string>('');
  const [lastOrderType, setLastOrderType] = useState<'outlet_pickup' | 'outlet_delivery'>('outlet_pickup');
  const [estimatedTime, setEstimatedTime] = useState<string>('15-30 menit');
  
  // Waiting state for rider requests
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null);
  const [pendingRider, setPendingRider] = useState<any>(null);
  
  // Track order state
  const [trackingOrderId, setTrackingOrderId] = useState<string | null>(null);
  const [trackingRider, setTrackingRider] = useState<any>(null);
  const [trackingCoordinates, setTrackingCoordinates] = useState<{
    lat: number;
    lng: number;
    address: string;
  } | null>(null);
  
  // Product detail state
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [addedSheet, setAddedSheet] = useState<{ product: Product; quantity: number; variantText: string } | null>(null);
  const shownUpsellSheetRef = React.useRef(false);
  useEffect(() => {
    if (cart.length === 0) shownUpsellSheetRef.current = false;
  }, [cart.length]);
  const [orderChannel, setOrderChannel] = useState<'branch' | 'street'>('branch');
  const [orderMode, setOrderMode] = useState<'pickup' | 'delivery'>('pickup');
  const appConfig = useCustomerAppConfig();
  const [storeClosed, setStoreClosed] = useState(false);
  
  // Pending order data for payment flow
  const [pendingOrderData, setPendingOrderData] = useState<any>(null);
  
  // Handle query params for order detail
  const tab = searchParams.get('tab');
  const orderId = searchParams.get('id');

  // Global tactile ripple effect on Customer App buttons
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const target = (e.target as HTMLElement | null)?.closest('.cx-app button') as HTMLElement | null;
      if (!target || (target as HTMLButtonElement).disabled) return;
      const rect = target.getBoundingClientRect();
      if (rect.width < 16 || rect.height < 16) return;
      const cs = window.getComputedStyle(target);
      if (cs.position === 'static') target.style.position = 'relative';
      if (cs.overflow === 'visible') target.style.overflow = 'hidden';
      const size = Math.max(rect.width, rect.height);
      const wave = document.createElement('span');
      wave.className = 'cx-ripple-wave';
      wave.style.width = `${size}px`;
      wave.style.height = `${size}px`;
      wave.style.left = `${e.clientX - rect.left}px`;
      wave.style.top = `${e.clientY - rect.top}px`;
      target.appendChild(wave);
      window.setTimeout(() => wave.remove(), 560);
    };
    document.addEventListener('pointerdown', onDown, { passive: true });
    return () => document.removeEventListener('pointerdown', onDown);
  }, []);

  // Native iOS/Android swipe-right-from-left-edge to go back on sub-screens
  const canSwipeBack = tab === 'order-detail' || !DOCK_VIEWS.includes(activeView);
  const swipeBack = useSwipeBack({
    enabled: canSwipeBack,
    onBack: () => {
      if (tab === 'order-detail') {
        setSearchParams({});
      } else {
        goBack('home');
      }
    },
  });



  // Check authentication and fetch customer profile
  useEffect(() => {
    if (user) {
      fetchCustomerProfile();
    } else {
      setIsAuthenticated(false);
      setLoading(false);
    }
  }, [user]);

  // Restore pending order from localStorage on mount
  useEffect(() => {
    if (!customerUser) return;

    const restorePendingOrder = async () => {
      const savedOrderId = localStorage.getItem('zeger-last-pending-order');
      if (!savedOrderId) return;

      try {
        const { data: orderData, error } = await supabase
          .from('customer_orders')
          .select(`
            *,
            rider:rider_profile_id (
              id,
              full_name,
              phone,
              photo_url
            )
          `)
          .eq('id', savedOrderId)
          .single();

        if (error) {
          localStorage.removeItem('zeger-last-pending-order');
          return;
        }

        if (orderData) {
          if (orderData.order_type === 'outlet_delivery' && ['pending','accepted','confirmed','preparing','ready','on_delivery','on_the_way'].includes(orderData.status)) {
            setTrackingOrderId(savedOrderId);
            setActiveView('courier-tracking');
          } else if (orderData.order_type === 'outlet_pickup' && ['pending','accepted','preparing','ready'].includes(orderData.status)) {
            setTrackingOrderId(savedOrderId);
            setActiveView('pickup-tracking');
          } else if (orderData.status === 'accepted' || orderData.status === 'on_the_way') {
            // Redirect to tracking
            setTrackingOrderId(savedOrderId);
            setTrackingRider(orderData.rider);
            setTrackingCoordinates({
              lat: orderData.latitude || 0,
              lng: orderData.longitude || 0,
              address: orderData.delivery_address || ''
            });
            setActiveView('order-tracking');
          } else if (orderData.status === 'pending') {
            // Redirect to waiting screen
            setPendingOrderId(savedOrderId);
            setPendingRider(orderData.rider);
            setActiveView('waiting');
          } else {
            // Order completed or cancelled, clear localStorage
            localStorage.removeItem('zeger-last-pending-order');
          }
        }
      } catch (error) {
        console.error('Error restoring pending order:', error);
        localStorage.removeItem('zeger-last-pending-order');
      }
    };

    restorePendingOrder();
  }, [customerUser]);

  // Reload after sign-in, selecting an outlet, and opening the menu.
  // Ignore stale requests when the customer changes branch or session.
  useEffect(() => {
    let cancelled = false;
    setProducts([]);
    setProductsLoading(true);
    setProductsError(false);
    loadCustomerMenu<Product>(tableCtx?.branchId || selectedOutlet?.id, (branchId) =>
      supabase.rpc('get_table_guest_menu', { _branch_id: branchId }),
    ).then((data) => {
      if (!cancelled) setProducts(data);
    }).catch((error) => {
      console.error('Error fetching customer menu:', error);
      if (!cancelled) setProductsError(true);
    }).finally(() => {
      if (!cancelled) setProductsLoading(false);
    });
    return () => { cancelled = true; };
  }, [tableCtx?.branchId, selectedOutlet?.id, user?.id, isAuthenticated, activeView === 'menu', menuRetry]);

  // Real-time subscription for active orders
  useEffect(() => {
    if (!customerUser?.id) return;

    const fetchActiveOrdersCount = async () => {
      const { count } = await supabase
        .from('customer_orders')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', customerUser.id)
        .in('status', ['pending', 'accepted', 'preparing', 'ready', 'on_the_way']);
      
      setActiveOrdersCount(count || 0);
    };

    fetchActiveOrdersCount();

    // Subscribe to order changes
    const channel = supabase
      .channel(`customer-active-${customerUser.id}-${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'customer_orders',
          filter: `user_id=eq.${customerUser.id}`
        },
        (payload) => {
          console.log('Order update:', payload);
          fetchActiveOrdersCount();
          
          // Show toast notifications for status changes
          if (payload.eventType === 'UPDATE') {
            const newStatus = (payload.new as any)?.status;
            const oldStatus = (payload.old as any)?.status;
            
            if (newStatus !== oldStatus) {
              // Play notification sound
              const audio = new Audio('/notification.mp3');
              audio.play().catch(err => console.log('Audio failed:', err));
              
              // Show toast based on status
              if (newStatus === 'accepted') {
                toast({
                  title: "✅ Pesanan Diterima!",
                  description: (payload.new as any).order_type === 'outlet_pickup' ? "Kasir telah menerima pesanan Anda" : "Pesanan Anda telah diterima",
                });
                
                // Auto-redirect to tracking if it's the last pending order
                const savedOrderId = localStorage.getItem('zeger-last-pending-order');
                if (savedOrderId === (payload.new as any).id) {
                  fetchOrderForTracking(savedOrderId);
                }
              } else if (newStatus === 'preparing' || newStatus === 'ready') {
                toast({ title: newStatus === 'ready' ? 'Pesanan siap!' : 'Pesanan diterima & sedang dibuat', description: newStatus === 'ready' ? 'Cek status pesanan untuk pengambilan.' : 'Barista sedang menyiapkan pesananmu.' });
              } else if (newStatus === 'on_the_way') {
                toast({
                  title: "🚗 Rider Dalam Perjalanan!",
                  description: "Pesanan Anda sedang diantar",
                });
              } else if (newStatus === 'delivered') {
                toast({
                  title: "🎉 Pesanan Tiba!",
                  description: "Selamat menikmati kopi Zeger!",
                });
              }
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [customerUser, toast]);

  // Subscribe to order status changes for auto-redirect to success screen
  useEffect(() => {
    if (!pendingOrderId) return;

    const channel = supabase
      .channel('order_status_subscription')
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'customer_orders',
        filter: `id=eq.${pendingOrderId}`
      }, async (payload) => {
        const newStatus = payload.new.status;
        
        if (newStatus === 'accepted') {
          console.log('✅ Order accepted! Redirecting to success screen...');
          
          // Fetch order details
          const { data: orderData } = await supabase
            .from('customer_orders')
            .select('*')
            .eq('id', pendingOrderId)
            .single();

          if (orderData) {
            // Set success screen data
            setLastOrderId(pendingOrderId);
            setLastOrderNumber(pendingOrderId.slice(0, 8).toUpperCase());
            setLastOrderType('outlet_delivery');
            setEstimatedTime('15-30 menit');
            
            // Navigate to success screen
            setActiveView('order-success');
            setPendingOrderId(null);
            setPendingRider(null);
          }
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [pendingOrderId]);

  const fetchOrderForTracking = async (orderId: string) => {
    try {
      const { data: orderData, error } = await supabase
        .from('customer_orders')
        .select('*')
        .eq('id', orderId)
        .single();

      if (error) {
        console.error('Error fetching order:', error);
        return;
      }

      if (orderData && orderTrackingView(orderData) === 'pickup-tracking') {
        setTrackingOrderId(orderId);
        setActiveView('pickup-tracking');
        return;
      }
      if (orderData && orderTrackingView(orderData) === 'courier-tracking') {
        setTrackingOrderId(orderId);
        setActiveView('courier-tracking');
        return;
      }
      if (orderData) {
        // Create rider object from order data
        const riderInfo = {
          id: orderData.rider_profile_id || '',
          full_name: 'Rider Zeger',
          phone: '-',
          photo_url: null,
          rating: 4.5
        };

        setTrackingOrderId(orderId);
        setTrackingRider(riderInfo);
        setTrackingCoordinates({
          lat: orderData.latitude || 0,
          lng: orderData.longitude || 0,
          address: orderData.delivery_address || ''
        });
        setActiveView('order-tracking');
      }
    } catch (error) {
      console.error('Error in fetchOrderForTracking:', error);
    }
  };

  const fetchCustomerProfile = async () => {
    if (!user?.id) return;
    try {
      const load = () => supabase.from('customer_users').select('*').eq('user_id', user?.id).maybeSingle();
      let { data, error }: any = await load();
      // PIN sign-ups create their member row right after sign-in; link and retry once.
      if ((!data || error) && user?.email?.endsWith('@member.zegercoffee.com')) {
        await supabase.rpc('ensure_pin_customer' as any, { _name: 'Member' });
        ({ data, error } = await load());
      }
      if (!error && !data) error = { code: 'PGRST116' };

      if (error && error.code === 'PGRST116') {
        // No profile exists, user needs to complete registration
        setIsAuthenticated(false);
      } else if (error) {
        throw error;
      } else {
        setCustomerUser(data);
        setIsAuthenticated(true);
      }
    } catch (error) {
      console.error('Error fetching customer profile:', error);
      toast({
        title: "Error",
        description: "Gagal memuat profil customer",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const addToCart = (product: Product, quantity: number = 1, customizations: any = {}) => {
    if ((product as any).sold_out) {
      toast({ title: 'Menu sedang habis', description: 'Menu ini habis di cabang yang dipilih. Coba cabang lain.', variant: 'destructive' });
      return;
    }
    console.log('🛒 Adding to cart:', {
      productId: product.id,
      name: product.name,
      basePrice: product.price,
      quantity,
      customizations
    });

    const cartKey = `${product.id}-${JSON.stringify(customizations)}`;
    const existingItem = cart.find(item => 
      `${item.id}-${JSON.stringify(item.customizations)}` === cartKey
    );

    if (existingItem) {
      setCart(cart.map(item =>
        `${item.id}-${JSON.stringify(item.customizations)}` === cartKey
          ? { ...item, quantity: item.quantity + quantity }
          : item
      ));
    } else {
      setCart([...cart, { ...product, quantity, customizations }]);
    }

    console.log('💰 Cart updated. New cart:', cart);

    toast({
      title: "Ditambahkan ke keranjang",
      description: `${product.name} berhasil ditambahkan`,
    });
    
    // Navigate back to menu
    const mods = Array.isArray(customizations?.modifiers)
      ? customizations.modifiers.map((m: any) => (typeof m === 'string' ? m : m?.name)).filter(Boolean)
      : [];
    const temp = customizations?.temperature === 'hot' ? 'Hot' : customizations?.temperature === 'cold' ? 'Iced' : '';
    const variantText = [temp, ...mods].filter(Boolean).join(' · ');

    setSelectedProduct(null);
    setActiveView('menu');
    // Show "Lengkapi Belanjamu" sheet ONLY ONCE on the first add; subsequent adds fly straight into cart!
    if (!shownUpsellSheetRef.current) {
      shownUpsellSheetRef.current = true;
      window.setTimeout(() => {
        setAddedSheet({ product, quantity, variantText });
      }, 820);
    }
  };

  /** Refills the cart from a past order so "Pesan lagi" is one tap. */
  const handleReorder = (items: { product_id: string; quantity: number; custom_options: any }[]) => {
    const next = [...cart];
    let added = 0;
    let missing = 0;

    items.forEach(({ product_id, quantity, custom_options }) => {
      const product = products.find(p => p.id === product_id);
      if (!product) { missing += 1; return; }
      const customizations = custom_options && typeof custom_options === 'object' ? custom_options : {};
      const key = `${product.id}-${JSON.stringify(customizations)}`;
      const existing = next.find(i => `${i.id}-${JSON.stringify(i.customizations)}` === key);
      if (existing) existing.quantity += quantity;
      else next.push({ ...product, quantity, customizations });
      added += 1;
    });

    if (!added) {
      toast({
        title: "Menu tidak tersedia",
        description: "Semua menu pesanan ini sedang tidak dijual.",
        variant: "destructive",
      });
      return;
    }

    setCart(next);
    setActiveView('cart');
    toast({
      title: "Keranjang terisi",
      description: missing > 0
        ? `${added} menu ditambahkan, ${missing} menu sudah tidak tersedia.`
        : `${added} menu dari pesanan sebelumnya ditambahkan.`,
    });
  };

  const updateCartQuantity = (productId: string, customizations: any, newQuantity: number) => {
    const cartKey = `${productId}-${JSON.stringify(customizations)}`;
    
    if (newQuantity <= 0) {
      setCart(cart.filter(item => 
        `${item.id}-${JSON.stringify(item.customizations)}` !== cartKey
      ));
      toast({
        title: "Item dihapus",
        description: "Item telah dihapus dari keranjang",
      });
    } else {
      setCart(cart.map(item =>
        `${item.id}-${JSON.stringify(item.customizations)}` === cartKey
          ? { ...item, quantity: newQuantity }
          : item
      ));
    }
  };

  const handleEditCartItem = (item: CartItem) => {
    const product = products.find(p => p.id === item.id);
    if (!product) return;
    
    setSelectedProduct(product);
    setActiveView('product-detail');
  };

  const handleDeleteCartItem = (item: CartItem) => {
    if (confirm(`Hapus ${item.name} dari keranjang?`)) {
      setCart(prevCart => 
        prevCart.filter(cartItem => 
          !(cartItem.id === item.id && 
            JSON.stringify(cartItem.customizations) === JSON.stringify(item.customizations))
        )
      );
      
      toast({
        title: "Item dihapus",
        description: `${item.name} telah dihapus dari keranjang`,
      });
    }
  };

  // Prices always come from the shared helper so menu, cart and checkout agree.
  const getTotalPrice = () => cartSubtotal(cart as any);

  const getTotalItems = () => cartItemCount(cart as any);

  const handleProceedToPayment = async (orderData: any) => {
    if (!isAuthenticated) {
      if (!tableCtx || guestSubmitting) return;
      setGuestSubmitting(true);
      try {
        const { data, error } = await supabase.rpc('submit_table_guest_order', {
          _branch_id: tableCtx.branchId, _table: tableCtx.table,
          _name: orderData.guestName, _phone: orderData.guestPhone,
          _items: cart.map(i => ({ id: i.id, quantity: i.quantity, customizations: i.customizations })),
          _request_id: guestRequestId,
        });
        if (error) throw error;
        setGuestReceipt(data as unknown as { order_id: string; table: string; total: number });
        setCart([]); setGuestRequestId(crypto.randomUUID()); setActiveView('guest-success');
      } catch (error: any) { toast({ title: 'Pesanan belum terkirim', description: error.message, variant: 'destructive' }); }
      finally { setGuestSubmitting(false); }
      return;
    }
    if (!customerUser) return;
    try {
      if (orderData.orderType === 'outlet_delivery' && !orderData.courier) {
        throw new Error('Pilih layanan kurir sebelum melanjutkan pembayaran');
      }
      console.log('🛒 Creating order with pending payment status...');
      
      // 1. Create order FIRST with status 'pending_payment'
      const { data: order, error: orderError } = await supabase
        .from('customer_orders')
        .insert({
          user_id: customerUser.id,
          outlet_id: orderData.outletId,
          order_type: orderData.orderType,
          delivery_address: orderData.deliveryAddress,
          latitude: orderData.deliveryLat,
          longitude: orderData.deliveryLng,
          payment_method: 'pending', // Will be updated after payment method selection
          total_price: orderData.totalPrice + (orderData.benefitDiscount || 0),
          delivery_fee: orderData.deliveryFee,
          ...(orderData.orderType === 'outlet_delivery' ? {
            courier_code: orderData.courier.courier_code,
            courier_service_code: orderData.courier.service_code,
            courier_name: orderData.courier.name,
          } : {}),
          discount_amount: orderData.discount,
          status: 'pending_payment',
          ...(tableCtx && orderData.outletId === tableCtx.branchId ? { table_number: tableCtx.table } : {}),
        })
        .select()
        .single();

      if (orderError) {
        console.error('❌ Order creation error:', orderError);
        throw orderError;
      }

      console.log('✅ Order created:', order.id);

      // 2. Insert order items — price stored per unit including size & toppings
      const orderItems = cart.map(item => ({
        order_id: order.id,
        product_id: item.id,
        quantity: item.quantity,
        price: unitPrice(item as any),
        custom_options: item.customizations
      }));

      const { error: itemsError } = await supabase
        .from('customer_order_items')
        .insert(orderItems);

      if (itemsError) {
        console.error('❌ Order items error:', itemsError);
        throw itemsError;
      }

      console.log('✅ Order items created');
      if (orderData.benefitCode) {
        const {data,error} = await supabase.functions.invoke('doku-payment',{body:{action:'apply_order_voucher',order_id:order.id,voucher_code:orderData.benefitCode}});
        if (error || data?.error) throw new Error(data?.error || 'Voucher belum dapat dipakai');
        orderData = {...orderData,totalPrice:data.total_price};
      }

      // 3. Save order data with order ID (also persist for full-page DOKU return)
      setPendingOrderData({
        ...orderData,
        orderId: order.id,
      });
      try {
        localStorage.setItem('doku_pending_order', JSON.stringify({
          orderId: order.id,
          orderType: orderData.orderType,
          pointsUsed: orderData.pointsUsed || 0,
          userVoucherId: orderData.userVoucherId || null,
        }));
      } catch { /* ignore */ }

      setActiveView('payment');
      
    } catch (error) {
      console.error('Error creating order:', error);
      toast({
        title: "Error",
        description: "Gagal membuat pesanan",
        variant: "destructive"
      });
    }
  };

  const handleConfirmOrder = async (paymentMethod?: string, invoiceUrl?: string) => {
    if (!pendingOrderData || !pendingOrderData.orderId) {
      console.error('❌ No pending order data or order ID');
      return;
    }
    
    if (!customerUser) return;
    try {
      console.log('✅ Payment confirmed, processing order:', pendingOrderData.orderId);

      // Manual proof submission is server-scoped; no client UPDATE policy is needed.
      // Online gateways already confirm payment server-side; never regress their status.
      if (paymentMethod === 'qris_manual') {
        const { error } = await supabase.rpc('submit_customer_qris_proof', { _order: pendingOrderData.orderId });
        if (error) throw error;
      } else {
        const { data: confirmed, error } = await supabase.from('customer_orders').select('status').eq('id', pendingOrderData.orderId).single();
        if (error || !confirmed || confirmed.status === 'pending_payment') throw new Error('Pembayaran belum terkonfirmasi');
      }

      // Courier booking is performed by the verified payment server, not browser state.

      // Update user points if used (via server-side SECURITY DEFINER RPC since direct client UPDATE on points is blocked)
      if (pendingOrderData.pointsUsed > 0) {
        const { data: newPointsBalance, error: pointsError } = await (supabase as any).rpc('consume_order_points', {
          _order_id: pendingOrderData.orderId,
          _points: pendingOrderData.pointsUsed,
        });
        if (pointsError) {
          console.error('Points deduction warning (order already paid):', pointsError);
        } else if (typeof newPointsBalance === 'number') {
          setCustomerUser(prev => prev ? { ...prev, points: newPointsBalance } : null);
        }
      }

      // Burn the voucher that was applied at checkout
      if (pendingOrderData.userVoucherId) {
        const { error: voucherError } = await supabase
          .from('customer_user_vouchers')
          .update({ is_used: true, used_at: new Date().toISOString() })
          .eq('id', pendingOrderData.userVoucherId);
        if (voucherError) console.error('Voucher update error:', voucherError);
      }

      // Clear cart and show success
      setCart([]);
      setLastOrderId(pendingOrderData.orderId);
      setLastOrderNumber(pendingOrderData.orderId.slice(0, 8).toUpperCase());
      setLastOrderType(pendingOrderData.orderType);
      setEstimatedTime(
        pendingOrderData.orderType === 'outlet_pickup' 
          ? '15-30 menit' 
          : '~45 menit'
      );
      
      setPendingOrderData(null);
      try { localStorage.removeItem('doku_pending_order'); } catch { /* ignore */ }
      localStorage.setItem('zeger-last-pending-order', pendingOrderData.orderId);
      setTrackingOrderId(pendingOrderData.orderId);
      setActiveView(pendingOrderData.orderType === 'outlet_pickup' ? 'pickup-tracking' : 'order-success');

      toast({
        title: paymentMethod === 'qris_manual' ? 'Bukti bayar terkirim' : '✅ Pembayaran Berhasil!',
        description: paymentMethod === 'qris_manual' ? 'Kasir akan memeriksa pembayaran lalu menerima pesanan Anda.' : 'Pesanan Anda sedang diproses',
      });

    } catch (error) {
      console.error('Error confirming order:', error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Gagal mengirim pesanan. Coba kirim bukti lagi.",
        variant: "destructive"
      });
    }
  };

  // Returning from full-page DOKU Checkout (?doku_order=<id>): verify payment & finalize order automatically
  useEffect(() => {
    if (!customerUser?.id) return;
    const params = new URLSearchParams(window.location.search);
    const dokuOrderId = params.get('doku_order');
    if (!dokuOrderId) return;

    let cancelled = false;
    let attempts = 0;
    const saved = (() => {
      try {
        const raw = JSON.parse(localStorage.getItem('doku_pending_order') || '{}');
        return raw?.orderId === dokuOrderId ? raw : null;
      } catch {
        return null;
      }
    })();

    const cleanUrl = () => {
      try {
        const u = new URL(window.location.href);
        u.searchParams.delete('doku_order');
        window.history.replaceState({}, '', u.pathname + u.search + u.hash);
      } catch { /* ignore */ }
    };

    const checkDokuReturn = async (): Promise<boolean> => {
      const { data } = await supabase.functions.invoke('doku-payment', {
        body: { action: 'status', order_id: dokuOrderId },
      });
      if (cancelled) return true;
      if (!data?.paid) return false;

      // Consume points if used
      if (saved?.pointsUsed > 0) {
        const { data: newPointsBalance } = await (supabase as any).rpc('consume_order_points', {
          _order_id: dokuOrderId,
          _points: saved.pointsUsed,
        });
        if (typeof newPointsBalance === 'number') {
          setCustomerUser(prev => prev ? { ...prev, points: newPointsBalance } : null);
        }
      }
      if (saved?.userVoucherId) {
        await supabase
          .from('customer_user_vouchers')
          .update({ is_used: true, used_at: new Date().toISOString() })
          .eq('id', saved.userVoucherId);
      }

      const orderType = saved?.orderType || 'outlet_pickup';
      setCart([]);
      setPendingOrderData(null);
      try { localStorage.removeItem('doku_pending_order'); } catch { /* ignore */ }
      setLastOrderId(dokuOrderId);
      setLastOrderNumber(dokuOrderId.slice(0, 8).toUpperCase());
      setLastOrderType(orderType);
      setEstimatedTime(orderType === 'outlet_pickup' ? '15-30 menit' : '~45 menit');
      localStorage.setItem('zeger-last-pending-order', dokuOrderId);
      setTrackingOrderId(dokuOrderId);
      setActiveView(orderType === 'outlet_pickup' ? 'pickup-tracking' : 'order-success');
      cleanUrl();
      toast({
        title: '✅ Pembayaran Berhasil!',
        description: 'Pesanan Anda sedang diproses',
      });
      return true;
    };

    const run = async () => {
      const ok = await checkDokuReturn();
      if (ok || cancelled) return;
      const timer = window.setInterval(async () => {
        attempts += 1;
        const paid = await checkDokuReturn();
        if (paid || attempts >= 8 || cancelled) {
          window.clearInterval(timer);
          if (!paid && !cancelled) {
            cleanUrl();
            setActiveView('orders');
          }
        }
      }, 2500);
    };
    void run();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerUser?.id]);

  if (loading) {
    return (
      <div className="cx-app min-h-screen flex items-center justify-center">
        <div className="text-center space-y-4 cx-pop-in">
          <ZegerLogo size="lg" />
          <div className="flex items-center justify-center gap-1.5">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="h-2 w-2 rounded-full bg-zeger animate-bounce"
                style={{ animationDelay: `${i * 140}ms` }}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated && !(tableCtx && isGuestBrowseView(activeView) && !tab)) {
    return <CustomerAuth onAuthSuccess={() => {
      setIsAuthenticated(true);
      fetchCustomerProfile();
    }} />;
  }

  return (
    <div className="cx-app min-h-screen relative overflow-x-hidden">
      {/* Native left-edge swipe-back indicator pill */}
      {swipeBack.dragX > 6 && (
        <div
          aria-hidden
          className="pointer-events-none fixed left-2 top-1/2 z-[70] -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-[#8A102E] to-[#4A0818] text-white shadow-xl"
          style={{
            transform: `translate3d(${Math.min(28, swipeBack.dragX * 0.3)}px, -50%, 0) scale(${0.75 + swipeBack.progress * 0.3})`,
            opacity: Math.min(1, swipeBack.progress * 1.3),
          }}
        >
          <ChevronLeft className="h-5 w-5" />
        </div>
      )}
      {/* Main Content with smooth native page transition & swipe-back transform */}
      <div
        key={tab === 'order-detail' ? `detail-${orderId}` : activeView}
        className={cn(activeView === 'home' && "pt-0", canSwipeBack && 'cx-page-enter')}
        style={
          swipeBack.dragX > 0
            ? { transform: `translate3d(${swipeBack.dragX * 0.45}px, 0, 0)`, transition: 'none' }
            : undefined
        }
      >
        {tab === 'order-detail' && orderId ? (
          <OrderDetail 
            orderId={orderId} 
            userRole="customer"
            onBack={() => {
              goBack('orders');
            }}
          />
        ) : (
          <>
            {activeView === 'home' && (
              <CustomerHome 
                customerUser={customerUser} 
                onNavigate={setActiveView}
                recentProducts={products.slice(0, 6)}
                onAddToCart={addToCart}
                onChooseChannel={async (ch, mode) => {
                  if (ch === 'wheels') { setActiveView('map'); return; }
                  if (!isStoreOpen(appConfig.order.open_time, appConfig.order.close_time)) { setStoreClosed(true); return; }
                  setOrderChannel(ch);
                  setOrderMode(mode);
                  const nearest = await findNearestOutlet(ch, mode).catch(() => null);
                  if (nearest) { setSelectedOutlet(nearest); setActiveView('menu'); }
                  else setActiveView('outlets');
                }}
              />
            )}
            {activeView === 'loyalty' && (
              <CustomerLoyalty
                customerUser={customerUser}
                onNavigate={(view) => setActiveView(view as View)}
                onBack={() => goBack('home')}
              />
            )}
            {activeView === 'promo-reward' && (
              <CustomerPromoReward 
                customerUser={customerUser}
                onNavigate={(view) => setActiveView(view as View)}
              />
            )}
            {activeView === 'vouchers' && <CustomerVouchers customerUser={customerUser} />}
            {activeView === 'subscription' && <CustomerSubscription customerUser={customerUser} onBack={() => goBack('home')} />}
            {activeView === 'referral' && <CustomerReferral customerUser={customerUser} onBack={() => goBack('home')} />}
            {activeView === 'care' && <CustomerCare onBack={() => goBack('home')} />}
            {activeView === 'notifications' && <CustomerNotifications customerUser={customerUser} onBack={() => goBack('home')} />}
            {activeView === 'orders' && (
              <CustomerOrders customerUser={customerUser} onReorder={handleReorder} />
            )}
            {activeView === 'profile' && (
              <CustomerProfile
                customerUser={customerUser}
                onUpdateProfile={() => fetchCustomerProfile()}
                onNavigate={(view) => setActiveView(view as View)}
              />
            )}
            {activeView === 'map' && (
              <div className="pb-28">
                <CustomerMap 
                  customerUser={customerUser}
                  onCallRider={(orderId, rider) => {
                    setPendingOrderId(orderId);
                    setPendingRider(rider);
                    localStorage.setItem('zeger-last-pending-order', orderId);
                    setActiveView('waiting');
                  }}
                />
              </div>
            )}
            {activeView === 'outlets' && (
              <CustomerOutletList 
                channel={orderChannel}
                orderMode={orderMode}
                onNavigate={(view: string) => setActiveView(view as View)}
                onSelectOutlet={(outlet: any) => {
                  setSelectedOutlet({
                    id: outlet.id,
                    name: outlet.name,
                    address: outlet.address,
                    distance: outlet.distance,
                  });
                  setActiveView('menu');
                }}
              />
            )}
            {activeView === 'street' && (
              <CustomerStreetComingSoon
                onNavigate={(view: string) => setActiveView(view as View)}
              />
            )}
            {tableCtx && ['menu', 'cart', 'checkout'].includes(activeView) && (
              <div className="sticky top-0 z-30 flex items-center justify-between gap-2 bg-zeger px-4 py-2 text-xs text-primary-foreground">
                <span className="font-semibold">Dine In · Meja {tableCtx.table}</span>
                <span className="truncate opacity-90">{tableCtx.branchName}</span>
              </div>
            )}
            {activeView === 'menu' && (
              <CustomerMenu 
                products={products}
                loading={productsLoading}
                loadError={productsError}
                onRetry={() => setMenuRetry((value) => value + 1)}
                onAddToCart={(product) => {
                  if ((product as any).sold_out) {
                    toast({ title: 'Menu sedang habis', description: 'Menu ini habis di cabang yang dipilih. Coba cabang lain.', variant: 'destructive' });
                    return;
                  }
                  setSelectedProduct(product);
                  setActiveView('product-detail');
                }}
                outletId={selectedOutlet?.id}
                outletName={selectedOutlet?.name}
                outletAddress={selectedOutlet?.address}
                outletDistance={selectedOutlet?.distance}
                onChangeOutlet={tableCtx ? undefined : () => setActiveView('outlets')}
                onBack={tableCtx ? undefined : () => goBack('home')}
                orderMode={orderMode}
                onOrderModeChange={tableCtx ? undefined : setOrderMode}
                dineInTable={tableCtx?.table}
                cartItemCount={getTotalItems()}
                onViewCart={() => setActiveView('cart')}
                cart={cart}
              />
            )}
            <StoreClosedSheet open={storeClosed} onClose={() => setStoreClosed(false)} openTime={appConfig.order.open_time} closeTime={appConfig.order.close_time} />
            {activeView === 'product-detail' && selectedProduct && (
              <CustomerProductDetail
                product={selectedProduct}
                orderType={orderMode === 'delivery' ? 'delivery' : 'take-away'}
                onBack={() => goBack('menu')}
                onAddToCart={addToCart}
                cartItemCount={getTotalItems()}
                onViewCart={() => {
                  setActiveView('cart');
                }}
              />
            )}
            {activeView === 'cart' && (
              <CustomerCartNew
                onBack={() => goBack('menu')}
                cart={cart}
                outletName={selectedOutlet?.name}
                outletAddress={selectedOutlet?.address}
                outletDistance={selectedOutlet?.distance}
                orderMode={orderMode === 'delivery' ? 'outlet_delivery' : 'outlet_pickup'}
                onOrderModeChange={(mode) => { if (!tableCtx) setOrderMode(mode === 'outlet_delivery' ? 'delivery' : 'pickup'); }}
                onUpdateQuantity={updateCartQuantity}
                onNavigate={(view: string) => {
                  if (view === 'checkout' && !selectedOutlet) {
                    setActiveView('outlets');
                    toast({
                      title: "Pilih Outlet",
                      description: "Silakan pilih outlet terlebih dahulu",
                    });
                  } else {
                    setActiveView(view as View);
                  }
                }}
                onChangeOutlet={() => setActiveView('outlets')}
                onAddMenu={() => setActiveView('menu')}
                onEditItem={handleEditCartItem}
                onDeleteItem={handleDeleteCartItem}
              />
            )}
            {activeView === 'checkout' && selectedOutlet && (customerUser || tableCtx) && (
              <CustomerCheckout
                cart={cart}
                outletId={selectedOutlet.id}
                outletName={selectedOutlet.name}
                outletAddress={selectedOutlet.address}
                outletDistance={selectedOutlet.distance}
                customerUser={customerUser || { id: '', points: 0 }}
                guestMode={!isAuthenticated}
                dineInTable={tableCtx?.table}
                submitting={guestSubmitting}
                onConfirm={handleProceedToPayment}
                onBack={() => goBack('cart')}
                onChangeOutlet={tableCtx ? undefined : () => setActiveView('outlets')}
                initialOrderType={orderMode === 'delivery' ? 'outlet_delivery' : 'outlet_pickup'}
                suggestions={products}
                onQuickAdd={(p: any) => addToCart(p, 1, {})}
                onAddMore={() => setActiveView('menu')}
                onOpenSubscription={() => setActiveView('subscription')}
              />
            )}
            {activeView === 'guest-success' && guestReceipt && (
              <main className="mx-auto max-w-md px-6 py-12 space-y-6 text-center">
                <ZegerLogo size="lg" />
                <h1 className="text-xl font-semibold">Pesanan terkirim</h1>
                <p className="text-sm text-muted-foreground">Meja {guestReceipt.table} · {selectedOutlet?.name}</p>
                <p className="text-sm">Kode pesanan {guestReceipt.order_id.slice(0, 8).toUpperCase()}</p>
                <p className="text-lg font-semibold">Rp{Number(guestReceipt.total || 0).toLocaleString('id-ID')}</p>
                <p className="text-sm text-muted-foreground">Belum dibayar · Selesaikan pembayaran di kasir.</p>
                <Button className="w-full" onClick={() => setActiveView('menu')}>Kembali ke menu</Button>
                <Button variant="outline" className="w-full" onClick={() => setActiveView('profile')}>Masuk untuk akses member</Button>
              </main>
            )}
            {activeView === 'payment' && pendingOrderData && pendingOrderData.orderId && (
              <CustomerPaymentMethod
                orderId={pendingOrderData.orderId}
                totalAmount={pendingOrderData.totalPrice}
                orderType={pendingOrderData.orderType}
                onBack={() => goBack('checkout')}
                onSuccess={handleConfirmOrder}
              />
            )}
            {activeView === 'order-success' && lastOrderId && (
              <CustomerOrderSuccess
                orderId={lastOrderId}
                orderNumber={lastOrderNumber}
                orderType={lastOrderType}
                outletName={selectedOutlet?.name}
                outletAddress={selectedOutlet?.address}
                estimatedTime={estimatedTime}
                onNavigate={(view: string, id?: string) => {
                  if (view === 'order-tracking' && id) {
                    fetchOrderForTracking(id);
                  } else if (id) {
                    setSearchParams({ tab: 'order-detail', id });
                  } else {
                    setActiveView(view as View);
                  }
                }}
              />
            )}
            {activeView === 'waiting' && pendingOrderId && pendingRider && (
              <CustomerOrderWaiting
                orderId={pendingOrderId}
                rider={pendingRider}
                onAccepted={() => {
                  setActiveView('orders');
                  setPendingOrderId(null);
                  setPendingRider(null);
                  toast({
                    title: "✅ Rider Menerima!",
                    description: "Cek tab Pesanan untuk tracking",
                  });
                }}
                onRejected={(reason) => {
                  setActiveView('map');
                  setPendingOrderId(null);
                  setPendingRider(null);
                  toast({
                    title: "❌ Rider Menolak",
                    description: reason,
                    variant: "destructive"
                  });
                }}
                onCancel={async () => {
                  if (pendingOrderId) {
                    await supabase
                      .from('customer_orders')
                      .update({ status: 'cancelled' })
                      .eq('id', pendingOrderId);
                  }
                  setActiveView('map');
                  setPendingOrderId(null);
                  setPendingRider(null);
                  toast({
                    title: "Dibatalkan",
                    description: "Permintaan dibatalkan",
                  });
                }}
              />
            )}
            {activeView === 'pickup-tracking' && trackingOrderId && <CustomerPickupTracking orderId={trackingOrderId} onBack={() => goBack('orders')} />}
            {activeView === 'courier-tracking' && trackingOrderId && (
              <CustomerCourierTracking
                orderId={trackingOrderId}
                onBack={() => goBack('orders')}
                onCompleted={() => {
                  toast({ title: "Pesanan Selesai!", description: "Terima kasih telah menggunakan Zeger" });
                  setActiveView('orders'); setTrackingOrderId(null);
                }}
              />
            )}
            {activeView === 'order-tracking' && trackingOrderId && trackingCoordinates && (
              <CustomerOrderTracking
                orderId={trackingOrderId}
                rider={trackingRider || { id: '', full_name: 'Rider', phone: '-' }}
                customerLat={trackingCoordinates.lat}
                customerLng={trackingCoordinates.lng}
                deliveryAddress={trackingCoordinates.address}
                onBack={() => goBack('orders')}
                onCompleted={() => {
                  toast({
                    title: "Pesanan Selesai!",
                    description: "Terima kasih telah menggunakan Zeger",
                  });
                  setActiveView('orders');
                  setTrackingOrderId(null);
                  setTrackingRider(null);
                  setTrackingCoordinates(null);
                  localStorage.removeItem('zeger-last-pending-order');
                }}
              />
            )}
          </>
        )}
      </div>

      {/* Card-Stack Bottom Sheet "Lengkapi Belanjamu" after adding a menu item (Fore Coffee benchmark) */}
      <NativeBottomSheet
        open={Boolean(addedSheet)}
        onClose={() => setAddedSheet(null)}
        title="Lengkapi Belanjamu"
        expandable={false}
      >
        {addedSheet && (() => {
          const inCartIds = new Set(cart.map((c) => c.id));
          const upsells = products
            .filter((p) => !(p as any).sold_out && p.id !== addedSheet.product.id && !inCartIds.has(p.id))
            .slice(0, 5);
          return (
            <div className="space-y-4">
              {/* Added item summary card */}
              <div className="flex items-center gap-3 rounded-[22px] border border-[hsl(var(--cx-line))] bg-white p-3 shadow-sm">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-[#FDF1F3]">
                  <img
                    src={thumbImageUrl(addedSheet.product.image_url, 180) || artworkFor(addedSheet.product)}
                    onError={onArtError(artworkFor(addedSheet.product))}
                    alt={addedSheet.product.name}
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-extrabold text-[#2B0A12] line-clamp-1">{addedSheet.product.name}</p>
                  {addedSheet.variantText && (
                    <p className="mt-0.5 text-xs text-muted-foreground truncate">{addedSheet.variantText}</p>
                  )}
                  <p className="mt-1 text-xs font-bold text-emerald-600">Ditambahkan ke keranjang!</p>
                </div>
                <span className="cx-num flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#6E0D25]/25 text-xs font-extrabold text-[#4A0818]">
                  {addedSheet.quantity}
                </span>
              </div>

              {/* Upsell recommendations */}
              {upsells.length > 0 && (
                <div className="rounded-[22px] bg-[#FDF5F6] p-3.5 space-y-2.5">
                  <p className="text-xs font-extrabold text-[#3D0614]">Lebih cocok dinikmati bareng ini</p>
                  <div className="flex gap-2.5 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {upsells.map((u) => (
                      <div
                        key={u.id}
                        className="flex w-[225px] shrink-0 items-center gap-2.5 rounded-2xl bg-white p-2.5 shadow-sm border border-[hsl(var(--cx-line))]/60"
                      >
                        <img
                          src={thumbImageUrl(u.image_url, 140) || artworkFor(u)}
                          onError={onArtError(artworkFor(u))}
                          alt={u.name}
                          className="h-12 w-12 shrink-0 rounded-xl bg-[#FDF1F3] object-contain"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-[#2B0A12] line-clamp-1">+ {u.name}</p>
                          <p className="cx-num mt-0.5 text-xs font-extrabold text-[#6E0D25]">{formatRupiah(u.price)}</p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            launchFlyToCart({
                              imageUrl: thumbImageUrl(u.image_url, 140) || artworkFor(u),
                              fromEl: e.currentTarget,
                            });
                            addToCart(u, 1, {});
                          }}
                          aria-label={`Tambah ${u.name}`}
                          className="cx-btn cx-btn-primary flex h-8 w-8 shrink-0 items-center justify-center"
                        >
                          <Plus className="h-4 w-4" strokeWidth={2.6} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Action buttons */}
              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setAddedSheet(null);
                    setActiveView('cart');
                  }}
                  className="cx-btn cx-btn-primary w-full py-3.5 text-sm font-extrabold"
                >
                  Cek Keranjang ({getTotalItems()} item · {formatRupiah(cartSubtotal(cart))})
                </button>
                <button
                  type="button"
                  onClick={() => setAddedSheet(null)}
                  className="cx-btn cx-btn-ghost w-full py-3.5 text-sm font-extrabold"
                >
                  Lanjut Belanja
                </button>
              </div>
            </div>
          );
        })()}
      </NativeBottomSheet>

      {/* Full-width Floating "Cek Keranjang [1] Rp 40.000 >" Bar (Reference Image #2) */}
      {cart.length > 0 &&
        !addedSheet &&
        tab !== 'order-detail' &&
        !['product-detail', 'cart', 'checkout', 'payment', 'order-success', 'guest-success', 'waiting', 'order-tracking', 'courier-tracking', 'pickup-tracking'].includes(activeView) && (
          <div
            className={cn(
              'fixed inset-x-0 z-50 px-4 pointer-events-none transition-all duration-300',
              DOCK_VIEWS.includes(activeView)
                ? 'bottom-[calc(env(safe-area-inset-bottom)+90px)]'
                : 'bottom-[calc(env(safe-area-inset-bottom)+18px)]'
            )}
          >
            <button
              key={getTotalItems()}
              data-cart-target
              onClick={() => setActiveView('cart')}
              aria-label={`Cek Keranjang (${getTotalItems()} item)`}
              className="pointer-events-auto cx-morph-pop mx-auto flex h-14 w-full max-w-md items-center justify-between gap-3 rounded-full bg-gradient-to-r from-[#8A102E] via-[#6E0D25] to-[#4A0818] px-5 text-white shadow-[0_16px_34px_-10px_rgba(62,5,21,0.65)] ring-2 ring-white/25 transition-transform active:scale-[0.98]"
            >
              <span className="flex items-center gap-2.5">
                <span className="text-sm font-extrabold tracking-tight">Cek Keranjang</span>
                <span className="cx-num flex h-6 min-w-6 items-center justify-center rounded-full bg-[#FFE2C8] px-1.5 text-xs font-extrabold text-[#4A0818] shadow-sm">
                  {getTotalItems() > 99 ? '99+' : getTotalItems()}
                </span>
              </span>
              <span className="flex items-center gap-2.5">
                <span className="cx-num text-sm font-extrabold">{formatRupiah(cartSubtotal(cart))}</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white/80">
                  <ChevronRight className="h-4 w-4" strokeWidth={2.6} />
                </span>
              </span>
            </button>
          </div>
        )}

      {/* Bottom Navigation — only on the main tabs, never over a sticky checkout bar */}
      {DOCK_VIEWS.includes(activeView) && tab !== 'order-detail' && (
        <BottomNavigation
          activeView={activeView}
          activeOrdersCount={activeOrdersCount}
          onNavigate={(view) => setActiveView(view as View)}
        />
      )}
    </div>
  );
}
export default function CustomerApp() {
  const [showIntro, setShowIntro] = useState(() => {
    try { return !readTableContext() && !localStorage.getItem(ONBOARDING_KEY); } catch { return false; }
  });
  return <><CustomerLocationNotice />{showIntro ? <CustomerOnboarding onDone={() => setShowIntro(false)} /> : <CustomerAppInner />}</>;
}
