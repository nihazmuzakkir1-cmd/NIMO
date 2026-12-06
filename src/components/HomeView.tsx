import {
  ArrowRight,
  Clapperboard,
  CreditCard,
  Footprints,
  Gift,
  Package,
  Play,
  RefreshCw,
  ShieldCheck,
  Shirt,
  Sparkles,
  Tag,
  Truck,
} from 'lucide-react';
import { useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { HERO_BANNER_IMAGE } from '../data/seedCatalog';
import { Product } from '../types/store';
import { formatDateIN, formatINR, isSafeImageSource } from '../utils/format';
import { ProductCard } from './ProductCard';

interface HomeViewProps {
  onSelectProduct: (product: Product) => void;
  onBrowseCategory: (category: string) => void;
  onOpenReels: (reelId?: string) => void;
  onOpenWheel: () => void;
  onOpenMemberCard: () => void;
  onOpenRefer: () => void;
  onOpenShop: () => void;
  onOpenAdminLogin: () => void;
}

export function HomeView({
  onSelectProduct,
  onBrowseCategory,
  onOpenReels,
  onOpenWheel,
  onOpenMemberCard,
  onOpenRefer,
  onOpenShop,
  onOpenAdminLogin,
}: HomeViewProps) {
  const {
    products,
    categories,
    orders,
    wishlistIds,
    reels,
    luckyWheelSettings,
    wheelStatus,
    memberCardConfig,
    storeSettings,
    activeMemberCard,
    deliveryLocation,
    referralSettings,
    currentUser,
  } = useStore();

  const activeReels = useMemo(() => reels.filter((r) => r.active), [reels]);

  // Compute real unit sales per product from non-cancelled orders for Best Sellers
  const salesByProductId = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const order of orders) {
      if (order.status === 'Cancelled') continue;
      for (const item of order.items) {
        counts[item.productId] = (counts[item.productId] || 0) + item.quantity;
      }
    }
    return counts;
  }, [orders]);

  // Product Sections (using real catalog data only)
  const trendingProducts = useMemo(() => {
    const base = products.filter((p) => p.featured);
    return (base.length > 0 ? base : products).slice(0, 4);
  }, [products]);

  const bestSellers = useMemo(() => {
    return [...products]
      .sort((a, b) => {
        const diff = (salesByProductId[b.id] || 0) - (salesByProductId[a.id] || 0);
        if (diff !== 0) return diff;
        if (a.featured !== b.featured) return a.featured ? -1 : 1;
        return a.price - b.price;
      })
      .slice(0, 4);
  }, [products, salesByProductId]);

  const newArrivals = useMemo(() => {
    const flagged = products.filter((p) => p.isNewArrival);
    return (flagged.length > 0 ? flagged : products).slice(0, 4);
  }, [products]);

  const recommendedProducts = useMemo(() => {
    const wishlistedCats = new Set(
      products.filter((p) => wishlistIds.includes(p.id)).map((p) => p.category)
    );
    return [...products]
      .sort((a, b) => {
        const aWishCat = wishlistedCats.has(a.category) ? 1 : 0;
        const bWishCat = wishlistedCats.has(b.category) ? 1 : 0;
        if (aWishCat !== bWishCat) return bWishCat - aWishCat;
        const aDisc = a.compareAtPrice && a.compareAtPrice > a.price ? 1 : 0;
        const bDisc = b.compareAtPrice && b.compareAtPrice > b.price ? 1 : 0;
        return bDisc - aDisc;
      })
      .slice(0, 4);
  }, [products, wishlistIds]);

  const renderCategoryIcon = (category: string) => {
    const lower = category.toLowerCase();
    if (lower.includes('shoe') || lower.includes('footwear')) {
      return <Footprints className="w-6 h-6 text-[#2874F0]" />;
    }
    if (lower.includes('jean') || lower.includes('pant') || lower.includes('trouser')) {
      return <Tag className="w-6 h-6 text-[#2874F0]" />;
    }
    if (lower.includes('t-shirt') || lower.includes('tee')) {
      return <Sparkles className="w-6 h-6 text-[#2874F0]" />;
    }
    if (lower.includes('shirt')) {
      return <Shirt className="w-6 h-6 text-[#2874F0]" />;
    }
    return <Package className="w-6 h-6 text-[#2874F0]" />;
  };

  return (
    <div className="bg-[#F1F3F6] min-h-screen pb-10">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-3 sm:pt-4 space-y-4 sm:space-y-5">
        {/* 1. Horizontally Scrollable Product Categories with Icons */}
        <section
          aria-labelledby="categories-heading"
          className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] px-3 sm:px-5 py-3"
        >
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <h2
              id="categories-heading"
              className="text-xs sm:text-sm font-bold text-slate-900"
            >
              Shop by Category
            </h2>
            <div className="flex items-center gap-2.5">
              <a
                href="/admin/login"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenAdminLogin();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700 hover:border-[#2874F0] hover:text-[#2874F0] transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#2874F0]" />
                <span>{currentUser?.role === 'admin' ? 'Admin Portal' : 'Admin Login'}</span>
              </a>
              <button
                type="button"
                onClick={onOpenShop}
                className="text-xs font-semibold text-[#2874F0] hover:underline cursor-pointer"
              >
                View All
              </button>
            </div>
          </div>

          <div className="flex items-stretch gap-2.5 sm:gap-3 overflow-x-auto no-scrollbar pb-1">
            {categories.map((cat) => {
              const catProducts = products.filter((p) => p.category === cat);
              const previewImg = catProducts.find(
                (p) => p.imageUrl && !p.imageUrl.startsWith('svg:') && isSafeImageSource(p.imageUrl)
              )?.imageUrl;

              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onBrowseCategory(cat)}
                  className="min-w-[76px] sm:min-w-[104px] sm:flex-1 flex flex-col items-center gap-1.5 p-2 rounded-xl hover:bg-[#EFF6FF] transition-colors group cursor-pointer shrink-0"
                >
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#EFF6FF] border border-blue-100 overflow-hidden flex items-center justify-center group-hover:border-[#2874F0] transition-colors">
                    {previewImg ? (
                      <img
                        src={previewImg}
                        alt={cat}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      renderCategoryIcon(cat)
                    )}
                  </div>
                  <span className="text-xs font-semibold text-slate-900 group-hover:text-[#2874F0] whitespace-nowrap">
                    {cat}
                  </span>
                  <span className="text-[10px] text-slate-400 tabular-nums -mt-1">
                    {catProducts.length} items
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. Promotional Hero Banner & Special Offer Strip */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 items-stretch">
          <div className="lg:col-span-8 relative rounded-xl overflow-hidden bg-slate-900 aspect-[16/10] sm:aspect-[16/8] shadow-xs">
            <img
              src={
                isSafeImageSource(storeSettings.heroImageUrl)
                  ? storeSettings.heroImageUrl
                  : HERO_BANNER_IMAGE
              }
              alt="Nimo contemporary Indian fashion collection"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/55 to-transparent" />

            <div className="absolute inset-0 p-5 sm:p-8 flex flex-col justify-end sm:justify-center max-w-lg text-white">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-blue-300">
                {storeSettings.heroKicker}
              </p>
              <h1 className="mt-1.5 font-display text-2xl sm:text-4xl font-bold tracking-tight leading-tight text-balance">
                {storeSettings.heroHeadline}
              </h1>
              <p className="mt-2 text-xs sm:text-sm text-slate-200 line-clamp-2">
                {storeSettings.heroSubtitle}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onOpenShop}
                  className="min-h-[40px] px-5 py-2 bg-[#2874F0] text-white text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-1.5 hover:bg-[#1E5FCC] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
                >
                  <span>Shop Collection</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenReels()}
                  className="min-h-[40px] px-4 py-2 bg-white/95 text-slate-950 text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-1.5 hover:bg-white cursor-pointer whitespace-nowrap"
                >
                  <Clapperboard className="w-3.5 h-3.5 text-[#2874F0] shrink-0" />
                  <span>Watch Reels</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Side Offer Stack */}
          <div className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
            {/* Special Offer: Member Card */}
            <div className="bg-gradient-to-br from-[#2874F0] to-[#1D4ED8] text-white rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-3 shadow-xs">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-100">
                  {activeMemberCard
                    ? `Active Until ${formatDateIN(activeMemberCard.validDate)}`
                    : `Special Offer · ${memberCardConfig.validityLabel}`}
                </p>
                <h2 className="mt-1 font-display text-lg font-bold leading-snug">
                  {activeMemberCard
                    ? `${activeMemberCard.discountPercent}% Member Discount Active (${activeMemberCard.memberId})`
                    : `${memberCardConfig.cardName} · ${formatINR(memberCardConfig.price)}`}
                </h2>
                <p className="mt-1 text-xs text-blue-100">
                  {activeMemberCard
                    ? `Your automatic ${activeMemberCard.discountPercent}% savings is active on all eligible NIMO items.`
                    : `Get flat ${memberCardConfig.discountPercent}% instant discount on every order for 1 full year.`}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenMemberCard}
                className="min-h-[38px] px-4 py-2 rounded-lg bg-white text-[#1D4ED8] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-blue-50 w-fit cursor-pointer whitespace-nowrap"
              >
                <CreditCard className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {activeMemberCard
                    ? 'View My Card'
                    : `Buy Card · ${formatINR(memberCardConfig.price)}`}
                </span>
              </button>
            </div>

            {/* Lucky Wheel Spin & Win Card */}
            {luckyWheelSettings.enabled ? (
              <div className="bg-gradient-to-br from-amber-500 to-orange-600 text-white rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-3 shadow-xs">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-100">
                    Daily Lucky Wheel · {luckyWheelSettings.dailySpinLimit} Spin/Day
                  </p>
                  <h2 className="mt-1 font-display text-lg font-bold leading-snug">
                    Spin &amp; Win Exciting Rewards!
                  </h2>
                  <p className="mt-1 text-xs text-amber-50">
                    Win up to 20% OFF coupons or instant Bonus Wallet cash on your orders.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenWheel}
                  className="min-h-[38px] px-4 py-2 rounded-lg bg-white text-orange-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-amber-50 w-fit cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {currentUser?.role === 'customer' && !wheelStatus.canSpin
                      ? 'Check Spin Status'
                      : 'Spin & Win Now'}
                  </span>
                </button>
              </div>
            ) : (
              <div className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                    Seasonal Offers · {deliveryLocation}
                  </p>
                  <h2 className="mt-1 font-display text-lg font-bold text-slate-950 leading-snug">
                    3% Instant UPI Discount
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">
                    Fast delivery across Goalpara district ({deliveryLocation} &amp; PIN 7831xx).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onBrowseCategory('Shirts')}
                  className="min-h-[38px] px-4 py-2 rounded-lg bg-[#EFF6FF] text-[#1D4ED8] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-blue-100 w-fit cursor-pointer whitespace-nowrap"
                >
                  <span>Explore Seasonal Edit</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Product Reels Horizontal Strip (when active reels exist) */}
        {activeReels.length > 0 && (
          <section className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-3.5 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Clapperboard className="w-4 h-4 text-[#2874F0]" />
                <div>
                  <h2 className="font-display text-base sm:text-xl font-bold text-slate-950">
                    Product Reels
                  </h2>
                  <p className="text-xs text-slate-500">
                    Swipe short styling videos &amp; shop featured NIMO outfits
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenReels()}
                className="min-h-[34px] px-3 rounded-lg bg-[#2874F0] text-white text-xs font-semibold hover:bg-[#1E5FCC] cursor-pointer whitespace-nowrap"
              >
                Watch All Reels
              </button>
            </div>

            <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
              {activeReels.map((reel) => {
                const linkedProduct = products.find((p) => p.id === reel.productId);
                return (
                  <button
                    key={reel.id}
                    type="button"
                    onClick={() => onOpenReels(reel.id)}
                    className="group w-[140px] sm:w-[168px] aspect-[9/16] shrink-0 rounded-xl overflow-hidden bg-slate-900 relative border border-slate-200 text-left cursor-pointer"
                  >
                    {reel.thumbnailUrl || linkedProduct?.imageUrl ? (
                      <img
                        src={reel.thumbnailUrl || linkedProduct?.imageUrl}
                        alt={reel.caption}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-slate-800 text-slate-400">
                        <Clapperboard className="w-8 h-8" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                    <span className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/90 text-[#2874F0] flex items-center justify-center shadow">
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    </span>
                    <div className="absolute inset-x-0 bottom-0 p-2.5 text-white">
                      <p className="text-[11px] font-semibold line-clamp-2 leading-snug">
                        {reel.caption}
                      </p>
                      {linkedProduct && (
                        <p className="text-[11px] font-bold text-amber-300 mt-1 tabular-nums">
                          {formatINR(linkedProduct.price)}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Prominent Refer & Earn Promotional Card */}
        <section className="rounded-xl border border-blue-200 bg-gradient-to-r from-[#EFF6FF] via-white to-[#EFF6FF] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#2874F0] text-white flex items-center justify-center shrink-0">
              <Gift className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#1D4ED8]">
                Refer &amp; Earn · Share &amp; Get Bonus
              </p>
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-950 leading-snug">
                {referralSettings.enabled
                  ? `Invite Friends and Earn ${formatINR(
                      referralSettings.referrerBonusAmount
                    )} Bonus`
                  : 'Nimo Bonus Wallet & Referral Program'}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {referralSettings.enabled
                  ? `Share your link — earn ${formatINR(
                      referralSettings.referrerBonusAmount
                    )} when your friend completes their first eligible order of ${formatINR(
                      referralSettings.minimumEligibleOrderAmount
                    )}+${
                      referralSettings.refereeBonusAmount > 0
                        ? ` (plus ${formatINR(
                            referralSettings.refereeBonusAmount
                          )} friend bonus)`
                        : ''
                    }.`
                  : 'View your referral history and redeem available Bonus Wallet balance at checkout.'}
                {currentUser?.role === 'customer' && (
                  <span className="font-semibold text-[#1D4ED8] ml-1.5">
                    Wallet: {formatINR(currentUser.bonusBalance ?? 0)}
                  </span>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenRefer}
            className="min-h-[42px] px-5 py-2 rounded-lg bg-[#2874F0] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#1E5FCC] shrink-0 cursor-pointer whitespace-nowrap"
          >
            <span>Refer &amp; Earn</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </section>

        {/* 3. Trending Now */}
        <section
          aria-labelledby="trending-heading"
          className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-3.5 sm:p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2
                id="trending-heading"
                className="font-display text-base sm:text-xl font-bold text-slate-950"
              >
                Trending Now
              </h2>
              <p className="text-xs text-slate-500">
                Most viewed Nimo essentials in Goalpara district
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenShop}
              className="min-h-[36px] px-3 rounded-lg bg-[#2874F0] text-white text-xs font-semibold hover:bg-[#1E5FCC] whitespace-nowrap shrink-0 cursor-pointer"
            >
              View All
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            {trendingProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onSelect={onSelectProduct}
              />
            ))}
          </div>
        </section>

        {/* 4. Best Sellers */}
        <section
          aria-labelledby="bestsellers-heading"
          className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-3.5 sm:p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2
                id="bestsellers-heading"
                className="font-display text-base sm:text-xl font-bold text-slate-950"
              >
                Best Sellers
              </h2>
              <p className="text-xs text-slate-500">
                Customer-favourite shirts, jeans, and sneakers
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenShop}
              className="text-xs font-semibold text-[#2874F0] hover:underline whitespace-nowrap cursor-pointer"
            >
              See All
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            {bestSellers.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onSelect={onSelectProduct}
              />
            ))}
          </div>
        </section>

        {/* 5. New Arrivals */}
        <section
          aria-labelledby="arrivals-heading"
          className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-3.5 sm:p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2
                id="arrivals-heading"
                className="font-display text-base sm:text-xl font-bold text-slate-950"
              >
                New Arrivals
              </h2>
              <p className="text-xs text-slate-500">
                Fresh drops just added to the Nimo studio catalogue
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenShop}
              className="text-xs font-semibold text-[#2874F0] hover:underline whitespace-nowrap cursor-pointer"
            >
              Shop New
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            {newArrivals.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onSelect={onSelectProduct}
              />
            ))}
          </div>
        </section>

        {/* 6. Recommended for You */}
        <section
          aria-labelledby="recommended-heading"
          className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-3.5 sm:p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2
                id="recommended-heading"
                className="font-display text-base sm:text-xl font-bold text-slate-950"
              >
                Recommended for You
              </h2>
              <p className="text-xs text-slate-500">
                Selected styles matched to everyday wardrobes in {deliveryLocation}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenShop}
              className="text-xs font-semibold text-[#2874F0] hover:underline whitespace-nowrap cursor-pointer"
            >
              Browse All
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            {recommendedProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onSelect={onSelectProduct}
              />
            ))}
          </div>
        </section>

        {/* Trust & Assurance Strip */}
        <section className="bg-white rounded-xl border border-slate-200/80 p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] flex items-center justify-center shrink-0">
              <Truck className="w-4 h-4 text-[#2874F0]" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-semibold text-slate-950">
                {(storeSettings.deliveryCharge ?? 0) === 0
                  ? `Free Delivery in Goalpara District`
                  : `Goalpara Delivery (${formatINR(storeSettings.deliveryCharge!)})`}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {(storeSettings.deliveryCharge ?? 0) === 0
                  ? `Zero delivery fees across Goalpara district, Assam (${deliveryLocation} · PIN 7831xx).`
                  : (storeSettings.freeDeliveryThreshold ?? 0) > 0
                    ? `Flat ${formatINR(
                        storeSettings.deliveryCharge!
                      )} in Goalpara district, or Free on orders ${formatINR(
                        storeSettings.freeDeliveryThreshold!
                      )}+.`
                    : `Flat ${formatINR(
                        storeSettings.deliveryCharge!
                      )} delivery exclusively in Goalpara district (PIN 7831xx).`}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4 text-[#2874F0]" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-semibold text-slate-950">
                3% Off on UPI &amp; COD Available
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Save 3% instantly with PhonePe/UPI or pay Cash on Delivery.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] flex items-center justify-center shrink-0">
              <RefreshCw className="w-4 h-4 text-[#2874F0]" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-semibold text-slate-950">
                7-Day Size Exchange
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Hassle-free exchanges and dedicated WhatsApp &amp; ticket support.
              </p>
            </div>
          </div>
        </section>

        {/* Store Administration Entry Card */}
        <section className="bg-white rounded-xl border border-slate-200/80 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-slate-950 text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-slate-950">
                Store Administration &amp; Operations
              </h3>
              <p className="text-xs text-slate-500">
                Authorized store administrators can sign in or complete first-time setup here.
              </p>
            </div>
          </div>
          <a
            href="/admin/login"
            onClick={(e) => {
              e.preventDefault();
              onOpenAdminLogin();
            }}
            className="min-h-[40px] px-4 rounded-lg bg-slate-950 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{currentUser?.role === 'admin' ? 'Open Admin Dashboard' : 'Admin Login'}</span>
          </a>
        </section>
      </div>
    </div>
  );
}
