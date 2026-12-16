import RiderSalesAnalytics from '@/components/mobile/RiderSalesAnalytics';
import React, { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { 
  Package, Clock, DollarSign, TrendingUp,
  MapPin, Users, Activity, Navigation, RefreshCw, Phone, BarChart3, Volume2, CalendarIcon,
  Smartphone as PhoneIcon, Map as MapIcon,
} from "lucide-react";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { useNavigate } from "react-router-dom";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { MobileIncomingOrder } from './MobileIncomingOrder';
import { unlockAudio, playAlertBeep, ensureUnlockListeners } from '@/lib/audio';
import { TargetProgressCard } from './TargetProgressCard';
import { VESPA_SVG } from '@/components/customer/LiveRiderMap';
import { appOrderNumber } from '@/lib/order-reference';
import { useOrderReference } from '@/hooks/useOrderReference';

interface DashboardStats {
  totalStock: number;
  todaySales: number;
  todayTransactions: number;
  activeCustomers: number;
}

interface RiderProfile {
  id: string;
  full_name: string;
}

const MobileRiderDashboard = () => {
  const { user, userProfile } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState({
    totalStock: 0,
    todaySales: 0,
    todayTransactions: 0,
    activeCustomers: 0
  });
  const [chartData, setChartData] = useState<{date: string, sales: number}[]>([]);
  const [topProducts, setTopProducts] = useState<{name: string, quantity: number}[]>([]);
  const [loading, setLoading] = useState(true);
  const profileIdRef = useRef<string | null>(null);
  const gpsErrorShownRef = useRef(false);
  const [hasActiveShift, setHasActiveShift] = useState(false);
  const [pendingOrdersCount, setPendingOrdersCount] = useState(0);
  const [gpsStatus, setGpsStatus] = useState<'active' | 'inactive' | 'error'>('inactive');
  const [lastGpsUpdate, setLastGpsUpdate] = useState<Date | null>(null);
  const locationIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const [pendingOrders, setPendingOrders] = useState<any[]>([]);
  const [showOrderDialog, setShowOrderDialog] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [queue, setQueue] = useState<any[]>([]);
  const loadQueue = async () => {
    const { data: prof } = await supabase.from('profiles').select('id').eq('user_id', user?.id).single();
    if (!prof) return;
    const { data } = await supabase.from('customer_orders')
      .select('*, customer_users!customer_orders_user_id_fkey(name, phone), customer_order_items(id, product_id, quantity, price, products(name, code))')
      .eq('rider_profile_id', prof.id).eq('order_type', 'on_the_wheels')
      .in('status', ['pending', 'accepted', 'in_progress', 'arrived']);
    const sorted = (data || []).sort((a: any, b: any) => new Date(a.scheduled_at || a.created_at).getTime() - new Date(b.scheduled_at || b.created_at).getTime());
    const { data: done } = await supabase.from('customer_orders')
      .select('*, customer_users!customer_orders_user_id_fkey(name, phone), customer_order_items(id, product_id, quantity, price, products(name, code))')
      .eq('rider_profile_id', prof.id).eq('order_type', 'on_the_wheels')
      .in('status', ['delivered', 'completed', 'cancelled', 'rejected'])
      .order('updated_at', { ascending: false }).limit(30);
    const all = [...sorted, ...(done || [])];
    const { data: refs } = await supabase.rpc('order_transaction_references', { _orders: all.map(o => o.id) });
    const numbers = new Map((refs || []).map(r => [r.order_id, r.transaction_number]));
    const withReference = (o: any) => ({ ...o, _ref: numbers.get(o.id) || appOrderNumber(o) });
    setQueue(sorted.map(withReference));
    setQueueHistory((done || []).map(withReference));
  };
  const [queueHistory, setQueueHistory] = useState<any[]>([]);
  const [queueTab, setQueueTab] = useState<'active' | 'history'>('active');
  const [riderProfile, setRiderProfile] = useState<RiderProfile | null>(
    userProfile?.id ? { id: userProfile.id, full_name: (userProfile as any).full_name || "" } : null
  );
  const [currentOrder, setCurrentOrder] = useState<any>(null);
  const currentReference = useOrderReference(currentOrder?.id);
  const [riderLocation, setRiderLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [showSoundBanner, setShowSoundBanner] = useState(false);
  
  // Stock Card State
  const [stockCardFilter, setStockCardFilter] = useState<'today' | 'yesterday' | 'week' | 'month' | 'custom'>('today');
  const [customStockDateFrom, setCustomStockDateFrom] = useState<Date | undefined>(undefined);
  const [customStockDateTo, setCustomStockDateTo] = useState<Date | undefined>(undefined);
  const [stockCardData, setStockCardData] = useState<any[]>([]);
  const [stockCardStats, setStockCardStats] = useState({
    stockIn: 0,
    totalSales: 0,
    totalTransactions: 0,
    totalProductsSold: 0,
    avgTransaction: 0,
    remainingStock: 0
  });

  const fetchRiderProfile = async () => {
    try {
      const { data } = await supabase
        .from('profiles')
        .select('id, full_name')
        .eq('user_id', user?.id)
        .single();
      
      if (data) {
        setRiderProfile(data);
      }
    } catch (error) {
      console.error('Error fetching rider profile:', error);
    }
  };

  useEffect(() => {
    if (!user) {
      return () => {}; // ✅ Always return cleanup, even if empty
    }

    // Check if sound needs to be enabled
    if (window.AudioContext && !localStorage.getItem('zeger-sound-enabled')) {
      setShowSoundBanner(true);
    }
    
    // Ensure unlock listeners are set
    ensureUnlockListeners();

    fetchRiderProfile();
    fetchDashboardData();
    checkActiveShift();
    startLocationTracking();
    fetchPendingOrders();
    
    // Subscribe to pending orders
    const channel = supabase
      .channel('pending_orders_count')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'customer_orders'
        },
        () => {
          fetchPendingOrders();
        }
      )
      .subscribe();

    // Phase 2: Subscribe to incoming customer orders (new orders assigned to this rider)
    const fetchProfile = async () => {
      const { data: profile } = await supabase
        .from('profiles')
        .select('id')
        .eq('user_id', user?.id)
        .single();
      
      if (profile) {
        console.log('🔍 Subscribing to orders for rider_profile_id:', profile.id);
        
        const ordersChannel = supabase
          .channel('incoming_customer_orders')
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'customer_orders',
              filter: `rider_profile_id=eq.${profile.id}`
            },
            async (payload) => {
              console.log('📦 Raw order received:', payload.new);
              
              // Fetch complete order with relations
              const { data: fullOrder, error } = await supabase
                .from('customer_orders')
                .select(`
                  *,
                  customer_users!customer_orders_user_id_fkey(name, phone),
                  customer_order_items(
                    id,
                    product_id,
                    quantity,
                    price,
                    products(name, code)
                  )
                `)
                .eq('id', payload.new.id)
                .single();

              if (error) {
                console.error('❌ Error fetching full order:', error);
                toast.error('Gagal memuat detail pesanan');
                return;
              }

              console.log('✅ Full order data:', fullOrder);

              // Show notification
              toast.success('Pesanan Baru Masuk!', {
                description: `Order dari ${fullOrder.customer_users.name}`,
                duration: 10000,
              });

              // Play notification sound & vibrate
              playAlertBeep({ times: 5, freq: 1200, durationMs: 600, volume: 0.9, intervalMs: 800 });

              // Set order and show popup
              setCurrentOrder(fullOrder);
              setShowOrderDialog(true);
              
              // Refresh pending orders count
              fetchPendingOrders();
            }
          )
          .subscribe();
      }
    };

    fetchProfile();

    return () => {
      stopLocationTracking();
      supabase.removeChannel(channel);
    };
  }, [user]);

  // Silent GPS permission check on mount (no duplicate position requests)
  useEffect(() => {
    if (!navigator.geolocation) { setGpsStatus('error'); return; }
    (navigator as any).permissions?.query({ name: 'geolocation' as PermissionName })
      .then((r: PermissionStatus) => { if (r.state === 'denied') setGpsStatus('error'); })
      .catch(() => {});
  }, []);

  const startLocationTracking = () => {
    if (!navigator.geolocation) {
      console.log('Geolocation not supported');
      setGpsStatus('error');
      toast.error('GPS tidak didukung di perangkat ini');
      return;
    }

    setGpsStatus('inactive');

    // Initial location update
    updateLocation();

    // Watch position for real-time updates
    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        updateLocationToServer(position.coords);
        setGpsStatus('active');
        setLastGpsUpdate(new Date());
      },
      (error) => {
        console.error('Error watching position:', error);
        if (error.code === error.PERMISSION_DENIED) setGpsStatus('error');
        
        let errorMessage = 'Gagal mengakses GPS';
        switch (error.code) {
          case error.PERMISSION_DENIED:
            errorMessage = 'Izin GPS ditolak. Aktifkan di pengaturan.';
            break;
          case error.POSITION_UNAVAILABLE:
            errorMessage = 'Lokasi tidak tersedia.';
            break;
          case error.TIMEOUT:
            errorMessage = 'GPS timeout.';
            break;
        }
        if (error.code === error.PERMISSION_DENIED && !gpsErrorShownRef.current) {
          gpsErrorShownRef.current = true;
          toast.error(errorMessage);
        }
      },
      {
        enableHighAccuracy: false,
        maximumAge: 30000,
        timeout: 20000
      }
    );

    // Periodic update every 30 seconds
    locationIntervalRef.current = setInterval(() => {
      updateLocation();
    }, 30000);
  };

  const stopLocationTracking = () => {
    if (locationIntervalRef.current) {
      clearInterval(locationIntervalRef.current);
    }
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }
  };

  const updateLocation = () => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        updateLocationToServer(position.coords);
      },
      (error) => {
        console.error('Error getting location:', error);
      },
      {
        enableHighAccuracy: false,
        timeout: 20000,
        maximumAge: 30000
      }
    );
  };

  const updateLocationToServer = async (coords: GeolocationCoordinates) => {
    try {
      let profile: { id: string } | null = profileIdRef.current ? { id: profileIdRef.current } : null;
      if (!profile) {
        const { data } = await supabase.from('profiles').select('id').eq('user_id', user?.id).single();
        profile = data;
        if (data?.id) profileIdRef.current = data.id;
      }

      if (!profile) return;

      const { error } = await supabase.functions.invoke('update-rider-location-live', {
        body: {
          rider_profile_id: profile.id,
          lat: coords.latitude,
          lng: coords.longitude,
          accuracy: coords.accuracy,
          heading: coords.heading,
          speed: coords.speed
        }
      });

      if (error) {
        console.error('Error updating location:', error);
        setGpsStatus('error');
      } else {
        setGpsStatus('active');
        setLastGpsUpdate(new Date());
      }
    } catch (error) {
      console.error('Error in updateLocationToServer:', error);
      setGpsStatus('error');
    }
  };

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      // Reuse profile id from login session (no extra round-trip)
      const cachedId = userProfile?.id || profileIdRef.current;
      const { data: profile, error: profileError } = cachedId
        ? { data: { id: cachedId }, error: null as any }
        : await supabase.from('profiles').select('id').eq('user_id', user?.id).single();

      if (profileError) {
        console.error('Error fetching profile:', profileError);
        toast.error('Gagal memuat data profil.');
        return;
      }

      const riderId = profile?.id;

      if (riderId) profileIdRef.current = riderId;
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      const [invRes, salesRes, weekRes] = await Promise.all([
        supabase.from('inventory').select('stock_quantity').eq('rider_id', riderId),
        supabase.from('transactions').select('final_amount, transaction_date')
          .eq('rider_id', riderId).eq('is_voided', false)
          .gte('transaction_date', `${today}T00:00:00+07:00`)
          .lte('transaction_date', `${today}T23:59:59+07:00`),
        supabase.from('transactions').select('id, final_amount, transaction_date')
          .eq('rider_id', riderId).eq('is_voided', false)
          .gte('transaction_date', thirtyDaysAgo.toISOString())
          .order('transaction_date', { ascending: true }),
      ]);
      const { data: inventoryData, error: inventoryError } = invRes;
      const { data: salesData, error: salesError } = salesRes;
      const { data: weekData } = weekRes;
      if (inventoryError) console.error('Error fetching inventory:', inventoryError);
      if (salesError) console.error('Error fetching sales:', salesError);

      const totalStock = inventoryData?.reduce((sum, item) => sum + (item.stock_quantity || 0), 0) || 0;

      const todaySales = salesData?.reduce((sum, order) => sum + (Number(order.final_amount) || 0), 0) || 0;
      const todayTransactions = salesData?.length || 0;

      // Group by date for chart
      const chartDataMap: Record<string, number> = {};
      weekData?.forEach(tx => {
        const date = new Date(tx.transaction_date).toLocaleDateString('id-ID', { month: 'short', day: 'numeric' });
        chartDataMap[date] = (chartDataMap[date] || 0) + Number(tx.final_amount);
      });
      setChartData(Object.entries(chartDataMap).map(([date, sales]) => ({ date, sales })));

      // Fetch top products via join (avoids huge id lists that fail on long URLs)
      if ((weekData?.length || 0) > 0) {
        const ids = (weekData || []).map((t: any) => t.id);
        const topProductsData: any[] = [];
        for (let i = 0; i < ids.length; i += 150) {
          const { data } = await supabase
            .from('transaction_items')
            .select('quantity, products(name)')
            .in('transaction_id', ids.slice(i, i + 150));
          if (data) topProductsData.push(...data);
        }

        // Aggregate top products
        const productMap: Record<string, number> = {};
        topProductsData?.forEach((item: any) => {
          const name = item.products?.name || 'Unknown';
          productMap[name] = (productMap[name] || 0) + item.quantity;
        });
        const sortedProducts = Object.entries(productMap)
          .map(([name, quantity]) => ({ name, quantity }))
          .sort((a, b) => b.quantity - a.quantity)
          .slice(0, 5);
        setTopProducts(sortedProducts);
      }

      // TODO: Implement active customers logic
      const activeCustomers = 5;

      setStats({
        totalStock,
        todaySales,
        todayTransactions,
        activeCustomers
      });
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      toast.error('Gagal memuat data dashboard.');
    } finally {
      setLoading(false);
    }
  };

  const fetchPendingOrders = async () => {
    try {
      const { data: profile } = await supabase
        .from('profiles')
        .select('id')
        .eq('user_id', user?.id)
        .single();

      if (!profile) return;

      console.log('🔍 Fetching pending orders count for rider_profile_id:', profile.id);
      
      const { count, error } = await supabase
        .from('customer_orders')
        .select('id', { count: 'exact', head: true })
        .eq('rider_profile_id', profile.id)
        .eq('status', 'pending');
      
      console.log('📊 Pending orders count:', count);

      if (error) {
        console.error('Error fetching pending orders:', error);
        return;
      }

      setPendingOrdersCount(count || 0);
    } catch (error) {
      console.error('Error in fetchPendingOrders:', error);
    }
  };

  const checkActiveShift = async () => {
    try {
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

      const { data: profile } = await supabase
        .from('profiles')
        .select('id')
        .eq('user_id', user?.id)
        .single();

      if (!profile) return;

      const { data: shifts, error: shiftsError } = await supabase
        .from('shift_management')
        .select('*')
        .eq('rider_id', profile.id)
        .eq('shift_date', today)
        .eq('status', 'active')
        .is('shift_end_time', null);

      if (shiftsError) {
        console.error('Error fetching shifts:', shiftsError);
        toast.error('Failed to check active shift.');
        return;
      }

      setHasActiveShift(shifts && shifts.length > 0);
    } catch (error) {
      console.error('Error checking active shift:', error);
      toast.error('Failed to check active shift.');
    }
  };

  const handleShiftStart = async () => {
    try {
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

      const { data: profile } = await supabase
        .from('profiles')
        .select('id, branch_id')
        .eq('user_id', user?.id)
        .single();

      if (!profile) return;

      const { error } = await supabase
        .from('shift_management')
        .insert([
          {
            rider_id: profile.id,
            branch_id: profile.branch_id!,
            shift_date: today,
            shift_start_time: new Date().toISOString(),
            status: 'active'
          }
        ]);

      if (error) {
        console.error('Error starting shift:', error);
        toast.error('Failed to start shift.');
        return;
      }

      setHasActiveShift(true);
      toast.success('Shift started successfully!');
    } catch (error) {
      console.error('Error starting shift:', error);
      toast.error('Failed to start shift.');
    }
  };

  const handleShiftEnd = async () => {
    try {
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

      const { data: profile } = await supabase
        .from('profiles')
        .select('id')
        .eq('user_id', user?.id)
        .single();

      if (!profile) return;

      const { error } = await supabase
        .from('shift_management')
        .update({
          status: 'completed',
          shift_end_time: new Date().toISOString()
        })
        .eq('rider_id', profile.id)
        .eq('shift_date', today)
        .eq('status', 'active');

      if (error) {
        console.error('Error ending shift:', error);
        toast.error('Failed to end shift.');
        return;
      }

      setHasActiveShift(false);
      toast.success('Shift ended successfully!');
    } catch (error) {
      console.error('Error ending shift:', error);
      toast.error('Failed to end shift.');
    }
  };

  const playEnhancedNotification = () => {
    try {
      // Create audio context
      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      
      // Play 3 beeps
      for (let i = 0; i < 3; i++) {
        setTimeout(() => {
          const oscillator = audioContext.createOscillator();
          const gainNode = audioContext.createGain();
          
          oscillator.connect(gainNode);
          gainNode.connect(audioContext.destination);
          
          oscillator.frequency.value = 800;
          oscillator.type = 'sine';
          gainNode.gain.value = 0.5;
          
          oscillator.start(audioContext.currentTime);
          oscillator.stop(audioContext.currentTime + 0.5);
        }, i * 700);
      }
      
      // Enhanced vibration pattern
      if (navigator.vibrate) {
        navigator.vibrate([500, 200, 500, 200, 500, 200, 500]);
      }
    } catch (error) {
      console.log('Error playing notification:', error);
    }
  };

  const openGoogleMapsDirection = (lat: number, lng: number) => {
    // Detect platform
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const isAndroid = /Android/.test(navigator.userAgent);

    let mapsUrl = '';

    if (isIOS) {
      // Try Google Maps app first, fallback to Apple Maps
      mapsUrl = `comgooglemaps://?daddr=${lat},${lng}&directionsmode=driving`;
      
      // Fallback to Apple Maps
      setTimeout(() => {
        window.location.href = `maps://maps.apple.com/?daddr=${lat},${lng}`;
      }, 500);
    } else if (isAndroid) {
      // Android Google Maps
      mapsUrl = `google.navigation:q=${lat},${lng}&mode=d`;
    } else {
      // Web fallback
      mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
    }

    console.log('🗺️ Opening Google Maps:', mapsUrl);
    window.location.href = mapsUrl;
  };


  const getGpsStatusColor = () => {
    switch (gpsStatus) {
      case 'active': return 'text-green-500';
      case 'inactive': return 'text-yellow-500';
      case 'error': return 'text-red-500';
    }
  };

  const getGpsStatusIcon = () => {
    switch (gpsStatus) {
      case 'active': return '🟢';
      case 'inactive': return '🟡';
      case 'error': return '🔴';
    }
  };

  const formatLastUpdate = () => {
    if (!lastGpsUpdate) return 'Belum tersedia';
    const now = new Date();
    const diff = Math.floor((now.getTime() - lastGpsUpdate.getTime()) / 1000);
    
    if (diff < 60) return `${diff} detik lalu`;
    if (diff < 3600) return `${Math.floor(diff / 60)} menit lalu`;
    return lastGpsUpdate.toLocaleTimeString('id-ID');
  };

  const handleManualGpsUpdate = () => {
    toast.info('Memperbarui lokasi GPS...');
    updateLocation();
  };

  // Stock Card Helper Functions
  const getStockCardDateRange = () => {
    const today = new Date();
    const formatDate = (date: Date) => format(date, 'yyyy-MM-dd');

    switch (stockCardFilter) {
      case 'today':
        return { start: formatDate(today), end: formatDate(today) };
      case 'yesterday':
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);
        return { start: formatDate(yesterday), end: formatDate(yesterday) };
      case 'week':
        const weekStart = new Date(today);
        weekStart.setDate(weekStart.getDate() - 7);
        return { start: formatDate(weekStart), end: formatDate(today) };
      case 'month':
        const monthStart = new Date(today);
        monthStart.setDate(monthStart.getDate() - 30);
        return { start: formatDate(monthStart), end: formatDate(today) };
      case 'custom':
        if (customStockDateFrom && customStockDateTo) {
          return { start: formatDate(customStockDateFrom), end: formatDate(customStockDateTo) };
        }
        return { start: formatDate(today), end: formatDate(today) };
      default:
        return { start: formatDate(today), end: formatDate(today) };
    }
  };

  const fetchStockCardData = async () => {
    if (!riderProfile?.id) return;

    const { start, end } = getStockCardDateRange();

    try {
      // Fetch stock movements (stock in) - only CONFIRMED/received stock
      // Stock is only valid after rider confirms ("Terima Stok")
      // selling_date = DATE(actual_delivery_date) = date rider confirmed
      const { data: stockIn, error: stockInError } = await supabase
        .from('stock_movements')
        .select(`
          actual_delivery_date,
          quantity,
          movement_type,
          product_id,
          status,
          products(name, cost_price)
        `)
        .eq('rider_id', riderProfile.id)
        .in('movement_type', ['transfer', 'in', 'adjustment'])
        .eq('status', 'received')
        .not('actual_delivery_date', 'is', null)
        .gte('actual_delivery_date', `${start}T00:00:00+07:00`)
        .lte('actual_delivery_date', `${end}T23:59:59+07:00`);

      if (stockInError) throw stockInError;

      // Fetch transactions (stock sold)
      // Fetch transactions first (indexed on rider_id), then their items by id.
      // Joining transaction_items -> transactions!inner timed out on large data.
      const { data: txRows, error: transError } = await supabase
        .from('transactions')
        .select('id, created_at, final_amount')
        .eq('rider_id', riderProfile.id)
        .eq('is_voided', false)
        .gte('created_at', `${start}T00:00:00+07:00`)
        .lte('created_at', `${end}T23:59:59+07:00`)
        .limit(5000);

      if (transError) throw transError;

      const txMap = new Map((txRows || []).map((t: any) => [t.id, t]));
      const txIdList = Array.from(txMap.keys());
      const transactions: any[] = [];
      for (let i = 0; i < txIdList.length; i += 150) {
        const { data: items, error: itemErr } = await supabase
          .from('transaction_items')
          .select('transaction_id, quantity, product_id, products(name, cost_price)')
          .in('transaction_id', txIdList.slice(i, i + 150));
        if (itemErr) throw itemErr;
        (items || []).forEach((it: any) => transactions.push({ ...it, transactions: txMap.get(it.transaction_id) }));
      }

      // Fetch current inventory
      const { data: inventory, error: invError } = await supabase
        .from('inventory')
        .select('product_id, stock_quantity, products(name, cost_price)')
        .eq('rider_id', riderProfile.id);

      if (invError) throw invError;

      // Fetch stock returns - use actual_delivery_date as anchor
      const { data: stockReturns, error: returnError } = await supabase
        .from('stock_movements')
        .select(`
          quantity,
          product_id,
          actual_delivery_date,
          products(name, cost_price)
        `)
        .eq('rider_id', riderProfile.id)
        .in('movement_type', ['return', 'out'])
        .gte('actual_delivery_date', `${start}T00:00:00+07:00`)
        .lte('actual_delivery_date', `${end}T23:59:59+07:00`);

      if (returnError) throw returnError;

      // Process data by product
      const productMap = new Map<string, any>();

      // Process stock in
      let totalStockIn = 0;
      stockIn?.forEach((item: any) => {
        const productId = item.product_id;
        const productName = item.products?.name || 'Unknown';

        if (!productMap.has(productId)) {
          productMap.set(productId, {
            product_name: productName,
            stock_in: 0,
            stock_sold: 0,
            remaining_stock: 0,
            stock_returned: 0,
            stock_value: 0
          });
        }

        const existing = productMap.get(productId)!;
        existing.stock_in += item.quantity;
        totalStockIn += item.quantity;
        productMap.set(productId, existing);
      });

      // Process stock sold & calculate sales
      let totalSales = 0;
      let totalTransactions = 0;
      let totalProductsSold = 0;
      const transactionIds = new Set();

      transactions?.forEach((item: any) => {
        const productId = item.product_id;
        const productName = item.products?.name || 'Unknown';

        if (!productMap.has(productId)) {
          productMap.set(productId, {
            product_name: productName,
            stock_in: 0,
            stock_sold: 0,
            remaining_stock: 0,
            stock_returned: 0,
            stock_value: 0
          });
        }

        const existing = productMap.get(productId)!;
        existing.stock_sold += item.quantity;
        totalProductsSold += item.quantity;
        productMap.set(productId, existing);

        // Count unique transactions
        const txId = item.transaction_id;
        if (!transactionIds.has(txId)) {
          transactionIds.add(txId);
          totalTransactions++;
          totalSales += item.transactions.final_amount || 0;
        }
      });

      // Process stock returned
      stockReturns?.forEach((item: any) => {
        const productId = item.product_id;
        const productName = item.products?.name || 'Unknown';

        if (!productMap.has(productId)) {
          productMap.set(productId, {
            product_name: productName,
            stock_in: 0,
            stock_sold: 0,
            remaining_stock: 0,
            stock_returned: 0,
            stock_value: 0
          });
        }

        const existing = productMap.get(productId)!;
        existing.stock_returned += item.quantity;
        productMap.set(productId, existing);
      });

      // Calculate remaining stock and value
      let totalRemainingStock = 0;
      productMap.forEach((item, productId) => {
        // Get cost price from inventory
        const invItem = inventory?.find((inv: any) => inv.product_id === productId);
        const costPrice = invItem?.products?.cost_price || 0;

        // Calculate remaining stock = stock_in - stock_sold
        item.remaining_stock = item.stock_in - item.stock_sold;
        
        // Calculate stock value = remaining_stock * cost_price
        item.stock_value = item.remaining_stock * costPrice;
        totalRemainingStock += item.remaining_stock;
      });

      const stockCardArray = Array.from(productMap.values())
        .filter(item => item.stock_in > 0 || item.stock_sold > 0 || item.remaining_stock > 0 || item.stock_returned > 0)
        .sort((a, b) => a.product_name.localeCompare(b.product_name));

      setStockCardData(stockCardArray);

      // Calculate stats
      const avgTransaction = totalTransactions > 0 ? totalSales / totalTransactions : 0;
      setStockCardStats({
        stockIn: totalStockIn,
        totalSales,
        totalTransactions,
        totalProductsSold,
        avgTransaction,
        remainingStock: totalRemainingStock
      });

    } catch (error: any) {
      console.error('Error fetching stock card:', error);
      toast.error('Gagal memuat stock card');
    }
  };

  // Fetch stock card when filter changes
  useEffect(() => {
    if (riderProfile?.id) {
      fetchStockCardData();
    }
  }, [riderProfile, stockCardFilter, customStockDateFrom, customStockDateTo]);

  // Subscribe to pending orders
  useEffect(() => {
    if (!riderProfile?.id) {
      return () => {}; // ✅ Always return cleanup, even if empty
    }
    
    const fetchPendingOrdersWithDetails = async () => {
      console.log('🔍 Fetching pending orders for rider_profile_id:', riderProfile.id);
      
      const { data } = await supabase
        .from('customer_orders')
        .select(`
          *,
          customer_users!customer_orders_user_id_fkey(
            name,
            phone,
            address,
            photo_url
          ),
          customer_order_items(
            id,
            product_id,
            quantity,
            price,
            products(name, code)
          )
        `)
        .eq('rider_profile_id', riderProfile.id)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });
      
      console.log('📦 Fetched pending orders:', data?.length || 0);
      
      if (data && data.length > 0) {
        // Show first order in dialog
        setCurrentOrder(data[0]);
        setShowOrderDialog(true);
        
        // Play notification sound
        try {
          const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
          const oscillator = audioContext.createOscillator();
          const gainNode = audioContext.createGain();
          
          oscillator.connect(gainNode);
          gainNode.connect(audioContext.destination);
          
          oscillator.frequency.value = 800;
          oscillator.type = 'sine';
          gainNode.gain.value = 0.3;
          
          oscillator.start(audioContext.currentTime);
          oscillator.stop(audioContext.currentTime + 0.3);
          
          if (navigator.vibrate) {
            navigator.vibrate([500, 200, 500, 200, 500]);
          }
        } catch (error) {
          console.log('Sound play error:', error);
        }
        
        // Show toast
        toast.info(`Pesanan baru dari ${data[0].customer_users.name}!`, {
          duration: 5000
        });
      }
    };
    
    fetchPendingOrdersWithDetails();
    
    // Subscribe to new pending orders
    const channel = supabase
      .channel('rider_pending_orders')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'customer_orders',
          filter: `rider_profile_id=eq.${riderProfile.id}`
        },
        (payload) => {
          console.log('🔔 INSERT event received in rider_pending_orders channel:', payload);
          fetchPendingOrdersWithDetails();
        }
      )
      .subscribe();
      
    return () => {
      supabase.removeChannel(channel);
    };
  }, [riderProfile]);

  const handleAcceptOrder = async (orderId: string) => {
    if (!riderProfile) return;
    
    try {
      console.log('✅ Accepting order:', orderId);
      
      const { data, error } = await supabase.functions.invoke('rider-respond-order', {
        body: {
          order_id: orderId,
          rider_profile_id: riderProfile.id,
          action: 'accept'
        }
      });
      
      if (error) throw error;

      toast.success('Pesanan Diterima!', {
        description: 'Pesanan telah dikonfirmasi ke customer'
      });

      // Keep dialog open and show new buttons
      // DO NOT close dialog, DO NOT set currentOrder to null
      // DO NOT auto-redirect to Google Maps

      // Refresh pending orders
      fetchPendingOrders();
    } catch (err: any) {
      console.error('❌ Error accepting order:', err);
      toast.error('Gagal menerima pesanan: ' + (err.message || 'Unknown error'));
    }
  };

  const handleRejectOrder = async (orderId: string, reason: string) => {
    if (!riderProfile) return;
    
    try {
      const { error } = await supabase.functions.invoke('rider-respond-order', {
        body: {
          order_id: orderId,
          rider_profile_id: riderProfile.id,
          action: 'reject',
          rejection_reason: reason
        }
      });
      
      if (error) throw error;
      
      toast.info('Pesanan ditolak');
      setShowOrderDialog(false);
      setCurrentOrder(null);
      fetchPendingOrders();
    } catch (err: any) {
      console.error('Error rejecting order:', err);
      toast.error(err.message || 'Gagal menolak pesanan');
    }
  };

  return (
    <div className="container mx-auto p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium border ${
          gpsStatus === 'active' ? 'bg-primary/10 text-primary border-primary/20'
          : gpsStatus === 'error' ? 'bg-destructive/10 text-destructive border-destructive/20'
          : 'bg-muted text-muted-foreground border-border'}`}>
          <span className={`h-2 w-2 rounded-full ${gpsStatus === 'active' ? 'bg-primary' : gpsStatus === 'error' ? 'bg-destructive' : 'bg-muted-foreground animate-pulse'}`} />
          {gpsStatus === 'active' ? 'GPS Terhubung' : gpsStatus === 'error' ? 'GPS Nonaktif' : 'Mencari Sinyal GPS...'}
          {gpsStatus === 'error' && (
            <button type="button" className="ml-1 underline" onClick={() => { gpsErrorShownRef.current = false; stopLocationTracking(); startLocationTracking(); }}>Aktifkan</button>
          )}
        </div>
        <div className="flex items-center gap-2">
          {loading && <span className="text-xs text-muted-foreground animate-pulse">Memuat data...</span>}
          <button type="button" onClick={() => { unlockAudio(); fetchPendingOrders(); loadQueue(); setQueueOpen(true); }}
            className="relative inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-xs font-bold text-primary-foreground shadow-md">
            <PhoneIcon className={`h-3.5 w-3.5 ${pendingOrdersCount > 0 ? 'animate-pulse' : ''}`} />
            Zeger App
            {pendingOrdersCount > 0 && <span className="ml-0.5 rounded-full bg-white px-1.5 text-[10px] text-[#EA2831]">{pendingOrdersCount}</span>}
          </button>
        </div>
      </div>
      <Dialog open={queueOpen} onOpenChange={setQueueOpen}>
        <DialogContent className="max-h-[88vh] overflow-y-auto rounded-[28px] border-border/60 bg-background/95 p-4 backdrop-blur-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-extrabold"><PhoneIcon className="h-5 w-5 text-primary" />Pesanan Zeger App</DialogTitle>
            <DialogDescription>Ketuk pesanan untuk proses & bayar (open bill).</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
            {([['active', `Pesanan aktif (${queue.length})`], ['history', 'Riwayat pesanan']] as const).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setQueueTab(k)}
                className={`rounded-full py-2 text-xs font-bold transition ${queueTab === k ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground'}`}>{l}</button>
            ))}
          </div>
          {(() => {
            const list = queueTab === 'active' ? queue : queueHistory;
            if (list.length === 0) return <p className="py-8 text-center text-sm text-muted-foreground">{queueTab === 'active' ? 'Belum ada pesanan aktif.' : 'Belum ada riwayat pesanan.'}</p>;
            const stLabel: Record<string, string> = { pending: 'Menunggu konfirmasi', accepted: 'Aktif · Diterima', in_progress: 'Aktif · Menuju lokasi', arrived: 'Aktif · Sudah sampai', delivered: 'Selesai', completed: 'Selesai', cancelled: 'Dibatalkan', rejected: 'Ditolak' };
            return (
              <div className="space-y-3">
                {list.map((o: any) => {
                  const d = new Date(o.scheduled_at || o.created_at);
                  const tgl = d.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', year: 'numeric' });
                  const jam = d.toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' });
                  const active = queueTab === 'active';
                  const closedBad = ['cancelled', 'rejected'].includes(o.status);
                  return (
                    <div key={o.id} className="rounded-3xl border border-border/60 bg-card p-4 shadow-sm">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-semibold text-muted-foreground">Order {o._ref || appOrderNumber(o)}</p>
                          <p className="text-base font-extrabold leading-tight">{o.customer_users?.name || 'Customer'}</p>
                          <p className="text-xs text-muted-foreground">{tgl} · {jam}{o.scheduled_at ? ' · Terjadwal' : ''}</p>
                        </div>
                        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${active ? 'bg-primary/10 text-primary' : closedBad ? 'bg-destructive/10 text-destructive' : 'bg-secondary text-secondary-foreground'}`}>{stLabel[o.status] || o.status}</span>
                      </div>
                      <ul className="mt-3 space-y-1 rounded-2xl bg-muted/60 p-3 text-xs">
                        {(o.customer_order_items || []).map((i: any) => <li key={i.id} className="flex justify-between"><span>{i.quantity}x {i.products?.name}</span><span className="text-muted-foreground">Rp {(Number(i.price || 0) * i.quantity).toLocaleString('id-ID')}</span></li>)}
                      </ul>
                      <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">{o.delivery_address || 'Lokasi di peta'}</p>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <p className="text-base font-extrabold">Rp {Number(o.total_price || 0).toLocaleString('id-ID')}</p>
                        <div className="flex items-center gap-2">
                          {active && (
                            <button type="button" aria-label="Buka peta"
                              onClick={() => o.latitude && o.longitude ? openGoogleMapsDirection(o.latitude, o.longitude) : toast.error('Koordinat lokasi tidak tersedia')}
                              className="grid h-10 w-10 place-items-center rounded-full border border-border bg-background text-primary shadow-sm"><MapIcon className="h-5 w-5" /></button>
                          )}
                          {active && (
                            <button type="button" onClick={() => { setQueueOpen(false); setCurrentOrder(o); setShowOrderDialog(o.status === 'pending'); }}
                              className="h-10 rounded-full bg-primary px-4 text-xs font-bold text-primary-foreground shadow-md">Proses</button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>
      {/* Sound Enable Banner */}
      {showSoundBanner && (
        <div className="bg-yellow-100 border-l-4 border-yellow-500 text-yellow-700 p-4" role="alert">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <Volume2 className="h-5 w-5 mr-2" />
              <p className="font-bold">Aktifkan Suara untuk Notifikasi Order</p>
            </div>
            <Button
              size="sm"
              onClick={() => {
                unlockAudio();
                setShowSoundBanner(false);
                localStorage.setItem('zeger-sound-enabled', 'true');
              }}
            >
              Aktifkan
            </Button>
          </div>
        </div>
      )}

      {/* Rider greeting (Customer-app style) */}
      <div className="cx-card cx-rise flex items-center gap-3 rounded-3xl p-4">
        <div className="cx-float-slow shrink-0" aria-hidden dangerouslySetInnerHTML={{ __html: VESPA_SVG(true) }} />
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">Semangat jualan hari ini,</p>
          <h2 className="truncate text-lg font-bold">{(userProfile as any)?.full_name || 'Rider Zeger'}</h2>
        </div>
        <span className={cn('rounded-full px-3 py-1 text-[11px] font-bold', gpsStatus === 'active' ? 'bg-zeger-soft text-zeger' : 'bg-muted text-muted-foreground')}>
          {gpsStatus === 'active' ? 'GPS aktif' : 'GPS mati'}
        </span>
      </div>

      {/* Target Progress Card */}
      <TargetProgressCard 
        currentSales={stockCardStats.totalSales}
        filterPeriod={stockCardFilter}
        startDate={customStockDateFrom ? format(customStockDateFrom, 'yyyy-MM-dd') : undefined}
        endDate={customStockDateTo ? format(customStockDateTo, 'yyyy-MM-dd') : undefined}
      />

      {/* GPS Status Card */}
      <Card className="rounded-3xl border-border/60 bg-card shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Navigation className={cn("h-5 w-5", getGpsStatusColor())} />
              <div>
                <CardTitle className="text-lg">Status GPS</CardTitle>
                <p className="text-xs text-muted-foreground mt-1">
                  {getGpsStatusIcon()} {gpsStatus === 'active' ? 'Aktif' : gpsStatus === 'inactive' ? 'Tidak Aktif' : 'Error'}
                </p>
              </div>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={handleManualGpsUpdate}
              className="h-8"
            >
              <RefreshCw className="h-3 w-3" />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground">
            Update terakhir: {formatLastUpdate()}
          </p>
        </CardContent>
      </Card>

      {/* Filter Section */}
      <Card className="p-4 rounded-3xl border-border/60 shadow-sm">
        <div className="space-y-3">
          <Label>Filter Periode</Label>
          <Select value={stockCardFilter} onValueChange={(value: any) => setStockCardFilter(value)}>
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

          {stockCardFilter === 'custom' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label className="text-xs">Dari</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" className="w-full justify-start text-left font-normal">
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {customStockDateFrom ? format(customStockDateFrom, 'dd/MM/yy') : 'Pilih'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar mode="single" selected={customStockDateFrom} onSelect={setCustomStockDateFrom} />
                  </PopoverContent>
                </Popover>
              </div>
              <div className="space-y-2">
                <Label className="text-xs">Sampai</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" className="w-full justify-start text-left font-normal">
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {customStockDateTo ? format(customStockDateTo, 'dd/MM/yy') : 'Pilih'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar mode="single" selected={customStockDateTo} onSelect={setCustomStockDateTo} />
                  </PopoverContent>
                </Popover>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* 6 Summary Cards */}
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4 rounded-3xl border-border/60 bg-card shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs text-muted-foreground mb-1">Stock Masuk</p>
              <h3 className="text-2xl font-bold">{stockCardStats.stockIn}</h3>
            </div>
            <div className="h-10 w-10 rounded-full bg-blue-500 flex items-center justify-center">
              <TrendingUp className="h-5 w-5 text-white" />
            </div>
          </div>
        </Card>

        <Card className="p-4 rounded-3xl border-border/60 bg-card shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs text-muted-foreground mb-1">Total Penjualan</p>
              <h3 className="text-lg font-bold">Rp {(stockCardStats.totalSales / 1000).toFixed(0)}k</h3>
            </div>
            <div className="h-10 w-10 rounded-full bg-green-500 flex items-center justify-center">
              <DollarSign className="h-5 w-5 text-white" />
            </div>
          </div>
        </Card>

        <Card className="p-4 rounded-3xl border-border/60 bg-card shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs text-muted-foreground mb-1">Total Transaksi</p>
              <h3 className="text-2xl font-bold">{stockCardStats.totalTransactions}</h3>
            </div>
            <div className="h-10 w-10 rounded-full bg-purple-500 flex items-center justify-center">
              <Activity className="h-5 w-5 text-white" />
            </div>
          </div>
        </Card>

        <Card className="p-4 rounded-3xl border-border/60 bg-card shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs text-muted-foreground mb-1">Produk Terjual</p>
              <h3 className="text-2xl font-bold">{stockCardStats.totalProductsSold}</h3>
            </div>
            <div className="h-10 w-10 rounded-full bg-orange-500 flex items-center justify-center">
              <Package className="h-5 w-5 text-white" />
            </div>
          </div>
        </Card>

        <Card className="p-4 rounded-3xl border-border/60 bg-card shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs text-muted-foreground mb-1">Rata2 Transaksi</p>
              <h3 className="text-lg font-bold">Rp {(stockCardStats.avgTransaction / 1000).toFixed(0)}k</h3>
            </div>
            <div className="h-10 w-10 rounded-full bg-pink-500 flex items-center justify-center">
              <BarChart3 className="h-5 w-5 text-white" />
            </div>
          </div>
        </Card>

        <Card className="p-4 rounded-3xl border-border/60 bg-card shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs text-muted-foreground mb-1">Sisa Stock</p>
              <h3 className="text-2xl font-bold">{stockCardStats.remainingStock}</h3>
            </div>
            <div className="h-10 w-10 rounded-full bg-cyan-500 flex items-center justify-center">
              <Package className="h-5 w-5 text-white" />
            </div>
          </div>
        </Card>
      </div>

      <RiderSalesAnalytics title="Ringkasan Penjualan" />

      {/* Sales Chart - 30 Days */}
      {chartData.length > 0 && (
        <Card className="rounded-3xl border-border/60 shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingUp className="h-4 w-4" />
              Grafik Penjualan (30 Hari)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={180}>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" style={{ fontSize: '10px' }} />
                <YAxis style={{ fontSize: '10px' }} />
                <Tooltip formatter={(value) => `Rp ${Number(value).toLocaleString('id-ID')}`} />
                <Line type="monotone" dataKey="sales" stroke="#ef4444" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* Riwayat Stock Card Table */}
      <Card className="p-4 rounded-3xl border-border/60 shadow-sm">
        <h3 className="font-semibold mb-3 text-sm">Riwayat Stock Card</h3>
        <div className="rounded-md border overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">No</TableHead>
                <TableHead className="text-xs">Nama Menu</TableHead>
                <TableHead className="text-xs text-right">Masuk</TableHead>
                <TableHead className="text-xs text-right">Terjual</TableHead>
                <TableHead className="text-xs text-right">Sisa</TableHead>
                <TableHead className="text-xs text-right">Kembali</TableHead>
                <TableHead className="text-xs text-right">Nilai</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stockCardData.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-xs text-muted-foreground py-4">
                    Tidak ada data
                  </TableCell>
                </TableRow>
              ) : (
                <>
                  {stockCardData.map((item, index) => (
                    <TableRow key={index}>
                      <TableCell className="text-xs">{index + 1}</TableCell>
                      <TableCell className="text-xs font-medium">{item.product_name}</TableCell>
                      <TableCell className="text-xs text-right">{item.stock_in}</TableCell>
                      <TableCell className="text-xs text-right">{item.stock_sold}</TableCell>
                      <TableCell className="text-xs text-right">{item.remaining_stock}</TableCell>
                      <TableCell className="text-xs text-right">{item.stock_returned}</TableCell>
                      <TableCell className="text-xs text-right">
                        {(item.stock_value / 1000).toFixed(0)}k
                      </TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="bg-muted/50 font-semibold border-t-2">
                    <TableCell className="text-xs" colSpan={2}>Total</TableCell>
                    <TableCell className="text-xs text-right">{stockCardData.reduce((s, i) => s + i.stock_in, 0)}</TableCell>
                    <TableCell className="text-xs text-right">{stockCardData.reduce((s, i) => s + i.stock_sold, 0)}</TableCell>
                    <TableCell className="text-xs text-right">{stockCardData.reduce((s, i) => s + i.remaining_stock, 0)}</TableCell>
                    <TableCell className="text-xs text-right">{stockCardData.reduce((s, i) => s + i.stock_returned, 0)}</TableCell>
                    <TableCell className="text-xs text-right">
                      {(stockCardData.reduce((s, i) => s + i.stock_value, 0) / 1000).toFixed(0)}k
                    </TableCell>
                  </TableRow>
                </>
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* Top Products */}
      {topProducts.length > 0 && (
        <Card className="rounded-3xl border-border/60 shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BarChart3 className="h-4 w-4" />
              Produk Terlaris
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {topProducts.map((product, index) => (
                <div key={index} className="flex items-center justify-between p-2 bg-muted rounded-lg">
                  <span className="text-xs font-medium">{product.name}</span>
                  <span className="text-xs text-muted-foreground">{product.quantity} pcs</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}


      {/* Incoming Order Dialog using MobileIncomingOrder component */}
      <MobileIncomingOrder
        order={currentOrder}
        isOpen={showOrderDialog}
        onClose={() => {
          setShowOrderDialog(false);
          // Don't set currentOrder to null if order is accepted
        }}
        onAccept={handleAcceptOrder}
        onReject={handleRejectOrder}
        riderLocation={riderLocation}
      />

      {/* Action buttons after order is accepted */}
      {currentOrder && !showOrderDialog && (
        <div className="fixed bottom-3 left-3 right-3 z-50 space-y-3 rounded-[28px] border border-border/60 bg-background/85 p-4 shadow-[0_20px_50px_-15px_hsl(var(--foreground)/0.45)] backdrop-blur-2xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">Order {currentReference || appOrderNumber(currentOrder)} · {currentOrder.customer_users?.name || 'Customer'}</span>
            <button type="button" className="text-xs font-bold text-primary" onClick={() => setCurrentOrder(null)}>Tutup</button>
          </div>
          
          <Button
            size="lg"
            variant="outline"
            className="w-full rounded-2xl h-12"
            onClick={() => {
              if (currentOrder && currentOrder.latitude && currentOrder.longitude) {
                openGoogleMapsDirection(currentOrder.latitude, currentOrder.longitude);
              } else {
                toast.error('Koordinat lokasi tidak tersedia');
              }
            }}
          >
            <MapPin className="h-5 w-5 mr-2" />
            Lihat Peta
          </Button>
          
          {(currentOrder as any).status === 'arrived' && (
            <WheelsOpenBill orderId={currentOrder.id} riderId={userProfile?.id} onDone={() => { setCurrentOrder(null); fetchDashboardData(); fetchPendingOrders(); }} />
          )}
          {(currentOrder as any).status !== 'arrived' && (() => {
            const st = (currentOrder as any).status as string;
            const next = st === 'arrived'
              ? { status: 'delivered', label: '✅ Pesanan Diserahkan', note: 'Pesanan diserahkan ke customer' }
              : st === 'in_progress'
                ? { status: 'arrived', label: '📍 Sudah Sampai Lokasi', note: 'Rider telah sampai' }
                : { status: 'in_progress', label: '🛵 Mulai Antar', note: 'Rider menuju lokasi customer' };
            return (
              <Button
                size="lg"
                className="w-full bg-[#EA2831] hover:bg-red-700 text-white"
                onClick={async () => {
                  const { error: updateError } = await supabase
                    .from('customer_orders')
                    .update({ status: next.status, updated_at: new Date().toISOString(), ...(next.status === 'in_progress' && riderLocation && currentOrder.latitude ? (() => {
                      const R = 6371, toR = (d: number) => d * Math.PI / 180;
                      const dLat = toR(currentOrder.latitude - riderLocation.lat), dLng = toR(currentOrder.longitude - riderLocation.lng);
                      const a = Math.sin(dLat / 2) ** 2 + Math.cos(toR(riderLocation.lat)) * Math.cos(toR(currentOrder.latitude)) * Math.sin(dLng / 2) ** 2;
                      const km = 2 * R * Math.asin(Math.sqrt(a)) * 1.3;
                      const mins = Math.max(3, Math.round(km / 20 * 60) + 2);
                      return { estimated_arrival: new Date(Date.now() + mins * 60000).toISOString() };
                    })() : {}) } as any)
                    .eq('id', currentOrder.id);
                  if (updateError) { toast.error('Gagal update status pesanan'); return; }
                  await supabase.from('order_status_history').insert({
                    order_id: currentOrder.id,
                    status: next.status,
                    notes: next.note,
                    latitude: riderLocation?.lat,
                    longitude: riderLocation?.lng,
                  });
                  if (next.status === 'delivered') {
                    toast.success('Pesanan Selesai!', { description: 'Customer telah menerima pesanan' });
                    setCurrentOrder(null);
                    fetchDashboardData();
                    fetchPendingOrders();
                  } else {
                    toast.success(next.status === 'arrived' ? 'Customer diberi tahu kamu sudah sampai' : 'Customer diberi tahu kamu menuju lokasi');
                    setCurrentOrder({ ...(currentOrder as any), status: next.status });
                  }
                }}
              >
                <Package className="h-5 w-5 mr-2" />
                {next.label}
              </Button>
            );
          })()}
        </div>
      )}
    </div>
  );
};

function WheelsOpenBill({ orderId, riderId, onDone }: { orderId: string; riderId?: string; onDone: () => void }) {
  const [lines, setLines] = useState<Record<string, number>>({});
  const [menu, setMenu] = useState<{ id: string; name: string; price: number; stock: number }[]>([]);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    (async () => {
      const [{ data: items }, { data: inv }] = await Promise.all([
        supabase.from('customer_order_items').select('product_id, quantity').eq('order_id', orderId),
        riderId ? supabase.from('inventory').select('stock_quantity, product_id, products(name, price)').eq('rider_id', riderId) : Promise.resolve({ data: [] as any[] }),
      ]);
      const l: Record<string, number> = {};
      (items || []).forEach((i: any) => { l[i.product_id] = (l[i.product_id] || 0) + i.quantity; });
      setLines(l);
      setMenu((inv || []).filter((i: any) => i.products).map((i: any) => ({ id: i.product_id, name: i.products.name, price: Number(i.products.price || 0), stock: i.stock_quantity || 0 })));
    })();
  }, [orderId, riderId]);
  const info = (id: string) => menu.find(m => m.id === id);
  const setQty = (id: string, q: number) => setLines(prev => { const n = { ...prev }; if (q <= 0) delete n[id]; else n[id] = Math.min(q, 99); return n; });
  const total = Object.entries(lines).reduce((t, [id, q]) => t + (info(id)?.price || 0) * q, 0);
  const pay = async (pm: 'cash' | 'qris') => {
    const short = Object.entries(lines).find(([id, q]) => q > (info(id)?.stock ?? 0));
    if (short) { toast.error(`Stok ${info(short[0])?.name || 'menu'} di motor tidak cukup`); return; }
    setBusy(true);
    const { error } = await (supabase as any).rpc('rider_complete_wheels_order', { _order: orderId, _payment: pm, _items: Object.entries(lines).map(([product_id, quantity]) => ({ product_id, quantity })) });
    setBusy(false);
    if (error) { toast.error(error.message || 'Gagal menyimpan transaksi'); return; }
    toast.success('Lunas! Masuk penjualan & riwayat customer', { description: 'Stok dipotong, poin customer ditambahkan' });
    onDone();
  };
  return (
    <div className="space-y-2 rounded-xl border p-3 max-h-[50vh] overflow-y-auto">
      <p className="text-sm font-semibold">Open bill - sesuaikan menu yang benar-benar dibeli</p>
      {Object.entries(lines).map(([id, q]) => (
        <div key={id} className="flex items-center justify-between gap-2 text-sm">
          <div className="min-w-0 flex-1"><p className="truncate font-medium">{info(id)?.name || 'Menu'}</p><p className="text-xs text-muted-foreground">Rp{(info(id)?.price || 0).toLocaleString('id-ID')} - stok {info(id)?.stock ?? 0}</p></div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" className="h-8 w-8 p-0" onClick={() => setQty(id, q - 1)}>-</Button>
            <span className="w-6 text-center font-bold">{q}</span>
            <Button size="sm" variant="outline" className="h-8 w-8 p-0" onClick={() => setQty(id, q + 1)}>+</Button>
          </div>
        </div>
      ))}
      <Button size="sm" variant="outline" className="w-full" onClick={() => setAdding(v => !v)}>{adding ? 'Tutup daftar menu' : '+ Tambah menu lain'}</Button>
      {adding && (
        <div className="grid grid-cols-2 gap-2">
          {menu.filter(m => m.stock > 0).map(m => (
            <button key={m.id} className="rounded-lg border p-2 text-left text-xs active:scale-95" onClick={() => setQty(m.id, (lines[m.id] || 0) + 1)}>
              <p className="font-semibold line-clamp-2">{m.name}</p><p className="text-muted-foreground">Rp{m.price.toLocaleString('id-ID')} - {m.stock}</p>
            </button>
          ))}
        </div>
      )}
      <div className="flex justify-between border-t pt-2 font-bold"><span>Total final</span><span>Rp{total.toLocaleString('id-ID')}</span></div>
      <div className="grid grid-cols-2 gap-2">
        {(['cash', 'qris'] as const).map(pm => (
          <Button key={pm} size="lg" disabled={busy || total <= 0} className="bg-[#EA2831] hover:bg-red-700 text-white" onClick={() => pay(pm)}>{pm === 'cash' ? 'Tunai' : 'QRIS'}</Button>
        ))}
      </div>
    </div>
  );
}

export default MobileRiderDashboard;
