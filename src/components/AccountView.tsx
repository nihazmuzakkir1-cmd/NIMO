import {
  Check,
  CreditCard,
  Edit3,
  Gift,
  Heart,
  HelpCircle,
  History,
  LogOut,
  MapPin,
  Package,
  Shield,
  Sparkles,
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
} from '../utils/format';
import { ProductMedia } from './ProductMedia';

interface AccountViewProps {
  initialMode?: 'login' | 'register';
  onNavigate: (view: AppView) => void;
  onSelectProduct?: (product: Product) => void;
  onOpenDeliveryPortal?: (mode?: 'login' | 'register') => void;
}

export function AccountView({
  initialMode = 'login',
  onNavigate,
  onSelectProduct,
  onOpenDeliveryPortal,
}: AccountViewProps) {
  const {
    currentUser,
    isAdmin,
    isDeliveryBoy,
    currentDeliveryBoy,
    unreadDeliveryNotificationsCount,
    customerOrders,
    activeMemberCard,
    products,
    wishlistIds,
    referralSettings,
    myReferrals,
    myReferralSourceRecord,
    myBonusTransactions,
    pendingReferralCode,
    setPendingReferralCode,
    validateReferralCode,
    toggleWishlist,
    loginAccount,
    registerCustomer,
    updateCustomerProfile,
    saveCustomerAddress,
    setDeliveryLocation,
    logout,
  } = useStore();

  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [referralCodeInput, setReferralCodeInput] = useState(
    () => pendingReferralCode || ''
  );
  const [justJoinedViaReferral, setJustJoinedViaReferral] = useState<{
    referrerName?: string;
  } | null>(null);
  const [showAllBonusHistory, setShowAllBonusHistory] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (pendingReferralCode) {
      setReferralCodeInput((prev) => prev || pendingReferralCode);
    }
  }, [pendingReferralCode]);

  const referralCodeCheck = useMemo(() => {
    const clean = referralCodeInput.trim();
    if (!clean) return null;
    return validateReferralCode(clean);
  }, [referralCodeInput, validateReferralCode]);

  // My Profile Edit State
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileName, setProfileName] = useState(currentUser?.name || '');
  const [profilePhone, setProfilePhone] = useState(currentUser?.phone || '');
  const [profileAddressLine, setProfileAddressLine] = useState(
    currentUser?.savedAddress?.addressLine || ''
  );
  const [profileState, setProfileState] = useState('Assam');
  const [profileDistrict, setProfileDistrict] = useState(
    currentUser?.savedAddress?.district || 'Goalpara'
  );
  const [profilePinCode, setProfilePinCode] = useState(
    currentUser?.savedAddress?.pinCode || ''
  );
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  const wishlistedProducts = useMemo(
    () => products.filter((p) => wishlistIds.includes(p.id)),
    [products, wishlistIds]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'login') {
        const res = await loginAccount(email, password);
        if (!res.ok) setError(res.error || 'Login failed.');
      } else {
        const res = await registerCustomer({
          name,
          email,
          phone,
          password,
          referralCode: referralCodeInput.trim() || undefined,
        });
        if (!res.ok) {
          setError(res.error || 'Registration failed.');
        } else if (res.joinedViaReferral) {
          setJustJoinedViaReferral({ referrerName: res.referrerName });
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    const res = updateCustomerProfile({ name: profileName, phone: profilePhone });
    if (!res.ok) {
      setProfileMsg({ ok: false, text: res.error || 'Could not update profile.' });
      return;
    }
    if (profileAddressLine.trim() || profilePinCode.trim()) {
      const addrCheck = isGoalparaDistrictAddress(
        profileState,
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
      saveCustomerAddress({
        fullName: profileName.trim(),
        mobile: profilePhone.trim(),
        addressLine: profileAddressLine.trim(),
        state: 'Assam',
        district: profileDistrict.trim() || 'Goalpara',
        pinCode: profilePinCode.trim(),
      });
      setDeliveryLocation(profilePinCode.trim() || profileDistrict.trim() || 'Takimari');
    }
    setProfileMsg({ ok: true, text: 'Profile and default delivery address saved.' });
    setEditingProfile(false);
  };

  if (currentUser) {

    return (
      <div className="bg-[#F1F3F6] min-h-screen pb-10">
        <div className="max-w-3xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-5">
          {/* Account Header Card */}
          <div className="border border-slate-200 rounded-xl p-5 sm:p-6 bg-white flex flex-wrap items-start justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#2874F0]">
                <UserCheck className="w-4 h-4 shrink-0" />
                <span>
                  {isAdmin
                    ? 'Store Administrator'
                    : isDeliveryBoy
                      ? `Delivery Boy · ${currentDeliveryBoy?.deliveryBoyId || ''}`
                      : 'My Profile · Customer Account'}
                </span>
              </div>
              <h1 className="mt-1.5 font-display text-2xl font-bold text-slate-950">
                {currentUser.name}
              </h1>
              <p className="text-sm text-slate-600">{currentUser.email}</p>
              {currentUser.phone && (
                <p className="text-xs font-mono text-slate-500 mt-0.5">
                  +91 {currentUser.phone}
                </p>
              )}
              {currentUser.savedAddress?.addressLine && (
                <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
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
              <button
                type="button"
                onClick={() => {
                  setProfileName(currentUser.name);
                  setProfilePhone(currentUser.phone || '');
                  setProfileAddressLine(currentUser.savedAddress?.addressLine || '');
                  setProfileState(currentUser.savedAddress?.state || 'Assam');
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

              <button
                type="button"
                onClick={logout}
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
                        )}+ (${referralSettings.qualifyingTrigger}) to trigger the referral reward${
                          referralSettings.refereeBonusAmount > 0
                            ? ` and receive your ${formatINR(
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
                Edit My Profile &amp; Default Address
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
                    Mobile Number (+91)
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={profilePhone}
                    onChange={(e) =>
                      setProfilePhone(e.target.value.replace(/[^\d]/g, '').slice(0, 10))
                    }
                    className="w-full min-h-[42px] px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                  />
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
                    State (Delivery Area)
                  </label>
                  <select
                    value={profileState}
                    onChange={(e) => setProfileState(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-slate-50 focus:outline-none focus:border-[#2874F0]"
                  >
                    <option value="Assam">Assam</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Goalpara District / Locality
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
                  className="min-h-[42px] px-5 rounded-lg bg-[#2874F0] text-white text-xs sm:text-sm font-semibold hover:bg-[#1E5FCC] cursor-pointer"
                >
                  Save Profile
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

          {/* Account Actions Grid: My Orders, Track Order, Customer Support, Member Card, Delivery, Admin */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                {unreadDeliveryNotificationsCount > 0 && (
                  <span className="font-mono text-xs font-bold bg-white text-[#2874F0] px-2 py-0.5 rounded">
                    {unreadDeliveryNotificationsCount} New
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
                <p className="text-sm font-semibold text-slate-950">My Orders</p>
                <p className="text-xs text-slate-500 tabular-nums">
                  {customerOrders.length} order{customerOrders.length === 1 ? '' : 's'} placed
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="min-h-[64px] p-4 rounded-xl border border-slate-200 bg-white hover:border-[#2874F0] text-left flex items-center gap-3.5 transition-colors cursor-pointer"
            >
              <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] flex items-center justify-center shrink-0">
                <Truck className="w-5 h-5 text-[#2874F0]" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-950">Track Order</p>
                <p className="text-xs text-slate-500">
                  Live shipment progress &amp; Delivery Boy status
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
              onClick={() => onNavigate('card')}
              className="min-h-[64px] p-4 rounded-xl border border-slate-200 bg-white hover:border-[#2874F0] text-left flex items-center gap-3.5 transition-colors cursor-pointer"
            >
              <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] flex items-center justify-center shrink-0">
                <CreditCard className="w-5 h-5 text-[#2874F0]" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-950">
                  {activeMemberCard ? 'My 10% Member Card' : 'Offer Card (₹151)'}
                </p>
                <p className="text-xs text-slate-500">
                  {activeMemberCard
                    ? `Active (${activeMemberCard.memberId})`
                    : '10% off every order for 1 year'}
                </p>
              </div>
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="sm:col-span-2 min-h-[64px] p-4 rounded-xl border border-slate-200 bg-white hover:border-[#2874F0] text-left flex items-center gap-3.5 transition-colors cursor-pointer"
              >
                <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] flex items-center justify-center shrink-0">
                  <Shield className="w-5 h-5 text-[#2874F0]" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-950">
                    Store Admin Portal
                  </p>
                  <p className="text-xs text-slate-500">
                    Manage catalogue, delivery boys, member cards, referrals, live sell, orders &amp; UPI
                  </p>
                </div>
              </button>
            )}
          </div>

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
                    onClick={() => onNavigate('shop')}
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
                  <p className="text-[11px] font-semibold text-slate-500">
                    Total Earned
                  </p>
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

              <p className="text-[11px] text-slate-500">
                Use up to {referralSettings.maxBonusUsagePercentPerOrder}% of your order total
                at checkout
                {referralSettings.minOrderToRedeemBonus > 0
                  ? ` on orders of ${formatINR(referralSettings.minOrderToRedeemBonus)}+`
                  : ''}
                .
              </p>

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
                    No bonus credits or redemptions yet. Share your referral link to earn{' '}
                    {formatINR(referralSettings.referrerBonusAmount)} when your friend
                    completes their first eligible order.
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
                            {formatDateIN(tx.createdAt)} · Balance:{' '}
                            {formatINR(tx.balanceAfter)}
                          </p>
                        </div>
                        <span
                          className={`font-bold tabular-nums shrink-0 ${
                            tx.direction === 'credit'
                              ? 'text-emerald-700'
                              : 'text-rose-700'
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

          {/* Saved Wishlist */}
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
                onClick={() => onNavigate('shop')}
                className="text-xs font-semibold text-[#2874F0] hover:underline cursor-pointer"
              >
                Explore Shop
              </button>
            </div>

            {wishlistedProducts.length === 0 ? (
              <p className="text-xs text-slate-500">
                Tap the heart icon on any product to save items here for later.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {wishlistedProducts.map((item) => (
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

  return (
    <div className="bg-[#F1F3F6] min-h-screen pb-10">
      <div className="max-w-md mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
        <div className="border border-slate-200 rounded-xl p-6 bg-white shadow-xs space-y-5">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-950">
              {mode === 'login' ? 'Sign In to Nimo' : 'Create Customer Account'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Manage My Profile, save your Goalpara district delivery address, and track orders anytime.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`min-h-[40px] rounded-md text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-white text-[#2874F0] shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`min-h-[40px] rounded-md text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                mode === 'register'
                  ? 'bg-white text-[#2874F0] shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Mobile Number (+91)
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={phone}
                    onChange={(e) =>
                      setPhone(e.target.value.replace(/[^\d]/g, '').slice(0, 10))
                    }
                    placeholder="10-digit mobile number"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Email Address *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
              />
            </div>

              <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Password *
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
              />
            </div>

            {mode === 'register' && (
              <div className="space-y-2">
                {(pendingReferralCode || referralCodeCheck?.valid) && (
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-0.5">
                    <p className="font-bold">You joined through a referral!</p>
                    <p>
                      Code{' '}
                      <span className="font-mono font-semibold">
                        {referralCodeCheck?.code || pendingReferralCode}
                      </span>
                      {referralCodeCheck?.referrerName
                        ? ` (${referralCodeCheck.referrerName})`
                        : ''}{' '}
                      will be linked to your new account. Bonus rewards unlock after your
                      first eligible order.
                    </p>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      Referral Code (Optional)
                    </label>
                    {(referralCodeInput || pendingReferralCode) && (
                      <button
                        type="button"
                        onClick={() => {
                          setReferralCodeInput('');
                          setPendingReferralCode(null);
                        }}
                        className="text-[11px] font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                      >
                        Clear Code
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
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                  />
                  {referralCodeCheck && !referralCodeCheck.valid && (
                    <p className="text-[11px] text-red-600 mt-1">
                      {referralCodeCheck.error}
                    </p>
                  )}
                </div>
              </div>
            )}

            {error && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="min-h-[48px] w-full rounded-xl bg-[#2874F0] text-white text-sm font-semibold hover:bg-[#1E5FCC] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {busy ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          {/* Separate Delivery Boy Option on Login Screen */}
          <div className="pt-4 border-t border-slate-200 space-y-2.5">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Delivery Partner Portal
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() =>
                  onOpenDeliveryPortal
                    ? onOpenDeliveryPortal('login')
                    : onNavigate('delivery')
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

        {/* Quick Links: Refer & Earn, My Orders, Offer Card, Support & Admin Portal */}
        <div className="grid grid-cols-2 gap-2.5">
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
            onClick={() => onNavigate('orders')}
            className="min-h-[48px] px-3 py-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-900 inline-flex items-center justify-center gap-1.5 hover:border-[#2874F0] hover:text-[#2874F0] cursor-pointer"
          >
            <Package className="w-4 h-4 shrink-0 text-[#2874F0]" />
            <span>My Orders &amp; Track</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('card')}
            className="min-h-[48px] px-3 py-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-900 inline-flex items-center justify-center gap-1.5 hover:border-[#2874F0] hover:text-[#2874F0] cursor-pointer"
          >
            <CreditCard className="w-4 h-4 shrink-0 text-[#2874F0]" />
            <span>{activeMemberCard ? 'My Card' : 'Offer Card'}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('support')}
            className="min-h-[48px] px-3 py-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-900 inline-flex items-center justify-center gap-1.5 hover:border-[#2874F0] hover:text-[#2874F0] cursor-pointer"
          >
            <HelpCircle className="w-4 h-4 shrink-0 text-[#2874F0]" />
            <span>Customer Support</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className="min-h-[48px] px-3 py-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-900 inline-flex items-center justify-center gap-1.5 hover:border-[#2874F0] hover:text-[#2874F0] cursor-pointer"
          >
            <Shield className="w-4 h-4 shrink-0 text-[#2874F0]" />
            <span>Admin Portal</span>
          </button>
        </div>
      </div>
    </div>
  );
}
