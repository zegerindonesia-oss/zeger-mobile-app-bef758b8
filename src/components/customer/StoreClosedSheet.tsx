import { Moon } from 'lucide-react';
import { NativeBottomSheet } from './NativeBottomSheet';

export function StoreClosedSheet({ open, onClose, openTime, closeTime }: { open: boolean; onClose: () => void; openTime: string; closeTime: string }) {
  return (
    <NativeBottomSheet open={open} onClose={onClose} expandable={false}>
      <div className="text-center pb-2">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-zeger-soft">
          <Moon className="h-6 w-6 text-zeger" />
        </div>
        <h2 className="text-base font-bold text-[#2B0A12]">Mohon Maaf, Semua Store Sedang Tutup</h2>
        <p className="mt-1.5 text-sm text-muted-foreground">Kami siap melayanimu kembali saat store buka.</p>
        <p className="mt-3 inline-block rounded-full bg-zeger-soft px-3.5 py-1 text-xs font-semibold text-zeger">
          Jam buka {openTime} – {closeTime} WIB
        </p>
        <button onClick={onClose} className="cx-btn cx-btn-primary mt-5 w-full py-3 text-sm">
          Oke, mengerti
        </button>
      </div>
    </NativeBottomSheet>
  );
}
