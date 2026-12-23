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
  const activeIndex = Math.max(
    0,
    TABS.findIndex((t) => (t.match || [t.id]).includes(activeView))
  );

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pointer-events-none">
      {/* SVG defs: sculpted Burgundy dock curve + Gooey Blob liquid filter */}
      <svg width="0" height="0" className="absolute pointer-events-none" aria-hidden="true">
        <defs>
          <clipPath id="cx-dock-burgundy-curve" clipPathUnits="objectBoundingBox">
            <path d="M 0,0.48 Q 0,0 0.09,0 L 0.34,0 C 0.39,0 0.41,0.14 0.455,0.14 L 0.545,0.14 C 0.59,0.14 0.61,0 0.66,0 L 0.91,0 Q 1,0 1,0.48 L 1,0.52 Q 1,1 0.91,1 L 0.09,1 Q 0,1 0,0.52 Z" />
          </clipPath>
          <filter id="cx-gooey-blob">
            <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9"
              result="goo"
            />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
        </defs>
      </svg>

      <div
        className="pointer-events-auto relative mx-auto max-w-md"
        style={{
          filter: 'drop-shadow(0 14px 28px rgba(62, 5, 21, 0.34))',
        }}
      >
        {/* Subtle handle accent inside top-center curve */}
        <span
          aria-hidden
          className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 z-20 h-1 w-8 rounded-full bg-white/30"
        />

        <div
          className="relative px-2 pb-2 pt-3"
          style={{
            background: 'linear-gradient(155deg, #8A102E 0%, #5C091F 55%, #3E0515 100%)',
            clipPath: 'url(#cx-dock-burgundy-curve)',
          }}
        >
          {/* Gooey Blob Liquid Indicator Layer */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-2 bottom-2 top-3"
            style={{ filter: 'url(#cx-gooey-blob)' }}
          >
            {/* Main liquid pill */}
            <div
              className="absolute inset-y-0 left-0 w-1/4 px-1"
              style={{
                transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
                transition: 'transform 360ms cubic-bezier(0.34, 1.35, 0.64, 1)',
              }}
            >
              <div className="h-full w-full rounded-full bg-[#FFF4F2]" />
            </div>
            {/* Trailing liquid droplet (slightly slower spring creates organic gooey stretch!) */}
            <div
              className="absolute inset-y-1.5 left-0 w-1/4 px-3"
              style={{
                transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
                transition: 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <div className="h-full w-full rounded-full bg-[#FFEAE6]" />
            </div>
          </div>

          {/* Interactive Tab Buttons */}
          <div className="relative z-10 flex items-stretch justify-around">
            {TABS.map((t, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={t.id}
                  onClick={() => onNavigate(t.id)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-2 py-2 transition-colors duration-300 active:scale-[0.93]',
                    active ? 'text-[#4A0818]' : 'text-rose-100/80 hover:text-white',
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
      </div>
    </nav>
  );
}

export default BottomNavigation;
