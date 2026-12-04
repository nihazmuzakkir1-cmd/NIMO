import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useStore } from '../context/StoreContext';
import { Product } from '../types/store';
import { ProductCard } from './ProductCard';

interface ShopViewProps {
  selectedCategory: string;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  onCategoryChange: (cat: string) => void;
  onSelectProduct: (product: Product) => void;
}

type SortOption = 'newest' | 'price-asc' | 'price-desc';

export function ShopView({
  selectedCategory,
  searchQuery: externalSearchQuery,
  onSearchChange,
  onCategoryChange,
  onSelectProduct,
}: ShopViewProps) {
  const { products, categories, liveSell, liveSellProducts } = useStore();
  const [localSearchQuery, setLocalSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [inStockOnly, setInStockOnly] = useState(false);

  const searchQuery =
    externalSearchQuery !== undefined ? externalSearchQuery : localSearchQuery;
  const setSearchQuery = onSearchChange || setLocalSearchQuery;

  const hasLiveSell = liveSell.active && liveSellProducts.length > 0;

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      const matchesCat =
        selectedCategory === 'All' ||
        (selectedCategory === 'Live Sell'
          ? liveSell.active && liveSell.productIds.includes(p.id)
          : p.category === selectedCategory);
      const matchesStock = !inStockOnly || p.stock > 0;
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.colors.some((c) => c.name.toLowerCase().includes(q));
      return matchesCat && matchesStock && matchesSearch;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'price-asc') return a.price - b.price;
      if (sortBy === 'price-desc') return b.price - a.price;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [products, selectedCategory, searchQuery, sortBy, inStockOnly, liveSell]);

  const filterCategories = hasLiveSell
    ? ['All', 'Live Sell', ...categories]
    : ['All', ...categories];

  return (
    <div className="bg-[#F1F3F6] min-h-screen pb-10">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4">
        {/* Header & Inline Search Bar */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950">
              {selectedCategory === 'All' ? 'All Categories' : selectedCategory}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 tabular-nums">
              {filteredProducts.length} product{filteredProducts.length === 1 ? '' : 's'} found
              {searchQuery.trim() ? ` for "${searchQuery.trim()}"` : ''}
            </p>
          </div>

          <div className="w-full md:w-80 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search for shirts, jeans, shoes..."
              aria-label="Filter products"
              className="w-full min-h-[42px] pl-10 pr-9 py-2 text-sm bg-[#F1F3F6] border border-slate-200 rounded-lg text-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-[#2874F0] focus:bg-white transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Category Filter Tabs + Sort Controls */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-3 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
            role="tablist"
            aria-label="Product categories"
          >
            {filterCategories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onCategoryChange(cat)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#2874F0] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-[#EFF6FF] hover:text-[#1D4ED8]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer min-h-[38px]">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="w-4 h-4 accent-[#2874F0] rounded"
              />
              <span>In stock only</span>
            </label>

            <div className="inline-flex items-center gap-1.5 border border-slate-200 rounded-lg px-2.5 min-h-[38px] bg-white">
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                aria-label="Sort products"
                className="text-xs sm:text-sm font-medium text-slate-900 bg-transparent focus:outline-none py-1 cursor-pointer"
              >
                <option value="newest">Newest</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
              </select>
            </div>
          </div>
        </div>

        {/* Product Grid or Empty State */}
        {filteredProducts.length === 0 ? (
          <div className="py-16 text-center border border-slate-200 rounded-xl bg-white px-6">
            <p className="font-display text-lg font-bold text-slate-950">
              {selectedCategory !== 'All' && !searchQuery.trim() && !inStockOnly
                ? `No products in ${selectedCategory} yet`
                : 'No matching products found'}
            </p>
            <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
              {selectedCategory !== 'All' && !searchQuery.trim() && !inStockOnly
                ? `New ${selectedCategory} arrivals added from the Nimo Admin Portal will appear here automatically.`
                : 'Try clearing your search term or switching back to all categories.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                onCategoryChange('All');
                setInStockOnly(false);
              }}
              className="mt-5 min-h-[44px] px-5 py-2 bg-[#2874F0] text-white text-sm font-semibold rounded-lg hover:bg-[#1E5FCC] transition-colors cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4">
            {filteredProducts.map((product) => (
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
