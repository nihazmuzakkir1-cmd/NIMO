import { Heart, Home, LayoutGrid, ShoppingCart, User } from 'lucide-react';
import { AppView } from '../types/store';

interface MobileBottomNavProps {
  currentView: AppView;
  cartCount: number;
  onNavigate: (view: AppView) => void;
}

export function MobileBottomNav({
  currentView,
  cartCount,
  onNavigate,
}: MobileBottomNavProps) {
  const tabs: {
    label: string;
    view: AppView;
    icon: typeof Home;
    badge?: number;
  }[] = [
    { label: 'Home', view: 'home', icon: Home },
    { label: 'Categories', view: 'shop', icon: LayoutGrid },
    { label: 'Wishlist', view: 'wishlist', icon: Heart },
    { label: 'Account', view: 'account', icon: User },
    { label: 'Cart', view: 'cart', icon: ShoppingCart, badge: cartCount },
  ];

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[56px] bg-white/95 backdrop-blur-md border-t border-slate-200 px-1 shadow-[0_-2px_10px_rgba(15,23,42,0.05)]"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="grid grid-cols-5 h-full items-center">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive =
            currentView === tab.view ||
            (tab.view === 'shop' && currentView === 'product') ||
            (tab.view === 'account' &&
              (currentView === 'orders' ||
                currentView === 'support' ||
                currentView === 'delivery' ||
                currentView === 'wheel' ||
                currentView === 'card' ||
                currentView === 'refer'));

          return (
            <button
              key={tab.view}
              type="button"
              onClick={() => onNavigate(tab.view)}
              className={`min-h-[44px] flex flex-col items-center justify-center relative transition-colors cursor-pointer ${
                isActive ? 'text-[#2874F0] font-semibold' : 'text-slate-500 hover:text-slate-900'
              }`}
              aria-current={isActive ? 'page' : undefined}
            >
              <div className="relative">
                <Icon className="w-[19px] h-[19px]" strokeWidth={isActive ? 2.25 : 1.75} />
                {typeof tab.badge === 'number' && tab.badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#2874F0] text-white text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums">
                    {tab.badge > 9 ? '9+' : tab.badge}
                  </span>
                )}
              </div>
              <span className="text-[10px] leading-tight mt-0.5 tracking-tight">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
