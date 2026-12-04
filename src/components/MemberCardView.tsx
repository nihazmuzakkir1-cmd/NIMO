import {
  ArrowRight,
  Banknote,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Lock,
  QrCode,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { INDIAN_STATES, STATE_DISTRICT_SUGGESTIONS } from '../data/indianLocations';
import { useStore } from '../context/StoreContext';
import { MemberCard, PaymentMethod } from '../types/store';
import {
  addOneYearIsoDate,
  formatDateIN,
  formatINR,
  getTodayIsoDate,
  isMemberCardCurrentlyValid,
  isSafeImageSource,
  isValidIndianMobile,
  isValidIndianPinCode,
  isValidUpiId,
  MEMBER_CARD_PRICE,
  validateUpiTransaction,
} from '../utils/format';
import { MemberCardGraphic } from './MemberCardGraphic';

interface MemberCardViewProps {
  deviceCardIds: string[];
  onCardPurchased: (card: MemberCard) => void;
  onStartShopping: () => void;
  onOpenAdminCards: () => void;
}

export function MemberCardView({
  deviceCardIds,
  onCardPurchased,
  onStartShopping,
  onOpenAdminCards,
}: MemberCardViewProps) {
  const {
    currentUser,
    isAdmin,
    orders,
    memberCards,
    deviceCardIds: contextDeviceCardIds,
    activeMemberCard,
    upiSettings,
    purchaseMemberCard,
    findMemberCardByMemberId,
  } = useStore();

  const mergedDeviceCardIds = useMemo(
    () => Array.from(new Set([...deviceCardIds, ...contextDeviceCardIds])),
    [deviceCardIds, contextDeviceCardIds]
  );

  const todayIso = useMemo(() => getTodayIsoDate(), []);
  const oneYearIso = useMemo(() => addOneYearIsoDate(todayIso), [todayIso]);

  const [customerName, setCustomerName] = useState(
    currentUser?.savedAddress?.fullName || currentUser?.name || ''
  );
  const [mobile, setMobile] = useState(
    currentUser?.savedAddress?.mobile || currentUser?.phone || ''
  );
  const [email, setEmail] = useState(currentUser?.email || '');
  const [addressLine, setAddressLine] = useState(
    currentUser?.savedAddress?.addressLine || ''
  );
  const [stateName, setStateName] = useState(
    currentUser?.savedAddress?.state || 'Assam'
  );
  const [district, setDistrict] = useState(
    currentUser?.savedAddress?.district || ''
  );
  const [pinCode, setPinCode] = useState(
    currentUser?.savedAddress?.pinCode || ''
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [upiUtr, setUpiUtr] = useState('');
  const [utrChecked, setUtrChecked] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [copiedMemberId, setCopiedMemberId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [purchasedCardId, setPurchasedCardId] = useState<string | null>(null);

  // Member ID verification search
  const [lookupId, setLookupId] = useState('');
  const [lookupResult, setLookupResult] = useState<MemberCard | null | undefined>(
    undefined
  );

  const districtOptions = STATE_DISTRICT_SUGGESTIONS[stateName] || [];

  const missingDetails = useMemo(() => {
    const missing: string[] = [];
    if (customerName.trim().length < 2) missing.push('Member Name');
    if (!isValidIndianMobile(mobile)) missing.push('10-digit Mobile');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) missing.push('Email');
    if (addressLine.trim().length < 5) missing.push('Full Address');
    if (!stateName.trim()) missing.push('State');
    if (district.trim().length < 2) missing.push('District / City');
    if (!isValidIndianPinCode(pinCode)) missing.push('6-digit PIN Code');
    return missing;
  }, [customerName, mobile, email, addressLine, stateName, district, pinCode]);

  const hasFullDetails = missingDetails.length === 0;

  const utrValidation = useMemo(
    () => validateUpiTransaction(upiUtr, [...orders, ...memberCards]),
    [upiUtr, orders, memberCards]
  );

  const hasValidMerchantUpiId = Boolean(
    upiSettings.upiId && isValidUpiId(upiSettings.upiId)
  );
  const upiDeepLink = hasValidMerchantUpiId
    ? `upi://pay?pa=${encodeURIComponent(upiSettings.upiId)}&pn=${encodeURIComponent(
        upiSettings.merchantName || 'Nimo Fashion'
      )}&am=${MEMBER_CARD_PRICE}&cu=INR&tn=${encodeURIComponent('Nimo 10% Member Card')}`
    : null;

  const myCards = useMemo(() => {
    return memberCards.filter((card) => {
      if (currentUser && card.customerId === currentUser.id) return true;
      return mergedDeviceCardIds.includes(card.id);
    });
  }, [memberCards, currentUser, mergedDeviceCardIds]);

  const purchasedCard = useMemo(
    () =>
      purchasedCardId
        ? memberCards.find((c) => c.id === purchasedCardId) || null
        : null,
    [memberCards, purchasedCardId]
  );

  const previewCard = activeMemberCard || purchasedCard;

  const handleCopyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMemberId(key);
      setTimeout(() => setCopiedMemberId(null), 1800);
    } catch {
      // Ignore clipboard failures on restricted mobile webviews
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (activeMemberCard) {
      setError('Your membership card is already active. You cannot buy another card.');
      return;
    }
    if (!hasFullDetails) {
      setError(`Complete all required member details: ${missingDetails.join(', ')}.`);
      return;
    }
    if (paymentMethod === 'UPI') {
      setUtrChecked(true);
      if (!utrValidation.valid) {
        setError(utrValidation.reason || 'Invalid UPI transaction ID.');
        return;
      }
    }
    const res = purchaseMemberCard({
      customerName,
      mobile,
      email,
      addressLine,
      state: stateName,
      district,
      pinCode,
      paymentMethod,
      upiTransactionId: paymentMethod === 'UPI' ? upiUtr : undefined,
    });
    if (!res.ok || !res.card) {
      setError(res.error || 'Could not complete card purchase.');
      return;
    }
    setPurchasedCardId(res.card.id);
    onCardPurchased(res.card);
    setUpiUtr('');
    setUtrChecked(false);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-10">
      {/* Header & Card Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-6 space-y-4">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-zinc-500">
            Nimo Privilege Membership
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 text-balance">
            {activeMemberCard
              ? 'Your Active Nimo 10% Membership Card'
              : `Buy Nimo 10% Offer Card for ${formatINR(MEMBER_CARD_PRICE)}`}
          </h1>
          <p className="text-sm sm:text-base text-zinc-600 leading-relaxed max-w-xl">
            {activeMemberCard
              ? `Your 1-year card (${activeMemberCard.memberId}) is approved and active. A flat 10% discount applies automatically across all items until ${formatDateIN(activeMemberCard.validDate)}.`
              : 'Get a flat 10% discount on every order for 1 full year across all shirts, t-shirts, jeans, pants, and footwear. Valid for 1 year from your Issue Date.'}
          </p>

          <div className="grid grid-cols-3 gap-3 pt-2 max-w-md">
            <div className="border border-zinc-200 rounded-xl p-3 bg-stone-50">
              <p className="text-[11px] text-zinc-500">Card Price</p>
              <p className="font-display text-lg font-bold text-zinc-950 tabular-nums mt-0.5">
                {formatINR(MEMBER_CARD_PRICE)}
              </p>
            </div>
            <div className="border border-zinc-200 rounded-xl p-3 bg-stone-50">
              <p className="text-[11px] text-zinc-500">Order Offer</p>
              <p className="font-display text-lg font-bold text-zinc-950 tabular-nums mt-0.5">
                10% Off
              </p>
            </div>
            <div className="border border-zinc-200 rounded-xl p-3 bg-stone-50">
              <p className="text-[11px] text-zinc-500">Validity</p>
              <p className="font-display text-lg font-bold text-zinc-950 mt-0.5">
                1 Year
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 flex justify-center lg:justify-end">
          <MemberCardGraphic
            customerName={previewCard?.customerName || customerName}
            memberId={previewCard?.memberId || 'NIMO-CARD-NEW'}
            issueDate={previewCard?.issueDate || todayIso}
            validDate={previewCard?.validDate || oneYearIso}
            statusLabel={previewCard ? previewCard.status : '1 Year Validity'}
          />
        </div>
      </div>

      {/* Confirmation Banner if Just Purchased */}
      {purchasedCard && (
        <div
          className={`border rounded-2xl p-5 sm:p-6 space-y-4 ${
            purchasedCard.status === 'Active'
              ? 'border-emerald-200 bg-emerald-50'
              : 'border-amber-200 bg-amber-50'
          }`}
        >
          <div className="flex items-start gap-3">
            <CheckCircle2
              className={`w-6 h-6 shrink-0 mt-0.5 ${
                purchasedCard.status === 'Active' ? 'text-emerald-700' : 'text-amber-800'
              }`}
            />
            <div className="flex-1">
              <p
                className={`text-xs font-semibold uppercase tracking-wider ${
                  purchasedCard.status === 'Active' ? 'text-emerald-800' : 'text-amber-900'
                }`}
              >
                {purchasedCard.status === 'Active'
                  ? 'Member Card Approved — 10% Discount Active'
                  : 'Card Request Submitted — Waiting for Admin Approval'}
              </p>
              <h2 className="font-display text-xl font-bold text-zinc-950 mt-0.5">
                {purchasedCard.customerName} · {purchasedCard.memberId}
              </h2>
              <p className="text-xs sm:text-sm text-zinc-800 mt-1">
                Issue Date: <span className="font-mono font-semibold">{formatDateIN(purchasedCard.issueDate)}</span> · Valid Until:{' '}
                <span className="font-mono font-semibold">{formatDateIN(purchasedCard.validDate)}</span>
              </p>
              {purchasedCard.status !== 'Active' && (
                <p className="text-xs text-amber-950 mt-1.5">
                  Once Nimo Admin approves your ₹151 card in the Admin Portal, your 10% discount will apply automatically across all items.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => handleCopyText(purchasedCard.memberId, purchasedCard.id)}
              className="min-h-[44px] px-4 rounded-xl border border-emerald-300 bg-white text-xs sm:text-sm font-semibold text-zinc-950 inline-flex items-center gap-2 hover:border-zinc-950 cursor-pointer"
            >
              <Copy className="w-4 h-4" />
              <span>
                {copiedMemberId === purchasedCard.id
                  ? 'Copied Member ID'
                  : `Copy ${purchasedCard.memberId}`}
              </span>
            </button>
            <button
              type="button"
              onClick={onStartShopping}
              className="min-h-[44px] px-5 rounded-xl bg-zinc-950 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:bg-zinc-800 cursor-pointer"
            >
              <span>Shop & Use 10% Offer</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Grid: Active Card Summary (if active) OR Card Buy Form + My Cards / Lookup */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {activeMemberCard ? (
          <div className="lg:col-span-7 border border-emerald-200 rounded-2xl p-5 sm:p-6 bg-emerald-50/50 space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-emerald-200/80 pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
                  Active Membership · 10% Automatic Discount
                </p>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-zinc-950 mt-1">
                  {activeMemberCard.customerName} · {activeMemberCard.memberId}
                </h2>
                <p className="text-xs text-zinc-600 mt-1">
                  Card details are locked after purchase. Another card cannot be bought while this card is active.
                </p>
              </div>
              <ShieldCheck className="w-6 h-6 text-emerald-700 shrink-0 mt-1" />
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
              <div className="p-3 rounded-xl bg-white border border-zinc-200">
                <dt className="text-[11px] text-zinc-500">Member Name</dt>
                <dd className="font-semibold text-zinc-950 mt-0.5">
                  {activeMemberCard.customerName}
                </dd>
              </div>
              <div className="p-3 rounded-xl bg-white border border-zinc-200">
                <dt className="text-[11px] text-zinc-500">Mobile Number</dt>
                <dd className="font-mono font-semibold text-zinc-950 mt-0.5">
                  +91 {activeMemberCard.mobile}
                </dd>
              </div>
              {activeMemberCard.email && (
                <div className="p-3 rounded-xl bg-white border border-zinc-200 sm:col-span-2">
                  <dt className="text-[11px] text-zinc-500">Email Address</dt>
                  <dd className="font-medium text-zinc-950 mt-0.5">
                    {activeMemberCard.email}
                  </dd>
                </div>
              )}
              {activeMemberCard.addressLine && (
                <div className="p-3 rounded-xl bg-white border border-zinc-200 sm:col-span-2">
                  <dt className="text-[11px] text-zinc-500">Registered Address</dt>
                  <dd className="font-medium text-zinc-950 mt-0.5">
                    {activeMemberCard.addressLine}, {activeMemberCard.district},{' '}
                    {activeMemberCard.state} - {activeMemberCard.pinCode}
                  </dd>
                </div>
              )}
              <div className="p-3 rounded-xl bg-white border border-zinc-200">
                <dt className="text-[11px] text-zinc-500">Issue Date (Admin)</dt>
                <dd className="font-mono font-semibold text-zinc-950 mt-0.5">
                  {formatDateIN(activeMemberCard.issueDate)}
                </dd>
              </div>
              <div className="p-3 rounded-xl bg-white border border-zinc-200">
                <dt className="text-[11px] text-zinc-500">Valid Until (Admin)</dt>
                <dd className="font-mono font-semibold text-zinc-950 mt-0.5">
                  {formatDateIN(activeMemberCard.validDate)}
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => handleCopyText(activeMemberCard.memberId, activeMemberCard.id)}
                className="min-h-[44px] px-4 rounded-xl border border-zinc-300 bg-white text-xs sm:text-sm font-semibold text-zinc-950 inline-flex items-center gap-2 hover:border-zinc-950 cursor-pointer"
              >
                <Copy className="w-4 h-4" />
                <span>
                  {copiedMemberId === activeMemberCard.id
                    ? 'Copied Member ID'
                    : `Copy ${activeMemberCard.memberId}`}
                </span>
              </button>
              <button
                type="button"
                onClick={onStartShopping}
                className="min-h-[44px] px-5 rounded-xl bg-zinc-950 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:bg-zinc-800 cursor-pointer"
              >
                <span>Shop with 10% Automatic Discount</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 border border-zinc-200 rounded-2xl p-5 sm:p-6 bg-white space-y-6"
        >
          <div className="flex items-center justify-between gap-3 border-b border-zinc-100 pb-4">
            <div>
              <h2 className="font-display text-xl font-bold text-zinc-950">
                Card Buy Form — {formatINR(MEMBER_CARD_PRICE)}
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Complete all member details below before buying. Once submitted, card details cannot be edited.
              </p>
            </div>
            <CreditCard className="w-5 h-5 text-zinc-950 shrink-0" />
          </div>

          {/* Part 1: Full Member Details Section */}
          <div className="space-y-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              1. Complete Member Details (All Fields Required)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Member Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Enter member full name"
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
                  value={mobile}
                  onChange={(e) =>
                    setMobile(e.target.value.replace(/[^\d]/g, '').slice(0, 10))
                  }
                  placeholder="10-digit mobile number"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Full Address (House No., Street, Area) *
                </label>
                <input
                  type="text"
                  required
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                  placeholder="House / Flat no., street, landmark"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  State *
                </label>
                <select
                  required
                  value={stateName}
                  onChange={(e) => {
                    setStateName(e.target.value);
                    setDistrict('');
                  }}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg bg-white focus:outline-none focus:border-zinc-950"
                >
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  District / City *
                </label>
                <input
                  type="text"
                  required
                  list="member-card-district-suggestions"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="Select or type district"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
                <datalist id="member-card-district-suggestions">
                  {districtOptions.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  PIN Code *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={6}
                  value={pinCode}
                  onChange={(e) =>
                    setPinCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6))
                  }
                  placeholder="6-digit PIN"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
              </div>
            </div>
          </div>

          {/* Part 2: Admin-Controlled Card Fields Preview */}
          <div className="p-4 rounded-xl bg-stone-50 border border-zinc-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-zinc-700" />
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
                  2. Card Credentials (Admin Only)
                </p>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdminCards}
                  className="text-xs font-semibold text-zinc-950 underline underline-offset-4 cursor-pointer"
                >
                  Edit in Admin Portal
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                  Member ID (Admin)
                </label>
                <input
                  type="text"
                  readOnly
                  value="Auto-issued · Admin editable"
                  className="w-full min-h-[40px] px-3 py-1.5 text-xs font-mono text-zinc-600 bg-white border border-zinc-200 rounded-lg cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-500 mb-1">
                  Issue Date (Edit Only Admin)
                </label>
                <input
                  type="text"
                  readOnly
                  value={formatDateIN(todayIso)}
                  className="w-full min-h-[40px] px-3 py-1.5 text-xs font-mono text-zinc-600 bg-white border border-zinc-200 rounded-lg cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                  Valid Date · 1 Year (Edit Only Admin)
                </label>
                <input
                  type="text"
                  readOnly
                  value={formatDateIN(oneYearIso)}
                  className="w-full min-h-[40px] px-3 py-1.5 text-xs font-mono text-zinc-600 bg-white border border-zinc-200 rounded-lg cursor-not-allowed"
                />
              </div>
            </div>
          </div>

          {/* Part 3: ₹151 Payment Option */}
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              3. Card Fee Payment ({formatINR(MEMBER_CARD_PRICE)})
            </p>

            <div className="space-y-2.5">
              <label
                className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                  paymentMethod === 'UPI'
                    ? 'border-zinc-950 bg-stone-50'
                    : 'border-zinc-200 hover:border-zinc-400'
                }`}
              >
                <input
                  type="radio"
                  name="cardPaymentMethod"
                  checked={paymentMethod === 'UPI'}
                  onChange={() => setPaymentMethod('UPI')}
                  className="mt-1 accent-zinc-950"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <QrCode className="w-4 h-4 text-zinc-950" />
                    <span className="text-sm font-semibold text-zinc-950">
                      Pay {formatINR(MEMBER_CARD_PRICE)} via UPI (Admin Approval Required)
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600 mt-0.5">
                    Pay {formatINR(MEMBER_CARD_PRICE)} via UPI & submit your 12-digit UTR for Admin approval. Once approved, 10% discount applies automatically to all items.
                  </p>
                </div>
              </label>

              <label
                className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                  paymentMethod === 'COD'
                    ? 'border-zinc-950 bg-stone-50'
                    : 'border-zinc-200 hover:border-zinc-400'
                }`}
              >
                <input
                  type="radio"
                  name="cardPaymentMethod"
                  checked={paymentMethod === 'COD'}
                  onChange={() => setPaymentMethod('COD')}
                  className="mt-1 accent-zinc-950"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <Banknote className="w-4 h-4 text-zinc-950" />
                    <span className="text-sm font-semibold text-zinc-950">
                      Pay {formatINR(MEMBER_CARD_PRICE)} Cash at Studio / Request Admin Approval
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600 mt-0.5">
                    Submit your name and mobile; Nimo Admin activates your 1-year card after collecting {formatINR(MEMBER_CARD_PRICE)}.
                  </p>
                </div>
              </label>
            </div>

            {paymentMethod === 'UPI' && (
              <div className="border border-zinc-200 rounded-xl bg-stone-50 p-4 space-y-4">
                <div className="flex flex-col sm:flex-row gap-4 items-center">
                  <div className="w-40 h-40 bg-white p-2 rounded-xl border border-zinc-200 shrink-0 flex items-center justify-center">
                    {isSafeImageSource(upiSettings.qrImageUrl) ? (
                      <img
                        src={upiSettings.qrImageUrl}
                        alt="Nimo PhonePe UPI Payment QR Code"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <span className="text-xs text-zinc-500">QR unavailable</span>
                    )}
                  </div>

                  <div className="flex-1 space-y-2.5 text-center sm:text-left">
                    <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                      Pay Card Price
                    </p>
                    <p className="font-display text-2xl font-bold text-zinc-950 tabular-nums">
                      {formatINR(MEMBER_CARD_PRICE)}
                    </p>
                    <p className="text-xs text-zinc-600">
                      Merchant: {upiSettings.merchantName || 'Nimo Fashion'}
                    </p>

                    {hasValidMerchantUpiId && (
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        <span className="font-mono text-xs bg-white border border-zinc-200 px-2.5 py-1 rounded-lg">
                          {upiSettings.upiId}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(upiSettings.upiId);
                              setCopiedUpi(true);
                              setTimeout(() => setCopiedUpi(false), 1800);
                            } catch {
                              // Ignore
                            }
                          }}
                          className="min-h-[34px] px-2.5 rounded-lg border border-zinc-300 bg-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{copiedUpi ? 'Copied' : 'Copy ID'}</span>
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                      <a
                        href={upiSettings.qrImageUrl}
                        download="nimo-card-upi-qr.jpg"
                        className="min-h-[38px] px-3 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-900 inline-flex items-center gap-1.5 hover:border-zinc-950"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Save QR</span>
                      </a>
                      {upiDeepLink && (
                        <a
                          href={upiDeepLink}
                          className="min-h-[38px] px-3 rounded-lg bg-zinc-950 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-zinc-800"
                        >
                          <span>Pay {formatINR(MEMBER_CARD_PRICE)} in UPI App</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                <div className="border-t border-zinc-200 pt-3 space-y-2">
                  <label className="block text-xs font-semibold text-zinc-800">
                    UPI UTR / Transaction Number *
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
                      className="min-h-[44px] px-4 rounded-lg border border-zinc-300 bg-white text-xs font-semibold hover:border-zinc-950 whitespace-nowrap cursor-pointer"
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
                          ? `Transaction ID ${utrValidation.normalized} is valid.`
                          : utrValidation.reason}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {!hasFullDetails && (
            <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3">
              Fill all required details before buying: {missingDetails.join(', ')}.
            </p>
          )}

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
            disabled={!hasFullDetails || (paymentMethod === 'UPI' && !utrValidation.valid)}
            className="min-h-[48px] w-full px-5 py-3 rounded-xl bg-zinc-950 text-white text-sm font-semibold hover:bg-zinc-800 disabled:bg-zinc-300 disabled:cursor-not-allowed cursor-pointer"
          >
            {paymentMethod === 'UPI'
              ? `Submit UPI Card Request · ${formatINR(MEMBER_CARD_PRICE)}`
              : `Submit Cash Card Request · ${formatINR(MEMBER_CARD_PRICE)}`}
          </button>
        </form>
        )}

        {/* Right Column: My Cards & Check Any Member ID */}
        <div className="lg:col-span-5 space-y-6">
          {/* Check Member ID */}
          <div className="border border-zinc-200 rounded-2xl p-5 bg-stone-50 space-y-3">
            <h2 className="font-display text-lg font-bold text-zinc-950">
              Check Member Card Validity
            </h2>
            <p className="text-xs text-zinc-500">
              Enter your Admin-issued Member ID (e.g. NIMO-CARD-1024) to check expiry and 10% discount status.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = lookupId.trim();
                if (!clean) {
                  setLookupResult(undefined);
                  return;
                }
                setLookupResult(findMemberCardByMemberId(clean) || null);
              }}
              className="flex gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={lookupId}
                  onChange={(e) => setLookupId(e.target.value)}
                  placeholder="Enter Member ID..."
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 text-xs sm:text-sm font-mono bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
              </div>
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-lg bg-zinc-950 text-white text-xs sm:text-sm font-semibold cursor-pointer"
              >
                Verify
              </button>
            </form>

            {lookupResult === null && (
              <p className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg p-3">
                No Nimo Member Card found for <span className="font-mono font-semibold">{lookupId}</span>.
              </p>
            )}

            {lookupResult && (
              <div className="p-4 rounded-xl bg-white border border-zinc-200 space-y-2 text-xs">
                {(() => {
                  const check = isMemberCardCurrentlyValid(lookupResult);
                  return (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-sm text-zinc-950">
                          {lookupResult.memberId}
                        </span>
                        <span
                          className={`font-semibold ${
                            check.valid ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {check.valid ? 'Valid · 10% Active' : lookupResult.status}
                        </span>
                      </div>
                      <p className="text-zinc-800 font-medium">
                        Member Name: {lookupResult.customerName}
                      </p>
                      <p className="text-zinc-500 font-mono">
                        Issue: {formatDateIN(lookupResult.issueDate)} · Valid Until:{' '}
                        {formatDateIN(lookupResult.validDate)}
                      </p>
                      {!check.valid && check.reason && (
                        <p className="text-red-700">{check.reason}</p>
                      )}
                    </>
                  );
                })()}
              </div>
            )}
          </div>

          {/* My Purchased Cards */}
          <div className="border border-zinc-200 rounded-2xl p-5 bg-white space-y-4">
            <h2 className="font-display text-lg font-bold text-zinc-950">
              Your Member Cards ({myCards.length})
            </h2>

            {myCards.length === 0 ? (
              <p className="text-xs sm:text-sm text-zinc-500">
                No Nimo Member Card bought on this device yet. Buy one for {formatINR(MEMBER_CARD_PRICE)} to enjoy 10% off every order for 1 year.
              </p>
            ) : (
              <div className="space-y-4">
                {myCards.map((card) => {
                  const validity = isMemberCardCurrentlyValid(card);
                  return (
                    <div
                      key={card.id}
                      className="p-4 rounded-xl border border-zinc-200 bg-stone-50 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono text-sm font-bold text-zinc-950">
                            {card.memberId}
                          </p>
                          <p className="text-xs font-medium text-zinc-800">
                            Member Name: {card.customerName}
                          </p>
                          <p className="text-[11px] text-zinc-600 mt-0.5">
                            +91 {card.mobile}
                            {card.email ? ` · ${card.email}` : ''}
                          </p>
                          {card.addressLine && (
                            <p className="text-[11px] text-zinc-500 mt-0.5">
                              {card.addressLine}, {card.district}, {card.state} - {card.pinCode}
                            </p>
                          )}
                        </div>
                        <span
                          className={`text-xs font-semibold ${
                            validity.valid ? 'text-emerald-700' : 'text-amber-800'
                          }`}
                        >
                          {validity.valid ? '10% Off Active' : card.status}
                        </span>
                      </div>

                      <div className="text-[11px] text-zinc-600 font-mono flex flex-wrap gap-x-4 gap-y-1">
                        <span>Issue Date (Admin): {formatDateIN(card.issueDate)}</span>
                        <span>Valid Date (Admin): {formatDateIN(card.validDate)}</span>
                      </div>

                      {card.status === 'Pending Approval' && (
                        <p className="text-[11px] text-amber-800 font-medium">
                          Waiting for Admin approval — 10% discount will apply automatically on all items once approved.
                        </p>
                      )}

                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleCopyText(card.memberId, card.id)}
                          className="min-h-[36px] px-3 rounded-lg border border-zinc-300 bg-white text-xs font-medium inline-flex items-center gap-1.5 hover:border-zinc-950 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>
                            {copiedMemberId === card.id ? 'Copied!' : 'Copy Member ID'}
                          </span>
                        </button>
                        {validity.valid && (
                          <button
                            type="button"
                            onClick={onStartShopping}
                            className="min-h-[36px] px-3 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
                          >
                            Shop with 10% Off
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
