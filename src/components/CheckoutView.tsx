import {
  AlertCircle,
  ArrowLeft,
  Banknote,
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  MapPin,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
  Truck,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../context/StoreContext';
import {
  Coupon,
  MemberCard,
  Offer,
  Order,
  PaymentMethod,
  PaymentTransaction,
  ShippingAddress,
  UpiAppChoice,
} from '../types/store';
import {
  calculateMemberCardDiscount,
  calculateShipping,
  calculateUpiDiscount,
  formatDateIN,
  formatINR,
  GOALPARA_LOCALITIES,
  isGoalparaDistrictAddress,
  isMemberCardCurrentlyValid,
  isSafeImageSource,
  isValidGoalparaPinCode,
  isValidUpiId,
  validateUpiTransaction,
} from '../utils/format';
import { downloadOrderReceipt } from '../utils/receipt';

interface CheckoutViewProps {
  onBackToCart: () => void;
  onOrderConfirmed: (order: Order) => void;
  onViewOrders: () => void;
  onContinueShopping: () => void;
  onOpenMemberCard: () => void;
  onRequireCustomerLogin: () => void;
}

interface RazorpayHandlerResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayFailureEvent {
  error?: {
    description?: string;
    reason?: string;
    code?: string;
  };
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, cb: (resp: RazorpayFailureEvent) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
    Cashfree?: (opts: { mode: 'sandbox' | 'production' }) => {
      checkout: (opts: {
        paymentSessionId: string;
        redirectTarget?: '_modal' | '_self' | '_blank';
      }) => Promise<{ error?: { message?: string }; paymentDetails?: unknown }>;
    };
  }
}

const scriptLoadCache = new Map<string, Promise<void>>();

function loadExternalScript(src: string): Promise<void> {
  const existing = scriptLoadCache.get(src);
  if (existing) return existing;
  const promise = new Promise<void>((resolve, reject) => {
    const already = document.querySelector(`script[src="${src}"]`) as HTMLScriptElement | null;
    if (already && already.dataset.loaded === 'true') {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = 'true';
      resolve();
    };
    script.onerror = () => {
      scriptLoadCache.delete(src);
      reject(new Error(`Unable to load payment gateway script (${src}).`));
    };
    document.body.appendChild(script);
  });
  scriptLoadCache.set(src, promise);
  return promise;
}

function generateIntentId(): string {
  return `intent_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

type PaymentPhase =
  | 'idle'
  | 'initiating'
  | 'checkout_open'
  | 'verifying'
  | 'pending'
  | 'failed'
  | 'gateway_unconfigured';

export function CheckoutView({
  onBackToCart,
  onOrderConfirmed,
  onViewOrders,
  onContinueShopping,
  onOpenMemberCard,
  onRequireCustomerLogin,
}: CheckoutViewProps) {
  const {
    cart,
    cartSubtotal,
    storeSettings,
    currentUser,
    orders,
    memberCards,
    customerOwnedCards,
    activeMemberCard: contextActiveMemberCard,
    pendingMemberCard,
    memberCardConfig,
    offers,
    myUnusedCoupons,
    upiSettings,
    paymentSettings,
    paymentTransactions,
    referralSettings,
    validateCouponCode,
    verifyMemberCardById,
    placeOrder,
    createGatewayPaymentOrder,
    verifyGatewayPayment,
    pollPaymentStatus,
    reportPaymentFailureOrCancel,
  } = useStore();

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

  // Member Card
  const [memberCardInput, setMemberCardInput] = useState(
    () => contextActiveMemberCard?.memberId || ''
  );
  const [verifiedManualCard, setVerifiedManualCard] = useState<MemberCard | null>(null);
  const [manuallyRemovedCard, setManuallyRemovedCard] = useState(false);
  const [cardBusy, setCardBusy] = useState(false);
  const [cardNotice, setCardNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (contextActiveMemberCard?.memberId && !manuallyRemovedCard && !verifiedManualCard) {
      setVerifiedManualCard(contextActiveMemberCard);
      setMemberCardInput(contextActiveMemberCard.memberId);
    }
  }, [contextActiveMemberCard, manuallyRemovedCard, verifiedManualCard]);

  const activeMemberCard = manuallyRemovedCard
    ? undefined
    : verifiedManualCard && isMemberCardCurrentlyValid(verifiedManualCard).valid
      ? verifiedManualCard
      : contextActiveMemberCard || undefined;

  // Coupons
  const [couponInput, setCouponInput] = useState('');
  const [couponBusy, setCouponBusy] = useState(false);
  const [appliedCouponState, setAppliedCouponState] = useState<{
    coupon: Coupon;
    discountAmount: number;
  } | null>(null);
  const [couponNotice, setCouponNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // Payment methods enabled by Admin
  const methodsCfg = paymentSettings.methods;
  const enabledOnlineUpiApps = useMemo(() => {
    const apps: { id: UpiAppChoice; label: string; hint: string }[] = [];
    if (methodsCfg.gpay) apps.push({ id: 'gpay', label: 'Google Pay', hint: 'GPay App / UPI' });
    if (methodsCfg.phonepe) apps.push({ id: 'phonepe', label: 'PhonePe', hint: 'PhonePe / QR' });
    if (methodsCfg.paytm) apps.push({ id: 'paytm', label: 'Paytm', hint: 'Paytm / UPI' });
    if (methodsCfg.otherUpi) apps.push({ id: 'other', label: 'Other UPI / ID / QR', hint: 'BHIM / Any App' });
    return apps;
  }, [methodsCfg.gpay, methodsCfg.phonepe, methodsCfg.paytm, methodsCfg.otherUpi]);

  const upiOnlineAvailable = methodsCfg.upi && enabledOnlineUpiApps.length > 0;
  const upiManualAvailable = methodsCfg.upi && methodsCfg.manualUpiQr;
  const upiSectionEnabled = upiOnlineAvailable || upiManualAvailable;

  const availablePrimaryMethods = useMemo(() => {
    const list: PaymentMethod[] = [];
    if (upiSectionEnabled) list.push('UPI');
    if (methodsCfg.card) list.push('CARD');
    if (methodsCfg.netbanking) list.push('NETBANKING');
    if (methodsCfg.cod) list.push('COD');
    return list;
  }, [upiSectionEnabled, methodsCfg.card, methodsCfg.netbanking, methodsCfg.cod]);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    () => availablePrimaryMethods[0] || 'UPI'
  );
  const [upiAppChoice, setUpiAppChoice] = useState<UpiAppChoice>(
    () => enabledOnlineUpiApps[0]?.id || 'gpay'
  );
  const [upiMode, setUpiMode] = useState<'gateway' | 'manual_qr'>(() =>
    upiOnlineAvailable ? 'gateway' : 'manual_qr'
  );
  const [upiVpa, setUpiVpa] = useState('');
  const [upiUtr, setUpiUtr] = useState('');
  const [utrChecked, setUtrChecked] = useState(false);

  useEffect(() => {
    if (availablePrimaryMethods.length > 0 && !availablePrimaryMethods.includes(paymentMethod)) {
      setPaymentMethod(availablePrimaryMethods[0]);
    }
  }, [availablePrimaryMethods, paymentMethod]);

  useEffect(() => {
    if (enabledOnlineUpiApps.length > 0 && !enabledOnlineUpiApps.some((a) => a.id === upiAppChoice)) {
      setUpiAppChoice(enabledOnlineUpiApps[0].id);
    }
  }, [enabledOnlineUpiApps, upiAppChoice]);

  useEffect(() => {
    if (upiMode === 'gateway' && !upiOnlineAvailable && upiManualAvailable) {
      setUpiMode('manual_qr');
    } else if (upiMode === 'manual_qr' && !upiManualAvailable && upiOnlineAvailable) {
      setUpiMode('gateway');
    }
  }, [upiMode, upiOnlineAvailable, upiManualAvailable]);

  // Bonus & confirmation UI state
  const [applyBonus, setApplyBonus] = useState(false);
  const [bonusInput, setBonusInput] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [copiedOrderId, setCopiedOrderId] = useState(false);
  const [copiedTracking, setCopiedTracking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);

  // Gateway Transaction & Polling State
  const [paymentPhase, setPaymentPhase] = useState<PaymentPhase>('idle');
  const [activeTx, setActiveTx] = useState<PaymentTransaction | null>(null);
  const [paymentBannerMsg, setPaymentBannerMsg] = useState<string | null>(null);
  const [pollingBusy, setPollingBusy] = useState(false);

  const submitLockRef = useRef(false);

  const utrValidation = useMemo(
    () => validateUpiTransaction(upiUtr, [...orders, ...memberCards]),
    [upiUtr, orders, memberCards]
  );

  const cardPrice = memberCardConfig.price || 151;
  const memberCardPct =
    activeMemberCard?.discountPercent || memberCardConfig.discountPercent || 10;
  const memberCardDiscount = calculateMemberCardDiscount(
    cartSubtotal,
    Boolean(activeMemberCard),
    memberCardPct
  );
  const remainingAfterCard = Math.max(0, cartSubtotal - memberCardDiscount);

  const couponDiscount = appliedCouponState
    ? Math.min(remainingAfterCard, appliedCouponState.discountAmount)
    : 0;
  const remainingAfterCoupon = Math.max(0, remainingAfterCard - couponDiscount);

  // Automatic best store offer preview (mirrors server findBestActiveOffer)
  const bestOfferMatch = useMemo(() => {
    const nowIso = new Date().toISOString();
    let bestOffer: Offer | undefined;
    let bestDiscount = 0;

    for (const offer of offers) {
      if (!offer.active) continue;
      if (offer.startsAt && nowIso < offer.startsAt) continue;
      if (offer.expiresAt && nowIso > offer.expiresAt) continue;
      if (cartSubtotal < offer.minOrderAmount) continue;
      if (
        offer.eligibleCustomerIds.length > 0 &&
        (!currentUser || !offer.eligibleCustomerIds.includes(currentUser.id))
      ) {
        continue;
      }
      if (offer.eligibleMemberCardIds.length > 0) {
        const matchCard = customerOwnedCards.some(
          (c) =>
            isMemberCardCurrentlyValid(c).valid &&
            offer.eligibleMemberCardIds.some(
              (id) => id.toUpperCase() === c.memberId.toUpperCase()
            )
        );
        if (!matchCard) continue;
      }

      let eligibleSub = cartSubtotal;
      if (offer.eligibleProductIds.length > 0) {
        eligibleSub = cart
          .filter((i) => offer.eligibleProductIds.includes(i.productId))
          .reduce((sum, i) => sum + i.price * i.quantity, 0);
        if (eligibleSub <= 0) continue;
      }

      let disc =
        offer.discountType === 'percent'
          ? Math.round((eligibleSub * offer.discountValue) / 100)
          : Math.round(offer.discountValue);
      if (offer.maxDiscountAmount && offer.maxDiscountAmount > 0) {
        disc = Math.min(disc, offer.maxDiscountAmount);
      }
      disc = Math.max(0, Math.min(eligibleSub, disc));
      if (disc > bestDiscount) {
        bestDiscount = disc;
        bestOffer = offer;
      }
    }

    return {
      offer: bestOffer,
      discountAmount: Math.min(remainingAfterCoupon, bestDiscount),
    };
  }, [offers, cart, cartSubtotal, currentUser, customerOwnedCards, remainingAfterCoupon]);

  const offerDiscount = bestOfferMatch.discountAmount;
  const remainingAfterOffer = Math.max(0, remainingAfterCoupon - offerDiscount);

  const upiDiscount = calculateUpiDiscount(remainingAfterOffer, paymentMethod);
  const potentialUpiDiscount = calculateUpiDiscount(remainingAfterOffer, 'UPI');
  const remainingAfterUpi = Math.max(0, remainingAfterOffer - upiDiscount);

  const cartShipping = calculateShipping(
    cartSubtotal,
    storeSettings.deliveryCharge ?? 0,
    storeSettings.freeDeliveryThreshold ?? 0
  );
  const payableBeforeBonus = remainingAfterUpi + cartShipping;
  const upiPayableBeforeBonus =
    Math.max(0, remainingAfterOffer - potentialUpiDiscount) + cartShipping;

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

  // Stable Checkout Intent ID for idempotency across retries; regenerated if cart/pricing/method changes
  const cartFingerprint = useMemo(
    () =>
      JSON.stringify({
        items: cart.map((i) => `${i.productId}:${i.size}:${i.colorName}:${i.quantity}`),
        total: payableTotal,
        method: paymentMethod,
        card: activeMemberCard?.memberId || '',
        coupon: appliedCouponState?.coupon.code || '',
        bonus: appliedBonusAmount,
      }),
    [
      cart,
      payableTotal,
      paymentMethod,
      activeMemberCard?.memberId,
      appliedCouponState?.coupon.code,
      appliedBonusAmount,
    ]
  );

  const [checkoutIntentId, setCheckoutIntentId] = useState<string>(() => generateIntentId());
  const prevFingerprintRef = useRef<string>(cartFingerprint);
  useEffect(() => {
    if (prevFingerprintRef.current !== cartFingerprint) {
      prevFingerprintRef.current = cartFingerprint;
      setCheckoutIntentId(generateIntentId());
      setPaymentPhase('idle');
      setPaymentBannerMsg(null);
      setActiveTx(null);
    }
  }, [cartFingerprint]);

  // Handle Cashfree return URL param (?cf_tx=...) if redirect occurred
  useEffect(() => {
    if (confirmedOrder) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const cfTx = params.get('cf_tx');
      if (cfTx && currentUser?.role === 'customer') {
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, '', cleanUrl);
        setPaymentPhase('verifying');
        void pollPaymentStatus(cfTx).then((res) => {
          if (res.paymentState === 'captured' && res.order) {
            setConfirmedOrder(res.order);
            setPaymentPhase('idle');
            onOrderConfirmed(res.order);
          } else if (res.paymentState === 'pending') {
            setActiveTx(res.transaction || null);
            setPaymentPhase('pending');
            setPaymentBannerMsg(
              res.error || 'Payment is still being confirmed by the bank. Tap Check Status.'
            );
          } else {
            setActiveTx(res.transaction || null);
            setPaymentPhase('failed');
            setPaymentBannerMsg(res.error || 'Payment failed or was cancelled.');
          }
        });
      }
    } catch {
      // Ignore query check error
    }
  }, [confirmedOrder, currentUser?.role, onOrderConfirmed, pollPaymentStatus]);

  // Light automatic polling while payment is pending
  useEffect(() => {
    if (paymentPhase !== 'pending' || !activeTx?.id || confirmedOrder) return;
    let cancelled = false;
    const timer = setInterval(async () => {
      if (cancelled) return;
      const res = await pollPaymentStatus(activeTx.id);
      if (cancelled) return;
      if (res.paymentState === 'captured' && res.order) {
        setConfirmedOrder(res.order);
        setPaymentPhase('idle');
        setPaymentBannerMsg(null);
        onOrderConfirmed(res.order);
      } else if (res.paymentState === 'failed') {
        setActiveTx(res.transaction || activeTx);
        setPaymentPhase('failed');
        setPaymentBannerMsg(res.error || 'Payment could not be completed.');
      }
    }, 4500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [paymentPhase, activeTx, confirmedOrder, onOrderConfirmed, pollPaymentStatus]);

  const hasValidMerchantUpiId = Boolean(upiSettings.upiId && isValidUpiId(upiSettings.upiId));
  const upiDeepLink = hasValidMerchantUpiId
    ? `upi://pay?pa=${encodeURIComponent(upiSettings.upiId)}&pn=${encodeURIComponent(
        upiSettings.merchantName || 'Nimo Fashion'
      )}&am=${payableTotal}&cu=INR&tn=${encodeURIComponent('Nimo Order Payment')}`
    : null;

  const isManualUpiSelected = paymentMethod === 'UPI' && upiMode === 'manual_qr';
  const isOnlineGatewayPayment =
    paymentMethod === 'CARD' ||
    paymentMethod === 'NETBANKING' ||
    (paymentMethod === 'UPI' && !isManualUpiSelected);

  const handleCopyUpiId = async () => {
    if (!upiSettings.upiId) return;
    try {
      await navigator.clipboard.writeText(upiSettings.upiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleApplyMemberCard = async () => {
    const clean = memberCardInput.trim().toUpperCase();
    if (!clean) {
      setVerifiedManualCard(null);
      setCardNotice({
        ok: false,
        text: `Enter your Nimo Member ID to apply the ${memberCardConfig.discountPercent}% offer.`,
      });
      return;
    }
    setCardBusy(true);
    setCardNotice(null);
    try {
      const res = await verifyMemberCardById(clean);
      if (!res.ok || !res.card) {
        setVerifiedManualCard(null);
        setCardNotice({
          ok: false,
          text:
            res.error ||
            `Member ID "${clean}" not found. Check your ID or buy a ${formatINR(cardPrice)} Member Card.`,
        });
        return;
      }
      const cardObj = res.card as MemberCard;
      const check = isMemberCardCurrentlyValid(cardObj);
      if (!check.valid) {
        setVerifiedManualCard(null);
        setCardNotice({
          ok: false,
          text: check.reason || 'This Member Card is not currently valid.',
        });
        return;
      }
      setManuallyRemovedCard(false);
      setVerifiedManualCard(cardObj);
      setMemberCardInput(cardObj.memberId);
      setCardNotice({
        ok: true,
        text: `${cardObj.discountPercent || memberCardConfig.discountPercent}% Member Card offer applied (${cardObj.customerName} · Valid till ${formatDateIN(cardObj.validDate)}).`,
      });
    } finally {
      setCardBusy(false);
    }
  };

  const handleApplyCoupon = async (overrideCode?: string) => {
    const code = (overrideCode ?? couponInput).trim().toUpperCase();
    if (!code) {
      setCouponNotice({ ok: false, text: 'Enter a coupon code to apply.' });
      return;
    }
    setCouponBusy(true);
    setCouponNotice(null);
    try {
      const res = await validateCouponCode(code, cart);
      if (!res.valid || !res.coupon) {
        setAppliedCouponState(null);
        setCouponNotice({
          ok: false,
          text: res.reason || 'Coupon could not be applied to this bag.',
        });
        return;
      }
      setCouponInput(res.coupon.code);
      setAppliedCouponState({
        coupon: res.coupon,
        discountAmount: res.discountAmount,
      });
      setCouponNotice({
        ok: true,
        text: `Coupon ${res.coupon.code} applied! Saving ${formatINR(res.discountAmount)}.`,
      });
    } finally {
      setCouponBusy(false);
    }
  };

  const handleManualPollStatus = async () => {
    if (!activeTx?.id || pollingBusy) return;
    setPollingBusy(true);
    setError(null);
    try {
      const res = await pollPaymentStatus(activeTx.id);
      if (res.paymentState === 'captured' && res.order) {
        setConfirmedOrder(res.order);
        setPaymentPhase('idle');
        setPaymentBannerMsg(null);
        onOrderConfirmed(res.order);
      } else if (res.paymentState === 'pending') {
        setActiveTx(res.transaction || activeTx);
        setPaymentPhase('pending');
        setPaymentBannerMsg(
          res.error || 'Payment is still pending confirmation from the bank. Please check again in a few seconds.'
        );
      } else {
        setActiveTx(res.transaction || activeTx);
        setPaymentPhase('failed');
        setPaymentBannerMsg(res.error || 'Payment failed or was cancelled.');
      }
    } finally {
      setPollingBusy(false);
    }
  };

  const launchOnlineGatewayCheckout = async () => {
    const cleanVpa = upiVpa.trim();
    if (paymentMethod === 'UPI' && cleanVpa && !isValidUpiId(cleanVpa)) {
      setError('Enter a valid UPI ID (e.g. yourname@okicici or mobile@ybl), or leave it blank.');
      return;
    }

    setPaymentPhase('initiating');
    setPaymentBannerMsg(null);

    const createRes = await createGatewayPaymentOrder({
      address,
      paymentMethod,
      subMethod: paymentMethod === 'UPI' ? upiAppChoice : paymentMethod === 'CARD' ? 'card' : 'netbanking',
      upiVpa: paymentMethod === 'UPI' && cleanVpa ? cleanVpa : undefined,
      memberCardId: activeMemberCard?.memberId,
      couponCode: appliedCouponState?.coupon.code,
      bonusAmountToUse: appliedBonusAmount,
      checkoutIntentId,
    });

    if (!createRes.ok) {
      if (createRes.gatewayNotConfigured) {
        setPaymentPhase('gateway_unconfigured');
        setPaymentBannerMsg(
          createRes.error ||
            'Online payment gateway is not configured yet. Ask Store Admin to configure Razorpay or Cashfree credentials in Admin Dashboard → Payment Settings.'
        );
      } else {
        setPaymentPhase('failed');
        setPaymentBannerMsg(createRes.error || 'Could not initiate payment order.');
      }
      setSubmitting(false);
      submitLockRef.current = false;
      return;
    }

    if (createRes.alreadyPaid && createRes.order) {
      setConfirmedOrder(createRes.order);
      setPaymentPhase('idle');
      setSubmitting(false);
      submitLockRef.current = false;
      onOrderConfirmed(createRes.order);
      return;
    }

    const tx = createRes.transaction || null;
    if (tx) setActiveTx(tx);

    if (createRes.gateway === 'razorpay') {
      try {
        await loadExternalScript('https://checkout.razorpay.com/v1/checkout.js');
        if (!window.Razorpay || !createRes.keyId || !createRes.gatewayOrderId || !tx) {
          throw new Error('Razorpay Checkout could not initialize.');
        }

        setPaymentPhase('checkout_open');

        const preferredMethod =
          paymentMethod === 'UPI'
            ? 'upi'
            : paymentMethod === 'CARD'
              ? 'card'
              : 'netbanking';

        const rzpOptions: Record<string, unknown> = {
          key: createRes.keyId,
          amount: createRes.amountPaise || (createRes.amount || payableTotal) * 100,
          currency: createRes.currency || 'INR',
          name: 'NIMO Fashion',
          description: `NIMO Fashion (${tx.subMethod || paymentMethod})`,
          order_id: createRes.gatewayOrderId,
          prefill: {
            name: createRes.prefill?.name || address.fullName,
            email: createRes.prefill?.email || currentUser?.email || '',
            contact: createRes.prefill?.contact || address.mobile,
            method: preferredMethod,
            ...(createRes.prefill?.vpa ? { vpa: createRes.prefill.vpa } : {}),
          },
          notes: {
            transactionId: tx.id,
            checkoutIntentId,
            preferredMethod,
            preferredUpiApp: paymentMethod === 'UPI' ? upiAppChoice : undefined,
          },
          theme: {
            color: '#2874F0',
          },
          handler: async (response: RazorpayHandlerResponse) => {
            setPaymentPhase('verifying');
            try {
              const verifyRes = await verifyGatewayPayment({
                transactionId: tx.id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              });
              if (verifyRes.paymentState === 'captured' && verifyRes.order) {
                setConfirmedOrder(verifyRes.order);
                setPaymentPhase('idle');
                setPaymentBannerMsg(null);
                onOrderConfirmed(verifyRes.order);
              } else if (verifyRes.paymentState === 'pending') {
                setActiveTx(verifyRes.transaction || tx);
                setPaymentPhase('pending');
                setPaymentBannerMsg(
                  verifyRes.error ||
                    'Payment is awaiting bank confirmation. Tap Check Payment Status below.'
                );
              } else {
                setActiveTx(verifyRes.transaction || tx);
                setPaymentPhase('failed');
                setPaymentBannerMsg(
                  verifyRes.error || 'Payment verification failed. Your order was not created.'
                );
              }
            } finally {
              setSubmitting(false);
              submitLockRef.current = false;
            }
          },
          modal: {
            ondismiss: async () => {
              const checkRes = await pollPaymentStatus(tx.id);
              if (checkRes.paymentState === 'captured' && checkRes.order) {
                setConfirmedOrder(checkRes.order);
                setPaymentPhase('idle');
                onOrderConfirmed(checkRes.order);
              } else if (checkRes.paymentState === 'pending') {
                setActiveTx(checkRes.transaction || tx);
                setPaymentPhase('pending');
                setPaymentBannerMsg(
                  'Payment window closed while confirmation is pending. If debited, tap Check Payment Status.'
                );
              } else {
                await reportPaymentFailureOrCancel({
                  transactionId: tx.id,
                  cancelled: true,
                  reason: 'Payment window closed by customer before completion.',
                });
                setPaymentPhase('failed');
                setPaymentBannerMsg(
                  'Payment was cancelled before completion. No order was placed.'
                );
              }
              setSubmitting(false);
              submitLockRef.current = false;
            },
          },
        };

        const rzp = new window.Razorpay(rzpOptions);
        rzp.on('payment.failed', async (failEvt: RazorpayFailureEvent) => {
          const reason =
            failEvt?.error?.description ||
            failEvt?.error?.reason ||
            'Payment failed at bank or UPI app.';
          const failRes = await reportPaymentFailureOrCancel({
            transactionId: tx.id,
            cancelled: false,
            reason,
          });
          if (failRes.paymentState === 'captured' && failRes.order) {
            setConfirmedOrder(failRes.order);
            setPaymentPhase('idle');
            onOrderConfirmed(failRes.order);
          } else {
            setActiveTx(failRes.transaction || tx);
            setPaymentPhase('failed');
            setPaymentBannerMsg(reason);
          }
          setSubmitting(false);
          submitLockRef.current = false;
        });

        rzp.open();
      } catch (err) {
        setPaymentPhase('failed');
        setPaymentBannerMsg(
          err instanceof Error ? err.message : 'Unable to launch Razorpay Checkout.'
        );
        setSubmitting(false);
        submitLockRef.current = false;
      }
      return;
    }

    // Cashfree PG v3 Modal Checkout
    try {
      await loadExternalScript('https://sdk.cashfree.com/js/v3/cashfree.js');
      if (!window.Cashfree || !createRes.paymentSessionId || !tx) {
        throw new Error('Cashfree SDK could not initialize.');
      }
      setPaymentPhase('checkout_open');
      const cf = window.Cashfree({
        mode: createRes.gatewayMode === 'live' ? 'production' : 'sandbox',
      });
      const cfOutcome = await cf.checkout({
        paymentSessionId: createRes.paymentSessionId,
        redirectTarget: '_modal',
      });

      setPaymentPhase('verifying');
      const verifyRes = await verifyGatewayPayment({ transactionId: tx.id });
      if (verifyRes.paymentState === 'captured' && verifyRes.order) {
        setConfirmedOrder(verifyRes.order);
        setPaymentPhase('idle');
        setPaymentBannerMsg(null);
        onOrderConfirmed(verifyRes.order);
      } else if (verifyRes.paymentState === 'pending') {
        setActiveTx(verifyRes.transaction || tx);
        setPaymentPhase('pending');
        setPaymentBannerMsg(
          verifyRes.error ||
            'Payment is awaiting confirmation from bank/UPI app. Tap Check Payment Status.'
        );
      } else {
        setActiveTx(verifyRes.transaction || tx);
        setPaymentPhase('failed');
        setPaymentBannerMsg(
          cfOutcome?.error?.message ||
            verifyRes.error ||
            'Cashfree payment was not completed.'
        );
      }
    } catch (err) {
      setPaymentPhase('failed');
      setPaymentBannerMsg(
        err instanceof Error ? err.message : 'Unable to open Cashfree payment modal.'
      );
    } finally {
      setSubmitting(false);
      submitLockRef.current = false;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;
    setError(null);

    if (!currentUser || currentUser.role !== 'customer') {
      onRequireCustomerLogin();
      return;
    }

    if (availablePrimaryMethods.length === 0) {
      setError('No payment methods are currently enabled by Store Admin.');
      return;
    }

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

    if (isManualUpiSelected) {
      setUtrChecked(true);
      if (!utrValidation.valid) {
        setError(utrValidation.reason || 'Invalid UPI transaction ID.');
        return;
      }
    }

    submitLockRef.current = true;
    setSubmitting(true);

    if (isOnlineGatewayPayment) {
      await launchOnlineGatewayCheckout();
      return;
    }

    try {
      const result = await placeOrder({
        address,
        paymentMethod,
        upiTransactionId: isManualUpiSelected ? upiUtr : undefined,
        memberCardId: activeMemberCard?.memberId,
        couponCode: appliedCouponState?.coupon.code,
        bonusAmountToUse: appliedBonusAmount,
        checkoutIntentId,
      });
      if (!result.ok || !result.order) {
        setError(result.error || 'Could not place order. Please check your details.');
        return;
      }
      setConfirmedOrder(result.order);
      onOrderConfirmed(result.order);
    } finally {
      setSubmitting(false);
      submitLockRef.current = false;
    }
  };

  // Gate unauthenticated or non-customer users cleanly
  if (
    !confirmedOrder &&
    (!currentUser || currentUser.role !== 'customer')
  ) {
    return (
      <div className="max-w-lg mx-auto px-4 py-12">
        <div className="border border-zinc-200 rounded-2xl bg-white p-6 text-center space-y-4">
          <ShieldCheck className="w-10 h-10 text-[#2874F0] mx-auto" />
          <h1 className="font-display text-2xl font-bold text-zinc-950">
            Customer Sign-In Required to Order
          </h1>
          <p className="text-sm text-zinc-600">
            Sign in with your Gmail or mobile number and password to keep your orders, NIMO tracking numbers, coupons, and wallet rewards safely linked to your account.
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-1">
            <button
              type="button"
              onClick={onRequireCustomerLogin}
              className="min-h-[46px] px-6 rounded-xl bg-[#2874F0] text-white text-sm font-semibold hover:bg-[#1E5FCC] cursor-pointer"
            >
              Sign In / Register
            </button>
            <button
              type="button"
              onClick={onBackToCart}
              className="min-h-[46px] px-5 rounded-xl border border-zinc-300 text-sm font-medium text-zinc-800 hover:border-zinc-950 cursor-pointer"
            >
              Back to Bag
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (confirmedOrder) {
    const matchedTx =
      paymentTransactions.find(
        (t) => t.id === confirmedOrder.paymentTransactionId || t.orderId === confirmedOrder.id
      ) || activeTx || undefined;
    const isGatewayPaid =
      confirmedOrder.paymentStatus === 'Verified & Paid' &&
      (confirmedOrder.paymentGateway === 'razorpay' ||
        confirmedOrder.paymentGateway === 'cashfree' ||
        confirmedOrder.paymentMethod !== 'COD');

    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="border border-zinc-200 rounded-2xl bg-white p-6 sm:p-8 space-y-6">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex items-start gap-3.5">
              <CheckCircle2 className="w-7 h-7 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  {isGatewayPaid ? 'Payment Successful · Order Confirmed' : 'Order Confirmed'}
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-950 mt-0.5">
                  Thank you, {confirmedOrder.address.fullName}
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowReceiptModal(true)}
                className="min-h-[38px] px-3 rounded-lg border border-zinc-300 bg-white text-xs font-semibold text-zinc-900 inline-flex items-center gap-1.5 hover:border-zinc-950 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>View Receipt</span>
              </button>
              <button
                type="button"
                onClick={() => downloadOrderReceipt(confirmedOrder, storeSettings, matchedTx)}
                className="min-h-[38px] px-3 rounded-lg bg-zinc-950 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-zinc-800 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Receipt</span>
              </button>
            </div>
          </div>

          {/* Order ID & NIMO Tracking Number Card */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-4 rounded-xl bg-stone-50 border border-zinc-200 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Order ID
                </p>
                <p className="font-mono text-sm sm:text-base font-bold text-zinc-950 truncate mt-0.5">
                  {confirmedOrder.id}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(confirmedOrder.id);
                    setCopiedOrderId(true);
                    setTimeout(() => setCopiedOrderId(false), 1800);
                  } catch {
                    // Ignore
                  }
                }}
                className="min-h-[36px] px-2.5 rounded-lg border border-zinc-300 bg-white text-[11px] font-semibold text-zinc-900 inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Copy className="w-3 h-3" />
                <span>{copiedOrderId ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <div className="p-4 rounded-xl bg-[#EFF6FF] border border-blue-200 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1D4ED8] inline-flex items-center gap-1">
                  <Truck className="w-3 h-3" />
                  <span>NIMO Tracking No.</span>
                </p>
                <p className="font-mono text-sm sm:text-base font-bold text-slate-950 truncate mt-0.5">
                  {confirmedOrder.trackingNumber || 'Generating...'}
                </p>
                {confirmedOrder.estimatedDeliveryDate && (
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Est. Delivery: {formatDateIN(confirmedOrder.estimatedDeliveryDate)}
                  </p>
                )}
              </div>
              {confirmedOrder.trackingNumber && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(confirmedOrder.trackingNumber!);
                      setCopiedTracking(true);
                      setTimeout(() => setCopiedTracking(false), 1800);
                    } catch {
                      // Ignore
                    }
                  }}
                  className="min-h-[36px] px-2.5 rounded-lg border border-blue-300 bg-white text-[11px] font-semibold text-[#1D4ED8] inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Copy className="w-3 h-3" />
                  <span>{copiedTracking ? 'Copied' : 'Copy'}</span>
                </button>
              )}
            </div>
          </div>

          {confirmedOrder.paymentMethod !== 'COD' &&
          confirmedOrder.paymentGateway !== 'manual_upi' ? (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-950 space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="font-bold inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  <span>Payment Successful · {confirmedOrder.paymentStatus}</span>
                </p>
                {confirmedOrder.paymentReceiptNumber && (
                  <span className="font-mono text-xs bg-white border border-emerald-200 px-2 py-0.5 rounded">
                    {confirmedOrder.paymentReceiptNumber}
                  </span>
                )}
              </div>
              <p>
                Method:{' '}
                <strong>
                  {confirmedOrder.paymentSubMethod || confirmedOrder.paymentMethod}
                </strong>{' '}
                via{' '}
                <strong className="capitalize">
                  {confirmedOrder.paymentGateway || 'Online Gateway'}
                </strong>
              </p>
              {confirmedOrder.gatewayPaymentId && (
                <p>
                  Gateway Payment ID:{' '}
                  <span className="font-mono font-semibold">
                    {confirmedOrder.gatewayPaymentId}
                  </span>
                </p>
              )}
            </div>
          ) : confirmedOrder.paymentMethod === 'UPI' ? (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-950 space-y-1.5">
              <p className="font-semibold">
                UPI Payment Status: {confirmedOrder.paymentStatus}
              </p>
              {confirmedOrder.upiTransactionId && (
                <p>
                  Submitted UTR / Ref:{' '}
                  <span className="font-mono font-semibold">
                    {confirmedOrder.upiTransactionId}
                  </span>
                </p>
              )}
              <p>
                Our team will verify this UPI transfer before dispatch. You can check live updates in Order History.
              </p>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-stone-50 border border-zinc-200 text-xs sm:text-sm text-zinc-800">
              <span className="font-semibold">Cash on Delivery:</span> Please keep{' '}
              <span className="font-semibold tabular-nums">
                {formatINR(confirmedOrder.total)}
              </span>{' '}
              ready via cash or courier UPI when your Nimo delivery partner arrives.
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
                <span>Member Card Offer ({confirmedOrder.memberCardId})</span>
                <span className="font-medium tabular-nums">
                  -{formatINR(confirmedOrder.memberCardDiscountAmount!)}
                </span>
              </div>
            )}
            {(confirmedOrder.couponDiscountAmount ?? 0) > 0 && (
              <div className="flex justify-between text-sm text-emerald-700">
                <span>Coupon ({confirmedOrder.couponCode})</span>
                <span className="font-medium tabular-nums">
                  -{formatINR(confirmedOrder.couponDiscountAmount!)}
                </span>
              </div>
            )}
            {(confirmedOrder.offerDiscountAmount ?? 0) > 0 && (
              <div className="flex justify-between text-sm text-emerald-700">
                <span>Offer ({confirmedOrder.offerTitle || 'Special Offer'})</span>
                <span className="font-medium tabular-nums">
                  -{formatINR(confirmedOrder.offerDiscountAmount!)}
                </span>
              </div>
            )}
            {(confirmedOrder.discountAmount ?? 0) > 0 && (
              <div className="flex justify-between text-sm text-emerald-700">
                <span>UPI Discount (3%)</span>
                <span className="font-medium tabular-nums">
                  -{formatINR(confirmedOrder.discountAmount!)}
                </span>
              </div>
            )}
            {(confirmedOrder.bonusUsedAmount ?? 0) > 0 && (
              <div className="flex justify-between text-sm text-blue-700">
                <span>Bonus Wallet Applied</span>
                <span className="font-medium tabular-nums">
                  -{formatINR(confirmedOrder.bonusUsedAmount!)}
                </span>
              </div>
            )}
            <div className="flex justify-between text-sm pt-1 border-t border-zinc-100">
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
              className="min-h-[48px] w-full rounded-xl bg-[#2874F0] text-white text-sm font-semibold hover:bg-[#1E5FCC] transition-colors cursor-pointer"
            >
              Track &amp; View My Orders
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

        {/* Inline Receipt Modal */}
        {showReceiptModal && (
          <div className="fixed inset-0 z-50 bg-black/50 p-4 flex items-center justify-center">
            <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-4 border border-zinc-200 shadow-xl">
              <div className="flex items-start justify-between gap-2 border-b border-zinc-100 pb-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                    NIMO Fashion · Official Receipt
                  </p>
                  <p className="font-mono text-sm font-bold text-zinc-950 mt-0.5">
                    {confirmedOrder.paymentReceiptNumber || confirmedOrder.id}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowReceiptModal(false)}
                  aria-label="Close receipt preview"
                  className="p-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:text-zinc-950 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs bg-stone-50 border border-zinc-200 rounded-xl p-3.5">
                <div>
                  <p className="text-zinc-500">Order ID</p>
                  <p className="font-mono font-semibold text-zinc-950">{confirmedOrder.id}</p>
                </div>
                <div>
                  <p className="text-zinc-500">Payment Status</p>
                  <p className="font-semibold text-emerald-700">{confirmedOrder.paymentStatus}</p>
                </div>
                <div>
                  <p className="text-zinc-500">Method</p>
                  <p className="font-semibold text-zinc-950">
                    {confirmedOrder.paymentSubMethod || confirmedOrder.paymentMethod}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-500">Payment Ref</p>
                  <p className="font-mono font-semibold text-zinc-950 truncate">
                    {confirmedOrder.gatewayPaymentId || confirmedOrder.upiTransactionId || 'COD'}
                  </p>
                </div>
              </div>

              <div className="space-y-2 text-xs border-t border-b border-zinc-100 py-3">
                {confirmedOrder.items.map((item) => (
                  <div key={item.id} className="flex justify-between gap-2">
                    <span className="text-zinc-700">
                      {item.quantity} × {item.name} ({item.size}, {item.colorName})
                    </span>
                    <span className="font-medium tabular-nums">
                      {formatINR(item.price * item.quantity)}
                    </span>
                  </div>
                ))}
                <div className="flex justify-between pt-2 border-t border-zinc-100 font-bold text-sm text-zinc-950">
                  <span>Total Amount</span>
                  <span className="tabular-nums">{formatINR(confirmedOrder.total)}</span>
                </div>
              </div>

              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => downloadOrderReceipt(confirmedOrder, storeSettings, matchedTx)}
                  className="min-h-[40px] px-4 rounded-lg bg-[#2874F0] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download HTML Receipt</span>
                </button>
              </div>
            </div>
          </div>
        )}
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
              Nimo delivers across <strong>Goalpara District, Assam</strong> (PIN codes <strong>783101–783199</strong>, e.g. Takimari, Lakhipur 783129, Goalpara 783101, Dudhnai 783124).
              {savedAddressOutsideGoalpara && (
                <span className="block mt-1 font-medium text-amber-900">
                  Verify your Goalpara street &amp; PIN code below.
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
                  placeholder="Enter full name"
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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-zinc-950">
                Payment Method
              </h2>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Secured by {paymentSettings.activeGateway === 'cashfree' ? 'Cashfree' : 'Razorpay'}
                </span>
              </span>
            </div>

            {availablePrimaryMethods.length === 0 ? (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900">
                All checkout payment methods are currently disabled by Store Admin. Please contact support.
              </div>
            ) : (
              <div className="space-y-3">
                {/* 1. UPI Payment */}
                {upiSectionEnabled && (
                  <div
                    className={`rounded-xl border transition-colors ${
                      paymentMethod === 'UPI'
                        ? 'border-zinc-950 bg-stone-50'
                        : 'border-zinc-200 hover:border-zinc-400'
                    }`}
                  >
                    <label className="flex items-start gap-3.5 p-4 cursor-pointer">
                      <input
                        type="radio"
                        name="paymentMethod"
                        checked={paymentMethod === 'UPI'}
                        onChange={() => setPaymentMethod('UPI')}
                        className="mt-1 accent-zinc-950"
                      />
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Smartphone className="w-4 h-4 text-[#2874F0]" />
                          <span className="text-sm font-semibold text-zinc-950">
                            UPI Payment — Save 3% Instant Discount
                          </span>
                        </div>
                        <p className="text-xs text-zinc-600 mt-1">
                          Pay securely via Google Pay, PhonePe, Paytm, BHIM, or any UPI ID / QR (Save{' '}
                          <span className="font-semibold text-emerald-700 tabular-nums">
                            {formatINR(potentialUpiDiscount)}
                          </span>{' '}
                          · Pay{' '}
                          <span className="font-semibold text-zinc-950 tabular-nums">
                            {formatINR(upiPayableTotal)}
                          </span>
                          ).
                        </p>
                      </div>
                    </label>

                    {paymentMethod === 'UPI' && (
                      <div className="px-4 pb-4 pt-1 border-t border-zinc-200/80 space-y-3.5">
                        {upiOnlineAvailable && upiManualAvailable && (
                          <div className="flex flex-wrap gap-2 pt-2">
                            <button
                              type="button"
                              onClick={() => setUpiMode('gateway')}
                              className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                                upiMode === 'gateway'
                                  ? 'bg-[#2874F0] text-white'
                                  : 'bg-white border border-zinc-300 text-zinc-700'
                              }`}
                            >
                              Instant Online UPI (Auto-Verified)
                            </button>
                            <button
                              type="button"
                              onClick={() => setUpiMode('manual_qr')}
                              className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                                upiMode === 'manual_qr'
                                  ? 'bg-zinc-950 text-white'
                                  : 'bg-white border border-zinc-300 text-zinc-700'
                              }`}
                            >
                              Manual Store QR &amp; UTR
                            </button>
                          </div>
                        )}

                        {upiMode === 'gateway' && upiOnlineAvailable && (
                          <div className="space-y-3 pt-2">
                            <p className="text-xs font-semibold text-zinc-700">
                              Choose Your UPI App
                            </p>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                              {enabledOnlineUpiApps.map((app) => (
                                <button
                                  key={app.id}
                                  type="button"
                                  onClick={() => setUpiAppChoice(app.id)}
                                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                                    upiAppChoice === app.id
                                      ? 'border-[#2874F0] bg-[#EFF6FF] ring-1 ring-[#2874F0]'
                                      : 'border-zinc-200 bg-white hover:border-zinc-400'
                                  }`}
                                >
                                  <p className="text-xs font-bold text-zinc-950">{app.label}</p>
                                  <p className="text-[11px] text-zinc-500 mt-0.5">{app.hint}</p>
                                </button>
                              ))}
                            </div>

                            <div className="space-y-1.5">
                              <label className="block text-xs font-semibold text-zinc-700">
                                Enter UPI ID (Optional — or scan QR / open app after clicking Pay Now)
                              </label>
                              <input
                                type="text"
                                value={upiVpa}
                                onChange={(e) => setUpiVpa(e.target.value.trim())}
                                placeholder="e.g. yourname@okicici or 9876543210@ybl"
                                className="w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-mono bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                              />
                              {upiVpa && !isValidUpiId(upiVpa) && (
                                <p className="text-[11px] text-red-600">
                                  Enter a valid UPI ID format like name@okaxis or mobile@ybl.
                                </p>
                              )}
                            </div>

                            <div className="rounded-lg bg-white border border-zinc-200 px-3 py-2 text-[11px] text-zinc-600 flex items-start gap-2">
                              <QrCode className="w-4 h-4 text-[#2874F0] shrink-0 mt-0.5" />
                              <span>
                                Clicking <strong>Pay Now</strong> opens {paymentSettings.activeGateway === 'cashfree' ? 'Cashfree' : 'Razorpay'} UPI Checkout where you can pay with Google Pay, PhonePe, Paytm, any installed UPI app, UPI ID, or live QR code. Order is confirmed automatically after payment verification.
                              </span>
                            </div>
                          </div>
                        )}

                        {upiMode === 'manual_qr' && upiManualAvailable && (
                          <div className="border border-zinc-200 rounded-xl bg-white p-4 space-y-4 mt-2">
                            <div className="flex flex-col sm:flex-row gap-5 items-center">
                              <div className="w-44 h-44 bg-stone-50 p-2 rounded-xl border border-zinc-200 shrink-0 flex items-center justify-center">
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

                              <div className="flex-1 space-y-2.5 text-center sm:text-left">
                                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                                  Manual Store UPI QR Transfer
                                </p>
                                <p className="font-display text-2xl font-bold text-zinc-950 tabular-nums">
                                  {formatINR(payableTotal)}
                                </p>
                                {hasValidMerchantUpiId && (
                                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                                    <span className="font-mono text-xs bg-stone-50 border border-zinc-200 px-2.5 py-1.5 rounded-lg text-zinc-900">
                                      {upiSettings.upiId}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={handleCopyUpiId}
                                      className="min-h-[34px] px-2.5 rounded-lg border border-zinc-300 bg-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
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
                                    className="min-h-[36px] px-3 py-1.5 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-900 inline-flex items-center gap-1.5"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    <span>Save QR</span>
                                  </a>
                                  {upiDeepLink && (
                                    <a
                                      href={upiDeepLink}
                                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-zinc-950 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                                    >
                                      <span>Open UPI App</span>
                                      <ExternalLink className="w-3.5 h-3.5" />
                                    </a>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="border-t border-zinc-200 pt-3 space-y-2">
                              <label className="block text-xs font-semibold text-zinc-800">
                                12-Digit UPI UTR / Reference Number *
                              </label>
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  required={isManualUpiSelected}
                                  maxLength={35}
                                  value={upiUtr}
                                  onChange={(e) => {
                                    setUpiUtr(e.target.value.replace(/[^a-zA-Z0-9]/g, ''));
                                    setUtrChecked(false);
                                  }}
                                  placeholder="12-digit UTR (e.g. 433819283746)"
                                  className="flex-1 min-h-[42px] px-3 py-2 text-sm font-mono bg-white border border-zinc-300 rounded-lg"
                                />
                                <button
                                  type="button"
                                  onClick={() => setUtrChecked(true)}
                                  className="min-h-[42px] px-3.5 rounded-lg border border-zinc-300 bg-white text-xs font-semibold cursor-pointer"
                                >
                                  Check UTR
                                </button>
                              </div>
                              {(utrChecked || upiUtr.length >= 12) && upiUtr.length > 0 && (
                                <div
                                  className={`p-2.5 rounded-lg border text-xs flex items-start gap-2 ${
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
                                      ? `UTR ${utrValidation.normalized} format verified.`
                                      : utrValidation.reason}
                                  </span>
                                </div>
                              )}
                              <div className="flex items-start gap-2 text-[11px] text-zinc-600">
                                <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                <span>Manual UPI orders stay Pending Verification until checked by Store Admin.</span>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* 2. Debit & Credit Card */}
                {methodsCfg.card && (
                  <label
                    className={`flex items-start gap-3.5 p-4 rounded-xl border cursor-pointer transition-colors ${
                      paymentMethod === 'CARD'
                        ? 'border-zinc-950 bg-stone-50'
                        : 'border-zinc-200 hover:border-zinc-400'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'CARD'}
                      onChange={() => setPaymentMethod('CARD')}
                      className="mt-1 accent-zinc-950"
                    />
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-[#2874F0]" />
                        <span className="text-sm font-semibold text-zinc-950">
                          Debit Card &amp; Credit Card
                        </span>
                      </div>
                      <p className="text-xs text-zinc-600 mt-1">
                        Visa, Mastercard, RuPay &amp; Maestro cards with OTP / 3D Secure verification.
                      </p>
                    </div>
                  </label>
                )}

                {/* 3. Net Banking */}
                {methodsCfg.netbanking && (
                  <label
                    className={`flex items-start gap-3.5 p-4 rounded-xl border cursor-pointer transition-colors ${
                      paymentMethod === 'NETBANKING'
                        ? 'border-zinc-950 bg-stone-50'
                        : 'border-zinc-200 hover:border-zinc-400'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'NETBANKING'}
                      onChange={() => setPaymentMethod('NETBANKING')}
                      className="mt-1 accent-zinc-950"
                    />
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-[#2874F0]" />
                        <span className="text-sm font-semibold text-zinc-950">
                          Net Banking
                        </span>
                      </div>
                      <p className="text-xs text-zinc-600 mt-1">
                        All major Indian banks including SBI, HDFC, ICICI, Axis, Kotak, PNB &amp; more.
                      </p>
                    </div>
                  </label>
                )}

                {/* 4. Cash on Delivery (COD) */}
                {methodsCfg.cod && (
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
                )}
              </div>
            )}

            {/* Payment Gateway Status Banners */}
            {paymentPhase === 'verifying' && (
              <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-950 flex items-center gap-3">
                <Loader2 className="w-4 h-4 animate-spin text-[#2874F0] shrink-0" />
                <div>
                  <p className="font-semibold">Verifying payment with gateway...</p>
                  <p className="mt-0.5 text-blue-800">
                    Please do not refresh. Your order is created automatically as soon as capture is verified.
                  </p>
                </div>
              </div>
            )}

            {paymentPhase === 'pending' && (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Payment Pending Confirmation</p>
                    <p className="mt-0.5">
                      {paymentBannerMsg ||
                        'Your bank or UPI app has not finalized confirmation yet. If amount was debited, tap Check Payment Status below.'}
                    </p>
                    {activeTx?.id && (
                      <p className="font-mono text-[11px] text-amber-800 mt-1">
                        Ref: {activeTx.id}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={pollingBusy}
                  onClick={() => void handleManualPollStatus()}
                  className="min-h-[36px] px-3.5 rounded-lg bg-amber-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-amber-950 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${pollingBusy ? 'animate-spin' : ''}`} />
                  <span>{pollingBusy ? 'Checking Status...' : 'Check Payment Status'}</span>
                </button>
              </div>
            )}

            {paymentPhase === 'failed' && (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-950 space-y-2">
                <div className="flex items-start gap-2.5">
                  <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Payment Failed</p>
                    <p className="mt-0.5">
                      {paymentBannerMsg ||
                        'Payment did not complete. No order was placed and your cart is safely preserved.'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {paymentPhase === 'gateway_unconfigured' && (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Online Payment Gateway Setup Required</p>
                  <p className="mt-0.5">
                    {paymentBannerMsg ||
                      'Razorpay or Cashfree API credentials are not configured yet. Store Admin can add credentials in Admin Dashboard → Payment Settings or via server environment Secrets.'}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Order Summary & Discounts */}
        <aside className="lg:col-span-5 border border-zinc-200 rounded-2xl p-5 sm:p-6 bg-stone-50 space-y-4">
          <h2 className="font-display text-lg font-bold text-zinc-950">
            Items in Bag ({cart.length})
          </h2>

          <div className="divide-y divide-zinc-200 max-h-56 overflow-y-auto pr-1">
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

          {/* Automatic Best Store Offer Banner */}
          {bestOfferMatch.offer && offerDiscount > 0 && (
            <div className="border border-emerald-200 rounded-xl bg-emerald-50 p-3 flex items-start gap-2.5 text-xs text-emerald-950">
              <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
              <div>
                <p className="font-semibold">
                  Offer Unlocked: {bestOfferMatch.offer.name}
                </p>
                <p className="text-[11px] text-emerald-800 mt-0.5">
                  Saving {formatINR(offerDiscount)} automatically on this order.
                </p>
              </div>
            </div>
          )}

          {/* Member Card Input */}
          <div className="border border-zinc-200 rounded-xl bg-white p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-950 inline-flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5" />
                <span>
                  {memberCardConfig.cardName} ({memberCardPct}% Offer)
                </span>
              </span>
              {!contextActiveMemberCard && !activeMemberCard && (
                <button
                  type="button"
                  onClick={onOpenMemberCard}
                  className="text-[11px] font-semibold text-[#2874F0] underline underline-offset-4 cursor-pointer"
                >
                  Buy Card {formatINR(cardPrice)}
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
                    setVerifiedManualCard(null);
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
                  disabled={cardBusy}
                  onClick={handleApplyMemberCard}
                  className="min-h-[40px] px-3.5 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 whitespace-nowrap disabled:opacity-50 cursor-pointer"
                >
                  {cardBusy ? '...' : `Apply ${memberCardConfig.discountPercent}%`}
                </button>
              )}
            </div>

            {activeMemberCard && !cardNotice && (
              <p className="text-[11px] text-emerald-700 font-medium">
                Active card {activeMemberCard.memberId} applied ({activeMemberCard.customerName} · Valid till {formatDateIN(activeMemberCard.validDate)}).
              </p>
            )}

            {!activeMemberCard && pendingMemberCard && !cardNotice && (
              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2 font-medium">
                Card {pendingMemberCard.memberId} is Pending Verification. Discount activates automatically once approved.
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

          {/* Single-Use Coupon Input & Available Wallet Coupons */}
          <div className="border border-zinc-200 rounded-xl bg-white p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-950 inline-flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-[#2874F0]" />
                <span>Apply Coupon Code</span>
              </span>
              {myUnusedCoupons.length > 0 && (
                <span className="text-[11px] font-semibold text-[#2874F0]">
                  {myUnusedCoupons.length} available
                </span>
              )}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={couponInput}
                disabled={Boolean(appliedCouponState)}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="Enter single-use coupon code"
                className="flex-1 min-h-[40px] px-3 py-1.5 text-xs font-mono border border-zinc-300 rounded-lg bg-stone-50 focus:bg-white focus:outline-none focus:border-zinc-950 disabled:opacity-75"
              />
              {appliedCouponState ? (
                <button
                  type="button"
                  onClick={() => {
                    setAppliedCouponState(null);
                    setCouponInput('');
                    setCouponNotice(null);
                  }}
                  className="min-h-[40px] px-3 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-700 hover:border-zinc-950 cursor-pointer"
                >
                  Remove
                </button>
              ) : (
                <button
                  type="button"
                  disabled={couponBusy}
                  onClick={() => handleApplyCoupon()}
                  className="min-h-[40px] px-3.5 rounded-lg bg-[#2874F0] text-white text-xs font-semibold hover:bg-[#1E5FCC] whitespace-nowrap disabled:opacity-50 cursor-pointer"
                >
                  {couponBusy ? '...' : 'Apply'}
                </button>
              )}
            </div>

            {!appliedCouponState && myUnusedCoupons.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {myUnusedCoupons.slice(0, 4).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleApplyCoupon(c.code)}
                    className="px-2.5 py-1 rounded-md border border-blue-200 bg-[#EFF6FF] text-[11px] font-mono font-semibold text-[#1D4ED8] hover:border-[#2874F0] cursor-pointer"
                  >
                    {c.code} · {c.discountType === 'fixed' ? formatINR(c.discountValue) : `${c.discountValue}% OFF`}
                  </button>
                ))}
              </div>
            )}

            {couponNotice && (
              <p
                className={`text-[11px] ${
                  couponNotice.ok ? 'text-emerald-700 font-medium' : 'text-red-700'
                }`}
              >
                {couponNotice.text}
              </p>
            )}
          </div>

          {/* Bonus Wallet Redemption */}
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

            {currentUser?.referralSuspended ? (
              <p className="text-[11px] text-red-700">
                Bonus Wallet redemption is currently suspended for this account.
              </p>
            ) : availableWalletBalance <= 0 ? (
              <p className="text-[11px] text-zinc-500">
                Spin the Lucky Wheel or invite friends via Refer &amp; Earn to collect wallet rewards.
              </p>
            ) : cartSubtotal < referralSettings.minOrderToRedeemBonus ? (
              <p className="text-[11px] text-amber-800">
                Add {formatINR(referralSettings.minOrderToRedeemBonus - cartSubtotal)} more (min{' '}
                {formatINR(referralSettings.minOrderToRedeemBonus)}) to use Bonus Wallet.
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
                    <span>Use Bonus Wallet (Max {formatINR(maxApplicableBonus)})</span>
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
                  Up to {referralSettings.maxBonusUsagePercentPerOrder}% of payable order amount can be redeemed per order.
                </p>
              </div>
            )}
          </div>

          <dl className="space-y-2 text-sm border-t border-zinc-200 pt-4">
            <div className="flex justify-between">
              <dt className="text-zinc-600">Subtotal</dt>
              <dd className="tabular-nums font-medium">{formatINR(cartSubtotal)}</dd>
            </div>
            {memberCardDiscount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <dt>Member Card ({memberCardPct}%)</dt>
                <dd className="tabular-nums font-medium">
                  -{formatINR(memberCardDiscount)}
                </dd>
              </div>
            )}
            {couponDiscount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <dt>Coupon ({appliedCouponState?.coupon.code})</dt>
                <dd className="tabular-nums font-medium">-{formatINR(couponDiscount)}</dd>
              </div>
            )}
            {offerDiscount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <dt>Offer ({bestOfferMatch.offer?.name})</dt>
                <dd className="tabular-nums font-medium">-{formatINR(offerDiscount)}</dd>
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
              <dt className="text-zinc-600">Delivery</dt>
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
            disabled={
              submitting ||
              cart.length === 0 ||
              availablePrimaryMethods.length === 0 ||
              (isManualUpiSelected && !utrValidation.valid) ||
              (paymentMethod === 'UPI' && !isManualUpiSelected && Boolean(upiVpa) && !isValidUpiId(upiVpa))
            }
            className="min-h-[48px] w-full px-5 py-3 rounded-xl bg-[#FB641B] text-white text-sm font-semibold hover:bg-[#E55814] disabled:bg-zinc-300 disabled:cursor-not-allowed active:scale-[0.98] transition-all cursor-pointer inline-flex items-center justify-center gap-2"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {submitting
                ? paymentPhase === 'verifying'
                  ? 'Verifying Payment...'
                  : paymentPhase === 'checkout_open'
                    ? 'Complete Payment in Window...'
                    : isOnlineGatewayPayment
                      ? 'Opening Payment Gateway...'
                      : 'Confirming Order...'
                : paymentMethod === 'COD'
                  ? `Place COD Order · ${formatINR(payableTotal)}`
                  : isManualUpiSelected
                    ? `Submit UPI Order · ${formatINR(payableTotal)}`
                    : paymentPhase === 'failed'
                      ? `Retry Payment · ${formatINR(payableTotal)}`
                      : `Pay Now · ${formatINR(payableTotal)}`}
            </span>
          </button>
        </aside>
      </form>
    </div>
  );
}
