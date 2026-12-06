import {
  Check,
  Clock,
  Copy,
  History,
  Lock,
  ShoppingBag,
  Sparkles,
  Ticket,
  Trophy,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../context/StoreContext';
import { AppView, Coupon, LuckyWheelSlice } from '../types/store';
import { formatDateIN, formatINR } from '../utils/format';

interface LuckyWheelViewProps {
  onNavigate: (view: AppView) => void;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180.0;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeSector(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return [
    'M',
    cx,
    cy,
    'L',
    start.x,
    start.y,
    'A',
    r,
    r,
    0,
    largeArc,
    0,
    end.x,
    end.y,
    'Z',
  ].join(' ');
}

export function LuckyWheelView({ onNavigate }: LuckyWheelViewProps) {
  const {
    currentUser,
    luckyWheelSettings,
    wheelStatus,
    wheelSpins,
    spinLuckyWheel,
    cartCount,
  } = useStore();

  const enabledSlices = useMemo(
    () => luckyWheelSettings.slices.filter((s) => s.enabled),
    [luckyWheelSettings.slices]
  );

  const [rotationDeg, setRotationDeg] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [countdownSec, setCountdownSec] = useState(wheelStatus.secondsUntilNextSpin || 0);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [winModal, setWinModal] = useState<{
    slice: LuckyWheelSlice;
    coupon?: Coupon | null;
    bonusCredited?: number;
  } | null>(null);

  useEffect(() => {
    setCountdownSec(wheelStatus.secondsUntilNextSpin || 0);
  }, [wheelStatus.secondsUntilNextSpin]);

  useEffect(() => {
    if (countdownSec <= 0) return;
    const id = window.setInterval(() => {
      setCountdownSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [countdownSec]);

  const formatDuration = (totalSeconds: number) => {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(
      secs
    ).padStart(2, '0')}`;
  };

  const handleSpin = async () => {
    if (spinning) return;
    setError(null);
    if (!currentUser || currentUser.role !== 'customer') {
      onNavigate('account');
      return;
    }
    if (!luckyWheelSettings.enabled) {
      setError('Lucky Wheel is currently paused by Nimo Store Admin.');
      return;
    }
    if (!wheelStatus.canSpin) {
      setError('You have already used today’s spin limit. Come back tomorrow!');
      return;
    }

    setSpinning(true);
    const result = await spinLuckyWheel();
    if (!result.ok || !result.slice) {
      setSpinning(false);
      setError(result.error || 'Unable to spin right now.');
      return;
    }

    const winningIndex = enabledSlices.findIndex((s) => s.id === result.slice!.id);
    const count = Math.max(1, enabledSlices.length);
    const sliceAngle = 360 / count;
    // Target center angle of the winning slice under the top 0deg pointer
    const targetSliceCenter = (winningIndex >= 0 ? winningIndex : 0) * sliceAngle + sliceAngle / 2;
    const baseMod = ((rotationDeg % 360) + 360) % 360;
    const deltaToTarget = ((360 - targetSliceCenter - baseMod) % 360 + 360) % 360;
    const nextRotation = rotationDeg + 5 * 360 + deltaToTarget;

    setRotationDeg(nextRotation);

    window.setTimeout(() => {
      setSpinning(false);
      setWinModal({
        slice: result.slice!,
        coupon: result.coupon,
        bonusCredited: result.bonusCredited,
      });
    }, 4300);
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const sliceAngle = 360 / Math.max(1, enabledSlices.length);

  return (
    <div className="bg-[#F1F3F6] min-h-screen pb-12">
      <div className="max-w-5xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-5">
        {/* Header Hero Banner */}
        <div className="rounded-2xl bg-gradient-to-r from-[#2874F0] via-[#1D4ED8] to-indigo-700 text-white p-5 sm:p-7 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-bold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Daily Reward Zone</span>
            </div>
            <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight">
              Spin the Wheel and Win Exciting Rewards!
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-blue-100 max-w-xl">
              Win instant percentage discounts, Bonus Wallet cash, or surprise NIMO rewards — once every day ({wheelStatus.dailySpinLimit} spin/day).
            </p>
          </div>

          <div className="bg-white/15 backdrop-blur-xs rounded-xl px-4 py-3 text-left sm:text-right shrink-0 border border-white/20">
            <p className="text-[11px] uppercase tracking-wider text-blue-100 font-semibold">
              Daily Eligibility
            </p>
            <p className="font-display text-lg font-bold tabular-nums mt-0.5">
              {!luckyWheelSettings.enabled
                ? 'Paused'
                : !currentUser
                  ? 'Sign In Required'
                  : wheelStatus.canSpin
                    ? `${wheelStatus.remainingSpinsToday} Spin Ready`
                    : `Next in ${formatDuration(countdownSec)}`}
            </p>
          </div>
        </div>

        {/* Main Wheel + Rules Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Interactive Wheel Card */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-7 flex flex-col items-center space-y-5 shadow-xs">
            {!luckyWheelSettings.enabled ? (
              <div className="py-12 text-center space-y-3">
                <Clock className="w-10 h-10 text-amber-500 mx-auto" />
                <h2 className="font-display text-lg font-bold text-slate-950">
                  Lucky Wheel is Temporarily Paused
                </h2>
                <p className="text-xs text-slate-500 max-w-sm">
                  Your previously won coupons and Bonus Wallet balance remain active and ready for checkout.
                </p>
              </div>
            ) : (
              <>
                <div className="relative w-[290px] h-[290px] sm:w-[360px] sm:h-[360px] flex items-center justify-center">
                  {/* Top Pointer Triangle */}
                  <div
                    className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 w-0 h-0 border-l-[14px] border-l-transparent border-r-[14px] border-r-transparent border-t-[24px] border-t-slate-950 drop-shadow"
                    aria-hidden="true"
                  />

                  {/* Outer Rim */}
                  <div className="w-full h-full rounded-full p-2.5 bg-slate-900 shadow-xl relative">
                    <svg
                      viewBox="0 0 320 320"
                      className="w-full h-full rounded-full overflow-hidden"
                      style={{
                        transform: `rotate(${rotationDeg}deg)`,
                        transition: spinning
                          ? 'transform 4.2s cubic-bezier(0.15, 0.85, 0.25, 1)'
                          : 'none',
                      }}
                    >
                      {enabledSlices.map((slice, idx) => {
                        const startAngle = idx * sliceAngle;
                        const endAngle = startAngle + sliceAngle;
                        const midAngle = startAngle + sliceAngle / 2;
                        const pathD = describeSector(160, 160, 160, startAngle, endAngle);

                        return (
                          <g key={slice.id}>
                            <path
                              d={pathD}
                              fill={slice.color || '#2874F0'}
                              stroke="#FFFFFF"
                              strokeWidth="2"
                            />
                            <g transform={`rotate(${midAngle} 160 160)`}>
                              <text
                                x="160"
                                y="56"
                                textAnchor="middle"
                                fill="#FFFFFF"
                                fontSize={enabledSlices.length > 7 ? '10' : '11.5'}
                                fontWeight="800"
                                style={{
                                  textShadow: '0 1px 2px rgba(0,0,0,0.45)',
                                }}
                              >
                                {slice.label}
                              </text>
                            </g>
                          </g>
                        );
                      })}
                    </svg>

                    {/* Center Hub */}
                    <button
                      type="button"
                      onClick={() => void handleSpin()}
                      disabled={spinning}
                      aria-label="Spin the wheel"
                      className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-white border-4 border-slate-950 shadow-lg flex flex-col items-center justify-center text-slate-950 hover:scale-105 active:scale-95 transition-transform cursor-pointer z-10"
                    >
                      <span className="font-display text-xs sm:text-sm font-extrabold text-[#2874F0]">
                        {spinning ? '...' : 'SPIN'}
                      </span>
                    </button>
                  </div>
                </div>

                {error && (
                  <p className="w-full text-center text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                    {error}
                  </p>
                )}

                {!currentUser || currentUser.role !== 'customer' ? (
                  <button
                    type="button"
                    onClick={() => onNavigate('account')}
                    className="min-h-[48px] w-full max-w-xs rounded-xl bg-[#2874F0] text-white text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-[#1E5FCC] cursor-pointer"
                  >
                    <Lock className="w-4 h-4" />
                    <span>Sign In to Spin &amp; Win</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={spinning || !wheelStatus.canSpin}
                    onClick={() => void handleSpin()}
                    className="min-h-[48px] w-full max-w-xs rounded-xl bg-[#2874F0] text-white text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-[#1E5FCC] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer shadow-sm"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>
                      {spinning
                        ? 'Spinning Wheel...'
                        : wheelStatus.canSpin
                          ? 'Spin & Win'
                          : `Next Spin in ${formatDuration(countdownSec)}`}
                    </span>
                  </button>
                )}
              </>
            )}
          </div>

          {/* Right Column: Rules + Spin History */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <h2 className="font-display text-base font-bold text-slate-950 flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500" />
                <span>How Rewards Work</span>
              </h2>
              <ul className="text-xs text-slate-600 space-y-2 leading-relaxed">
                <li>
                  • Registered customers receive{' '}
                  <strong>{luckyWheelSettings.dailySpinLimit} free spin per day</strong>.
                </li>
                <li>
                  • Discount slices automatically add a unique single-use coupon code to{' '}
                  <strong>My Coupons</strong> (valid for {luckyWheelSettings.rewardExpiryDays} days).
                </li>
                <li>
                  • Bonus cash rewards are credited directly to your{' '}
                  <strong>Bonus Wallet</strong> immediately.
                </li>
                {luckyWheelSettings.minOrderAmount > 0 && (
                  <li>
                    • Minimum cart subtotal for coupon redemption:{' '}
                    <strong>{formatINR(luckyWheelSettings.minOrderAmount)}</strong>.
                  </li>
                )}
                {luckyWheelSettings.maxDiscountAmount > 0 && (
                  <li>
                    • Maximum percent coupon discount cap:{' '}
                    <strong>{formatINR(luckyWheelSettings.maxDiscountAmount)}</strong>.
                  </li>
                )}
              </ul>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-slate-950 flex items-center gap-2">
                  <History className="w-4 h-4 text-[#2874F0]" />
                  <span>My Spin History ({wheelSpins.length})</span>
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('account')}
                  className="text-xs font-semibold text-[#2874F0] hover:underline cursor-pointer"
                >
                  My Coupons
                </button>
              </div>

              {!currentUser ? (
                <p className="text-xs text-slate-500">
                  Sign in with your Gmail or mobile account to track your spins and claim coupons.
                </p>
              ) : wheelSpins.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No spins recorded yet. Tap Spin &amp; Win to claim today&apos;s reward!
                </p>
              ) : (
                <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                  {wheelSpins.map((sp) => (
                    <div
                      key={sp.id}
                      className="py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">{sp.rewardLabel}</p>
                        <p className="text-[11px] text-slate-400">
                          {formatDateIN(sp.createdAt)}
                        </p>
                      </div>
                      {sp.couponCode ? (
                        <button
                          type="button"
                          onClick={() => void handleCopyCode(sp.couponCode!)}
                          className="font-mono text-[11px] font-bold px-2 py-1 rounded bg-[#EFF6FF] text-[#1D4ED8] border border-blue-200 inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <span>{sp.couponCode}</span>
                          {copiedCode === sp.couponCode ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      ) : (
                        <span className="text-[11px] font-semibold text-emerald-700 shrink-0">
                          {sp.rewardType === 'wallet_bonus'
                            ? `+${formatINR(sp.rewardValue)} Wallet`
                            : 'Better luck next time'}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Celebratory Result Modal */}
      {winModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm bg-white rounded-2xl p-6 text-center space-y-4 shadow-2xl border border-slate-200 relative">
            <button
              type="button"
              onClick={() => setWinModal(null)}
              aria-label="Close reward popup"
              className="absolute top-3 right-3 p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
              <Trophy className="w-7 h-7" />
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#2874F0]">
                {winModal.slice.type === 'try_again' ? 'Spin Complete' : 'Congratulations!'}
              </p>
              <h2 className="font-display text-2xl font-bold text-slate-950 mt-1">
                {winModal.slice.label}
              </h2>
              <p className="text-xs text-slate-600 mt-1.5">
                {winModal.coupon
                  ? `Your unique single-use coupon code has been saved to My Coupons.`
                  : winModal.bonusCredited
                    ? `${formatINR(winModal.bonusCredited)} has been added directly to your Bonus Wallet!`
                    : 'No reward on this spin — come back tomorrow for another free spin!'}
              </p>
            </div>

            {winModal.coupon && (
              <div className="p-3 rounded-xl bg-[#EFF6FF] border border-blue-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Ticket className="w-4 h-4 text-[#2874F0]" />
                  <span className="font-mono text-sm font-bold text-slate-950">
                    {winModal.coupon.code}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyCode(winModal.coupon!.code)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-xs font-semibold text-[#1D4ED8] cursor-pointer"
                >
                  {copiedCode === winModal.coupon.code ? 'Copied' : 'Copy'}
                </button>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setWinModal(null);
                  onNavigate(cartCount > 0 ? 'checkout' : 'shop');
                }}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#2874F0] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#1E5FCC] cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>{cartCount > 0 ? 'Use at Checkout' : 'Shop Now'}</span>
              </button>
              <button
                type="button"
                onClick={() => setWinModal(null)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
