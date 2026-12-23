import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Plus, Minus, Trash2, ShoppingCart, Tag, Split, X, Gift, History, Armchair, Save, Pencil } from 'lucide-react';
import { POSCartItem } from '@/hooks/usePOSCart';
import { AppliedPromo } from '@/hooks/usePOSPromo';
import { POSPromoDialog } from './POSPromoDialog';
import { POSVoucherInput } from './POSVoucherInput';
import { POSModifierDialog } from './POSModifierDialog';
import type { AddItemOptions } from '@/hooks/usePOSCart';

interface Totals {
  subtotal: number;
  discountItem: number;
  discountBill: number;
  serviceCharge: number;
  tax: number;
  total: number;
  itemCount: number;
}

interface Props {
  items: POSCartItem[];
  totals: Totals;
  orderType: string;
  setOrderType: (s: string) => void;
  tableNumber: string;
  setTableNumber: (s: string) => void;
  externalOrderId: string;
  setExternalOrderId: (s: string) => void;
  customerName: string;
  setCustomerName: (s: string) => void;
  discountBill: number;
  setDiscountBill: (n: number) => void;
  updateQty: (id: string, qty: number) => void;
  updateNotes: (id: string, notes: string) => void;
  setItemDiscount: (id: string, d: number) => void;
  removeItem: (id: string) => void;
  onClear: () => void;
  onPay: () => void;
  onSplit: () => void;
  branchId: string | null;
  appliedPromos: AppliedPromo[];
  onApplyVoucher: (code: string) => Promise<{ ok: boolean; message: string }>;
  onRemovePromo: (id: string) => void;
  totalPromoDiscount: number;
  member?: { id: string; name: string | null; member_code: string | null; points: number | null } | null;
  onScanMember?: () => void;
  onClearMember?: () => void;
  onRedeemPoints?: () => void;
  onShowMemberHistory?: () => void;
  redemption?: { code: string; discount: number; reward_name: string } | null;
  onClearRedemption?: () => void;
  memberMinTransaction?: number;
  onOpenTables?: () => void;
  onHoldToTable?: () => void;
  updateLine?: (id: string, opts: AddItemOptions) => void;
}

export const POSCart = ({
  items, totals, orderType, setOrderType, tableNumber, setTableNumber,
  externalOrderId, setExternalOrderId, customerName, setCustomerName,
  discountBill, setDiscountBill, updateQty, updateNotes, setItemDiscount,
  removeItem, onClear, onPay, onSplit, branchId,
  appliedPromos, onApplyVoucher, onRemovePromo, totalPromoDiscount,
  member, onScanMember, onClearMember, onRedeemPoints, onShowMemberHistory,
  redemption, onClearRedemption, memberMinTransaction = 0, onOpenTables, onHoldToTable, updateLine,
}: Props) => {
  const fmt = (n: number) => `Rp${Math.round(n).toLocaleString('id-ID')}`;
  const showExternal = ['gofood', 'grabfood', 'shopeefood'].includes(orderType);
  const showTable = orderType === 'dine_in';

  const [promoDialogScope, setPromoDialogScope] = useState<'item' | 'bill' | null>(null);
  const [promoDialogTarget, setPromoDialogTarget] = useState<POSCartItem | null>(null);
  const [showAdjust, setShowAdjust] = useState(false);
  const [editing, setEditing] = useState<POSCartItem | null>(null);
  const editProduct = useMemo(() => editing ? { id: editing.product_id, code: editing.product_code, name: editing.product_name, price: editing.base_price ?? editing.price, category: editing.category, brand: editing.brand, sub_category: editing.sub_category, modifier_group_ids: editing.modifier_group_ids, custom_options: editing.custom_options } : null, [editing]);
  const editInitial = useMemo(() => editing ? { qty: editing.qty, modifiers: editing.modifiers || [], notes: editing.notes } : null, [editing]);

  const voucher = appliedPromos.find((p) => p.source === 'voucher');
  const redemptionDiscount = redemption?.discount || 0;
  const finalTotal = Math.max(0, totals.total - totalPromoDiscount - redemptionDiscount);
  const belowEarnMin = !!member && !redemption && memberMinTransaction > 0 && finalTotal > 0 && finalTotal < memberMinTransaction;

  const handlePromoApply = (data: { type: 'percentage' | 'fixed'; value: number; computed: number; name: string }) => {
    if (promoDialogScope === 'item' && promoDialogTarget) {
      // discount per unit
      const perUnit = data.computed / promoDialogTarget.qty;
      setItemDiscount(promoDialogTarget.line_id, Math.round(perUnit));
    } else if (promoDialogScope === 'bill') {
      setDiscountBill(data.computed);
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-white/85 backdrop-blur-xl p-2 rounded-[2rem]">
      {/* SVG clipPaths for organic curved notches matching Customer Display */}
      <svg width="0" height="0" className="absolute pointer-events-none" aria-hidden="true">
        <defs>
          <clipPath id="pos-cart-burgundy-curve" clipPathUnits="objectBoundingBox">
            <path d="M 0,0.045 Q 0,0 0.08,0 L 0.29,0 C 0.35,0 0.36,0.026 0.42,0.026 L 0.58,0.026 C 0.64,0.026 0.65,0 0.71,0 L 0.92,0 Q 1,0 1,0.045 L 1,0.955 Q 1,1 0.92,1 L 0.08,1 Q 0,1 0,0.955 Z" />
          </clipPath>
          <clipPath id="pos-cart-blush-curve" clipPathUnits="objectBoundingBox">
            <path d="M 0,0.14 Q 0,0 0.09,0 L 0.28,0 C 0.35,0 0.36,0.08 0.43,0.08 L 0.57,0.08 C 0.64,0.08 0.65,0 0.72,0 L 0.91,0 Q 1,0 1,0.14 L 1,0.86 Q 1,1 0.91,1 L 0.72,1 C 0.65,1 0.64,0.92 0.57,0.92 L 0.43,0.92 C 0.36,0.92 0.35,1 0.28,1 L 0.09,1 Q 0,1 0,0.86 Z" />
          </clipPath>
        </defs>
      </svg>

      {/* Upper Clean White Shelf */}
      <div className="shrink-0 px-2.5 pt-2 pb-2.5">
        <div className="flex items-center justify-between mb-2.5">
          <div>
            <h3 className="font-bold text-[#2B0A12] flex items-center gap-2">
              <span className="h-8 w-8 rounded-xl bg-gradient-to-br from-primary to-[#6E0D25] text-white flex items-center justify-center shadow-sm">
                <ShoppingCart className="h-4 w-4" />
              </span>
              Pesanan Saat Ini
            </h3>
            <p className="text-[11px] text-[#7D5861] mt-0.5 ml-10">{totals.itemCount} item dipilih</p>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-8 min-w-8 px-2.5 rounded-full bg-[#FFE2C8] text-[#4A0818] text-xs font-bold pos-number flex items-center justify-center shadow-sm">
              {totals.itemCount}
            </span>
            {items.length > 0 && (
              <Button size="icon" variant="ghost" className="h-8 w-8 rounded-full text-destructive hover:bg-destructive/10" onClick={onClear} title="Kosongkan pesanan">
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>
        {showTable && onOpenTables && (
          <div className="flex gap-2">
            <Button
              size="sm"
              variant={tableNumber ? 'default' : 'outline'}
              className="flex-1 h-9 justify-start rounded-full border-[#6E0D25]/20 text-[#3D0614]"
              onClick={onOpenTables}
            >
              <Armchair className="h-4 w-4 mr-1.5" /> {tableNumber ? `Meja ${tableNumber}` : 'Pilih Meja'}
            </Button>
          </div>
        )}
        {member && (
          <div className="mt-2 rounded-2xl border border-[#6E0D25]/15 bg-[#FFF5F4] px-3 py-2">
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#3D0614] truncate">{member.name || 'Member'}</div>
                <div className="text-[10px] text-[#7D5861]">{member.member_code} • {member.points ?? 0} poin</div>
              </div>
              <Button size="sm" variant="ghost" className="h-6 px-2 text-[#6E0D25] hover:bg-[#6E0D25]/10" onClick={onClearMember}>
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              <Button size="sm" variant="outline" className="h-7 rounded-full text-[11px] bg-white border-[#6E0D25]/15 text-[#3D0614]" onClick={onRedeemPoints}>
                <Gift className="mr-1 h-3 w-3 text-primary" /> Benefit & Voucher
              </Button>
              <Button size="sm" variant="outline" className="h-7 rounded-full text-[11px] bg-white border-[#6E0D25]/15 text-[#3D0614]" onClick={onShowMemberHistory}>
                <History className="mr-1 h-3 w-3 text-[#6E0D25]" /> Riwayat
              </Button>
            </div>
            {belowEarnMin && (
              <p className="mt-1.5 text-[10px] text-[#7D5861]">
                Info: belanja &lt; {fmt(memberMinTransaction)} tidak mendapat poin baru (tetap bisa bayar / tukar poin).
              </p>
            )}
          </div>
        )}
      </div>

      {/* Subtle pill handle sitting right above the sculpted burgundy dip */}
      <div className="shrink-0 flex justify-center -mb-2 z-10 pointer-events-none">
        <span className="h-1 w-10 rounded-full bg-[#6E0D25]/20" />
      </div>

      {/* Sculpted Burgundy Liquid-Glass Cart Body */}
      <div
        className="flex-1 min-h-0 flex flex-col overflow-hidden text-white pt-5 pb-3 px-3 gap-2.5"
        style={{
          background: 'linear-gradient(158deg, #8A102E 0%, #5C091F 52%, #3E0515 100%)',
          clipPath: 'url(#pos-cart-burgundy-curve)',
        }}
      >
        {/* Scrollable Cart Items */}
        <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-2 custom-scroll">
          {items.length === 0 ? (
            <div className="h-full min-h-40 flex flex-col items-center justify-center text-center text-rose-100/80">
              <div className="h-14 w-14 rounded-2xl bg-white/12 border border-white/15 flex items-center justify-center mb-3">
                <ShoppingCart className="h-6 w-6 text-rose-100/70" />
              </div>
              <div className="font-semibold text-white">Keranjang masih kosong</div>
              <div className="text-xs text-rose-200/75 mt-1">Pilih menu dari katalog</div>
            </div>
          ) : (
            items.map((it) => (
              <div
                key={it.line_id}
                className="rounded-2xl border border-white/15 bg-white/[0.10] backdrop-blur-md px-3 py-2.5 space-y-2 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="text-[15px] font-bold leading-tight text-white">{it.product_name}</div>
                    {it.modifiers && it.modifiers.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {it.modifiers.map((m) => (
                          <span key={m} className="text-[10px] px-2 py-0.5 rounded-full bg-white/15 text-[#FFE2C8] font-semibold">
                            {m}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="text-xs text-rose-100/80 mt-0.5">{fmt(it.price)} × {it.qty}</div>
                    {it.discount_item > 0 && (
                      <div className="text-xs font-semibold text-emerald-300">
                        Diskon: -{fmt(it.discount_item * it.qty)}
                      </div>
                    )}
                  </div>
                  <div className="flex gap-1 shrink-0">
                    {updateLine && !it.bundle_id && !it.is_custom && (
                      <Button size="icon" variant="ghost" className="pos-3d-icon-sm bg-gradient-to-br from-amber-400 to-amber-500 text-white hover:opacity-90" title="Edit pesanan" onClick={() => setEditing(it)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    <Button size="icon" variant="ghost" className="pos-3d-icon-sm bg-gradient-to-br from-rose-500 to-red-600 text-white hover:opacity-90" title="Hapus" onClick={() => removeItem(it.line_id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                    {!it.bundle_id && it.price > 0 && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="pos-3d-icon-sm bg-white/20 hover:bg-white/30 text-white border border-white/20"
                        title="Diskon item"
                        onClick={() => {
                          setPromoDialogTarget(it);
                          setPromoDialogScope('item');
                        }}
                      >
                        <Tag className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1 rounded-full bg-white/15 p-0.5 border border-white/15">
                    <Button size="icon" variant="ghost" className="h-7 w-7 rounded-full bg-white text-[#4A0818] hover:bg-rose-50 shadow-sm" onClick={() => updateQty(it.line_id, it.qty - 1)}>
                      <Minus className="h-3.5 w-3.5" />
                    </Button>
                    <span className="w-8 text-center text-sm font-bold text-white pos-number">{it.qty}</span>
                    <Button size="icon" variant="ghost" className="h-7 w-7 rounded-full bg-white text-[#4A0818] hover:bg-rose-50 shadow-sm" onClick={() => updateQty(it.line_id, it.qty + 1)}>
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <div className="rounded-full bg-white text-[#4A0818] px-3 py-1 pos-number text-sm font-bold shadow-sm">
                    {fmt(it.price * it.qty - it.discount_item * it.qty)}
                  </div>
                </div>
                <Input
                  className="h-8 rounded-xl bg-white/95 border-white/70 text-xs font-medium text-[#3D0614] placeholder:text-[#8E6570] focus-visible:bg-white focus-visible:ring-[#FFE2C8]"
                  placeholder="Catatan (less sugar, no ice...)"
                  value={it.notes}
                  onChange={(e) => updateNotes(it.line_id, e.target.value)}
                />
              </div>
            ))
          )}
        </div>

        {/* Sculpted Blush-Cream Summary & Voucher Card (High-Contrast Light Surface) */}
        <div
          className="shrink-0 px-4 py-3.5 space-y-2 text-[#3D0614]"
          style={{
            background: 'linear-gradient(145deg, rgba(255, 246, 245, 0.97) 0%, rgba(255, 232, 229, 0.94) 100%)',
            clipPath: 'url(#pos-cart-blush-curve)',
          }}
        >
          <button
            type="button"
            onClick={() => setShowAdjust((v) => !v)}
            className="w-full flex items-center justify-between rounded-full bg-white/90 border border-[#6E0D25]/10 px-3.5 h-8 text-xs font-bold text-[#3D0614] shadow-sm"
          >
            <span className="flex items-center gap-1.5"><Tag className="h-3.5 w-3.5 text-primary" /> Voucher &amp; Diskon</span>
            <span className="text-[#7D4B56]">{showAdjust ? 'Tutup ▲' : 'Buka ▼'}</span>
          </button>
          {showAdjust && (
            <div className="space-y-2 pt-1">
              <POSVoucherInput
                branchId={branchId}
                subtotal={totals.subtotal}
                voucher={voucher}
                onApply={onApplyVoucher}
                onRemove={onRemovePromo}
              />
              <div className="flex items-center gap-2">
                <Label className="text-xs font-semibold text-[#3D0614] flex-shrink-0">Diskon Bill</Label>
                <Input
                  type="number"
                  className="h-8 text-sm bg-white border-[#6E0D25]/20 text-[#3D0614]"
                  value={discountBill || ''}
                  onChange={(e) => setDiscountBill(Number(e.target.value) || 0)}
                />
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 bg-white border-[#6E0D25]/20 text-[#3D0614]"
                  onClick={() => {
                    setPromoDialogTarget(null);
                    setPromoDialogScope('bill');
                  }}
                >
                  <Tag className="h-3 w-3" />
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-1 text-xs md:text-sm">
            <div className="flex justify-between text-[#7D4B56]">
              <span>Subtotal</span>
              <span className="font-semibold pos-number text-[#3D0614]">{fmt(totals.subtotal)}</span>
            </div>
            {totals.discountItem > 0 && (
              <div className="flex justify-between font-semibold text-emerald-700">
                <span>Diskon Item</span>
                <span className="pos-number">-{fmt(totals.discountItem)}</span>
              </div>
            )}
            {totals.discountBill > 0 && (
              <div className="flex justify-between font-semibold text-emerald-700">
                <span>Diskon Bill</span>
                <span className="pos-number">-{fmt(totals.discountBill)}</span>
              </div>
            )}
            {voucher && (
              <div className="flex justify-between font-semibold text-emerald-700">
                <span>Voucher ({voucher.voucher_code})</span>
                <span className="pos-number">-{fmt(voucher.computed_amount)}</span>
              </div>
            )}
            {redemption && (
              <div className="flex justify-between font-semibold text-emerald-700">
                <span className="flex items-center gap-1">
                  Tukar Poin ({redemption.code})
                  <Button size="icon" variant="ghost" className="h-4 w-4 text-[#6E0D25]" onClick={onClearRedemption}>
                    <X className="h-3 w-3" />
                  </Button>
                </span>
                <span className="pos-number">-{fmt(redemption.discount)}</span>
              </div>
            )}
            {totals.serviceCharge > 0 && (
              <div className="flex justify-between text-[#7D4B56]">
                <span>Service ({Math.round((totals.serviceCharge / Math.max(1, totals.subtotal - totals.discountItem - totals.discountBill)) * 100)}%)</span>
                <span className="pos-number">{fmt(totals.serviceCharge)}</span>
              </div>
            )}
            {totals.tax > 0 && (
              <div className="flex justify-between text-[#7D4B56]">
                <span>Pajak</span>
                <span className="pos-number">{fmt(totals.tax)}</span>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Actions inside Burgundy */}
        <div className="shrink-0 space-y-2 pt-0.5">
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="ghost"
              className="h-10 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/20 font-semibold text-xs disabled:opacity-40"
              disabled={items.length === 0 || !onHoldToTable}
              onClick={onHoldToTable}
            >
              <Save className="h-3.5 w-3.5 mr-1.5" /> Simpan
            </Button>
            <Button
              variant="ghost"
              className="h-10 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/20 font-semibold text-xs disabled:opacity-40"
              disabled={items.length < 2}
              onClick={onSplit}
            >
              <Split className="h-3.5 w-3.5 mr-1.5" /> Split Bill
            </Button>
          </div>
          <button
            type="button"
            disabled={items.length === 0}
            onClick={onPay}
            className="w-full h-14 rounded-full bg-gradient-to-r from-[#FFF9F8] to-[#FFEBE8] hover:from-white hover:to-[#FFF0EE] text-[#3D0614] text-base font-extrabold shadow-xl border border-white flex items-center justify-between pl-5 pr-2 transition-all active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none"
          >
            <span>{finalTotal === 0 && redemption ? 'Tukar Poin' : 'Bayar'}</span>
            <span className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#9E1432] to-[#5C091F] text-white px-4 py-2 pos-number text-lg font-bold shadow-md">
              {fmt(finalTotal)} <span className="opacity-80">›</span>
            </span>
          </button>
        </div>
      </div>

      <POSPromoDialog
        open={promoDialogScope !== null}
        scope={promoDialogScope || 'bill'}
        baseAmount={
          promoDialogScope === 'item' && promoDialogTarget
            ? promoDialogTarget.price * promoDialogTarget.qty
            : Math.max(0, totals.subtotal - totals.discountItem)
        }
        itemName={promoDialogTarget?.product_name}
        onClose={() => setPromoDialogScope(null)}
        onApply={handlePromoApply}
      />
      <POSModifierDialog
        product={editProduct}
        initial={editInitial}
        onClose={() => setEditing(null)}
        onConfirm={(opts) => { if (editing && updateLine) updateLine(editing.line_id, opts); setEditing(null); }}
      />
    </div>
  );
};
