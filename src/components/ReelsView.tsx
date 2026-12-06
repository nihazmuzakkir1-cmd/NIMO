import {
  Check,
  Clapperboard,
  Heart,
  Pause,
  Play,
  ShoppingBag,
  ShoppingCart,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../context/StoreContext';
import { AppView, Product, ProductReel } from '../types/store';
import {
  buildReelShareUrl,
  formatINR,
  getYouTubeEmbedUrl,
  isDirectVideoUrl,
} from '../utils/format';
import { ProductMedia } from './ProductMedia';
import { ProductShareButton } from './ProductShareButton';

interface ReelsViewProps {
  initialReelId?: string | null;
  onSelectProduct: (product: Product) => void;
  onNavigate: (view: AppView) => void;
}

interface SingleReelCardProps {
  reel: ProductReel;
  product: Product | undefined;
  isActive: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onSelectProduct: (product: Product) => void;
  onAddProductToCart: (product: Product) => void;
  onLike: (reelId: string) => Promise<void>;
  onShare: (reelId: string) => void;
  registerNode: (el: HTMLDivElement | null) => void;
}

function SingleReelCard({
  reel,
  product,
  isActive,
  muted,
  onToggleMute,
  onSelectProduct,
  onAddProductToCart,
  onLike,
  onShare,
  registerNode,
}: SingleReelCardProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [pausedByUser, setPausedByUser] = useState(false);
  const [addedToCart, setAddedToCart] = useState(false);

  const isDirectVid = isDirectVideoUrl(reel.videoUrl);
  const youtubeEmbed = !isDirectVid ? getYouTubeEmbedUrl(reel.videoUrl) : null;

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = muted;
    if (isActive && !pausedByUser) {
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Ignore browser autoplay rejection before interaction
        });
      }
    } else {
      el.pause();
    }
  }, [isActive, muted, pausedByUser]);

  const handleTogglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      setPausedByUser(false);
      void el.play().catch(() => {});
    } else {
      setPausedByUser(true);
      el.pause();
    }
  };

  const discountPct =
    product?.compareAtPrice && product.compareAtPrice > product.price
      ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
      : 0;

  return (
    <div
      ref={registerNode}
      data-reel-id={reel.id}
      className="snap-start h-full w-full flex items-center justify-center py-2 sm:py-4"
    >
      <div className="relative w-full max-w-[420px] h-full aspect-[9/16] rounded-2xl overflow-hidden bg-slate-950 shadow-2xl border border-slate-800">
        {isDirectVid ? (
          <video
            ref={videoRef}
            src={reel.videoUrl}
            poster={reel.thumbnailUrl}
            loop
            playsInline
            muted={muted}
            onClick={handleTogglePlay}
            className="w-full h-full object-cover cursor-pointer"
          />
        ) : youtubeEmbed ? (
          <iframe
            src={youtubeEmbed}
            title={reel.caption || 'Product Reel'}
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
            className="w-full h-full border-0"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-slate-300 p-6 text-center">
            <Clapperboard className="w-10 h-10 mb-2 text-slate-500" />
            <p className="text-xs">Video preview unavailable</p>
          </div>
        )}

        {/* Top Gradient + Play Status Indicator */}
        <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/60 to-transparent pointer-events-none" />

        {isDirectVid && (
          <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={pausedByUser ? 'Play reel' : 'Pause reel'}
              className="w-9 h-9 rounded-full bg-slate-900/60 backdrop-blur-md text-white flex items-center justify-center cursor-pointer"
            >
              {pausedByUser ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute video' : 'Mute video'}
              className="w-9 h-9 rounded-full bg-slate-900/60 backdrop-blur-md text-white flex items-center justify-center cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        )}

        {/* Right Social Action Rail: Like & Share */}
        <div className="absolute right-3 bottom-36 z-20 flex flex-col items-center gap-4">
          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              onClick={() => void onLike(reel.id)}
              aria-label={`Like reel (${reel.likesCount} likes)`}
              className="w-11 h-11 rounded-full bg-slate-900/60 backdrop-blur-md text-white flex items-center justify-center hover:bg-slate-900/80 cursor-pointer"
            >
              <Heart
                className={`w-5 h-5 transition-colors ${
                  reel.likedByMe ? 'fill-rose-500 text-rose-500' : 'text-white'
                }`}
              />
            </button>
            <span className="text-[11px] font-bold text-white drop-shadow tabular-nums">
              {reel.likesCount}
            </span>
          </div>

          <div className="flex flex-col items-center gap-1">
            <ProductShareButton
              variant="reel"
              title={product ? product.name : 'NIMO Product Reel'}
              text={reel.caption || 'Check out this look on NIMO Fashion!'}
              url={buildReelShareUrl(reel.id)}
              onShared={() => onShare(reel.id)}
            />
            <span className="text-[11px] font-bold text-white drop-shadow tabular-nums">
              {reel.sharesCount}
            </span>
          </div>
        </div>

        {/* Bottom Caption + Linked Product Shopping Overlay */}
        <div className="absolute inset-x-0 bottom-0 pt-14 pb-3 px-3 bg-gradient-to-t from-black/90 via-black/55 to-transparent space-y-2.5 z-10">
          <p className="text-xs sm:text-sm font-medium text-white line-clamp-2 pr-14 drop-shadow">
            {reel.caption}
          </p>

          {product && (
            <div className="rounded-xl bg-white/95 backdrop-blur-md p-2.5 flex items-center gap-2.5 shadow-lg border border-white/50">
              <button
                type="button"
                onClick={() => onSelectProduct(product)}
                className="w-12 h-12 rounded-lg overflow-hidden bg-slate-100 shrink-0 cursor-pointer"
              >
                <ProductMedia
                  imageUrl={product.imageUrl}
                  alt={product.name}
                  category={product.category}
                />
              </button>

              <div
                onClick={() => onSelectProduct(product)}
                className="min-w-0 flex-1 cursor-pointer"
              >
                <p className="text-xs font-bold text-slate-950 truncate">{product.name}</p>
                <div className="flex items-center gap-1.5 mt-0.5 tabular-nums">
                  <span className="text-xs font-extrabold text-slate-950">
                    {formatINR(product.price)}
                  </span>
                  {discountPct > 0 && (
                    <span className="text-[10px] font-bold text-emerald-700">
                      {discountPct}% off
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={product.stock <= 0}
                  onClick={() => {
                    onAddProductToCart(product);
                    setAddedToCart(true);
                    window.setTimeout(() => setAddedToCart(false), 1600);
                  }}
                  aria-label={`Add ${product.name} to cart`}
                  className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                    addedToCart
                      ? 'bg-emerald-700 text-white'
                      : 'bg-[#FF9F00] text-slate-950 hover:bg-amber-500'
                  }`}
                >
                  {addedToCart ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <ShoppingCart className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onSelectProduct(product)}
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#2874F0] text-white text-[11px] font-bold inline-flex items-center gap-1 hover:bg-[#1E5FCC] cursor-pointer whitespace-nowrap"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>Shop</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ReelsView({ initialReelId, onSelectProduct, onNavigate }: ReelsViewProps) {
  const {
    reels,
    products,
    currentUser,
    addToCart,
    toggleReelLike,
    recordReelShare,
  } = useStore();

  const activeReels = useMemo(() => {
    const list = reels.filter((r) => r.active);
    if (!initialReelId) return list;
    const target = list.find((r) => r.id === initialReelId);
    if (!target) return list;
    return [target, ...list.filter((r) => r.id !== initialReelId)];
  }, [reels, initialReelId]);

  const [activeId, setActiveId] = useState<string | null>(activeReels[0]?.id || null);
  const [muted, setMuted] = useState(true);
  const [authNotice, setAuthNotice] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const itemNodesRef = useRef<Map<string, HTMLDivElement>>(new Map());

  useEffect(() => {
    if (!activeId && activeReels.length > 0) {
      setActiveId(activeReels[0].id);
    }
  }, [activeId, activeReels]);

  useEffect(() => {
    const root = containerRef.current;
    if (!root || activeReels.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const id = entry.target.getAttribute('data-reel-id');
            if (id) setActiveId(id);
          }
        }
      },
      { root, threshold: [0.6] }
    );

    itemNodesRef.current.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [activeReels]);

  const handleLike = async (reelId: string) => {
    if (!currentUser) {
      setAuthNotice(true);
      return;
    }
    setAuthNotice(false);
    await toggleReelLike(reelId);
  };

  const handleAddFromReel = (product: Product) => {
    const size = product.sizes[0] || 'Standard';
    const color = product.colors[0] || { name: 'Standard', hex: '#18181B' };
    addToCart(product, size, color.name, color.hex, 1);
  };

  if (activeReels.length === 0) {
    return (
      <div className="bg-[#F1F3F6] min-h-screen flex items-center justify-center px-4 py-12">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-7 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] text-[#2874F0] flex items-center justify-center mx-auto">
            <Clapperboard className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-slate-950">
              No Product Reels Published Yet
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Short fashion reels uploaded by the Nimo Store team will appear right here for instant shopping.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('shop')}
            className="min-h-[44px] px-5 rounded-xl bg-[#2874F0] text-white text-sm font-semibold hover:bg-[#1E5FCC] cursor-pointer"
          >
            Browse All Products
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-slate-950 relative">
      {authNotice && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-40 bg-white border border-blue-200 shadow-lg rounded-xl px-4 py-2.5 flex items-center gap-3 text-xs">
          <span className="font-medium text-slate-800">Sign in to like reels.</span>
          <button
            type="button"
            onClick={() => {
              setAuthNotice(false);
              onNavigate('account');
            }}
            className="px-2.5 py-1 rounded-lg bg-[#2874F0] text-white font-semibold cursor-pointer"
          >
            Sign In
          </button>
        </div>
      )}

      <div
        ref={containerRef}
        className="h-[calc(100dvh-160px)] md:h-[calc(100vh-110px)] overflow-y-scroll snap-y snap-mandatory no-scrollbar px-2"
      >
        {activeReels.map((reel) => (
          <SingleReelCard
            key={reel.id}
            reel={reel}
            product={products.find((p) => p.id === reel.productId)}
            isActive={activeId === reel.id}
            muted={muted}
            onToggleMute={() => setMuted((m) => !m)}
            onSelectProduct={onSelectProduct}
            onAddProductToCart={handleAddFromReel}
            onLike={handleLike}
            onShare={(id) => void recordReelShare(id)}
            registerNode={(el) => {
              if (el) {
                itemNodesRef.current.set(reel.id, el);
              } else {
                itemNodesRef.current.delete(reel.id);
              }
            }}
          />
        ))}
      </div>
    </div>
  );
}
