import {
  Bell,
  ChevronDown,
  Clapperboard,
  Gift,
  Heart,
  MapPin,
  Search,
  ShoppingCart,
  Sparkles,
  Truck,
  User,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../context/StoreContext';
import { AppView, Product } from '../types/store';
import { formatINR, validateGoalparaDeliveryLocationInput } from '../utils/format';
import { NimoLogo } from './NimoLogo';
import { ProductMedia } from './ProductMedia';

interface NavbarProps {
  currentView: AppView;
  cartCount: number;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSubmitSearch: (q: string) => void;
  onSelectProduct: (product: Product) => void;
  onNavigate: (view: AppView) => void;
}

const LOCATION_PRESETS = ['Takimari', 'Lakhipur 783129', 'Goalpara 783101', 'Dudhnai 783124'];

export function Navbar({
  currentView,
  cartCount,
  searchQuery,
  onSearchChange,
  onSubmitSearch,
  onSelectProduct,
  onNavigate,
}: NavbarProps) {
  const {
    products,
    currentUser,
    activeMemberCard,
    pendingMemberCard,
    reels,
    luckyWheelSettings,
    wheelStatus,
    myUnusedCoupons,
    wishlistIds,
    customerOrders,
    deliveryLocation,
    setDeliveryLocation,
    unreadDeliveryAssignmentCount,
  } = useStore();

  const [showLocationMenu, setShowLocationMenu] = useState(false);
  const [customLocation, setCustomLocation] = useState(deliveryLocation);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [showNotifications, setShowNotifications] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);

  const locationRef = useRef<HTMLDivElement>(null);
  const notifyRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (locationRef.current && !locationRef.current.contains(target)) {
        setShowLocationMenu(false);
      }
      if (notifyRef.current && !notifyRef.current.contains(target)) {
        setShowNotifications(false);
      }
      if (searchRef.current && !searchRef.current.contains(target)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const searchSuggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.colors.some((c) => c.name.toLowerCase().includes(q))
      )
      .slice(0, 5);
  }, [products, searchQuery]);

  const activeReelsCount = useMemo(() => reels.filter((r) => r.active).length, [reels]);

  const notifications = useMemo(() => {
    const list: {
      id: string;
      title: string;
      subtitle: string;
      actionView: AppView;
    }[] = [];

    if (unreadDeliveryAssignmentCount > 0) {
      list.push({
        id: 'notif-delivery',
        title: `${unreadDeliveryAssignmentCount} New Delivery Assignment${
          unreadDeliveryAssignmentCount > 1 ? 's' : ''
        }`,
        subtitle: 'Open Delivery Boy dashboard to accept or inspect order.',
        actionView: 'delivery',
      });
    }

    if (luckyWheelSettings.enabled && (wheelStatus.canSpin || !currentUser)) {
      list.push({
        id: 'notif-wheel',
        title: 'Lucky Wheel: Spin & Win Rewards',
        subtitle: 'Spin daily to win instant coupon codes or Bonus Wallet cash.',
        actionView: 'wheel',
      });
    }

    if (myUnusedCoupons.length > 0) {
      list.push({
        id: 'notif-coupons',
        title: `${myUnusedCoupons.length} Reward Coupon${
          myUnusedCoupons.length > 1 ? 's' : ''
        } Ready`,
        subtitle: `Apply code ${myUnusedCoupons[0].code} during checkout.`,
        actionView: 'account',
      });
    }

    if (activeReelsCount > 0) {
      list.push({
        id: 'notif-reels',
        title: `Watch ${activeReelsCount} New Product Reel${activeReelsCount > 1 ? 's' : ''}`,
        subtitle: 'Short style clips straight from our studio — tap to shop looks.',
        actionView: 'reels',
      });
    }

    if (activeMemberCard) {
      list.push({
        id: 'notif-card-active',
        title: `${activeMemberCard.discountPercent}% Member Card Active (${activeMemberCard.memberId})`,
        subtitle: 'Automatic discount applies across eligible Nimo items.',
        actionView: 'card',
      });
    } else if (pendingMemberCard) {
      list.push({
        id: 'notif-card-pending',
        title: `Member Card ${pendingMemberCard.memberId} Pending Approval`,
        subtitle: 'Admin will verify payment and activate your member offer soon.',
        actionView: 'card',
      });
    }

    if (currentUser?.role === 'customer' && (currentUser.bonusBalance ?? 0) > 0) {
      list.push({
        id: 'notif-bonus-wallet',
        title: `${formatINR(currentUser.bonusBalance ?? 0)} Bonus Wallet Ready`,
        subtitle: 'Redeem your bonus wallet balance at checkout.',
        actionView: 'refer',
      });
    }

    const latestOrder = customerOrders[0];
    if (latestOrder) {
      list.push({
        id: `notif-order-${latestOrder.id}`,
        title: `Order ${latestOrder.id} · ${latestOrder.status}`,
        subtitle: `${latestOrder.trackingNumber ? `${latestOrder.trackingNumber} · ` : ''}${formatINR(latestOrder.total)}`,
        actionView: 'orders',
      });
    }

    return list;
  }, [
    unreadDeliveryAssignmentCount,
    luckyWheelSettings.enabled,
    wheelStatus.canSpin,
    myUnusedCoupons,
    activeReelsCount,
    activeMemberCard,
    pendingMemberCard,
    currentUser,
    customerOrders,
  ]);

  // Customer-facing navigation strictly excludes Admin Portal links
  const navItems: { label: string; view: AppView }[] = [
    { label: 'Home', view: 'home' },
    { label: 'Categories', view: 'shop' },
    { label: 'Reels', view: 'reels' },
    { label: 'Spin & Win', view: 'wheel' },
    { label: activeMemberCard ? 'My Card' : 'Offer Card', view: 'card' },
    { label: 'Refer & Earn', view: 'refer' },
    { label: 'Orders', view: 'orders' },
    {
      label:
        unreadDeliveryAssignmentCount > 0
          ? `Delivery Boy (${unreadDeliveryAssignmentCount})`
          : 'Delivery Boy',
      view: 'delivery',
    },
    { label: 'Support', view: 'support' },
  ];

  const handleSearchFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchFocused(false);
    onSubmitSearch(searchQuery);
  };

  return (
    <>
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-[0_1px_4px_rgba(15,23,42,0.04)]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6">
          {/* Primary Row: Logo + Location + Search (Desktop) + Bell + Wishlist (Desktop) + Account + Cart */}
          <div className="h-12 md:h-14 flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => onNavigate('home')}
                className="min-h-[40px] flex items-center text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2874F0] rounded-md shrink-0 cursor-pointer"
                aria-label="Go to Nimo Home"
              >
                <NimoLogo />
              </button>

              {/* Location Selector: Deliver to Takimari */}
              <div className="relative" ref={locationRef}>
                <button
                  type="button"
                  onClick={() => {
                    setCustomLocation(deliveryLocation);
                    setShowLocationMenu((prev) => !prev);
                    setShowNotifications(false);
                  }}
                  className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#EFF6FF] hover:bg-blue-100/80 text-[#1D4ED8] text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer max-w-[145px] sm:max-w-[210px]"
                  aria-label={`Change delivery location, currently Deliver to ${deliveryLocation}`}
                >
                  <MapPin className="w-3.5 h-3.5 shrink-0 text-[#2874F0]" />
                  <span className="truncate">Deliver to {deliveryLocation}</span>
                  <ChevronDown className="w-3 h-3 shrink-0 opacity-75" />
                </button>

                {showLocationMenu && (
                  <div className="absolute left-0 top-full mt-1.5 w-72 rounded-xl bg-white border border-slate-200 shadow-lg p-3 z-50 space-y-2.5">
                    <div>
                      <p className="text-xs font-semibold text-slate-900">
                        Select Delivery Location
                      </p>
                      <p className="text-[11px] text-[#1D4ED8] font-medium mt-0.5">
                        Delivery available in Goalpara District, Assam only
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {LOCATION_PRESETS.map((loc) => (
                        <button
                          key={loc}
                          type="button"
                          onClick={() => {
                            setLocationError(null);
                            setDeliveryLocation(loc);
                            setCustomLocation(loc);
                            setShowLocationMenu(false);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                            deliveryLocation === loc
                              ? 'bg-[#2874F0] text-white border-[#2874F0]'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-[#2874F0]'
                          }`}
                        >
                          {loc}
                        </button>
                      ))}
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const check = validateGoalparaDeliveryLocationInput(customLocation);
                        if (!check.valid) {
                          setLocationError(
                            check.reason ||
                              'Delivery is available in Goalpara district only.'
                          );
                          return;
                        }
                        setLocationError(null);
                        setDeliveryLocation(check.normalized);
                        setShowLocationMenu(false);
                      }}
                      className="space-y-1.5 pt-1"
                    >
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={customLocation}
                          onChange={(e) => {
                            setCustomLocation(e.target.value);
                            if (locationError) setLocationError(null);
                          }}
                          placeholder="Goalpara town or PIN (7831xx)"
                          className="flex-1 min-h-[36px] px-2.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                        />
                        <button
                          type="submit"
                          className="min-h-[36px] px-3 rounded-lg bg-[#2874F0] text-white text-xs font-semibold hover:bg-[#1E5FCC] cursor-pointer"
                        >
                          Apply
                        </button>
                      </div>
                      {locationError && (
                        <p className="text-[11px] text-red-600 leading-snug">
                          {locationError}
                        </p>
                      )}
                    </form>
                  </div>
                )}
              </div>
            </div>

            {/* Desktop Prominent Search Bar */}
            <div className="hidden md:block flex-1 max-w-xl relative" ref={searchRef}>
              <form onSubmit={handleSearchFormSubmit} className="relative flex items-center">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => {
                    onSearchChange(e.target.value);
                    setSearchFocused(true);
                  }}
                  placeholder="Search for shirts, jeans, shoes..."
                  aria-label="Search for shirts, jeans, shoes"
                  className="w-full h-10 pl-10 pr-20 text-sm bg-[#F1F3F6] border border-transparent focus:border-[#2874F0] focus:bg-white rounded-lg text-slate-900 placeholder:text-slate-500 focus:outline-none transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    aria-label="Clear search query"
                    className="absolute right-16 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="submit"
                  className="absolute right-1 h-8 px-3 rounded-md bg-[#2874F0] text-white text-xs font-semibold hover:bg-[#1E5FCC] transition-colors cursor-pointer"
                >
                  Search
                </button>
              </form>

              {searchFocused && searchSuggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden z-50 divide-y divide-slate-100">
                  {searchSuggestions.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSearchFocused(false);
                        onSelectProduct(item);
                      }}
                      className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-[#EFF6FF] text-left transition-colors cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                        <ProductMedia
                          imageUrl={item.imageUrl}
                          alt={item.name}
                          category={item.category}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {item.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {item.category} ·{' '}
                          <span className="font-semibold text-slate-900 tabular-nums">
                            {formatINR(item.price)}
                          </span>
                        </p>
                      </div>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setSearchFocused(false);
                      onSubmitSearch(searchQuery);
                    }}
                    className="w-full px-3.5 py-2 text-xs font-semibold text-[#2874F0] hover:bg-slate-50 text-center cursor-pointer"
                  >
                    View all results for &ldquo;{searchQuery}&rdquo;
                  </button>
                </div>
              )}
            </div>

            {/* Right Actions: Mobile Reels Quick Tap + Notifications + Wishlist + Account + Cart */}
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('reels')}
                aria-label="Watch Product Reels"
                className={`md:hidden min-h-[38px] px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  currentView === 'reels'
                    ? 'bg-[#EFF6FF] text-[#2874F0]'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Clapperboard className="w-4 h-4 text-[#2874F0]" />
                <span>Reels</span>
              </button>

              {/* Notifications Bell */}
              <div className="relative" ref={notifyRef}>
                <button
                  type="button"
                  onClick={() => {
                    setShowNotifications((prev) => !prev);
                    setShowLocationMenu(false);
                  }}
                  aria-label="Open notifications"
                  className="min-h-[40px] min-w-[38px] rounded-lg flex items-center justify-center text-slate-700 hover:bg-slate-100 hover:text-[#2874F0] relative transition-colors cursor-pointer"
                >
                  <Bell className="w-5 h-5" />
                  {notifications.length > 0 && (
                    <span className="absolute top-1.5 right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-[#2874F0] text-white text-[9px] font-mono font-bold flex items-center justify-center tabular-nums">
                      {notifications.length}
                    </span>
                  )}
                </button>

                {showNotifications && (
                  <div className="absolute right-0 top-full mt-1.5 w-72 sm:w-80 rounded-xl bg-white border border-slate-200 shadow-lg overflow-hidden z-50">
                    <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-900">
                        Store Notifications ({notifications.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowNotifications(false)}
                        className="text-slate-400 hover:text-slate-700 cursor-pointer"
                        aria-label="Close notifications"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {notifications.length === 0 ? (
                      <div className="p-4 text-xs text-slate-500 text-center">
                        No active alerts right now.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                        {notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              setShowNotifications(false);
                              onNavigate(n.actionView);
                            }}
                            className="w-full px-3.5 py-2.5 text-left hover:bg-[#EFF6FF] transition-colors cursor-pointer"
                          >
                            <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                            <p className="text-[11px] text-slate-500 mt-0.5">{n.subtitle}</p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Desktop Wishlist Button */}
              <button
                type="button"
                onClick={() => onNavigate('wishlist')}
                aria-label="Open Wishlist"
                className={`hidden md:inline-flex min-h-[40px] px-2.5 rounded-lg text-xs font-semibold items-center gap-1 border transition-colors whitespace-nowrap shrink-0 cursor-pointer relative ${
                  currentView === 'wishlist'
                    ? 'bg-rose-50 text-rose-600 border-rose-200'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-rose-300 hover:text-rose-600'
                }`}
              >
                <Heart className="w-4 h-4 shrink-0" />
                {wishlistIds.length > 0 && (
                  <span className="text-[11px] font-mono font-bold tabular-nums">
                    {wishlistIds.length}
                  </span>
                )}
              </button>

              {/* Desktop Account Button */}
              <button
                type="button"
                onClick={() => onNavigate('account')}
                className={`hidden md:inline-flex min-h-[40px] px-3 rounded-lg text-xs font-semibold items-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  currentView === 'account'
                    ? 'bg-[#EFF6FF] text-[#1D4ED8] border-blue-200'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-[#2874F0] hover:text-[#2874F0]'
                }`}
              >
                <User className="w-4 h-4 shrink-0" />
                <span className="max-w-[96px] truncate">
                  {currentUser ? currentUser.name.split(' ')[0] : 'Sign In'}
                </span>
              </button>

              {/* Shopping Cart Button with Item Count */}
              <button
                type="button"
                onClick={() => onNavigate('cart')}
                className="min-h-[40px] px-2.5 sm:px-3.5 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2874F0] text-white text-xs sm:text-sm font-semibold hover:bg-[#1E5FCC] transition-colors whitespace-nowrap shrink-0 cursor-pointer relative"
                aria-label={`Open shopping cart with ${cartCount} items`}
              >
                <ShoppingCart className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Cart</span>
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-white text-[#2874F0] text-[11px] font-mono font-bold inline-flex items-center justify-center tabular-nums">
                  {cartCount}
                </span>
              </button>
            </div>
          </div>

          {/* Mobile Compact Search Bar Row */}
          <div className="md:hidden pb-2 pt-0.5">
            <form onSubmit={handleSearchFormSubmit} className="relative flex items-center">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search for shirts, jeans, shoes..."
                aria-label="Search for shirts, jeans, shoes"
                className="w-full h-9 pl-9 pr-16 text-xs bg-[#F1F3F6] border border-slate-200 focus:border-[#2874F0] focus:bg-white rounded-lg text-slate-900 placeholder:text-slate-500 focus:outline-none transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search"
                  className="absolute right-12 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="submit"
                className="absolute right-1 h-7 px-2.5 rounded-md bg-[#2874F0] text-white text-[11px] font-semibold cursor-pointer"
              >
                Go
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* Non-Sticky Desktop Navigation Strip (Customer-only, Zero Admin links) */}
      <div className="hidden md:block bg-white border-b border-slate-200">
        <nav
          aria-label="Primary navigation"
          className="max-w-7xl mx-auto px-6 h-10 flex items-center gap-6 overflow-x-auto no-scrollbar"
        >
          {navItems.map((item) => {
            const active =
              currentView === item.view ||
              (item.view === 'shop' && currentView === 'product');
            return (
              <button
                key={item.view}
                type="button"
                onClick={() => onNavigate(item.view)}
                className={`h-full text-xs font-medium whitespace-nowrap shrink-0 border-b-2 inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'text-[#2874F0] border-[#2874F0] font-semibold'
                    : 'text-slate-600 border-transparent hover:text-[#2874F0]'
                }`}
              >
                {item.view === 'reels' && (
                  <Clapperboard className="w-3.5 h-3.5 text-[#2874F0] shrink-0" />
                )}
                {item.view === 'wheel' && (
                  <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                )}
                {item.view === 'refer' && <Gift className="w-3.5 h-3.5 text-[#2874F0] shrink-0" />}
                {item.view === 'delivery' && <Truck className="w-3.5 h-3.5 shrink-0" />}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </>
  );
}
