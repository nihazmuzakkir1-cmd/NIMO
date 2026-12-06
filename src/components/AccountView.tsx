import {
  Check,
  Clapperboard,
  Copy,
  CreditCard,
  Edit3,
  Eye,
  EyeOff,
  Gift,
  Heart,
  HelpCircle,
  History,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Package,
  Phone,
  Shield,
  ShoppingBag,
  Sparkles,
  Ticket,
  Trash2,
  Truck,
  UserCheck,
  Wallet,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { useStore } from '../context/StoreContext';
import { AppView, Product } from '../types/store';
import {
  formatDateIN,
  formatINR,
  GOALPARA_LOCALITIES,
  isGoalparaDistrictAddress,
  isValidEmailAddress,
  isValidIndianMobile,
  normalizeIndianMobile,
} from '../utils/format';
import { MemberCardGraphic } from './MemberCardGraphic';
import { NimoLogo } from './NimoLogo';
import { ProductMedia } from './ProductMedia';

interface AccountViewProps {
  onNavigate: (view: AppView) => void;
  onSelectProduct?: (product: Product) => void;
  onOpenDeliveryPortal?: (mode?: 'login' | 'register') => void;
}

export function AccountView({
  onNavigate,
  onSelectProduct,
  onOpenDeliveryPortal,
}: AccountViewProps) {
  const {
    currentUser,
    isAdmin,
    currentDeliveryBoy,
    unreadDeliveryAssignmentCount,
    customerOrders,
    customerOwnedCards,
    activeMemberCard,
    memberCardConfig,
    coupons,
    myUnusedCoupons,
    wheelStatus,
    luckyWheelSettings,
    products,
    wishlistIds,
    cartCount,
    referralSettings,
    myReferrals,
    myReferralSourceRecord,
    myBonusTransactions,
    pendingReferralCode,
    setPendingReferralCode,
    validateReferralCode,
    pendingAuthRedirect,
    setPendingAuthRedirect,
    toggleWishlist,
    registerCustomer,
    loginCustomer,
    updateCustomerProfile,
    setDeliveryLocation,
    logout,
  } = useStore();

  // Customer Email or Mobile + Password Login / Registration State
  const [authTab, setAuthTab] = useState<'login' | 'register'>(() =>
    pendingReferralCode ? 'register' : 'login'
  );
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  const [registerMethod, setRegisterMethod] = useState<'mobile' | 'email'>('mobile');
  const [regName, setRegName] = useState('');
  const [regMobile, setRegMobile] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);

  const [referralCodeInput, setReferralCodeInput] = useState(() => pendingReferralCode || '');
  const [referralCheckState, setReferralCheckState] = useState<{
    checkedCode: string;
    valid: boolean;
    referrerName?: string;
    reason?: string;
  } | null>(null);

  const [justJoinedViaReferral, setJustJoinedViaReferral] = useState<{
    referrerName?: string;
  } | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Signed-in Customer Coupons & History UI State
  const [couponTab, setCouponTab] = useState<'available' | 'history'>('available');
  const [copiedCouponCode, setCopiedCouponCode] = useState<string | null>(null);
  const [showAllBonusHistory, setShowAllBonusHistory] = useState(false);

  // My Profile Edit State
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileName, setProfileName] = useState(currentUser?.name || '');
  const [profileMobile, setProfileMobile] = useState(
    currentUser?.phone || currentUser?.savedAddress?.mobile || ''
  );
  const [profileAddressLine, setProfileAddressLine] = useState(
    currentUser?.savedAddress?.addressLine || ''
  );
  const [profileDistrict, setProfileDistrict] = useState(
    currentUser?.savedAddress?.district || 'Goalpara'
  );
  const [profilePinCode, setProfilePinCode] = useState(
    currentUser?.savedAddress?.pinCode || ''
  );
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (pendingReferralCode) {
      setReferralCodeInput((prev) => prev || pendingReferralCode);
      setAuthTab('register');
    }
  }, [pendingReferralCode]);

  // Async check of optional referral code for new customers
  useEffect(() => {
    const clean = referralCodeInput.trim().toUpperCase();
    if (!clean || clean.length < 4 || authTab !== 'register') {
      setReferralCheckState(null);
      return;
    }
    let cancelled = false;
    const handle = window.setTimeout(async () => {
      const res = await validateReferralCode(clean);
      if (!cancelled) {
        setReferralCheckState({
          checkedCode: clean,
          valid: res.valid,
          referrerName: res.referrerName,
          reason: res.reason,
        });
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [referralCodeInput, authTab, validateReferralCode]);

  const wishlistedProducts = useMemo(
    () => products.filter((p) => wishlistIds.includes(p.id)),
    [products, wishlistIds]
  );

  const historyCoupons = useMemo(
    () => coupons.filter((c) => c.status !== 'UNUSED'),
    [coupons]
  );

  const handleCustomerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const identifier = loginIdentifier.trim();
    if (!identifier) {
      setError('Enter your registered Gmail address or 10-digit mobile number.');
      return;
    }
    const looksLikeEmail = identifier.includes('@');
    if (looksLikeEmail && !isValidEmailAddress(identifier)) {
      setError('Enter a valid Gmail / email address.');
      return;
    }
    if (!looksLikeEmail && !isValidIndianMobile(identifier)) {
      setError('Enter a valid 10-digit Indian mobile number or Gmail address.');
      return;
    }
    if (loginPassword.length < 6) {
      setError('Enter your account password (at least 6 characters).');
      return;
    }

    setBusy(true);
    try {
      const res = await loginCustomer({
        identifier,
        password: loginPassword,
      });
      if (!res.ok) {
        setError(res.error || 'Invalid Gmail/mobile number or password.');
        return;
      }
      setLoginPassword('');
      if (pendingAuthRedirect) {
        const dest = pendingAuthRedirect;
        setPendingAuthRedirect(null);
        onNavigate(dest);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCustomerRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (regName.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }

    const emailTrim = regEmail.trim().toLowerCase();
    const mobileTrim = regMobile.trim();

    if (registerMethod === 'mobile') {
      if (!isValidIndianMobile(mobileTrim)) {
        setError('Enter a valid 10-digit Indian mobile number starting with 6–9.');
        return;
      }
      if (emailTrim && !isValidEmailAddress(emailTrim)) {
        setError('Enter a valid Gmail / email address.');
        return;
      }
    } else {
      if (!isValidEmailAddress(emailTrim)) {
        setError('Enter a valid Gmail / email address.');
        return;
      }
      if (mobileTrim && !isValidIndianMobile(mobileTrim)) {
        setError('Enter a valid 10-digit Indian mobile number starting with 6–9.');
        return;
      }
    }

    if (regPassword.length < 6 || regPassword.length > 128) {
      setError('Password must be between 6 and 128 characters.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const res = await registerCustomer({
        name: regName.trim(),
        email: emailTrim || undefined,
        mobile: mobileTrim || undefined,
        password: regPassword,
        referralCode: referralCodeInput.trim() || undefined,
      });
      if (!res.ok) {
        setError(res.error || 'Could not create customer account.');
        return;
      }

      if (res.joinedViaReferral) {
        setJustJoinedViaReferral({ referrerName: res.referrerName });
      }
      setRegPassword('');
      setRegConfirmPassword('');

      if (pendingAuthRedirect) {
        const dest = pendingAuthRedirect;
        setPendingAuthRedirect(null);
        onNavigate(dest);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);

    const effectiveMobile = currentUser?.phone || normalizeIndianMobile(profileMobile);
    if (!currentUser?.phone && profileMobile.trim() && !isValidIndianMobile(profileMobile)) {
      setProfileMsg({
        ok: false,
        text: 'Enter a valid 10-digit Indian mobile number for delivery updates.',
      });
      return;
    }

    let addressPayload = undefined;
    if (profileAddressLine.trim() || profilePinCode.trim()) {
      const addrCheck = isGoalparaDistrictAddress(
        'Assam',
        profileDistrict,
        profilePinCode
      );
      if (!addrCheck.valid) {
        setProfileMsg({
          ok: false,
          text:
            addrCheck.reason ||
            'Saved delivery address must be in Goalpara district, Assam.',
        });
        return;
      }
      addressPayload = {
        fullName: profileName.trim(),
        mobile: effectiveMobile,
        addressLine: profileAddressLine.trim(),
        state: 'Assam',
        district: profileDistrict.trim() || 'Goalpara',
        pinCode: profilePinCode.trim(),
      };
    }

    setBusy(true);
    try {
      const res = await updateCustomerProfile({
        name: profileName.trim(),
        savedAddress: addressPayload,
      });
      if (!res.ok) {
        setProfileMsg({ ok: false, text: res.error || 'Could not update profile.' });
        return;
      }
      if (addressPayload) {
        setDeliveryLocation(addressPayload.pinCode || addressPayload.district || 'Takimari');
      }
      setProfileMsg({ ok: true, text: 'Profile and default Goalpara address saved.' });
      setEditingProfile(false);
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCoupon = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCouponCode(code);
      window.setTimeout(() => setCopiedCouponCode(null), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  if (currentUser) {
    const isDeliveryBoy = currentUser.role === 'delivery';
    return (
      <div className="bg-[#F1F3F6] min-h-screen pb-12">
        <div className="max-w-3xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-5">
          {/* Account Header Card */}
          <div className="border border-slate-200 rounded-xl p-5 sm:p-6 bg-white flex flex-wrap items-start justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#2874F0]">
                <UserCheck className="w-4 h-4 shrink-0" />
                <span>
                  {isAdmin
                    ? 'Store Administrator Session'
                    : isDeliveryBoy
                      ? `Delivery Boy · ${currentDeliveryBoy?.deliveryBoyId || ''}`
                      : 'Verified Customer Account'}
                </span>
              </div>
              <h1 className="mt-1.5 font-display text-2xl font-bold text-slate-950">
                {currentUser.name}
              </h1>
              {currentUser.phone && (
                <p className="text-xs font-mono text-slate-600 mt-0.5">
                  +91 {currentUser.phone}
                </p>
              )}
              {currentUser.email && (
                <p className="text-xs text-slate-500 mt-0.5">{currentUser.email}</p>
              )}
              {currentUser.savedAddress?.addressLine && (
                <p className="text-xs text-slate-500 mt-1.5 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#2874F0] shrink-0" />
                  <span>
                    {currentUser.savedAddress.addressLine},{' '}
                    {currentUser.savedAddress.district}, {currentUser.savedAddress.state}
                    {currentUser.savedAddress.pinCode
                      ? ` - ${currentUser.savedAddress.pinCode}`
                      : ''}
                  </span>
                </p>
              )}
            </div>

            <div className="flex items-center gap-2">
              {currentUser.role === 'customer' && (
                <button
                  type="button"
                  onClick={() => {
                    setProfileName(currentUser.name);
                    setProfileMobile(
                      currentUser.phone || currentUser.savedAddress?.mobile || ''
                    );
                    setProfileAddressLine(currentUser.savedAddress?.addressLine || '');
                    setProfileDistrict(currentUser.savedAddress?.district || 'Takimari');
                    setProfilePinCode(currentUser.savedAddress?.pinCode || '');
                    setProfileMsg(null);
                    setEditingProfile((prev) => !prev);
                  }}
                  className="min-h-[42px] px-3.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 hover:border-[#2874F0] hover:text-[#2874F0] cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>My Profile</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void logout()}
                className="min-h-[42px] px-3.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 hover:bg-slate-100 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>

          {currentUser.role === 'customer' &&
            (currentUser.referredByUserId || justJoinedViaReferral) && (
              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-950 flex items-start gap-3">
                <Sparkles className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs">
                  <p className="text-sm font-bold text-emerald-950">
                    You joined through a referral!
                  </p>
                  <p className="text-emerald-900 leading-relaxed">
                    {justJoinedViaReferral?.referrerName
                      ? `Referred by ${justJoinedViaReferral.referrerName}`
                      : currentUser.referredByCode
                        ? `Linked referral code: ${currentUser.referredByCode}`
                        : 'Referral linked to your account'}
                    .{' '}
                    {myReferralSourceRecord?.status === 'Reward Credited'
                      ? 'Your qualifying order unlocked the referral reward!'
                      : `Complete your first eligible order of ${formatINR(
                          referralSettings.minimumEligibleOrderAmount
                        )}+ (${referralSettings.qualifyingTrigger}) to unlock the reward${
                          referralSettings.refereeBonusAmount > 0
                            ? ` and earn your ${formatINR(
                                referralSettings.refereeBonusAmount
                              )} welcome bonus`
                            : ''
                        }.`}
                  </p>
                </div>
              </div>
            )}

          {profileMsg && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
                profileMsg.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {profileMsg.ok && <Check className="w-4 h-4 shrink-0" />}
              <span>{profileMsg.text}</span>
            </div>
          )}

          {/* My Profile Editor */}
          {editingProfile && (
            <form
              onSubmit={handleSaveProfile}
              className="border border-slate-200 rounded-xl p-5 bg-white space-y-4 shadow-xs"
            >
              <h2 className="font-display text-base font-bold text-slate-950">
                Edit My Profile &amp; Default Goalpara Address
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {currentUser.phone ? 'Registered Mobile' : 'Delivery Mobile (+91)'}
                  </label>
                  {currentUser.phone ? (
                    <input
                      type="text"
                      readOnly
                      value={`+91 ${currentUser.phone}`}
                      className="w-full min-h-[42px] px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-600"
                    />
                  ) : (
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={profileMobile}
                      onChange={(e) =>
                        setProfileMobile(e.target.value.replace(/[^\d]/g, '').slice(0, 10))
                      }
                      placeholder="10-digit mobile for delivery"
                      className="w-full min-h-[42px] px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Street / House / Landmark Address
                </label>
                <input
                  type="text"
                  value={profileAddressLine}
                  onChange={(e) => setProfileAddressLine(e.target.value)}
                  placeholder="House no, road, village or landmark"
                  className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    State
                  </label>
                  <input
                    type="text"
                    readOnly
                    value="Assam"
                    className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Goalpara Locality / Town
                  </label>
                  <input
                    type="text"
                    list="nimo-profile-districts"
                    value={profileDistrict}
                    onChange={(e) => setProfileDistrict(e.target.value)}
                    placeholder="e.g. Goalpara or Takimari"
                    className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                  />
                  <datalist id="nimo-profile-districts">
                    {GOALPARA_LOCALITIES.map((d) => (
                      <option key={d} value={d} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Goalpara PIN Code
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={profilePinCode}
                    onChange={(e) =>
                      setProfilePinCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6))
                    }
                    placeholder="e.g. 783129"
                    className="w-full min-h-[42px] px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[42px] px-5 rounded-lg bg-[#2874F0] text-white text-xs sm:text-sm font-semibold hover:bg-[#1E5FCC] disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Saving...' : 'Save Profile'}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingProfile(false)}
                  className="min-h-[42px] px-4 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-medium text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {/* Account Actions Grid (Strictly Customer-Scoped; No Admin links for customers) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="sm:col-span-2 min-h-[64px] p-4 rounded-xl border border-blue-300 bg-[#EFF6FF] hover:border-[#2874F0] text-left flex items-center gap-3.5 transition-colors cursor-pointer"
              >
                <div className="w-10 h-10 rounded-lg bg-[#2874F0] flex items-center justify-center shrink-0">
                  <Shield className="w-5 h-5 text-white" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-950">Open Admin Dashboard</p>
                  <p className="text-xs text-slate-600">
                    Manage catalog, logo, reels, lucky wheel, offers, coupons &amp; orders
                  </p>
                </div>
              </button>
            )}

            {isDeliveryBoy && (
              <button
                type="button"
                onClick={() => onNavigate('delivery')}
                className="sm:col-span-2 min-h-[64px] p-4 rounded-xl bg-[#2874F0] text-white hover:bg-[#1E5FCC] text-left flex items-center justify-between gap-3.5 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <Truck className="w-5 h-5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold">
                      Open Delivery Boy Dashboard ({currentDeliveryBoy?.deliveryBoyId})
                    </p>
                    <p className="text-xs text-blue-100">
                      Assigned orders, delivery status, history &amp; daily/monthly earnings
                    </p>
                  </div>
                </div>
                {unreadDeliveryAssignmentCount > 0 && (
                  <span className="font-mono text-xs font-bold bg-white text-[#2874F0] px-2 py-0.5 rounded">
                    {unreadDeliveryAssignmentCount} New
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="min-h-[64px] p-4 rounded-xl border border-slate-200 bg-white hover:border-[#2874F0] text-left flex items-center gap-3.5 transition-colors cursor-pointer"
            >
              <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] flex items-center justify-center shrink-0">
                <Package className="w-5 h-5 text-[#2874F0]" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-950">My Orders &amp; Track</p>
                <p className="text-xs text-slate-500 tabular-nums">
                  {customerOrders.length} order{customerOrders.length === 1 ? '' : 's'} with NIMO tracking
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('wheel')}
              className="min-h-[64px] p-4 rounded-xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50/70 hover:border-amber-400 text-left flex items-center gap-3.5 transition-colors cursor-pointer"
            >
              <div className="w-10 h-10 rounded-lg bg-amber-500 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5 text-white" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-950">Lucky Wheel · Spin &amp; Win</p>
                <p className="text-xs text-amber-800 font-medium">
                  {!luckyWheelSettings.enabled
                    ? 'View spin history'
                    : wheelStatus.canSpin
                      ? 'Daily spin available now!'
                      : `Next spin in ${formatCountdown(wheelStatus.secondsUntilNextSpin)}`}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('refer')}
              className="min-h-[64px] p-4 rounded-xl border border-blue-200 bg-[#EFF6FF]/60 hover:border-[#2874F0] text-left flex items-center gap-3.5 transition-colors cursor-pointer"
            >
              <div className="w-10 h-10 rounded-lg bg-[#2874F0] flex items-center justify-center shrink-0">
                <Gift className="w-5 h-5 text-white" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-950">Refer &amp; Earn</p>
                <p className="text-xs text-[#1D4ED8] font-medium">
                  {referralSettings.enabled
                    ? `Invite friends & earn ${formatINR(
                        referralSettings.referrerBonusAmount
                      )} bonus`
                    : 'View referral history & bonus wallet'}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('reels')}
              className="min-h-[64px] p-4 rounded-xl border border-slate-200 bg-white hover:border-[#2874F0] text-left flex items-center gap-3.5 transition-colors cursor-pointer"
            >
              <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] flex items-center justify-center shrink-0">
                <Clapperboard className="w-5 h-5 text-[#2874F0]" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-950">Product Reels</p>
                <p className="text-xs text-slate-500">Watch fashion clips &amp; shop directly</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('card')}
              className="min-h-[64px] p-4 rounded-xl border border-slate-200 bg-white hover:border-[#2874F0] text-left flex items-center gap-3.5 transition-colors cursor-pointer"
            >
              <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] flex items-center justify-center shrink-0">
                <CreditCard className="w-5 h-5 text-[#2874F0]" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-950">
                  {activeMemberCard ? memberCardConfig.cardName : `Get Offer Card (${formatINR(memberCardConfig.price)})`}
                </p>
                <p className="text-xs text-slate-500">
                  {activeMemberCard
                    ? `Active (${activeMemberCard.memberId})`
                    : `${memberCardConfig.discountPercent}% off · ${memberCardConfig.validityLabel}`}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('support')}
              className="min-h-[64px] p-4 rounded-xl border border-slate-200 bg-white hover:border-[#2874F0] text-left flex items-center gap-3.5 transition-colors cursor-pointer"
            >
              <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] flex items-center justify-center shrink-0">
                <HelpCircle className="w-5 h-5 text-[#2874F0]" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-950">Customer Support</p>
                <p className="text-xs text-slate-500">Exchanges, COD &amp; delivery help</p>
              </div>
            </button>
          </div>

          {/* My Membership Cards Panel */}
          {currentUser.role === 'customer' && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-[#2874F0]" />
                  <h2 className="font-display text-base font-bold text-slate-950">
                    My Membership Cards ({customerOwnedCards.length})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('card')}
                  className="text-xs font-semibold text-[#2874F0] hover:underline cursor-pointer"
                >
                  {activeMemberCard ? 'View Card Details' : 'Apply for Card'}
                </button>
              </div>

              {customerOwnedCards.length === 0 ? (
                <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-800">
                      Save {memberCardConfig.discountPercent}% on every order with {memberCardConfig.cardName}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      One-time {formatINR(memberCardConfig.price)} · {memberCardConfig.validityLabel}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('card')}
                    className="min-h-[36px] px-3.5 rounded-lg bg-[#2874F0] text-white text-xs font-semibold hover:bg-[#1E5FCC] cursor-pointer"
                  >
                    Get Card
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {customerOwnedCards.map((card) => (
                    <div key={card.id} className="space-y-2">
                      <MemberCardGraphic
                        customerName={card.customerName}
                        memberId={card.memberId}
                        issueDate={card.issueDate}
                        validDate={card.validDate}
                        statusLabel={card.status}
                        discountPercent={card.discountPercent}
                        cardName={memberCardConfig.cardName}
                        price={card.price}
                        compact
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* My Coupons Panel (Single-Use Wheel & Admin Assigned Rewards) */}
          {currentUser.role === 'customer' && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Ticket className="w-4 h-4 text-[#2874F0]" />
                  <h2 className="font-display text-base font-bold text-slate-950">
                    My Coupons ({myUnusedCoupons.length} Available)
                  </h2>
                </div>
                <div className="inline-flex p-0.5 rounded-lg bg-slate-100 text-xs">
                  <button
                    type="button"
                    onClick={() => setCouponTab('available')}
                    className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                      couponTab === 'available'
                        ? 'bg-white text-[#2874F0] shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Available ({myUnusedCoupons.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCouponTab('history')}
                    className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                      couponTab === 'history'
                        ? 'bg-white text-[#2874F0] shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Used / Expired ({historyCoupons.length})
                  </button>
                </div>
              </div>

              {(couponTab === 'available' ? myUnusedCoupons : historyCoupons).length === 0 ? (
                <div className="p-4 rounded-xl border border-dashed border-slate-200 text-center space-y-2">
                  <p className="text-xs text-slate-500">
                    {couponTab === 'available'
                      ? 'No unused coupons right now. Spin the Lucky Wheel daily to win instant coupon codes!'
                      : 'No used or expired coupons yet.'}
                  </p>
                  {couponTab === 'available' && luckyWheelSettings.enabled && (
                    <button
                      type="button"
                      onClick={() => onNavigate('wheel')}
                      className="min-h-[36px] px-4 rounded-lg bg-amber-500 text-white text-xs font-semibold hover:bg-amber-600 cursor-pointer"
                    >
                      Spin &amp; Win Now
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(couponTab === 'available' ? myUnusedCoupons : historyCoupons).map((c) => {
                    const isAvail = c.status === 'UNUSED';
                    return (
                      <div
                        key={c.id}
                        className={`p-3.5 rounded-xl border space-y-2 ${
                          isAvail
                            ? 'border-blue-200 bg-[#EFF6FF]/40'
                            : 'border-slate-200 bg-slate-50 opacity-75'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-slate-950">{c.title}</p>
                            <p className="text-[11px] text-slate-600 mt-0.5">
                              {c.discountType === 'fixed'
                                ? `Flat ${formatINR(c.discountValue)} OFF`
                                : `${c.discountValue}% OFF`}
                              {c.maxDiscountAmount
                                ? ` (up to ${formatINR(c.maxDiscountAmount)})`
                                : ''}
                              {c.minOrderAmount > 0
                                ? ` · Min order ${formatINR(c.minOrderAmount)}`
                                : ' · No min order'}
                            </p>
                          </div>
                          <span
                            className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded uppercase ${
                              c.status === 'UNUSED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : c.status === 'USED'
                                  ? 'bg-slate-200 text-slate-700'
                                  : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {c.status}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="font-mono text-xs font-bold tracking-wider px-2.5 py-1 rounded bg-white border border-slate-300 text-slate-900">
                            {c.code}
                          </span>

                          {isAvail ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleCopyCoupon(c.code)}
                                className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 hover:border-[#2874F0] cursor-pointer"
                              >
                                {copiedCouponCode === c.code ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-600" />
                                    <span>Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => onNavigate(cartCount > 0 ? 'checkout' : 'shop')}
                                className="min-h-[32px] px-2.5 rounded-lg bg-[#2874F0] text-white text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-[#1E5FCC] cursor-pointer"
                              >
                                <ShoppingBag className="w-3 h-3" />
                                <span>{cartCount > 0 ? 'Apply' : 'Shop'}</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-500">
                              {c.usedOrderId
                                ? `Used on ${c.usedOrderId}`
                                : `Exp ${formatDateIN(c.expiresAt)}`}
                            </span>
                          )}
                        </div>
                        {isAvail && (
                          <p className="text-[10px] text-slate-500">
                            Single-use · Valid until {formatDateIN(c.expiresAt)}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Bonus Wallet Section for Customer Accounts */}
          {currentUser.role === 'customer' && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] flex items-center justify-center shrink-0">
                    <Wallet className="w-5 h-5 text-[#2874F0]" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-950">
                      Bonus Wallet
                    </h2>
                    <p className="text-xs text-slate-500">
                      Your Code:{' '}
                      <span className="font-mono font-bold text-slate-800">
                        {currentUser.referralCode || 'NIMO'}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('refer')}
                    className="min-h-[38px] px-3.5 rounded-lg bg-[#2874F0] text-white text-xs font-semibold hover:bg-[#1E5FCC] cursor-pointer"
                  >
                    Share &amp; Earn
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate(cartCount > 0 ? 'checkout' : 'shop')}
                    className="min-h-[38px] px-3.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 hover:border-[#2874F0] hover:text-[#2874F0] cursor-pointer"
                  >
                    Use at Checkout
                  </button>
                </div>
              </div>

              {currentUser.referralSuspended && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  Your referral &amp; bonus wallet is currently suspended by Admin
                  {currentUser.referralSuspensionReason
                    ? `: ${currentUser.referralSuspensionReason}`
                    : '.'}
                </div>
              )}

              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl border border-blue-200 bg-[#EFF6FF]/60">
                  <p className="text-[11px] font-semibold text-slate-500">
                    Available Balance
                  </p>
                  <p className="font-display text-lg sm:text-xl font-bold text-[#1D4ED8] tabular-nums mt-0.5">
                    {formatINR(currentUser.bonusBalance ?? 0)}
                  </p>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70">
                  <p className="text-[11px] font-semibold text-slate-500">Total Earned</p>
                  <p className="font-display text-lg sm:text-xl font-bold text-slate-950 tabular-nums mt-0.5">
                    {formatINR(currentUser.totalBonusEarned ?? 0)}
                  </p>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70">
                  <p className="text-[11px] font-semibold text-slate-500">
                    Successful Referrals
                  </p>
                  <p className="font-display text-lg sm:text-xl font-bold text-emerald-700 tabular-nums mt-0.5">
                    {myReferrals.filter((r) => r.status === 'Reward Credited').length}
                  </p>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                    <History className="w-3.5 h-3.5 text-[#2874F0]" />
                    <span>Bonus History ({myBonusTransactions.length})</span>
                  </span>
                  {myBonusTransactions.length > 4 && (
                    <button
                      type="button"
                      onClick={() => setShowAllBonusHistory((prev) => !prev)}
                      className="text-xs font-semibold text-[#2874F0] hover:underline cursor-pointer"
                    >
                      {showAllBonusHistory ? 'Show Less' : 'View All'}
                    </button>
                  )}
                </div>

                {myBonusTransactions.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No bonus credits yet. Spin the Lucky Wheel or share your referral link to earn!
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {(showAllBonusHistory
                      ? myBonusTransactions
                      : myBonusTransactions.slice(0, 4)
                    ).map((tx) => (
                      <div
                        key={tx.id}
                        className="py-2.5 flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900">{tx.type}</p>
                          <p className="text-slate-600 mt-0.5">{tx.note}</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {formatDateIN(tx.createdAt)} · Balance: {formatINR(tx.balanceAfter)}
                          </p>
                        </div>
                        <span
                          className={`font-bold tabular-nums shrink-0 ${
                            tx.direction === 'credit' ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {tx.direction === 'credit' ? '+' : '-'}
                          {formatINR(tx.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Saved Wishlist Quick Section */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Heart className="w-4 h-4 text-rose-500 fill-rose-500" />
                <h2 className="font-display text-base font-bold text-slate-950">
                  My Wishlist ({wishlistedProducts.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('wishlist')}
                className="text-xs font-semibold text-[#2874F0] hover:underline cursor-pointer"
              >
                Open Wishlist Page
              </button>
            </div>

            {wishlistedProducts.length === 0 ? (
              <p className="text-xs text-slate-500">
                Tap the heart icon on any product to save items here for later.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {wishlistedProducts.slice(0, 4).map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectProduct && onSelectProduct(item)}
                      className="w-14 h-12 rounded-lg overflow-hidden bg-white border border-slate-200 shrink-0 cursor-pointer"
                    >
                      <ProductMedia
                        imageUrl={item.imageUrl}
                        alt={item.name}
                        category={item.category}
                      />
                    </button>
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onSelectProduct && onSelectProduct(item)}
                        className="text-xs sm:text-sm font-semibold text-slate-950 hover:text-[#2874F0] truncate block w-full text-left cursor-pointer"
                      >
                        {item.name}
                      </button>
                      <p className="text-xs font-bold text-slate-900 tabular-nums mt-0.5">
                        {formatINR(item.price)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleWishlist(item.id)}
                      aria-label={`Remove ${item.name} from wishlist`}
                      className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Unauthenticated Customer Login / Registration (Gmail or Mobile + Password)
  return (
    <div className="bg-[#F1F3F6] min-h-screen pb-12">
      <div className="max-w-md mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
        <div className="border border-slate-200 rounded-xl p-6 bg-white shadow-xs space-y-5">
          <div className="flex items-center justify-between">
            <NimoLogo />
            <span className="text-[11px] font-semibold text-[#1D4ED8] bg-[#EFF6FF] px-2.5 py-1 rounded-full">
              Customer Account
            </span>
          </div>

          {pendingAuthRedirect === 'checkout' && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
              Sign in or create your customer account to continue to Goalpara checkout and track your order.
            </div>
          )}

          <div>
            <h1 className="font-display text-2xl font-bold text-slate-950">
              {authTab === 'login' ? 'Customer Sign In' : 'Create Customer Account'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              {authTab === 'login'
                ? 'Sign in with your registered Gmail address or 10-digit mobile number and password.'
                : 'Register using either a valid 10-digit mobile number or your Gmail address.'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setAuthTab('login');
                setError(null);
              }}
              className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                authTab === 'login'
                  ? 'bg-white text-[#2874F0] shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthTab('register');
                setError(null);
              }}
              className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                authTab === 'register'
                  ? 'bg-white text-[#2874F0] shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              Create Account
            </button>
          </div>

          {authTab === 'login' ? (
            <form onSubmit={handleCustomerLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Gmail Address or Mobile Number *
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                  <input
                    type="text"
                    required
                    value={loginIdentifier}
                    onChange={(e) => {
                      setLoginIdentifier(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="you@gmail.com or 9876543210"
                    autoComplete="username"
                    className="w-full min-h-[44px] pl-9 pr-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                  <input
                    type={showLoginPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={loginPassword}
                    onChange={(e) => {
                      setLoginPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    className="w-full min-h-[44px] pl-9 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((v) => !v)}
                    aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-2.5 p-1.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showLoginPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <p
                  role="alert"
                  className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="min-h-[48px] w-full rounded-xl bg-[#2874F0] text-white text-sm font-semibold hover:bg-[#1E5FCC] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {busy ? 'Signing In...' : 'Sign In to NIMO'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleCustomerRegister} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Register Using
                </label>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setRegisterMethod('mobile');
                      setError(null);
                    }}
                    className={`min-h-[36px] rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      registerMethod === 'mobile'
                        ? 'bg-white text-[#2874F0] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Mobile Number</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRegisterMethod('email');
                      setError(null);
                    }}
                    className={`min-h-[36px] rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      registerMethod === 'email'
                        ? 'bg-white text-[#2874F0] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Gmail / Email</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => {
                    setRegName(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Enter your full name"
                  autoComplete="name"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                />
              </div>

              {registerMethod === 'mobile' ? (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Mobile Number *
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                      <input
                        type="tel"
                        required
                        maxLength={20}
                        value={regMobile}
                        onChange={(e) => {
                          setRegMobile(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder="9876543210 or +91 98765-43210"
                        autoComplete="tel"
                        className="w-full min-h-[44px] pl-9 pr-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      One customer account per 10-digit mobile number.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Gmail / Email (Optional)
                    </label>
                    <input
                      type="email"
                      value={regEmail}
                      onChange={(e) => {
                        setRegEmail(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="you@gmail.com"
                      autoComplete="email"
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Gmail / Email Address *
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                      <input
                        type="email"
                        required
                        value={regEmail}
                        onChange={(e) => {
                          setRegEmail(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder="you@gmail.com"
                        autoComplete="email"
                        className="w-full min-h-[44px] pl-9 pr-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Mobile Number (Optional)
                    </label>
                    <input
                      type="tel"
                      maxLength={20}
                      value={regMobile}
                      onChange={(e) => {
                        setRegMobile(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="9876543210 (optional)"
                      autoComplete="tel"
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Create Password *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                  <input
                    type={showRegPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    maxLength={128}
                    value={regPassword}
                    onChange={(e) => {
                      setRegPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Minimum 6 characters"
                    autoComplete="new-password"
                    className="w-full min-h-[44px] pl-9 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPassword((v) => !v)}
                    aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-2.5 p-1.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showRegPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Confirm Password *
                </label>
                <input
                  type={showRegPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  maxLength={128}
                  value={regConfirmPassword}
                  onChange={(e) => {
                    setRegConfirmPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                />
              </div>

              <div className="space-y-1.5">
                {(pendingReferralCode || referralCheckState?.valid) && (
                  <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                    <p className="font-bold">You joined through a referral!</p>
                    <p>
                      Code{' '}
                      <span className="font-mono font-bold">
                        {referralCheckState?.checkedCode || pendingReferralCode}
                      </span>
                      {referralCheckState?.referrerName
                        ? ` (${referralCheckState.referrerName})`
                        : ''}{' '}
                      linked to your signup.
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-slate-700">
                    Referral Code (Optional)
                  </label>
                  {(referralCodeInput || pendingReferralCode) && (
                    <button
                      type="button"
                      onClick={() => {
                        setReferralCodeInput('');
                        setPendingReferralCode('');
                      }}
                      className="text-[11px] font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={referralCodeInput}
                  onChange={(e) =>
                    setReferralCodeInput(
                      e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
                    )
                  }
                  placeholder="e.g. NIMOABC1234"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                />
                {referralCheckState && !referralCheckState.valid && (
                  <p className="text-[11px] text-red-600">{referralCheckState.reason}</p>
                )}
              </div>

              {error && (
                <p
                  role="alert"
                  className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="min-h-[48px] w-full rounded-xl bg-[#2874F0] text-white text-sm font-semibold hover:bg-[#1E5FCC] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {busy ? 'Creating Account...' : 'Create Customer Account'}
              </button>
            </form>
          )}

          {/* Delivery Partner Portal (Preserved for Riders) */}
          <div className="pt-4 border-t border-slate-200 space-y-2.5">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Delivery Partner Portal
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() =>
                  onOpenDeliveryPortal ? onOpenDeliveryPortal('login') : onNavigate('delivery')
                }
                className="min-h-[44px] px-3 rounded-xl border border-[#2874F0] bg-[#EFF6FF] text-xs sm:text-sm font-semibold text-[#1D4ED8] inline-flex items-center justify-center gap-1.5 hover:bg-[#2874F0] hover:text-white transition-colors cursor-pointer"
              >
                <Truck className="w-4 h-4 shrink-0" />
                <span>Delivery Boy Login</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenDeliveryPortal
                    ? onOpenDeliveryPortal('register')
                    : onNavigate('delivery')
                }
                className="min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-900 inline-flex items-center justify-center gap-1.5 hover:border-[#2874F0] hover:text-[#2874F0] transition-colors cursor-pointer"
              >
                <span>Join as Delivery Boy</span>
              </button>
            </div>
          </div>
        </div>

        {/* Customer Quick Links (Zero Admin Links) */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('wheel')}
            className="col-span-2 min-h-[48px] px-3 py-3 rounded-xl border border-amber-200 bg-amber-50 text-xs sm:text-sm font-semibold text-amber-900 inline-flex items-center justify-center gap-2 hover:bg-amber-100 transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4 shrink-0 text-amber-600" />
            <span>Spin &amp; Win Daily Rewards (Lucky Wheel)</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('refer')}
            className="col-span-2 min-h-[48px] px-3 py-3 rounded-xl border border-blue-200 bg-[#EFF6FF] text-xs sm:text-sm font-semibold text-[#1D4ED8] inline-flex items-center justify-center gap-2 hover:bg-[#2874F0] hover:text-white transition-colors cursor-pointer"
          >
            <Gift className="w-4 h-4 shrink-0" />
            <span>
              Refer &amp; Earn ({formatINR(referralSettings.referrerBonusAmount)} Bonus)
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('card')}
            className="min-h-[48px] px-3 py-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-900 inline-flex items-center justify-center gap-1.5 hover:border-[#2874F0] hover:text-[#2874F0] cursor-pointer"
          >
            <CreditCard className="w-4 h-4 shrink-0 text-[#2874F0]" />
            <span>Offer Card</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('support')}
            className="min-h-[48px] px-3 py-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-900 inline-flex items-center justify-center gap-1.5 hover:border-[#2874F0] hover:text-[#2874F0] cursor-pointer"
          >
            <HelpCircle className="w-4 h-4 shrink-0 text-[#2874F0]" />
            <span>Support</span>
          </button>
        </div>
      </div>
    </div>
  );
}
