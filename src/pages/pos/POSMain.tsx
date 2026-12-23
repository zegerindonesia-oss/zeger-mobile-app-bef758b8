import { shiftPaymentSplit } from '@/lib/pos-printing';
import { HubRiderRequestQueue } from '@/components/stock/RiderStockRequests';
import { Bell } from 'lucide-react';
import { useRiderRequestAlerts } from '@/hooks/useRiderRequestAlerts';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { usePOSShift } from '@/hooks/usePOSShift';
import { usePOSCart } from '@/hooks/usePOSCart';
import { usePOSPromo } from '@/hooks/usePOSPromo';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { POSSidebar } from '@/components/pos/POSSidebar';
import { Save } from 'lucide-react';
import { Menu, Monitor, Armchair, ShoppingCart, LayoutGrid, QrCode, UserRound, Phone, BarChart3, Tag, MonitorSmartphone, Copy, ExternalLink } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { publicOrigin } from '@/lib/table-qr';
import { StatusLamp3D } from '@/components/pos/StatusLamp3D';
import { CustomLabelButton } from '@/components/stock/CupStickerPrint';
import { MemberSearch } from '@/components/loyalty/MemberSearch';
import { POSQuickMember } from '@/components/pos/POSQuickMember';
import { POSReportsDialog } from '@/components/pos/POSReportsDialog';
import { POSPinLock } from '@/components/pos/POSPinLock';
import { getActiveCashier, setActiveCashier } from '@/lib/pos-cashier';
import { Lock } from 'lucide-react';
import { ruleSummary } from '@/lib/pos-mode-pricing';
import { POSModeDialog } from '@/components/pos/POSModeDialog';
import { getCachedDefaultMode, loadDefaultMode } from '@/components/pos/POSQuickSettings';
import { modeLabel } from '@/lib/pos-order-modes';
import { usePOSBranchSettings } from '@/hooks/usePOSBranchSettings';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Drawer, DrawerContent } from '@/components/ui/drawer';
import { POSTableMap } from '@/components/pos/POSTableMap';
import { usePOSTables, type POSTable } from '@/hooks/usePOSTables';
import { POSProductGrid } from '@/components/pos/POSProductGrid';
import { POSCart } from '@/components/pos/POSCart';
import { POSPayment } from '@/components/pos/POSPayment';
import { POSReceipt, ReceiptData } from '@/components/pos/POSReceipt';
import { OpenShiftModal, CloseShiftModal, CashMovementModal } from '@/components/pos/POSShiftModal';
import { POSSplitBillDialog, SplitResult } from '@/components/pos/POSSplitBillDialog';
import { useTenantModules } from '@/hooks/useTenantModules';
import { POSAppOrders } from '@/components/pos/POSAppOrders';
import { HeldBillsDialog, SaveHeldBillDialog, type HeldBill } from '@/components/pos/POSHeldBills';
import { MemberScanDialog, awardLoyaltyPoints, type LoyaltyMember } from '@/components/loyalty/MemberScanDialog';
import { LoyaltyRedeemDialog, type AppliedRedemption } from '@/components/loyalty/LoyaltyRedeemDialog';
import { PointsHistoryList } from '@/components/loyalty/PointsHistoryList';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getLoyaltyEarnSettings, DEFAULT_EARN_SETTINGS, type LoyaltyEarnSettings } from '@/lib/loyalty';

import { POSPrinterSettings } from '@/components/pos/POSPrinterSettings';
import { POSShiftReport } from '@/components/pos/POSShiftReport';
import { loadPrintSettings, printReceipt, printKitchen, printStickersOnly, DEFAULT_SETTINGS, PRINT_SETTINGS_CHANGED, type PrintSettings } from '@/lib/pos-printing';
import { enqueueOfflineSale, isNetworkError, reportNetworkFailure, reportNetworkSuccess, saveOfflineCache, loadOfflineCache, usePOSConnection } from '@/lib/pos-offline';
import { POSVoiceOrder } from '@/components/pos/POSVoiceOrder';
import type { POSCartItem } from '@/hooks/usePOSCart';
import { MemberBenefitsDialog, fetchMemberBenefits, type MemberBenefit } from '@/components/loyalty/MemberBenefits';
import { lookupRedemption as lookupRdm, previewRedemptionDiscount as previewRdm } from '@/lib/loyalty';
import { cfdChannelName, pushCfdStateToDb, type CfdLiveState } from '@/lib/customer-display';

/** Modifiers + free notes combined for receipt, KDS, and reports. */
const lineNotes = (i: POSCartItem) =>
  [(i.modifiers || []).join(', '), i.notes].filter((x) => x && x.trim()).join(' • ');

const POSMain = () => {
  const { userProfile, signOut } = useAuth();
  const navigate = useNavigate();
  const { activeShift, isStale: shiftStale, loading: shiftLoading, openShift, closeShift, addCashMovement } = usePOSShift();
  const cart = usePOSCart();
  const [riderOpen, setRiderOpen] = useState(false);
  const riderAlerts = useRiderRequestAlerts(userProfile?.branch_id, () => navigate('/pos/rider-orders'));
  const promo = usePOSPromo();
  const kdsOn = useTenantModules().hasModule('kds');

  const [branchName, setBranchName] = useState('Cabang');
  const [orderType, setOrderType] = useState(() => getCachedDefaultMode(userProfile?.branch_id || null));
  const defaultModeRef = useRef(orderType);
  useEffect(() => {
    const b = userProfile?.branch_id;
    if (b) loadDefaultMode(b).then((m) => { defaultModeRef.current = m; setOrderType((cur) => (cur === 'take_away' || cur === 'dine_in' ? m : cur)); });
  }, [userProfile?.branch_id]);
  const [pax, setPax] = useState(1);
  const [modeOpen, setModeOpen] = useState(false);
  const { settings: branchPos } = usePOSBranchSettings(userProfile?.branch_id || null);
  const modeRule = branchPos?.order_mode_pricing?.[orderType] || null;
  const [soldOutIds, setSoldOutIds] = useState<string[]>([]);
  useEffect(() => { setSoldOutIds(branchPos?.sold_out_product_ids || []); }, [branchPos?.sold_out_product_ids]);
  const toggleSoldOut = async (productId: string, soldOut: boolean) => {
    if (!userProfile?.branch_id) return;
    const { data, error } = await (supabase as any).rpc('pos_set_product_sold_out', { _branch_id: userProfile.branch_id, _product_id: productId, _sold_out: soldOut });
    if (error) return toast.error(error.message);
    setSoldOutIds(data || []);
    toast.success(soldOut ? 'Menu ditandai habis. Aplikasi customer ikut terupdate.' : 'Menu tersedia lagi');
  };
  useEffect(() => { cart.setPricingRule(modeRule); }, [JSON.stringify(modeRule)]); // eslint-disable-line
  const [tableNumber, setTableNumber] = useState('');
  const [externalOrderId, setExternalOrderId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const { online } = usePOSConnection();
  const [collapsed, setCollapsed] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [statsKey, setStatsKey] = useState(0);

  const [paymentOpen, setPaymentOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [cashOpen, setCashOpen] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const [pendingSplit, setPendingSplit] = useState<SplitResult | null>(null);
  const [splitIndex, setSplitIndex] = useState(0);
  const [splitPay, setSplitPay] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [member, setMember] = useState<LoyaltyMember | null>(null);
  const [memberScanOpen, setMemberScanOpen] = useState(false);
  const [quickMemberOpen, setQuickMemberOpen] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(false);
  const [cfdQrOpen, setCfdQrOpen] = useState(false);
  const [cfdCode, setCfdCode] = useState('');
  useEffect(() => {
    if (!cfdQrOpen || !userProfile?.branch_id) return;
    (supabase as any).rpc('tv_pairing_code', { _branch_id: userProfile.branch_id, _rotate: false })
      .then(({ data }: any) => { if (data) setCfdCode(data); });
  }, [cfdQrOpen, userProfile?.branch_id]);
  const receiptPhoneRef = useRef<string>('');
  const [redeemOpen, setRedeemOpen] = useState(false);
  const [redeemFilter, setRedeemFilter] = useState<'all' | 'discount'>('all');
  const [benefitsOpen, setBenefitsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [redemption, setRedemption] = useState<AppliedRedemption | null>(null);
  const [loyaltySettings, setLoyaltySettings] = useState<LoyaltyEarnSettings>(DEFAULT_EARN_SETTINGS);
  const [tableMapOpen, setTableMapOpen] = useState(false);
  const [selectedTable, setSelectedTable] = useState<POSTable | null>(null);
  const { tables: liveTables } = usePOSTables(userProfile?.branch_id || null);
  const tableCounts = useMemo(() => {
    const top = liveTables.filter((t) => !t.merged_into);
    return { busy: top.filter((t) => t.status === 'occupied' || t.status === 'billing').length, free: top.filter((t) => t.status === 'available').length };
  }, [liveTables]);
  const [printSettings, setPrintSettings] = useState<PrintSettings>(DEFAULT_SETTINGS);
  const [printerOpen, setPrinterOpen] = useState(false);
  const [cashier, setCashier] = useState(() => getActiveCashier(userProfile?.branch_id || null));
  useEffect(() => { setCashier(getActiveCashier(userProfile?.branch_id || null)); }, [userProfile?.branch_id]);
  const lockPos = () => { setActiveCashier(userProfile?.branch_id || null, null); setCashier(null); };
  const [report, setReport] = useState<{ kind: 'X' | 'Z'; shift: any } | null>(null);
  useEffect(() => {
    let cancelled = false;
    const reload = () => loadPrintSettings(userProfile?.branch_id || null).then(settings => { if (!cancelled) setPrintSettings(settings); });
    void reload();
    const changed = (event: Event) => {
      const detail = (event as CustomEvent<{ branchId: string; settings: PrintSettings }>).detail;
      if (detail?.branchId === userProfile?.branch_id) setPrintSettings(detail.settings);
    };
    window.addEventListener(PRINT_SETTINGS_CHANGED, changed);
    window.addEventListener('focus', reload);
    return () => { cancelled = true; window.removeEventListener(PRINT_SETTINGS_CHANGED, changed); window.removeEventListener('focus', reload); };
  }, [userProfile?.branch_id]);
  const safePrint = (fn: () => Promise<void>) => fn().catch((e) => console.error('print failed', e));
  const sentLineIds = useRef<Set<string>>(new Set());
  const sentQty = useRef<Record<string, number>>({});
  const canManageTables = ['ho_admin','ho_owner','1_HO_Admin','1_HO_Owner','branch_manager','sb_branch_manager','2_Hub_Branch_Manager','3_SB_Branch_Manager'].includes(userProfile?.role || '');

  useEffect(() => {
    getLoyaltyEarnSettings().then(setLoyaltySettings);
  }, []);

  useEffect(() => {
    const loadBranch = async () => {
      if (!userProfile?.branch_id) return;
      const cacheKey = `branch_meta_${userProfile.branch_id}`;
      const cached = loadOfflineCache<{ name?: string; pos_tax_percent?: number; pos_service_charge_percent?: number }>(cacheKey);
      if (cached) {
        if (cached.name) setBranchName(cached.name);
        if (cached.pos_tax_percent != null) cart.setTaxPercent(Number(cached.pos_tax_percent));
        if (cached.pos_service_charge_percent != null) cart.setServiceChargePercent(Number(cached.pos_service_charge_percent));
      }
      if (!navigator.onLine) return;
      const { data, error } = await supabase
        .from('branches')
        .select('name, pos_tax_percent, pos_service_charge_percent')
        .eq('id', userProfile.branch_id)
        .maybeSingle();
      if (error) return;
      if (data) saveOfflineCache(cacheKey, data);
      if (data?.name) setBranchName(data.name);
      if (data?.pos_tax_percent != null) cart.setTaxPercent(Number(data.pos_tax_percent));
      if (data?.pos_service_charge_percent != null)
        cart.setServiceChargePercent(Number(data.pos_service_charge_percent));
    };
    loadBranch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userProfile?.branch_id]);

  // "Pesan Lagi" from transaction history: refill the cart once.
  useEffect(() => {
    const raw = sessionStorage.getItem('pos_reorder');
    if (!raw) return;
    sessionStorage.removeItem('pos_reorder');
    try {
      const rows = JSON.parse(raw) as any[];
      rows.forEach((r) => cart.addItem({ product_id: r.product_id, product_code: r.product_code, product_name: r.product_name, category: r.category, price: r.price } as any, { qty: r.qty, notes: r.notes }));
      if (rows.length) toast.success(`${rows.length} menu dimasukkan ke keranjang`);
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Apply a member reward: free menus are added to the cart first so the discount covers them.
  const applyBenefit = async (b: MemberBenefit) => {
    let base = Math.max(0, cart.totals.total - totalPromoDiscount);
    if (b.product_id) {
      const { data: p } = await supabase.from('products').select('id, code, name, category, price, image_url').eq('id', b.product_id).maybeSingle();
      if (p && !cart.items.some((i) => i.product_id === p.id)) {
        cart.addItem({ product_id: p.id, product_code: (p as any).code || '', product_name: p.name, category: (p as any).category ?? null, price: Number(p.price), image_url: (p as any).image_url });
        base += Number(p.price);
      }
    }
    const info = await lookupRdm(b.code);
    if (!info || info.status !== 'active') throw new Error('Voucher tidak aktif');
    const discount = b.product_id ? Math.min(Number(info.discount_value), base) : previewRdm(info, base);
    setRedemption({ code: b.code, discount, reward_name: b.reward_name, points_spent: 0, remaining_points: member?.points ?? 0 });
    toast.success(`Voucher dipakai: ${b.reward_name}`);
  };

  const generateTxNumber = (suffix?: string) => {
    const d = new Date();
    const y = d.getFullYear().toString().slice(-2);
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const t = String(d.getTime()).slice(-6);
    return `POS${y}${m}${day}-${t}${suffix || ''}`;
  };

  const decrementInventory = async (branchId: string, itemsToDecrement: { product_id: string; qty: number; is_custom?: boolean }[]) => {
    // Parallel per product (was sequential: 2 round-trips × N items before the receipt appeared).
    await Promise.all(itemsToDecrement.filter((it) => !it.is_custom).map(async (it) => {
      const { data: invRow } = await supabase
        .from('inventory')
        .select('id, stock_quantity')
        .eq('branch_id', branchId)
        .eq('product_id', it.product_id)
        .is('rider_id', null)
        .maybeSingle();
      if (invRow) {
        await supabase
          .from('inventory')
          .update({
            stock_quantity: Math.max(0, (invRow.stock_quantity || 0) - it.qty),
            last_updated: new Date().toISOString(),
          })
          .eq('id', invRow.id);
      }
    }));
  };

  const markVoucherUsed = async (voucherId: string, transactionId: string) => {
    await supabase
      .from('pos_vouchers')
      .update({
        is_used: true,
        used_at: new Date().toISOString(),
        used_by_transaction_id: transactionId,
      })
      .eq('id', voucherId);
  };

  const handlePay = async (payload: {
    method1: string;
    amount1: number;
    method2: string | null;
    amount2: number;
    cashReceived: number;
    change: number;
  }) => {
    if (!userProfile?.id || !userProfile?.branch_id || !activeShift) {
      toast.error('Shift atau profil tidak valid');
      return;
    }
    try {
      const txNum = generateTxNumber();
      const voucher = promo.appliedPromos.find((p) => p.source === 'voucher');
      const voucherDiscount = voucher?.computed_amount || 0;
      const redemptionDiscount = redemption?.discount || 0;
      const finalTotal = Math.max(0, cart.totals.total - voucherDiscount - redemptionDiscount);

      const tableTxnId: string | undefined = selectedTable?.open_bill?.txn_id;
      let savedOffline = !online || !navigator.onLine;
      if (savedOffline && redemption) throw new Error('Pembayaran voucher memerlukan koneksi online');

      if (tableTxnId && selectedTable && !savedOffline) {
        const unsent = cart.items
          .map((i) => ({ i, add: i.qty - (sentQty.current[i.line_id] || 0) }))
          .filter((x) => x.add > 0);
        try {
          await sendToKitchen(tableTxnId, selectedTable.table_number, unsent);
        } catch (err) {
          if (isNetworkError(err)) {
            reportNetworkFailure();
            savedOffline = true;
          } else {
            throw err;
          }
        }
      }
      const txRow = {
          id: tableTxnId || crypto.randomUUID(),
          transaction_number: txNum,
          branch_id: userProfile.branch_id,
          kasir_id: userProfile.id,
          cashier_name: cashier?.name || userProfile.full_name || null,
          shift_id: activeShift.id,
          order_type: orderType,
          external_order_id: externalOrderId || null,
          table_number: tableNumber || null,
          customer_name: customerName || null,
          subtotal: cart.totals.subtotal,
          discount_item: cart.totals.discountItem,
          discount_bill: cart.totals.discountBill + voucherDiscount + redemptionDiscount,
          service_charge: cart.totals.serviceCharge,
          tax: cart.totals.tax,
          total: finalTotal,
          payment_method_1: payload.method1,
          amount_1: payload.amount1,
          payment_method_2: payload.method2,
          amount_2: payload.amount2,
          cash_received: payload.cashReceived,
          change_amount: payload.change,
          status: 'paid',
          paid_at: new Date().toISOString(),
          member_id: member?.id || null,
          redemption_code: redemption?.code || null,
          member_discount_amount: redemptionDiscount,
      };
      const tx = { id: txRow.id };
      const itemsPayload = cart.items.map((i) => ({
        transaction_id: tx.id,
        product_id: i.is_custom ? null : i.product_id,
        product_code: i.product_code,
        product_name: i.product_name,
        category: i.category,
        price: i.price,
        qty: i.qty,
        discount_item: i.discount_item,
        subtotal_item: i.price * i.qty - i.discount_item * i.qty,
        notes: lineNotes(i) || null,
      }));

      let queueNo: number | null = null;
      const stockPayload = cart.items.filter((i) => !i.is_custom).map((i) => ({ product_id: i.product_id, qty: i.qty }));

      if (savedOffline) {
        enqueueOfflineSale({
          id: tx.id, created_at: new Date().toISOString(), tx: txRow, items: itemsPayload,
          branch_id: userProfile.branch_id,
          stock: stockPayload,
        });
      } else {
        try {
          if (redemption) {
            const { data, error } = await supabase.rpc('pos_record_member_sale', { _tx: txRow, _items: itemsPayload });
            if (error) throw error;
            queueNo = data;
          } else {
            const { data: txIns, error: txErr } = await supabase.from('pos_transactions').insert(txRow as any).select('queue_number' as any).maybeSingle();
            if (txErr) throw txErr;
            queueNo = (txIns as any)?.queue_number ?? null;
            const { error: itemErr } = await supabase.from('pos_transaction_items').insert(itemsPayload);
            if (itemErr) throw itemErr;
          }
          reportNetworkSuccess();

          // Secondary bookkeeping runs in the background so the receipt shows immediately.
          const stockItems = cart.items.map((i) => ({ product_id: i.product_id, qty: i.qty, is_custom: i.is_custom }));
          void Promise.allSettled([
            decrementInventory(userProfile.branch_id, stockItems),
            (supabase as any).rpc('deduct_recipe_for_transaction', { _transaction_id: tx.id }),
            voucher?.voucher_id ? markVoucherUsed(voucher.voucher_id, tx.id) : Promise.resolve(),
          ]).then((r) => r.forEach((x) => x.status === 'rejected' && console.error('post-payment task failed', x.reason)));
        } catch (err) {
          // If network drops mid-checkout (even if navigator.onLine lied), save sale offline safely!
          if (isNetworkError(err) && !redemption) {
            reportNetworkFailure();
            savedOffline = true;
            enqueueOfflineSale({
              id: tx.id, created_at: new Date().toISOString(), tx: txRow, items: itemsPayload,
              branch_id: userProfile.branch_id,
              stock: stockPayload,
            });
          } else {
            throw err;
          }
        }
      }

      // Build receipt
      const receiptData: ReceiptData = {
        id: tx.id,
        queue_number: queueNo,
        offline: savedOffline,
        transaction_number: txNum,
        branch_name: branchName,
        kasir_name: cashier?.name || userProfile.full_name,
        created_at: new Date().toISOString(),
        order_type: orderType,
        table_number: tableNumber || null,
        customer_name: customerName || null,
        items: cart.items.map((i) => ({
          product_id: i.is_custom ? null : i.product_id, category: i.category, is_custom: !!i.is_custom,
          product_name: i.product_name,
          qty: i.qty,
          price: i.price,
          subtotal: i.price * i.qty - i.discount_item * i.qty,
          notes: lineNotes(i),
        })),
        subtotal: cart.totals.subtotal,
        discount: cart.totals.discountItem + cart.totals.discountBill + voucherDiscount + redemptionDiscount,
        service_charge: cart.totals.serviceCharge,
        tax: cart.totals.tax,
        total: finalTotal,
        payment_method_1: payload.method1,
        amount_1: payload.amount1,
        payment_method_2: payload.method2,
        amount_2: payload.amount2,
        cash_received: payload.cashReceived,
        change_amount: payload.change,
      };
      receiptPhoneRef.current = member?.phone || '';
      setReceipt(receiptData);
      // Mirror celebratory paid state to Customer-Facing Display
      if (userProfile?.branch_id) {
        const paidState: CfdLiveState = {
          status: 'paid',
          items: [],
          subtotal: cart.totals.subtotal,
          discount: cart.totals.discountItem + cart.totals.discountBill + voucherDiscount + redemptionDiscount,
          service_charge: cart.totals.serviceCharge,
          tax: cart.totals.tax,
          total: finalTotal,
          order_type: orderType,
          table_number: tableNumber || null,
          customer_name: customerName || null,
          member_name: member?.name || null,
          member_points: member?.points ?? null,
          redemption_name: redemption?.reward_name || null,
          payment_method: payload.method1,
          change_amount: payload.change,
          queue_number: queueNo,
          updated_at: new Date().toISOString(),
        };
        cfdSkipUntilRef.current = Date.now() + 3000;
        cfdChannelRef.current?.send({ type: 'broadcast', event: 'cart', payload: paidState }).catch(() => undefined);
        void pushCfdStateToDb(userProfile.branch_id, paidState);
      }
      const printItems = cart.items.map((i) => ({
        product_id: i.is_custom ? null : i.product_id, product_name: i.product_name, category: i.category, is_custom: !!i.is_custom,
        qty: i.qty, price: i.price, subtotal: i.price * i.qty - i.discount_item * i.qty, notes: lineNotes(i),
      }));
      safePrint(async () => {
        // Always print with the latest Back Office design (one master layout for every order mode).
        const fresh = await loadPrintSettings(userProfile.branch_id).catch(() => printSettings);
        setPrintSettings(fresh);
        await printReceipt(fresh, { ...receiptData, items: printItems }, true);
        // Table orders already went to kitchen when held; others print kitchen tickets now
        if (!tableTxnId) {
          await printKitchen(fresh, {
            ref: txNum, order_type: orderType, table_number: tableNumber || null,
            customer_name: customerName || null, created_at: new Date().toISOString(), items: printItems, queue_number: queueNo,
          });
        }
      });

      // Auto-release table (and merged tables) after payment
      if (selectedTable && !savedOffline) {
        const db = supabase as any;
        void db.from('pos_tables').update({
          status: 'available', guest_name: null, guest_count: null, occupied_at: null,
          current_total: 0, open_bill: null, merged_into: null,
        }).or(`id.eq.${selectedTable.id},merged_into.eq.${selectedTable.id}`);
        setSelectedTable(null);
        sentQty.current = {};
      }

      setPaymentOpen(false);
      setSplitPay(false);
      cart.clear();
      promo.clearPromos();
      setRedemption(null);
      setTableNumber(''); setOrderType(defaultModeRef.current);
      setExternalOrderId('');
      setCustomerName('');
      if (member?.id && !savedOffline) {
        const m = member;
        setMember(null);
        void awardLoyaltyPoints({
          memberId: m.id,
          amount: finalTotal,
          source: 'pos',
          referenceId: tx.id,
          description: `Poin dari transaksi ${txNum}`,
        }).then(async (pts) => {
          if (pts > 0) {
            await supabase.from('pos_transactions').update({ point_earned: pts } as any).eq('id', tx.id);
            toast.success(`${m.name || 'Member'} mendapat ${pts} poin`);
          }
        }).catch((err) => console.error('award points failed', err));
      }
      if (activeHeldId.current && !savedOffline) {
        const hid = activeHeldId.current; activeHeldId.current = null;
        void (supabase as any).from('pos_held_bills').delete().eq('id', hid).then(() => setHeldKey((k) => k + 1));
      }
      setStatsKey((k) => k + 1);
      toast.success(savedOffline ? 'Tersimpan offline — klik Sinkron saat internet kembali online' : 'Pembayaran berhasil');
    } catch (e: any) {
      toast.error(e.message || 'Gagal memproses pembayaran');
    }
  };

  const [closeExpected, setCloseExpected] = useState(0);
  useEffect(() => {
    if (!closeOpen || !activeShift) return;
    void (supabase as any).from('pos_transactions').select('total,payment_method_1,amount_1,payment_method_2,amount_2').eq('shift_id', activeShift.id).eq('status', 'paid')
      .then(({ data }: any) => {
        const cash = (data || []).reduce((s: number, t: any) => s + shiftPaymentSplit(t).filter(([m]) => m === 'cash').reduce((a, [, v]) => a + v, 0), 0);
        setCloseExpected(Number(activeShift.opening_cash) + cash + Number(activeShift.total_cash_in) - Number(activeShift.total_cash_out));
      });
  }, [closeOpen, activeShift]);

  const handleCloseShift = async (closingCash: number, notes: string) => {
    try {
      const closed = await closeShift(closingCash, notes);
      toast.success('Shift berhasil ditutup');
      setCloseOpen(false);
      setReport({ kind: 'Z', shift: closed });
    } catch (e: any) {
      toast.error(e.message || 'Gagal menutup shift');
    }
  };

  const handleOpenShift = async (shiftType: string, openingCash: number) => {
    try {
      await openShift(shiftType, openingCash);
      toast.success('Shift dibuka');
    } catch (e: any) {
      toast.error(e.message || 'Gagal buka shift');
    }
  };

  const handleSelectTable = (t: POSTable) => {
    setSelectedTable(t);
    sentQty.current = {};
    setTableNumber(t.table_number);
    setOrderType('dine_in');
    if (t.guest_name && !customerName) setCustomerName(t.guest_name);
  };

  const handleRecallTable = (t: POSTable) => {
    if (cart.items.length > 0 && selectedTable?.id !== t.id && !window.confirm('Keranjang saat ini akan diganti dengan bill meja. Lanjutkan?')) return;
    handleSelectTable(t);
    cart.loadItems(t.open_bill?.items || [], Number(t.open_bill?.discount_bill || 0));
    setCustomerName(t.guest_name || '');
    sentLineIds.current = new Set((t.open_bill?.items || []).map((i: POSCartItem) => i.line_id));
    sentQty.current = Object.fromEntries((t.open_bill?.items || []).map((i: POSCartItem) => [i.line_id, i.qty]));
  };

  const sendToKitchen = async (txnId: string, tableNo: string, lines: { i: POSCartItem; add: number }[]) => {
    if (!lines.length || !userProfile?.branch_id) return;
    const db = supabase as any;
    if (kdsOn) {
    const { data: ticket, error } = await db.from('pos_kds_tickets').insert({
      transaction_id: txnId,
      branch_id: userProfile.branch_id,
      status: 'queued',
      order_type: 'dine_in',
      table_number: tableNo,
      customer_name: customerName || null,
      transaction_number: `MEJA ${tableNo}`,
    }).select().single();
    if (error) throw error;
    await db.from('pos_kds_ticket_items').insert(lines.map(({ i, add }) => ({
      ticket_id: ticket.id, product_id: i.is_custom ? null : i.product_id,
      product_name: i.product_name, qty: add, notes: lineNotes(i) || null,
    })));
    }
    safePrint(() => printKitchen(printSettings, {
      ref: `MEJA ${tableNo}`, order_type: 'dine_in', table_number: tableNo, customer_name: customerName || null,
      created_at: new Date().toISOString(), addition: sentQty.current && Object.keys(sentQty.current).length > 0,
      items: lines.map(({ i, add }) => ({ is_custom: !!i.is_custom, product_id: i.is_custom ? null : i.product_id, product_name: i.product_name, category: i.category, qty: add, notes: lineNotes(i) })),
    }));
  };

  const [heldOpen, setHeldOpen] = useState(false);
  const [saveHeldOpen, setSaveHeldOpen] = useState(false);
  const [heldKey, setHeldKey] = useState(0);
  const [heldCount, setHeldCount] = useState(0);
  const activeHeldId = useRef<string | null>(null);
  useEffect(() => {
    if (!userProfile?.branch_id) return;
    (supabase as any).from('pos_held_bills').select('id', { count: 'exact', head: true }).eq('branch_id', userProfile.branch_id)
      .then(({ count }: any) => setHeldCount(count || 0));
  }, [userProfile?.branch_id, heldKey]);

  const saveHeldBill = async (label: string) => {
    if (!userProfile?.branch_id) return;
    const db = supabase as any;
    const newLines = cart.items.map((i) => ({ i, add: i.qty - (sentQty.current[i.line_id] || 0) })).filter((x) => x.add > 0);
    const row = { branch_id: userProfile.branch_id, label, order_type: orderType, customer_name: customerName || label,
      items: cart.items, discount_bill: cart.discountBill, total: cart.totals.total, member_id: member?.id || null,
      cashier_name: cashier?.name || userProfile?.full_name || null, updated_at: new Date().toISOString() };
    try {
      let id = activeHeldId.current;
      if (id) { const { error } = await db.from('pos_held_bills').update(row).eq('id', id); if (error) throw error; }
      else { const { data, error } = await db.from('pos_held_bills').insert(row).select('id').single(); if (error) throw error; id = data.id; }
      if (newLines.length) {
        const prevName = customerName; if (!customerName) setCustomerName(label);
        await sendToKitchenGeneric(id!, label, newLines);
        void prevName;
      }
      toast.success(`Bill "${label}" disimpan${newLines.length ? ' & dikirim ke dapur' : ''}`);
      cart.clear(); setCustomerName(''); setMember(null); activeHeldId.current = null;
      sentLineIds.current = new Set(); sentQty.current = {}; setOrderType(defaultModeRef.current);
      setHeldKey((k) => k + 1);
    } catch (e: any) { toast.error(e.message || 'Gagal menyimpan bill'); }
  };

  const sendToKitchenGeneric = async (refId: string, label: string, lines: { i: POSCartItem; add: number }[]) => {
    if (!userProfile?.branch_id) return;
    const db = supabase as any;
    const { data: ticket, error } = kdsOn ? await db.from('pos_kds_tickets').insert({
      transaction_id: refId, branch_id: userProfile.branch_id, status: 'queued', order_type: orderType,
      customer_name: label, transaction_number: `BILL ${label}`,
    }).select().single() : { data: null, error: null };
    if (error) { console.error('kds held bill', error); }
    else if (ticket) await db.from('pos_kds_ticket_items').insert(lines.map(({ i, add }) => ({
      ticket_id: ticket.id, product_id: i.is_custom ? null : i.product_id, product_name: i.product_name, qty: add, notes: lineNotes(i) || null,
    })));
    safePrint(() => printKitchen(printSettings, {
      ref: `BILL ${label}`, order_type: orderType, table_number: null, customer_name: label,
      created_at: new Date().toISOString(), addition: Object.keys(sentQty.current).length > 0,
      items: lines.map(({ i, add }) => ({ is_custom: !!i.is_custom, product_id: i.is_custom ? null : i.product_id, product_name: i.product_name, category: i.category, qty: add, notes: lineNotes(i) })),
    }));
    void refId;
  };

  const resumeHeldBill = (b: HeldBill) => {
    if (cart.items.length > 0 && !window.confirm('Keranjang saat ini akan diganti dengan bill ini. Lanjutkan?')) return;
    cart.loadItems(b.items || [], Number(b.discount_bill || 0));
    setCustomerName(b.customer_name || b.label);
    if (b.order_type) setOrderType(b.order_type as any);
    sentLineIds.current = new Set((b.items || []).map((i: POSCartItem) => i.line_id));
    sentQty.current = Object.fromEntries((b.items || []).map((i: POSCartItem) => [i.line_id, i.qty]));
    activeHeldId.current = b.id;
    setHeldOpen(false);
    toast.info(`Bill "${b.label}" dibuka — tambah menu atau langsung Bayar`);
  };

  const handleHoldToTable = async () => {
    if (!userProfile?.branch_id) return;
    if (!selectedTable) { setSaveHeldOpen(true); return; }
    const db = supabase as any;
    try {
      // New / increased lines go to kitchen
      const newLines = cart.items
        .map((i) => ({ i, add: i.qty - (sentQty.current[i.line_id] || 0) }))
        .filter((x) => x.add > 0);
      const txnId = selectedTable.open_bill?.txn_id || crypto.randomUUID();
      await db.from('pos_tables').update({
        status: 'occupied',
        guest_name: customerName || selectedTable.guest_name || null,
        occupied_at: selectedTable.occupied_at || new Date().toISOString(),
        current_total: cart.totals.total,
        open_bill: { items: cart.items, discount_bill: cart.discountBill, txn_id: txnId },
      }).eq('id', selectedTable.id);
      if (newLines.length) {
        await sendToKitchen(txnId, selectedTable.table_number, newLines);
      }
      toast.success(`Pesanan disimpan ke Meja ${selectedTable.table_number}${newLines.length ? ' & dikirim ke dapur' : ''}`);
      cart.clear();
      setSelectedTable(null);
      setTableNumber(''); setOrderType(defaultModeRef.current);
      setCustomerName('');
      sentLineIds.current = new Set();
      sentQty.current = {};
    } catch (e: any) {
      toast.error(e.message || 'Gagal menyimpan ke meja');
    }
  };

  const handleSplitConfirm = (result: SplitResult) => {
    setPendingSplit(result);
    setSplitIndex(0);
    setSplitOpen(false);
    setPaymentOpen(true);
    toast.info(`Split bill ${result.splits.length} bagian. Bayar Bill A dulu.`);
  };

  const handleApplyVoucher = async (code: string) => {
    return await promo.applyVoucher(code, userProfile?.branch_id || null, cart.totals.subtotal);
  };

  const totalPromoDiscount = promo.totalPromoDiscount;
  useEffect(() => {
    if (!redemption?.code || !member?.id) return;
    let alive=true;
    void fetchMemberBenefits(member.id).then(list => {
      const b=list.find(x => x.code===redemption.code);
      if (!alive) return;
      if (!b || b.status!=='active') {setRedemption(null);return;}
      const base=Math.max(0,cart.totals.total-totalPromoDiscount);
      let discount = base < b.min_transaction ? 0 : b.discount_type==='percentage' ? base*b.discount_value/100 : b.discount_value;
      if (b.product_id) discount=Math.min(discount,cart.items.filter(i => i.product_id===b.product_id).reduce((n,i) => n+(i.price-i.discount_item)*i.qty,0));
      if (b.max_discount) discount=Math.min(discount,b.max_discount);
      discount=Math.max(0,Math.min(Math.round(discount),base));
      setRedemption(r => r && r.discount!==discount ? {...r,discount} : r);
    });
    return () => {alive=false;};
  }, [redemption?.code,member?.id,cart.totals.total,totalPromoDiscount,JSON.stringify(cart.items)]);
  const paymentTotal = pendingSplit
    ? pendingSplit.splits[splitIndex]?.amount || 0
    : Math.max(0, cart.totals.total - totalPromoDiscount - (redemption?.discount || 0));

  // Real-time Customer-Facing Display (CFD) mirroring
  const cfdChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const cfdSkipUntilRef = useRef<number>(0);
  useEffect(() => {
    const bId = userProfile?.branch_id;
    if (!bId) return;
    const ch = supabase.channel(cfdChannelName(bId));
    ch.subscribe();
    cfdChannelRef.current = ch;
    return () => {
      cfdChannelRef.current = null;
      void supabase.removeChannel(ch);
    };
  }, [userProfile?.branch_id]);

  useEffect(() => {
    const bId = userProfile?.branch_id;
    if (!bId) return;
    if (cart.items.length === 0 && Date.now() < cfdSkipUntilRef.current) return;
    const totalDisc = cart.totals.discountItem + cart.totals.discountBill + totalPromoDiscount + (redemption?.discount || 0);
    const liveTotal = Math.max(0, cart.totals.total - totalPromoDiscount - (redemption?.discount || 0));
    const estPts =
      loyaltySettings.enabled &&
      loyaltySettings.rupiah_per_point > 0 &&
      liveTotal >= loyaltySettings.min_transaction
        ? Math.floor(liveTotal / loyaltySettings.rupiah_per_point)
        : 0;
    const liveState: CfdLiveState = {
      status: cart.items.length === 0 ? 'idle' : paymentOpen ? 'paying' : 'ordering',
      items: cart.items.map((i) => ({
        line_id: i.line_id,
        product_name: i.product_name,
        qty: i.qty,
        price: i.price,
        discount_item: i.discount_item,
        subtotal: i.price * i.qty - i.discount_item * i.qty,
        image_url: i.image_url || null,
        modifiers: i.modifiers,
        notes: i.notes || undefined,
      })),
      subtotal: cart.totals.subtotal,
      discount: totalDisc,
      service_charge: cart.totals.serviceCharge,
      tax: cart.totals.tax,
      total: liveTotal,
      order_type: orderType,
      table_number: tableNumber || null,
      customer_name: customerName || null,
      member_name: member?.name || null,
      member_points: member?.points ?? null,
      estimated_points: estPts,
      redemption_name: redemption?.reward_name || null,
      updated_at: new Date().toISOString(),
    };
    cfdChannelRef.current?.send({ type: 'broadcast', event: 'cart', payload: liveState }).catch(() => undefined);
    const timer = window.setTimeout(() => {
      void pushCfdStateToDb(bId, liveState);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [
    userProfile?.branch_id,
    cart.items,
    cart.totals,
    totalPromoDiscount,
    redemption,
    orderType,
    tableNumber,
    customerName,
    member,
    paymentOpen,
  ]);

  if (shiftLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary mx-auto mb-2" />
          <p className="text-sm text-muted-foreground">Memuat POS...</p>
        </div>
      </div>
    );
  }

  const sidebarProps = {
    role: userProfile?.role,
    userName: cashier?.name || userProfile?.full_name || 'Kasir',
    branchName,
    onCashMovement: () => navigate('/pos/cashier?tab=kas'),
    onCloseShift: () => navigate('/pos/cashier?tab=shift'),
    onPrinterSettings: () => { setMobileNavOpen(false); navigate('/pos/settings'); },
    onXReport: () => navigate('/pos/cashier?tab=shift'),
    onLogout: signOut,
    onRiderOrders: () => { setMobileNavOpen(false); navigate('/pos/rider-orders'); },
    riderCount: riderAlerts.count,
  };
  const fmtRp = (n: number) => `Rp${Math.round(n).toLocaleString('id-ID')}`;

  return (
    <div className="h-[100dvh] flex pos-canvas pos-touch overflow-hidden">
      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent side="left" className="p-0 w-[280px] border-0 bg-transparent shadow-none [&>button]:hidden" onClick={(e) => { if ((e.target as HTMLElement).closest('nav button')) setMobileNavOpen(false); }}>
          <POSSidebar collapsed={false} {...sidebarProps} />
        </SheetContent>
      </Sheet>
      <main className="flex-1 min-w-0 flex flex-col gap-2 md:gap-3 p-2 md:p-3 overflow-hidden">
        <header className="pos-command-header rounded-2xl min-h-14 md:min-h-16 px-2 md:px-4 py-2 flex items-center gap-1.5 md:gap-3">
          <button
            onClick={() => setMobileNavOpen((o) => !o)}
            className="pos-raised-control h-10 w-10 shrink-0 rounded-xl flex items-center justify-center"
            title="Menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex-1 min-w-0 leading-tight">
            <h1 className="text-base md:text-lg font-bold truncate">Terminal Kasir</h1>
            <p className="text-[11px] md:text-xs text-muted-foreground truncate">{branchName}{activeShift?.shift_type ? ` · Shift ${activeShift.shift_type}` : ''}</p>
          </div>
          <StatusLamp3D />
          <CustomLabelButton trigger={<button className="pos-raised-control h-10 px-2.5 md:px-3 rounded-xl flex items-center gap-1.5 text-sm font-semibold shrink-0" title="Label Custom"><Tag className="h-4 w-4" /> <span className="hidden sm:inline">Label</span></button>} />
          <button onClick={() => setTableMapOpen(true)} className="pos-raised-control h-10 px-2.5 md:px-3 rounded-xl flex items-center gap-1.5 text-sm font-semibold shrink-0" title="Meja">
            <Armchair className="h-4 w-4" /> <span className="hidden sm:inline">Meja</span>
            {liveTables.length > 0 && (
              <span className="flex items-center gap-1 text-[11px] font-medium">
                <span className="h-2 w-2 rounded-full bg-destructive" />{tableCounts.busy}
                <span className="h-2 w-2 rounded-full bg-success ml-1" />{tableCounts.free}
              </span>
            )}
          </button>
          <POSVoiceOrder onAdd={cart.addItem} onMember={setMember} />
          <POSAppOrders branchId={userProfile?.branch_id || null} printSettings={printSettings} />
          <button onClick={() => navigate('/pos/rider-orders')} title="Pesanan Rider"
            className={`pos-raised-control relative h-10 w-10 shrink-0 rounded-xl flex items-center justify-center ${riderAlerts.count ? 'text-destructive' : ''}`}>
            <Bell className={`h-5 w-5 ${riderAlerts.count ? 'animate-bounce' : ''}`} />
            {riderAlerts.count > 0 && <span className="absolute -top-1.5 -right-1.5 h-5 min-w-5 px-1 rounded-full bg-destructive text-destructive-foreground text-[11px] font-bold grid place-items-center">{riderAlerts.count}</span>}
          </button>
          <button onClick={() => setCfdQrOpen(true)} className="pos-raised-control h-10 px-2.5 md:px-3 rounded-xl flex items-center gap-1.5 text-sm font-semibold shrink-0" title="QR Display Pelanggan">
            <MonitorSmartphone className="h-4 w-4 text-primary" /> <span className="hidden lg:inline">Display</span>
          </button>
          <button onClick={() => navigate('/pos/kds')} className="pos-raised-control h-10 px-2.5 md:px-3 rounded-xl hidden sm:flex items-center gap-1.5 text-sm font-semibold shrink-0" title="KDS">
            <Monitor className="h-4 w-4" /> <span className="hidden lg:inline">KDS</span><span title={kdsOn ? 'KDS aktif' : 'KDS nonaktif'} className={`h-2.5 w-2.5 rounded-full ${kdsOn ? 'bg-success' : 'bg-destructive'}`} />
          </button>
          <button onClick={lockPos} className="pos-raised-control h-10 px-2.5 md:px-3 rounded-xl flex items-center gap-1.5 text-sm font-semibold shrink-0" title="Ganti Kasir / Kunci">
            <Lock className="h-4 w-4" /> <span className="hidden lg:inline">{cashier?.name || 'Kunci'}</span>
          </button>
        </header>


        <div className="flex-1 min-h-0 flex gap-3">
          <section className="flex-1 min-w-0 pos-panel rounded-2xl overflow-hidden order-1 pb-20 md:pb-0">
            <POSProductGrid
              branchId={userProfile?.branch_id || null}
              onAdd={cart.addItem}
              priceRule={modeRule}
              onAddBundle={cart.addBundle}
              onAddCustom={cart.addCustomItem}
              hiddenProductIds={branchPos?.hidden_product_ids}
              soldOutIds={soldOutIds}
              onToggleSoldOut={toggleSoldOut}
              toolbar={
                <div className="flex gap-2">
                  <button onClick={() => setModeOpen(true)} className="pos-raised-control h-11 px-3 rounded-xl flex items-center gap-2 text-sm font-semibold shrink-0">
                    <LayoutGrid className="h-4 w-4 text-primary" />
                    <span className="truncate max-w-[9rem]">{modeLabel(orderType)}{orderType === 'dine_in' ? ` · ${pax} pax` : ''}{modeRule && modeRule.model !== 'none' ? ` · ${ruleSummary(modeRule)}` : ''}</span>
                  </button>
                  <MemberSearch value={customerName} onChange={(name) => { setCustomerName(name); if (member && name !== member.name) { setMember(null); setRedemption(null); } }}
                    placeholder="Nama pesanan / cari member…"
                    onSelect={(m) => { setMember(m); setCustomerName(m.name || ''); setRedemption(null); }} />
                  <button onClick={() => setQuickMemberOpen(true)} title="Nomor HP Member"
                    className={`h-11 px-3 shrink-0 rounded-xl flex items-center gap-1.5 text-sm font-semibold ${member ? 'bg-primary text-primary-foreground' : 'pos-raised-control text-primary'}`}>
                    <Phone className="h-4 w-4" /> <span className="hidden sm:inline truncate max-w-[7rem]">{member ? (member.name || member.phone) : 'No. HP'}</span>
                  </button>
                  <button onClick={() => setHeldOpen(true)} title="Open Bill"
                    className="pos-raised-control relative h-11 px-3 shrink-0 rounded-xl flex items-center gap-1.5 text-sm font-semibold text-primary">
                    <Save className="h-4 w-4" /> <span className="hidden sm:inline">Open Bill</span>
                    {heldCount > 0 && <span className="absolute -top-1.5 -right-1.5 h-5 min-w-5 px-1 rounded-full bg-primary text-primary-foreground text-[11px] flex items-center justify-center">{heldCount}</span>}
                  </button>
                  <button onClick={() => setMemberScanOpen(true)} title="Scan QR Member"
                    className={`h-11 w-11 shrink-0 rounded-xl flex items-center justify-center ${member ? 'bg-primary text-primary-foreground' : 'pos-raised-control text-primary'}`}>
                    <QrCode className="h-5 w-5" />
                  </button>
                </div>
              }
            />
          </section>
          {cartDrawerNode(false)}
        </div>
      </main>

      {/* Mobile floating cart dock */}
      <div className="md:hidden fixed inset-x-2 bottom-2 z-30" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <button
          onClick={() => setCartOpen(true)}
          className="w-full h-14 rounded-2xl bg-primary text-primary-foreground shadow-lg flex items-center justify-between px-4 active:scale-[0.98] transition-transform"
        >
          <span className="flex items-center gap-2 font-semibold">
            <ShoppingCart className="h-5 w-5" />
            {cart.totals.itemCount} item
          </span>
          <span className="pos-number font-bold text-base">{fmtRp(paymentTotal)} ›</span>
        </button>
      </div>
      <Sheet open={riderOpen} onOpenChange={(o) => { setRiderOpen(o); if (!o) riderAlerts.reload(); }}>
        <SheetContent side="right" className="w-full sm:max-w-2xl overflow-y-auto">
          <HubRiderRequestQueue branchId={userProfile?.branch_id || undefined} />
        </SheetContent>
      </Sheet>
      <Drawer open={cartOpen} onOpenChange={setCartOpen}>
        <DrawerContent className="h-[92dvh] p-0">
          <div className="flex-1 min-h-0 overflow-hidden">{cartDrawerNode(true)}</div>
        </DrawerContent>
      </Drawer>
      {renderModals()}
    </div>
  );

  function cartDrawerNode(mobile: boolean) {
    return (
          <section className={mobile ? 'h-full overflow-hidden' : 'hidden md:block w-[380px] lg:w-[460px] xl:w-[520px] shrink-0 pos-panel rounded-2xl overflow-hidden order-2'}>
            <POSCart
            items={cart.items}
            totals={cart.totals}
            orderType={orderType}
            setOrderType={setOrderType}
            tableNumber={tableNumber}
            setTableNumber={setTableNumber}
            externalOrderId={externalOrderId}
            setExternalOrderId={setExternalOrderId}
            customerName={customerName}
            setCustomerName={setCustomerName}
            discountBill={cart.discountBill}
            setDiscountBill={cart.setDiscountBill}
            updateQty={cart.updateQty}
            updateNotes={cart.updateNotes}
            updateLine={cart.updateLine}
            setItemDiscount={cart.setItemDiscount}
            removeItem={cart.removeItem}
            onClear={cart.clear}
            onPay={() => { setCartOpen(false); setPaymentOpen(true); }}
            onSplit={() => { setCartOpen(false); setSplitPay(true); setPaymentOpen(true); }}
            branchId={userProfile?.branch_id || null}
            appliedPromos={promo.appliedPromos}
            onApplyVoucher={handleApplyVoucher}
            onRemovePromo={promo.removePromo}
            totalPromoDiscount={totalPromoDiscount}
            member={member}
            onScanMember={() => setMemberScanOpen(true)}
            onClearMember={() => {
              setMember(null);
              setRedemption(null);
            }}
            onRedeemPoints={() => setBenefitsOpen(true)}
            onShowMemberHistory={() => setHistoryOpen(true)}
            redemption={redemption}
            onClearRedemption={() => setRedemption(null)}
            memberMinTransaction={loyaltySettings.min_transaction}
            onOpenTables={() => setTableMapOpen(true)}
            onHoldToTable={handleHoldToTable}
          />
          </section>
    );
  }

  function renderModals() {
    return (
    <>
      {!cashier && <POSPinLock branchId={userProfile?.branch_id || null} branchName={branchName} onUnlock={() => setCashier(getActiveCashier(userProfile?.branch_id || null))} />}
      <OpenShiftModal open={!!cashier && !activeShift && !shiftLoading} onOpen={handleOpenShift} />
      {!!cashier && !shiftLoading && shiftStale && activeShift && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-background/95 backdrop-blur-md p-4">
          <div className="w-full max-w-md rounded-3xl border bg-card p-6 shadow-2xl space-y-4 text-center">
            <h1 className="text-2xl font-bold">Shift Sebelumnya Belum Ditutup</h1>
            <p className="text-sm text-muted-foreground">
              Shift dibuka {new Date(activeShift.opened_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })}. Tutup shift lama dan hitung uang di laci, lalu buka kasir baru dengan modal awal hari ini.
            </p>
            <button type="button" onClick={() => navigate('/pos/cashier?tab=shift')} className="w-full rounded-xl bg-primary py-3 font-semibold text-primary-foreground">
              Tutup Shift Lama
            </button>
          </div>
        </div>
      )}
      <POSPayment
        open={paymentOpen}
        total={paymentTotal}
        methods={branchPos?.payment_methods}
        splitMode={splitPay}
        onClose={() => {
          setPaymentOpen(false);
          setSplitPay(false);
          if (pendingSplit) {
            setPendingSplit(null);
            setSplitIndex(0);
          }
        }}
        onConfirm={handlePay}
      />
      <POSTableMap
        open={tableMapOpen}
        onOpenChange={setTableMapOpen}
        branchId={userProfile?.branch_id || null}
        canManage={canManageTables}
        selectedTableId={selectedTable?.id || null}
        onSelect={handleSelectTable}
        onRecall={handleRecallTable}
      />
      <SaveHeldBillDialog open={saveHeldOpen} onOpenChange={setSaveHeldOpen} defaultLabel={customerName || ''} onSave={saveHeldBill} />
      <HeldBillsDialog open={heldOpen} onOpenChange={setHeldOpen} branchId={userProfile?.branch_id || null} onResume={resumeHeldBill} refreshKey={heldKey} />
      <POSReceipt open={!!receipt} data={receipt} onClose={() => setReceipt(null)} defaultPhone={member?.phone || receiptPhoneRef.current} branchId={userProfile?.branch_id || null} printSettings={printSettings}
        onPrint={() => receipt && safePrint(() => printReceipt(printSettings, receipt, false))}
        onPrintStickers={() => receipt && safePrint(() => printStickersOnly(printSettings, {
          ref: receipt.transaction_number, order_type: receipt.order_type, table_number: receipt.table_number || null,
          customer_name: receipt.customer_name || null, created_at: receipt.created_at, queue_number: receipt.queue_number ?? null,
          items: receipt.items.map((i) => ({ product_id: i.product_id, category: i.category, is_custom: i.is_custom, product_name: i.product_name, qty: i.qty, notes: i.notes })),
        }))}
        onPrintKitchen={() => receipt && safePrint(() => printKitchen(printSettings, {
          ref: receipt.transaction_number, order_type: receipt.order_type, table_number: receipt.table_number || null,
          customer_name: receipt.customer_name || null, created_at: receipt.created_at, queue_number: receipt.queue_number ?? null,
          items: receipt.items.map((i) => ({ product_id: i.product_id, category: i.category, is_custom: i.is_custom, product_name: i.product_name, qty: i.qty, notes: i.notes })) as any,
        }, false))}
        onVoid={() => { setReceipt(null); navigate('/pos/transactions'); }} />
      <POSPrinterSettings open={printerOpen} onOpenChange={setPrinterOpen} branchId={userProfile?.branch_id || null}
        userId={userProfile?.id} onSaved={setPrintSettings} />
      <POSShiftReport open={!!report} onOpenChange={(o) => !o && setReport(null)} shift={report?.shift || null}
        kind={report?.kind || 'X'} branchName={branchName} kasirName={cashier?.name || userProfile?.full_name || 'Kasir'} settings={printSettings} />
      <POSSplitBillDialog
        open={splitOpen}
        items={cart.items}
        total={Math.max(0, cart.totals.total - totalPromoDiscount)}
        onClose={() => setSplitOpen(false)}
        onConfirm={handleSplitConfirm}
      />
      <CloseShiftModal
        open={closeOpen}
        expectedCash={closeExpected}
        onClose={() => setCloseOpen(false)}
        onConfirm={handleCloseShift}
      />
      <CashMovementModal open={cashOpen} onClose={() => setCashOpen(false)} onSubmit={addCashMovement} />
      <POSModeDialog allowedModes={branchPos?.order_modes} open={modeOpen} onOpenChange={setModeOpen} orderType={orderType} pax={pax} externalOrderId={externalOrderId}
        onConfirm={(v) => { setOrderType(v.orderType); setPax(v.pax); setExternalOrderId(v.externalOrderId); }} />
      <POSQuickMember branchId={userProfile?.branch_id || null} cashierName={cashier?.name || userProfile?.full_name || null} open={quickMemberOpen} onOpenChange={setQuickMemberOpen} onSelect={(m) => { setMember(m); if (!customerName && m.name) setCustomerName(m.name); }} />
      <POSReportsDialog open={reportsOpen} onOpenChange={setReportsOpen} branchId={userProfile?.branch_id || null} shiftId={activeShift?.id || null} branchName={branchName} />
      <MemberScanDialog
        open={memberScanOpen}
        onOpenChange={setMemberScanOpen}
        onSelect={(m) => { setMember(m); setBenefitsOpen(true); }}
        amount={Math.max(0, cart.totals.total - totalPromoDiscount)}
      />
      <MemberBenefitsDialog
        open={benefitsOpen}
        onOpenChange={setBenefitsOpen}
        memberId={member?.id}
        memberName={member?.name}
        points={member?.points ?? 0}
        onRedeemMore={() => { setRedeemFilter('all'); setBenefitsOpen(false); setRedeemOpen(true); }}
        onDiscount={() => { setRedeemFilter('discount'); setBenefitsOpen(false); setRedeemOpen(true); }}
        onUse={(b) => { applyBenefit(b).catch((e) => toast.error(e.message || 'Gagal memakai voucher')); }}
      />
      <LoyaltyRedeemDialog
        rewardFilter={redeemFilter}
        open={redeemOpen}
        onOpenChange={setRedeemOpen}
        memberId={member?.id}
        memberPoints={member?.points ?? 0}
        amount={Math.max(0, cart.totals.total - totalPromoDiscount)}
        onRedeemed={async (r) => {
          let discount = r.discount;
          const freeProductId = (r.terms as any)?.product_id;
          if (freeProductId) {
            const { data: p } = await supabase.from('products').select('id, code, name, category, price, image_url').eq('id', freeProductId).maybeSingle();
            if (p && !cart.items.some((i) => i.product_id === p.id)) {
              cart.addItem({ product_id: p.id, product_code: (p as any).code || '', product_name: p.name, category: (p as any).category ?? null, price: Number(p.price), image_url: (p as any).image_url });
              discount = Math.min(Number((r.terms as any)?.discount_value || p.price), Number(p.price));
            }
          }
          setRedemption({ ...r, discount });
          setMember((m) => (m ? { ...m, points: r.remaining_points } : m));
        }}
      />
      <Dialog open={cfdQrOpen} onOpenChange={setCfdQrOpen}>
        <DialogContent className="max-w-sm rounded-3xl p-6 text-center space-y-4">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-center gap-2">
              <MonitorSmartphone className="h-5 w-5 text-primary" /> QR Display Pelanggan
            </DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground">
            Scan QR ini pakai kamera tablet/HP display pelanggan agar pesanan &amp; total langsung mirror secara real-time (tanpa login).
          </p>
          <div className="mx-auto w-fit rounded-2xl border bg-white p-4 shadow-inner">
            {cfdCode ? (
              <QRCodeSVG value={`${publicOrigin()}/display/${cfdCode}`} size={200} level="M" />
            ) : (
              <div className="h-[200px] w-[200px] rounded-xl bg-muted animate-pulse" />
            )}
          </div>
          <div className="rounded-xl bg-muted/60 py-2.5 px-4">
            <p className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">Atau ketik kode di {publicOrigin().replace(/^https?:\/\//, '')}/display</p>
            <p className="text-3xl font-black tracking-[0.3em] tabular-nums mt-0.5">{cfdCode || '------'}</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                if (!cfdCode) return;
                navigator.clipboard.writeText(`${publicOrigin()}/display/${cfdCode}`);
                toast.success('Link Display Pelanggan disalin');
              }}
              className="h-10 rounded-xl border bg-background hover:bg-muted text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Copy className="h-3.5 w-3.5" /> Salin Link
            </button>
            <button
              type="button"
              onClick={() => cfdCode && window.open(`${publicOrigin()}/display/${cfdCode}`, '_blank')}
              className="h-10 rounded-xl bg-primary text-primary-foreground text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Buka Preview
            </button>
          </div>
          <button
            type="button"
            onClick={() => { setCfdQrOpen(false); navigate('/pos/settings?tab=cfd'); }}
            className="text-xs text-primary font-semibold hover:underline"
          >
            Atur promo &amp; posisi layar →
          </button>
        </DialogContent>
      </Dialog>
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="w-[94vw] md:w-[80vw] max-w-none max-h-[90dvh] overflow-y-auto rounded-3xl p-5 md:p-8">
          <DialogHeader>
            <DialogTitle>Riwayat Poin {member?.name || ''}</DialogTitle>
          </DialogHeader>
          <PointsHistoryList memberId={member?.id} limit={30} />
        </DialogContent>
      </Dialog>
    </>
    );
  }
};

export default POSMain;
