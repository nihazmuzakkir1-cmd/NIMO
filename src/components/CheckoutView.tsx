import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  MapPin,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Wallet,
  XCircle,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { useStore } from '../context/StoreContext';
import { Order, PaymentMethod, ShippingAddress } from '../types/store';
import {
  calculateMemberCardDiscount,
  calculateUpiDiscount,
  formatDateIN,
  formatINR,
  GOALPARA_LOCALITIES,
  isGoalparaDistrictAddress,
  isMemberCardCurrentlyValid,
  isSafeImageSource,
  isValidGoalparaPinCode,
  isValidUpiId,
  MEMBER_CARD_PRICE,
  validateUpiTransaction,
} from '../utils/format';

interface CheckoutViewProps {
  deviceCardIds: string[];
  onBackToCart: () => void;
  onOrderConfirmed: (order: Order) => void;
  onViewOrders: () => void;
  onContinueShopping: () => void;
  onOpenMemberCard: () => void;
}

export function CheckoutView({
  deviceCardIds,
  onBackToCart,
  onOrderConfirmed,
  onViewOrders,
  onContinueShopping,
  onOpenMemberCard,
}: CheckoutViewProps) {
  const {
    cart,
    cartSubtotal,
    cartShipping,
    currentUser,
    orders,
    memberCards,
    deviceCardIds: contextDeviceCardIds,
    activeMemberCard: contextActiveMemberCard,
    pendingMemberCard,
    upiSettings,
    referralSettings,
    placeOrder,
    findMemberCardByMemberId,
  } = useStore();

  const mergedDeviceCardIds = useMemo(
    () => Array.from(new Set([...deviceCardIds, ...contextDeviceCardIds])),
    [deviceCardIds, contextDeviceCardIds]
  );

  const autoEligibleCard = useMemo(() => {
    if (contextActiveMemberCard) return contextActiveMemberCard;
    const owned = memberCards.filter((card) => {
      const matchesUser = currentUser && card.customerId === currentUser.id;
      const matchesDevice = mergedDeviceCardIds.includes(card.id);
      return Boolean(matchesUser || matchesDevice);
    });
    return owned.find((c) => isMemberCardCurrentlyValid(c).valid);
  }, [contextActiveMemberCard, memberCards, currentUser, mergedDeviceCardIds]);

  const savedAddressOutsideGoalpara = useMemo(() => {
    const saved = currentUser?.savedAddress;
    if (!saved) return false;
    return !isGoalparaDistrictAddress(saved.state, saved.district, saved.pinCode).valid;
  }, [currentUser?.savedAddress]);

  const [address, setAddress] = useState<ShippingAddress>(() => {
    const saved = currentUser?.savedAddress;
    const savedPinValid = saved?.pinCode ? isValidGoalparaPinCode(saved.pinCode) : false;
    return {
      fullName: saved?.fullName || currentUser?.name || '',
      mobile: saved?.mobile || currentUser?.phone || '',
      addressLine: saved?.addressLine || '',
      state: 'Assam',
      district:
        saved?.district &&
        isGoalparaDistrictAddress('Assam', saved.district, '783129').valid
          ? saved.district
          : 'Goalpara',
      pinCode: savedPinValid ? saved!.pinCode : '',
    };
  });

  const [memberCardInput, setMemberCardInput] = useState(
    () => autoEligibleCard?.memberId || ''
  );
  const [appliedCardId, setAppliedCardId] = useState<string>(
    () => autoEligibleCard?.memberId || ''
  );
  const [manuallyRemovedCard, setManuallyRemovedCard] = useState(false);
  const [cardNotice, setCardNotice] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  useEffect(() => {
    if (autoEligibleCard?.memberId && !manuallyRemovedCard && !appliedCardId) {
      setAppliedCardId(autoEligibleCard.memberId);
      setMemberCardInput(autoEligibleCard.memberId);
    }
  }, [autoEligibleCard?.memberId, manuallyRemovedCard, appliedCardId]);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [upiUtr, setUpiUtr] = useState('');
  const [utrChecked, setUtrChecked] = useState(false);
  const [applyBonus, setApplyBonus] = useState(false);
  const [bonusInput, setBonusInput] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [copiedOrderId, setCopiedOrderId] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  const activeMemberCard = useMemo(() => {
    if (!appliedCardId) return undefined;
    const found = findMemberCardByMemberId(appliedCardId);
    if (!found) return undefined;
    return isMemberCardCurrentlyValid(found).valid ? found : undefined;
  }, [appliedCardId, findMemberCardByMemberId]);

  const utrValidation = useMemo(
    () => validateUpiTransaction(upiUtr, [...orders, ...memberCards]),
    [upiUtr, orders, memberCards]
  );

  const memberCardDiscount = calculateMemberCardDiscount(
    cartSubtotal,
    Boolean(activeMemberCard)
  );
  const postCardSubtotal = Math.max(0, cartSubtotal - memberCardDiscount);
  const upiDiscount = calculateUpiDiscount(postCardSubtotal, paymentMethod);
  const potentialUpiDiscount = calculateUpiDiscount(postCardSubtotal, 'UPI');
  const payableBeforeBonus = Math.max(
    0,
    cartSubtotal - memberCardDiscount - upiDiscount + cartShipping
  );
  const upiPayableBeforeBonus = Math.max(
    0,
    cartSubtotal - memberCardDiscount - potentialUpiDiscount + cartShipping
  );

  const availableWalletBalance =
    currentUser?.role === 'customer'
      ? Math.max(0, Math.floor(currentUser.bonusBalance ?? 0))
      : 0;
  const bonusWalletEligible =
    Boolean(currentUser?.role === 'customer') &&
    referralSettings.enabled &&
    !currentUser?.referralSuspended &&
    availableWalletBalance > 0 &&
    cartSubtotal >= referralSettings.minOrderToRedeemBonus;
  const maxBonusByRule = Math.floor(
    (payableBeforeBonus * referralSettings.maxBonusUsagePercentPerOrder) / 100
  );
  const maxApplicableBonus = bonusWalletEligible
    ? Math.min(availableWalletBalance, maxBonusByRule, payableBeforeBonus)
    : 0;

  const parsedBonusInput = Math.floor(Number(bonusInput) || 0);
  const appliedBonusAmount =
    applyBonus && maxApplicableBonus > 0
      ? Math.min(
          maxApplicableBonus,
          bonusInput.trim() === '' ? maxApplicableBonus : Math.max(0, parsedBonusInput)
        )
      : 0;

  const payableTotal = Math.max(0, payableBeforeBonus - appliedBonusAmount);
  const upiMaxBonus = bonusWalletEligible
    ? Math.min(
        availableWalletBalance,
        Math.floor(
          (upiPayableBeforeBonus * referralSettings.maxBonusUsagePercentPerOrder) / 100
        ),
        upiPayableBeforeBonus
      )
    : 0;
  const upiPayableTotal = Math.max(
    0,
    upiPayableBeforeBonus - (applyBonus ? Math.min(appliedBonusAmount, upiMaxBonus) : 0)
  );

  const hasValidMerchantUpiId = Boolean(upiSettings.upiId && isValidUpiId(upiSettings.upiId));

  const upiDeepLink = hasValidMerchantUpiId
    ? `upi://pay?pa=${encodeURIComponent(upiSettings.upiId)}&pn=${encodeURIComponent(
        upiSettings.merchantName || 'Nimo Fashion'
      )}&am=${payableTotal}&cu=INR&tn=${encodeURIComponent('Nimo Order Payment')}`
    : null;

  const handleCopyUpiId = async () => {
    if (!upiSettings.upiId) return;
    try {
      await navigator.clipboard.writeText(upiSettings.upiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // Clipboard blocked on some mobile webviews
    }
  };

  const handleApplyMemberCard = () => {
    const clean = memberCardInput.trim().toUpperCase();
    if (!clean) {
      setAppliedCardId('');
      setCardNotice({ ok: false, text: 'Enter your Nimo Member ID to apply the 10% offer.' });
      return;
    }
    const found = findMemberCardByMemberId(clean);
    if (!found) {
      setAppliedCardId('');
      setCardNotice({
        ok: false,
        text: `Member ID "${clean}" not found. Check your ID or buy a ₹151 Member Card.`,
      });
      return;
    }
    const check = isMemberCardCurrentlyValid(found);
    if (!check.valid) {
      setAppliedCardId('');
      setCardNotice({
        ok: false,
        text: check.reason || 'This Member Card is not currently valid.',
      });
      return;
    }
    setAppliedCardId(found.memberId);
    setMemberCardInput(found.memberId);
    setCardNotice({
      ok: true,
      text: `10% Member Card offer applied (${found.customerName} · Valid till ${formatDateIN(found.validDate)}).`,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const goalparaCheck = isGoalparaDistrictAddress(
      address.state,
      address.district,
      address.pinCode
    );
    if (!goalparaCheck.valid) {
      setError(
        goalparaCheck.reason ||
          'Delivery is currently available only in Goalpara district, Assam.'
      );
      return;
    }
    if (paymentMethod === 'UPI') {
      setUtrChecked(true);
      if (!utrValidation.valid) {
        setError(utrValidation.reason || 'Invalid UPI transaction ID.');
        return;
      }
    }
    const result = placeOrder(
      address,
      paymentMethod,
      upiUtr,
      activeMemberCard?.memberId,
      appliedBonusAmount
    );
    if (!result.ok || !result.order) {
      setError(result.error || 'Could not place order. Please check your details.');
      return;
    }
    setConfirmedOrder(result.order);
    onOrderConfirmed(result.order);
  };

  if (confirmedOrder) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="border border-zinc-200 rounded-2xl bg-white p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-3.5">
            <CheckCircle2 className="w-7 h-7 text-emerald-700 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                Order Confirmed
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-950 mt-0.5">
                Thank you, {confirmedOrder.address.fullName}
              </h1>
            </div>
          </div>

          {/* Dedicated Order ID Card */}
          <div className="p-4 rounded-xl bg-stone-50 border border-zinc-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Your Order ID (Available for Tracking)
              </p>
              <p className="font-mono text-lg font-bold text-zinc-950 mt-0.5">
                {confirmedOrder.id}
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(confirmedOrder.id);
                  setCopiedOrderId(true);
                  setTimeout(() => setCopiedOrderId(false), 2000);
                } catch {
                  // Ignore clipboard restrictions
                }
              }}
              className="min-h-[40px] px-3.5 rounded-lg border border-zinc-300 bg-white text-xs font-semibold text-zinc-900 inline-flex items-center gap-1.5 hover:border-zinc-950 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copiedOrderId ? 'Copied!' : 'Copy Order ID'}</span>
            </button>
          </div>

          {confirmedOrder.paymentMethod === 'UPI' && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-950 space-y-1.5">
              <p className="font-semibold">
                UPI Payment Status: {confirmedOrder.paymentStatus}
              </p>
              <p>
                Submitted UTR / Ref:{' '}
                <span className="font-mono font-semibold">
                  {confirmedOrder.upiTransactionId}
                </span>
              </p>
              <p>
                Our team will verify this UPI transfer in PhonePe before dispatch. You can check live verification updates in Order History.
              </p>
            </div>
          )}

          {confirmedOrder.paymentMethod === 'COD' && (
            <div className="p-4 rounded-xl bg-stone-50 border border-zinc-200 text-xs sm:text-sm text-zinc-800">
              <span className="font-semibold">Cash on Delivery:</span> Please keep{' '}
              <span className="font-semibold tabular-nums">
                {formatINR(confirmedOrder.total)}
              </span>{' '}
              ready via cash or courier UPI when your parcel arrives.
            </div>
          )}

          <div className="border-t border-b border-zinc-200 py-4 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Items Ordered
            </h2>
            {confirmedOrder.items.map((item) => (
              <div key={item.id} className="flex justify-between text-sm gap-4">
                <span className="text-zinc-800">
                  {item.quantity} × {item.name} ({item.size}, {item.colorName})
                </span>
                <span className="font-medium text-zinc-950 tabular-nums shrink-0">
                  {formatINR(item.price * item.quantity)}
                </span>
              </div>
            ))}
            {(confirmedOrder.memberCardDiscountAmount ?? 0) > 0 && (
              <div className="flex justify-between text-sm pt-2 border-t border-zinc-100 text-emerald-700">
                <span>Member Card Offer (10% · {confirmedOrder.memberCardId})</span>
                <span className="font-medium tabular-nums">
                  -{formatINR(confirmedOrder.memberCardDiscountAmount!)}
                </span>
              </div>
            )}
            {(confirmedOrder.discountAmount ?? 0) > 0 && (
              <div
                className={`flex justify-between text-sm text-emerald-700 ${
                  (confirmedOrder.memberCardDiscountAmount ?? 0) > 0
                    ? ''
                    : 'pt-2 border-t border-zinc-100'
                }`}
              >
                <span>UPI Discount (3%)</span>
                <span className="font-medium tabular-nums">
                  -{formatINR(confirmedOrder.discountAmount!)}
                </span>
              </div>
            )}
            {(confirmedOrder.bonusUsedAmount ?? 0) > 0 && (
              <div
                className={`flex justify-between text-sm text-blue-700 ${
                  (confirmedOrder.memberCardDiscountAmount ?? 0) > 0 ||
                  (confirmedOrder.discountAmount ?? 0) > 0
                    ? ''
                    : 'pt-2 border-t border-zinc-100'
                }`}
              >
                <span>Bonus Wallet Applied</span>
                <span className="font-medium tabular-nums">
                  -{formatINR(confirmedOrder.bonusUsedAmount!)}
                </span>
              </div>
            )}
            <div
              className={`flex justify-between text-sm ${
                (confirmedOrder.discountAmount ?? 0) > 0 ||
                (confirmedOrder.memberCardDiscountAmount ?? 0) > 0 ||
                (confirmedOrder.bonusUsedAmount ?? 0) > 0
                  ? ''
                  : 'pt-2 border-t border-zinc-100'
              }`}
            >
              <span className="text-zinc-500">Delivery</span>
              <span className="tabular-nums text-emerald-700 font-medium">
                {confirmedOrder.shippingFee === 0
                  ? 'Free'
                  : formatINR(confirmedOrder.shippingFee)}
              </span>
            </div>
            <div className="flex justify-between text-base font-bold text-zinc-950">
              <span>Total Amount</span>
              <span className="tabular-nums">{formatINR(confirmedOrder.total)}</span>
            </div>
          </div>

          <div className="text-sm text-zinc-600 space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Shipping Address
            </p>
            <p className="font-medium text-zinc-950">{confirmedOrder.address.fullName}</p>
            <p>{confirmedOrder.address.addressLine}</p>
            <p>
              {confirmedOrder.address.district}, {confirmedOrder.address.state} —{' '}
              <span className="font-mono">{confirmedOrder.address.pinCode}</span>
            </p>
            <p className="font-mono text-xs text-zinc-500">
              Mobile: +91 {confirmedOrder.address.mobile}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={onViewOrders}
              className="min-h-[48px] w-full rounded-xl bg-zinc-950 text-white text-sm font-semibold hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              View Order History
            </button>
            <button
              type="button"
              onClick={onContinueShopping}
              className="min-h-[48px] w-full rounded-xl border border-zinc-300 text-zinc-950 text-sm font-semibold hover:bg-stone-50 transition-colors cursor-pointer"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <button
        type="button"
        onClick={onBackToCart}
        className="min-h-[44px] inline-flex items-center gap-2 text-sm font-medium text-zinc-600 hover:text-zinc-950 mb-4 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Bag</span>
      </button>

      <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 mb-6">
        Checkout
      </h1>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Address & Payment Form */}
        <div className="lg:col-span-7 space-y-6">
          <div className="border border-zinc-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-zinc-950">
                Delivery Address (Goalpara District, Assam)
              </h2>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-800 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-md">
                <MapPin className="w-3 h-3 shrink-0" />
                Goalpara District Only
              </span>
            </div>

            <div className="rounded-xl bg-blue-50/80 border border-blue-200 px-3.5 py-2.5 text-xs text-blue-950">
              Nimo currently delivers exclusively within <strong>Goalpara District, Assam</strong> (PIN codes <strong>783101–783199</strong>, e.g. Takimari, Lakhipur 783129, Goalpara 783101, Dudhnai 783124).
              {savedAddressOutsideGoalpara && (
                <span className="block mt-1 font-medium text-amber-900">
                  Your saved profile address was updated to Assam / Goalpara—please verify your Goalpara street &amp; PIN code below.
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Customer Name *
                </label>
                <input
                  type="text"
                  required
                  value={address.fullName}
                  onChange={(e) => setAddress({ ...address, fullName: e.target.value })}
                  placeholder="e.g. Aarav Sharma"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Mobile Number (+91) *
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  maxLength={10}
                  value={address.mobile}
                  onChange={(e) =>
                    setAddress({
                      ...address,
                      mobile: e.target.value.replace(/[^\d]/g, '').slice(0, 10),
                    })
                  }
                  placeholder="10-digit mobile number"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Full Address (House / Village / Town / Landmark) *
              </label>
              <textarea
                rows={3}
                required
                value={address.addressLine}
                onChange={(e) => setAddress({ ...address, addressLine: e.target.value })}
                placeholder="House no., Takimari / Lakhipur / Goalpara town, near landmark"
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  State *
                </label>
                <select
                  required
                  value={address.state}
                  onChange={(e) => setAddress({ ...address, state: e.target.value })}
                  className="w-full min-h-[44px] px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-stone-50 text-zinc-900 focus:outline-none focus:border-zinc-950"
                >
                  <option value="Assam">Assam</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  District / Locality *
                </label>
                <input
                  type="text"
                  required
                  list="goalpara-district-suggestions"
                  value={address.district}
                  onChange={(e) => setAddress({ ...address, district: e.target.value })}
                  placeholder="Goalpara"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
                <datalist id="goalpara-district-suggestions">
                  {GOALPARA_LOCALITIES.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Goalpara PIN Code *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={6}
                  value={address.pinCode}
                  onChange={(e) =>
                    setAddress({
                      ...address,
                      pinCode: e.target.value.replace(/[^\d]/g, '').slice(0, 6),
                    })
                  }
                  placeholder="e.g. 783129"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
                {address.pinCode.length === 6 && !isValidGoalparaPinCode(address.pinCode) && (
                  <p className="text-[11px] text-red-600 mt-1">
                    Only Goalpara PINs (7831xx) are serviceable.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Payment Options */}
          <div className="border border-zinc-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-zinc-950">
              Payment Method
            </h2>

            <div className="space-y-3">
              <label
                className={`flex items-start gap-3.5 p-4 rounded-xl border cursor-pointer transition-colors ${
                  paymentMethod === 'UPI'
                    ? 'border-zinc-950 bg-stone-50'
                    : 'border-zinc-200 hover:border-zinc-400'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === 'UPI'}
                  onChange={() => setPaymentMethod('UPI')}
                  className="mt-1 accent-zinc-950"
                />
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <QrCode className="w-4 h-4 text-zinc-950" />
                    <span className="text-sm font-semibold text-zinc-950">
                      UPI Payment — Save 3% (PhonePe / GPay / Paytm / BHIM)
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600 mt-1">
                    Get an instant 3% UPI discount (Save{' '}
                    <span className="font-semibold text-emerald-700 tabular-nums">
                      {formatINR(potentialUpiDiscount)}
                    </span>
                    ). Scan the PhonePe QR code below, pay{' '}
                    <span className="font-semibold text-zinc-950 tabular-nums">
                      {formatINR(upiPayableTotal)}
                    </span>
                    , and enter your valid 12-digit UTR number for verification.
                  </p>
                </div>
              </label>

              <label
                className={`flex items-start gap-3.5 p-4 rounded-xl border cursor-pointer transition-colors ${
                  paymentMethod === 'COD'
                    ? 'border-zinc-950 bg-stone-50'
                    : 'border-zinc-200 hover:border-zinc-400'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === 'COD'}
                  onChange={() => setPaymentMethod('COD')}
                  className="mt-1 accent-zinc-950"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <Banknote className="w-4 h-4 text-zinc-950" />
                    <span className="text-sm font-semibold text-zinc-950">
                      Cash on Delivery (COD)
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600 mt-1">
                    Pay in cash or courier UPI when your order arrives at your doorstep.
                  </p>
                </div>
              </label>
            </div>

            {paymentMethod === 'UPI' && (
              <div className="border border-zinc-200 rounded-2xl bg-stone-50 p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row gap-5 items-center">
                  <div className="w-48 h-48 sm:w-52 sm:h-52 bg-white p-2.5 rounded-xl border border-zinc-200 shrink-0 flex items-center justify-center">
                    {isSafeImageSource(upiSettings.qrImageUrl) ? (
                      <img
                        src={upiSettings.qrImageUrl}
                        alt="Nimo PhonePe UPI Payment QR Code"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <span className="text-xs text-zinc-500 text-center">
                        QR unavailable
                      </span>
                    )}
                  </div>

                  <div className="flex-1 space-y-3 text-center sm:text-left">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                        Scan & Pay via Any UPI App
                      </p>
                      <p className="font-display text-2xl font-bold text-zinc-950 tabular-nums mt-0.5">
                        {formatINR(payableTotal)}
                      </p>
                      {upiDiscount > 0 && (
                        <p className="text-xs font-medium text-emerald-700 tabular-nums mt-0.5">
                          3% UPI discount applied (Saved {formatINR(upiDiscount)})
                        </p>
                      )}
                      <p className="text-xs text-zinc-600 mt-0.5">
                        Merchant: {upiSettings.merchantName || 'Nimo Fashion'}
                      </p>
                    </div>

                    {hasValidMerchantUpiId && (
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        <span className="font-mono text-xs bg-white border border-zinc-200 px-2.5 py-1.5 rounded-lg text-zinc-900">
                          {upiSettings.upiId}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyUpiId}
                          className="min-h-[36px] px-2.5 rounded-lg border border-zinc-300 bg-white text-xs font-medium inline-flex items-center gap-1 hover:border-zinc-950 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>{copiedUpi ? 'Copied' : 'Copy ID'}</span>
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                      <a
                        href={upiSettings.qrImageUrl}
                        download="nimo-upi-qr.jpg"
                        className="min-h-[40px] px-3.5 py-2 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-900 inline-flex items-center gap-1.5 hover:border-zinc-950"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Save QR to Phone</span>
                      </a>

                      {upiDeepLink && (
                        <a
                          href={upiDeepLink}
                          className="min-h-[40px] px-3.5 py-2 rounded-lg bg-zinc-950 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-zinc-800"
                        >
                          <span>Open UPI App</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                <div className="border-t border-zinc-200 pt-4 space-y-2.5">
                  <label className="block text-xs font-semibold text-zinc-800">
                    UPI UTR / Transaction Reference Number *
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required={paymentMethod === 'UPI'}
                      maxLength={35}
                      value={upiUtr}
                      onChange={(e) => {
                        setUpiUtr(e.target.value.replace(/[^a-zA-Z0-9]/g, ''));
                        setUtrChecked(false);
                      }}
                      placeholder="12-digit UTR (e.g. 433819283746)"
                      className="flex-1 min-h-[44px] px-3.5 py-2 text-sm font-mono bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                    />
                    <button
                      type="button"
                      onClick={() => setUtrChecked(true)}
                      className="min-h-[44px] px-4 rounded-lg border border-zinc-300 bg-white text-xs font-semibold text-zinc-950 hover:border-zinc-950 whitespace-nowrap cursor-pointer"
                    >
                      Check UTR
                    </button>
                  </div>

                  {(utrChecked || upiUtr.length >= 12) && upiUtr.length > 0 && (
                    <div
                      className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                        utrValidation.valid
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-red-50 border-red-200 text-red-900'
                      }`}
                    >
                      {utrValidation.valid ? (
                        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      )}
                      <span>
                        {utrValidation.valid
                          ? `Transaction ID ${utrValidation.normalized} is valid and ready for admin verification.`
                          : utrValidation.reason}
                      </span>
                    </div>
                  )}

                  <div className="flex items-start gap-2 text-[11px] text-zinc-600">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-zinc-700" />
                    <span>
                      Invalid, dummy, or duplicate transaction IDs are not allowed. Orders remain <strong>Pending Verification</strong> until the Nimo team confirms the credit in PhonePe.
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Order Summary */}
        <aside className="lg:col-span-5 border border-zinc-200 rounded-2xl p-5 sm:p-6 bg-stone-50 space-y-4">
          <h2 className="font-display text-lg font-bold text-zinc-950">
            Items in Bag ({cart.length})
          </h2>

          <div className="divide-y divide-zinc-200 max-h-64 overflow-y-auto pr-1">
            {cart.map((item) => (
              <div key={item.id} className="py-2.5 flex justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-zinc-950 truncate">{item.name}</p>
                  <p className="text-xs text-zinc-500">
                    {item.size} · {item.colorName} × {item.quantity}
                  </p>
                </div>
                <span className="font-medium text-zinc-950 tabular-nums shrink-0">
                  {formatINR(item.price * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          {/* Member Card 10% Offer Input */}
          <div className="border border-zinc-200 rounded-xl bg-white p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-950 inline-flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5" />
                <span>Nimo Member Card (10% Offer)</span>
              </span>
              {!contextActiveMemberCard && !activeMemberCard && (
                <button
                  type="button"
                  onClick={onOpenMemberCard}
                  className="text-[11px] font-semibold text-zinc-700 underline underline-offset-4 hover:text-zinc-950 cursor-pointer"
                >
                  Buy Card {formatINR(MEMBER_CARD_PRICE)}
                </button>
              )}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={memberCardInput}
                onChange={(e) => setMemberCardInput(e.target.value.toUpperCase())}
                placeholder="Member ID (e.g. NIMO-CARD-1024)"
                className="flex-1 min-h-[40px] px-3 py-1.5 text-xs font-mono border border-zinc-300 rounded-lg bg-stone-50 focus:bg-white focus:outline-none focus:border-zinc-950"
              />
              {activeMemberCard ? (
                <button
                  type="button"
                  onClick={() => {
                    setManuallyRemovedCard(true);
                    setAppliedCardId('');
                    setMemberCardInput('');
                    setCardNotice(null);
                  }}
                  className="min-h-[40px] px-3 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-700 hover:border-zinc-950 cursor-pointer"
                >
                  Remove
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setManuallyRemovedCard(false);
                    handleApplyMemberCard();
                  }}
                  className="min-h-[40px] px-3.5 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 whitespace-nowrap cursor-pointer"
                >
                  Apply 10%
                </button>
              )}
            </div>

            {activeMemberCard && !cardNotice && (
              <p className="text-[11px] text-emerald-700 font-medium">
                Active card {activeMemberCard.memberId} applied automatically ({activeMemberCard.customerName} · Valid till{' '}
                {formatDateIN(activeMemberCard.validDate)}).
              </p>
            )}

            {!activeMemberCard && pendingMemberCard && !cardNotice && (
              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2 font-medium">
                Card {pendingMemberCard.memberId} is Pending Admin Approval. Your 10% discount will apply automatically across all items once approved.
              </p>
            )}

            {cardNotice && (
              <p
                className={`text-[11px] ${
                  cardNotice.ok ? 'text-emerald-700 font-medium' : 'text-red-700'
                }`}
              >
                {cardNotice.text}
              </p>
            )}
          </div>

          {/* Nimo Bonus Wallet Redemption */}
          {currentUser?.role === 'customer' && (
            <div className="border border-zinc-200 rounded-xl bg-white p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-950 inline-flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5 text-[#2874F0]" />
                  <span>Bonus Wallet Balance</span>
                </span>
                <span className="font-mono text-xs font-bold text-[#1D4ED8] tabular-nums">
                  {formatINR(availableWalletBalance)}
                </span>
              </div>

              {currentUser.referralSuspended ? (
                <p className="text-[11px] text-red-700">
                  Bonus Wallet redemption is currently suspended for this account.
                </p>
              ) : !referralSettings.enabled ? (
                <p className="text-[11px] text-zinc-500">
                  Bonus Wallet redemption is currently paused by Admin.
                </p>
              ) : availableWalletBalance <= 0 ? (
                <p className="text-[11px] text-zinc-500">
                  No bonus balance yet. Invite friends via Refer &amp; Earn to collect wallet rewards.
                </p>
              ) : cartSubtotal < referralSettings.minOrderToRedeemBonus ? (
                <p className="text-[11px] text-amber-800">
                  Add {formatINR(referralSettings.minOrderToRedeemBonus - cartSubtotal)} more
                  (min {formatINR(referralSettings.minOrderToRedeemBonus)}) to use Bonus Wallet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="inline-flex items-center gap-2 text-xs font-medium text-zinc-800">
                      <input
                        type="checkbox"
                        checked={applyBonus}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setApplyBonus(checked);
                          if (checked && !bonusInput) {
                            setBonusInput(String(maxApplicableBonus));
                          }
                        }}
                        className="accent-[#2874F0]"
                      />
                      <span>
                        Use Bonus Wallet (Max {formatINR(maxApplicableBonus)})
                      </span>
                    </span>
                    {applyBonus && (
                      <span className="text-xs font-semibold text-emerald-700 tabular-nums">
                        -{formatINR(appliedBonusAmount)}
                      </span>
                    )}
                  </label>

                  {applyBonus && (
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={maxApplicableBonus}
                        value={bonusInput}
                        onChange={(e) => {
                          const clean = e.target.value.replace(/[^\d]/g, '');
                          if (!clean) {
                            setBonusInput('');
                            return;
                          }
                          const num = Math.min(maxApplicableBonus, Math.max(0, Number(clean)));
                          setBonusInput(String(num));
                        }}
                        placeholder={String(maxApplicableBonus)}
                        className="flex-1 min-h-[38px] px-3 py-1 text-xs font-mono border border-zinc-300 rounded-lg bg-stone-50 focus:bg-white focus:outline-none focus:border-[#2874F0]"
                      />
                      <button
                        type="button"
                        onClick={() => setBonusInput(String(maxApplicableBonus))}
                        className="min-h-[38px] px-3 rounded-lg border border-zinc-300 bg-white text-xs font-semibold text-zinc-800 hover:border-zinc-950 cursor-pointer whitespace-nowrap"
                      >
                        Use Max
                      </button>
                    </div>
                  )}

                  <p className="text-[11px] text-zinc-500">
                    Rule: Up to {referralSettings.maxBonusUsagePercentPerOrder}% of payable order
                    amount can be redeemed from your Bonus Wallet.
                  </p>
                </div>
              )}
            </div>
          )}

          <dl className="space-y-2 text-sm border-t border-zinc-200 pt-4">
            <div className="flex justify-between">
              <dt className="text-zinc-600">Subtotal</dt>
              <dd className="tabular-nums font-medium">{formatINR(cartSubtotal)}</dd>
            </div>
            {memberCardDiscount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <dt>Member Card (10%)</dt>
                <dd className="tabular-nums font-medium">
                  -{formatINR(memberCardDiscount)}
                </dd>
              </div>
            )}
            {upiDiscount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <dt>UPI Discount (3%)</dt>
                <dd className="tabular-nums font-medium">-{formatINR(upiDiscount)}</dd>
              </div>
            )}
            {appliedBonusAmount > 0 && (
              <div className="flex justify-between text-blue-700">
                <dt>Bonus Wallet Used</dt>
                <dd className="tabular-nums font-medium">
                  -{formatINR(appliedBonusAmount)}
                </dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-zinc-600">Shipping</dt>
              <dd className="tabular-nums font-medium text-emerald-700">
                {cartShipping === 0 ? 'Free' : formatINR(cartShipping)}
              </dd>
            </div>
            <div className="flex justify-between border-t border-zinc-200 pt-3 text-base font-bold text-zinc-950">
              <dt>Payable Total</dt>
              <dd className="tabular-nums">{formatINR(payableTotal)}</dd>
            </div>
          </dl>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={cart.length === 0 || (paymentMethod === 'UPI' && !utrValidation.valid)}
            className="min-h-[48px] w-full px-5 py-3 rounded-xl bg-zinc-950 text-white text-sm font-semibold hover:bg-zinc-800 disabled:bg-zinc-300 disabled:cursor-not-allowed active:scale-[0.98] transition-all cursor-pointer"
          >
            {paymentMethod === 'COD'
              ? `Place COD Order · ${formatINR(payableTotal)}`
              : `Submit UPI Order · ${formatINR(payableTotal)}`}
          </button>
        </aside>
      </form>
    </div>
  );
}

