import { useEffect, useState } from 'react';
import { AccountView } from './components/AccountView';
import { AdminView } from './components/AdminView';
import { CartView } from './components/CartView';
import { CheckoutView } from './components/CheckoutView';
import { DeliveryBoyView } from './components/DeliveryBoyView';
import { HomeView } from './components/HomeView';
import { LiveSellView } from './components/LiveSellView';
import { MemberCardView } from './components/MemberCardView';
import { MobileBottomNav } from './components/MobileBottomNav';
import { Navbar } from './components/Navbar';
import { NimoLogo } from './components/NimoLogo';
import { OrdersView } from './components/OrdersView';
import { ProductDetailView } from './components/ProductDetailView';
import { ReferralView } from './components/ReferralView';
import { ShopView } from './components/ShopView';
import { SupportView } from './components/SupportView';
import { StoreProvider, useStore } from './context/StoreContext';
import { AppView, MemberCard, Order, Product } from './types/store';

const DEVICE_ORDER_IDS_KEY = 'nimo_device_order_ids_v1';
const DEVICE_CARD_IDS_KEY = 'nimo_device_card_ids_v1';

function StoreShell() {
  const {
    isReady,
    products,
    cartCount,
    storeSettings,
    activeMemberCard,
    currentUser,
    pendingReferralCode,
    recordProductView,
  } = useStore();
  const [view, setView] = useState<AppView>(() => {
    try {
      const path = window.location.pathname.toLowerCase();
      const hasRef = new URLSearchParams(window.location.search).has('ref');
      if (path === '/signup' || hasRef) return 'account';
    } catch {
      // Ignore URL errors
    }
    return 'home';
  });
  const [accountInitialMode, setAccountInitialMode] = useState<'login' | 'register'>(() => {
    try {
      const path = window.location.pathname.toLowerCase();
      const hasRef = new URLSearchParams(window.location.search).has('ref');
      if (path === '/signup' || hasRef) return 'register';
    } catch {
      // Ignore URL errors
    }
    return 'login';
  });
  const [adminInitialTab, setAdminInitialTab] = useState<'overview' | 'cards'>('overview');
  const [deliveryAuthMode, setDeliveryAuthMode] = useState<'login' | 'register'>('login');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);

  useEffect(() => {
    if (!isReady) return;
    if (pendingReferralCode && !currentUser) {
      setAccountInitialMode('register');
    }
  }, [isReady, pendingReferralCode, currentUser]);

  const [deviceOrderIds, setDeviceOrderIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(DEVICE_ORDER_IDS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [deviceCardIds, setDeviceCardIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(DEVICE_CARD_IDS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [view, selectedProductId]);

  const navigate = (nextView: AppView) => {
    if (nextView === 'admin') {
      setAdminInitialTab('overview');
    }
    setView(nextView);
  };

  const handleSelectProduct = (product: Product) => {
    recordProductView(product.id);
    setSelectedProductId(product.id);
    setView('product');
  };

  const handleBrowseCategory = (category: string) => {
    setSelectedCategory(category);
    setSearchQuery('');
    setView('shop');
  };

  const handleSubmitSearch = (q: string) => {
    setSearchQuery(q);
    setSelectedCategory('All');
    setView('shop');
  };

  const handleOrderConfirmed = (order: Order) => {
    setDeviceOrderIds((prev) => {
      const updated = [order.id, ...prev.filter((id) => id !== order.id)];
      try {
        localStorage.setItem(DEVICE_ORDER_IDS_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage error
      }
      return updated;
    });
  };

  const handleCardPurchased = (card: MemberCard) => {
    setDeviceCardIds((prev) => {
      const updated = [card.id, ...prev.filter((id) => id !== card.id)];
      try {
        localStorage.setItem(DEVICE_CARD_IDS_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage error
      }
      return updated;
    });
  };

  const activeProduct =
    products.find((p) => p.id === selectedProductId) || products[0];

  if (!isReady) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <NimoLogo />
          <p className="text-xs text-slate-500">Loading Nimo store...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-950 pb-[54px] md:pb-0">
      <Navbar
        currentView={view}
        cartCount={cartCount}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSubmitSearch={handleSubmitSearch}
        onSelectProduct={handleSelectProduct}
        onNavigate={navigate}
      />

      <main className="flex-1">
        {view === 'home' && (
          <HomeView
            onSelectProduct={handleSelectProduct}
            onBrowseCategory={handleBrowseCategory}
            onOpenLiveSell={() => navigate('live')}
            onOpenMemberCard={() => navigate('card')}
            onOpenRefer={() => navigate('refer')}
            onOpenShop={() => {
              setSelectedCategory('All');
              setSearchQuery('');
              navigate('shop');
            }}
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

        {view === 'live' && (
          <LiveSellView
            onSelectProduct={handleSelectProduct}
            onBrowseShop={() => {
              setSelectedCategory('All');
              navigate('shop');
            }}
            onGoToCart={() => navigate('cart')}
            onOrderNow={() => navigate('checkout')}
          />
        )}

        {view === 'card' && (
          <MemberCardView
            deviceCardIds={deviceCardIds}
            onCardPurchased={handleCardPurchased}
            onStartShopping={() => {
              setSelectedCategory('All');
              navigate('shop');
            }}
            onOpenAdminCards={() => {
              setAdminInitialTab('cards');
              setView('admin');
            }}
          />
        )}

        {view === 'refer' && (
          <ReferralView
            onNavigate={navigate}
            onOpenAuth={(mode) => {
              setAccountInitialMode(mode);
              navigate('account');
            }}
          />
        )}

        {view === 'product' && activeProduct && (
          <ProductDetailView
            key={activeProduct.id}
            product={activeProduct}
            onBack={() => navigate('shop')}
            onGoToCart={() => navigate('cart')}
            onBuyNow={() => navigate('checkout')}
            onSelectProduct={handleSelectProduct}
            onBrowseCategory={handleBrowseCategory}
          />
        )}

        {view === 'cart' && (
          <CartView
            onCheckout={() => navigate('checkout')}
            onContinueShopping={() => navigate('shop')}
            onOpenMemberCard={() => navigate('card')}
          />
        )}

        {view === 'checkout' && (
          <CheckoutView
            deviceCardIds={deviceCardIds}
            onBackToCart={() => navigate('cart')}
            onOrderConfirmed={handleOrderConfirmed}
            onViewOrders={() => navigate('orders')}
            onContinueShopping={() => navigate('shop')}
            onOpenMemberCard={() => navigate('card')}
          />
        )}

        {view === 'orders' && (
          <OrdersView
            deviceOrderIds={deviceOrderIds}
            onStartShopping={() => navigate('shop')}
          />
        )}

        {view === 'delivery' && (
          <DeliveryBoyView
            key={deliveryAuthMode}
            initialAuthMode={deliveryAuthMode}
            onOpenCustomerLogin={() => navigate('account')}
          />
        )}

        {view === 'support' && <SupportView deviceOrderIds={deviceOrderIds} />}

        {view === 'account' && (
          <AccountView
            initialMode={accountInitialMode}
            onNavigate={navigate}
            onSelectProduct={handleSelectProduct}
            onOpenDeliveryPortal={(mode = 'login') => {
              setDeliveryAuthMode(mode);
              navigate('delivery');
            }}
          />
        )}

        {view === 'admin' && <AdminView key={adminInitialTab} initialTab={adminInitialTab} />}
      </main>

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
              onClick={() => navigate('live')}
              className="hover:text-[#2874F0] cursor-pointer"
            >
              Live Sell
            </button>
            <button
              type="button"
              onClick={() => navigate('card')}
              className="hover:text-[#2874F0] cursor-pointer"
            >
              {activeMemberCard ? 'My Member Card' : 'Offer Card (₹151)'}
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
            <button
              type="button"
              onClick={() => navigate('admin')}
              className="hover:text-[#2874F0] cursor-pointer"
            >
              Admin Portal
            </button>
          </div>
        </div>
      </footer>

      <MobileBottomNav
        currentView={view}
        cartCount={cartCount}
        onNavigate={navigate}
      />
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
