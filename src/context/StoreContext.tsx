import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_CATEGORIES, HERO_BANNER_IMAGE, INITIAL_PRODUCTS } from '../data/seedCatalog';
import {
  BonusTransaction,
  CartItem,
  DeliveryAssignmentStatus,
  DeliveryBoyProfile,
  LiveSellConfig,
  MemberCard,
  MemberCardStatus,
  Order,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Product,
  ProductReview,
  PublicUser,
  ReferralRecord,
  ReferralSettings,
  ShippingAddress,
  StoredUserAccount,
  StoreSettings,
  SupportTicket,
  UpiSettings,
} from '../types/store';
import { generateSalt, hashPassword, verifyPassword } from '../utils/crypto';
import {
  addOneYearIsoDate,
  calculateMemberCardDiscount,
  calculateShipping,
  calculateUpiDiscount,
  getTodayIsoDate,
  isGoalparaDistrictAddress,
  isMemberCardCurrentlyValid,
  isSafeExternalUrl,
  isSafeImageSource,
  isValidIndianMobile,
  isValidIndianPinCode,
  MEMBER_CARD_PRICE,
  validateGoalparaDeliveryLocationInput,
  validateUpiTransaction,
} from '../utils/format';
import { preloadAllStoredImages } from '../utils/imageStorage';
import { deleteVideoFile } from '../utils/videoStorage';

const STORAGE_KEYS = {
  PRODUCTS: 'nimo_products_v1',
  CATEGORIES: 'nimo_categories_v1',
  CART: 'nimo_cart_v1',
  ORDERS: 'nimo_orders_v1',
  USERS: 'nimo_users_v1',
  SESSION_USER_ID: 'nimo_session_user_id_v1',
  TICKETS: 'nimo_tickets_v1',
  UPI_SETTINGS: 'nimo_upi_settings_v1',
  LIVE_SELL: 'nimo_live_sell_v1',
  STORE_SETTINGS: 'nimo_store_settings_v1',
  MEMBER_CARDS: 'nimo_member_cards_v1',
  DEVICE_CARD_IDS: 'nimo_device_card_ids_v1',
  DELIVERY_BOYS: 'nimo_delivery_boys_v1',
  WISHLIST: 'nimo_wishlist_v1',
  REVIEWS: 'nimo_reviews_v1',
  RECENTLY_VIEWED: 'nimo_recently_viewed_v1',
  DELIVERY_LOCATION: 'nimo_delivery_location_v1',
  OTHERS_CAT_MIGRATED: 'nimo_others_cat_migrated_v1',
  REFERRAL_SETTINGS: 'nimo_referral_settings_v1',
  REFERRALS: 'nimo_referrals_v1',
  BONUS_TRANSACTIONS: 'nimo_bonus_transactions_v1',
  PENDING_REFERRAL_CODE: 'nimo_pending_referral_code_v1',
} as const;

export const DEFAULT_UPI_QR_PATH =
  '/assets/aistudio/Screenshot_2026-12-03-20-05-25-419_com.phonepe.app-edit_d3e23532.jpg';

const DEFAULT_UPI_SETTINGS: UpiSettings = {
  qrImageUrl: DEFAULT_UPI_QR_PATH,
  upiId: '',
  merchantName: 'Nimo Fashion',
};

const DEFAULT_LIVE_SELL: LiveSellConfig = {
  active: true,
  title: 'Studio Live Drop',
  description:
    'Featured clothing and footwear straight from our Takimari Kamarpara Bazzar studio. Delivery across Goalpara district with 3% instant UPI discount.',
  liveStreamUrl: '',
  productIds: ['nimo-shirt-01', 'nimo-tshirt-01', 'nimo-jeans-01', 'nimo-shoes-01'],
  updatedAt: '2026-12-03T10:00:00.000Z',
};

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  heroKicker: 'Nimo Studio · India Collection',
  heroHeadline: 'Tailored essentials built for everyday India.',
  heroSubtitle:
    'Breathable linens, heavyweight combed cotton, and selvedge denim crafted for modern city wardrobes.',
  heroImageUrl: HERO_BANNER_IMAGE,
  whatsappNumber: '9395433499',
  supportEmail: 'care@nimofashion.in',
  storeLocation: 'Takimari Kamarpara Bazzar, Lakhipur, Goalpara, Assam 783129, India',
  deliveryCharge: 0,
  freeDeliveryThreshold: 0,
};

export const DEFAULT_REFERRAL_SETTINGS: ReferralSettings = {
  enabled: true,
  referrerBonusAmount: 100,
  refereeBonusAmount: 50,
  minimumEligibleOrderAmount: 499,
  qualifyingTrigger: 'Delivered',
  requireVerifiedPaymentForReward: true,
  minOrderToRedeemBonus: 0,
  maxBonusUsagePercentPerOrder: 50,
  rewardNote:
    'Invite friends to Nimo. You earn your wallet bonus once your friend completes their first eligible order.',
};

const REF_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateUniqueReferralCode(
  name: string,
  existingUsers: StoredUserAccount[]
): string {
  const letters = name
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase()
    .slice(0, 3)
    .padEnd(2, 'X');
  for (let attempt = 0; attempt < 30; attempt++) {
    let suffix = '';
    for (let i = 0; i < 4; i++) {
      suffix += REF_CODE_CHARS[Math.floor(Math.random() * REF_CODE_CHARS.length)];
    }
    const candidate = `NIMO${letters}${suffix}`;
    if (!existingUsers.some((u) => u.referralCode?.toUpperCase() === candidate)) {
      return candidate;
    }
  }
  return `NIMO${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

function safeReadStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteStorage<T>(key: string, value: T): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function toPublicUser(user: StoredUserAccount): PublicUser {
  const { passwordHash: _ph, salt: _s, ...rest } = user;
  return rest;
}

interface StoreContextValue {
  isReady: boolean;
  storageWarning: string | null;
  products: Product[];
  categories: string[];
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  cartShipping: number;
  cartTotal: number;
  orders: Order[];
  customerOrders: Order[];
  tickets: SupportTicket[];
  currentUser: PublicUser | null;
  hasAdminAccount: boolean;
  isAdmin: boolean;
  upiSettings: UpiSettings;
  liveSell: LiveSellConfig;
  liveSellProducts: Product[];
  storeSettings: StoreSettings;
  memberCards: MemberCard[];
  deviceCardIds: string[];
  activeMemberCard: MemberCard | null;
  pendingMemberCard: MemberCard | null;
  deliveryBoys: DeliveryBoyProfile[];
  isDeliveryBoy: boolean;
  currentDeliveryBoy: DeliveryBoyProfile | null;
  deliveryAssignedOrders: Order[];
  unreadDeliveryNotificationsCount: number;
  wishlistIds: string[];
  reviews: ProductReview[];
  recentlyViewedIds: string[];
  deliveryLocation: string;
  referralSettings: ReferralSettings;
  referrals: ReferralRecord[];
  myReferrals: ReferralRecord[];
  myReferralSourceRecord: ReferralRecord | null;
  bonusTransactions: BonusTransaction[];
  myBonusTransactions: BonusTransaction[];
  customerAccounts: PublicUser[];
  pendingReferralCode: string | null;
  setPendingReferralCode: (code: string | null) => void;
  validateReferralCode: (code: string) => {
    valid: boolean;
    referrerName?: string;
    code?: string;
    error?: string;
  };

  // Cart Actions
  addToCart: (
    product: Product,
    size: string,
    colorName: string,
    colorHex: string,
    quantity?: number
  ) => { ok: boolean; error?: string };
  updateCartQuantity: (cartItemId: string, quantity: number) => void;
  removeFromCart: (cartItemId: string) => void;
  clearCart: () => void;

  // Checkout & Orders
  placeOrder: (
    address: ShippingAddress,
    paymentMethod: PaymentMethod,
    upiTransactionId?: string,
    memberCardId?: string,
    bonusAmountToUse?: number
  ) => { ok: boolean; order?: Order; error?: string };
  cancelCustomerOrder: (
    orderId: string,
    reason?: string,
    deviceOrderIds?: string[]
  ) => { ok: boolean; error?: string };
  findOrderById: (orderId: string) => Order | undefined;

  // Member Card (₹151 · 10% Offer · 1 Year Validity)
  purchaseMemberCard: (input: {
    customerName: string;
    mobile: string;
    email: string;
    addressLine: string;
    state: string;
    district: string;
    pinCode: string;
    paymentMethod: PaymentMethod;
    upiTransactionId?: string;
  }) => { ok: boolean; card?: MemberCard; error?: string };
  findMemberCardByMemberId: (memberId: string) => MemberCard | undefined;

  // Auth Actions
  registerCustomer: (input: {
    name: string;
    email: string;
    phone: string;
    password: string;
    referralCode?: string;
  }) => Promise<{
    ok: boolean;
    joinedViaReferral?: boolean;
    referrerName?: string;
    error?: string;
  }>;
  registerDeliveryBoy: (input: {
    fullName: string;
    mobile: string;
    email?: string;
    password: string;
    profilePhotoUrl?: string;
    address: string;
    aadhaarNumber: string;
    drivingLicenceNumber?: string;
  }) => Promise<{ ok: boolean; profile?: DeliveryBoyProfile; error?: string }>;
  loginAccount: (
    identifier: string,
    password: string
  ) => Promise<{ ok: boolean; user?: PublicUser; error?: string }>;
  setupInitialAdmin: (input: {
    name: string;
    email: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
  saveCustomerAddress: (address: ShippingAddress) => void;
  updateCustomerProfile: (input: {
    name: string;
    phone: string;
  }) => { ok: boolean; error?: string };

  // Wishlist, Reviews & Location
  toggleWishlist: (productId: string) => void;
  addProductReview: (input: {
    productId: string;
    authorName: string;
    rating: number;
    comment: string;
  }) => { ok: boolean; review?: ProductReview; error?: string };
  recordProductView: (productId: string) => void;
  setDeliveryLocation: (location: string) => void;

  // Delivery Boy Actions
  respondToDeliveryAssignment: (
    orderId: string,
    accept: boolean,
    rejectReason?: string
  ) => { ok: boolean; error?: string };
  updateDeliveryStatusByRider: (
    orderId: string,
    nextStatus: Extract<
      DeliveryAssignmentStatus,
      'Accepted' | 'Picked Up' | 'Out for Delivery' | 'Delivered' | 'Failed'
    >,
    failureReason?: string
  ) => { ok: boolean; error?: string };
  markDeliveryNotificationsRead: () => void;

  // Support
  submitSupportTicket: (input: {
    name: string;
    contact: string;
    orderId?: string;
    topic: string;
    message: string;
  }) => { ok: boolean; ticket?: SupportTicket; error?: string };

  // Admin Actions
  addProduct: (product: Omit<Product, 'id' | 'createdAt'>) => { ok: boolean; error?: string };
  updateProduct: (id: string, updates: Partial<Omit<Product, 'id' | 'createdAt'>>) => {
    ok: boolean;
    error?: string;
  };
  deleteProduct: (id: string) => { ok: boolean; error?: string };
  updateOrderStatus: (orderId: string, status: OrderStatus) => { ok: boolean; error?: string };
  updateOrderPaymentStatus: (
    orderId: string,
    paymentStatus: PaymentStatus
  ) => { ok: boolean; error?: string };
  updateOrderTracking: (
    orderId: string,
    trackingCourier: string,
    trackingNumber: string
  ) => { ok: boolean; error?: string };
  updateOrderVideo: (
    orderId: string,
    videoUrl: string,
    uploadedVideoName?: string
  ) => { ok: boolean; error?: string };
  deleteOrder: (orderId: string) => { ok: boolean; error?: string };
  updateUpiSettings: (settings: UpiSettings) => { ok: boolean; error?: string };
  updateLiveSell: (config: {
    active: boolean;
    title: string;
    description: string;
    liveStreamUrl: string;
    uploadedVideoName?: string;
    productIds: string[];
  }) => { ok: boolean; error?: string };
  toggleLiveSellProduct: (productId: string) => { ok: boolean; error?: string };
  updateStoreSettings: (settings: StoreSettings) => { ok: boolean; error?: string };
  updateDeliveryChargeSettings: (
    deliveryCharge: number,
    freeDeliveryThreshold?: number
  ) => { ok: boolean; error?: string };
  updateSupportTicketStatus: (
    ticketId: string,
    status: 'Open' | 'Resolved'
  ) => { ok: boolean; error?: string };
  issueMemberCardByAdmin: (input: {
    customerName: string;
    mobile?: string;
    memberId: string;
    issueDate: string;
    validDate: string;
    status: MemberCardStatus;
    paymentStatus: PaymentStatus;
  }) => { ok: boolean; card?: MemberCard; error?: string };
  updateMemberCardByAdmin: (
    cardId: string,
    updates: {
      customerName: string;
      mobile?: string;
      memberId: string;
      issueDate: string;
      validDate: string;
      status: MemberCardStatus;
      paymentStatus: PaymentStatus;
    }
  ) => { ok: boolean; error?: string };
  approveMemberCardByAdmin: (cardId: string) => { ok: boolean; error?: string };
  deleteMemberCard: (cardId: string) => { ok: boolean; error?: string };
  approveDeliveryBoy: (profileId: string) => { ok: boolean; error?: string };
  rejectDeliveryBoy: (profileId: string) => { ok: boolean; error?: string };
  toggleDeliveryBoyActive: (profileId: string) => { ok: boolean; error?: string };
  updateDeliveryBoyFee: (profileId: string, fee: number) => { ok: boolean; error?: string };
  assignOrderToDeliveryBoy: (
    orderId: string,
    deliveryBoyId: string,
    deliveryFee?: number
  ) => { ok: boolean; error?: string };
  addCategory: (name: string) => { ok: boolean; error?: string };
  renameCategory: (oldName: string, newName: string) => { ok: boolean; error?: string };
  deleteCategory: (name: string) => { ok: boolean; error?: string };
  resetDemoCatalog: () => void;

  // Referral & Bonus Admin Actions
  updateReferralSettings: (settings: ReferralSettings) => { ok: boolean; error?: string };
  toggleUserReferralSuspension: (
    userId: string,
    suspended: boolean,
    reason?: string
  ) => { ok: boolean; error?: string };
  reverseReferralReward: (
    referralId: string,
    reason?: string
  ) => { ok: boolean; error?: string };
  rejectReferralAsFraud: (
    referralId: string,
    reason?: string,
    suspendUser?: boolean
  ) => { ok: boolean; error?: string };
}

const StoreContext = createContext<StoreContextValue | undefined>(undefined);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [isReady, setIsReady] = useState(false);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<string[]>(DEFAULT_CATEGORIES);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [users, setUsers] = useState<StoredUserAccount[]>([]);
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [upiSettings, setUpiSettings] = useState<UpiSettings>(DEFAULT_UPI_SETTINGS);
  const [liveSell, setLiveSell] = useState<LiveSellConfig>(DEFAULT_LIVE_SELL);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [memberCards, setMemberCards] = useState<MemberCard[]>([]);
  const [deviceCardIds, setDeviceCardIds] = useState<string[]>([]);
  const [deliveryBoys, setDeliveryBoys] = useState<DeliveryBoyProfile[]>([]);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>([]);
  const [deliveryLocation, setDeliveryLocationState] = useState<string>('Takimari');
  const [referralSettings, setReferralSettings] = useState<ReferralSettings>(
    DEFAULT_REFERRAL_SETTINGS
  );
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [bonusTransactions, setBonusTransactions] = useState<BonusTransaction[]>([]);
  const [pendingReferralCode, setPendingReferralCodeState] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await preloadAllStoredImages();
      if (cancelled) return;

      const storedProducts = safeReadStorage<Product[] | null>(STORAGE_KEYS.PRODUCTS, null);
      const storedCategories = safeReadStorage<string[] | null>(STORAGE_KEYS.CATEGORIES, null);
      const storedCart = safeReadStorage<CartItem[]>(STORAGE_KEYS.CART, []);
      const storedOrders = safeReadStorage<Order[]>(STORAGE_KEYS.ORDERS, []);
      const storedUsers = safeReadStorage<StoredUserAccount[]>(STORAGE_KEYS.USERS, []);
      const storedSession = safeReadStorage<string | null>(STORAGE_KEYS.SESSION_USER_ID, null);
      const storedTickets = safeReadStorage<SupportTicket[]>(STORAGE_KEYS.TICKETS, []);
      const storedUpi = safeReadStorage<UpiSettings | null>(STORAGE_KEYS.UPI_SETTINGS, null);
      const storedLiveSell = safeReadStorage<LiveSellConfig | null>(STORAGE_KEYS.LIVE_SELL, null);
      const storedStoreSettings = safeReadStorage<StoreSettings | null>(
        STORAGE_KEYS.STORE_SETTINGS,
        null
      );
      const storedMemberCards = safeReadStorage<MemberCard[]>(STORAGE_KEYS.MEMBER_CARDS, []);
      const storedDeviceCardIds = safeReadStorage<string[]>(STORAGE_KEYS.DEVICE_CARD_IDS, []);
      const storedDeliveryBoys = safeReadStorage<DeliveryBoyProfile[]>(
        STORAGE_KEYS.DELIVERY_BOYS,
        []
      );
      const storedWishlist = safeReadStorage<string[]>(STORAGE_KEYS.WISHLIST, []);
      const storedReviews = safeReadStorage<ProductReview[]>(STORAGE_KEYS.REVIEWS, []);
      const storedRecentlyViewed = safeReadStorage<string[]>(
        STORAGE_KEYS.RECENTLY_VIEWED,
        []
      );
      const storedLocation = safeReadStorage<string>(
        STORAGE_KEYS.DELIVERY_LOCATION,
        'Takimari'
      );
      const storedReferralSettings = safeReadStorage<ReferralSettings | null>(
        STORAGE_KEYS.REFERRAL_SETTINGS,
        null
      );
      const storedReferrals = safeReadStorage<ReferralRecord[]>(STORAGE_KEYS.REFERRALS, []);
      const storedBonusTransactions = safeReadStorage<BonusTransaction[]>(
        STORAGE_KEYS.BONUS_TRANSACTIONS,
        []
      );
      const storedPendingRef = safeReadStorage<string | null>(
        STORAGE_KEYS.PENDING_REFERRAL_CODE,
        null
      );

      // Capture ?ref= from referral link URL if present
      let urlRefCode: string | null = null;
      try {
        const params = new URLSearchParams(window.location.search);
        const rawRef = params.get('ref');
        if (rawRef) {
          const cleaned = rawRef.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
          if (cleaned.length >= 4 && cleaned.length <= 24) {
            urlRefCode = cleaned;
          }
        }
      } catch {
        // Ignore URL parsing issues
      }

      // Backfill unique referral codes & wallet defaults for any existing customer accounts
      const hydratedUsers: StoredUserAccount[] = [];
      for (const u of Array.isArray(storedUsers) ? storedUsers : []) {
        const nextUser: StoredUserAccount = {
          ...u,
          bonusBalance: typeof u.bonusBalance === 'number' ? Math.max(0, u.bonusBalance) : 0,
          totalBonusEarned:
            typeof u.totalBonusEarned === 'number' ? Math.max(0, u.totalBonusEarned) : 0,
        };
        if (nextUser.role === 'customer' && !nextUser.referralCode) {
          nextUser.referralCode = generateUniqueReferralCode(nextUser.name, hydratedUsers);
        }
        hydratedUsers.push(nextUser);
      }

      setProducts(storedProducts && storedProducts.length > 0 ? storedProducts : INITIAL_PRODUCTS);
      const othersMigrated = safeReadStorage<boolean>(STORAGE_KEYS.OTHERS_CAT_MIGRATED, false);
      let resolvedCategories =
        storedCategories && storedCategories.length > 0 ? storedCategories : DEFAULT_CATEGORIES;
      if (
        !othersMigrated &&
        !resolvedCategories.some((c) => c.toLowerCase() === 'others')
      ) {
        resolvedCategories = [...resolvedCategories, 'Others'];
      }
      if (!othersMigrated) {
        safeWriteStorage(STORAGE_KEYS.OTHERS_CAT_MIGRATED, true);
      }
      setCategories(resolvedCategories);
      setCart(storedCart);
      setOrders(storedOrders);
      setUsers(hydratedUsers);
      setSessionUserId(storedSession);
      setTickets(storedTickets);
      setUpiSettings(storedUpi && storedUpi.qrImageUrl ? storedUpi : DEFAULT_UPI_SETTINGS);
      setLiveSell(
        storedLiveSell && typeof storedLiveSell.active === 'boolean'
          ? storedLiveSell
          : DEFAULT_LIVE_SELL
      );
      setStoreSettings(
        storedStoreSettings && storedStoreSettings.heroHeadline
          ? {
              ...DEFAULT_STORE_SETTINGS,
              ...storedStoreSettings,
              deliveryCharge:
                typeof storedStoreSettings.deliveryCharge === 'number'
                  ? storedStoreSettings.deliveryCharge
                  : 0,
              freeDeliveryThreshold:
                typeof storedStoreSettings.freeDeliveryThreshold === 'number'
                  ? storedStoreSettings.freeDeliveryThreshold
                  : 0,
            }
          : DEFAULT_STORE_SETTINGS
      );
      setMemberCards(Array.isArray(storedMemberCards) ? storedMemberCards : []);
      setDeviceCardIds(Array.isArray(storedDeviceCardIds) ? storedDeviceCardIds : []);
      setDeliveryBoys(Array.isArray(storedDeliveryBoys) ? storedDeliveryBoys : []);
      setWishlistIds(Array.isArray(storedWishlist) ? storedWishlist : []);
      setReviews(Array.isArray(storedReviews) ? storedReviews : []);
      setRecentlyViewedIds(
        Array.isArray(storedRecentlyViewed) ? storedRecentlyViewed : []
      );
      setDeliveryLocationState(
        typeof storedLocation === 'string' &&
          validateGoalparaDeliveryLocationInput(storedLocation).valid
          ? storedLocation.trim()
          : 'Takimari'
      );
      setReferralSettings(
        storedReferralSettings && typeof storedReferralSettings.referrerBonusAmount === 'number'
          ? { ...DEFAULT_REFERRAL_SETTINGS, ...storedReferralSettings }
          : DEFAULT_REFERRAL_SETTINGS
      );
      setReferrals(Array.isArray(storedReferrals) ? storedReferrals : []);
      setBonusTransactions(
        Array.isArray(storedBonusTransactions) ? storedBonusTransactions : []
      );
      setPendingReferralCodeState(
        urlRefCode || (typeof storedPendingRef === 'string' && storedPendingRef ? storedPendingRef : null)
      );
      setIsReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isReady) return;
    if (!safeWriteStorage(STORAGE_KEYS.PRODUCTS, products)) {
      setStorageWarning('Device storage is nearly full. Try uploading a smaller product image.');
    } else {
      setStorageWarning(null);
    }
  }, [products, isReady]);

  useEffect(() => {
    if (isReady) safeWriteStorage(STORAGE_KEYS.CATEGORIES, categories);
  }, [categories, isReady]);

  useEffect(() => {
    if (isReady) safeWriteStorage(STORAGE_KEYS.CART, cart);
  }, [cart, isReady]);

  useEffect(() => {
    if (isReady) safeWriteStorage(STORAGE_KEYS.ORDERS, orders);
  }, [orders, isReady]);

  useEffect(() => {
    if (isReady) safeWriteStorage(STORAGE_KEYS.USERS, users);
  }, [users, isReady]);

  useEffect(() => {
    if (isReady) safeWriteStorage(STORAGE_KEYS.SESSION_USER_ID, sessionUserId);
  }, [sessionUserId, isReady]);

  useEffect(() => {
    if (isReady) safeWriteStorage(STORAGE_KEYS.TICKETS, tickets);
  }, [tickets, isReady]);

  useEffect(() => {
    if (isReady) safeWriteStorage(STORAGE_KEYS.UPI_SETTINGS, upiSettings);
  }, [upiSettings, isReady]);

  useEffect(() => {
    if (isReady) safeWriteStorage(STORAGE_KEYS.LIVE_SELL, liveSell);
  }, [liveSell, isReady]);

  useEffect(() => {
    if (isReady) safeWriteStorage(STORAGE_KEYS.STORE_SETTINGS, storeSettings);
  }, [storeSettings, isReady]);

  useEffect(() => {
    if (isReady) safeWriteStorage(STORAGE_KEYS.MEMBER_CARDS, memberCards);
  }, [memberCards, isReady]);

  useEffect(() => {
    if (isReady) safeWriteStorage(STORAGE_KEYS.DEVICE_CARD_IDS, deviceCardIds);
  }, [deviceCardIds, isReady]);

  useEffect(() => {
    if (isReady) safeWriteStorage(STORAGE_KEYS.DELIVERY_BOYS, deliveryBoys);
  }, [deliveryBoys, isReady]);

  useEffect(() => {
    if (isReady) safeWriteStorage(STORAGE_KEYS.WISHLIST, wishlistIds);
  }, [wishlistIds, isReady]);

  useEffect(() => {
    if (isReady) safeWriteStorage(STORAGE_KEYS.REVIEWS, reviews);
  }, [reviews, isReady]);

  useEffect(() => {
    if (isReady) safeWriteStorage(STORAGE_KEYS.RECENTLY_VIEWED, recentlyViewedIds);
  }, [recentlyViewedIds, isReady]);

  useEffect(() => {
    if (isReady) safeWriteStorage(STORAGE_KEYS.DELIVERY_LOCATION, deliveryLocation);
  }, [deliveryLocation, isReady]);

  useEffect(() => {
    if (isReady) safeWriteStorage(STORAGE_KEYS.REFERRAL_SETTINGS, referralSettings);
  }, [referralSettings, isReady]);

  useEffect(() => {
    if (isReady) safeWriteStorage(STORAGE_KEYS.REFERRALS, referrals);
  }, [referrals, isReady]);

  useEffect(() => {
    if (isReady) safeWriteStorage(STORAGE_KEYS.BONUS_TRANSACTIONS, bonusTransactions);
  }, [bonusTransactions, isReady]);

  useEffect(() => {
    if (isReady) safeWriteStorage(STORAGE_KEYS.PENDING_REFERRAL_CODE, pendingReferralCode);
  }, [pendingReferralCode, isReady]);

  const setPendingReferralCode = (code: string | null) => {
    if (!code) {
      setPendingReferralCodeState(null);
      return;
    }
    const clean = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    setPendingReferralCodeState(clean || null);
  };

  const currentUser = useMemo<PublicUser | null>(() => {
    if (!sessionUserId) return null;
    const found = users.find((u) => u.id === sessionUserId);
    return found ? toPublicUser(found) : null;
  }, [sessionUserId, users]);

  const hasAdminAccount = useMemo(
    () => users.some((u) => u.role === 'admin'),
    [users]
  );

  const isAdmin = currentUser?.role === 'admin';
  const isDeliveryBoy = currentUser?.role === 'delivery';

  const currentDeliveryBoy = useMemo(() => {
    if (!isDeliveryBoy || !currentUser) return null;
    return deliveryBoys.find((d) => d.id === currentUser.id) || null;
  }, [isDeliveryBoy, currentUser, deliveryBoys]);

  const deliveryAssignedOrders = useMemo(() => {
    if (!currentDeliveryBoy) return [];
    return orders.filter((o) => o.assignedDeliveryBoyId === currentDeliveryBoy.id);
  }, [orders, currentDeliveryBoy]);

  const unreadDeliveryNotificationsCount = useMemo(() => {
    if (!currentDeliveryBoy || currentDeliveryBoy.approvalStatus !== 'Approved' || !currentDeliveryBoy.isActive) {
      return 0;
    }
    return deliveryAssignedOrders.filter(
      (o) => o.deliveryNotificationUnread || o.deliveryStatus === 'Assigned'
    ).length;
  }, [deliveryAssignedOrders, currentDeliveryBoy]);

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const cartSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [cart]
  );

  const cartShipping = useMemo(
    () =>
      calculateShipping(
        cartSubtotal,
        storeSettings.deliveryCharge ?? 0,
        storeSettings.freeDeliveryThreshold ?? 0
      ),
    [cartSubtotal, storeSettings.deliveryCharge, storeSettings.freeDeliveryThreshold]
  );
  const cartTotal = cartSubtotal + cartShipping;

  const customerOrders = useMemo(() => {
    if (!currentUser) return [];
    return orders.filter((o) => o.customerId === currentUser.id);
  }, [orders, currentUser]);

  const liveSellProducts = useMemo(() => {
    if (!liveSell.active) return [];
    const byId = new Map(products.map((p) => [p.id, p]));
    return liveSell.productIds
      .map((id) => byId.get(id))
      .filter((p): p is Product => Boolean(p));
  }, [liveSell, products]);

  const ownedMemberCards = useMemo(() => {
    return memberCards.filter((card) => {
      const matchesUser = currentUser && card.customerId === currentUser.id;
      const matchesDevice = deviceCardIds.includes(card.id);
      return Boolean(matchesUser || matchesDevice);
    });
  }, [memberCards, currentUser, deviceCardIds]);

  const activeMemberCard = useMemo(() => {
    return (
      ownedMemberCards.find((card) => isMemberCardCurrentlyValid(card).valid) || null
    );
  }, [ownedMemberCards]);

  const pendingMemberCard = useMemo(() => {
    return (
      ownedMemberCards.find((card) => card.status === 'Pending Approval') || null
    );
  }, [ownedMemberCards]);

  const myReferrals = useMemo(() => {
    if (!currentUser) return [];
    return referrals.filter((r) => r.referrerId === currentUser.id);
  }, [referrals, currentUser]);

  const myReferralSourceRecord = useMemo(() => {
    if (!currentUser) return null;
    return referrals.find((r) => r.refereeId === currentUser.id) || null;
  }, [referrals, currentUser]);

  const myBonusTransactions = useMemo(() => {
    if (!currentUser) return [];
    return bonusTransactions.filter((t) => t.userId === currentUser.id);
  }, [bonusTransactions, currentUser]);

  const customerAccounts = useMemo<PublicUser[]>(() => {
    if (!isAdmin) return [];
    return users.filter((u) => u.role === 'customer').map(toPublicUser);
  }, [isAdmin, users]);

  const validateReferralCode = (
    code: string
  ): { valid: boolean; referrerName?: string; code?: string; error?: string } => {
    const clean = code.trim().toUpperCase();
    if (!clean) {
      return { valid: false, error: 'Enter a referral code.' };
    }
    const match = users.find(
      (u) => u.role === 'customer' && u.referralCode?.toUpperCase() === clean
    );
    if (!match) {
      return { valid: false, error: 'Invalid or unrecognized referral code.' };
    }
    if (match.referralSuspended) {
      return {
        valid: false,
        error: 'This referral code is temporarily disabled.',
      };
    }
    return {
      valid: true,
      referrerName: match.name,
      code: match.referralCode,
    };
  };

  /**
   * Evaluates referral reward crediting, order status sync, cancellation refunds,
   * and automatic reversals in one atomic state pass.
   */
  const syncOrderReferralLifecycle = (
    updatedOrder: Order,
    nextOrdersList: Order[],
    options?: {
      deleted?: boolean;
      currentUsers?: StoredUserAccount[];
      currentReferrals?: ReferralRecord[];
      currentTransactions?: BonusTransaction[];
    }
  ) => {
    const now = new Date().toISOString();
    let workingUsers = options?.currentUsers ? [...options.currentUsers] : [...users];
    let workingReferrals = options?.currentReferrals
      ? [...options.currentReferrals]
      : [...referrals];
    let workingTx = options?.currentTransactions
      ? [...options.currentTransactions]
      : [...bonusTransactions];
    let finalOrders = [...nextOrdersList];

    const isCancelledOrDeleted = updatedOrder.status === 'Cancelled' || Boolean(options?.deleted);

    // 1) Refund redeemed bonus wallet balance on cancelled/deleted orders (idempotent)
    if (
      isCancelledOrDeleted &&
      (updatedOrder.bonusUsedAmount ?? 0) > 0 &&
      updatedOrder.customerId
    ) {
      const alreadyRefunded = workingTx.some(
        (t) =>
          t.orderId === updatedOrder.id && t.type === 'Order Cancellation Refund'
      );
      if (!alreadyRefunded) {
        const refundAmt = Math.round(updatedOrder.bonusUsedAmount!);
        const targetUser = workingUsers.find((u) => u.id === updatedOrder.customerId);
        if (targetUser) {
          const nextBal = Math.max(0, (targetUser.bonusBalance ?? 0) + refundAmt);
          workingUsers = workingUsers.map((u) =>
            u.id === targetUser.id ? { ...u, bonusBalance: nextBal } : u
          );
          workingTx = [
            {
              id: `btx_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
              userId: targetUser.id,
              userName: targetUser.name,
              type: 'Order Cancellation Refund',
              direction: 'credit',
              amount: refundAmt,
              balanceAfter: nextBal,
              orderId: updatedOrder.id,
              note: `Bonus refunded after order ${updatedOrder.id} was ${
                options?.deleted ? 'removed' : 'cancelled'
              }.`,
              createdAt: now,
            },
            ...workingTx,
          ];
        }
      }
    }

    // 2) Sync linked referral record (if any)
    const refIdx = workingReferrals.findIndex(
      (r) => r.qualifyingOrderId === updatedOrder.id
    );
    if (refIdx !== -1) {
      const refRec = workingReferrals[refIdx];

      if (isCancelledOrDeleted) {
        if (refRec.status === 'Order Placed') {
          // Reset back to Signed Up so referee's next valid order can qualify
          workingReferrals[refIdx] = {
            ...refRec,
            status: 'Signed Up',
            qualifyingOrderId: undefined,
            qualifyingOrderAmount: undefined,
            qualifyingOrderStatus: undefined,
            updatedAt: now,
          };
        } else if (refRec.status === 'Reward Credited') {
          // Reverse previously credited reward on cancelled/deleted qualifying order
          const referrer = workingUsers.find((u) => u.id === refRec.referrerId);
          if (referrer && refRec.referrerBonusAmount > 0) {
            const nextBal = Math.max(
              0,
              (referrer.bonusBalance ?? 0) - refRec.referrerBonusAmount
            );
            const nextEarned = Math.max(
              0,
              (referrer.totalBonusEarned ?? 0) - refRec.referrerBonusAmount
            );
            workingUsers = workingUsers.map((u) =>
              u.id === referrer.id
                ? { ...u, bonusBalance: nextBal, totalBonusEarned: nextEarned }
                : u
            );
            workingTx = [
              {
                id: `btx_${Date.now()}_rev1_${Math.floor(Math.random() * 1000)}`,
                userId: referrer.id,
                userName: referrer.name,
                type: 'Reward Reversal',
                direction: 'debit',
                amount: refRec.referrerBonusAmount,
                balanceAfter: nextBal,
                orderId: updatedOrder.id,
                referralId: refRec.id,
                note: `Referral bonus reversed (${updatedOrder.id} ${
                  options?.deleted ? 'deleted' : 'cancelled'
                }).`,
                createdAt: now,
              },
              ...workingTx,
            ];
          }

          const referee = workingUsers.find((u) => u.id === refRec.refereeId);
          if (referee && refRec.refereeBonusAmount > 0) {
            const nextRefBal = Math.max(
              0,
              (referee.bonusBalance ?? 0) - refRec.refereeBonusAmount
            );
            const nextRefEarned = Math.max(
              0,
              (referee.totalBonusEarned ?? 0) - refRec.refereeBonusAmount
            );
            workingUsers = workingUsers.map((u) =>
              u.id === referee.id
                ? { ...u, bonusBalance: nextRefBal, totalBonusEarned: nextRefEarned }
                : u
            );
            workingTx = [
              {
                id: `btx_${Date.now()}_rev2_${Math.floor(Math.random() * 1000)}`,
                userId: referee.id,
                userName: referee.name,
                type: 'Reward Reversal',
                direction: 'debit',
                amount: refRec.refereeBonusAmount,
                balanceAfter: nextRefBal,
                orderId: updatedOrder.id,
                referralId: refRec.id,
                note: `Welcome referral bonus reversed (${updatedOrder.id} ${
                  options?.deleted ? 'deleted' : 'cancelled'
                }).`,
                createdAt: now,
              },
              ...workingTx,
            ];
          }

          workingReferrals[refIdx] = {
            ...refRec,
            status: 'Reversed',
            qualifyingOrderStatus: updatedOrder.status,
            reversedAt: now,
            reverseReason: options?.deleted
              ? 'Qualifying order deleted by Admin'
              : 'Qualifying order cancelled',
            updatedAt: now,
          };
        }
      } else {
        // Active order status sync
        workingReferrals[refIdx] = {
          ...refRec,
          qualifyingOrderStatus: updatedOrder.status,
          updatedAt: now,
        };

        const alreadyCreditedTx = workingTx.some(
          (t) =>
            t.referralId === refRec.id &&
            t.type === 'Referral Reward' &&
            t.direction === 'credit'
        );

        if (
          refRec.status === 'Order Placed' &&
          !updatedOrder.referralRewardCredited &&
          !alreadyCreditedTx &&
          referralSettings.enabled
        ) {
          const referrer = workingUsers.find((u) => u.id === refRec.referrerId);
          const referee = workingUsers.find((u) => u.id === refRec.refereeId);
          const isFraudFree = Boolean(
            referrer &&
              referee &&
              referrer.id !== referee.id &&
              referrer.email.toLowerCase() !== referee.email.toLowerCase() &&
              !referrer.referralSuspended &&
              !referee.referralSuspended
          );

          const triggerMet =
            referralSettings.qualifyingTrigger === 'Delivered'
              ? updatedOrder.status === 'Delivered'
              : updatedOrder.status !== 'Cancelled';

          const paymentMet =
            !referralSettings.requireVerifiedPaymentForReward ||
            updatedOrder.paymentStatus === 'Verified & Paid' ||
            (updatedOrder.paymentMethod === 'COD' && updatedOrder.status === 'Delivered');

          const amountMet =
            updatedOrder.subtotal >= referralSettings.minimumEligibleOrderAmount;

          if (isFraudFree && triggerMet && paymentMet && amountMet && referrer && referee) {
            const awardReferrer = Math.max(
              0,
              Math.round(referralSettings.referrerBonusAmount)
            );
            const awardReferee = Math.max(
              0,
              Math.round(referralSettings.refereeBonusAmount)
            );

            if (awardReferrer > 0) {
              const nextReferrerBal = (referrer.bonusBalance ?? 0) + awardReferrer;
              const nextReferrerEarned = (referrer.totalBonusEarned ?? 0) + awardReferrer;
              workingUsers = workingUsers.map((u) =>
                u.id === referrer.id
                  ? {
                      ...u,
                      bonusBalance: nextReferrerBal,
                      totalBonusEarned: nextReferrerEarned,
                    }
                  : u
              );
              workingTx = [
                {
                  id: `btx_${Date.now()}_rr_${Math.floor(Math.random() * 1000)}`,
                  userId: referrer.id,
                  userName: referrer.name,
                  type: 'Referral Reward',
                  direction: 'credit',
                  amount: awardReferrer,
                  balanceAfter: nextReferrerBal,
                  orderId: updatedOrder.id,
                  referralId: refRec.id,
                  note: `Referral bonus earned for ${referee.name}'s qualifying order ${updatedOrder.id}.`,
                  createdAt: now,
                },
                ...workingTx,
              ];
            }

            if (awardReferee > 0) {
              const latestReferee =
                workingUsers.find((u) => u.id === referee.id) || referee;
              const nextRefereeBal = (latestReferee.bonusBalance ?? 0) + awardReferee;
              const nextRefereeEarned = (latestReferee.totalBonusEarned ?? 0) + awardReferee;
              workingUsers = workingUsers.map((u) =>
                u.id === referee.id
                  ? {
                      ...u,
                      bonusBalance: nextRefereeBal,
                      totalBonusEarned: nextRefereeEarned,
                    }
                  : u
              );
              workingTx = [
                {
                  id: `btx_${Date.now()}_wb_${Math.floor(Math.random() * 1000)}`,
                  userId: referee.id,
                  userName: referee.name,
                  type: 'Welcome Referral Bonus',
                  direction: 'credit',
                  amount: awardReferee,
                  balanceAfter: nextRefereeBal,
                  orderId: updatedOrder.id,
                  referralId: refRec.id,
                  note: `Welcome referral bonus unlocked after first qualifying order ${updatedOrder.id}.`,
                  createdAt: now,
                },
                ...workingTx,
              ];
            }

            workingReferrals[refIdx] = {
              ...workingReferrals[refIdx],
              status: 'Reward Credited',
              referrerBonusAmount: awardReferrer,
              refereeBonusAmount: awardReferee,
              creditedAt: now,
              updatedAt: now,
            };

            finalOrders = finalOrders.map((o) =>
              o.id === updatedOrder.id
                ? { ...o, referralRewardCredited: true, updatedAt: now }
                : o
            );
          }
        }
      }
    }

    setUsers(workingUsers);
    setReferrals(workingReferrals);
    setBonusTransactions(workingTx);
    if (!options?.deleted) {
      setOrders(finalOrders);
    }
  };

  const addToCart = (
    product: Product,
    size: string,
    colorName: string,
    colorHex: string,
    quantity = 1
  ): { ok: boolean; error?: string } => {
    if (product.stock <= 0) {
      return { ok: false, error: 'This item is currently out of stock.' };
    }
    if (!size) {
      return { ok: false, error: 'Please select a size first.' };
    }
    const itemId = `${product.id}__${size}__${colorName}`;
    const existing = cart.find((c) => c.id === itemId);
    const nextQty = (existing?.quantity || 0) + quantity;
    if (nextQty > product.stock) {
      return {
        ok: false,
        error: `Only ${product.stock} unit(s) available in stock.`,
      };
    }

    setCart((prev) => {
      if (existing) {
        return prev.map((c) => (c.id === itemId ? { ...c, quantity: nextQty } : c));
      }
      return [
        ...prev,
        {
          id: itemId,
          productId: product.id,
          name: product.name,
          category: product.category,
          price: product.price,
          imageUrl: product.imageUrl,
          size,
          colorName,
          colorHex,
          quantity,
        },
      ];
    });
    return { ok: true };
  };

  const updateCartQuantity = (cartItemId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(cartItemId);
      return;
    }
    setCart((prev) =>
      prev.map((item) => {
        if (item.id !== cartItemId) return item;
        const catalogProduct = products.find((p) => p.id === item.productId);
        const maxStock = catalogProduct ? catalogProduct.stock : 99;
        return { ...item, quantity: Math.min(quantity, Math.max(1, maxStock)) };
      })
    );
  };

  const removeFromCart = (cartItemId: string) => {
    setCart((prev) => prev.filter((item) => item.id !== cartItemId));
  };

  const clearCart = () => setCart([]);

  const placeOrder = (
    address: ShippingAddress,
    paymentMethod: PaymentMethod,
    upiTransactionId?: string,
    memberCardId?: string,
    bonusAmountToUse = 0
  ): { ok: boolean; order?: Order; error?: string } => {
    if (cart.length === 0) {
      return { ok: false, error: 'Your shopping bag is empty.' };
    }
    if (!address.fullName.trim() || address.fullName.trim().length < 2) {
      return { ok: false, error: 'Please enter a valid customer name.' };
    }
    if (!isValidIndianMobile(address.mobile)) {
      return { ok: false, error: 'Enter a valid 10-digit Indian mobile number.' };
    }
    if (!address.addressLine.trim() || address.addressLine.trim().length < 8) {
      return { ok: false, error: 'Please enter your complete house/street address.' };
    }
    if (!address.state.trim() || !address.district.trim()) {
      return { ok: false, error: 'Please enter both your State and District.' };
    }
    const goalparaCheck = isGoalparaDistrictAddress(
      address.state,
      address.district,
      address.pinCode
    );
    if (!goalparaCheck.valid) {
      return {
        ok: false,
        error:
          goalparaCheck.reason ||
          'Delivery is currently available only in Goalpara district, Assam.',
      };
    }
    const cleanUtr = upiTransactionId?.trim() || '';
    let normalizedUtr: string | undefined;
    if (paymentMethod === 'UPI') {
      const check = validateUpiTransaction(cleanUtr, [...orders, ...memberCards]);
      if (!check.valid) {
        return {
          ok: false,
          error:
            check.reason ||
            'Invalid UPI transaction ID. Enter a valid 12-digit UTR.',
        };
      }
      normalizedUtr = check.normalized;
    }

    let appliedCard: MemberCard | undefined;
    const cleanCardId =
      memberCardId?.trim().toUpperCase() || activeMemberCard?.memberId;
    if (cleanCardId) {
      const foundCard = memberCards.find(
        (c) => c.memberId.toUpperCase() === cleanCardId
      );
      if (!foundCard) {
        return {
          ok: false,
          error: `Member Card ID "${cleanCardId}" was not found.`,
        };
      }
      const validity = isMemberCardCurrentlyValid(foundCard);
      if (!validity.valid) {
        return {
          ok: false,
          error: validity.reason || 'This Member Card is not currently valid.',
        };
      }
      appliedCard = foundCard;
    }

    // Re-verify stock and compute authoritative prices from catalog
    const verifiedItems: CartItem[] = [];
    for (const item of cart) {
      const catalogItem = products.find((p) => p.id === item.productId);
      if (!catalogItem) {
        return { ok: false, error: `${item.name} is no longer available.` };
      }
      if (catalogItem.stock < item.quantity) {
        return {
          ok: false,
          error: `Only ${catalogItem.stock} unit(s) left for ${catalogItem.name}.`,
        };
      }
      verifiedItems.push({
        ...item,
        price: catalogItem.price,
        name: catalogItem.name,
        imageUrl: catalogItem.imageUrl,
      });
    }

    const subtotal = verifiedItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const memberCardDiscountAmount = calculateMemberCardDiscount(
      subtotal,
      Boolean(appliedCard)
    );
    const postCardAmount = Math.max(0, subtotal - memberCardDiscountAmount);
    const discountAmount = calculateUpiDiscount(postCardAmount, paymentMethod);
    const shippingFee = calculateShipping(
      subtotal,
      storeSettings.deliveryCharge ?? 0,
      storeSettings.freeDeliveryThreshold ?? 0
    );
    const payableBeforeBonus = Math.max(
      0,
      subtotal - memberCardDiscountAmount - discountAmount + shippingFee
    );

    // Authoritative server-style bonus wallet validation
    let validatedBonusUsed = 0;
    const requestedBonus = Math.floor(Number(bonusAmountToUse) || 0);
    const authUser = currentUser
      ? users.find((u) => u.id === currentUser.id)
      : undefined;

    if (requestedBonus > 0) {
      if (!authUser) {
        return { ok: false, error: 'Sign in to use your Bonus Wallet balance.' };
      }
      if (!referralSettings.enabled) {
        return { ok: false, error: 'Bonus wallet redemption is currently paused by Admin.' };
      }
      if (authUser.referralSuspended) {
        return {
          ok: false,
          error: 'Your referral & bonus wallet is suspended. Contact Admin support.',
        };
      }
      if (subtotal < referralSettings.minOrderToRedeemBonus) {
        return {
          ok: false,
          error: `Minimum order of ₹${referralSettings.minOrderToRedeemBonus} is required to use Bonus Wallet.`,
        };
      }
      const availableBal = Math.max(0, Math.floor(authUser.bonusBalance ?? 0));
      if (requestedBonus > availableBal) {
        return {
          ok: false,
          error: `Requested bonus (₹${requestedBonus}) exceeds your available wallet balance (₹${availableBal}).`,
        };
      }
      const maxAllowedByPercent = Math.floor(
        (payableBeforeBonus * referralSettings.maxBonusUsagePercentPerOrder) / 100
      );
      const maxUsable = Math.min(availableBal, maxAllowedByPercent, payableBeforeBonus);
      if (requestedBonus > maxUsable) {
        return {
          ok: false,
          error: `Up to ${referralSettings.maxBonusUsagePercentPerOrder}% (₹${maxUsable}) of this order can be paid using Bonus Wallet.`,
        };
      }
      validatedBonusUsed = requestedBonus;
    }

    const total = Math.max(0, payableBeforeBonus - validatedBonusUsed);
    const now = new Date().toISOString();
    const orderNum = Math.floor(1000 + Math.random() * 9000);
    const orderId = `NIMO-${new Date().getFullYear()}-${orderNum}`;

    // Check if this order qualifies as the referred customer's first eligible order
    let workingUsers = [...users];
    let workingReferrals = [...referrals];
    let workingTx = [...bonusTransactions];
    let linkedReferralId: string | undefined;

    if (authUser && validatedBonusUsed > 0) {
      const nextBal = Math.max(0, (authUser.bonusBalance ?? 0) - validatedBonusUsed);
      workingUsers = workingUsers.map((u) =>
        u.id === authUser.id ? { ...u, bonusBalance: nextBal } : u
      );
      workingTx = [
        {
          id: `btx_${Date.now()}_use`,
          userId: authUser.id,
          userName: authUser.name,
          type: 'Checkout Redemption',
          direction: 'debit',
          amount: validatedBonusUsed,
          balanceAfter: nextBal,
          orderId,
          note: `Redeemed ₹${validatedBonusUsed} Bonus Wallet balance on order ${orderId}.`,
          createdAt: now,
        },
        ...workingTx,
      ];
    }

    if (authUser && authUser.referredByUserId && referralSettings.enabled && !authUser.referralSuspended) {
      const pendingReferralIdx = workingReferrals.findIndex(
        (r) =>
          r.refereeId === authUser.id &&
          r.status === 'Signed Up' &&
          !workingReferrals.some(
            (other) =>
              other.refereeId === authUser.id &&
              ['Order Placed', 'Reward Credited'].includes(other.status)
          )
      );
      if (
        pendingReferralIdx !== -1 &&
        subtotal >= referralSettings.minimumEligibleOrderAmount
      ) {
        const pendingRef = workingReferrals[pendingReferralIdx];
        const referrer = workingUsers.find((u) => u.id === pendingRef.referrerId);
        if (
          referrer &&
          !referrer.referralSuspended &&
          referrer.id !== authUser.id &&
          referrer.email.toLowerCase() !== authUser.email.toLowerCase()
        ) {
          linkedReferralId = pendingRef.id;
          workingReferrals[pendingReferralIdx] = {
            ...pendingRef,
            status: 'Order Placed',
            qualifyingOrderId: orderId,
            qualifyingOrderAmount: subtotal,
            qualifyingOrderStatus: 'Confirmed',
            referrerBonusAmount: referralSettings.referrerBonusAmount,
            refereeBonusAmount: referralSettings.refereeBonusAmount,
            updatedAt: now,
          };
        }
      }
    }

    const newOrder: Order = {
      id: orderId,
      customerId: currentUser?.id ?? null,
      customerEmail: currentUser?.email,
      items: verifiedItems,
      subtotal,
      memberCardId: appliedCard?.memberId,
      memberCardDiscountAmount:
        memberCardDiscountAmount > 0 ? memberCardDiscountAmount : undefined,
      bonusUsedAmount: validatedBonusUsed > 0 ? validatedBonusUsed : undefined,
      discountAmount,
      shippingFee,
      total,
      referralRecordId: linkedReferralId,
      address: {
        ...address,
        mobile: address.mobile.replace(/\s+/g, '').replace(/^\+91/, ''),
        pinCode: address.pinCode.trim(),
      },
      paymentMethod,
      paymentStatus:
        paymentMethod === 'COD' ? 'Pay on Delivery' : 'Pending Verification',
      upiTransactionId: normalizedUtr,
      status: 'Confirmed',
      createdAt: now,
      updatedAt: now,
    };

    // Deduct stock
    setProducts((prev) =>
      prev.map((p) => {
        const orderedQty = verifiedItems
          .filter((i) => i.productId === p.id)
          .reduce((sum, i) => sum + i.quantity, 0);
        if (orderedQty === 0) return p;
        return { ...p, stock: Math.max(0, p.stock - orderedQty) };
      })
    );

    if (authUser) {
      workingUsers = workingUsers.map((u) =>
        u.id === authUser.id ? { ...u, savedAddress: address } : u
      );
    }

    const nextOrdersList = [newOrder, ...orders];
    setCart([]);

    // Evaluate instant reward if Admin configured qualifyingTrigger === 'Confirmed'
    syncOrderReferralLifecycle(newOrder, nextOrdersList, {
      currentUsers: workingUsers,
      currentReferrals: workingReferrals,
      currentTransactions: workingTx,
    });

    return { ok: true, order: newOrder };
  };

  const cancelCustomerOrder = (
    orderId: string,
    reason?: string,
    deviceOrderIds: string[] = []
  ): { ok: boolean; error?: string } => {
    const order = orders.find((o) => o.id === orderId);
    if (!order) {
      return { ok: false, error: 'Order not found.' };
    }

    const isOwner =
      (currentUser && order.customerId === currentUser.id) ||
      deviceOrderIds.includes(order.id);
    if (!isOwner && !isAdmin) {
      return { ok: false, error: 'You do not have permission to cancel this order.' };
    }

    if (order.status === 'Cancelled') {
      return { ok: false, error: 'This order is already cancelled.' };
    }

    if (!['Confirmed', 'Packed'].includes(order.status)) {
      return {
        ok: false,
        error: `Orders with status "${order.status}" can no longer be cancelled online. Please contact support.`,
      };
    }

    const now = new Date().toISOString();
    const cancelledOrder: Order = {
      ...order,
      status: 'Cancelled',
      cancelReason: reason?.trim() || 'Cancelled by customer',
      cancelledAt: now,
      cancelledBy: isAdmin ? 'admin' : 'customer',
      updatedAt: now,
    };
    const nextOrdersList = orders.map((o) => (o.id === orderId ? cancelledOrder : o));

    // Restore stock for cancelled items
    setProducts((prev) =>
      prev.map((p) => {
        const restoreQty = order.items
          .filter((i) => i.productId === p.id)
          .reduce((sum, i) => sum + i.quantity, 0);
        if (restoreQty === 0) return p;
        return { ...p, stock: p.stock + restoreQty };
      })
    );

    syncOrderReferralLifecycle(cancelledOrder, nextOrdersList);

    return { ok: true };
  };

  const findOrderById = (orderId: string): Order | undefined => {
    const clean = orderId.trim().toUpperCase();
    return orders.find((o) => o.id.toUpperCase() === clean);
  };

  const purchaseMemberCard = (input: {
    customerName: string;
    mobile: string;
    email: string;
    addressLine: string;
    state: string;
    district: string;
    pinCode: string;
    paymentMethod: PaymentMethod;
    upiTransactionId?: string;
  }): { ok: boolean; card?: MemberCard; error?: string } => {
    if (activeMemberCard) {
      return {
        ok: false,
        error:
          'You already have an active 10% Membership Card. You cannot buy another card while one is active.',
      };
    }

    const cleanName = input.customerName.trim();
    if (!cleanName || cleanName.length < 2) {
      return { ok: false, error: 'Please enter the Member Full Name.' };
    }
    const cleanMobile = input.mobile.replace(/\s+/g, '').replace(/^\+91/, '');
    if (!isValidIndianMobile(cleanMobile)) {
      return { ok: false, error: 'Enter a valid 10-digit Indian mobile number.' };
    }
    const cleanEmail = input.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { ok: false, error: 'Enter a valid email address.' };
    }
    const cleanAddress = input.addressLine.trim();
    if (!cleanAddress || cleanAddress.length < 5) {
      return { ok: false, error: 'Enter your complete street / village / house address.' };
    }
    const cleanState = input.state.trim();
    if (!cleanState) {
      return { ok: false, error: 'Select your state.' };
    }
    const cleanDistrict = input.district.trim();
    if (!cleanDistrict || cleanDistrict.length < 2) {
      return { ok: false, error: 'Enter your district or city.' };
    }
    const cleanPin = input.pinCode.trim();
    if (!isValidIndianPinCode(cleanPin)) {
      return { ok: false, error: 'Enter a valid 6-digit Indian PIN code.' };
    }

    let normalizedUtr: string | undefined;
    if (input.paymentMethod === 'UPI') {
      const check = validateUpiTransaction(input.upiTransactionId || '', [
        ...orders,
        ...memberCards,
      ]);
      if (!check.valid) {
        return {
          ok: false,
          error:
            check.reason || 'Invalid UPI UTR number for ₹151 card payment.',
        };
      }
      normalizedUtr = check.normalized;
    }

    let candidateMemberId = '';
    for (let attempt = 0; attempt < 20; attempt++) {
      const num = Math.floor(1000 + Math.random() * 9000);
      const idTry = `NIMO-CARD-${num}`;
      if (!memberCards.some((c) => c.memberId.toUpperCase() === idTry)) {
        candidateMemberId = idTry;
        break;
      }
    }
    if (!candidateMemberId) {
      candidateMemberId = `NIMO-CARD-${Date.now().toString().slice(-6)}`;
    }

    const issueDate = getTodayIsoDate();
    const validDate = addOneYearIsoDate(issueDate);
    const now = new Date().toISOString();

    const newCard: MemberCard = {
      id: `crd_${Date.now()}`,
      memberId: candidateMemberId,
      customerId: currentUser?.id ?? null,
      customerName: cleanName,
      mobile: cleanMobile,
      email: cleanEmail,
      addressLine: cleanAddress,
      state: cleanState,
      district: cleanDistrict,
      pinCode: cleanPin,
      price: MEMBER_CARD_PRICE,
      discountPercent: 10,
      issueDate,
      validDate,
      paymentMethod: input.paymentMethod,
      paymentStatus:
        input.paymentMethod === 'UPI' ? 'Pending Verification' : 'Pay on Delivery',
      upiTransactionId: normalizedUtr,
      status: 'Pending Approval',
      createdAt: now,
      updatedAt: now,
    };

    setMemberCards((prev) => [newCard, ...prev]);
    setDeviceCardIds((prev) => [newCard.id, ...prev.filter((id) => id !== newCard.id)]);
    return { ok: true, card: newCard };
  };

  const findMemberCardByMemberId = (memberId: string): MemberCard | undefined => {
    const clean = memberId.trim().toUpperCase();
    if (!clean) return undefined;
    return memberCards.find((c) => c.memberId.toUpperCase() === clean);
  };

  const registerCustomer = async ({
    name,
    email,
    phone,
    password,
    referralCode,
  }: {
    name: string;
    email: string;
    phone: string;
    password: string;
    referralCode?: string;
  }): Promise<{
    ok: boolean;
    joinedViaReferral?: boolean;
    referrerName?: string;
    error?: string;
  }> => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim().replace(/\s+/g, '').replace(/^\+91/, '');
    if (!name.trim() || name.trim().length < 2) {
      return { ok: false, error: 'Please enter your full name.' };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { ok: false, error: 'Please enter a valid email address.' };
    }
    if (cleanPhone && !isValidIndianMobile(cleanPhone)) {
      return { ok: false, error: 'Enter a valid 10-digit Indian mobile number.' };
    }
    if (password.length < 6) {
      return { ok: false, error: 'Password must be at least 6 characters.' };
    }
    if (users.some((u) => u.email === cleanEmail)) {
      return { ok: false, error: 'An account with this email already exists.' };
    }

    const explicitCode = (referralCode || '').trim().toUpperCase();
    const candidateCode = explicitCode || (pendingReferralCode || '').trim().toUpperCase();
    let matchedReferrer: StoredUserAccount | undefined;

    if (candidateCode) {
      const refOwner = users.find(
        (u) => u.role === 'customer' && u.referralCode?.toUpperCase() === candidateCode
      );
      if (!refOwner) {
        if (explicitCode) {
          return {
            ok: false,
            error: `Referral code "${explicitCode}" was not found. Clear it or check with your friend.`,
          };
        }
      } else {
        // Prevent self-referral by matching email or mobile
        if (
          refOwner.email.toLowerCase() === cleanEmail ||
          (cleanPhone && refOwner.phone && refOwner.phone === cleanPhone)
        ) {
          return {
            ok: false,
            error: 'Self-referrals are not allowed.',
          };
        }
        if (refOwner.referralSuspended) {
          if (explicitCode) {
            return {
              ok: false,
              error: 'This referral code is temporarily suspended.',
            };
          }
        } else {
          matchedReferrer = refOwner;
        }
      }
    }

    const now = new Date().toISOString();
    const salt = generateSalt();
    const passwordHash = await hashPassword(password, salt);
    const userId = `usr_${Date.now()}`;
    const newReferralCode = generateUniqueReferralCode(name, users);

    const newUser: StoredUserAccount = {
      id: userId,
      name: name.trim(),
      email: cleanEmail,
      phone: cleanPhone || undefined,
      role: 'customer',
      passwordHash,
      salt,
      referralCode: newReferralCode,
      referredByUserId: matchedReferrer?.id,
      referredByCode: matchedReferrer?.referralCode,
      joinedViaReferralAt: matchedReferrer ? now : undefined,
      bonusBalance: 0,
      totalBonusEarned: 0,
      createdAt: now,
    };

    setUsers((prev) => [...prev, newUser]);

    if (matchedReferrer) {
      const refRecord: ReferralRecord = {
        id: `ref_${Date.now()}`,
        referrerId: matchedReferrer.id,
        referrerName: matchedReferrer.name,
        referrerCode: matchedReferrer.referralCode || candidateCode,
        refereeId: userId,
        refereeName: newUser.name,
        refereeEmail: cleanEmail,
        status: 'Signed Up',
        referrerBonusAmount: referralSettings.referrerBonusAmount,
        refereeBonusAmount: referralSettings.refereeBonusAmount,
        createdAt: now,
        updatedAt: now,
      };
      setReferrals((prev) => [refRecord, ...prev]);
      setPendingReferralCodeState(null);
    }

    setSessionUserId(newUser.id);
    return {
      ok: true,
      joinedViaReferral: Boolean(matchedReferrer),
      referrerName: matchedReferrer?.name,
    };
  };

  const registerDeliveryBoy = async (input: {
    fullName: string;
    mobile: string;
    email?: string;
    password: string;
    profilePhotoUrl?: string;
    address: string;
    aadhaarNumber: string;
    drivingLicenceNumber?: string;
  }): Promise<{ ok: boolean; profile?: DeliveryBoyProfile; error?: string }> => {
    const cleanName = input.fullName.trim();
    if (!cleanName || cleanName.length < 2) {
      return { ok: false, error: 'Please enter your full name.' };
    }
    const cleanMobile = input.mobile.replace(/\s+/g, '').replace(/^\+91/, '');
    if (!isValidIndianMobile(cleanMobile)) {
      return { ok: false, error: 'Enter a valid 10-digit Indian mobile number.' };
    }
    const cleanEmail = (input.email || '').trim().toLowerCase();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { ok: false, error: 'Enter a valid email address or leave it blank.' };
    }
    if (input.password.length < 6) {
      return { ok: false, error: 'Password must be at least 6 characters.' };
    }
    const cleanAddress = input.address.trim();
    if (!cleanAddress || cleanAddress.length < 6) {
      return { ok: false, error: 'Please enter your complete residential address.' };
    }
    const cleanAadhaar = input.aadhaarNumber.replace(/[\s-]/g, '');
    if (!/^\d{12}$/.test(cleanAadhaar)) {
      return { ok: false, error: 'Enter a valid 12-digit Aadhaar number.' };
    }
    if (!input.profilePhotoUrl || !isSafeImageSource(input.profilePhotoUrl)) {
      return { ok: false, error: 'Please upload a profile photo.' };
    }
    const cleanDl = (input.drivingLicenceNumber || '').trim().toUpperCase().replace(/\s+/g, '');
    if (cleanDl && !/^[A-Z0-9-]{6,20}$/.test(cleanDl)) {
      return {
        ok: false,
        error: 'Enter a valid Driving Licence number (6–20 letters/digits) or leave blank.',
      };
    }

    const accountEmail = cleanEmail || `${cleanMobile}@delivery.nimo.local`;
    if (
      users.some(
        (u) =>
          u.email === accountEmail ||
          (cleanEmail && u.email === cleanEmail) ||
          u.phone === cleanMobile
      ) ||
      deliveryBoys.some((d) => d.mobile === cleanMobile || (cleanEmail && d.email === cleanEmail))
    ) {
      return {
        ok: false,
        error: 'An account with this mobile number or email already exists.',
      };
    }

    // Generate unique Delivery Boy ID (e.g. NIMO-DB-4821)
    let candidateCode = '';
    for (let attempt = 0; attempt < 25; attempt++) {
      const num = Math.floor(1000 + Math.random() * 9000);
      const code = `NIMO-DB-${num}`;
      if (!deliveryBoys.some((d) => d.deliveryBoyId.toUpperCase() === code)) {
        candidateCode = code;
        break;
      }
    }
    if (!candidateCode) {
      candidateCode = `NIMO-DB-${Date.now().toString().slice(-6)}`;
    }

    // Never store password or full Aadhaar number in plain text
    const salt = generateSalt();
    const passwordHash = await hashPassword(input.password, salt);
    const aadhaarSalt = generateSalt();
    const aadhaarHash = await hashPassword(cleanAadhaar, aadhaarSalt);
    const aadhaarMasked = `XXXX-XXXX-${cleanAadhaar.slice(-4)}`;
    const drivingLicenceMasked = cleanDl
      ? `${'*'.repeat(Math.max(4, cleanDl.length - 4))}${cleanDl.slice(-4)}`
      : undefined;

    const now = new Date().toISOString();
    const userId = `dlv_${Date.now()}`;

    const newUser: StoredUserAccount = {
      id: userId,
      name: cleanName,
      email: accountEmail,
      phone: cleanMobile,
      role: 'delivery',
      passwordHash,
      salt,
      createdAt: now,
    };

    const newProfile: DeliveryBoyProfile = {
      id: userId,
      deliveryBoyId: candidateCode,
      fullName: cleanName,
      mobile: cleanMobile,
      email: cleanEmail || undefined,
      address: cleanAddress,
      profilePhotoUrl: input.profilePhotoUrl,
      aadhaarMasked,
      aadhaarHash,
      aadhaarSalt,
      drivingLicenceMasked,
      approvalStatus: 'Pending Approval',
      isActive: false,
      perDeliveryFee: 50,
      createdAt: now,
      updatedAt: now,
    };

    setUsers((prev) => [...prev, newUser]);
    setDeliveryBoys((prev) => [newProfile, ...prev]);
    setSessionUserId(userId);
    return { ok: true, profile: newProfile };
  };

  const loginAccount = async (
    identifier: string,
    password: string
  ): Promise<{ ok: boolean; user?: PublicUser; error?: string }> => {
    const cleanRaw = identifier.trim();
    const cleanLower = cleanRaw.toLowerCase();
    const cleanMobile = cleanRaw.replace(/\s+/g, '').replace(/^\+91/, '');
    const cleanUpper = cleanRaw.toUpperCase();

    const matchedDelivery = deliveryBoys.find(
      (d) =>
        d.deliveryBoyId.toUpperCase() === cleanUpper ||
        d.mobile === cleanMobile ||
        (d.email && d.email.toLowerCase() === cleanLower)
    );

    const user = users.find(
      (u) =>
        u.email.toLowerCase() === cleanLower ||
        (u.phone && u.phone === cleanMobile) ||
        (matchedDelivery && u.id === matchedDelivery.id)
    );
    if (!user) {
      return { ok: false, error: 'Invalid credentials or password.' };
    }
    const valid = await verifyPassword(password, user.salt, user.passwordHash);
    if (!valid) {
      return { ok: false, error: 'Invalid credentials or password.' };
    }
    setSessionUserId(user.id);
    return { ok: true, user: toPublicUser(user) };
  };

  const setupInitialAdmin = async ({
    name,
    email,
    password,
  }: {
    name: string;
    email: string;
    password: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (hasAdminAccount) {
      return { ok: false, error: 'Store admin is already configured. Please sign in.' };
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!name.trim() || name.trim().length < 2) {
      return { ok: false, error: 'Enter the admin name.' };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { ok: false, error: 'Enter a valid admin email address.' };
    }
    if (password.length < 8) {
      return { ok: false, error: 'Admin password must be at least 8 characters.' };
    }
    if (users.some((u) => u.email === cleanEmail)) {
      return { ok: false, error: 'This email is already used by a customer account.' };
    }

    const salt = generateSalt();
    const passwordHash = await hashPassword(password, salt);
    const adminUser: StoredUserAccount = {
      id: `adm_${Date.now()}`,
      name: name.trim(),
      email: cleanEmail,
      role: 'admin',
      passwordHash,
      salt,
      createdAt: new Date().toISOString(),
    };

    setUsers((prev) => [...prev, adminUser]);
    setSessionUserId(adminUser.id);
    return { ok: true };
  };

  const logout = () => {
    setSessionUserId(null);
  };

  const saveCustomerAddress = (address: ShippingAddress) => {
    if (!currentUser) return;
    setUsers((prev) =>
      prev.map((u) => (u.id === currentUser.id ? { ...u, savedAddress: address } : u))
    );
  };

  const updateCustomerProfile = (input: {
    name: string;
    phone: string;
  }): { ok: boolean; error?: string } => {
    if (!currentUser) {
      return { ok: false, error: 'Sign in required to update profile.' };
    }
    const cleanName = input.name.trim();
    if (cleanName.length < 2) {
      return { ok: false, error: 'Please enter a valid full name.' };
    }
    const cleanPhone = input.phone.replace(/\s+/g, '').replace(/^\+91/, '');
    if (cleanPhone && !isValidIndianMobile(cleanPhone)) {
      return { ok: false, error: 'Enter a valid 10-digit Indian mobile number.' };
    }
    setUsers((prev) =>
      prev.map((u) =>
        u.id === currentUser.id
          ? { ...u, name: cleanName, phone: cleanPhone || undefined }
          : u
      )
    );
    return { ok: true };
  };

  const toggleWishlist = (productId: string) => {
    setWishlistIds((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [productId, ...prev]
    );
  };

  const addProductReview = (input: {
    productId: string;
    authorName: string;
    rating: number;
    comment: string;
  }): { ok: boolean; review?: ProductReview; error?: string } => {
    const cleanName = input.authorName.trim();
    const cleanComment = input.comment.trim();
    const rating = Math.round(input.rating);
    if (cleanName.length < 2) {
      return { ok: false, error: 'Please enter your name.' };
    }
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      return { ok: false, error: 'Select a rating between 1 and 5 stars.' };
    }
    if (cleanComment.length < 5) {
      return { ok: false, error: 'Please write a short review (at least 5 characters).' };
    }

    const verifiedPurchase = Boolean(
      currentUser &&
        orders.some(
          (o) =>
            o.customerId === currentUser.id &&
            o.status !== 'Cancelled' &&
            o.items.some((item) => item.productId === input.productId)
        )
    );

    const newReview: ProductReview = {
      id: `rev_${Date.now()}`,
      productId: input.productId,
      authorName: cleanName,
      rating,
      comment: cleanComment,
      verifiedPurchase,
      createdAt: new Date().toISOString(),
    };
    setReviews((prev) => [newReview, ...prev]);
    return { ok: true, review: newReview };
  };

  const recordProductView = (productId: string) => {
    if (!productId) return;
    setRecentlyViewedIds((prev) => {
      if (prev[0] === productId) return prev;
      return [productId, ...prev.filter((id) => id !== productId)].slice(0, 12);
    });
  };

  const setDeliveryLocation = (location: string) => {
    const clean = location.trim();
    setDeliveryLocationState(clean || 'Takimari');
  };

  // Delivery Boy Actions (strictly guarded by role + Admin approval + active flag)
  const respondToDeliveryAssignment = (
    orderId: string,
    accept: boolean,
    rejectReason?: string
  ): { ok: boolean; error?: string } => {
    if (!isDeliveryBoy || !currentDeliveryBoy) {
      return { ok: false, error: 'Delivery Boy sign-in required.' };
    }
    if (currentDeliveryBoy.approvalStatus !== 'Approved' || !currentDeliveryBoy.isActive) {
      return {
        ok: false,
        error: 'Only approved and active Delivery Boys can manage delivery assignments.',
      };
    }
    const order = orders.find((o) => o.id === orderId);
    if (!order || order.assignedDeliveryBoyId !== currentDeliveryBoy.id) {
      return { ok: false, error: 'Assigned order not found.' };
    }
    if (order.status === 'Cancelled' || order.status === 'Delivered') {
      return { ok: false, error: 'This order can no longer be updated.' };
    }

    const now = new Date().toISOString();
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        if (accept) {
          return {
            ...o,
            deliveryStatus: 'Accepted',
            deliveryAcceptedAt: now,
            deliveryFailureReason: undefined,
            deliveryNotificationUnread: false,
            updatedAt: now,
          };
        }
        return {
          ...o,
          deliveryStatus: 'Rejected',
          deliveryFailureReason: rejectReason?.trim() || 'Rejected by Delivery Boy',
          deliveryNotificationUnread: false,
          updatedAt: now,
        };
      })
    );
    return { ok: true };
  };

  const updateDeliveryStatusByRider = (
    orderId: string,
    nextStatus: Extract<
      DeliveryAssignmentStatus,
      'Accepted' | 'Picked Up' | 'Out for Delivery' | 'Delivered' | 'Failed'
    >,
    failureReason?: string
  ): { ok: boolean; error?: string } => {
    if (!isDeliveryBoy || !currentDeliveryBoy) {
      return { ok: false, error: 'Delivery Boy sign-in required.' };
    }
    if (currentDeliveryBoy.approvalStatus !== 'Approved' || !currentDeliveryBoy.isActive) {
      return {
        ok: false,
        error: 'Your Delivery Boy account must be Approved and Active to update orders.',
      };
    }
    const order = orders.find((o) => o.id === orderId);
    if (!order || order.assignedDeliveryBoyId !== currentDeliveryBoy.id) {
      return { ok: false, error: 'Assigned order not found.' };
    }
    if (order.status === 'Cancelled') {
      return { ok: false, error: 'Cannot update a cancelled order.' };
    }
    if (nextStatus === 'Failed' && (!failureReason || failureReason.trim().length < 3)) {
      return { ok: false, error: 'Please provide a brief reason for failed delivery.' };
    }

    const now = new Date().toISOString();
    let updatedTargetOrder: Order = order;
    const nextOrdersList = orders.map((o) => {
      if (o.id !== orderId) return o;
      let syncedOrderStatus: OrderStatus = o.status;
      if (nextStatus === 'Picked Up' && ['Confirmed', 'Packed'].includes(o.status)) {
        syncedOrderStatus = 'Shipped';
      } else if (nextStatus === 'Out for Delivery') {
        syncedOrderStatus = 'Out for Delivery';
      } else if (nextStatus === 'Delivered') {
        syncedOrderStatus = 'Delivered';
      }

      const syncedPaymentStatus: PaymentStatus =
        nextStatus === 'Delivered' && o.paymentMethod === 'COD'
          ? 'Verified & Paid'
          : o.paymentStatus;

      updatedTargetOrder = {
        ...o,
        status: syncedOrderStatus,
        paymentStatus: syncedPaymentStatus,
        deliveryStatus: nextStatus,
        deliveryNotificationUnread: false,
        deliveryAcceptedAt:
          nextStatus === 'Accepted' ? o.deliveryAcceptedAt || now : o.deliveryAcceptedAt,
        deliveryPickedUpAt:
          nextStatus === 'Picked Up' ? now : o.deliveryPickedUpAt,
        deliveryCompletedAt:
          nextStatus === 'Delivered' ? now : o.deliveryCompletedAt,
        deliveryFailureReason:
          nextStatus === 'Failed' ? failureReason?.trim() : undefined,
        updatedAt: now,
      };
      return updatedTargetOrder;
    });

    syncOrderReferralLifecycle(updatedTargetOrder, nextOrdersList);
    return { ok: true };
  };

  const markDeliveryNotificationsRead = () => {
    if (!isDeliveryBoy || !currentDeliveryBoy) return;
    setOrders((prev) =>
      prev.map((o) =>
        o.assignedDeliveryBoyId === currentDeliveryBoy.id && o.deliveryNotificationUnread
          ? { ...o, deliveryNotificationUnread: false }
          : o
      )
    );
  };

  const submitSupportTicket = (input: {
    name: string;
    contact: string;
    orderId?: string;
    topic: string;
    message: string;
  }): { ok: boolean; ticket?: SupportTicket; error?: string } => {
    if (!input.name.trim() || !input.contact.trim() || !input.message.trim()) {
      return { ok: false, error: 'Please complete your name, contact, and message.' };
    }
    const ticket: SupportTicket = {
      id: `SUP-${Math.floor(1000 + Math.random() * 9000)}`,
      name: input.name.trim(),
      contact: input.contact.trim(),
      orderId: input.orderId?.trim() || undefined,
      topic: input.topic,
      message: input.message.trim(),
      createdAt: new Date().toISOString(),
      status: 'Open',
    };
    setTickets((prev) => [ticket, ...prev]);
    return { ok: true, ticket };
  };

  // Admin Mutations (role-guarded)
  const addProduct = (
    productInput: Omit<Product, 'id' | 'createdAt'>
  ): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    if (!productInput.name.trim() || productInput.price <= 0) {
      return { ok: false, error: 'Product name and valid ₹ price are required.' };
    }
    const rawCat = productInput.category.trim() || 'Others';
    const existingCat = categories.find((c) => c.toLowerCase() === rawCat.toLowerCase());
    const finalCat = existingCat || rawCat;
    if (!existingCat) {
      setCategories((prev) =>
        prev.some((c) => c.toLowerCase() === finalCat.toLowerCase())
          ? prev
          : [...prev, finalCat]
      );
    }
    const newProduct: Product = {
      ...productInput,
      category: finalCat,
      id: `nimo-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    setProducts((prev) => [newProduct, ...prev]);
    return { ok: true };
  };

  const updateProduct = (
    id: string,
    updates: Partial<Omit<Product, 'id' | 'createdAt'>>
  ): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    let normalizedUpdates = updates;
    if (updates.category !== undefined) {
      const rawCat = updates.category.trim() || 'Others';
      const existingCat = categories.find((c) => c.toLowerCase() === rawCat.toLowerCase());
      const finalCat = existingCat || rawCat;
      if (!existingCat) {
        setCategories((prev) =>
          prev.some((c) => c.toLowerCase() === finalCat.toLowerCase())
            ? prev
            : [...prev, finalCat]
        );
      }
      normalizedUpdates = { ...updates, category: finalCat };
    }
    setProducts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...normalizedUpdates } : p))
    );
    return { ok: true };
  };

  const deleteProduct = (id: string): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    setProducts((prev) => prev.filter((p) => p.id !== id));
    setCart((prev) => prev.filter((item) => item.productId !== id));
    setLiveSell((prev) => ({
      ...prev,
      productIds: prev.productIds.filter((pid) => pid !== id),
    }));
    return { ok: true };
  };

  const updateOrderStatus = (
    orderId: string,
    status: OrderStatus
  ): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    const existing = orders.find((o) => o.id === orderId);
    if (!existing) return { ok: false, error: 'Order not found.' };

    const now = new Date().toISOString();
    const updatedOrder: Order = {
      ...existing,
      status,
      paymentStatus:
        status === 'Delivered' && existing.paymentMethod === 'COD'
          ? 'Verified & Paid'
          : existing.paymentStatus,
      cancelledAt:
        status === 'Cancelled' && existing.status !== 'Cancelled' ? now : existing.cancelledAt,
      cancelledBy:
        status === 'Cancelled' && existing.status !== 'Cancelled'
          ? 'admin'
          : existing.cancelledBy,
      updatedAt: now,
    };
    const nextOrdersList = orders.map((o) => (o.id === orderId ? updatedOrder : o));

    if (status === 'Cancelled' && existing.status !== 'Cancelled') {
      setProducts((prev) =>
        prev.map((p) => {
          const restoreQty = existing.items
            .filter((i) => i.productId === p.id)
            .reduce((sum, i) => sum + i.quantity, 0);
          if (restoreQty === 0) return p;
          return { ...p, stock: p.stock + restoreQty };
        })
      );
    }

    syncOrderReferralLifecycle(updatedOrder, nextOrdersList);

    return { ok: true };
  };

  const updateOrderPaymentStatus = (
    orderId: string,
    paymentStatus: PaymentStatus
  ): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    const existing = orders.find((o) => o.id === orderId);
    if (!existing) return { ok: false, error: 'Order not found.' };
    const now = new Date().toISOString();
    const updatedOrder: Order = { ...existing, paymentStatus, updatedAt: now };
    const nextOrdersList = orders.map((o) => (o.id === orderId ? updatedOrder : o));
    syncOrderReferralLifecycle(updatedOrder, nextOrdersList);
    return { ok: true };
  };

  const updateOrderTracking = (
    orderId: string,
    trackingCourier: string,
    trackingNumber: string
  ): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              trackingCourier: trackingCourier.trim() || undefined,
              trackingNumber: trackingNumber.trim() || undefined,
              updatedAt: new Date().toISOString(),
            }
          : o
      )
    );
    return { ok: true };
  };

  const updateOrderVideo = (
    orderId: string,
    videoUrl: string,
    uploadedVideoName?: string
  ): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    const cleanUrl = videoUrl.trim();
    if (cleanUrl && !isSafeExternalUrl(cleanUrl)) {
      return {
        ok: false,
        error: 'Order video link must start with https:// (e.g. https://youtu.be/...).',
      };
    }
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              videoUrl: cleanUrl || undefined,
              uploadedVideoName:
                uploadedVideoName !== undefined
                  ? uploadedVideoName || undefined
                  : o.uploadedVideoName,
              updatedAt: new Date().toISOString(),
            }
          : o
      )
    );
    return { ok: true };
  };

  const deleteOrder = (orderId: string): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    const existing = orders.find((o) => o.id === orderId);
    if (!existing) return { ok: false, error: 'Order not found.' };
    const remainingOrders = orders.filter((o) => o.id !== orderId);
    syncOrderReferralLifecycle(existing, remainingOrders, { deleted: true });
    setOrders(remainingOrders);
    void deleteVideoFile(`order_${orderId}`);
    return { ok: true };
  };

  const updateUpiSettings = (settings: UpiSettings): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    if (!isSafeImageSource(settings.qrImageUrl)) {
      return { ok: false, error: 'Please provide a valid QR image.' };
    }
    setUpiSettings({
      qrImageUrl: settings.qrImageUrl,
      upiId: settings.upiId.trim(),
      merchantName: settings.merchantName.trim() || 'Nimo Fashion',
    });
    return { ok: true };
  };

  const updateLiveSell = (config: {
    active: boolean;
    title: string;
    description: string;
    liveStreamUrl: string;
    uploadedVideoName?: string;
    productIds: string[];
  }): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    const cleanTitle = config.title.trim();
    if (!cleanTitle) {
      return { ok: false, error: 'Please enter a Live Sell headline.' };
    }
    const cleanUrl = config.liveStreamUrl.trim();
    if (cleanUrl && !isSafeExternalUrl(cleanUrl)) {
      return {
        ok: false,
        error: 'Live video URL must start with https:// (e.g. https://youtube.com/...).',
      };
    }
    setLiveSell((prev) => ({
      active: config.active,
      title: cleanTitle,
      description: config.description.trim(),
      liveStreamUrl: cleanUrl,
      uploadedVideoName:
        config.uploadedVideoName !== undefined
          ? config.uploadedVideoName || undefined
          : prev.uploadedVideoName,
      productIds: Array.from(new Set(config.productIds)),
      updatedAt: new Date().toISOString(),
    }));
    return { ok: true };
  };

  const toggleLiveSellProduct = (productId: string): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    setLiveSell((prev) => {
      const exists = prev.productIds.includes(productId);
      return {
        ...prev,
        productIds: exists
          ? prev.productIds.filter((id) => id !== productId)
          : [productId, ...prev.productIds],
        updatedAt: new Date().toISOString(),
      };
    });
    return { ok: true };
  };

  const updateStoreSettings = (
    settings: StoreSettings
  ): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    if (!settings.heroHeadline.trim()) {
      return { ok: false, error: 'Hero headline is required.' };
    }
    if (!isSafeImageSource(settings.heroImageUrl)) {
      return { ok: false, error: 'Please provide a valid hero banner image.' };
    }
    const cleanDigits = settings.whatsappNumber.replace(/[^\d]/g, '');
    const local10 = cleanDigits.length >= 10 ? cleanDigits.slice(-10) : cleanDigits;
    if (!isValidIndianMobile(local10)) {
      return { ok: false, error: 'Enter a valid 10-digit WhatsApp support number.' };
    }
    if (!settings.storeLocation.trim()) {
      return { ok: false, error: 'Store location cannot be empty.' };
    }
    const rawCharge = settings.deliveryCharge ?? storeSettings.deliveryCharge ?? 0;
    const rawThreshold =
      settings.freeDeliveryThreshold ?? storeSettings.freeDeliveryThreshold ?? 0;
    if (!Number.isFinite(rawCharge) || rawCharge < 0 || rawCharge > 5000) {
      return { ok: false, error: 'Delivery charge must be between ₹0 and ₹5,000.' };
    }
    if (!Number.isFinite(rawThreshold) || rawThreshold < 0 || rawThreshold > 50000) {
      return {
        ok: false,
        error: 'Free delivery threshold must be between ₹0 and ₹50,000.',
      };
    }
    setStoreSettings({
      heroKicker: settings.heroKicker.trim() || DEFAULT_STORE_SETTINGS.heroKicker,
      heroHeadline: settings.heroHeadline.trim(),
      heroSubtitle: settings.heroSubtitle.trim(),
      heroImageUrl: settings.heroImageUrl.trim() || HERO_BANNER_IMAGE,
      whatsappNumber: local10,
      supportEmail: settings.supportEmail.trim() || DEFAULT_STORE_SETTINGS.supportEmail,
      storeLocation: settings.storeLocation.trim(),
      deliveryCharge: Math.round(rawCharge),
      freeDeliveryThreshold: Math.round(rawThreshold),
    });
    return { ok: true };
  };

  const updateDeliveryChargeSettings = (
    deliveryCharge: number,
    freeDeliveryThreshold = 0
  ): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    if (!Number.isFinite(deliveryCharge) || deliveryCharge < 0 || deliveryCharge > 5000) {
      return { ok: false, error: 'Delivery charge must be between ₹0 and ₹5,000.' };
    }
    if (
      !Number.isFinite(freeDeliveryThreshold) ||
      freeDeliveryThreshold < 0 ||
      freeDeliveryThreshold > 50000
    ) {
      return {
        ok: false,
        error: 'Free delivery threshold must be between ₹0 and ₹50,000.',
      };
    }
    setStoreSettings((prev) => ({
      ...prev,
      deliveryCharge: Math.round(deliveryCharge),
      freeDeliveryThreshold: Math.round(freeDeliveryThreshold),
    }));
    return { ok: true };
  };

  const updateSupportTicketStatus = (
    ticketId: string,
    status: 'Open' | 'Resolved'
  ): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    setTickets((prev) =>
      prev.map((t) => (t.id === ticketId ? { ...t, status } : t))
    );
    return { ok: true };
  };

  const issueMemberCardByAdmin = (input: {
    customerName: string;
    mobile?: string;
    memberId: string;
    issueDate: string;
    validDate: string;
    status: MemberCardStatus;
    paymentStatus: PaymentStatus;
  }): { ok: boolean; card?: MemberCard; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    const cleanName = input.customerName.trim();
    if (!cleanName || cleanName.length < 2) {
      return { ok: false, error: 'Member Name is required.' };
    }
    const cleanMemberId = input.memberId.trim().toUpperCase();
    if (!cleanMemberId || cleanMemberId.length < 4) {
      return { ok: false, error: 'Enter a valid Member ID (min 4 characters).' };
    }
    if (memberCards.some((c) => c.memberId.toUpperCase() === cleanMemberId)) {
      return {
        ok: false,
        error: `Member ID "${cleanMemberId}" already exists.`,
      };
    }
    const cleanMobile = (input.mobile || '').replace(/\s+/g, '').replace(/^\+91/, '');
    if (cleanMobile && !isValidIndianMobile(cleanMobile)) {
      return { ok: false, error: 'Enter a valid 10-digit Indian mobile number.' };
    }
    if (!input.issueDate || !input.validDate) {
      return { ok: false, error: 'Both Issue Date and Valid Date are required.' };
    }
    if (input.validDate < input.issueDate) {
      return { ok: false, error: 'Valid Date cannot be earlier than Issue Date.' };
    }

    const now = new Date().toISOString();
    const newCard: MemberCard = {
      id: `crd_${Date.now()}`,
      memberId: cleanMemberId,
      customerId: null,
      customerName: cleanName,
      mobile: cleanMobile,
      price: MEMBER_CARD_PRICE,
      discountPercent: 10,
      issueDate: input.issueDate,
      validDate: input.validDate,
      paymentMethod: input.paymentStatus === 'Pay on Delivery' ? 'COD' : 'UPI',
      paymentStatus: input.paymentStatus,
      status: input.status,
      createdAt: now,
      updatedAt: now,
    };
    setMemberCards((prev) => [newCard, ...prev]);
    return { ok: true, card: newCard };
  };

  const updateMemberCardByAdmin = (
    cardId: string,
    updates: {
      customerName: string;
      mobile?: string;
      memberId: string;
      issueDate: string;
      validDate: string;
      status: MemberCardStatus;
      paymentStatus: PaymentStatus;
    }
  ): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    const existing = memberCards.find((c) => c.id === cardId);
    if (!existing) return { ok: false, error: 'Member card not found.' };

    const cleanName = updates.customerName.trim();
    if (!cleanName || cleanName.length < 2) {
      return { ok: false, error: 'Member Name is required.' };
    }
    const cleanMemberId = updates.memberId.trim().toUpperCase();
    if (!cleanMemberId || cleanMemberId.length < 4) {
      return { ok: false, error: 'Member ID must be at least 4 characters.' };
    }
    if (
      memberCards.some(
        (c) => c.id !== cardId && c.memberId.toUpperCase() === cleanMemberId
      )
    ) {
      return {
        ok: false,
        error: `Another card already uses Member ID "${cleanMemberId}".`,
      };
    }
    const cleanMobile = (updates.mobile || '').replace(/\s+/g, '').replace(/^\+91/, '');
    if (cleanMobile && !isValidIndianMobile(cleanMobile)) {
      return { ok: false, error: 'Enter a valid 10-digit Indian mobile number.' };
    }
    if (!updates.issueDate || !updates.validDate) {
      return { ok: false, error: 'Issue Date and Valid Date are required.' };
    }
    if (updates.validDate < updates.issueDate) {
      return { ok: false, error: 'Valid Date cannot be earlier than Issue Date.' };
    }

    setMemberCards((prev) =>
      prev.map((c) =>
        c.id === cardId
          ? {
              ...c,
              customerName: cleanName,
              mobile: cleanMobile,
              memberId: cleanMemberId,
              issueDate: updates.issueDate,
              validDate: updates.validDate,
              status: updates.status,
              paymentStatus: updates.paymentStatus,
              updatedAt: new Date().toISOString(),
            }
          : c
      )
    );
    return { ok: true };
  };

  const approveMemberCardByAdmin = (cardId: string): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    const existing = memberCards.find((c) => c.id === cardId);
    if (!existing) return { ok: false, error: 'Member card not found.' };
    const today = getTodayIsoDate();
    const oneYearLater = addOneYearIsoDate(today);
    setMemberCards((prev) =>
      prev.map((c) =>
        c.id === cardId
          ? {
              ...c,
              status: 'Active',
              paymentStatus: 'Verified & Paid',
              issueDate: today,
              validDate: oneYearLater,
              updatedAt: new Date().toISOString(),
            }
          : c
      )
    );
    return { ok: true };
  };

  const deleteMemberCard = (cardId: string): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    setMemberCards((prev) => prev.filter((c) => c.id !== cardId));
    return { ok: true };
  };

  const approveDeliveryBoy = (profileId: string): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    const existing = deliveryBoys.find((d) => d.id === profileId);
    if (!existing) return { ok: false, error: 'Delivery Boy profile not found.' };
    setDeliveryBoys((prev) =>
      prev.map((d) =>
        d.id === profileId
          ? {
              ...d,
              approvalStatus: 'Approved',
              isActive: true,
              updatedAt: new Date().toISOString(),
            }
          : d
      )
    );
    return { ok: true };
  };

  const rejectDeliveryBoy = (profileId: string): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    const existing = deliveryBoys.find((d) => d.id === profileId);
    if (!existing) return { ok: false, error: 'Delivery Boy profile not found.' };
    setDeliveryBoys((prev) =>
      prev.map((d) =>
        d.id === profileId
          ? {
              ...d,
              approvalStatus: 'Rejected',
              isActive: false,
              updatedAt: new Date().toISOString(),
            }
          : d
      )
    );
    return { ok: true };
  };

  const toggleDeliveryBoyActive = (profileId: string): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    const existing = deliveryBoys.find((d) => d.id === profileId);
    if (!existing) return { ok: false, error: 'Delivery Boy profile not found.' };
    if (existing.approvalStatus !== 'Approved') {
      return { ok: false, error: 'Approve the Delivery Boy application first.' };
    }
    setDeliveryBoys((prev) =>
      prev.map((d) =>
        d.id === profileId
          ? { ...d, isActive: !d.isActive, updatedAt: new Date().toISOString() }
          : d
      )
    );
    return { ok: true };
  };

  const updateDeliveryBoyFee = (
    profileId: string,
    fee: number
  ): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    if (!Number.isFinite(fee) || fee < 0 || fee > 5000) {
      return { ok: false, error: 'Enter a valid ₹ per-delivery earning (0–5000).' };
    }
    setDeliveryBoys((prev) =>
      prev.map((d) =>
        d.id === profileId
          ? { ...d, perDeliveryFee: Math.round(fee), updatedAt: new Date().toISOString() }
          : d
      )
    );
    return { ok: true };
  };

  const assignOrderToDeliveryBoy = (
    orderId: string,
    deliveryBoyId: string,
    deliveryFee?: number
  ): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    const order = orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, error: 'Order not found.' };
    if (order.status === 'Cancelled' || order.status === 'Delivered') {
      return { ok: false, error: 'Cannot assign a cancelled or delivered order.' };
    }
    const rider = deliveryBoys.find((d) => d.id === deliveryBoyId);
    if (!rider) return { ok: false, error: 'Selected Delivery Boy was not found.' };
    if (rider.approvalStatus !== 'Approved' || !rider.isActive) {
      return {
        ok: false,
        error: 'Only Approved and Active Delivery Boys can receive delivery assignments.',
      };
    }

    const resolvedFee =
      typeof deliveryFee === 'number' && Number.isFinite(deliveryFee) && deliveryFee >= 0
        ? Math.round(deliveryFee)
        : rider.perDeliveryFee;
    const now = new Date().toISOString();

    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              assignedDeliveryBoyId: rider.id,
              assignedDeliveryBoyCode: rider.deliveryBoyId,
              assignedDeliveryBoyName: rider.fullName,
              deliveryStatus: 'Assigned',
              deliveryFee: resolvedFee,
              deliveryAssignedAt: now,
              deliveryAcceptedAt: undefined,
              deliveryPickedUpAt: undefined,
              deliveryCompletedAt: undefined,
              deliveryFailureReason: undefined,
              deliveryNotificationUnread: true,
              status: o.status === 'Confirmed' ? 'Packed' : o.status,
              updatedAt: now,
            }
          : o
      )
    );
    return { ok: true };
  };

  const addCategory = (name: string): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    const clean = name.trim();
    if (!clean) return { ok: false, error: 'Category name cannot be empty.' };
    if (categories.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      return { ok: false, error: 'This category already exists.' };
    }
    setCategories((prev) => [...prev, clean]);
    return { ok: true };
  };

  const renameCategory = (
    oldName: string,
    newName: string
  ): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    const clean = newName.trim();
    if (!clean) return { ok: false, error: 'New category name cannot be empty.' };
    if (
      categories.some(
        (c) => c.toLowerCase() === clean.toLowerCase() && c !== oldName
      )
    ) {
      return { ok: false, error: 'Another category already uses this name.' };
    }
    setCategories((prev) => prev.map((c) => (c === oldName ? clean : c)));
    setProducts((prev) =>
      prev.map((p) => (p.category === oldName ? { ...p, category: clean } : p))
    );
    return { ok: true };
  };

  const deleteCategory = (name: string): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    const inUse = products.some((p) => p.category === name);
    if (inUse) {
      return {
        ok: false,
        error: 'Reassign or delete products in this category before removing it.',
      };
    }
    setCategories((prev) => prev.filter((c) => c !== name));
    return { ok: true };
  };

  const resetDemoCatalog = () => {
    if (!isAdmin) return;
    setProducts(INITIAL_PRODUCTS);
    setCategories(DEFAULT_CATEGORIES);
  };

  const updateReferralSettings = (
    settings: ReferralSettings
  ): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    if (
      !Number.isFinite(settings.referrerBonusAmount) ||
      settings.referrerBonusAmount < 0 ||
      settings.referrerBonusAmount > 50000
    ) {
      return { ok: false, error: 'Referrer bonus must be between ₹0 and ₹50,000.' };
    }
    if (
      !Number.isFinite(settings.refereeBonusAmount) ||
      settings.refereeBonusAmount < 0 ||
      settings.refereeBonusAmount > 50000
    ) {
      return { ok: false, error: 'New customer bonus must be between ₹0 and ₹50,000.' };
    }
    if (
      !Number.isFinite(settings.minimumEligibleOrderAmount) ||
      settings.minimumEligibleOrderAmount < 0 ||
      settings.minimumEligibleOrderAmount > 100000
    ) {
      return { ok: false, error: 'Minimum eligible order must be ₹0–₹1,00,000.' };
    }
    if (
      !Number.isFinite(settings.minOrderToRedeemBonus) ||
      settings.minOrderToRedeemBonus < 0 ||
      settings.minOrderToRedeemBonus > 100000
    ) {
      return { ok: false, error: 'Minimum order to redeem bonus must be ₹0–₹1,00,000.' };
    }
    if (
      !Number.isFinite(settings.maxBonusUsagePercentPerOrder) ||
      settings.maxBonusUsagePercentPerOrder < 1 ||
      settings.maxBonusUsagePercentPerOrder > 100
    ) {
      return { ok: false, error: 'Max bonus usage per order must be between 1% and 100%.' };
    }

    setReferralSettings({
      enabled: Boolean(settings.enabled),
      referrerBonusAmount: Math.round(settings.referrerBonusAmount),
      refereeBonusAmount: Math.round(settings.refereeBonusAmount),
      minimumEligibleOrderAmount: Math.round(settings.minimumEligibleOrderAmount),
      qualifyingTrigger:
        settings.qualifyingTrigger === 'Confirmed' ? 'Confirmed' : 'Delivered',
      requireVerifiedPaymentForReward: Boolean(settings.requireVerifiedPaymentForReward),
      minOrderToRedeemBonus: Math.round(settings.minOrderToRedeemBonus),
      maxBonusUsagePercentPerOrder: Math.round(settings.maxBonusUsagePercentPerOrder),
      rewardNote: settings.rewardNote.trim() || DEFAULT_REFERRAL_SETTINGS.rewardNote,
    });
    return { ok: true };
  };

  const toggleUserReferralSuspension = (
    userId: string,
    suspended: boolean,
    reason?: string
  ): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    const target = users.find((u) => u.id === userId && u.role === 'customer');
    if (!target) return { ok: false, error: 'Customer account not found.' };
    setUsers((prev) =>
      prev.map((u) =>
        u.id === userId
          ? {
              ...u,
              referralSuspended: suspended,
              referralSuspensionReason: suspended
                ? reason?.trim() || 'Suspended by Admin for referral review'
                : undefined,
            }
          : u
      )
    );
    return { ok: true };
  };

  const reverseReferralReward = (
    referralId: string,
    reason?: string
  ): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    const refRec = referrals.find((r) => r.id === referralId);
    if (!refRec) return { ok: false, error: 'Referral record not found.' };
    if (refRec.status !== 'Reward Credited') {
      return { ok: false, error: 'Only credited referrals can be reversed.' };
    }

    const now = new Date().toISOString();
    const cleanReason =
      reason?.trim() || 'Reversed by Admin (cancelled/refunded or invalid order)';
    let workingUsers = [...users];
    let workingTx = [...bonusTransactions];

    const referrer = workingUsers.find((u) => u.id === refRec.referrerId);
    if (referrer && refRec.referrerBonusAmount > 0) {
      const nextBal = Math.max(
        0,
        (referrer.bonusBalance ?? 0) - refRec.referrerBonusAmount
      );
      const nextEarned = Math.max(
        0,
        (referrer.totalBonusEarned ?? 0) - refRec.referrerBonusAmount
      );
      workingUsers = workingUsers.map((u) =>
        u.id === referrer.id
          ? { ...u, bonusBalance: nextBal, totalBonusEarned: nextEarned }
          : u
      );
      workingTx = [
        {
          id: `btx_${Date.now()}_arev1`,
          userId: referrer.id,
          userName: referrer.name,
          type: 'Reward Reversal',
          direction: 'debit',
          amount: refRec.referrerBonusAmount,
          balanceAfter: nextBal,
          orderId: refRec.qualifyingOrderId,
          referralId: refRec.id,
          note: cleanReason,
          createdAt: now,
        },
        ...workingTx,
      ];
    }

    const referee = workingUsers.find((u) => u.id === refRec.refereeId);
    if (referee && refRec.refereeBonusAmount > 0) {
      const nextRefBal = Math.max(
        0,
        (referee.bonusBalance ?? 0) - refRec.refereeBonusAmount
      );
      const nextRefEarned = Math.max(
        0,
        (referee.totalBonusEarned ?? 0) - refRec.refereeBonusAmount
      );
      workingUsers = workingUsers.map((u) =>
        u.id === referee.id
          ? { ...u, bonusBalance: nextRefBal, totalBonusEarned: nextRefEarned }
          : u
      );
      workingTx = [
        {
          id: `btx_${Date.now()}_arev2`,
          userId: referee.id,
          userName: referee.name,
          type: 'Reward Reversal',
          direction: 'debit',
          amount: refRec.refereeBonusAmount,
          balanceAfter: nextRefBal,
          orderId: refRec.qualifyingOrderId,
          referralId: refRec.id,
          note: cleanReason,
          createdAt: now,
        },
        ...workingTx,
      ];
    }

    setUsers(workingUsers);
    setBonusTransactions(workingTx);
    setReferrals((prev) =>
      prev.map((r) =>
        r.id === referralId
          ? {
              ...r,
              status: 'Reversed',
              reversedAt: now,
              reverseReason: cleanReason,
              updatedAt: now,
            }
          : r
      )
    );
    if (refRec.qualifyingOrderId) {
      setOrders((prev) =>
        prev.map((o) =>
          o.id === refRec.qualifyingOrderId
            ? { ...o, referralRewardCredited: false, updatedAt: now }
            : o
        )
      );
    }
    return { ok: true };
  };

  const rejectReferralAsFraud = (
    referralId: string,
    reason?: string,
    suspendUser = false
  ): { ok: boolean; error?: string } => {
    if (!isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    const refRec = referrals.find((r) => r.id === referralId);
    if (!refRec) return { ok: false, error: 'Referral record not found.' };
    if (refRec.status === 'Reward Credited') {
      const rev = reverseReferralReward(
        referralId,
        reason || 'Rejected as fraudulent by Admin'
      );
      if (!rev.ok) return rev;
    }

    const now = new Date().toISOString();
    const cleanReason = reason?.trim() || 'Rejected by Admin as invalid/fraudulent referral';
    setReferrals((prev) =>
      prev.map((r) =>
        r.id === referralId
          ? {
              ...r,
              status: 'Rejected (Fraud)',
              reverseReason: cleanReason,
              reversedAt: now,
              updatedAt: now,
            }
          : r
      )
    );

    if (suspendUser) {
      setUsers((prev) =>
        prev.map((u) =>
          u.id === refRec.referrerId || u.id === refRec.refereeId
            ? {
                ...u,
                referralSuspended: true,
                referralSuspensionReason: cleanReason,
              }
            : u
        )
      );
    }
    return { ok: true };
  };

  const value: StoreContextValue = {
    isReady,
    storageWarning,
    products,
    categories,
    cart,
    cartCount,
    cartSubtotal,
    cartShipping,
    cartTotal,
    orders,
    customerOrders,
    tickets,
    currentUser,
    hasAdminAccount,
    isAdmin,
    upiSettings,
    liveSell,
    liveSellProducts,
    storeSettings,
    memberCards,
    deviceCardIds,
    activeMemberCard,
    pendingMemberCard,
    deliveryBoys,
    isDeliveryBoy,
    currentDeliveryBoy,
    deliveryAssignedOrders,
    unreadDeliveryNotificationsCount,
    wishlistIds,
    reviews,
    recentlyViewedIds,
    deliveryLocation,
    referralSettings,
    referrals,
    myReferrals,
    myReferralSourceRecord,
    bonusTransactions,
    myBonusTransactions,
    customerAccounts,
    pendingReferralCode,
    setPendingReferralCode,
    validateReferralCode,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    placeOrder,
    cancelCustomerOrder,
    findOrderById,
    purchaseMemberCard,
    findMemberCardByMemberId,
    registerCustomer,
    registerDeliveryBoy,
    loginAccount,
    setupInitialAdmin,
    logout,
    saveCustomerAddress,
    updateCustomerProfile,
    toggleWishlist,
    addProductReview,
    recordProductView,
    setDeliveryLocation,
    respondToDeliveryAssignment,
    updateDeliveryStatusByRider,
    markDeliveryNotificationsRead,
    submitSupportTicket,
    addProduct,
    updateProduct,
    deleteProduct,
    updateOrderStatus,
    updateOrderPaymentStatus,
    updateOrderTracking,
    updateOrderVideo,
    deleteOrder,
    updateUpiSettings,
    updateLiveSell,
    toggleLiveSellProduct,
    updateStoreSettings,
    updateDeliveryChargeSettings,
    updateSupportTicketStatus,
    issueMemberCardByAdmin,
    updateMemberCardByAdmin,
    approveMemberCardByAdmin,
    deleteMemberCard,
    approveDeliveryBoy,
    rejectDeliveryBoy,
    toggleDeliveryBoyActive,
    updateDeliveryBoyFee,
    assignOrderToDeliveryBoy,
    addCategory,
    renameCategory,
    deleteCategory,
    resetDemoCatalog,
    updateReferralSettings,
    toggleUserReferralSuspension,
    reverseReferralReward,
    rejectReferralAsFraud,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
