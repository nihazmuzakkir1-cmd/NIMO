import { ArrowRight, CreditCard, Lock, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  calculateMemberCardDiscount,
  calculateShipping,
  calculateUpiDiscount,
  formatINR,
} from '../utils/format';
import { ProductMedia } from './ProductMedia';

interface CartViewProps {
  onCheckout: () => void;
  onContinueShopping: () => void;
  onOpenMemberCard: () => void;
}

export function CartView({
  onCheckout,
  onContinueShopping,
  onOpenMemberCard,
}: CartViewProps) {
  const {
    cart,
    cartCount,
    cartSubtotal,
    storeSettings,
    activeMemberCard,
    pendingMemberCard,
    memberCardConfig,
    currentUser,
    updateCartQuantity,
    removeFromCart,
  } = useStore();

  const deliveryCharge = storeSettings.deliveryCharge ?? 0;
  const freeThreshold = storeSettings.freeDeliveryThreshold ?? 0;
  const cartShipping = calculateShipping(cartSubtotal, deliveryCharge, freeThreshold);
  const remainingForFreeDelivery =
    deliveryCharge > 0 && freeThreshold > 0 && cartSubtotal < freeThreshold
      ? Math.max(0, freeThreshold - cartSubtotal)
      : 0;

  const activePct =
    activeMemberCard?.discountPercent || memberCardConfig.discountPercent || 10;
  const cardPrice = memberCardConfig.price || 151;
  const cardDiscount = activeMemberCard
    ? calculateMemberCardDiscount(cartSubtotal, true, activePct)
    : 0;
  const postCardSubtotal = Math.max(0, cartSubtotal - cardDiscount);
  const potentialUpiDiscount = calculateUpiDiscount(postCardSubtotal, 'UPI');
  const potentialCardDiscount = calculateMemberCardDiscount(
    cartSubtotal,
    true,
    memberCardConfig.discountPercent || 10
  );
  const estimatedTotal = Math.max(0, postCardSubtotal + cartShipping);

  const isCustomerSignedIn = currentUser?.role === 'customer';

  if (cart.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <div className="border border-zinc-200 rounded-2xl bg-stone-50 px-6 py-14">
          <ShoppingBag className="w-10 h-10 text-zinc-400 mx-auto" strokeWidth={1.5} />
          <h1 className="mt-4 font-display text-2xl font-bold text-zinc-950">
            Your shopping bag is empty
          </h1>
          <p className="mt-1.5 text-sm text-zinc-500 max-w-sm mx-auto">
            Explore Nimo shirts, t-shirts, jeans, pants, and sneakers tailored for everyday wear.
          </p>
          <button
            type="button"
            onClick={onContinueShopping}
            className="mt-6 min-h-[44px] px-6 py-2.5 rounded-xl bg-[#2874F0] text-white text-sm font-semibold hover:bg-[#1E5FCC] transition-colors cursor-pointer"
          >
            Browse Collection
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <div className="flex items-baseline justify-between mb-6">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950">
          Shopping Bag
        </h1>
        <span className="text-sm text-zinc-500 tabular-nums">
          {cartCount} item{cartCount === 1 ? '' : 's'}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Line Items */}
        <div className="lg:col-span-8 divide-y divide-zinc-200 border-t border-b border-zinc-200">
          {cart.map((item) => (
            <div key={item.id} className="py-4 sm:py-5 flex gap-4">
              <div className="w-24 sm:w-28 aspect-[4/3] rounded-xl overflow-hidden bg-stone-100 border border-zinc-200/70 shrink-0">
                <ProductMedia
                  imageUrl={item.imageUrl}
                  alt={item.name}
                  category={item.category}
                />
              </div>

              <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-zinc-500 font-medium">
                      {item.category}
                    </p>
                    <h2 className="text-sm sm:text-base font-semibold text-zinc-950 truncate">
                      {item.name}
                    </h2>
                    <p className="mt-0.5 text-xs text-zinc-600">
                      Size {item.size} · {item.colorName}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => removeFromCart(item.id)}
                    aria-label={`Remove ${item.name}`}
                    className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-zinc-400 hover:text-red-600 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4 pt-1">
                  <div className="inline-flex items-center border border-zinc-200 rounded-lg">
                    <button
                      type="button"
                      onClick={() => updateCartQuantity(item.id, item.quantity - 1)}
                      aria-label="Decrease quantity"
                      className="w-10 h-10 flex items-center justify-center text-zinc-700 hover:text-zinc-950 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-8 text-center text-xs sm:text-sm font-semibold tabular-nums">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateCartQuantity(item.id, item.quantity + 1)}
                      aria-label="Increase quantity"
                      className="w-10 h-10 flex items-center justify-center text-zinc-700 hover:text-zinc-950 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="text-right tabular-nums">
                    <span className="text-sm sm:text-base font-semibold text-zinc-950">
                      {formatINR(item.price * item.quantity)}
                    </span>
                    {item.quantity > 1 && (
                      <p className="text-[11px] text-zinc-400">
                        {formatINR(item.price)} each
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Order Summary */}
        <aside className="lg:col-span-4 border border-zinc-200 rounded-2xl p-5 sm:p-6 bg-stone-50 space-y-4">
          <h2 className="font-display text-lg font-bold text-zinc-950">
            Order Summary
          </h2>

          <div className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2.5 space-y-1">
            <p className="font-semibold">
              {deliveryCharge === 0
                ? 'Free shipping included across Goalpara district (Assam).'
                : cartShipping === 0
                  ? `Free delivery unlocked (orders ${formatINR(freeThreshold)}+).`
                  : remainingForFreeDelivery > 0
                    ? `Delivery charge ${formatINR(deliveryCharge)} · Add ${formatINR(
                        remainingForFreeDelivery
                      )} more for Free Delivery.`
                    : `Standard delivery charge: ${formatINR(deliveryCharge)}.`}
            </p>
            {potentialUpiDiscount > 0 && (
              <p className="text-emerald-800">
                Pay via UPI at checkout for an instant 3% off (Save{' '}
                <span className="font-semibold tabular-nums">
                  {formatINR(potentialUpiDiscount)}
                </span>
                ).
              </p>
            )}
          </div>

          {activeMemberCard ? (
            <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50 text-xs text-emerald-950 space-y-0.5">
              <p className="font-semibold flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {activePct}% Member Discount Active ({activeMemberCard.memberId})
                </span>
              </p>
              <p className="text-emerald-800">
                Applied automatically across all items in your bag.
              </p>
            </div>
          ) : pendingMemberCard ? (
            <div className="p-3 rounded-xl border border-amber-200 bg-amber-50 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-amber-950">
                  Card {pendingMemberCard.memberId} · Pending Verification
                </p>
                <p className="text-[11px] text-amber-900 mt-0.5">
                  {memberCardConfig.discountPercent}% discount applies automatically once verified.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenMemberCard}
                className="min-h-[36px] px-3 rounded-lg border border-amber-300 bg-white text-xs font-semibold text-zinc-950 whitespace-nowrap shrink-0 cursor-pointer"
              >
                View Card
              </button>
            </div>
          ) : (
            <div className="p-3 rounded-xl border border-zinc-200 bg-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-zinc-950 flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {memberCardConfig.cardName} · {formatINR(cardPrice)}
                  </span>
                </p>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Save {memberCardConfig.discountPercent}% ({formatINR(potentialCardDiscount)} on this bag) for {memberCardConfig.validityLabel || '1 Year'}.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenMemberCard}
                className="min-h-[36px] px-3 rounded-lg border border-zinc-300 bg-stone-50 text-xs font-semibold text-zinc-950 hover:border-zinc-950 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Get Card
              </button>
            </div>
          )}

          <dl className="space-y-2.5 text-sm border-t border-zinc-200 pt-4">
            <div className="flex justify-between">
              <dt className="text-zinc-600">Subtotal</dt>
              <dd className="font-medium text-zinc-950 tabular-nums">
                {formatINR(cartSubtotal)}
              </dd>
            </div>
            {cardDiscount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <dt>Member Card ({activePct}% Auto)</dt>
                <dd className="font-medium tabular-nums">-{formatINR(cardDiscount)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-zinc-600">Delivery</dt>
              <dd className="font-medium text-emerald-700 tabular-nums">
                {cartShipping === 0 ? 'Free' : formatINR(cartShipping)}
              </dd>
            </div>
            <div className="flex justify-between border-t border-zinc-200 pt-3 text-base font-bold text-zinc-950">
              <dt>Total</dt>
              <dd className="tabular-nums">{formatINR(estimatedTotal)}</dd>
            </div>
          </dl>

          <p className="text-[11px] text-zinc-500">
            All prices include GST. Coupons &amp; Bonus Wallet apply at checkout · 3% extra off on UPI.
          </p>

          {!isCustomerSignedIn && (
            <div className="flex items-start gap-2 text-[11px] text-[#1D4ED8] bg-[#EFF6FF] border border-blue-200 rounded-lg px-3 py-2">
              <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                Customer sign-in with Gmail or mobile number is required before placing an order.
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onCheckout}
            className="min-h-[48px] w-full px-5 py-3 rounded-xl bg-[#FB641B] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#E55814] active:scale-[0.98] transition-all cursor-pointer"
          >
            <span>
              {isCustomerSignedIn ? 'Proceed to Checkout' : 'Sign In & Checkout'}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </aside>
      </div>
    </div>
  );
}
