import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ZegerLogo } from "@/components/ui/zeger-logo";
import { Bell, Bike, Search, User } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface Profile {
  id: string;
  role: string;
  branch_id: string | null;
  full_name: string;
  delivery_enabled?: boolean | null;
}

interface Branch {
  id: string;
  name: string;
  code: string;
  address: string | null;
  branch_type: string;
}

interface MobileHeaderProps {
  onToggleSidebar?: () => void;
  profile: Profile | null;
  branch: Branch | null;
  pendingOrdersCount?: number;
}

export const MobileHeader = ({ profile, branch, pendingOrdersCount = 0 }: MobileHeaderProps) => {
  const [deliveryOn, setDeliveryOn] = useState<boolean>(profile?.delivery_enabled ?? true);
  const [savingDelivery, setSavingDelivery] = useState(false);

  useEffect(() => {
    if (profile && typeof profile.delivery_enabled === 'boolean') {
      setDeliveryOn(profile.delivery_enabled);
    }
  }, [profile?.id, profile?.delivery_enabled]);

  const toggleDelivery = async () => {
    if (savingDelivery) return;
    const next = !deliveryOn;
    setDeliveryOn(next);
    setSavingDelivery(true);
    try {
      const { error } = await (supabase as any).rpc('set_rider_delivery_enabled', { _enabled: next });
      if (error) throw error;
      toast.success(
        next
          ? 'Delivery ON — kamu sekarang tampil di aplikasi customer'
          : 'Delivery OFF — kamu disembunyikan dari daftar rider customer'
      );
    } catch (e: any) {
      setDeliveryOn(!next);
      toast.error('Gagal mengubah status delivery: ' + (e?.message || 'coba lagi'));
    } finally {
      setSavingDelivery(false);
    }
  };

  const handleProfileClick = () => {
    window.location.href = '/mobile-seller?tab=profile';
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-40 rounded-b-3xl border-b border-border/60 bg-background/90 px-3.5 py-2.5 shadow-sm backdrop-blur-xl">
      <div className="flex items-center justify-between gap-2">
        {/* Left side */}
        <div className="flex items-center gap-2 min-w-0">
          <ZegerLogo className="w-7 h-7 text-primary shrink-0" />
          <div className="leading-tight min-w-0">
            <h1 className="text-sm font-bold text-gray-900">Zeger</h1>
            {branch && (
              <p className="text-[10px] text-gray-500 truncate max-w-[110px] sm:max-w-[160px]">{branch.name}</p>
            )}
          </div>
        </div>

        {/* Center - Search (hidden on mobile) */}
        <div className="hidden md:flex items-center flex-1 max-w-md mx-4">
          <div className="relative w-full">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Cari produk, pelanggan..."
              className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
            />
          </div>
        </div>

        {/* Right side: Delivery On/Off Toggle + Bell + Profile */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={deliveryOn}
            disabled={savingDelivery}
            onClick={toggleDelivery}
            title={deliveryOn ? 'Delivery aktif — klik untuk mematikan' : 'Delivery nonaktif — klik untuk mengaktifkan'}
            className={cn(
              'relative inline-flex items-center gap-1.5 rounded-full pl-2.5 pr-1.5 h-8 text-[11px] font-extrabold transition-all duration-300 shadow-inner active:scale-95 border',
              deliveryOn
                ? 'bg-emerald-500 text-white border-emerald-600/30 shadow-emerald-600/20'
                : 'bg-rose-950/90 text-rose-100 border-rose-900/40',
              savingDelivery && 'opacity-70'
            )}
          >
            <Bike className="h-3.5 w-3.5 shrink-0" />
            <span className="leading-none whitespace-nowrap">
              {deliveryOn ? 'Delivery ON' : 'Delivery OFF'}
            </span>
            <span
              className={cn(
                'ml-0.5 flex h-5 w-9 items-center rounded-full p-0.5 transition-colors duration-300',
                deliveryOn ? 'bg-white/25 justify-end' : 'bg-white/15 justify-start'
              )}
            >
              <span className="h-4 w-4 rounded-full bg-white shadow-md transition-transform duration-300" />
            </span>
          </button>

          <Button variant="ghost" size="icon" className="relative h-8 w-8 rounded-full">
            <Bell className="h-4 w-4" />
            {pendingOrdersCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 bg-primary text-white text-[10px] rounded-full h-4 w-4 flex items-center justify-center animate-pulse">
                {pendingOrdersCount}
              </span>
            )}
          </Button>
          
          <div className="flex items-center gap-1.5">
            <div className="hidden sm:block text-right">
              <p className="text-sm font-medium text-gray-900">
                {profile?.full_name || 'User'}
              </p>
              <p className="text-xs text-gray-500 capitalize">
                {profile?.role || 'Rider'}
              </p>
            </div>
            <Button 
              variant="ghost" 
              size="icon" 
              className="h-8 w-8 rounded-full"
              onClick={handleProfileClick}
            >
              <User className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
};
