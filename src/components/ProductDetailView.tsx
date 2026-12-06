import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  MapPin,
  Maximize2,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Star,
  Truck,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../context/StoreContext';
import { MemberCard, Product } from '../types/store';
import {
  buildProductShareUrl,
  calculateMemberCardDiscount,
  formatDateIN,
  formatINR,
  isValidGoalparaPinCode,
  isValidIndianPinCode,
} from '../utils/format';
import { ProductMedia } from './ProductMedia';
import { ProductShareButton } from './ProductShareButton';

interface ProductDetailViewProps {
  product: Product;
  onBack: () => void;
  onGoToCart: () => void;
  onBuyNow: () => void;
  onSelectProduct: (product: Product) => void;
  onBrowseCategory?: (category: string) => void;
}

interface RelatedProductShelfProps {
  title: string;
  subtitle: string;
  items: Product[];
  activeMemberCard: MemberCard | null;
  onSelectProduct: (product: Product) => void;
  actionLabel?: string;
  onAction?: () => void;
  emptyMessage?: string;
}

function RelatedProductShelf({
  title,
  subtitle,
  items,
  activeMemberCard,
  onSelectProduct,
  actionLabel,
  onAction,
  emptyMessage,
}: RelatedProductShelfProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);

  const scrollTrack = (direction: 'left' | 'right') => {
    if (!scrollerRef.current) return;
    const offset = direction === 'left' ? -340 : 340;
    scrollerRef.current.scrollBy({ left: offset, behavior: 'smooth' });
  };

  if (items.length === 0 && !emptyMessage) return null;

  return (
    <section className="bg-white rounded-xl border border-slate-200/80 p-4 sm:p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base sm:text-xl font-bold text-slate-950">
            {title}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {items.length > 2 && (
            <div className="hidden sm:flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => scrollTrack('left')}
                aria-label={`Scroll ${title} left`}
                className="w-8 h-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-700 hover:border-[#2874F0] hover:text-[#2874F0] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollTrack('right')}
                aria-label={`Scroll ${title} right`}
                className="w-8 h-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-700 hover:border-[#2874F0] hover:text-[#2874F0] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="text-xs font-semibold text-[#2874F0] hover:underline whitespace-nowrap cursor-pointer"
            >
              {actionLabel}
            </button>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <p className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-lg px-4 py-4">
          {emptyMessage}
        </p>
      ) : (
        <div
          ref={scrollerRef}
          className="flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1"
        >
          {items.map((item) => {
            const memberOff = activeMemberCard
              ? calculateMemberCardDiscount(item.price, true)
              : 0;
            const itemPrice = Math.max(0, item.price - memberOff);
            const itemStrike =
              memberOff > 0
                ? item.compareAtPrice && item.compareAtPrice > item.price
                  ? item.compareAtPrice
                  : item.price
                : item.compareAtPrice && item.compareAtPrice > item.price
                  ? item.compareAtPrice
                  : undefined;
            const itemDiscountPct =
              itemStrike && itemStrike > itemPrice
                ? Math.round(((itemStrike - itemPrice) / itemStrike) * 100)
                : 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectProduct(item)}
                className="group w-[158px] sm:w-[198px] shrink-0 snap-start rounded-xl border border-slate-200/90 bg-white hover:border-[#2874F0] hover:shadow-sm transition-all text-left overflow-hidden flex flex-col cursor-pointer"
              >
                <div className="aspect-[4/3] w-full bg-slate-100 relative overflow-hidden">
                  <ProductMedia
                    imageUrl={item.imageUrl}
                    alt={item.name}
                    category={item.category}
                  />
                  {item.stock <= 0 && (
                    <div className="absolute inset-0 bg-white/75 flex items-center justify-center">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-300">
                        Sold Out
                      </span>
                    </div>
                  )}
                </div>

                <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between gap-1.5 w-full">
                  <div>
                    <p className="text-[11px] font-medium text-slate-500 truncate">
                      {item.category}
                    </p>
                    <h3 className="text-xs sm:text-sm font-semibold text-slate-900 line-clamp-2 leading-snug mt-0.5 group-hover:text-[#2874F0] transition-colors">
                      {item.name}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 tabular-nums pt-1">
                    <span className="text-sm font-bold text-slate-950">
                      {formatINR(itemPrice)}
                    </span>
                    {itemStrike && (
                      <span className="text-[11px] text-slate-400 line-through">
                        {formatINR(itemStrike)}
                      </span>
                    )}
                    {itemDiscountPct > 0 && (
                      <span className="text-[11px] font-bold text-emerald-700">
                        {itemDiscountPct}% off
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function ProductDetailView({
  product,
  onBack,
  onGoToCart,
  onBuyNow,
  onSelectProduct,
  onBrowseCategory,
}: ProductDetailViewProps) {
  const {
    products,
    addToCart,
    activeMemberCard,
    memberCardConfig,
    wishlistIds,
    toggleWishlist,
    reviews,
    addProductReview,
    recentlyViewedIds,
    recordProductView,
    deliveryLocation,
    setDeliveryLocation,
    storeSettings,
    currentUser,
  } = useStore();

  useEffect(() => {
    recordProductView(product.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.id]);

  const deliveryCharge = storeSettings.deliveryCharge ?? 0;
  const freeThreshold = storeSettings.freeDeliveryThreshold ?? 0;

  const [selectedSize, setSelectedSize] = useState<string>(product.sizes[0] || '');
  const [selectedColor, setSelectedColor] = useState(
    product.colors[0] || { name: 'Standard', hex: '#18181B' }
  );
  const [quantity, setQuantity] = useState(1);
  const [activeSlide, setActiveSlide] = useState(0);
  const [isZoomed, setIsZoomed] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState<{ x: number; y: number }>({ x: 50, y: 50 });
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxZoomed, setLightboxZoomed] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Delivery Availability Checker
  const [pinInput, setPinInput] = useState('');
  const [pinCheckResult, setPinCheckResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Real Customer Reviews State
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewerName, setReviewerName] = useState(currentUser?.name || '');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewFeedback, setReviewFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const isOutOfStock = product.stock <= 0;
  const isWishlisted = wishlistIds.includes(product.id);

  const memberPct = activeMemberCard
    ? activeMemberCard.discountPercent || memberCardConfig.discountPercent || 10
    : 0;
  const memberDiscount = activeMemberCard
    ? calculateMemberCardDiscount(product.price, true, memberPct)
    : 0;
  const displayPrice = Math.max(0, product.price - memberDiscount);
  const strikePrice =
    memberDiscount > 0
      ? product.compareAtPrice && product.compareAtPrice > product.price
        ? product.compareAtPrice
        : product.price
      : product.compareAtPrice && product.compareAtPrice > product.price
        ? product.compareAtPrice
        : undefined;
  const discountPercent =
    strikePrice && strikePrice > displayPrice
      ? Math.round(((strikePrice - displayPrice) / strikePrice) * 100)
      : 0;

  const productReviews = useMemo(
    () => reviews.filter((r) => r.productId === product.id),
    [reviews, product.id]
  );

  const avgRating = useMemo(() => {
    if (productReviews.length === 0) return null;
    const sum = productReviews.reduce((acc, r) => acc + r.rating, 0);
    return Number((sum / productReviews.length).toFixed(1));
  }, [productReviews]);

  const gallerySlides = useMemo(() => {
    const uniquePhotos = Array.from(
      new Set(
        [product.imageUrl, ...(product.galleryImages || [])]
          .map((u) => (u || '').trim())
          .filter(Boolean)
      )
    );

    if (uniquePhotos.length >= 2) {
      return uniquePhotos.map((url, idx) => ({
        id: `img-${idx}`,
        type: 'image' as const,
        label: idx === 0 ? 'Main Photo' : `Angle ${idx + 1}`,
        imageUrl: url,
      }));
    }

    const singleImg = uniquePhotos[0] || product.imageUrl;
    return [
      {
        id: 'main',
        type: 'image' as const,
        label: 'Main View',
        imageUrl: singleImg,
      },
      {
        id: 'closeup',
        type: 'zoom' as const,
        label: 'Detail Zoom',
        imageUrl: singleImg,
      },
      {
        id: 'color',
        type: 'color-card' as const,
        label: `${selectedColor.name}`,
        imageUrl: singleImg,
      },
      {
        id: 'fabric',
        type: 'spec-card' as const,
        label: 'Fabric & Fit',
        imageUrl: singleImg,
      },
    ];
  }, [product.galleryImages, product.imageUrl, selectedColor.name]);

  const currentSlide = gallerySlides[activeSlide] || gallerySlides[0];
  const isImageSlide = currentSlide.type === 'image' || currentSlide.type === 'zoom';

  const handleImagePointerMove = (
    e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>
  ) => {
    if (!isZoomed || !isImageSlide) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const clientX = 'touches' in e ? e.touches[0]?.clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0]?.clientY : e.clientY;
    if (typeof clientX !== 'number' || typeof clientY !== 'number') return;
    const x = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
    setZoomOrigin({ x, y });
  };

  // Related Product Shelves using real store catalog
  const moreInCategory = useMemo(
    () =>
      products.filter(
        (p) => p.category === product.category && p.id !== product.id
      ),
    [products, product.category, product.id]
  );

  const similarProducts = useMemo(() => {
    const others = products.filter((p) => p.id !== product.id);
    const sameCatSorted = others
      .filter((p) => p.category === product.category)
      .sort((a, b) => Math.abs(a.price - product.price) - Math.abs(b.price - product.price));
    const diffCatSorted = others
      .filter((p) => p.category !== product.category)
      .sort((a, b) => {
        const priceDiff =
          Math.abs(a.price - product.price) - Math.abs(b.price - product.price);
        return priceDiff;
      });
    return [...sameCatSorted, ...diffCatSorted].slice(0, 8);
  }, [products, product.id, product.category, product.price]);

  const youMayAlsoLike = useMemo(() => {
    const otherCategories = Array.from(
      new Set(products.map((p) => p.category).filter((c) => c !== product.category))
    );
    const ordered: Product[] = [];
    let round = 0;
    while (ordered.length < 10) {
      let addedInRound = false;
      for (const cat of otherCategories) {
        const catItems = products.filter((p) => p.category === cat && p.id !== product.id);
        if (catItems[round]) {
          ordered.push(catItems[round]);
          addedInRound = true;
        }
      }
      if (!addedInRound) break;
      round += 1;
    }
    return ordered;
  }, [products, product.category, product.id]);

  const recentlyViewedProducts = useMemo(() => {
    return recentlyViewedIds
      .filter((id) => id !== product.id)
      .map((id) => products.find((p) => p.id === id))
      .filter((p): p is Product => Boolean(p));
  }, [recentlyViewedIds, products, product.id]);

  const handleAdd = (proceedToCheckout = false) => {
    if (isOutOfStock) {
      setFeedback({ type: 'error', text: 'This item is currently out of stock.' });
      return;
    }
    addToCart(
      product,
      selectedSize || 'Standard',
      selectedColor.name,
      selectedColor.hex,
      quantity
    );
    if (proceedToCheckout) {
      onBuyNow();
      return;
    }
    setFeedback({
      type: 'success',
      text: `Added ${quantity} × ${product.name} (${selectedSize || 'Standard'}) to your cart.`,
    });
  };

  const handleCheckPin = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pinInput.trim();
    if (!isValidIndianPinCode(clean)) {
      setPinCheckResult({
        ok: false,
        message: 'Enter a valid 6-digit PIN code (e.g. 783129).',
      });
      return;
    }
    if (!isValidGoalparaPinCode(clean)) {
      setPinCheckResult({
        ok: false,
        message:
          'Sorry, delivery is currently available only in Goalpara district, Assam (PIN codes 783101–783199, e.g. 783129, 783101).',
      });
      return;
    }
    setDeliveryLocation(clean);
    const feeLabel =
      deliveryCharge === 0
        ? 'Free Delivery'
        : freeThreshold > 0
          ? `Delivery ${formatINR(deliveryCharge)} (Free ${formatINR(freeThreshold)}+)`
          : `Delivery ${formatINR(deliveryCharge)}`;
    setPinCheckResult({
      ok: true,
      message: `${feeLabel} to PIN ${clean} (Goalpara district) in 1–3 days · Cash on Delivery & UPI available.`,
    });
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewFeedback(null);
    const res = await addProductReview({
      productId: product.id,
      authorName: reviewerName,
      rating: reviewRating,
      comment: reviewComment,
    });
    if (!res.ok) {
      setReviewFeedback({ ok: false, text: res.error || 'Unable to post review.' });
      return;
    }
    setReviewComment('');
    setReviewFeedback({ ok: true, text: 'Thank you! Your review has been posted.' });
  };

  return (
    <div className="bg-[#F1F3F6] min-h-screen pb-10">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] px-3 rounded-lg bg-white border border-slate-200 inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700 hover:text-[#2874F0] hover:border-[#2874F0] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Categories</span>
        </button>

        <div className="bg-white rounded-xl border border-slate-200/80 p-4 sm:p-6 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
          {/* Left Sticky Gallery: Large Zoomable Main Media + Horizontal Thumbnails */}
          <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-3">
            <div
              onClick={() => {
                if (isImageSlide) {
                  setIsZoomed((prev) => !prev);
                  setZoomOrigin({ x: 50, y: 50 });
                }
              }}
              onMouseMove={handleImagePointerMove}
              onMouseLeave={() => {
                if (isZoomed) setZoomOrigin({ x: 50, y: 50 });
              }}
              onTouchMove={handleImagePointerMove}
              className={`aspect-[4/3] w-full rounded-xl overflow-hidden bg-slate-100 border border-slate-200 relative select-none ${
                isImageSlide
                  ? isZoomed
                    ? 'cursor-zoom-out'
                    : 'cursor-zoom-in'
                  : ''
              }`}
            >
              {currentSlide.type === 'image' && (
                <ProductMedia
                  imageUrl={currentSlide.imageUrl}
                  alt={product.name}
                  category={product.category}
                  imgClassName="w-full h-full object-cover object-center transition-transform duration-200 ease-out"
                  imgStyle={{
                    transform: isZoomed ? 'scale(2)' : 'scale(1)',
                    transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                  }}
                />
              )}

              {currentSlide.type === 'zoom' && (
                <ProductMedia
                  imageUrl={currentSlide.imageUrl}
                  alt={`${product.name} close-up view`}
                  category={product.category}
                  imgClassName="w-full h-full object-cover object-center transition-transform duration-200 ease-out"
                  imgStyle={{
                    transform: isZoomed ? 'scale(2.25)' : 'scale(1.32)',
                    transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                  }}
                />
              )}

              {currentSlide.type === 'color-card' && (
                <div className="w-full h-full p-6 flex flex-col items-center justify-center bg-slate-50 text-center space-y-3">
                  <div
                    className="w-20 h-20 rounded-2xl border-2 border-white shadow-md"
                    style={{ backgroundColor: selectedColor.hex }}
                  />
                  <div>
                    <p className="text-xs uppercase tracking-wider text-slate-500 font-semibold">
                      Selected Color Shade
                    </p>
                    <p className="font-display text-xl font-bold text-slate-950 mt-0.5">
                      {selectedColor.name}
                    </p>
                  </div>
                </div>
              )}

              {currentSlide.type === 'spec-card' && (
                <div className="w-full h-full p-6 flex flex-col justify-center bg-[#EFF6FF] text-slate-900 space-y-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8]">
                    Fabric &amp; Care Specifications
                  </p>
                  <p className="font-display text-lg font-bold text-slate-950">
                    {product.name}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                    {product.fabricCare}
                  </p>
                  <p className="text-xs text-slate-600 pt-1">
                    Sizes: {product.sizes.join(' · ')}
                  </p>
                </div>
              )}

              {/* Wishlist Toggle */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleWishlist(product.id);
                }}
                aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                className="absolute top-3 right-3 w-10 h-10 rounded-full bg-white/95 border border-slate-200 shadow-xs flex items-center justify-center text-slate-600 hover:text-rose-600 cursor-pointer z-10"
              >
                <Heart
                  className={`w-5 h-5 ${
                    isWishlisted ? 'fill-rose-500 text-rose-500' : ''
                  }`}
                />
              </button>

              {/* Prev / Next Image Controls */}
              {gallerySlides.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsZoomed(false);
                      setActiveSlide((prev) =>
                        prev === 0 ? gallerySlides.length - 1 : prev - 1
                      );
                    }}
                    aria-label="Previous product view"
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 border border-slate-200 shadow-xs flex items-center justify-center text-slate-800 hover:text-[#2874F0] cursor-pointer z-10"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsZoomed(false);
                      setActiveSlide((prev) =>
                        prev === gallerySlides.length - 1 ? 0 : prev + 1
                      );
                    }}
                    aria-label="Next product view"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 border border-slate-200 shadow-xs flex items-center justify-center text-slate-800 hover:text-[#2874F0] cursor-pointer z-10"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}

              {/* Bottom Slide Indicator + Zoom / Fullscreen Controls */}
              <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none z-10">
                <span className="px-2 py-0.5 rounded bg-slate-900/75 text-white text-[11px] font-mono tabular-nums">
                  {activeSlide + 1} / {gallerySlides.length}
                </span>

                {isImageSlide && (
                  <div className="flex items-center gap-1.5 pointer-events-auto">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsZoomed((prev) => !prev);
                        setZoomOrigin({ x: 50, y: 50 });
                      }}
                      className="px-2.5 py-1 rounded-md bg-white/95 border border-slate-200 shadow-xs text-[11px] font-semibold text-slate-800 hover:text-[#2874F0] inline-flex items-center gap-1 cursor-pointer"
                    >
                      {isZoomed ? (
                        <>
                          <ZoomOut className="w-3.5 h-3.5" />
                          <span>Reset Zoom</span>
                        </>
                      ) : (
                        <>
                          <ZoomIn className="w-3.5 h-3.5" />
                          <span>Zoom</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setLightboxZoomed(false);
                        setLightboxOpen(true);
                      }}
                      aria-label="Open fullscreen image viewer"
                      className="w-7 h-7 rounded-md bg-white/95 border border-slate-200 shadow-xs text-slate-800 hover:text-[#2874F0] inline-flex items-center justify-center cursor-pointer"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {isImageSlide && (
              <p className="text-[11px] text-slate-500">
                {isZoomed
                  ? 'Move finger or cursor over photo to inspect fabric · Tap to reset'
                  : 'Tap photo or Zoom to inspect fabric details · Swipe thumbnails below'}
              </p>
            )}

            {/* Horizontally Scrollable Image Gallery Thumbnails */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {gallerySlides.map((slide, idx) => {
                const active = activeSlide === idx;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => {
                      setIsZoomed(false);
                      setActiveSlide(idx);
                    }}
                    className={`w-[72px] sm:w-20 shrink-0 rounded-lg border p-1 text-center transition-all cursor-pointer ${
                      active
                        ? 'border-[#2874F0] bg-[#EFF6FF] ring-1 ring-[#2874F0]'
                        : 'border-slate-200 bg-white hover:border-slate-400'
                    }`}
                  >
                    <div className="aspect-[4/3] w-full rounded overflow-hidden bg-slate-100 mb-1">
                      {slide.type === 'color-card' ? (
                        <div
                          className="w-full h-full"
                          style={{ backgroundColor: selectedColor.hex }}
                        />
                      ) : slide.type === 'spec-card' ? (
                        <div className="w-full h-full bg-[#EFF6FF] flex items-center justify-center text-[10px] font-bold text-[#1D4ED8]">
                          SPEC
                        </div>
                      ) : (
                        <div
                          className={`w-full h-full ${
                            slide.type === 'zoom' ? 'scale-125' : ''
                          }`}
                        >
                          <ProductMedia
                            imageUrl={slide.imageUrl}
                            alt={slide.label}
                            category={product.category}
                          />
                        </div>
                      )}
                    </div>
                    <span className="block text-[10px] font-semibold text-slate-700 truncate">
                      {slide.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Purchase Module */}
          <div className="lg:col-span-7 space-y-5">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-medium">
                    <span>{product.category}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-semibold ${
                        isOutOfStock ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {isOutOfStock ? 'Out of Stock' : `${product.stock} in stock`}
                    </span>
                  </div>

                  <h1 className="mt-1.5 font-display text-xl sm:text-3xl font-bold tracking-tight text-slate-950">
                    {product.name}
                  </h1>
                </div>

                <ProductShareButton
                  variant="button"
                  title={product.name}
                  text={`Check out ${product.name} (${formatINR(displayPrice)}) on NIMO Fashion`}
                  url={buildProductShareUrl(product.id)}
                  className="shrink-0"
                />
              </div>

              {/* Real Rating Summary */}
              <div className="mt-2 flex items-center gap-2">
                {avgRating !== null ? (
                  <>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-700 text-white text-xs font-bold tabular-nums">
                      <span>{avgRating}</span>
                      <Star className="w-3 h-3 fill-current" />
                    </span>
                    <span className="text-xs text-slate-600 tabular-nums">
                      {productReviews.length} customer review
                      {productReviews.length === 1 ? '' : 's'}
                    </span>
                  </>
                ) : (
                  <span className="text-xs text-slate-500">
                    No customer reviews yet — review below after trying
                  </span>
                )}
              </div>

              {/* Price Block */}
              <div className="mt-3 flex flex-wrap items-baseline gap-2.5 tabular-nums">
                <span className="text-2xl sm:text-3xl font-bold text-slate-950">
                  {formatINR(displayPrice)}
                </span>
                {strikePrice && (
                  <span className="text-base text-slate-400 line-through">
                    {formatINR(strikePrice)}
                  </span>
                )}
                {discountPercent > 0 && (
                  <span className="text-sm font-bold text-emerald-700">
                    {discountPercent}% off
                  </span>
                )}
                <span className="text-xs text-slate-500">Incl. of all taxes</span>
              </div>

              {activeMemberCard && memberDiscount > 0 && (
                <p className="mt-1.5 text-xs font-semibold text-[#1D4ED8]">
                  {memberPct}% Member Card discount ({activeMemberCard.memberId}) applied automatically.
                </p>
              )}
            </div>

            {/* Color Selection */}
            {product.colors.length > 0 && (
              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-semibold uppercase tracking-wider text-slate-700">
                    Color
                  </span>
                  <span className="text-slate-600 font-medium">{selectedColor.name}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {product.colors.map((color) => {
                    const active = selectedColor.name === color.name;
                    return (
                      <button
                        key={color.name}
                        type="button"
                        onClick={() => setSelectedColor(color)}
                        aria-label={`Select color ${color.name}`}
                        className={`min-h-[42px] px-3.5 py-2 rounded-lg border text-xs font-medium inline-flex items-center gap-2 transition-colors cursor-pointer ${
                          active
                            ? 'border-[#2874F0] bg-[#EFF6FF] text-[#1D4ED8] font-semibold'
                            : 'border-slate-200 text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-slate-300 shrink-0"
                          style={{ backgroundColor: color.hex }}
                        />
                        <span>{color.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Size Selection */}
            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-semibold uppercase tracking-wider text-slate-700">
                  Select Size
                </span>
                <span className="text-slate-500">Indian standard fit</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {product.sizes.map((size) => {
                  const active = selectedSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => setSelectedSize(size)}
                      className={`min-h-[42px] min-w-[52px] px-3.5 rounded-lg border text-sm font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#2874F0] text-white border-[#2874F0]'
                          : 'bg-white text-slate-900 border-slate-200 hover:border-[#2874F0]'
                      }`}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quantity Selection */}
            <div className="flex items-center gap-4">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                Quantity
              </span>
              <div className="inline-flex items-center border border-slate-200 rounded-lg bg-white">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  disabled={quantity <= 1}
                  aria-label="Decrease quantity"
                  className="w-10 h-10 flex items-center justify-center text-slate-700 hover:text-[#2874F0] disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-10 text-center text-sm font-semibold tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(Math.max(1, product.stock), q + 1))}
                  disabled={isOutOfStock || quantity >= product.stock}
                  aria-label="Increase quantity"
                  className="w-10 h-10 flex items-center justify-center text-slate-700 hover:text-[#2874F0] disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Buy Now & Add to Cart Buttons */}
            <div className="space-y-2.5 pt-1">
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                <button
                  type="button"
                  disabled={isOutOfStock}
                  onClick={() => handleAdd(false)}
                  className="min-h-[48px] w-full px-4 py-3 rounded-xl bg-[#FF9F00] text-slate-950 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-[#F59E0B] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
                >
                  <ShoppingCart className="w-4 h-4 shrink-0" />
                  <span>{isOutOfStock ? 'Out of Stock' : 'Add to Cart'}</span>
                </button>

                <button
                  type="button"
                  disabled={isOutOfStock}
                  onClick={() => handleAdd(true)}
                  className="min-h-[48px] w-full px-4 py-3 rounded-xl bg-[#2874F0] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-[#1E5FCC] disabled:bg-slate-300 disabled:cursor-not-allowed active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
                >
                  <Zap className="w-4 h-4 shrink-0" />
                  <span>Buy Now</span>
                </button>
              </div>

              {feedback && (
                <div
                  role="status"
                  className={`p-3.5 rounded-xl border text-xs sm:text-sm flex items-center justify-between gap-3 ${
                    feedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    {feedback.type === 'success' && <Check className="w-4 h-4 shrink-0" />}
                    {feedback.text}
                  </span>
                  {feedback.type === 'success' && (
                    <button
                      type="button"
                      onClick={onGoToCart}
                      className="font-semibold text-[#1D4ED8] underline underline-offset-4 whitespace-nowrap cursor-pointer"
                    >
                      View Cart
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Delivery Availability Checker */}
            <div className="border-t border-slate-200 pt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <MapPin className="w-3.5 h-3.5 text-[#2874F0]" />
                  <span>Delivery Availability · {deliveryLocation}</span>
                </span>
                <span className="text-xs font-semibold text-emerald-700 tabular-nums">
                  {deliveryCharge === 0
                    ? 'Free Delivery'
                    : freeThreshold > 0
                      ? `${formatINR(deliveryCharge)} · Free ${formatINR(freeThreshold)}+`
                      : `Delivery ${formatINR(deliveryCharge)}`}
                </span>
              </div>

              <form onSubmit={handleCheckPin} className="flex gap-2 max-w-sm">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit PIN (e.g. 783129)"
                  className="flex-1 min-h-[40px] px-3 py-1.5 text-xs sm:text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                />
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-lg bg-[#EFF6FF] text-[#1D4ED8] border border-blue-200 text-xs font-bold hover:bg-[#2874F0] hover:text-white transition-colors cursor-pointer"
                >
                  Check
                </button>
              </form>

              {pinCheckResult && (
                <p
                  className={`text-xs font-medium ${
                    pinCheckResult.ok ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {pinCheckResult.message}
                </p>
              )}

              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-2 text-xs text-slate-700">
                <div className="flex items-center gap-2.5">
                  <Truck className="w-4 h-4 text-[#2874F0] shrink-0" />
                  <span>
                    {deliveryCharge === 0
                      ? 'Free shipping'
                      : freeThreshold > 0
                        ? `${formatINR(deliveryCharge)} shipping (Free ${formatINR(freeThreshold)}+)`
                        : `${formatINR(deliveryCharge)} flat shipping`}{' '}
                    to <strong>{deliveryLocation}</strong> (Goalpara district, Assam only) · Dispatched within 24 hours
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-[#2874F0] shrink-0" />
                  <span>3% instant discount on UPI · Cash on Delivery (COD) available</span>
                </div>
              </div>
            </div>

            {/* Product Description */}
            <div className="border-t border-slate-200 pt-4 space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Product Description
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">{product.description}</p>
              <p className="text-xs text-slate-500 font-medium">{product.fabricCare}</p>
            </div>
          </div>
        </div>

        {/* Real Customer Reviews Section */}
        <section
          aria-labelledby="reviews-heading"
          className="bg-white rounded-xl border border-slate-200/80 p-4 sm:p-6 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10"
        >
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2
                  id="reviews-heading"
                  className="font-display text-lg sm:text-xl font-bold text-slate-950"
                >
                  Ratings &amp; Customer Reviews
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {avgRating !== null
                    ? `${avgRating} out of 5 based on ${productReviews.length} verified submission(s)`
                    : 'Only genuine reviews submitted by customers appear here'}
                </p>
              </div>
              {avgRating !== null && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-sm font-bold tabular-nums">
                  <span>{avgRating}</span>
                  <Star className="w-4 h-4 fill-current" />
                </div>
              )}
            </div>

            {productReviews.length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-slate-200 bg-slate-50 text-center">
                <p className="text-sm font-semibold text-slate-900">
                  No customer reviews yet for {product.name}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Share your honest feedback on fit and fabric quality using the form.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {productReviews.map((rev) => (
                  <div key={rev.id} className="py-3.5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-700 text-white text-[11px] font-bold tabular-nums">
                          <span>{rev.rating}</span>
                          <Star className="w-2.5 h-2.5 fill-current" />
                        </span>
                        <span className="text-xs sm:text-sm font-semibold text-slate-900">
                          {rev.authorName}
                        </span>
                        {rev.verifiedPurchase && (
                          <span className="text-[11px] font-medium text-[#1D4ED8]">
                            · Verified Buyer
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {formatDateIN(rev.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                      {rev.comment}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Write a Review Form */}
          <form
            onSubmit={handleReviewSubmit}
            className="lg:col-span-5 border border-slate-200 rounded-xl p-4 sm:p-5 bg-slate-50/70 space-y-3.5 h-fit"
          >
            <h3 className="font-display text-base font-bold text-slate-950">
              Rate &amp; Review This Product
            </h3>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                Your Rating *
              </span>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewRating(star)}
                    aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
                    className={`w-10 h-10 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                      star <= reviewRating
                        ? 'bg-[#2874F0] border-[#2874F0] text-white'
                        : 'bg-white border-slate-200 text-slate-400 hover:border-[#2874F0]'
                    }`}
                  >
                    <Star
                      className={`w-4 h-4 ${star <= reviewRating ? 'fill-current' : ''}`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Your Name *
              </label>
              <input
                type="text"
                required
                value={reviewerName}
                onChange={(e) => setReviewerName(e.target.value)}
                placeholder="Enter your name"
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Review Comment *
              </label>
              <textarea
                rows={3}
                required
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share feedback on sizing, fabric comfort, or finish..."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
              />
            </div>

            {reviewFeedback && (
              <p
                className={`text-xs px-3 py-2 rounded-lg border ${
                  reviewFeedback.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {reviewFeedback.text}
              </p>
            )}

            <button
              type="submit"
              className="min-h-[44px] w-full rounded-lg bg-[#2874F0] text-white text-xs sm:text-sm font-semibold hover:bg-[#1E5FCC] transition-colors cursor-pointer"
            >
              Submit Review
            </button>
          </form>
        </section>

        {/* Related Products (Flipkart-style horizontal shelves) */}
        <div className="space-y-4">
          <RelatedProductShelf
            title="Similar Products"
            subtitle={`Styles matched to ${product.name}`}
            items={similarProducts}
            activeMemberCard={activeMemberCard}
            onSelectProduct={onSelectProduct}
          />

          <RelatedProductShelf
            title="More from this Category"
            subtitle={`Explore more ${product.category} in the Nimo collection`}
            items={moreInCategory}
            activeMemberCard={activeMemberCard}
            onSelectProduct={onSelectProduct}
            actionLabel={onBrowseCategory ? `All ${product.category}` : undefined}
            onAction={
              onBrowseCategory ? () => onBrowseCategory(product.category) : undefined
            }
          />

          <RelatedProductShelf
            title="You May Also Like"
            subtitle="Complete your look across all Nimo collections"
            items={youMayAlsoLike}
            activeMemberCard={activeMemberCard}
            onSelectProduct={onSelectProduct}
          />

          <RelatedProductShelf
            title="Recently Viewed Products"
            subtitle="Jump back to items you recently explored"
            items={recentlyViewedProducts}
            activeMemberCard={activeMemberCard}
            onSelectProduct={onSelectProduct}
            emptyMessage="Products you open will appear here automatically as you browse."
          />
        </div>
      </div>

      {/* Fullscreen Image Zoom Lightbox Modal */}
      {lightboxOpen && isImageSlide && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/95 flex flex-col justify-between p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`${product.name} image zoom viewer`}
        >
          <div className="flex items-center justify-between gap-3 text-white">
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{product.name}</p>
              <p className="text-xs text-slate-300 tabular-nums">
                {currentSlide.label} · {activeSlide + 1} / {gallerySlides.length}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setLightboxZoomed((prev) => !prev)}
                className="min-h-[40px] px-3 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {lightboxZoomed ? (
                  <>
                    <ZoomOut className="w-4 h-4" />
                    <span>1x Fit</span>
                  </>
                ) : (
                  <>
                    <ZoomIn className="w-4 h-4" />
                    <span>2.2x Zoom</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label="Close image viewer"
                className="w-10 h-10 rounded-lg bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center overflow-auto my-3 relative">
            <div
              onClick={() => setLightboxZoomed((prev) => !prev)}
              className={`w-full max-w-3xl aspect-[4/3] rounded-xl overflow-hidden bg-white transition-transform duration-200 ${
                lightboxZoomed ? 'scale-[1.75] sm:scale-[2] cursor-zoom-out' : 'cursor-zoom-in'
              }`}
            >
              <ProductMedia
                imageUrl={currentSlide.imageUrl}
                alt={product.name}
                category={product.category}
              />
            </div>
          </div>

          <div className="flex items-center justify-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {gallerySlides.map((slide, idx) => {
              if (slide.type !== 'image' && slide.type !== 'zoom') return null;
              const active = activeSlide === idx;
              return (
                <button
                  key={`lb-${slide.id}`}
                  type="button"
                  onClick={() => {
                    setLightboxZoomed(false);
                    setActiveSlide(idx);
                  }}
                  className={`w-16 shrink-0 rounded-lg border p-0.5 bg-white cursor-pointer ${
                    active ? 'border-[#2874F0] ring-2 ring-[#2874F0]' : 'border-white/30 opacity-75'
                  }`}
                >
                  <div className="aspect-[4/3] w-full rounded overflow-hidden">
                    <ProductMedia
                      imageUrl={slide.imageUrl}
                      alt={slide.label}
                      category={product.category}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
