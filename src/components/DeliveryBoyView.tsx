import {
  ArrowLeft,
  Bell,
  Camera,
  CheckCircle2,
  Clock,
  Copy,
  History,
  IndianRupee,
  Lock,
  LogOut,
  MapPin,
  Package,
  Phone,
  ShieldAlert,
  ShieldCheck,
  Truck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useStore } from '../context/StoreContext';
import { DeliveryAssignmentStatus, Order } from '../types/store';
import { uploadDeliveryPhotoFile } from '../utils/api';
import { formatDateIN, formatINR, isSafeImageSource, isValidEmailAddress, isValidIndianMobile } from '../utils/format';

type PortalTab = 'dashboard' | 'details' | 'history';
type AuthMode = 'login' | 'register';

interface DeliveryBoyViewProps {
  initialAuthMode?: AuthMode;
  onOpenCustomerLogin: () => void;
}

const ACTIVE_ASSIGNMENT_STATUSES: DeliveryAssignmentStatus[] = [
  'Assigned',
  'Accepted',
  'Picked Up',
  'Out for Delivery',
];

const HISTORY_ASSIGNMENT_STATUSES: DeliveryAssignmentStatus[] = [
  'Delivered',
  'Failed',
  'Rejected',
];

const RIDER_PROGRESS_OPTIONS: Extract<
  DeliveryAssignmentStatus,
  'Accepted' | 'Picked Up' | 'Out for Delivery' | 'Delivered' | 'Failed'
>[] = ['Accepted', 'Picked Up', 'Out for Delivery', 'Delivered', 'Failed'];

export function DeliveryBoyView({
  initialAuthMode = 'login',
  onOpenCustomerLogin,
}: DeliveryBoyViewProps) {
  const {
    currentUser,
    currentDeliveryBoy,
    deliveryAssignedOrders,
    unreadDeliveryAssignmentCount,
    registerDeliveryBoy,
    loginDeliveryBoy,
    logout,
    respondToDeliveryAssignment,
    updateDeliveryStatusByRider,
    markDeliveryNotificationsRead,
  } = useStore();

  const isDeliveryBoy = currentUser?.role === 'delivery';

  const [authMode, setAuthMode] = useState<AuthMode>(initialAuthMode);
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [pendingRegistrationInfo, setPendingRegistrationInfo] = useState<{
    deliveryBoyId?: string;
    message?: string;
  } | null>(null);

  // Registration form fields
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [profilePhotoUrl, setProfilePhotoUrl] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [address, setAddress] = useState('');
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [drivingLicenceNumber, setDrivingLicenceNumber] = useState('');

  // Dashboard navigation & order interaction states
  const [portalTab, setPortalTab] = useState<PortalTab>('dashboard');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [rejectingOrderId, setRejectingOrderId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [failingOrderId, setFailingOrderId] = useState<string | null>(null);
  const [failureReason, setFailureReason] = useState('');

  const activeOrders = useMemo(
    () =>
      deliveryAssignedOrders.filter(
        (o) =>
          o.status !== 'Cancelled' &&
          ACTIVE_ASSIGNMENT_STATUSES.includes(o.deliveryStatus || 'Assigned')
      ),
    [deliveryAssignedOrders]
  );

  const historyOrders = useMemo(
    () =>
      deliveryAssignedOrders.filter(
        (o) =>
          o.status === 'Delivered' ||
          HISTORY_ASSIGNMENT_STATUSES.includes(o.deliveryStatus || 'Assigned')
      ),
    [deliveryAssignedOrders]
  );

  const earningsSummary = useMemo(() => {
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(now.getDate()).padStart(2, '0')}`;
    const monthKey = todayKey.slice(0, 7);

    let daily = 0;
    let monthly = 0;
    let total = 0;
    let deliveredCount = 0;

    for (const order of deliveryAssignedOrders) {
      if (order.deliveryStatus !== 'Delivered' && order.status !== 'Delivered') continue;
      deliveredCount += 1;
      const fee = order.deliveryFee ?? currentDeliveryBoy?.perDeliveryFee ?? 50;
      total += fee;

      const stamp = new Date(order.deliveryCompletedAt || order.updatedAt);
      if (!Number.isNaN(stamp.getTime())) {
        const orderDay = `${stamp.getFullYear()}-${String(stamp.getMonth() + 1).padStart(
          2,
          '0'
        )}-${String(stamp.getDate()).padStart(2, '0')}`;
        const orderMonth = orderDay.slice(0, 7);
        if (orderDay === todayKey) daily += fee;
        if (orderMonth === monthKey) monthly += fee;
      }
    }

    return { daily, monthly, total, deliveredCount };
  }, [deliveryAssignedOrders, currentDeliveryBoy]);

  const selectedOrder: Order | null = useMemo(() => {
    if (selectedOrderId) {
      return deliveryAssignedOrders.find((o) => o.id === selectedOrderId) || null;
    }
    return activeOrders[0] || deliveryAssignedOrders[0] || null;
  }, [selectedOrderId, deliveryAssignedOrders, activeOrders]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAuthError(null);
    setUploadingPhoto(true);
    try {
      const uploaded = await uploadDeliveryPhotoFile(file);
      if (!uploaded.ok || !uploaded.url) {
        setAuthError(uploaded.error || 'Could not upload profile photo. Try JPG or PNG.');
        return;
      }
      setProfilePhotoUrl(uploaded.url);
    } catch {
      setAuthError('Could not upload profile photo. Try a smaller JPG/PNG image.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await loginDeliveryBoy(loginIdentifier, loginPassword);
      if (!res.ok) {
        setAuthError(res.error || 'Invalid credentials.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setPendingRegistrationInfo(null);

    if (fullName.trim().length < 2) {
      setAuthError('Enter your full name (at least 2 characters).');
      return;
    }
    if (!isValidIndianMobile(mobile)) {
      setAuthError('Enter a valid 10-digit Indian mobile number starting with 6–9.');
      return;
    }
    if (email.trim() && !isValidEmailAddress(email)) {
      setAuthError('Enter a valid Gmail / email address.');
      return;
    }
    if (password.length < 6) {
      setAuthError('Password must be at least 6 characters.');
      return;
    }
    if (address.trim().length < 5) {
      setAuthError('Enter your complete residential address.');
      return;
    }
    if (!/^\d{12}$/.test(aadhaarNumber)) {
      setAuthError('Enter your valid 12-digit Aadhaar number.');
      return;
    }

    setAuthBusy(true);
    try {
      const res = await registerDeliveryBoy({
        fullName: fullName.trim(),
        mobile,
        email: email.trim().toLowerCase() || undefined,
        password,
        profilePhotoUrl: profilePhotoUrl || undefined,
        address: address.trim(),
        aadhaarNumber,
        drivingLicenceNumber: drivingLicenceNumber.trim() || undefined,
      });
      if (!res.ok) {
        setAuthError(res.error || 'Could not complete registration.');
        return;
      }
      setPassword('');
      setAadhaarNumber('');
      setDrivingLicenceNumber('');
      if (res.deliveryBoyId && res.message) {
        setPendingRegistrationInfo({
          deliveryBoyId: res.deliveryBoyId || res.profile?.deliveryBoyId,
          message: res.message,
        });
      }
    } finally {
      setAuthBusy(false);
    }
  };

  if (currentUser && !isDeliveryBoy) {
    return (
      <div className="max-w-md mx-auto px-4 sm:px-6 py-10">
        <div className="border border-zinc-200 rounded-2xl p-6 bg-white space-y-4">
          <div className="flex items-center gap-2.5 text-zinc-950">
            <Truck className="w-5 h-5" />
            <h1 className="font-display text-2xl font-bold">Delivery Boy Portal</h1>
          </div>
          <p className="text-sm text-zinc-600 leading-relaxed">
            You are currently signed in as <strong>{currentUser.name}</strong> ({currentUser.role}). Sign out to sign in or register as a Nimo Delivery Boy.
          </p>
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => logout()}
              className="min-h-[46px] w-full rounded-xl bg-zinc-950 text-white text-sm font-semibold hover:bg-zinc-800 cursor-pointer"
            >
              Sign Out &amp; Switch to Delivery Boy
            </button>
            <button
              type="button"
              onClick={onOpenCustomerLogin}
              className="min-h-[44px] w-full rounded-xl border border-zinc-300 text-xs sm:text-sm font-medium text-zinc-800 hover:border-zinc-950 cursor-pointer"
            >
              Back to Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!currentUser || !currentDeliveryBoy) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="border border-zinc-200 rounded-2xl p-5 sm:p-7 bg-white space-y-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-zinc-500">
                Nimo Delivery Partner
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-950 mt-1">
                {authMode === 'login' ? 'Delivery Boy Sign In' : 'Delivery Boy Registration'}
              </h1>
              <p className="text-xs sm:text-sm text-zinc-500 mt-1">
                {authMode === 'login'
                  ? 'Sign in with your Mobile Number, Delivery Boy ID, or Email.'
                  : 'Register with your verified details. New accounts require Admin approval before receiving orders.'}
              </p>
            </div>
            <Truck className="w-6 h-6 text-zinc-950 shrink-0 mt-1" />
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 bg-stone-100 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setAuthError(null);
              }}
              className={`min-h-[42px] rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                authMode === 'login'
                  ? 'bg-white text-zinc-950 shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              Delivery Boy Login
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setAuthError(null);
              }}
              className={`min-h-[42px] rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                authMode === 'register'
                  ? 'bg-white text-zinc-950 shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              New Registration
            </button>
          </div>

          {pendingRegistrationInfo && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Registration Submitted — Pending Admin Approval</span>
              </div>
              <p className="leading-relaxed">
                {pendingRegistrationInfo.message}
                {pendingRegistrationInfo.deliveryBoyId && (
                  <>
                    {' '}
                    Your Delivery Boy ID:{' '}
                    <span className="font-mono font-bold text-zinc-950">
                      {pendingRegistrationInfo.deliveryBoyId}
                    </span>
                    .
                  </>
                )}{' '}
                You can sign in once an authorized Admin approves your application.
              </p>
            </div>
          )}

          {authMode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Mobile Number, Delivery Boy ID, or Email *
                </label>
                <input
                  type="text"
                  required
                  value={loginIdentifier}
                  onChange={(e) => setLoginIdentifier(e.target.value)}
                  placeholder="9876543210 or NIMO-DB-1042"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Password *
                </label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
              </div>

              {authError && (
                <p
                  role="alert"
                  className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-xl p-3"
                >
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="min-h-[48px] w-full rounded-xl bg-zinc-950 text-white text-sm font-semibold hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
              >
                {authBusy ? 'Signing In...' : 'Sign In to Delivery Dashboard'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="p-4 rounded-xl bg-stone-50 border border-zinc-200 flex items-center gap-4">
                <div className="w-16 h-16 rounded-full bg-white border border-zinc-300 overflow-hidden shrink-0 flex items-center justify-center">
                  {profilePhotoUrl && isSafeImageSource(profilePhotoUrl) ? (
                    <img
                      src={profilePhotoUrl}
                      alt="Delivery Boy profile preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Camera className="w-6 h-6 text-zinc-400" />
                  )}
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <p className="text-xs font-semibold text-zinc-900">Profile Photo *</p>
                  <label className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-zinc-300 bg-white text-xs font-semibold text-zinc-950 inline-flex items-center gap-1.5 hover:border-zinc-950 cursor-pointer">
                    <Camera className="w-3.5 h-3.5" />
                    <span>
                      {uploadingPhoto
                        ? 'Uploading...'
                        : profilePhotoUrl
                          ? 'Change Photo'
                          : 'Upload Photo'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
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
                    value={mobile}
                    onChange={(e) =>
                      setMobile(e.target.value.replace(/[^\d]/g, '').slice(0, 10))
                    }
                    placeholder="10-digit mobile number"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Email Address (Optional)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="rider@email.com"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Password *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Full Address *
                </label>
                <textarea
                  rows={2}
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="House / Village / Street, District, PIN Code"
                  className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Aadhaar Number (12 Digits) *
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    maxLength={14}
                    value={aadhaarNumber}
                    onChange={(e) =>
                      setAadhaarNumber(e.target.value.replace(/[^\d]/g, '').slice(0, 12))
                    }
                    placeholder="12-digit Aadhaar number"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Driving Licence No. (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={20}
                    value={drivingLicenceNumber}
                    onChange={(e) =>
                      setDrivingLicenceNumber(e.target.value.toUpperCase())
                    }
                    placeholder="Optional DL number"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-stone-50 border border-zinc-200 flex items-start gap-2 text-[11px] text-zinc-600">
                <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-zinc-700" />
                <span>
                  Security notice: Passwords and Aadhaar numbers are salted and hashed on the server. Only masked last 4 digits are displayed.
                </span>
              </div>

              {authError && (
                <p
                  role="alert"
                  className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-xl p-3"
                >
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authBusy || uploadingPhoto}
                className="min-h-[48px] w-full rounded-xl bg-zinc-950 text-white text-sm font-semibold hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
              >
                {authBusy ? 'Creating Delivery Account...' : 'Submit Registration for Approval'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  if (currentDeliveryBoy.approvalStatus !== 'Approved' || !currentDeliveryBoy.isActive) {
    const isPending = currentDeliveryBoy.approvalStatus === 'Pending Approval';
    const isRejected = currentDeliveryBoy.approvalStatus === 'Rejected';

    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="border border-zinc-200 rounded-2xl p-6 bg-white space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              {currentDeliveryBoy.profilePhotoUrl &&
                isSafeImageSource(currentDeliveryBoy.profilePhotoUrl) && (
                  <img
                    src={currentDeliveryBoy.profilePhotoUrl}
                    alt={currentDeliveryBoy.fullName}
                    className="w-14 h-14 rounded-full object-cover border border-zinc-200 shrink-0"
                  />
                )}
              <div>
                <p className="text-xs font-mono font-bold text-zinc-600">
                  ID: {currentDeliveryBoy.deliveryBoyId}
                </p>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-zinc-950">
                  {currentDeliveryBoy.fullName}
                </h1>
                <p className="text-xs text-zinc-500">+91 {currentDeliveryBoy.mobile}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => logout()}
              className="min-h-[40px] px-3.5 rounded-lg border border-zinc-300 text-xs font-semibold text-zinc-800 inline-flex items-center gap-1.5 hover:border-zinc-950 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>

          <div
            className={`p-4 rounded-xl border space-y-1.5 ${
              isRejected
                ? 'bg-red-50 border-red-200 text-red-950'
                : 'bg-amber-50 border-amber-200 text-amber-950'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold text-sm">
              {isRejected ? (
                <XCircle className="w-4 h-4 shrink-0" />
              ) : (
                <Clock className="w-4 h-4 shrink-0" />
              )}
              <span>
                {isPending
                  ? 'Application Status: Pending Admin Approval'
                  : isRejected
                    ? 'Application Status: Rejected'
                    : 'Account Status: Deactivated'}
              </span>
            </div>
            <p className="text-xs leading-relaxed">
              {isPending
                ? `Your unique Delivery Boy ID (${currentDeliveryBoy.deliveryBoyId}) has been generated. Once approved and activated, assigned orders will appear here automatically.`
                : isRejected
                  ? 'Your delivery partner registration was not approved. Please contact Nimo store support.'
                  : 'Your delivery partner account is currently inactive. Only active approved accounts receive delivery assignments.'}
            </p>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-stone-50 border border-zinc-200">
              <dt className="text-zinc-500">Delivery Boy ID</dt>
              <dd className="font-mono font-bold text-zinc-950 mt-0.5">
                {currentDeliveryBoy.deliveryBoyId}
              </dd>
            </div>
            <div className="p-3 rounded-xl bg-stone-50 border border-zinc-200">
              <dt className="text-zinc-500">Aadhaar Verification</dt>
              <dd className="font-mono font-semibold text-zinc-950 mt-0.5">
                {currentDeliveryBoy.aadhaarMasked}
              </dd>
            </div>
            <div className="p-3 rounded-xl bg-stone-50 border border-zinc-200 sm:col-span-2">
              <dt className="text-zinc-500">Registered Address</dt>
              <dd className="font-medium text-zinc-950 mt-0.5">
                {currentDeliveryBoy.address}
              </dd>
            </div>
          </dl>
        </div>
      </div>
    );
  }

  const openOrderDetails = (orderId: string) => {
    setSelectedOrderId(orderId);
    setPortalTab('details');
    setActionFeedback(null);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="border border-zinc-200 rounded-2xl p-5 bg-stone-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          {currentDeliveryBoy.profilePhotoUrl &&
          isSafeImageSource(currentDeliveryBoy.profilePhotoUrl) ? (
            <img
              src={currentDeliveryBoy.profilePhotoUrl}
              alt={currentDeliveryBoy.fullName}
              className="w-14 h-14 rounded-full object-cover border border-zinc-300 shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-full bg-zinc-950 text-white flex items-center justify-center shrink-0">
              <UserCheck className="w-6 h-6" />
            </div>
          )}

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-zinc-950 bg-white border border-zinc-200 px-2 py-0.5 rounded">
                {currentDeliveryBoy.deliveryBoyId}
              </span>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(currentDeliveryBoy.deliveryBoyId);
                    setCopiedId(true);
                    setTimeout(() => setCopiedId(false), 1800);
                  } catch {
                    // Ignore
                  }
                }}
                className="text-[11px] font-medium text-zinc-600 inline-flex items-center gap-1 hover:text-zinc-950 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                <span>{copiedId ? 'Copied' : 'Copy ID'}</span>
              </button>
              <span className="text-[11px] font-semibold text-emerald-700">
                · Approved &amp; Active
              </span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-zinc-950 mt-0.5">
              {currentDeliveryBoy.fullName}
            </h1>
            <p className="text-xs text-zinc-500">
              +91 {currentDeliveryBoy.mobile} · Earning rate{' '}
              {formatINR(currentDeliveryBoy.perDeliveryFee)} / delivery
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => logout()}
          className="min-h-[42px] px-4 rounded-xl border border-zinc-300 bg-white text-xs sm:text-sm font-medium text-zinc-900 inline-flex items-center justify-center gap-2 hover:border-zinc-950 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>

      {unreadDeliveryAssignmentCount > 0 && (
        <div className="border border-zinc-950 bg-zinc-950 text-white rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Bell className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold">
                New Delivery Assignment ({unreadDeliveryAssignmentCount})
              </p>
              <p className="text-xs text-zinc-300 mt-0.5">
                New customer order(s) assigned to you. Review details and accept or reject below.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeOrders[0] && (
              <button
                type="button"
                onClick={() => openOrderDetails(activeOrders[0].id)}
                className="min-h-[40px] px-3.5 rounded-lg bg-white text-zinc-950 text-xs font-semibold hover:bg-zinc-100 whitespace-nowrap cursor-pointer"
              >
                Open Order {activeOrders[0].id}
              </button>
            )}
            <button
              type="button"
              onClick={() => markDeliveryNotificationsRead()}
              className="min-h-[40px] px-3 rounded-lg border border-zinc-700 text-xs font-medium text-zinc-200 hover:bg-zinc-800 whitespace-nowrap cursor-pointer"
            >
              Mark Read
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1 bg-stone-100 rounded-xl w-full sm:w-fit">
        <button
          type="button"
          onClick={() => setPortalTab('dashboard')}
          className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
            portalTab === 'dashboard'
              ? 'bg-white text-zinc-950 shadow-sm'
              : 'text-zinc-600 hover:text-zinc-950'
          }`}
        >
          <Truck className="w-3.5 h-3.5" />
          <span>Dashboard ({activeOrders.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setPortalTab('details')}
          className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
            portalTab === 'details'
              ? 'bg-white text-zinc-950 shadow-sm'
              : 'text-zinc-600 hover:text-zinc-950'
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          <span>Order Details</span>
        </button>

        <button
          type="button"
          onClick={() => setPortalTab('history')}
          className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
            portalTab === 'history'
              ? 'bg-white text-zinc-950 shadow-sm'
              : 'text-zinc-600 hover:text-zinc-950'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>Delivery History ({historyOrders.length})</span>
        </button>
      </div>

      {actionFeedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs sm:text-sm ${
            actionFeedback.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {actionFeedback.text}
        </div>
      )}

      {portalTab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
            <div className="border border-zinc-200 rounded-xl p-4 sm:p-5 bg-white">
              <p className="text-xs font-medium text-zinc-500">Today&apos;s Earnings</p>
              <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-zinc-950 tabular-nums">
                {formatINR(earningsSummary.daily)}
              </p>
            </div>
            <div className="border border-zinc-200 rounded-xl p-4 sm:p-5 bg-white">
              <p className="text-xs font-medium text-zinc-500">Monthly Earnings</p>
              <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-zinc-950 tabular-nums">
                {formatINR(earningsSummary.monthly)}
              </p>
            </div>
            <div className="border border-zinc-200 rounded-xl p-4 sm:p-5 bg-white">
              <p className="text-xs font-medium text-zinc-500">Assigned Orders</p>
              <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-zinc-950 tabular-nums">
                {activeOrders.length}
              </p>
            </div>
            <div className="border border-zinc-200 rounded-xl p-4 sm:p-5 bg-white">
              <p className="text-xs font-medium text-zinc-500">Completed Deliveries</p>
              <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-zinc-950 tabular-nums">
                {earningsSummary.deliveredCount}
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-zinc-950">
                Active Assigned Orders ({activeOrders.length})
              </h2>
              <span className="text-xs text-zinc-500 tabular-nums">
                Total Earned: {formatINR(earningsSummary.total)}
              </span>
            </div>

            {activeOrders.length === 0 ? (
              <div className="border border-zinc-200 rounded-2xl bg-stone-50 p-10 text-center space-y-2">
                <Package className="w-8 h-8 text-zinc-400 mx-auto" />
                <p className="text-sm font-semibold text-zinc-950">
                  No active deliveries assigned right now
                </p>
                <p className="text-xs text-zinc-500 max-w-md mx-auto">
                  Orders assigned to {currentDeliveryBoy.deliveryBoyId} will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeOrders.map((order) => {
                  const isAssignedPendingAccept = order.deliveryStatus === 'Assigned';
                  const fee = order.deliveryFee ?? currentDeliveryBoy.perDeliveryFee;
                  return (
                    <article
                      key={order.id}
                      className="border border-zinc-200 rounded-2xl bg-white p-5 space-y-4 flex flex-col justify-between"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2 border-b border-zinc-100 pb-3">
                          <div>
                            <p className="font-mono text-sm font-bold text-zinc-950">
                              {order.id}
                            </p>
                            {order.trackingNumber && (
                              <p className="font-mono text-[11px] text-[#2874F0] font-semibold">
                                Track: {order.trackingNumber}
                              </p>
                            )}
                            <p className="text-[11px] text-zinc-500 mt-0.5">
                              Assigned{' '}
                              {formatDateIN(order.deliveryAssignedAt || order.updatedAt)} · Fee{' '}
                              {formatINR(fee)}
                            </p>
                          </div>
                          <span className="text-xs font-semibold text-zinc-950 bg-stone-100 border border-zinc-200 px-2.5 py-1 rounded-md">
                            {order.deliveryStatus || 'Assigned'}
                          </span>
                        </div>

                        <div className="space-y-1.5 text-xs sm:text-sm">
                          <p className="font-semibold text-zinc-950">
                            {order.address.fullName}
                          </p>
                          <a
                            href={`tel:+91${order.address.mobile}`}
                            className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-zinc-800 underline underline-offset-4"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>+91 {order.address.mobile}</span>
                          </a>
                          <p className="text-xs text-zinc-600 flex items-start gap-1.5">
                            <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-zinc-500" />
                            <span>
                              {order.address.addressLine}, {order.address.district},{' '}
                              {order.address.state} - {order.address.pinCode}
                            </span>
                          </p>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-zinc-100 text-xs">
                          <span className="text-zinc-600">
                            {order.paymentMethod === 'COD'
                              ? 'Cash on Delivery (Collect)'
                              : `${order.paymentSubMethod || order.paymentMethod} (${order.paymentStatus})`}
                          </span>
                          <span className="font-bold text-sm text-zinc-950 tabular-nums">
                            {formatINR(order.total)}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-2.5 pt-1">
                        {isAssignedPendingAccept && (
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={async () => {
                                setActionBusy(true);
                                try {
                                  const res = await respondToDeliveryAssignment(order.id, true);
                                  setActionFeedback({
                                    ok: res.ok,
                                    text: res.ok
                                      ? `Accepted delivery ${order.id}.`
                                      : res.error || 'Failed to accept.',
                                  });
                                } finally {
                                  setActionBusy(false);
                                }
                              }}
                              className="min-h-[42px] px-3 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                            >
                              Accept Assignment
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingOrderId(order.id);
                                setRejectReason('');
                              }}
                              className="min-h-[42px] px-3 rounded-xl border border-red-300 bg-red-50 text-red-800 text-xs font-semibold hover:bg-red-100 cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        )}

                        {rejectingOrderId === order.id && (
                          <div className="p-3 rounded-xl bg-stone-50 border border-zinc-200 space-y-2">
                            <input
                              type="text"
                              value={rejectReason}
                              onChange={(e) => setRejectReason(e.target.value)}
                              placeholder="Reason for rejecting (optional)"
                              className="w-full min-h-[38px] px-3 py-1.5 text-xs border border-zinc-300 rounded-lg bg-white"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={async () => {
                                  setActionBusy(true);
                                  try {
                                    const res = await respondToDeliveryAssignment(
                                      order.id,
                                      false,
                                      rejectReason
                                    );
                                    setRejectingOrderId(null);
                                    setActionFeedback({
                                      ok: res.ok,
                                      text: res.ok
                                        ? `Rejected assignment ${order.id}.`
                                        : res.error || 'Could not reject.',
                                    });
                                  } finally {
                                    setActionBusy(false);
                                  }
                                }}
                                className="min-h-[36px] px-3 rounded-lg bg-red-600 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                              >
                                Confirm Reject
                              </button>
                              <button
                                type="button"
                                onClick={() => setRejectingOrderId(null)}
                                className="min-h-[36px] px-3 rounded-lg border border-zinc-300 bg-white text-xs cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => openOrderDetails(order.id)}
                          className="min-h-[42px] w-full px-4 rounded-xl bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
                        >
                          Open Order Details &amp; Update Status
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {portalTab === 'details' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setPortalTab('dashboard')}
              className="min-h-[40px] px-3 rounded-lg border border-zinc-200 bg-white text-xs font-semibold text-zinc-900 inline-flex items-center gap-1.5 hover:border-zinc-950 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Assigned Orders</span>
            </button>

            {deliveryAssignedOrders.length > 1 && (
              <select
                value={selectedOrder?.id || ''}
                onChange={(e) => setSelectedOrderId(e.target.value)}
                className="min-h-[40px] px-3 py-1.5 text-xs font-mono border border-zinc-300 rounded-lg bg-white"
              >
                {deliveryAssignedOrders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.id} · {o.address.fullName} ({o.deliveryStatus || 'Assigned'})
                  </option>
                ))}
              </select>
            )}
          </div>

          {!selectedOrder ? (
            <div className="border border-zinc-200 rounded-2xl p-8 bg-stone-50 text-center text-sm text-zinc-500">
              No assigned order selected yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 border border-zinc-200 rounded-2xl p-5 sm:p-6 bg-white space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-100 pb-4">
                  <div>
                    <p className="font-mono text-base font-bold text-zinc-950">
                      {selectedOrder.id}
                    </p>
                    {selectedOrder.trackingNumber && (
                      <p className="font-mono text-xs font-semibold text-[#2874F0] mt-0.5">
                        NIMO Tracking: {selectedOrder.trackingNumber}
                      </p>
                    )}
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Order Status: <strong>{selectedOrder.status}</strong> · Delivery:{' '}
                      <strong>{selectedOrder.deliveryStatus || 'Assigned'}</strong>
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-zinc-500">Delivery Earning</p>
                    <p className="font-display text-lg font-bold text-emerald-700 tabular-nums">
                      {formatINR(
                        selectedOrder.deliveryFee ?? currentDeliveryBoy.perDeliveryFee
                      )}
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-stone-50 border border-zinc-200 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    Customer &amp; Delivery Address
                  </p>
                  <p className="text-base font-bold text-zinc-950">
                    {selectedOrder.address.fullName}
                  </p>
                  <a
                    href={`tel:+91${selectedOrder.address.mobile}`}
                    className="inline-flex items-center gap-2 min-h-[38px] px-3 rounded-lg bg-white border border-zinc-300 text-xs font-mono font-semibold text-zinc-950 hover:border-zinc-950"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Call +91 {selectedOrder.address.mobile}</span>
                  </a>
                  <p className="text-sm text-zinc-700 pt-1 leading-relaxed">
                    {selectedOrder.address.addressLine}
                    <br />
                    {selectedOrder.address.district}, {selectedOrder.address.state} —{' '}
                    <span className="font-mono font-semibold">
                      {selectedOrder.address.pinCode}
                    </span>
                  </p>
                </div>

                <div className="space-y-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    Items ({selectedOrder.items.length})
                  </p>
                  <div className="divide-y divide-zinc-100 border border-zinc-200 rounded-xl px-4">
                    {selectedOrder.items.map((item) => (
                      <div
                        key={item.id}
                        className="py-2.5 flex justify-between gap-3 text-xs sm:text-sm"
                      >
                        <span className="text-zinc-800">
                          {item.quantity} × {item.name} ({item.size}, {item.colorName})
                        </span>
                        <span className="font-medium text-zinc-950 tabular-nums shrink-0">
                          {formatINR(item.price * item.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-zinc-200 bg-stone-50 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-zinc-500">Payment Method</p>
                    <p className="text-sm font-bold text-zinc-950">
                      {selectedOrder.paymentMethod === 'COD'
                        ? 'Cash on Delivery — Collect Cash'
                        : `${selectedOrder.paymentSubMethod || selectedOrder.paymentMethod} (${selectedOrder.paymentStatus})`}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-zinc-500">Order Amount</p>
                    <p className="font-display text-xl font-bold text-zinc-950 tabular-nums">
                      {formatINR(selectedOrder.total)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 border border-zinc-200 rounded-2xl p-5 sm:p-6 bg-white space-y-5">
                <h2 className="font-display text-lg font-bold text-zinc-950">
                  Update Delivery Status
                </h2>

                {selectedOrder.deliveryStatus === 'Assigned' && (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-3">
                    <p className="text-xs font-semibold text-amber-950">
                      New assignment waiting for your response:
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={async () => {
                          setActionBusy(true);
                          try {
                            const res = await respondToDeliveryAssignment(selectedOrder.id, true);
                            setActionFeedback({
                              ok: res.ok,
                              text: res.ok
                                ? `Order ${selectedOrder.id} accepted.`
                                : res.error || 'Failed to accept.',
                            });
                          } finally {
                            setActionBusy(false);
                          }
                        }}
                        className="min-h-[42px] px-3 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                      >
                        Accept Order
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectingOrderId(selectedOrder.id);
                          setRejectReason('');
                        }}
                        className="min-h-[42px] px-3 rounded-lg border border-red-300 bg-white text-red-700 text-xs font-semibold hover:bg-red-50 cursor-pointer"
                      >
                        Reject Order
                      </button>
                    </div>
                  </div>
                )}

                {selectedOrder.deliveryStatus !== 'Assigned' &&
                  selectedOrder.deliveryStatus !== 'Rejected' &&
                  selectedOrder.status !== 'Cancelled' && (
                    <div className="space-y-2.5">
                      {RIDER_PROGRESS_OPTIONS.map((stage) => {
                        const isCurrent = selectedOrder.deliveryStatus === stage;
                        if (stage === 'Failed') {
                          return (
                            <div key={stage} className="space-y-2">
                              <button
                                type="button"
                                disabled={
                                  actionBusy || selectedOrder.deliveryStatus === 'Delivered'
                                }
                                onClick={() => setFailingOrderId(selectedOrder.id)}
                                className={`min-h-[44px] w-full px-4 rounded-xl border text-left text-xs sm:text-sm font-semibold flex items-center justify-between cursor-pointer disabled:opacity-40 ${
                                  isCurrent
                                    ? 'bg-red-600 text-white border-red-600'
                                    : 'bg-white text-red-700 border-red-200 hover:border-red-400'
                                }`}
                              >
                                <span>Mark Failed</span>
                                <ShieldAlert className="w-4 h-4" />
                              </button>

                              {failingOrderId === selectedOrder.id && (
                                <div className="p-3 rounded-xl bg-stone-50 border border-zinc-200 space-y-2">
                                  <input
                                    type="text"
                                    value={failureReason}
                                    onChange={(e) => setFailureReason(e.target.value)}
                                    placeholder="Reason (e.g. Customer unreachable)"
                                    className="w-full min-h-[38px] px-3 py-1.5 text-xs border border-zinc-300 rounded-lg bg-white"
                                  />
                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      disabled={actionBusy}
                                      onClick={async () => {
                                        setActionBusy(true);
                                        try {
                                          const res = await updateDeliveryStatusByRider(
                                            selectedOrder.id,
                                            'Failed',
                                            failureReason
                                          );
                                          if (res.ok) {
                                            setFailingOrderId(null);
                                            setFailureReason('');
                                          }
                                          setActionFeedback({
                                            ok: res.ok,
                                            text: res.ok
                                              ? `Order ${selectedOrder.id} marked Failed.`
                                              : res.error || 'Enter reason.',
                                          });
                                        } finally {
                                          setActionBusy(false);
                                        }
                                      }}
                                      className="min-h-[36px] px-3 rounded-lg bg-red-600 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                                    >
                                      Confirm Failed
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setFailingOrderId(null)}
                                      className="min-h-[36px] px-3 rounded-lg border border-zinc-300 bg-white text-xs cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        }

                        return (
                          <button
                            key={stage}
                            type="button"
                            disabled={
                              actionBusy ||
                              (selectedOrder.deliveryStatus === 'Delivered' &&
                                stage !== 'Delivered')
                            }
                            onClick={async () => {
                              setActionBusy(true);
                              try {
                                const res = await updateDeliveryStatusByRider(
                                  selectedOrder.id,
                                  stage
                                );
                                setActionFeedback({
                                  ok: res.ok,
                                  text: res.ok
                                    ? stage === 'Delivered'
                                      ? `Marked ${selectedOrder.id} as Delivered and credited ${formatINR(
                                          selectedOrder.deliveryFee ??
                                            currentDeliveryBoy.perDeliveryFee
                                        )}.`
                                      : `Updated ${selectedOrder.id} status to ${stage}.`
                                    : res.error || 'Could not update status.',
                                });
                              } finally {
                                setActionBusy(false);
                              }
                            }}
                            className={`min-h-[44px] w-full px-4 rounded-xl border text-left text-xs sm:text-sm font-semibold flex items-center justify-between cursor-pointer disabled:opacity-40 ${
                              isCurrent
                                ? 'bg-zinc-950 text-white border-zinc-950'
                                : 'bg-stone-50 text-zinc-900 border-zinc-200 hover:border-zinc-950'
                            }`}
                          >
                            <span>{stage}</span>
                            {isCurrent && <CheckCircle2 className="w-4 h-4" />}
                          </button>
                        );
                      })}
                    </div>
                  )}

                {selectedOrder.deliveryStatus === 'Delivered' && (
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
                    <div>
                      <p className="font-semibold">Delivered &amp; Synced</p>
                      <p className="mt-0.5">
                        Order marked Delivered. Earning of{' '}
                        {formatINR(
                          selectedOrder.deliveryFee ?? currentDeliveryBoy.perDeliveryFee
                        )}{' '}
                        added to your totals.
                      </p>
                    </div>
                  </div>
                )}

                {selectedOrder.deliveryFailureReason && (
                  <p className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-xl p-3">
                    Note: {selectedOrder.deliveryFailureReason}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {portalTab === 'history' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-zinc-950">
                Delivery History ({historyOrders.length})
              </h2>
              <p className="text-xs text-zinc-500">
                Completed, failed, and rejected deliveries with earnings summary.
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs sm:text-sm font-semibold text-zinc-950 tabular-nums">
              <span className="inline-flex items-center gap-1">
                <IndianRupee className="w-3.5 h-3.5" />
                Today: {formatINR(earningsSummary.daily)}
              </span>
              <span>Month: {formatINR(earningsSummary.monthly)}</span>
            </div>
          </div>

          {historyOrders.length === 0 ? (
            <div className="border border-zinc-200 rounded-2xl p-10 bg-stone-50 text-center text-sm text-zinc-500">
              No completed or past deliveries yet.
            </div>
          ) : (
            <div className="space-y-3">
              {historyOrders.map((order) => {
                const isDelivered =
                  order.deliveryStatus === 'Delivered' || order.status === 'Delivered';
                const fee = isDelivered
                  ? order.deliveryFee ?? currentDeliveryBoy.perDeliveryFee
                  : 0;
                return (
                  <div
                    key={order.id}
                    className="border border-zinc-200 rounded-2xl p-4 sm:p-5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-zinc-950">
                          {order.id}
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            isDelivered ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          · {order.deliveryStatus || order.status}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm font-medium text-zinc-900">
                        {order.address.fullName} · {order.address.district},{' '}
                        {order.address.pinCode}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {formatDateIN(order.deliveryCompletedAt || order.updatedAt)} ·{' '}
                        {order.paymentMethod} · Order {formatINR(order.total)}
                      </p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4">
                      <div className="text-right tabular-nums">
                        <p className="text-[11px] text-zinc-500">Earning</p>
                        <p
                          className={`font-display text-lg font-bold ${
                            isDelivered ? 'text-emerald-700' : 'text-zinc-400'
                          }`}
                        >
                          {formatINR(fee)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openOrderDetails(order.id)}
                        className="min-h-[38px] px-3 rounded-lg border border-zinc-300 text-xs font-semibold text-zinc-900 hover:border-zinc-950 cursor-pointer"
                      >
                        Details
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
