import { useCallback, useEffect, useState } from 'react';
import { AccountView } from './components/AccountView';
import { AdminLoginView } from './components/AdminLoginView';
import { AdminView } from './components/AdminView';
import { CartView } from './components/CartView';
import { CheckoutView } from './components/CheckoutView';
import { DeliveryBoyView } from './components/DeliveryBoyView';
import { HomeView } from './components/HomeView';
import { LuckyWheelView } from './components/LuckyWheelView';
import { MemberCardView } from './components/MemberCardView';
import { MobileBottomNav } from './components/MobileBottomNav';
import { Navbar } from './components/Navbar';
import { NimoLogo } from './components/NimoLogo';
import { OrdersView } from './components/OrdersView';
import { ProductDetailView } from './components/ProductDetailView';
import { PWAInstallPrompt } from './components/PWAInstallPrompt';
import { ReelsView } from './components/ReelsView';
import { ReferralView } from './components/ReferralView';
import { ShopView } from './components/ShopView';
import { SupportView } from './components/SupportView';
import { WishlistView } from './components/WishlistView';
import { StoreProvider, useStore } from './context/StoreContext';
import { AppView, Product } from './types/store';

function resolveInitialRoute(): {
  initialView: AppView;
  productId: string | null;
  reelId: string | null;
  recoveryToken: string | null;
} {
  try {
    const rawPath = window.location.pathname || '/';
    const path = rawPath.toLowerCase().replace(/\/+$/, '') || '/';
    const rawHashParts = (window.location.hash || '').replace(/^#/, '').split('?');
    const rawHash = rawHashParts[0] || '';
    const hashQuery = rawHashParts[1] || '';
    const hash = rawHash.toLowerCase().replace(/\/+$/, '') || '/';
    const params = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(hashQuery);
    const productParam = params.get('product');
    const reelParam = params.get('reel');
    const recoveryTokenParam = params.get('recoveryToken') || hashParams.get('recoveryToken');

    if (
      path === '/admin/login' ||
      hash === '/admin/login' ||
      hash === 'admin-login' ||
      hash === '/admin-login' ||
      Boolean(recoveryTokenParam)
    ) {
      return {
        initialView: 'admin-login',
        productId: null,
        reelId: null,
        recoveryToken: recoveryTokenParam,
      };
    }
    if (
      path === '/admin' ||
      path.startsWith('/admin/') ||
      hash === '/admin' ||
      hash.startsWith('/admin/') ||
      hash === 'admin'
    ) {
      return { initialView: 'admin', productId: null, reelId: null, recoveryToken: null };
    }
    if (path === '/signup' || params.has('ref')) {
      return { initialView: 'account', productId: null, reelId: null, recoveryToken: null };
    }
    if (reelParam || path === '/reels' || hash === '/reels') {
      return { initialView: 'reels', productId: null, reelId: reelParam, recoveryToken: null };
    }
    if (productParam) {
      return { initialView: 'product', productId: productParam, reelId: null, recoveryToken: null };
    }
    if (path === '/wheel' || hash === '/wheel') {
      return { initialView: 'wheel', productId: null, reelId: null, recoveryToken: null };
    }
  } catch {
    // Ignore malformed URLs
  }
  return { initialView: 'home', productId: null, reelId: null, recoveryToken: null };
}

function StoreShell() {
  const {
    isReady,
    products,
    cartCount,
    storeSettings,
    memberCardConfig,
    activeMemberCard,
    currentUser,
    isAdmin,
    pendingAuthRedirect,
    setPendingAuthRedirect,
    recordProductView,
  } = useStore();

  const initialRoute = resolveInitialRoute();
  const [view, setView] = useState<AppView>(initialRoute.initialView);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(initialRoute.productId);
  const [selectedReelId, setSelectedReelId] = useState<string | null>(initialRoute.reelId);
  const [recoveryToken, setRecoveryToken] = useState<string | null>(initialRoute.recoveryToken);
  const [deliveryAuthMode, setDeliveryAuthMode] = useState<'login' | 'register'>('login');
  const [adminNotice, setAdminNotice] = useState<string | null>(null);
  const [splashDone, setSplashDone] = useState(false);

  // Brief branded PWA launch splash screen
  useEffect(() => {
    const timer = window.setTimeout(() => setSplashDone(true), 450);
    return () => window.clearTimeout(timer);
  }, []);

  // Scroll to top when view or active product changes
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [view, selectedProductId]);

  // Complete pending redirect (e.g., Guest pressed Buy Now / Checkout -> Sign In -> Checkout)
  useEffect(() => {
    if (currentUser?.role === 'customer' && pendingAuthRedirect) {
      const target = pendingAuthRedirect;
      setPendingAuthRedirect(null);
      setView(target);
    }
  }, [currentUser, pendingAuthRedirect, setPendingAuthRedirect]);

  // Support Android hardware back button, clean /admin/login URL, & /#/admin/login hash navigation
  const navigate = useCallback(
    (nextView: AppView, opts?: { replace?: boolean }) => {
      setView(nextView);
      try {
        const nextUrl =
          nextView === 'admin-login'
            ? '/admin/login'
            : nextView === 'admin'
              ? '/admin'
              : nextView === 'reels'
                ? '/reels'
                : nextView === 'wheel'
                  ? '/wheel'
                  : '/';
        const statePayload = {
          view: nextView,
          productId: nextView === 'product' ? selectedProductId : null,
          reelId: nextView === 'reels' ? selectedReelId : null,
        };
        if (opts?.replace) {
          window.history.replaceState(statePayload, '', nextUrl);
        } else {
          window.history.pushState(statePayload, '', nextUrl);
        }
      } catch {
        // History API optional fallback
      }
    },
    [selectedProductId, selectedReelId]
  );

  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      const parsed = resolveInitialRoute();
      if (parsed.initialView === 'admin-login' || parsed.initialView === 'admin') {
        setView(parsed.initialView);
        setRecoveryToken(parsed.recoveryToken);
        return;
      }
      const st = e.state as {
        view?: AppView;
        productId?: string | null;
        reelId?: string | null;
      } | null;
      if (st?.view) {
        setView(st.view);
        if (st.productId !== undefined) setSelectedProductId(st.productId);
        if (st.reelId !== undefined) setSelectedReelId(st.reelId);
        return;
      }
      setView(parsed.initialView);
      setSelectedProductId(parsed.productId);
      setSelectedReelId(parsed.reelId);
      setRecoveryToken(parsed.recoveryToken);
    };
    const handleHashChange = () => {
      const parsed = resolveInitialRoute();
      setView(parsed.initialView);
      if (parsed.productId !== undefined) setSelectedProductId(parsed.productId);
      if (parsed.reelId !== undefined) setSelectedReelId(parsed.reelId);
      setRecoveryToken(parsed.recoveryToken);
    };
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, []);

  // Mandatory Customer Sign In gate before Checkout / Buy Now
  const goToCheckout = useCallback(() => {
    if (currentUser?.role === 'customer') {
      navigate('checkout');
      return;
    }
    setPendingAuthRedirect('checkout');
    navigate('account');
  }, [currentUser, navigate, setPendingAuthRedirect]);

  const handleSelectProduct = (product: Product) => {
    recordProductView(product.id);
    setSelectedProductId(product.id);
    setView('product');
    try {
      window.history.pushState(
        { view: 'product', productId: product.id },
        '',
        `/?product=${encodeURIComponent(product.id)}`
      );
    } catch {
      // Ignore history error
    }
  };

  const handleBrowseCategory = (category: string) => {
    setSelectedCategory(category);
    setSearchQuery('');
    navigate('shop');
  };

  const handleSubmitSearch = (q: string) => {
    setSearchQuery(q);
    setSelectedCategory('All');
    navigate('shop');
  };

  const activeProduct = products.find((p) => p.id === selectedProductId) || products[0];

  const isPrivateAdminScreen = view === 'admin' || view === 'admin-login';

  if (!isReady || (!splashDone && !isPrivateAdminScreen)) {
    return (
      <div className="min-h-screen bg-[#2874F0] text-white flex flex-col items-center justify-center p-6">
        <div className="text-center space-y-4">
          <div className="inline-flex items-center justify-center px-6 py-4 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/20 shadow-lg">
            <NimoLogo tone="light" size="lg" />
          </div>
          <p className="text-xs font-semibold tracking-wider uppercase text-blue-100">
            Goalpara&apos;s Contemporary Fashion Store
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen flex flex-col bg-white text-slate-950 ${
        isPrivateAdminScreen ? '' : 'pb-[56px] md:pb-0'
      }`}
    >
      {!isPrivateAdminScreen && (
        <Navbar
          currentView={view}
          cartCount={cartCount}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSubmitSearch={handleSubmitSearch}
          onSelectProduct={handleSelectProduct}
          onNavigate={(next) => navigate(next)}
        />
      )}

      {!isPrivateAdminScreen && <PWAInstallPrompt />}

      <main className="flex-1">
        {view === 'home' && (
          <HomeView
            onSelectProduct={handleSelectProduct}
            onBrowseCategory={handleBrowseCategory}
            onOpenReels={(reelId) => {
              setSelectedReelId(reelId || null);
              navigate('reels');
            }}
            onOpenWheel={() => navigate('wheel')}
            onOpenMemberCard={() => navigate('card')}
            onOpenRefer={() => navigate('refer')}
            onOpenShop={() => {
              setSelectedCategory('All');
              setSearchQuery('');
              navigate('shop');
            }}
            onOpenAdminLogin={() => navigate('admin-login')}
          />
        )}

        {view === 'shop' && (
          <ShopView
            selectedCategory={selectedCategory}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onCategoryChange={setSelectedCategory}
            onSelectProduct={handleSelectProduct}
          />
        )}

        {view === 'reels' && (
          <ReelsView
            initialReelId={selectedReelId}
            onSelectProduct={handleSelectProduct}
            onNavigate={(next) => navigate(next)}
          />
        )}

        {view === 'wheel' && <LuckyWheelView onNavigate={(next) => navigate(next)} />}

        {view === 'wishlist' && (
          <WishlistView
            onSelectProduct={handleSelectProduct}
            onNavigate={(next) => navigate(next)}
          />
        )}

        {view === 'card' && (
          <MemberCardView
            onStartShopping={() => {
              setSelectedCategory('All');
              navigate('shop');
            }}
            onRequireLogin={() => {
              setPendingAuthRedirect('card');
              navigate('account');
            }}
          />
        )}

        {view === 'refer' && (
          <ReferralView
            onNavigate={(next) => navigate(next)}
            onOpenAuth={() => navigate('account')}
          />
        )}

        {view === 'product' && activeProduct && (
          <ProductDetailView
            key={activeProduct.id}
            product={activeProduct}
            onBack={() => navigate('shop')}
            onGoToCart={() => navigate('cart')}
            onBuyNow={goToCheckout}
            onSelectProduct={handleSelectProduct}
            onBrowseCategory={handleBrowseCategory}
          />
        )}

        {view === 'cart' && (
          <CartView
            onCheckout={goToCheckout}
            onContinueShopping={() => navigate('shop')}
            onOpenMemberCard={() => navigate('card')}
          />
        )}

        {view === 'checkout' && (
          <CheckoutView
            onBackToCart={() => navigate('cart')}
            onOrderConfirmed={() => {
              // Orders are scoped and persisted securely per customer in SQLite
            }}
            onViewOrders={() => navigate('orders')}
            onContinueShopping={() => navigate('shop')}
            onOpenMemberCard={() => navigate('card')}
            onRequireCustomerLogin={goToCheckout}
          />
        )}

        {view === 'orders' && (
          <OrdersView
            onStartShopping={() => navigate('shop')}
            onOpenLogin={() => navigate('account')}
          />
        )}

        {view === 'delivery' && (
          <DeliveryBoyView
            key={deliveryAuthMode}
            initialAuthMode={deliveryAuthMode}
            onOpenCustomerLogin={() => navigate('account')}
          />
        )}

        {view === 'support' && <SupportView />}

        {view === 'account' && (
          <AccountView
            onNavigate={(next) => navigate(next)}
            onSelectProduct={handleSelectProduct}
            onOpenDeliveryPortal={(mode = 'login') => {
              setDeliveryAuthMode(mode);
              navigate('delivery');
            }}
          />
        )}

        {view === 'admin-login' &&
          (isAdmin ? (
            <AdminView
              onNavigate={(next) => navigate(next)}
              onAdminLoggedOut={() => {
                setAdminNotice('You have securely logged out of the Admin Dashboard.');
                navigate('admin-login', { replace: true });
              }}
            />
          ) : (
            <AdminLoginView
              noticeMessage={adminNotice}
              recoveryToken={recoveryToken}
              onClearRecoveryToken={() => {
                setRecoveryToken(null);
                try {
                  window.history.replaceState({ view: 'admin-login' }, '', '/admin/login');
                } catch {
                  // Ignore history error
                }
              }}
              onNavigate={(next) => {
                setAdminNotice(null);
                setRecoveryToken(null);
                navigate(next);
              }}
            />
          ))}

        {view === 'admin' &&
          (isAdmin ? (
            <AdminView
              onNavigate={(next) => navigate(next)}
              onAdminLoggedOut={() => {
                setAdminNotice('You have securely logged out of the Admin Dashboard.');
                navigate('admin-login', { replace: true });
              }}
            />
          ) : (
            <AdminLoginView
              noticeMessage={adminNotice}
              recoveryToken={recoveryToken}
              onClearRecoveryToken={() => {
                setRecoveryToken(null);
                try {
                  window.history.replaceState({ view: 'admin-login' }, '', '/admin/login');
                } catch {
                  // Ignore history error
                }
              }}
              onNavigate={(next) => {
                setAdminNotice(null);
                setRecoveryToken(null);
                navigate(next);
              }}
            />
          ))}
      </main>

      {!isPrivateAdminScreen && (
        <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <NimoLogo />
            <p className="text-xs text-slate-500 mt-2">
              Contemporary Indian fashion · Prices in INR (₹) · {storeSettings.storeLocation}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('All');
                setSearchQuery('');
                navigate('shop');
              }}
              className="hover:text-[#2874F0] cursor-pointer"
            >
              Categories
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedReelId(null);
                navigate('reels');
              }}
              className="hover:text-[#2874F0] cursor-pointer"
            >
              Product Reels
            </button>
            <button
              type="button"
              onClick={() => navigate('wheel')}
              className="hover:text-[#2874F0] cursor-pointer"
            >
              Spin &amp; Win
            </button>
            <button
              type="button"
              onClick={() => navigate('card')}
              className="hover:text-[#2874F0] cursor-pointer"
            >
              {activeMemberCard
                ? 'My Member Card'
                : `${memberCardConfig.cardName} (${storeSettings ? `₹${memberCardConfig.price}` : '₹151'})`}
            </button>
            <button
              type="button"
              onClick={() => navigate('refer')}
              className="hover:text-[#2874F0] cursor-pointer"
            >
              Refer &amp; Earn
            </button>
            <button
              type="button"
              onClick={() => navigate('orders')}
              className="hover:text-[#2874F0] cursor-pointer"
            >
              Track Order
            </button>
            <button
              type="button"
              onClick={() => {
                setDeliveryAuthMode('login');
                navigate('delivery');
              }}
              className="hover:text-[#2874F0] cursor-pointer"
            >
              Delivery Boy
            </button>
            <button
              type="button"
              onClick={() => navigate('support')}
              className="hover:text-[#2874F0] cursor-pointer"
            >
              Customer Support
            </button>
          </div>
        </div>
        </footer>
      )}

      {!isPrivateAdminScreen && (
        <MobileBottomNav
          currentView={view}
          cartCount={cartCount}
          onNavigate={(next) => navigate(next)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <StoreShell />
    </StoreProvider>
  );
}
