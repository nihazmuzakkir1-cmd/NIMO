import { Check, Heart, ShoppingCart, Star } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useStore } from '../context/StoreContext';
import { Product } from '../types/store';
import {
  buildProductShareUrl,
  calculateMemberCardDiscount,
  formatINR,
} from '../utils/format';
import { ProductMedia } from './ProductMedia';
import { ProductShareButton } from './ProductShareButton';

interface ProductCardProps {
  product: Product;
  onSelect: (product: Product) => void;
}

export function ProductCard({ product, onSelect }: ProductCardProps) {
  const {
    activeMemberCard,
    memberCardConfig,
    wishlistIds,
    reviews,
    toggleWishlist,
    addToCart,
  } = useStore();
  const [justAdded, setJustAdded] = useState(false);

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

  const handleQuickAddToCart = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isOutOfStock) return;
    const defaultSize = product.sizes[0] || 'Standard';
    const defaultColor = product.colors[0] || { name: 'Standard', hex: '#18181B' };
    addToCart(product, defaultSize, defaultColor.name, defaultColor.hex, 1);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1600);
  };

  const handleWishlistClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    toggleWishlist(product.id);
  };

  return (
    <article
      onClick={() => onSelect(product)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(product);
        }
      }}
      tabIndex={0}
      role="button"
      aria-label={`View ${product.name}, ${formatINR(displayPrice)}`}
      className="group cursor-pointer flex flex-col bg-white border border-slate-200/90 rounded-xl overflow-hidden shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2874F0]"
    >
      {/* Image + Share & Wishlist Buttons */}
      <div className="aspect-[4/3] w-full bg-slate-100 relative overflow-hidden">
        <ProductMedia
          imageUrl={product.imageUrl}
          alt={product.name}
          category={product.category}
        />

        <div className="absolute top-2 right-2 flex items-center gap-1.5 z-10">
          <ProductShareButton
            variant="icon"
            title={product.name}
            text={`Check out ${product.name} at ${formatINR(displayPrice)} on NIMO Fashion`}
            url={buildProductShareUrl(product.id)}
          />

          <button
            type="button"
            onClick={handleWishlistClick}
            aria-label={
              isWishlisted
                ? `Remove ${product.name} from wishlist`
                : `Add ${product.name} to wishlist`
            }
            className="w-8 h-8 rounded-full bg-white/90 backdrop-blur-xs border border-slate-200/80 shadow-xs flex items-center justify-center text-slate-600 hover:text-rose-600 transition-colors cursor-pointer"
          >
            <Heart
              className={`w-4 h-4 ${
                isWishlisted ? 'fill-rose-500 text-rose-500' : ''
              }`}
            />
          </button>
        </div>

        {isOutOfStock && (
          <div className="absolute inset-0 bg-white/75 flex items-center justify-center">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-900 bg-white px-2.5 py-1 rounded border border-slate-300">
              Out of Stock
            </span>
          </div>
        )}
      </div>

      {/* Card Body */}
      <div className="p-2.5 sm:p-3.5 flex flex-col flex-1 justify-between gap-2">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1.5 text-[11px] text-slate-500">
            <span className="font-medium truncate">{product.category}</span>
            {product.colors.length > 0 && (
              <div className="flex items-center gap-1 shrink-0" aria-label="Colors">
                {product.colors.slice(0, 3).map((color) => (
                  <span
                    key={color.name}
                    title={color.name}
                    className="w-2.5 h-2.5 rounded-full border border-slate-300"
                    style={{ backgroundColor: color.hex }}
                  />
                ))}
              </div>
            )}
          </div>

          <h3 className="text-xs sm:text-sm font-semibold text-slate-900 line-clamp-2 min-h-[2.25rem] sm:min-h-[2.5rem] leading-snug group-hover:text-[#2874F0] transition-colors">
            {product.name}
          </h3>

          {/* Real Customer Rating */}
          <div className="flex items-center gap-1.5 min-h-[20px]">
            {avgRating !== null ? (
              <>
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-700 text-white text-[10px] sm:text-[11px] font-semibold tabular-nums">
                  <span>{avgRating}</span>
                  <Star className="w-2.5 h-2.5 fill-current" />
                </span>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  ({productReviews.length})
                </span>
              </>
            ) : (
              <span className="text-[11px] text-slate-400">No reviews yet</span>
            )}
          </div>
        </div>

        <div className="space-y-2 pt-1">
          {/* Price + Original Price + Discount % */}
          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 tabular-nums">
            <span className="text-sm sm:text-base font-bold text-slate-950">
              {formatINR(displayPrice)}
            </span>
            {strikePrice && (
              <span className="text-[11px] sm:text-xs text-slate-400 line-through">
                {formatINR(strikePrice)}
              </span>
            )}
            {discountPercent > 0 && (
              <span className="text-[11px] sm:text-xs font-semibold text-emerald-700">
                {discountPercent}% off
              </span>
            )}
          </div>

          {memberDiscount > 0 && !isOutOfStock && (
            <p className="text-[10px] sm:text-[11px] font-medium text-[#1D4ED8]">
              {memberPct}% Member Card price applied
            </p>
          )}

          <button
            type="button"
            disabled={isOutOfStock}
            onClick={handleQuickAddToCart}
            className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              isOutOfStock
                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                : justAdded
                  ? 'bg-emerald-700 text-white'
                  : 'bg-[#EFF6FF] text-[#1D4ED8] border border-blue-200 hover:bg-[#2874F0] hover:text-white hover:border-[#2874F0]'
            }`}
          >
            {justAdded ? (
              <>
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>Added</span>
              </>
            ) : (
              <>
                <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
                <span>{isOutOfStock ? 'Out of Stock' : 'Add to Cart'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}
