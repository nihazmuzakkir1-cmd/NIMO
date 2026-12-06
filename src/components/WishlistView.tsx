import { ArrowRight, Heart, ShoppingBag } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { AppView, Product } from '../types/store';
import { ProductCard } from './ProductCard';

interface WishlistViewProps {
  onSelectProduct: (product: Product) => void;
  onNavigate: (view: AppView) => void;
}

export function WishlistView({ onSelectProduct, onNavigate }: WishlistViewProps) {
  const { wishlistProducts } = useStore();

  return (
    <div className="bg-[#F1F3F6] min-h-screen pb-12">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4">
        <div className="bg-white rounded-xl border border-slate-200/80 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center shrink-0">
              <Heart className="w-5 h-5 fill-rose-500" />
            </div>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-950">
                My Wishlist ({wishlistProducts.length})
              </h1>
              <p className="text-xs text-slate-500">
                Saved Nimo favorites ready to add to your cart anytime
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('shop')}
            className="min-h-[38px] px-3.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:border-[#2874F0] hover:text-[#2874F0] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>Browse More</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {wishlistProducts.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200/80 py-14 px-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center mx-auto">
              <Heart className="w-6 h-6" />
            </div>
            <h2 className="font-display text-lg font-bold text-slate-950">
              Your Wishlist is Empty
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
              Tap the heart icon on any shirt, t-shirt, jeans, pant, or shoe to bookmark your favorite pieces here.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('shop')}
              className="mt-2 min-h-[44px] px-5 rounded-xl bg-[#2874F0] text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#1E5FCC] cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Explore Categories</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4">
            {wishlistProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onSelect={onSelectProduct}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
