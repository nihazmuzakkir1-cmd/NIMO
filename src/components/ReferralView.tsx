import {
  ArrowRight,
  Check,
  Copy,
  Gift,
  Link2,
  MessageCircle,
  Send,
  Share2,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useStore } from '../context/StoreContext';
import { AppView } from '../types/store';
import { formatDateIN, formatINR } from '../utils/format';

interface ReferralViewProps {
  onNavigate: (view: AppView) => void;
  onOpenAuth?: (mode: 'login' | 'register') => void;
}

export function ReferralView({ onNavigate, onOpenAuth }: ReferralViewProps) {
  const {
    currentUser,
    referralSettings,
    myReferrals,
    myReferralSourceRecord,
    myBonusTransactions,
    pendingReferralCode,
  } = useStore();

  const [copiedType, setCopiedType] = useState<'code' | 'link' | 'share' | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const isCustomer = currentUser?.role === 'customer';
  const referralCode = isCustomer ? currentUser?.referralCode || '' : '';

  const referralLink = useMemo(() => {
    if (!referralCode) return '';
    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://nimofashion.in';
    return `${origin}/signup?ref=${encodeURIComponent(referralCode)}`;
  }, [referralCode]);

  const shareText = useMemo(() => {
    if (!referralCode) return '';
    const minOrderPart =
      referralSettings.minimumEligibleOrderAmount > 0
        ? ` on your first order of ${formatINR(referralSettings.minimumEligibleOrderAmount)}+`
        : '';
    const welcomePart =
      referralSettings.refereeBonusAmount > 0
        ? ` Unlock ${formatINR(referralSettings.refereeBonusAmount)} welcome bonus${minOrderPart}!`
        : '';
    return `Shop Shirts, T-shirts, Jeans, Pants & Shoes at NIMO Fashion!${welcomePart} Join with my referral code ${referralCode}: ${referralLink}`;
  }, [referralCode, referralLink, referralSettings]);

  const successfulReferralsCount = useMemo(
    () => myReferrals.filter((r) => r.status === 'Reward Credited').length,
    [myReferrals]
  );

  const availableBonus = Math.max(0, currentUser?.bonusBalance ?? 0);
  const totalBonusEarned = Math.max(0, currentUser?.totalBonusEarned ?? 0);

  const handleCopy = async (text: string, type: 'code' | 'link') => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setShareFeedback(null);
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      setShareFeedback('Copy blocked by browser. Select and copy the text manually.');
    }
  };

  const handleNativeShare = async () => {
    if (!referralLink) return;
    setShareFeedback(null);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Join NIMO Fashion & Earn Bonus',
          text: shareText,
          url: referralLink,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(referralLink);
      setCopiedType('share');
      setShareFeedback('Referral link copied! Paste it in WhatsApp or any messaging app.');
      setTimeout(() => setCopiedType(null), 2200);
    } catch {
      setShareFeedback('Use the WhatsApp, Facebook, Telegram, or SMS buttons below to share.');
    }
  };

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const facebookHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
    referralLink
  )}`;
  const telegramHref = `https://t.me/share/url?url=${encodeURIComponent(
    referralLink
  )}&text=${encodeURIComponent(shareText)}`;
  const smsHref = `sms:?body=${encodeURIComponent(shareText)}`;

  return (
    <div className="bg-[#F1F3F6] min-h-screen pb-10">
      <div className="max-w-4xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-5">
        {/* Hero Header */}
        <section className="rounded-xl bg-gradient-to-br from-[#2874F0] to-[#1D4ED8] text-white p-5 sm:p-7 shadow-xs space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-xl space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-blue-100">
                <Gift className="w-3.5 h-3.5 shrink-0" />
                <span>Nimo Referral Program</span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight">
                Invite Friends and Earn Bonus
              </h1>
              <p className="text-xs sm:text-sm text-blue-100 leading-relaxed">
                {referralSettings.enabled ? (
                  <>
                    Share your personal link and earn{' '}
                    <strong className="text-white">
                      {formatINR(referralSettings.referrerBonusAmount)}
                    </strong>{' '}
                    in your Bonus Wallet when your friend completes their first eligible order
                    {referralSettings.minimumEligibleOrderAmount > 0
                      ? ` of ${formatINR(referralSettings.minimumEligibleOrderAmount)}+`
                      : ''}
                    .
                    {referralSettings.refereeBonusAmount > 0 && (
                      <>
                        {' '}
                        Your friend also unlocks{' '}
                        <strong className="text-white">
                          {formatINR(referralSettings.refereeBonusAmount)}
                        </strong>{' '}
                        welcome bonus!
                      </>
                    )}
                  </>
                ) : (
                  'Referral rewards are currently paused by Nimo Store Admin. Your existing wallet balance remains usable at checkout.'
                )}
              </p>
            </div>

            <div className="rounded-xl bg-white/15 border border-white/25 px-4 py-3 text-left sm:text-right shrink-0">
              <p className="text-[11px] font-medium text-blue-100">Referrer Reward</p>
              <p className="font-display text-2xl font-bold tabular-nums">
                {formatINR(referralSettings.referrerBonusAmount)}
              </p>
              <p className="text-[11px] text-blue-100">per successful friend</p>
            </div>
          </div>
        </section>

        {/* Joined Via Referral Confirmation Banner */}
        {currentUser?.referredByUserId && (
          <section className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Sparkles className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-emerald-950">
                  You joined through a referral!
                </p>
                <p className="text-xs text-emerald-800 mt-0.5">
                  Referred with code{' '}
                  <span className="font-mono font-semibold">{currentUser.referredByCode}</span>
                  {myReferralSourceRecord?.status === 'Reward Credited'
                    ? ' · Qualifying order completed and bonus reward unlocked.'
                    : myReferralSourceRecord?.status === 'Order Placed'
                      ? ` · Order ${myReferralSourceRecord.qualifyingOrderId} placed (${myReferralSourceRecord.qualifyingOrderStatus}). Bonus unlocks once ${
                          referralSettings.qualifyingTrigger === 'Delivered'
                            ? 'delivered'
                            : 'confirmed'
                        }.`
                      : ` · Complete your first eligible order of ${formatINR(
                          referralSettings.minimumEligibleOrderAmount
                        )}+ to activate referral rewards.`}
                </p>
              </div>
            </div>
            {myReferralSourceRecord?.status === 'Signed Up' && (
              <button
                type="button"
                onClick={() => onNavigate('shop')}
                className="min-h-[38px] px-3.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
              >
                Shop First Order
              </button>
            )}
          </section>
        )}

        {/* Suspension Notice */}
        {currentUser?.referralSuspended && (
          <section className="rounded-xl bg-red-50 border border-red-200 p-4 flex items-start gap-3 text-red-900">
            <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5 text-red-700" />
            <div>
              <p className="text-sm font-bold">Referral Account Suspended</p>
              <p className="text-xs mt-0.5">
                {currentUser.referralSuspensionReason ||
                  'Your referral privileges and bonus redemption have been suspended by Admin review.'}
              </p>
            </div>
          </section>
        )}

        {/* Not Signed In (or non-customer role) */}
        {!isCustomer ? (
          <section className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
            {pendingReferralCode && (
              <div className="p-3.5 rounded-lg bg-[#EFF6FF] border border-blue-200 text-xs text-[#1D4ED8] font-medium">
                Referral code <span className="font-mono font-bold">{pendingReferralCode}</span>{' '}
                is saved on this device. Create a customer account to link this referral!
              </div>
            )}

            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#EFF6FF] flex items-center justify-center shrink-0">
                <UserPlus className="w-5 h-5 text-[#2874F0]" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-slate-950">
                  Sign in or create a customer account to start referring
                </h2>
                <p className="text-xs sm:text-sm text-slate-600">
                  Every registered Nimo customer automatically gets a unique referral code, personal share link, and Bonus Wallet to redeem rewards at checkout.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() =>
                  onOpenAuth ? onOpenAuth('register') : onNavigate('account')
                }
                className="min-h-[44px] px-5 rounded-lg bg-[#2874F0] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#1E5FCC] cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>Create Customer Account</span>
              </button>
              <button
                type="button"
                onClick={() => (onOpenAuth ? onOpenAuth('login') : onNavigate('account'))}
                className="min-h-[44px] px-5 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-900 hover:border-[#2874F0] hover:text-[#2874F0] cursor-pointer"
              >
                Sign In
              </button>
            </div>
          </section>
        ) : (
          <>
            {/* Stats Strip */}
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-[#EFF6FF] flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5 text-[#2874F0]" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">Total Successful Referrals</p>
                  <p className="font-display text-2xl font-bold text-slate-950 tabular-nums">
                    {successfulReferralsCount}
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-emerald-50 flex items-center justify-center shrink-0">
                  <Gift className="w-5 h-5 text-emerald-700" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">Total Bonus Earned</p>
                  <p className="font-display text-2xl font-bold text-emerald-700 tabular-nums">
                    {formatINR(totalBonusEarned)}
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-[#EFF6FF] flex items-center justify-center shrink-0">
                    <Wallet className="w-5 h-5 text-[#2874F0]" />
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Available Bonus Wallet</p>
                    <p className="font-display text-2xl font-bold text-slate-950 tabular-nums">
                      {formatINR(availableBonus)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('shop')}
                  className="text-xs font-semibold text-[#2874F0] hover:underline shrink-0 cursor-pointer"
                >
                  Shop
                </button>
              </div>
            </section>

            {/* Referral Code, Personal Link & Share Buttons */}
            <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-950">
                  Your Unique Referral Code &amp; Link
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Share your link or code. When friends sign up through it and complete their first qualifying order, rewards are credited automatically.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Unique Referral Code
                  </span>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-lg sm:text-xl font-bold tracking-wider text-slate-950">
                      {referralCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(referralCode, 'code')}
                      className="min-h-[40px] px-3.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-900 inline-flex items-center gap-1.5 hover:border-[#2874F0] hover:text-[#2874F0] cursor-pointer"
                    >
                      {copiedType === 'code' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Code</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Personal Referral Link
                  </span>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0 flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg px-2.5 min-h-[40px]">
                      <Link2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="text-xs font-mono text-slate-700 truncate">
                        {referralLink}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(referralLink, 'link')}
                      className="min-h-[40px] px-3.5 rounded-lg bg-[#2874F0] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#1E5FCC] shrink-0 cursor-pointer"
                    >
                      {copiedType === 'link' ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Link</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Share Options */}
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-slate-700">
                  Share Referral Link Via
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={handleNativeShare}
                    className="min-h-[44px] px-4 rounded-xl bg-[#2874F0] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#1E5FCC] cursor-pointer"
                  >
                    <Share2 className="w-4 h-4 shrink-0" />
                    <span>
                      {copiedType === 'share' ? 'Link Copied!' : 'Share via Apps'}
                    </span>
                  </button>

                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:bg-emerald-700"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>WhatsApp</span>
                  </a>

                  <a
                    href={telegramHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-4 rounded-xl bg-sky-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:bg-sky-700"
                  >
                    <Send className="w-4 h-4 shrink-0" />
                    <span>Telegram</span>
                  </a>

                  <a
                    href={facebookHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-900 inline-flex items-center gap-2 hover:border-[#2874F0] hover:text-[#2874F0]"
                  >
                    <span>Facebook</span>
                  </a>

                  <a
                    href={smsHref}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-900 inline-flex items-center gap-2 hover:border-[#2874F0] hover:text-[#2874F0]"
                  >
                    <span>SMS</span>
                  </a>
                </div>

                {shareFeedback && (
                  <p className="text-xs text-[#1D4ED8] bg-[#EFF6FF] border border-blue-200 rounded-lg px-3 py-2">
                    {shareFeedback}
                  </p>
                )}
              </div>
            </section>

            {/* How It Works / Configured Rules */}
            <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-3.5">
              <h2 className="font-display text-base font-bold text-slate-950">
                How Referral Rewards Work
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <p className="font-bold text-[#2874F0]">1. Share Your Link</p>
                  <p className="text-slate-600">
                    Send your personal referral link to friends. Their signup automatically records your referral code.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <p className="font-bold text-[#2874F0]">2. First Qualifying Order</p>
                  <p className="text-slate-600">
                    Your friend places their first order of{' '}
                    <strong>{formatINR(referralSettings.minimumEligibleOrderAmount)}+</strong>{' '}
                    and completes{' '}
                    <strong>
                      {referralSettings.qualifyingTrigger === 'Delivered'
                        ? 'delivery'
                        : 'confirmation'}
                    </strong>
                    .
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <p className="font-bold text-[#2874F0]">3. Bonus Wallet Credit</p>
                  <p className="text-slate-600">
                    You automatically receive{' '}
                    <strong>{formatINR(referralSettings.referrerBonusAmount)}</strong>{' '}
                    {referralSettings.refereeBonusAmount > 0 &&
                      `(and your friend gets ${formatINR(
                        referralSettings.refereeBonusAmount
                      )}) `}
                    to spend at checkout (up to {referralSettings.maxBonusUsagePercentPerOrder}% per order).
                  </p>
                </div>
              </div>
            </section>

            {/* Referral History */}
            <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base sm:text-lg font-bold text-slate-950">
                    Referral History ({myReferrals.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Track friends who joined with your link and their qualifying order progress.
                  </p>
                </div>
              </div>

              {myReferrals.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center space-y-2">
                  <Users className="w-8 h-8 text-slate-400 mx-auto" strokeWidth={1.5} />
                  <p className="text-sm font-semibold text-slate-900">
                    No referrals yet
                  </p>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    Share your referral link above via WhatsApp, Telegram, or SMS to start earning wallet bonuses.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                  {myReferrals.map((ref) => (
                    <div
                      key={ref.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-slate-950">
                            {ref.refereeName}
                          </p>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                              ref.status === 'Reward Credited'
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : ref.status === 'Order Placed'
                                  ? 'bg-blue-50 border-blue-200 text-[#1D4ED8]'
                                  : ref.status === 'Reversed' ||
                                      ref.status === 'Rejected (Fraud)'
                                    ? 'bg-red-50 border-red-200 text-red-700'
                                    : 'bg-slate-100 border-slate-200 text-slate-700'
                            }`}
                          >
                            {ref.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">
                          Joined {formatDateIN(ref.createdAt)}
                          {ref.qualifyingOrderId
                            ? ` · Order ${ref.qualifyingOrderId} (${formatINR(
                                ref.qualifyingOrderAmount || 0
                              )} · ${ref.qualifyingOrderStatus || 'Confirmed'})`
                            : ` · Waiting for first ${formatINR(
                                referralSettings.minimumEligibleOrderAmount
                              )}+ order`}
                        </p>
                        {ref.reverseReason && (
                          <p className="text-[11px] text-red-700">
                            Note: {ref.reverseReason}
                          </p>
                        )}
                      </div>

                      <div className="text-left sm:text-right shrink-0">
                        <p
                          className={`text-sm font-bold tabular-nums ${
                            ref.status === 'Reward Credited'
                              ? 'text-emerald-700'
                              : ref.status === 'Reversed' ||
                                  ref.status === 'Rejected (Fraud)'
                                ? 'text-slate-400 line-through'
                                : 'text-slate-700'
                          }`}
                        >
                          +{formatINR(ref.referrerBonusAmount)}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {ref.status === 'Reward Credited' && ref.creditedAt
                            ? `Credited ${formatDateIN(ref.creditedAt)}`
                            : ref.status === 'Order Placed'
                              ? 'Unlocks on completion'
                              : ref.status === 'Signed Up'
                                ? 'Pending first order'
                                : 'Not eligible'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Bonus Wallet Ledger */}
            <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base sm:text-lg font-bold text-slate-950">
                    Bonus Wallet History ({myBonusTransactions.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    All referral credits, checkout redemptions, refunds, and adjustments.
                  </p>
                </div>
                {availableBonus > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('shop')}
                    className="min-h-[38px] px-3.5 rounded-lg bg-[#2874F0] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#1E5FCC] cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Spend {formatINR(availableBonus)}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {myBonusTransactions.length === 0 ? (
                <p className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-xl p-4 text-center">
                  No bonus wallet transactions yet. Rewards appear here as soon as a referred friend completes their qualifying order.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                  {myBonusTransactions.map((tx) => (
                    <div
                      key={tx.id}
                      className="p-3.5 flex items-center justify-between gap-3 bg-white"
                    >
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-semibold text-slate-950">
                          {tx.type}
                        </p>
                        <p className="text-xs text-slate-500 truncate">{tx.note}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {formatDateIN(tx.createdAt)} · Balance after:{' '}
                          <span className="font-mono">{formatINR(tx.balanceAfter)}</span>
                        </p>
                      </div>
                      <span
                        className={`text-sm font-bold tabular-nums shrink-0 ${
                          tx.direction === 'credit'
                            ? 'text-emerald-700'
                            : 'text-red-600'
                        }`}
                      >
                        {tx.direction === 'credit' ? '+' : '-'}
                        {formatINR(tx.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
