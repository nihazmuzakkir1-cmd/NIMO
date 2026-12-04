import { MessageCircle, Radio, ShoppingBag } from 'lucide-react';
import { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { Product } from '../types/store';
import {
  calculateMemberCardDiscount,
  formatDateIN,
  formatINR,
  formatWhatsAppHref,
  isSafeExternalUrl,
} from '../utils/format';
import { ProductMedia } from './ProductMedia';
import { VideoPlayerPanel } from './VideoPlayerPanel';

interface LiveSellViewProps {
  onSelectProduct: (product: Product) => void;
  onBrowseShop: () => void;
  onGoToCart: () => void;
  onOrderNow: () => void;
}

export function LiveSellView({
  onSelectProduct,
  onBrowseShop,
  onGoToCart,
  onOrderNow,
}: LiveSellViewProps) {
  const { liveSell, liveSellProducts, storeSettings, activeMemberCard, addToCart } =
    useStore();
  const [selectedSizes, setSelectedSizes] = useState<Record<string, string>>({});
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});
  const [rowError, setRowError] = useState<{ id: string; text: string } | null>(null);

  const hasVideo =
    Boolean(liveSell.uploadedVideoName) || isSafeExternalUrl(liveSell.liveStreamUrl);
  const whatsappLiveHref = formatWhatsAppHref(
    storeSettings.whatsappNumber,
    `Hi Nimo, I am watching the "${liveSell.title}" live sell and would like sizing/product details.`
  );

  const handleQuickAdd = (product: Product, goToCheckout = false) => {
    setRowError(null);
    const size = selectedSizes[product.id] || product.sizes[0] || '';
    const defaultColor = product.colors[0] || { name: 'Standard', hex: '#18181B' };
    const res = addToCart(product, size, defaultColor.name, defaultColor.hex, 1);
    if (!res.ok) {
      setRowError({ id: product.id, text: res.error || 'Unable to add item.' });
      return;
    }
    if (goToCheckout) {
      onOrderNow();
      return;
    }
    setAddedIds((prev) => ({ ...prev, [product.id]: true }));
    setTimeout(() => {
      setAddedIds((prev) => ({ ...prev, [product.id]: false }));
    }, 1800);
  };

  if (!liveSell.active) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 text-center">
        <div className="border border-zinc-200 rounded-2xl bg-stone-50 px-6 py-14 space-y-4">
          <Radio className="w-10 h-10 text-zinc-400 mx-auto" strokeWidth={1.5} />
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-950 text-balance">
            No Live Sell session is running right now
          </h1>
          <p className="text-sm text-zinc-600 max-w-md mx-auto">
            Browse our full Nimo clothing and footwear collection with fast delivery across Goalpara district and 3% instant UPI discount, or message us on WhatsApp for the next live session.
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onBrowseShop}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-zinc-950 text-white text-sm font-semibold hover:bg-zinc-800 whitespace-nowrap cursor-pointer"
            >
              Browse Full Store
            </button>
            <a
              href={whatsappLiveHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-5 py-2.5 rounded-xl border border-zinc-300 bg-white text-sm font-medium text-zinc-900 inline-flex items-center gap-2 hover:border-zinc-950 whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp Live Updates</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
      {/* Live Sell Showcase Header & Video Player */}
      <section className="border border-zinc-200 rounded-2xl bg-stone-50 p-5 sm:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-medium text-zinc-600">
              Live Sell Showcase · Updated {formatDateIN(liveSell.updatedAt)} ·{' '}
              <span className="tabular-nums">{liveSellProducts.length}</span>{' '}
              {liveSellProducts.length === 1 ? 'item' : 'items'} live
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-zinc-950 text-balance">
              {liveSell.title}
            </h1>
            {liveSell.description && (
              <p className="text-sm sm:text-base text-zinc-600 leading-relaxed">
                {liveSell.description}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <a
              href={whatsappLiveHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-zinc-300 bg-white text-sm font-medium text-zinc-900 inline-flex items-center gap-2 hover:border-zinc-950 whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Ask on WhatsApp</span>
            </a>

            <button
              type="button"
              onClick={onGoToCart}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-zinc-950 text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-zinc-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>View Bag</span>
            </button>
          </div>
        </div>

        {hasVideo && (
          <div className="max-w-3xl">
            <VideoPlayerPanel
              storageKey="live_sell_video"
              uploadedVideoName={liveSell.uploadedVideoName}
              videoUrl={liveSell.liveStreamUrl}
              title={liveSell.title}
            />
          </div>
        )}
      </section>

      {/* Live Sell Products */}
      {liveSellProducts.length === 0 ? (
        <div className="border border-zinc-200 rounded-2xl bg-stone-50 px-6 py-12 text-center space-y-3">
          <p className="font-display text-lg font-semibold text-zinc-950">
            Live items are being updated
          </p>
          <p className="text-sm text-zinc-500 max-w-md mx-auto">
            The store admin has turned on Live Sell and will pin products here shortly.
          </p>
          <button
            type="button"
            onClick={onBrowseShop}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-zinc-950 text-white text-sm font-semibold hover:bg-zinc-800 cursor-pointer"
          >
            Shop Full Catalog
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-lg sm:text-xl font-bold text-zinc-950">
              Order from Live Sell
            </h2>
            <p className="text-xs text-zinc-500">
              {(storeSettings.deliveryCharge ?? 0) === 0
                ? 'Free Goalpara district shipping'
                : `Delivery ${formatINR(storeSettings.deliveryCharge!)}`}{' '}
              · 3% off on UPI
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {liveSellProducts.map((product) => {
              const activeSize = selectedSizes[product.id] || product.sizes[0] || '';
              const isOutOfStock = product.stock <= 0;
              const wasAdded = Boolean(addedIds[product.id]);
              const memberDiscount = activeMemberCard
                ? calculateMemberCardDiscount(product.price, true)
                : 0;
              const displayPrice = Math.max(0, product.price - memberDiscount);
              const strikePrice =
                memberDiscount > 0
                  ? product.price
                  : product.compareAtPrice && product.compareAtPrice > product.price
                    ? product.compareAtPrice
                    : undefined;

              return (
                <article
                  key={product.id}
                  className="flex flex-col border border-zinc-200 rounded-xl bg-white overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => onSelectProduct(product)}
                    className="aspect-[4/3] w-full bg-stone-100 relative overflow-hidden block text-left cursor-pointer"
                  >
                    <ProductMedia
                      imageUrl={product.imageUrl}
                      alt={product.name}
                      category={product.category}
                    />
                    {isOutOfStock && (
                      <div className="absolute inset-0 bg-white/75 flex items-center justify-center">
                        <span className="text-xs font-semibold uppercase tracking-wider text-zinc-900 bg-white px-3 py-1 border border-zinc-300">
                          Sold Out
                        </span>
                      </div>
                    )}
                  </button>

                  <div className="p-4 flex flex-col flex-1 justify-between gap-3">
                    <div>
                      <p className="text-xs text-zinc-500 tabular-nums">
                        {product.category} ·{' '}
                        {isOutOfStock ? 'Out of stock' : `${product.stock} left`}
                        {memberDiscount > 0 && !isOutOfStock ? ' · 10% Card Off' : ''}
                      </p>
                      <button
                        type="button"
                        onClick={() => onSelectProduct(product)}
                        className="mt-1 text-left text-base font-semibold text-zinc-950 hover:underline underline-offset-4 line-clamp-1 cursor-pointer"
                      >
                        {product.name}
                      </button>

                      <div className="mt-1.5 flex items-baseline gap-2 tabular-nums">
                        <span className="text-base font-bold text-zinc-950">
                          {formatINR(displayPrice)}
                        </span>
                        {strikePrice && (
                          <span className="text-xs text-zinc-400 line-through">
                            {formatINR(strikePrice)}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Quick Size Picker */}
                    {product.sizes.length > 0 && (
                      <div
                        className="flex flex-wrap gap-1.5"
                        role="group"
                        aria-label={`Sizes for ${product.name}`}
                      >
                        {product.sizes.map((size) => {
                          const selected = activeSize === size;
                          return (
                            <button
                              key={size}
                              type="button"
                              onClick={() =>
                                setSelectedSizes((prev) => ({ ...prev, [product.id]: size }))
                              }
                              className={`min-h-[34px] min-w-[38px] px-2.5 rounded-md border text-xs font-medium whitespace-nowrap cursor-pointer ${
                                selected
                                  ? 'bg-zinc-950 text-white border-zinc-950'
                                  : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-950'
                              }`}
                            >
                              {size}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {rowError?.id === product.id && (
                      <p className="text-xs text-red-700">{rowError.text}</p>
                    )}

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        disabled={isOutOfStock}
                        onClick={() => handleQuickAdd(product, false)}
                        className="min-h-[44px] px-3 py-2 rounded-lg border border-zinc-300 bg-white text-zinc-950 text-xs font-semibold hover:border-zinc-950 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                      >
                        {isOutOfStock
                          ? 'Sold Out'
                          : wasAdded
                            ? 'Added'
                            : 'Add to Bag'}
                      </button>
                      <button
                        type="button"
                        disabled={isOutOfStock}
                        onClick={() => handleQuickAdd(product, true)}
                        className="min-h-[44px] px-3 py-2 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 disabled:bg-zinc-300 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                      >
                        Order Now
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
