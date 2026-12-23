import { Home, Ticket, ReceiptText, User } from 'lucide-react';
import { cn } from '@/lib/utils';

interface BottomNavigationProps {
  activeView: string;
  activeOrdersCount: number;
  onNavigate: (view: string) => void;
}

const TABS = [
  { id: 'home', label: 'Home', icon: Home, match: ['home', 'menu', 'outlets', 'map', 'street', 'product-detail'] },
  { id: 'vouchers', label: 'Voucher', icon: Ticket, match: ['vouchers', 'promo-reward', 'loyalty', 'subscription', 'referral'] },
  { id: 'orders', label: 'Pesanan', icon: ReceiptText, match: ['orders', 'order-tracking'] },
  { id: 'profile', label: 'Akun', icon: User, match: ['profile', 'care', 'notifications'] },
];

export function BottomNavigation({ activeView, activeOrdersCount, onNavigate }: BottomNavigationProps) {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pointer-events-none">
      {/* SVG clipPath for organic sculpted Burgundy dock notch ("burgundy berlekuk") */}
      <svg width="0" height="0" className="absolute pointer-events-none" aria-hidden="true">
        <defs>
          <clipPath id="cx-dock-burgundy-curve" clipPathUnits="objectBoundingBox">
            <path d="M 0,0.48 Q 0,0 0.09,0 L 0.34,0 C 0.39,0 0.41,0.14 0.455,0.14 L 0.545,0.14 C 0.59,0.14 0.61,0 0.66,0 L 0.91,0 Q 1,0 1,0.48 L 1,0.52 Q 1,1 0.91,1 L 0.09,1 Q 0,1 0,0.52 Z" />
          </clipPath>
        </defs>
      </svg>

      <div
        className="pointer-events-auto relative mx-auto max-w-md"
        style={{
          filter: 'drop-shadow(0 14px 28px rgba(62, 5, 21, 0.34))',
        }}
      >
        {/* Subtle handle accent sitting neatly inside the top-center curve */}
        <span
          aria-hidden
          className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 z-10 h-1 w-8 rounded-full bg-white/30"
        />

        <div
          className="flex items-stretch justify-around px-2 pb-2 pt-3"
          style={{
            background: 'linear-gradient(155deg, #8A102E 0%, #5C091F 55%, #3E0515 100%)',
            clipPath: 'url(#cx-dock-burgundy-curve)',
          }}
        >
          {TABS.map((t) => {
            const active = (t.match || [t.id]).includes(activeView);
            return (
              <button
                key={t.id}
                onClick={() => onNavigate(t.id)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-2 py-2 transition-all duration-300 ease-out active:scale-[0.93]',
                  active
                    ? 'bg-gradient-to-b from-[#FFF9F8] to-[#FFEAE6] text-[#4A0818] shadow-md'
                    : 'text-rose-100/80 hover:text-white',
                )}
              >
                <span className="relative">
                  <t.icon
                    className={cn(
                      'h-[21px] w-[21px] transition-transform duration-300',
                      active && 'scale-110 text-[#6E0D25]'
                    )}
                    strokeWidth={active ? 2.5 : 2}
                  />
                  {t.id === 'orders' && activeOrdersCount > 0 && (
                    <span
                      className={cn(
                        'absolute -right-2.5 -top-1.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full px-1 text-[10px] font-extrabold shadow-sm',
                        active
                          ? 'bg-[#6E0D25] text-white'
                          : 'bg-[#FFE2C8] text-[#4A0818]'
                      )}
                    >
                      {activeOrdersCount > 9 ? '9+' : activeOrdersCount}
                    </span>
                  )}
                </span>
                <span className={cn('relative text-[10.5px] leading-none', active ? 'font-extrabold text-[#4A0818]' : 'font-medium')}>
                  {t.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}

export default BottomNavigation;
