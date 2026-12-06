import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_LUCKY_WHEEL_SETTINGS,
  DEFAULT_MEMBER_CARD_CONFIG,
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_REFERRAL_SETTINGS,
  DEFAULT_STORE_SETTINGS,
  DEFAULT_UPI_SETTINGS,
  INITIAL_PRODUCTS,
} from '../../server/seedCatalog';
import {
  AppView,
  BonusTransaction,
  CartItem,
  Coupon,
  DeliveryAssignmentStatus,
  DeliveryBoyProfile,
  LuckyWheelSettings,
  LuckyWheelSlice,
  LuckyWheelSpinRecord,
  MemberCard,
  MemberCardStatus,
  MembershipCardConfig,
  Offer,
  Order,
  OrderStatus,
  PaymentGatewayProvider,
  PaymentMethod,
  PaymentMethodsConfig,
  PaymentSettingsPublic,
  PaymentStatus,
  PaymentTransaction,
  Product,
  ProductReel,
  ProductReview,
  PublicUser,
  ReferralRecord,
  ReferralSettings,
  ShippingAddress,
  StoreSettings,
  SupportTicket,
  UpiSettings,
  WheelStatusInfo,
} from '../types/store';
import { isMemberCardCurrentlyValid } from '../utils/format';
import { apiFetch, setMemoryAuthToken } from '../utils/api';

const UI_STORAGE_KEYS = {
  CART: 'nimo_cart_v2',
  WISHLIST: 'nimo_wishlist_v2',
  RECENTLY_VIEWED: 'nimo_recently_viewed_v2',
  DELIVERY_LOCATION: 'nimo_delivery_location_v2',
  PENDING_REFERRAL_CODE: 'nimo_pending_referral_code_v2',
} as const;

function safeReadUiStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteUiStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Non-critical UI preference write error ignored
  }
}

interface BootstrapPayload {
  ok: boolean;
  error?: string;
  currentUser: PublicUser | null;
  hasAdminAccount: boolean;
  hasEnvAdminPasscode: boolean;
  otpProviderConfigured?: boolean;
  otpProviderName?: 'msg91' | 'twilio_verify' | 'sms_gateway' | null;
  emailProviderConfigured?: boolean;
  products: Product[];
  categories: string[];
  reviews: ProductReview[];
  storeSettings: StoreSettings;
  upiSettings: UpiSettings;
  paymentSettings: PaymentSettingsPublic;
  paymentTransactions: PaymentTransaction[];
  referralSettings: ReferralSettings;
  memberCardConfig: MembershipCardConfig;
  luckyWheelSettings: LuckyWheelSettings;
  reels: ProductReel[];
  offers: Offer[];
  orders: Order[];
  memberCards: MemberCard[];
  coupons: Coupon[];
  wheelSpins: LuckyWheelSpinRecord[];
  wheelStatus: WheelStatusInfo;
  deliveryBoys: DeliveryBoyProfile[];
  referrals: ReferralRecord[];
  bonusTransactions: BonusTransaction[];
  customerAccounts: PublicUser[];
  tickets: SupportTicket[];
}

const DEFAULT_WHEEL_STATUS: WheelStatusInfo = {
  enabled: true,
  dailySpinLimit: 1,
  spinsUsedToday: 0,
  remainingSpinsToday: 1,
  canSpin: false,
  secondsUntilNextSpin: 0,
  nextSpinAtIso: null,
};

interface StoreContextValue {
  isReady: boolean;
  refreshStore: () => Promise<void>;
  products: Product[];
  categories: string[];
  reviews: ProductReview[];
  getProductReviews: (productId: string) => ProductReview[];
  getProductRatingStats: (productId: string) => { average: number; count: number };
  addProductReview: (input: {
    productId: string;
    authorName: string;
    rating: number;
    comment: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  cart: CartItem[];
  wishlistIds: string[];
  wishlistProducts: Product[];
  toggleWishlist: (productId: string) => boolean;
  isInWishlist: (productId: string) => boolean;
  recentlyViewedIds: string[];
  recentlyViewedProducts: Product[];
  recordProductView: (productId: string) => void;
  deliveryLocation: string;
  setDeliveryLocation: (location: string) => void;

  // Pending post-auth redirect (e.g. guest taps Checkout / Buy Now -> OTP -> Checkout)
  pendingAuthRedirect: AppView | null;
  setPendingAuthRedirect: (view: AppView | null) => void;

  // Scoped Orders & Account Entities
  orders: Order[];
  customerOrders: Order[];
  memberCards: MemberCard[];
  customerOwnedCards: MemberCard[];
  activeMemberCard: MemberCard | null;
  pendingMemberCard: MemberCard | null;
  memberCardConfig: MembershipCardConfig;

  // Offers, Coupons, Lucky Wheel, Reels
  offers: Offer[];
  coupons: Coupon[];
  myUnusedCoupons: Coupon[];
  validateCouponCode: (
    code: string,
    items: CartItem[]
  ) => Promise<{ valid: boolean; coupon?: Coupon; discountAmount: number; reason?: string }>;

  luckyWheelSettings: LuckyWheelSettings;
  wheelStatus: WheelStatusInfo;
  wheelSpins: LuckyWheelSpinRecord[];
  spinLuckyWheel: () => Promise<{
    ok: boolean;
    error?: string;
    slice?: LuckyWheelSlice;
    spinRecord?: LuckyWheelSpinRecord;
    coupon?: Coupon | null;
    bonusCredited?: number;
  }>;

  reels: ProductReel[];
  toggleReelLike: (reelId: string) => Promise<{ ok: boolean; liked?: boolean; likesCount?: number; error?: string }>;
  recordReelShare: (reelId: string) => Promise<void>;

  // Delivery Boys & Tickets
  deliveryBoys: DeliveryBoyProfile[];
  currentDeliveryBoy: DeliveryBoyProfile | null;
  deliveryAssignedOrders: Order[];
  unreadDeliveryAssignmentCount: number;
  tickets: SupportTicket[];

  // Settings & Auth
  upiSettings: UpiSettings;
  paymentSettings: PaymentSettingsPublic;
  paymentTransactions: PaymentTransaction[];
  storeSettings: StoreSettings;
  currentUser: PublicUser | null;
  isAdmin: boolean;
  hasAdminAccount: boolean;
  hasEnvAdminPasscode: boolean;
  otpProviderConfigured: boolean;
  otpProviderName: 'msg91' | 'twilio_verify' | 'sms_gateway' | null;
  emailProviderConfigured: boolean;
  cartCount: number;
  cartSubtotal: number;

  // Refer & Earn + Bonus Wallet
  referralSettings: ReferralSettings;
  referrals: ReferralRecord[];
  bonusTransactions: BonusTransaction[];
  customerAccounts: PublicUser[];
  pendingReferralCode: string;
  setPendingReferralCode: (code: string) => void;
  validateReferralCode: (code: string) => Promise<{ valid: boolean; referrerName?: string; reason?: string }>;
  myReferrals: ReferralRecord[];
  myReferralSourceRecord: ReferralRecord | null;
  myBonusTransactions: BonusTransaction[];
  myBonusBalance: number;
  myTotalBonusEarned: number;

  // Cart Operations
  addToCart: (product: Product, size: string, colorName: string, colorHex: string, quantity?: number) => void;
  updateCartQuantity: (cartItemId: string, quantity: number) => void;
  removeFromCart: (cartItemId: string) => void;
  clearCart: () => void;

  // Customer Registration & Login (Gmail or Mobile + Password)
  registerCustomer: (input: {
    name: string;
    email?: string;
    mobile?: string;
    password: string;
    referralCode?: string;
  }) => Promise<{
    ok: boolean;
    error?: string;
    joinedViaReferral?: boolean;
    referrerName?: string;
  }>;
  loginCustomer: (input: {
    identifier: string;
    password: string;
  }) => Promise<{
    ok: boolean;
    error?: string;
  }>;
  updateCustomerProfile: (input: { name: string; savedAddress?: ShippingAddress }) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;

  // Private Admin Auth (/admin/login)
  bootstrapAdmin: (
    name: string,
    username: string,
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  loginAdmin: (input: {
    identifier?: string;
    email?: string;
    username?: string;
    password?: string;
    passcode?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  updateAdminCredentials: (input: {
    currentPassword: string;
    email?: string;
    username?: string;
    newPassword?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  requestAdminRecovery: (input: {
    email: string;
    mode: 'username' | 'password' | 'both';
  }) => Promise<{ ok: boolean; message?: string; error?: string; emailProviderMissing?: boolean }>;
  verifyAdminRecoveryToken: (token: string) => Promise<{
    ok: boolean;
    valid: boolean;
    expired?: boolean;
    error?: string;
  }>;
  resetAdminPasswordWithToken: (input: {
    token: string;
    newPassword: string;
  }) => Promise<{ ok: boolean; message?: string; error?: string }>;

  // Delivery Boy Auth & Actions
  registerDeliveryBoy: (input: {
    fullName: string;
    mobile: string;
    email?: string;
    password: string;
    profilePhotoUrl?: string;
    address: string;
    aadhaarNumber: string;
    drivingLicenceNumber?: string;
  }) => Promise<{
    ok: boolean;
    error?: string;
    pendingApproval?: boolean;
    deliveryBoyId?: string;
    message?: string;
    profile?: DeliveryBoyProfile;
  }>;
  loginDeliveryBoy: (identifier: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  respondToDeliveryAssignment: (orderId: string, accept: boolean, rejectReason?: string) => Promise<{ ok: boolean; error?: string }>;
  updateDeliveryStatusByRider: (
    orderId: string,
    status: Extract<DeliveryAssignmentStatus, 'Accepted' | 'Picked Up' | 'Out for Delivery' | 'Delivered' | 'Failed'>,
    failureReason?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  markDeliveryNotificationsRead: () => Promise<void>;

  // Customer Order & Card Actions
  placeOrder: (input: {
    address: ShippingAddress;
    paymentMethod: PaymentMethod;
    upiTransactionId?: string;
    memberCardId?: string;
    couponCode?: string;
    bonusAmountToUse?: number;
    checkoutIntentId?: string;
  }) => Promise<{ ok: boolean; order?: Order; error?: string }>;
  createGatewayPaymentOrder: (input: {
    address: ShippingAddress;
    paymentMethod: PaymentMethod;
    subMethod?: string;
    upiVpa?: string;
    memberCardId?: string;
    couponCode?: string;
    bonusAmountToUse?: number;
    checkoutIntentId: string;
  }) => Promise<{
    ok: boolean;
    error?: string;
    gatewayNotConfigured?: boolean;
    alreadyPaid?: boolean;
    reused?: boolean;
    gateway?: PaymentGatewayProvider;
    gatewayMode?: 'test' | 'live';
    transaction?: PaymentTransaction;
    order?: Order;
    keyId?: string;
    gatewayOrderId?: string;
    paymentSessionId?: string;
    amount?: number;
    amountPaise?: number;
    currency?: string;
    prefill?: { name: string; email: string; contact: string; vpa?: string };
  }>;
  verifyGatewayPayment: (input: {
    transactionId: string;
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
  }) => Promise<{
    ok: boolean;
    paymentState?: 'captured' | 'pending' | 'failed';
    order?: Order;
    transaction?: PaymentTransaction;
    error?: string;
  }>;
  pollPaymentStatus: (transactionId: string) => Promise<{
    ok: boolean;
    paymentState?: 'captured' | 'pending' | 'failed';
    order?: Order;
    transaction?: PaymentTransaction;
    error?: string;
  }>;
  reportPaymentFailureOrCancel: (input: {
    transactionId: string;
    cancelled?: boolean;
    reason?: string;
  }) => Promise<{
    ok: boolean;
    paymentState?: 'captured' | 'pending' | 'failed';
    order?: Order;
    transaction?: PaymentTransaction;
    error?: string;
  }>;
  cancelCustomerOrder: (orderId: string, reason: string) => Promise<{ ok: boolean; error?: string }>;
  purchaseMemberCard: (input: {
    customerName: string;
    mobile: string;
    email?: string;
    addressLine: string;
    state: string;
    district: string;
    pinCode: string;
    paymentMethod: PaymentMethod;
    upiTransactionId?: string;
  }) => Promise<{ ok: boolean; card?: MemberCard; error?: string }>;
  verifyMemberCardById: (memberId: string) => Promise<{ ok: boolean; card?: Partial<MemberCard>; error?: string }>;
  submitSupportTicket: (input: {
    name: string;
    contact: string;
    orderId?: string;
    topic: string;
    message: string;
  }) => Promise<{ ok: boolean; ticket?: SupportTicket; error?: string }>;

  // Admin Operations
  addProduct: (p: Omit<Product, 'id' | 'createdAt'>) => Promise<{ ok: boolean; error?: string }>;
  updateProduct: (id: string, updates: Partial<Omit<Product, 'id' | 'createdAt'>>) => Promise<{ ok: boolean; error?: string }>;
  deleteProduct: (id: string) => Promise<{ ok: boolean; error?: string }>;
  resetDemoCatalog: () => Promise<void>;
  addCategory: (name: string) => Promise<{ ok: boolean; error?: string }>;
  renameCategory: (oldName: string, newName: string) => Promise<{ ok: boolean; error?: string }>;
  deleteCategory: (name: string) => Promise<{ ok: boolean; error?: string }>;
  updateStoreSettings: (settings: StoreSettings) => Promise<{ ok: boolean; error?: string }>;
  updateDeliveryChargeSettings: (deliveryCharge: number, freeDeliveryThreshold: number) => Promise<{ ok: boolean; error?: string }>;
  updateUpiSettings: (settings: UpiSettings) => Promise<{ ok: boolean; error?: string }>;
  updatePaymentSettings: (input: {
    activeGateway: PaymentGatewayProvider;
    gatewayMode: 'test' | 'live';
    methods: PaymentMethodsConfig;
    razorpayKeyId?: string;
    razorpayKeySecret?: string;
    razorpayWebhookSecret?: string;
    cashfreeAppId?: string;
    cashfreeSecretKey?: string;
  }) => Promise<{ ok: boolean; paymentSettings?: PaymentSettingsPublic; error?: string }>;
  clearGatewaySecrets: (gateway: PaymentGatewayProvider) => Promise<{ ok: boolean; error?: string }>;
  processPaymentRefund: (
    transactionId: string,
    input?: { amount?: number; reason?: string }
  ) => Promise<{ ok: boolean; transaction?: PaymentTransaction; order?: Order; error?: string }>;
  updateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  updateOrderPaymentStatus: (orderId: string, paymentStatus: PaymentStatus) => Promise<void>;
  updateOrderTracking: (orderId: string, trackingCourier: string, trackingNumber: string, estimatedDeliveryDate?: string) => Promise<void>;
  updateOrderVideo: (orderId: string, videoUrl: string, uploadedVideoName?: string) => Promise<void>;
  assignDeliveryBoyToOrder: (orderId: string, deliveryBoyId: string, customFee?: number) => Promise<{ ok: boolean; error?: string }>;
  deleteOrder: (orderId: string) => Promise<void>;
  updateTicketStatus: (ticketId: string, status: 'Open' | 'Resolved') => Promise<void>;
  approveDeliveryBoy: (id: string) => Promise<void>;
  rejectDeliveryBoy: (id: string) => Promise<void>;
  toggleDeliveryBoyActive: (id: string) => Promise<void>;
  updateDeliveryBoyFee: (id: string, fee: number) => Promise<void>;
  updateMemberCardConfig: (config: MembershipCardConfig) => Promise<{ ok: boolean; error?: string }>;
  adminCreateMemberCard: (input: {
    customerName: string;
    mobile: string;
    memberId: string;
    issueDate: string;
    validDate: string;
    discountPercent?: number;
    status: MemberCardStatus;
    paymentStatus: PaymentStatus;
  }) => Promise<{ ok: boolean; error?: string }>;
  adminUpdateMemberCard: (
    id: string,
    updates: Partial<{
      customerName: string;
      mobile: string;
      memberId: string;
      issueDate: string;
      validDate: string;
      discountPercent: number;
      status: MemberCardStatus;
      paymentStatus: PaymentStatus;
    }>
  ) => Promise<{ ok: boolean; error?: string }>;
  adminApproveMemberCard: (id: string) => Promise<void>;
  adminDeleteMemberCard: (id: string) => Promise<void>;
  createOffer: (offer: Omit<Offer, 'id' | 'redeemedCount' | 'createdAt' | 'updatedAt'>) => Promise<{ ok: boolean; error?: string }>;
  updateOffer: (id: string, updates: Partial<Offer>) => Promise<{ ok: boolean; error?: string }>;
  deleteOffer: (id: string) => Promise<void>;
  issueCoupon: (input: {
    code?: string;
    title: string;
    description?: string;
    discountType: 'percent' | 'fixed';
    discountValue: number;
    maxDiscountAmount?: number;
    minOrderAmount?: number;
    eligibleProductIds?: string[];
    assignedUserPhone?: string;
    assignedUserId?: string;
    assignedMemberCardId?: string;
    expiresAt?: string;
    restoreOnCancel?: boolean;
  }) => Promise<{ ok: boolean; coupon?: Coupon; error?: string }>;
  cancelCoupon: (couponId: string) => Promise<void>;
  updateLuckyWheelSettings: (settings: LuckyWheelSettings) => Promise<{ ok: boolean; error?: string }>;
  createReel: (input: {
    productId: string;
    videoUrl: string;
    thumbnailUrl?: string;
    caption: string;
    active?: boolean;
  }) => Promise<{ ok: boolean; reel?: ProductReel; error?: string }>;
  updateReel: (id: string, updates: Partial<Pick<ProductReel, 'productId' | 'thumbnailUrl' | 'caption' | 'active'>>) => Promise<{ ok: boolean; error?: string }>;
  deleteReel: (id: string) => Promise<void>;
  updateReferralSettings: (settings: ReferralSettings) => Promise<{ ok: boolean; error?: string }>;
  toggleUserReferralSuspension: (userId: string, suspended: boolean, reason?: string) => Promise<void>;
  reverseReferralReward: (referralId: string, reason: string) => Promise<{ ok: boolean; error?: string }>;
  markReferralFraudulent: (referralId: string, reason: string, suspendUser?: boolean) => Promise<{ ok: boolean; error?: string }>;
}

const StoreContext = createContext<StoreContextValue | undefined>(undefined);

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isReady, setIsReady] = useState(false);

  // Server-hydrated entities
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [categories, setCategories] = useState<string[]>(DEFAULT_CATEGORIES);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [upiSettings, setUpiSettings] = useState<UpiSettings>(DEFAULT_UPI_SETTINGS);
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettingsPublic>(DEFAULT_PAYMENT_SETTINGS);
  const [paymentTransactions, setPaymentTransactions] = useState<PaymentTransaction[]>([]);
  const [referralSettings, setReferralSettings] = useState<ReferralSettings>(DEFAULT_REFERRAL_SETTINGS);
  const [memberCardConfig, setMemberCardConfig] = useState<MembershipCardConfig>(DEFAULT_MEMBER_CARD_CONFIG);
  const [luckyWheelSettings, setLuckyWheelSettings] = useState<LuckyWheelSettings>(DEFAULT_LUCKY_WHEEL_SETTINGS);
  const [reels, setReels] = useState<ProductReel[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [memberCards, setMemberCards] = useState<MemberCard[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [wheelSpins, setWheelSpins] = useState<LuckyWheelSpinRecord[]>([]);
  const [wheelStatus, setWheelStatus] = useState<WheelStatusInfo>(DEFAULT_WHEEL_STATUS);
  const [deliveryBoys, setDeliveryBoys] = useState<DeliveryBoyProfile[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [bonusTransactions, setBonusTransactions] = useState<BonusTransaction[]>([]);
  const [customerAccounts, setCustomerAccounts] = useState<PublicUser[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(null);
  const [hasAdminAccount, setHasAdminAccount] = useState(false);
  const [hasEnvAdminPasscode, setHasEnvAdminPasscode] = useState(false);
  const [otpProviderConfigured, setOtpProviderConfigured] = useState(false);
  const [otpProviderName, setOtpProviderName] = useState<'msg91' | 'twilio_verify' | 'sms_gateway' | null>(null);
  const [emailProviderConfigured, setEmailProviderConfigured] = useState(false);

  // UI/Browser-local convenience state (cart, wishlist, viewed items, delivery pin display)
  const [cart, setCart] = useState<CartItem[]>(() =>
    safeReadUiStorage<CartItem[]>(UI_STORAGE_KEYS.CART, [])
  );
  const [wishlistIds, setWishlistIds] = useState<string[]>(() =>
    safeReadUiStorage<string[]>(UI_STORAGE_KEYS.WISHLIST, [])
  );
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() =>
    safeReadUiStorage<string[]>(UI_STORAGE_KEYS.RECENTLY_VIEWED, [])
  );
  const [deliveryLocation, setDeliveryLocationState] = useState<string>(() =>
    safeReadUiStorage<string>(UI_STORAGE_KEYS.DELIVERY_LOCATION, 'Takimari, Goalpara 783129')
  );
  const [pendingReferralCode, setPendingReferralCodeState] = useState<string>(() =>
    safeReadUiStorage<string>(UI_STORAGE_KEYS.PENDING_REFERRAL_CODE, '')
  );
  const [pendingAuthRedirect, setPendingAuthRedirect] = useState<AppView | null>(null);

  useEffect(() => {
    safeWriteUiStorage(UI_STORAGE_KEYS.CART, cart);
  }, [cart]);

  useEffect(() => {
    safeWriteUiStorage(UI_STORAGE_KEYS.WISHLIST, wishlistIds);
  }, [wishlistIds]);

  useEffect(() => {
    safeWriteUiStorage(UI_STORAGE_KEYS.RECENTLY_VIEWED, recentlyViewedIds);
  }, [recentlyViewedIds]);

  useEffect(() => {
    safeWriteUiStorage(UI_STORAGE_KEYS.DELIVERY_LOCATION, deliveryLocation);
  }, [deliveryLocation]);

  useEffect(() => {
    safeWriteUiStorage(UI_STORAGE_KEYS.PENDING_REFERRAL_CODE, pendingReferralCode);
  }, [pendingReferralCode]);

  const applyBootstrap = useCallback((data: BootstrapPayload) => {
    if (!data || !data.ok) return;
    setCurrentUser(data.currentUser || null);
    setHasAdminAccount(Boolean(data.hasAdminAccount));
    setHasEnvAdminPasscode(Boolean(data.hasEnvAdminPasscode));
    setOtpProviderConfigured(Boolean(data.otpProviderConfigured));
    setOtpProviderName(data.otpProviderName ?? null);
    setEmailProviderConfigured(Boolean(data.emailProviderConfigured));
    if (Array.isArray(data.products)) setProducts(data.products);
    if (Array.isArray(data.categories)) setCategories(data.categories);
    if (Array.isArray(data.reviews)) setReviews(data.reviews);
    if (data.storeSettings) setStoreSettings(data.storeSettings);
    if (data.upiSettings) setUpiSettings(data.upiSettings);
    if (data.paymentSettings) setPaymentSettings(data.paymentSettings);
    setPaymentTransactions(Array.isArray(data.paymentTransactions) ? data.paymentTransactions : []);
    if (data.referralSettings) setReferralSettings(data.referralSettings);
    if (data.memberCardConfig) setMemberCardConfig(data.memberCardConfig);
    if (data.luckyWheelSettings) setLuckyWheelSettings(data.luckyWheelSettings);
    if (Array.isArray(data.reels)) setReels(data.reels);
    if (Array.isArray(data.offers)) setOffers(data.offers);
    setOrders(Array.isArray(data.orders) ? data.orders : []);
    setMemberCards(Array.isArray(data.memberCards) ? data.memberCards : []);
    setCoupons(Array.isArray(data.coupons) ? data.coupons : []);
    setWheelSpins(Array.isArray(data.wheelSpins) ? data.wheelSpins : []);
    setWheelStatus(data.wheelStatus || DEFAULT_WHEEL_STATUS);
    setDeliveryBoys(Array.isArray(data.deliveryBoys) ? data.deliveryBoys : []);
    setReferrals(Array.isArray(data.referrals) ? data.referrals : []);
    setBonusTransactions(Array.isArray(data.bonusTransactions) ? data.bonusTransactions : []);
    setCustomerAccounts(Array.isArray(data.customerAccounts) ? data.customerAccounts : []);
    setTickets(Array.isArray(data.tickets) ? data.tickets : []);
  }, []);

  const refreshStore = useCallback(async () => {
    const res = await apiFetch<BootstrapPayload>('/api/bootstrap', { method: 'GET' });
    if (res.ok) {
      applyBootstrap(res);
    }
    setIsReady(true);
  }, [applyBootstrap]);

  useEffect(() => {
    void refreshStore();
  }, [refreshStore]);

  // Clear ALL sensitive/user-scoped client memory immediately before/on logout or account change
  const clearSensitiveUserState = useCallback(() => {
    setMemoryAuthToken(null);
    setCurrentUser(null);
    setOrders([]);
    setPaymentTransactions([]);
    setMemberCards([]);
    setCoupons([]);
    setWheelSpins([]);
    setWheelStatus(DEFAULT_WHEEL_STATUS);
    setDeliveryBoys([]);
    setReferrals([]);
    setBonusTransactions([]);
    setCustomerAccounts([]);
    setTickets([]);
  }, []);

  const setDeliveryLocation = (location: string) => {
    setDeliveryLocationState(location.trim() || 'Takimari, Goalpara 783129');
  };

  const setPendingReferralCode = (code: string) => {
    setPendingReferralCodeState(code.trim().toUpperCase());
  };

  const isAdmin = currentUser?.role === 'admin';

  // Reviews
  const getProductReviews = (productId: string) =>
    reviews.filter((r) => r.productId === productId);

  const getProductRatingStats = (productId: string) => {
    const list = reviews.filter((r) => r.productId === productId);
    if (list.length === 0) return { average: 4.5, count: 0 };
    const total = list.reduce((sum, r) => sum + r.rating, 0);
    return {
      average: Math.round((total / list.length) * 10) / 10,
      count: list.length,
    };
  };

  const addProductReview: StoreContextValue['addProductReview'] = async (input) => {
    const res = await apiFetch<{ ok: boolean; review?: ProductReview; error?: string }>(
      '/api/reviews',
      { method: 'POST', body: input }
    );
    if (res.ok && res.review) {
      setReviews((prev) => [res.review!, ...prev]);
    }
    return { ok: Boolean(res.ok), error: res.error };
  };

  // Wishlist & Viewed
  const toggleWishlist = (productId: string): boolean => {
    let added = false;
    setWishlistIds((prev) => {
      if (prev.includes(productId)) {
        added = false;
        return prev.filter((id) => id !== productId);
      }
      added = true;
      return [productId, ...prev];
    });
    return added;
  };

  const isInWishlist = (productId: string) => wishlistIds.includes(productId);

  const wishlistProducts = useMemo(
    () =>
      wishlistIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p)),
    [wishlistIds, products]
  );

  const recordProductView = useCallback((productId: string) => {
    setRecentlyViewedIds((prev) =>
      [productId, ...prev.filter((id) => id !== productId)].slice(0, 12)
    );
  }, []);

  const recentlyViewedProducts = useMemo(
    () =>
      recentlyViewedIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p)),
    [recentlyViewedIds, products]
  );

  // Scoped customer data: only present when customer is signed in
  const customerOrders = useMemo(() => {
    if (!currentUser || currentUser.role !== 'customer') return [];
    return orders.filter((o) => o.customerId === currentUser.id);
  }, [orders, currentUser]);

  const customerOwnedCards = useMemo(() => {
    if (!currentUser || currentUser.role !== 'customer') return [];
    return memberCards.filter(
      (c) =>
        c.customerId === currentUser.id ||
        (currentUser.phone && c.mobile === currentUser.phone)
    );
  }, [memberCards, currentUser]);

  const activeMemberCard = useMemo(
    () =>
      customerOwnedCards.find(
        (c) => c.status === 'Active' && isMemberCardCurrentlyValid(c).valid
      ) || null,
    [customerOwnedCards]
  );

  const pendingMemberCard = useMemo(
    () => customerOwnedCards.find((c) => c.status === 'Pending Approval') || null,
    [customerOwnedCards]
  );

  const myUnusedCoupons = useMemo(
    () => coupons.filter((c) => c.status === 'UNUSED'),
    [coupons]
  );

  const currentDeliveryBoy = useMemo(() => {
    if (!currentUser || currentUser.role !== 'delivery') return null;
    return deliveryBoys.find((d) => d.id === currentUser.id) || null;
  }, [currentUser, deliveryBoys]);

  const deliveryAssignedOrders = useMemo(() => {
    if (!currentDeliveryBoy) return [];
    return orders.filter((o) => o.assignedDeliveryBoyId === currentDeliveryBoy.id);
  }, [orders, currentDeliveryBoy]);

  const unreadDeliveryAssignmentCount = useMemo(
    () =>
      deliveryAssignedOrders.filter(
        (o) => o.deliveryNotificationUnread && o.deliveryStatus === 'Assigned'
      ).length,
    [deliveryAssignedOrders]
  );

  const myReferrals = useMemo(() => {
    if (!currentUser || currentUser.role !== 'customer') return [];
    return referrals.filter((r) => r.referrerId === currentUser.id);
  }, [referrals, currentUser]);

  const myReferralSourceRecord = useMemo(() => {
    if (!currentUser || currentUser.role !== 'customer') return null;
    return referrals.find((r) => r.refereeId === currentUser.id) || null;
  }, [referrals, currentUser]);

  const myBonusTransactions = useMemo(() => {
    if (!currentUser || currentUser.role !== 'customer') return [];
    return bonusTransactions.filter((t) => t.userId === currentUser.id);
  }, [bonusTransactions, currentUser]);

  const myBonusBalance = currentUser?.bonusBalance || 0;
  const myTotalBonusEarned = currentUser?.totalBonusEarned || 0;

  // Cart Actions
  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart]);
  const cartSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [cart]
  );

  const addToCart: StoreContextValue['addToCart'] = (
    product,
    size,
    colorName,
    colorHex,
    quantity = 1
  ) => {
    const lineId = `${product.id}_${size}_${colorName}`;
    setCart((prev) => {
      const existing = prev.find((i) => i.id === lineId);
      if (existing) {
        return prev.map((i) =>
          i.id === lineId ? { ...i, quantity: Math.min(product.stock, i.quantity + quantity) } : i
        );
      }
      return [
        ...prev,
        {
          id: lineId,
          productId: product.id,
          name: product.name,
          category: product.category,
          price: product.price,
          imageUrl: product.imageUrl,
          size,
          colorName,
          colorHex,
          quantity: Math.min(product.stock, Math.max(1, quantity)),
        },
      ];
    });
  };

  const updateCartQuantity = (cartItemId: string, quantity: number) => {
    if (quantity <= 0) {
      setCart((prev) => prev.filter((i) => i.id !== cartItemId));
      return;
    }
    setCart((prev) =>
      prev.map((i) => {
        if (i.id !== cartItemId) return i;
        const prod = products.find((p) => p.id === i.productId);
        const cap = prod ? prod.stock : 20;
        return { ...i, quantity: Math.min(cap, quantity) };
      })
    );
  };

  const removeFromCart = (cartItemId: string) => {
    setCart((prev) => prev.filter((i) => i.id !== cartItemId));
  };

  const clearCart = () => setCart([]);

  // Customer Registration & Login Actions (Gmail or Mobile + Password)
  const registerCustomer: StoreContextValue['registerCustomer'] = async (input) => {
    clearSensitiveUserState();
    const res = await apiFetch<{
      ok: boolean;
      error?: string;
      token?: string;
      user?: PublicUser;
      joinedViaReferral?: boolean;
      referrerName?: string;
    }>('/api/auth/register', {
      method: 'POST',
      body: {
        name: input.name,
        email: input.email || undefined,
        mobile: input.mobile || undefined,
        password: input.password,
        referralCode: input.referralCode || pendingReferralCode || undefined,
      },
    });
    if (res.ok && res.token) {
      setMemoryAuthToken(res.token);
      if (pendingReferralCode) {
        setPendingReferralCodeState('');
      }
      await refreshStore();
    }
    return {
      ok: Boolean(res.ok),
      error: res.error,
      joinedViaReferral: res.joinedViaReferral,
      referrerName: res.referrerName,
    };
  };

  const loginCustomer: StoreContextValue['loginCustomer'] = async (input) => {
    clearSensitiveUserState();
    const res = await apiFetch<{
      ok: boolean;
      error?: string;
      token?: string;
      user?: PublicUser;
    }>('/api/auth/login', {
      method: 'POST',
      body: {
        identifier: input.identifier,
        password: input.password,
      },
    });
    if (res.ok && res.token) {
      setMemoryAuthToken(res.token);
      await refreshStore();
    }
    return {
      ok: Boolean(res.ok),
      error: res.error,
    };
  };

  const updateCustomerProfile: StoreContextValue['updateCustomerProfile'] = async (input) => {
    const res = await apiFetch<{ ok: boolean; user?: PublicUser; error?: string }>(
      '/api/profile',
      { method: 'PATCH', body: input }
    );
    if (res.ok && res.user) {
      setCurrentUser(res.user);
    }
    return { ok: Boolean(res.ok), error: res.error };
  };

  const logout = async () => {
    clearSensitiveUserState();
    await apiFetch('/api/auth/logout', { method: 'POST' });
    await refreshStore();
  };

  // Admin Auth
  const bootstrapAdmin: StoreContextValue['bootstrapAdmin'] = async (
    name,
    username,
    email,
    password
  ) => {
    clearSensitiveUserState();
    const res = await apiFetch<{ ok: boolean; token?: string; error?: string }>(
      '/api/admin/bootstrap',
      { method: 'POST', body: { name, username, email, password } }
    );
    if (res.ok && res.token) {
      setMemoryAuthToken(res.token);
      await refreshStore();
    }
    return { ok: Boolean(res.ok), error: res.error };
  };

  const loginAdmin: StoreContextValue['loginAdmin'] = async (input) => {
    clearSensitiveUserState();
    const res = await apiFetch<{ ok: boolean; token?: string; error?: string }>(
      '/api/admin/login',
      { method: 'POST', body: input }
    );
    if (res.ok && res.token) {
      setMemoryAuthToken(res.token);
      await refreshStore();
    }
    return { ok: Boolean(res.ok), error: res.error };
  };

  const updateAdminCredentials: StoreContextValue['updateAdminCredentials'] = async (input) => {
    const res = await apiFetch<{ ok: boolean; user?: PublicUser; error?: string }>(
      '/api/admin/credentials',
      { method: 'PATCH', body: input }
    );
    if (res.ok && res.user) {
      setCurrentUser(res.user);
    }
    return { ok: Boolean(res.ok), error: res.error };
  };

  const requestAdminRecovery: StoreContextValue['requestAdminRecovery'] = async (input) => {
    const res = await apiFetch<{
      ok: boolean;
      message?: string;
      error?: string;
      emailProviderMissing?: boolean;
    }>('/api/admin/recovery/request', {
      method: 'POST',
      body: input,
    });
    return {
      ok: Boolean(res.ok),
      message: res.message,
      error: res.error,
      emailProviderMissing: res.emailProviderMissing,
    };
  };

  const verifyAdminRecoveryToken: StoreContextValue['verifyAdminRecoveryToken'] = async (token) => {
    const res = await apiFetch<{
      ok: boolean;
      valid?: boolean;
      expired?: boolean;
      error?: string;
    }>(`/api/admin/recovery/verify?token=${encodeURIComponent(token)}`, {
      method: 'GET',
    });
    return {
      ok: Boolean(res.ok),
      valid: Boolean(res.valid),
      expired: res.expired,
      error: res.error,
    };
  };

  const resetAdminPasswordWithToken: StoreContextValue['resetAdminPasswordWithToken'] = async (
    input
  ) => {
    const res = await apiFetch<{ ok: boolean; message?: string; error?: string }>(
      '/api/admin/recovery/reset',
      {
        method: 'POST',
        body: input,
      }
    );
    return { ok: Boolean(res.ok), message: res.message, error: res.error };
  };

  // Delivery Boy Auth & Actions
  const registerDeliveryBoy: StoreContextValue['registerDeliveryBoy'] = async (input) => {
    clearSensitiveUserState();
    const res = await apiFetch<{
      ok: boolean;
      pendingApproval?: boolean;
      deliveryBoyId?: string;
      message?: string;
      token?: string;
      profile?: DeliveryBoyProfile;
      error?: string;
    }>('/api/delivery/register', { method: 'POST', body: input });
    if (res.ok && res.token) {
      setMemoryAuthToken(res.token);
      await refreshStore();
    }
    return {
      ok: Boolean(res.ok),
      error: res.error,
      pendingApproval: res.pendingApproval,
      deliveryBoyId: res.deliveryBoyId,
      message: res.message,
      profile: res.profile,
    };
  };

  const loginDeliveryBoy: StoreContextValue['loginDeliveryBoy'] = async (identifier, password) => {
    clearSensitiveUserState();
    const res = await apiFetch<{ ok: boolean; token?: string; error?: string }>(
      '/api/delivery/login',
      { method: 'POST', body: { identifier, password } }
    );
    if (res.ok && res.token) {
      setMemoryAuthToken(res.token);
      await refreshStore();
    }
    return { ok: Boolean(res.ok), error: res.error };
  };

  const respondToDeliveryAssignment: StoreContextValue['respondToDeliveryAssignment'] = async (
    orderId,
    accept,
    rejectReason
  ) => {
    const res = await apiFetch('/api/delivery/orders/' + encodeURIComponent(orderId) + '/respond', {
      method: 'POST',
      body: { accept, rejectReason },
    });
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), error: res.error };
  };

  const updateDeliveryStatusByRider: StoreContextValue['updateDeliveryStatusByRider'] = async (
    orderId,
    status,
    failureReason
  ) => {
    const res = await apiFetch('/api/delivery/orders/' + encodeURIComponent(orderId) + '/status', {
      method: 'POST',
      body: { status, failureReason },
    });
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), error: res.error };
  };

  const markDeliveryNotificationsRead = async () => {
    await apiFetch('/api/delivery/notifications/read', { method: 'POST' });
    setOrders((prev) => prev.map((o) => ({ ...o, deliveryNotificationUnread: false })));
  };

  // Coupons & Checkout & Orders
  const validateCouponCode: StoreContextValue['validateCouponCode'] = async (code, items) => {
    const res = await apiFetch<{
      ok?: boolean;
      valid: boolean;
      coupon?: Coupon;
      discountAmount: number;
      reason?: string;
      error?: string;
    }>('/api/coupons/validate', {
      method: 'POST',
      body: { code, items },
    });
    return {
      valid: Boolean(res.valid),
      coupon: res.coupon,
      discountAmount: Number(res.discountAmount || 0),
      reason: res.reason || res.error,
    };
  };

  const validateReferralCode: StoreContextValue['validateReferralCode'] = async (code) => {
    const res = await apiFetch<{
      valid: boolean;
      referrerName?: string;
      error?: string;
    }>(`/api/referrals/validate?code=${encodeURIComponent(code)}`, { method: 'GET' });
    return {
      valid: Boolean(res.valid),
      referrerName: res.referrerName,
      reason: res.error,
    };
  };

  const placeOrder: StoreContextValue['placeOrder'] = async (input) => {
    const res = await apiFetch<{ ok: boolean; order?: Order; user?: PublicUser; error?: string }>(
      '/api/orders',
      {
        method: 'POST',
        body: {
          ...input,
          items: cart,
        },
      }
    );
    if (res.ok && res.order) {
      setCart([]);
      await refreshStore();
      return { ok: true, order: res.order };
    }
    return { ok: false, error: res.error || 'Could not place order.' };
  };

  const createGatewayPaymentOrder: StoreContextValue['createGatewayPaymentOrder'] = async (
    input
  ) => {
    const res = await apiFetch<{
      ok: boolean;
      error?: string;
      gatewayNotConfigured?: boolean;
      alreadyPaid?: boolean;
      reused?: boolean;
      gateway?: PaymentGatewayProvider;
      gatewayMode?: 'test' | 'live';
      transaction?: PaymentTransaction;
      order?: Order;
      keyId?: string;
      gatewayOrderId?: string;
      paymentSessionId?: string;
      amount?: number;
      amountPaise?: number;
      currency?: string;
      prefill?: { name: string; email: string; contact: string; vpa?: string };
    }>('/api/payments/create-order', {
      method: 'POST',
      body: {
        ...input,
        items: cart,
      },
    });
    if (res.ok && res.alreadyPaid && res.order) {
      setCart([]);
      await refreshStore();
    }
    return res;
  };

  const verifyGatewayPayment: StoreContextValue['verifyGatewayPayment'] = async (input) => {
    const res = await apiFetch<{
      ok: boolean;
      paymentState?: 'captured' | 'pending' | 'failed';
      order?: Order;
      transaction?: PaymentTransaction;
      error?: string;
    }>('/api/payments/verify', {
      method: 'POST',
      body: input,
    });
    if (res.paymentState === 'captured' && res.order) {
      setCart([]);
      await refreshStore();
    }
    return res;
  };

  const pollPaymentStatus: StoreContextValue['pollPaymentStatus'] = async (transactionId) => {
    const res = await apiFetch<{
      ok: boolean;
      paymentState?: 'captured' | 'pending' | 'failed';
      order?: Order;
      transaction?: PaymentTransaction;
      error?: string;
    }>(`/api/payments/status/${encodeURIComponent(transactionId)}`, {
      method: 'GET',
    });
    if (res.paymentState === 'captured' && res.order) {
      setCart([]);
      await refreshStore();
    }
    return res;
  };

  const reportPaymentFailureOrCancel: StoreContextValue['reportPaymentFailureOrCancel'] = async (
    input
  ) => {
    const res = await apiFetch<{
      ok: boolean;
      paymentState?: 'captured' | 'pending' | 'failed';
      order?: Order;
      transaction?: PaymentTransaction;
      error?: string;
    }>('/api/payments/mark-failed', {
      method: 'POST',
      body: input,
    });
    if (res.paymentState === 'captured' && res.order) {
      setCart([]);
      await refreshStore();
    }
    return res;
  };

  const cancelCustomerOrder: StoreContextValue['cancelCustomerOrder'] = async (orderId, reason) => {
    const res = await apiFetch(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
      body: { reason },
    });
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), error: res.error };
  };

  const purchaseMemberCard: StoreContextValue['purchaseMemberCard'] = async (input) => {
    const res = await apiFetch<{ ok: boolean; card?: MemberCard; error?: string }>(
      '/api/member-cards',
      { method: 'POST', body: input }
    );
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), card: res.card, error: res.error };
  };

  const verifyMemberCardById: StoreContextValue['verifyMemberCardById'] = async (memberId) => {
    const res = await apiFetch<{ ok: boolean; card?: Partial<MemberCard>; error?: string }>(
      `/api/member-cards/verify?memberId=${encodeURIComponent(memberId)}`,
      { method: 'GET' }
    );
    return { ok: Boolean(res.ok), card: res.card, error: res.error };
  };

  const submitSupportTicket: StoreContextValue['submitSupportTicket'] = async (input) => {
    const res = await apiFetch<{ ok: boolean; ticket?: SupportTicket; error?: string }>(
      '/api/support',
      { method: 'POST', body: input }
    );
    if (res.ok && res.ticket && isAdmin) {
      setTickets((prev) => [res.ticket!, ...prev]);
    }
    return { ok: Boolean(res.ok), ticket: res.ticket, error: res.error };
  };

  // Lucky Wheel
  const spinLuckyWheel: StoreContextValue['spinLuckyWheel'] = async () => {
    const res = await apiFetch<{
      ok: boolean;
      error?: string;
      slice?: LuckyWheelSlice;
      spinRecord?: LuckyWheelSpinRecord;
      coupon?: Coupon | null;
      bonusCredited?: number;
      wheelStatus?: WheelStatusInfo;
      user?: PublicUser;
    }>('/api/wheel/spin', { method: 'POST' });
    if (res.ok) {
      await refreshStore();
    }
    return {
      ok: Boolean(res.ok),
      error: res.error,
      slice: res.slice,
      spinRecord: res.spinRecord,
      coupon: res.coupon,
      bonusCredited: res.bonusCredited,
    };
  };

  // Reels
  const toggleReelLike: StoreContextValue['toggleReelLike'] = async (reelId) => {
    const res = await apiFetch<{
      ok: boolean;
      liked?: boolean;
      likesCount?: number;
      error?: string;
    }>(`/api/reels/${encodeURIComponent(reelId)}/like`, { method: 'POST' });
    if (res.ok) {
      setReels((prev) =>
        prev.map((r) =>
          r.id === reelId
            ? {
                ...r,
                likedByMe: Boolean(res.liked),
                likesCount: Number(res.likesCount ?? r.likesCount),
              }
            : r
        )
      );
    }
    return res;
  };

  const recordReelShare = async (reelId: string) => {
    const res = await apiFetch<{ ok: boolean; sharesCount?: number }>(
      `/api/reels/${encodeURIComponent(reelId)}/share`,
      { method: 'POST' }
    );
    if (res.ok && typeof res.sharesCount === 'number') {
      setReels((prev) =>
        prev.map((r) => (r.id === reelId ? { ...r, sharesCount: res.sharesCount! } : r))
      );
    }
  };

  // Admin CRUD
  const addProduct: StoreContextValue['addProduct'] = async (p) => {
    const res = await apiFetch('/api/admin/products', { method: 'POST', body: p });
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), error: res.error };
  };

  const updateProduct: StoreContextValue['updateProduct'] = async (id, updates) => {
    const res = await apiFetch(`/api/admin/products/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: updates,
    });
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), error: res.error };
  };

  const deleteProduct = async (id: string) => {
    const res = await apiFetch(`/api/admin/products/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), error: res.error };
  };

  const resetDemoCatalog = async () => {
    await apiFetch('/api/admin/products/reset', { method: 'POST' });
    await refreshStore();
  };

  const addCategory: StoreContextValue['addCategory'] = async (name) => {
    const res = await apiFetch('/api/admin/categories', { method: 'POST', body: { name } });
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), error: res.error };
  };

  const renameCategory: StoreContextValue['renameCategory'] = async (oldName, newName) => {
    const res = await apiFetch('/api/admin/categories', {
      method: 'PUT',
      body: { oldName, newName },
    });
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), error: res.error };
  };

  const deleteCategory: StoreContextValue['deleteCategory'] = async (name) => {
    const res = await apiFetch(`/api/admin/categories/${encodeURIComponent(name)}`, {
      method: 'DELETE',
    });
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), error: res.error };
  };

  const updateStoreSettings: StoreContextValue['updateStoreSettings'] = async (settings) => {
    const res = await apiFetch('/api/admin/store-settings', { method: 'PUT', body: settings });
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), error: res.error };
  };

  const updateDeliveryChargeSettings: StoreContextValue['updateDeliveryChargeSettings'] = async (
    deliveryCharge,
    freeDeliveryThreshold
  ) => {
    const res = await apiFetch('/api/admin/delivery-charge', {
      method: 'PUT',
      body: { deliveryCharge, freeDeliveryThreshold },
    });
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), error: res.error };
  };

  const updateUpiSettings: StoreContextValue['updateUpiSettings'] = async (settings) => {
    const res = await apiFetch('/api/admin/upi-settings', { method: 'PUT', body: settings });
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), error: res.error };
  };

  const updatePaymentSettings: StoreContextValue['updatePaymentSettings'] = async (input) => {
    const res = await apiFetch<{
      ok: boolean;
      paymentSettings?: PaymentSettingsPublic;
      error?: string;
    }>('/api/admin/payment-settings', { method: 'PUT', body: input });
    if (res.ok) await refreshStore();
    return {
      ok: Boolean(res.ok),
      paymentSettings: res.paymentSettings,
      error: res.error,
    };
  };

  const clearGatewaySecrets: StoreContextValue['clearGatewaySecrets'] = async (gateway) => {
    const res = await apiFetch('/api/admin/payment-settings/clear-secrets', {
      method: 'POST',
      body: { gateway },
    });
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), error: res.error };
  };

  const processPaymentRefund: StoreContextValue['processPaymentRefund'] = async (
    transactionId,
    input
  ) => {
    const res = await apiFetch<{
      ok: boolean;
      transaction?: PaymentTransaction;
      order?: Order;
      error?: string;
    }>(`/api/admin/payments/${encodeURIComponent(transactionId)}/refund`, {
      method: 'POST',
      body: input || {},
    });
    if (res.ok) await refreshStore();
    return {
      ok: Boolean(res.ok),
      transaction: res.transaction,
      order: res.order,
      error: res.error,
    };
  };

  const updateOrderStatus = async (orderId: string, status: OrderStatus) => {
    await apiFetch(`/api/admin/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PUT',
      body: { status },
    });
    await refreshStore();
  };

  const updateOrderPaymentStatus = async (orderId: string, paymentStatus: PaymentStatus) => {
    await apiFetch(`/api/admin/orders/${encodeURIComponent(orderId)}/payment-status`, {
      method: 'PUT',
      body: { paymentStatus },
    });
    await refreshStore();
  };

  const updateOrderTracking = async (
    orderId: string,
    trackingCourier: string,
    trackingNumber: string,
    estimatedDeliveryDate?: string
  ) => {
    await apiFetch(`/api/admin/orders/${encodeURIComponent(orderId)}/tracking`, {
      method: 'PUT',
      body: { trackingCourier, trackingNumber, estimatedDeliveryDate },
    });
    await refreshStore();
  };

  const updateOrderVideo = async (orderId: string, videoUrl: string, uploadedVideoName?: string) => {
    await apiFetch(`/api/admin/orders/${encodeURIComponent(orderId)}/video`, {
      method: 'PUT',
      body: { videoUrl, uploadedVideoName },
    });
    await refreshStore();
  };

  const assignDeliveryBoyToOrder: StoreContextValue['assignDeliveryBoyToOrder'] = async (
    orderId,
    deliveryBoyId,
    customFee
  ) => {
    const res = await apiFetch(`/api/admin/orders/${encodeURIComponent(orderId)}/assign-delivery`, {
      method: 'POST',
      body: { deliveryBoyId, deliveryFee: customFee },
    });
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), error: res.error };
  };

  const deleteOrder = async (orderId: string) => {
    await apiFetch(`/api/admin/orders/${encodeURIComponent(orderId)}`, { method: 'DELETE' });
    await refreshStore();
  };

  const updateTicketStatus = async (ticketId: string, status: 'Open' | 'Resolved') => {
    await apiFetch(`/api/admin/tickets/${encodeURIComponent(ticketId)}`, {
      method: 'PUT',
      body: { status },
    });
    await refreshStore();
  };

  const approveDeliveryBoy = async (id: string) => {
    await apiFetch(`/api/admin/delivery-boys/${encodeURIComponent(id)}/approve`, { method: 'POST' });
    await refreshStore();
  };

  const rejectDeliveryBoy = async (id: string) => {
    await apiFetch(`/api/admin/delivery-boys/${encodeURIComponent(id)}/reject`, { method: 'POST' });
    await refreshStore();
  };

  const toggleDeliveryBoyActive = async (id: string) => {
    await apiFetch(`/api/admin/delivery-boys/${encodeURIComponent(id)}/toggle`, { method: 'POST' });
    await refreshStore();
  };

  const updateDeliveryBoyFee = async (id: string, fee: number) => {
    await apiFetch(`/api/admin/delivery-boys/${encodeURIComponent(id)}/fee`, {
      method: 'PUT',
      body: { fee },
    });
    await refreshStore();
  };

  const updateMemberCardConfig: StoreContextValue['updateMemberCardConfig'] = async (config) => {
    const res = await apiFetch('/api/admin/member-card-config', { method: 'PUT', body: config });
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), error: res.error };
  };

  const adminCreateMemberCard: StoreContextValue['adminCreateMemberCard'] = async (input) => {
    const res = await apiFetch('/api/admin/member-cards', { method: 'POST', body: input });
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), error: res.error };
  };

  const adminUpdateMemberCard: StoreContextValue['adminUpdateMemberCard'] = async (id, updates) => {
    const res = await apiFetch(`/api/admin/member-cards/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: updates,
    });
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), error: res.error };
  };

  const adminApproveMemberCard = async (id: string) => {
    await apiFetch(`/api/admin/member-cards/${encodeURIComponent(id)}/approve`, { method: 'POST' });
    await refreshStore();
  };

  const adminDeleteMemberCard = async (id: string) => {
    await apiFetch(`/api/admin/member-cards/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await refreshStore();
  };

  const createOffer: StoreContextValue['createOffer'] = async (offer) => {
    const res = await apiFetch('/api/admin/offers', { method: 'POST', body: offer });
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), error: res.error };
  };

  const updateOffer: StoreContextValue['updateOffer'] = async (id, updates) => {
    const res = await apiFetch(`/api/admin/offers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: updates,
    });
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), error: res.error };
  };

  const deleteOffer = async (id: string) => {
    await apiFetch(`/api/admin/offers/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await refreshStore();
  };

  const issueCoupon: StoreContextValue['issueCoupon'] = async (input) => {
    const res = await apiFetch<{ ok: boolean; coupon?: Coupon; error?: string }>(
      '/api/admin/coupons',
      { method: 'POST', body: input }
    );
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), coupon: res.coupon, error: res.error };
  };

  const cancelCoupon = async (couponId: string) => {
    await apiFetch(`/api/admin/coupons/${encodeURIComponent(couponId)}/cancel`, {
      method: 'PUT',
    });
    await refreshStore();
  };

  const updateLuckyWheelSettings: StoreContextValue['updateLuckyWheelSettings'] = async (
    settings
  ) => {
    const res = await apiFetch('/api/admin/lucky-wheel', { method: 'PUT', body: settings });
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), error: res.error };
  };

  const createReel: StoreContextValue['createReel'] = async (input) => {
    const res = await apiFetch<{ ok: boolean; reel?: ProductReel; error?: string }>(
      '/api/admin/reels',
      { method: 'POST', body: input }
    );
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), reel: res.reel, error: res.error };
  };

  const updateReel: StoreContextValue['updateReel'] = async (id, updates) => {
    const res = await apiFetch(`/api/admin/reels/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: updates,
    });
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), error: res.error };
  };

  const deleteReel = async (id: string) => {
    await apiFetch(`/api/admin/reels/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await refreshStore();
  };

  const updateReferralSettings: StoreContextValue['updateReferralSettings'] = async (settings) => {
    const res = await apiFetch('/api/admin/referral-settings', { method: 'PUT', body: settings });
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), error: res.error };
  };

  const toggleUserReferralSuspension = async (userId: string, suspended: boolean, reason?: string) => {
    await apiFetch(`/api/admin/referrals/users/${encodeURIComponent(userId)}/suspend`, {
      method: 'POST',
      body: { suspended, reason },
    });
    await refreshStore();
  };

  const reverseReferralReward: StoreContextValue['reverseReferralReward'] = async (
    referralId,
    reason
  ) => {
    const res = await apiFetch(`/api/admin/referrals/${encodeURIComponent(referralId)}/reverse`, {
      method: 'POST',
      body: { reason },
    });
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), error: res.error };
  };

  const markReferralFraudulent: StoreContextValue['markReferralFraudulent'] = async (
    referralId,
    reason,
    suspendUser
  ) => {
    const res = await apiFetch(`/api/admin/referrals/${encodeURIComponent(referralId)}/fraud`, {
      method: 'POST',
      body: { reason, suspendUser },
    });
    if (res.ok) await refreshStore();
    return { ok: Boolean(res.ok), error: res.error };
  };

  return (
    <StoreContext.Provider
      value={{
        isReady,
        refreshStore,
        products,
        categories,
        reviews,
        getProductReviews,
        getProductRatingStats,
        addProductReview,
        cart,
        wishlistIds,
        wishlistProducts,
        toggleWishlist,
        isInWishlist,
        recentlyViewedIds,
        recentlyViewedProducts,
        recordProductView,
        deliveryLocation,
        setDeliveryLocation,
        pendingAuthRedirect,
        setPendingAuthRedirect,
        orders,
        customerOrders,
        memberCards,
        customerOwnedCards,
        activeMemberCard,
        pendingMemberCard,
        memberCardConfig,
        offers,
        coupons,
        myUnusedCoupons,
        validateCouponCode,
        luckyWheelSettings,
        wheelStatus,
        wheelSpins,
        spinLuckyWheel,
        reels,
        toggleReelLike,
        recordReelShare,
        deliveryBoys,
        currentDeliveryBoy,
        deliveryAssignedOrders,
        unreadDeliveryAssignmentCount,
        tickets,
        upiSettings,
        paymentSettings,
        paymentTransactions,
        storeSettings,
        currentUser,
        isAdmin,
        hasAdminAccount,
        hasEnvAdminPasscode,
        otpProviderConfigured,
        otpProviderName,
        emailProviderConfigured,
        cartCount,
        cartSubtotal,
        referralSettings,
        referrals,
        bonusTransactions,
        customerAccounts,
        pendingReferralCode,
        setPendingReferralCode,
        validateReferralCode,
        myReferrals,
        myReferralSourceRecord,
        myBonusTransactions,
        myBonusBalance,
        myTotalBonusEarned,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        registerCustomer,
        loginCustomer,
        updateCustomerProfile,
        logout,
        bootstrapAdmin,
        loginAdmin,
        updateAdminCredentials,
        requestAdminRecovery,
        verifyAdminRecoveryToken,
        resetAdminPasswordWithToken,
        registerDeliveryBoy,
        loginDeliveryBoy,
        respondToDeliveryAssignment,
        updateDeliveryStatusByRider,
        markDeliveryNotificationsRead,
        placeOrder,
        createGatewayPaymentOrder,
        verifyGatewayPayment,
        pollPaymentStatus,
        reportPaymentFailureOrCancel,
        cancelCustomerOrder,
        purchaseMemberCard,
        verifyMemberCardById,
        submitSupportTicket,
        addProduct,
        updateProduct,
        deleteProduct,
        resetDemoCatalog,
        addCategory,
        renameCategory,
        deleteCategory,
        updateStoreSettings,
        updateDeliveryChargeSettings,
        updateUpiSettings,
        updatePaymentSettings,
        clearGatewaySecrets,
        processPaymentRefund,
        updateOrderStatus,
        updateOrderPaymentStatus,
        updateOrderTracking,
        updateOrderVideo,
        assignDeliveryBoyToOrder,
        deleteOrder,
        updateTicketStatus,
        approveDeliveryBoy,
        rejectDeliveryBoy,
        toggleDeliveryBoyActive,
        updateDeliveryBoyFee,
        updateMemberCardConfig,
        adminCreateMemberCard,
        adminUpdateMemberCard,
        adminApproveMemberCard,
        adminDeleteMemberCard,
        createOffer,
        updateOffer,
        deleteOffer,
        issueCoupon,
        cancelCoupon,
        updateLuckyWheelSettings,
        createReel,
        updateReel,
        deleteReel,
        updateReferralSettings,
        toggleUserReferralSuspension,
        reverseReferralReward,
        markReferralFraudulent,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
