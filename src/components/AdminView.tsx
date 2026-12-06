import {
  Ban,
  Check,
  Clapperboard,
  Copy,
  CreditCard,
  Download,
  Edit3,
  Gift,
  ImagePlus,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
  Ticket,
  Trash2,
  Truck,
  UserCheck,
  Users,
  UserX,
  Video,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_LUCKY_WHEEL_SETTINGS,
  DEFAULT_MEMBER_CARD_CONFIG,
  DEFAULT_REFERRAL_SETTINGS,
  DEFAULT_STORE_SETTINGS,
  DEFAULT_UPI_SETTINGS,
  HERO_BANNER_IMAGE,
} from '../../server/seedCatalog';
import { useStore } from '../context/StoreContext';
import {
  AppView,
  CouponStatus,
  LuckyWheelRewardType,
  LuckyWheelSlice,
  MemberCard,
  MemberCardStatus,
  Offer,
  OrderStatus,
  PaymentGatewayProvider,
  PaymentMethodsConfig,
  PaymentStatus,
  PaymentTransactionStatus,
  Product,
  ProductColor,
  ProductReel,
  ReferralQualifyingTrigger,
  ReferralStatus,
} from '../types/store';
import { uploadAdminMediaFile } from '../utils/api';
import {
  addOneYearIsoDate,
  formatDateIN,
  formatINR,
  getTodayIsoDate,
  isMemberCardCurrentlyValid,
  isSafeExternalUrl,
  isSafeImageSource,
  validateUpiTransaction,
} from '../utils/format';
import { downloadOrderReceipt } from '../utils/receipt';
import { AdminLoginView } from './AdminLoginView';
import { MemberCardGraphic } from './MemberCardGraphic';
import { NimoLogo } from './NimoLogo';
import { ProductMedia } from './ProductMedia';
import { VideoPlayerPanel } from './VideoPlayerPanel';

export type AdminTab =
  | 'overview'
  | 'products'
  | 'orders'
  | 'payments'
  | 'customers'
  | 'reels'
  | 'wheel'
  | 'offers'
  | 'cards'
  | 'delivery'
  | 'referrals'
  | 'categories'
  | 'upi'
  | 'store';

const CARD_STATUSES: MemberCardStatus[] = ['Active', 'Pending Approval', 'Cancelled'];

const PAYMENT_STATUSES: PaymentStatus[] = [
  'Pending Verification',
  'Verified & Paid',
  'Pay on Delivery',
  'Payment Not Received',
  'Failed',
  'Partially Refunded',
  'Refunded',
];

const ORDER_STATUSES: OrderStatus[] = [
  'Confirmed',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
];

const SIZE_PRESETS: Record<string, string[]> = {
  Tops: ['S', 'M', 'L', 'XL'],
  Bottoms: ['28', '30', '32', '34', '36'],
  Footwear: ['UK 7', 'UK 8', 'UK 9', 'UK 10'],
  'One Size': ['Free Size'],
};

const WHEEL_REWARD_TYPE_LABELS: Record<LuckyWheelRewardType, string> = {
  percent_discount: '% Discount Coupon',
  fixed_discount: '₹ Off Coupon',
  wallet_bonus: 'Wallet Bonus (₹)',
  member_card: 'Member Card Discount Coupon',
  try_again: 'Try Again (No Reward)',
};

function getCategoryFallbackSvg(category: string): string {
  const lower = category.trim().toLowerCase();
  if (lower === 'shirts') return 'svg:shirt-oxford';
  if (lower === 't-shirts') return 'svg:tshirt-supima';
  if (lower === 'jeans') return 'svg:jeans-tapered';
  if (lower === 'pants') return 'svg:pants-utility';
  if (lower === 'shoes') return 'svg:shoes-runner';
  return 'svg:nimo-generic';
}

interface ProductFormState {
  name: string;
  category: string;
  price: string;
  compareAtPrice: string;
  stock: string;
  description: string;
  fabricCare: string;
  imageUrl: string;
  galleryImages: string[];
  sizesText: string;
  colors: ProductColor[];
  featured: boolean;
  isNewArrival: boolean;
}

export function AdminView({
  initialTab = 'overview',
  onNavigate,
  onAdminLoggedOut,
}: {
  initialTab?: AdminTab;
  onNavigate?: (view: AppView) => void;
  onAdminLoggedOut?: () => void;
}) {
  const {
    products,
    categories,
    orders,
    tickets,
    currentUser,
    isAdmin,
    upiSettings,
    paymentSettings,
    paymentTransactions,
    storeSettings,
    memberCards,
    memberCardConfig,
    offers,
    coupons,
    luckyWheelSettings,
    wheelSpins,
    reels,
    deliveryBoys,
    referralSettings,
    referrals,
    bonusTransactions,
    customerAccounts,
    logout,
    updateAdminCredentials,
    addProduct,
    updateProduct,
    deleteProduct,
    updateOrderStatus,
    updateOrderPaymentStatus,
    updateOrderTracking,
    updateOrderVideo,
    updateUpiSettings,
    updatePaymentSettings,
    clearGatewaySecrets,
    processPaymentRefund,
    updateStoreSettings,
    updateDeliveryChargeSettings,
    updateTicketStatus,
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
    approveDeliveryBoy,
    rejectDeliveryBoy,
    toggleDeliveryBoyActive,
    updateDeliveryBoyFee,
    assignDeliveryBoyToOrder,
    deleteOrder,
    addCategory,
    renameCategory,
    deleteCategory,
    resetDemoCatalog,
    updateReferralSettings,
    toggleUserReferralSuspension,
    reverseReferralReward,
    markReferralFraudulent,
  } = useStore();

  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);

  // Catalogue states
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [showProductForm, setShowProductForm] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{
    current: number;
    total: number;
    fileName: string;
  } | null>(null);
  const [newPhotoUrl, setNewPhotoUrl] = useState('');
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#18181B');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [customCategoryDraft, setCustomCategoryDraft] = useState('');

  // Category states
  const [newCategoryName, setNewCategoryName] = useState('');
  const [renamingCategory, setRenamingCategory] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [categoryError, setCategoryError] = useState<string | null>(null);

  // UPI settings states
  const [upiQrDraft, setUpiQrDraft] = useState(upiSettings.qrImageUrl);
  const [upiIdDraft, setUpiIdDraft] = useState(upiSettings.upiId);
  const [merchantNameDraft, setMerchantNameDraft] = useState(upiSettings.merchantName);
  const [uploadingQr, setUploadingQr] = useState(false);
  const [upiSavedMsg, setUpiSavedMsg] = useState<string | null>(null);
  const [upiError, setUpiError] = useState<string | null>(null);

  // Orders & UTR check states
  const [txnCheckQuery, setTxnCheckQuery] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<'ALL' | PaymentStatus>('ALL');
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = useState<string | null>(null);
  const [orderVideoInputs, setOrderVideoInputs] = useState<Record<string, string>>({});
  const [orderVideoStatus, setOrderVideoStatus] = useState<{
    orderId: string;
    ok: boolean;
    text: string;
  } | null>(null);
  const [uploadingOrderVideoId, setUploadingOrderVideoId] = useState<string | null>(null);
  const [trackingDrafts, setTrackingDrafts] = useState<
    Record<string, { courier: string; number: string; eta: string }>
  >({});

  // Delivery Charge drafts
  const [deliveryChargeDraft, setDeliveryChargeDraft] = useState(
    String(storeSettings.deliveryCharge ?? 0)
  );
  const [freeThresholdDraft, setFreeThresholdDraft] = useState(
    String(storeSettings.freeDeliveryThreshold ?? 0)
  );
  const [deliveryChargeMsg, setDeliveryChargeMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  // Storefront Logo, Hero & Contact drafts
  const [appLogoDraft, setAppLogoDraft] = useState(storeSettings.appLogoUrl || '');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [heroKickerDraft, setHeroKickerDraft] = useState(storeSettings.heroKicker);
  const [heroHeadlineDraft, setHeroHeadlineDraft] = useState(storeSettings.heroHeadline);
  const [heroSubtitleDraft, setHeroSubtitleDraft] = useState(storeSettings.heroSubtitle);
  const [heroImageDraft, setHeroImageDraft] = useState(storeSettings.heroImageUrl);
  const [whatsappDraft, setWhatsappDraft] = useState(storeSettings.whatsappNumber);
  const [supportEmailDraft, setSupportEmailDraft] = useState(storeSettings.supportEmail);
  const [storeLocationDraft, setStoreLocationDraft] = useState(storeSettings.storeLocation);
  const [uploadingHeroImage, setUploadingHeroImage] = useState(false);
  const [storeSavedMsg, setStoreSavedMsg] = useState<string | null>(null);
  const [storeError, setStoreError] = useState<string | null>(null);

  // Reels Admin states
  const [reelProductId, setReelProductId] = useState(products[0]?.id || '');
  const [reelVideoUrl, setReelVideoUrl] = useState('');
  const [reelThumbUrl, setReelThumbUrl] = useState('');
  const [reelCaption, setReelCaption] = useState('');
  const [reelActive, setReelActive] = useState(true);
  const [uploadingReelVideo, setUploadingReelVideo] = useState(false);
  const [uploadingReelThumb, setUploadingReelThumb] = useState(false);
  const [reelMsg, setReelMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [editingReelId, setEditingReelId] = useState<string | null>(null);
  const [editReelCaption, setEditReelCaption] = useState('');
  const [editReelProductId, setEditReelProductId] = useState('');

  // Lucky Wheel Admin states
  const [wheelEnabledDraft, setWheelEnabledDraft] = useState(luckyWheelSettings.enabled);
  const [wheelLimitDraft, setWheelLimitDraft] = useState(String(luckyWheelSettings.dailySpinLimit));
  const [wheelMinOrderDraft, setWheelMinOrderDraft] = useState(
    String(luckyWheelSettings.minOrderAmount)
  );
  const [wheelExpiryDaysDraft, setWheelExpiryDaysDraft] = useState(
    String(luckyWheelSettings.rewardExpiryDays)
  );
  const [wheelMaxDiscountDraft, setWheelMaxDiscountDraft] = useState(
    String(luckyWheelSettings.maxDiscountAmount)
  );
  const [wheelSlicesDraft, setWheelSlicesDraft] = useState<LuckyWheelSlice[]>(
    luckyWheelSettings.slices
  );
  const [wheelSaveMsg, setWheelSaveMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Offers & Coupons Admin states
  const [editingOfferId, setEditingOfferId] = useState<string | null>(null);
  const [offerName, setOfferName] = useState('');
  const [offerDesc, setOfferDesc] = useState('');
  const [offerType, setOfferType] = useState<'percent' | 'fixed'>('percent');
  const [offerValue, setOfferValue] = useState('10');
  const [offerMaxDiscount, setOfferMaxDiscount] = useState('500');
  const [offerMinOrder, setOfferMinOrder] = useState('499');
  const [offerExpiry, setOfferExpiry] = useState(() => {
    const d = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  });
  const [offerActive, setOfferActive] = useState(true);
  const [offerMsg, setOfferMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [cpnCode, setCpnCode] = useState('');
  const [cpnTitle, setCpnTitle] = useState('');
  const [cpnType, setCpnType] = useState<'percent' | 'fixed'>('percent');
  const [cpnValue, setCpnValue] = useState('10');
  const [cpnMaxDiscount, setCpnMaxDiscount] = useState('300');
  const [cpnMinOrder, setCpnMinOrder] = useState('299');
  const [cpnPhone, setCpnPhone] = useState('');
  const [cpnCardId, setCpnCardId] = useState('');
  const [cpnExpiry, setCpnExpiry] = useState(() => {
    const d = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  });
  const [cpnRestoreOnCancel, setCpnRestoreOnCancel] = useState(true);
  const [cpnMsg, setCpnMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [cpnFilter, setCpnFilter] = useState<'ALL' | CouponStatus>('ALL');

  // Membership Card Global Config + Card Issuance
  const [mcName, setMcName] = useState(memberCardConfig.cardName);
  const [mcSubtitle, setMcSubtitle] = useState(memberCardConfig.subtitle);
  const [mcPrice, setMcPrice] = useState(String(memberCardConfig.price));
  const [mcDiscountPct, setMcDiscountPct] = useState(String(memberCardConfig.discountPercent));
  const [mcValidityLabel, setMcValidityLabel] = useState(memberCardConfig.validityLabel);
  const [mcEligibilityNote, setMcEligibilityNote] = useState(memberCardConfig.eligibilityNote);
  const [mcBenefitsText, setMcBenefitsText] = useState(memberCardConfig.benefits.join('\n'));
  const [mcConfigMsg, setMcConfigMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [cardCustomerName, setCardCustomerName] = useState('');
  const [cardMobile, setCardMobile] = useState('');
  const [cardMemberId, setCardMemberId] = useState(
    () => `NIMO-CARD-${Math.floor(1000 + Math.random() * 9000)}`
  );
  const [cardIssueDate, setCardIssueDate] = useState(() => getTodayIsoDate());
  const [cardValidDate, setCardValidDate] = useState(() => addOneYearIsoDate(getTodayIsoDate()));
  const [cardDiscountPct, setCardDiscountPct] = useState(String(memberCardConfig.discountPercent));
  const [cardStatus, setCardStatus] = useState<MemberCardStatus>('Active');
  const [cardPaymentStatus, setCardPaymentStatus] = useState<PaymentStatus>('Verified & Paid');
  const [cardSearch, setCardSearch] = useState('');
  const [cardFormMsg, setCardFormMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmDeleteCardId, setConfirmDeleteCardId] = useState<string | null>(null);

  // Delivery Boy Admin states
  const [selectedRiderByOrder, setSelectedRiderByOrder] = useState<Record<string, string>>({});
  const [feeByOrder, setFeeByOrder] = useState<Record<string, string>>({});
  const [assignMsgByOrder, setAssignMsgByOrder] = useState<
    Record<string, { ok: boolean; text: string }>
  >({});
  const [feeDraftByRider, setFeeDraftByRider] = useState<Record<string, string>>({});
  const [deliveryBoyMsg, setDeliveryBoyMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [deliveryBoySearch, setDeliveryBoySearch] = useState('');

  // Referral & Bonus Admin states
  const [refEnabledDraft, setRefEnabledDraft] = useState(referralSettings.enabled);
  const [refReferrerBonusDraft, setRefReferrerBonusDraft] = useState(
    String(referralSettings.referrerBonusAmount)
  );
  const [refRefereeBonusDraft, setRefRefereeBonusDraft] = useState(
    String(referralSettings.refereeBonusAmount)
  );
  const [refMinOrderDraft, setRefMinOrderDraft] = useState(
    String(referralSettings.minimumEligibleOrderAmount)
  );
  const [refTriggerDraft, setRefTriggerDraft] = useState<ReferralQualifyingTrigger>(
    referralSettings.qualifyingTrigger
  );
  const [refVerifyPayDraft, setRefVerifyPayDraft] = useState(
    referralSettings.requireVerifiedPaymentForReward
  );
  const [refMinRedeemDraft, setRefMinRedeemDraft] = useState(
    String(referralSettings.minOrderToRedeemBonus)
  );
  const [refMaxPercentDraft, setRefMaxPercentDraft] = useState(
    String(referralSettings.maxBonusUsagePercentPerOrder)
  );
  const [refNoteDraft, setRefNoteDraft] = useState(referralSettings.rewardNote);
  const [refSettingsMsg, setRefSettingsMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [refFilterStatus, setRefFilterStatus] = useState<'ALL' | ReferralStatus>('ALL');
  const [refSearch, setRefSearch] = useState('');
  const [refCustomerSearch, setRefCustomerSearch] = useState('');
  const [refActionMsg, setRefActionMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Customers tab & Admin Credentials states
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerActionMsg, setCustomerActionMsg] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const [customerCouponBusyId, setCustomerCouponBusyId] = useState<string | null>(null);
  const [credCurrentPassword, setCredCurrentPassword] = useState('');
  const [credUsernameDraft, setCredUsernameDraft] = useState(currentUser?.username || '');
  const [credEmailDraft, setCredEmailDraft] = useState(currentUser?.email || '');
  const [credNewPassword, setCredNewPassword] = useState('');
  const [credMsg, setCredMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [savingCreds, setSavingCreds] = useState(false);

  // Payment Gateway Settings & Transactions states
  const [payActiveGateway, setPayActiveGateway] = useState<PaymentGatewayProvider>(
    paymentSettings.activeGateway
  );
  const [payGatewayMode, setPayGatewayMode] = useState<'test' | 'live'>(
    paymentSettings.gatewayMode
  );
  const [payMethodsDraft, setPayMethodsDraft] = useState<PaymentMethodsConfig>(
    paymentSettings.methods
  );
  const [payRzpKeyId, setPayRzpKeyId] = useState(paymentSettings.razorpayKeyId || '');
  const [payRzpSecret, setPayRzpSecret] = useState('');
  const [payRzpWebhookSecret, setPayRzpWebhookSecret] = useState('');
  const [payCfAppId, setPayCfAppId] = useState(paymentSettings.cashfreeAppId || '');
  const [payCfSecret, setPayCfSecret] = useState('');
  const [paySaveBusy, setPaySaveBusy] = useState(false);
  const [paySaveMsg, setPaySaveMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [txSearchQuery, setTxSearchQuery] = useState('');
  const [txStatusFilter, setTxStatusFilter] = useState<'ALL' | PaymentTransactionStatus>('ALL');
  const [refundTxId, setRefundTxId] = useState<string | null>(null);
  const [refundAmountDraft, setRefundAmountDraft] = useState('');
  const [refundReasonDraft, setRefundReasonDraft] = useState('');
  const [refundBusy, setRefundBusy] = useState(false);
  const [refundMsg, setRefundMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState<'razorpay' | 'cashfree' | null>(null);

  // Sync drafts when server settings load
  useEffect(() => {
    if (currentUser?.role === 'admin') {
      setCredUsernameDraft(currentUser.username || '');
      setCredEmailDraft(currentUser.email || '');
    }
  }, [currentUser]);

  useEffect(() => {
    setAppLogoDraft(storeSettings.appLogoUrl || '');
    setHeroKickerDraft(storeSettings.heroKicker);
    setHeroHeadlineDraft(storeSettings.heroHeadline);
    setHeroSubtitleDraft(storeSettings.heroSubtitle);
    setHeroImageDraft(storeSettings.heroImageUrl);
    setWhatsappDraft(storeSettings.whatsappNumber);
    setSupportEmailDraft(storeSettings.supportEmail);
    setStoreLocationDraft(storeSettings.storeLocation);
    setDeliveryChargeDraft(String(storeSettings.deliveryCharge ?? 0));
    setFreeThresholdDraft(String(storeSettings.freeDeliveryThreshold ?? 0));
  }, [storeSettings]);

  useEffect(() => {
    setUpiQrDraft(upiSettings.qrImageUrl);
    setUpiIdDraft(upiSettings.upiId);
    setMerchantNameDraft(upiSettings.merchantName);
  }, [upiSettings]);

  useEffect(() => {
    setWheelEnabledDraft(luckyWheelSettings.enabled);
    setWheelLimitDraft(String(luckyWheelSettings.dailySpinLimit));
    setWheelMinOrderDraft(String(luckyWheelSettings.minOrderAmount));
    setWheelExpiryDaysDraft(String(luckyWheelSettings.rewardExpiryDays));
    setWheelMaxDiscountDraft(String(luckyWheelSettings.maxDiscountAmount));
    setWheelSlicesDraft(luckyWheelSettings.slices);
  }, [luckyWheelSettings]);

  useEffect(() => {
    setMcName(memberCardConfig.cardName);
    setMcSubtitle(memberCardConfig.subtitle);
    setMcPrice(String(memberCardConfig.price));
    setMcDiscountPct(String(memberCardConfig.discountPercent));
    setMcValidityLabel(memberCardConfig.validityLabel);
    setMcEligibilityNote(memberCardConfig.eligibilityNote);
    setMcBenefitsText(memberCardConfig.benefits.join('\n'));
  }, [memberCardConfig]);

  useEffect(() => {
    setRefEnabledDraft(referralSettings.enabled);
    setRefReferrerBonusDraft(String(referralSettings.referrerBonusAmount));
    setRefRefereeBonusDraft(String(referralSettings.refereeBonusAmount));
    setRefMinOrderDraft(String(referralSettings.minimumEligibleOrderAmount));
    setRefTriggerDraft(referralSettings.qualifyingTrigger);
    setRefVerifyPayDraft(referralSettings.requireVerifiedPaymentForReward);
    setRefMinRedeemDraft(String(referralSettings.minOrderToRedeemBonus));
    setRefMaxPercentDraft(String(referralSettings.maxBonusUsagePercentPerOrder));
    setRefNoteDraft(referralSettings.rewardNote);
  }, [referralSettings]);

  useEffect(() => {
    setPayActiveGateway(paymentSettings.activeGateway);
    setPayGatewayMode(paymentSettings.gatewayMode);
    setPayMethodsDraft(paymentSettings.methods);
    setPayRzpKeyId(paymentSettings.razorpayKeyId || '');
    setPayCfAppId(paymentSettings.cashfreeAppId || '');
  }, [paymentSettings]);

  const paymentReportStats = useMemo(() => {
    const capturedStatuses: PaymentTransactionStatus[] = [
      'captured',
      'partially_refunded',
      'refunded',
    ];
    const onlineTx = paymentTransactions.filter(
      (t) => t.gateway === 'razorpay' || t.gateway === 'cashfree'
    );
    const capturedOnline = onlineTx.filter((t) => capturedStatuses.includes(t.status));
    const totalOnlineCaptured = capturedOnline.reduce((sum, t) => sum + t.amount, 0);
    const totalRefunded = paymentTransactions.reduce(
      (sum, t) => sum + (t.refundAmount || 0),
      0
    );
    const pendingOrFailedCount = onlineTx.filter(
      (t) => t.status === 'pending' || t.status === 'failed' || t.status === 'created'
    ).length;
    const byMethod = {
      UPI: paymentTransactions
        .filter((t) => t.method === 'UPI' && capturedStatuses.includes(t.status))
        .reduce((s, t) => s + t.amount, 0),
      CARD: paymentTransactions
        .filter((t) => t.method === 'CARD' && capturedStatuses.includes(t.status))
        .reduce((s, t) => s + t.amount, 0),
      NETBANKING: paymentTransactions
        .filter((t) => t.method === 'NETBANKING' && capturedStatuses.includes(t.status))
        .reduce((s, t) => s + t.amount, 0),
      COD: orders
        .filter((o) => o.paymentMethod === 'COD' && o.status !== 'Cancelled')
        .reduce((s, o) => s + o.total, 0),
    };
    return {
      totalOnlineCaptured,
      capturedCount: capturedOnline.length,
      totalRefunded,
      pendingOrFailedCount,
      byMethod,
    };
  }, [paymentTransactions, orders]);

  const emptyForm = (initialCategory?: string): ProductFormState => {
    const targetCategory = initialCategory || categories[0] || 'Shirts';
    const isOthers = targetCategory.toLowerCase() === 'others';
    return {
      name: '',
      category: targetCategory,
      price: '',
      compareAtPrice: '',
      stock: '15',
      description: '',
      fabricCare: isOthers ? 'Standard Nimo Quality Care' : '100% Cotton · Machine wash cold',
      imageUrl: '',
      galleryImages: [],
      sizesText: isOthers ? 'Free Size' : 'S, M, L, XL',
      colors: [{ name: 'Obsidian', hex: '#18181B' }],
      featured: false,
      isNewArrival: true,
    };
  };

  const [productForm, setProductForm] = useState<ProductFormState>(() => emptyForm());

  const stats = useMemo(() => {
    const revenue = orders
      .filter((o) => o.status !== 'Cancelled')
      .reduce((sum, o) => sum + o.total, 0);
    const pendingOrders = orders.filter(
      (o) => o.status !== 'Delivered' && o.status !== 'Cancelled'
    ).length;
    const lowStockCount = products.filter((p) => p.stock <= 5).length;
    return { revenue, pendingOrders, lowStockCount };
  }, [orders, products]);

  const pendingMemberCards = useMemo(
    () => memberCards.filter((c) => c.status === 'Pending Approval'),
    [memberCards]
  );

  const pendingDeliveryBoys = useMemo(
    () => deliveryBoys.filter((d) => d.approvalStatus === 'Pending Approval'),
    [deliveryBoys]
  );

  const approvedActiveDeliveryBoys = useMemo(
    () => deliveryBoys.filter((d) => d.approvalStatus === 'Approved' && d.isActive),
    [deliveryBoys]
  );

  const referralSummaryStats = useMemo(() => {
    const creditedCount = referrals.filter((r) => r.status === 'Reward Credited').length;
    const totalCreditedAmount = bonusTransactions
      .filter(
        (tx) =>
          tx.direction === 'credit' &&
          (tx.type === 'Referral Reward' || tx.type === 'Welcome Referral Bonus')
      )
      .reduce((sum, tx) => sum + tx.amount, 0);
    const totalRedeemedAmount = bonusTransactions
      .filter((tx) => tx.direction === 'debit' && tx.type === 'Checkout Redemption')
      .reduce((sum, tx) => sum + tx.amount, 0);
    return { creditedCount, totalCreditedAmount, totalRedeemedAmount };
  }, [referrals, bonusTransactions]);

  // Strict Private Admin Authentication Gate
  if (!isAdmin) {
    return <AdminLoginView onNavigate={onNavigate || (() => {})} />;
  }

  // Product Form Handlers
  const startCreateProduct = (initialCategory?: string) => {
    setEditingProductId(null);
    setProductForm(emptyForm(initialCategory));
    setCustomCategoryDraft('');
    setNewPhotoUrl('');
    setUploadProgress(null);
    setFormError(null);
    setShowProductForm(true);
  };

  const startEditProduct = (p: Product) => {
    const initialGallery = Array.from(
      new Set([p.imageUrl, ...(p.galleryImages || [])].map((u) => (u || '').trim()).filter(Boolean))
    );
    setEditingProductId(p.id);
    setCustomCategoryDraft('');
    setProductForm({
      name: p.name,
      category: p.category,
      price: String(p.price),
      compareAtPrice: p.compareAtPrice ? String(p.compareAtPrice) : '',
      stock: String(p.stock),
      description: p.description,
      fabricCare: p.fabricCare,
      imageUrl: initialGallery[0] || p.imageUrl,
      galleryImages: initialGallery,
      sizesText: p.sizes.join(', '),
      colors: p.colors.length > 0 ? p.colors : [{ name: 'Default', hex: '#18181B' }],
      featured: p.featured,
      isNewArrival: p.isNewArrival,
    });
    setNewPhotoUrl('');
    setUploadProgress(null);
    setFormError(null);
    setShowProductForm(true);
  };

  const handleMultiImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    e.target.value = '';
    if (selectedFiles.length === 0) return;

    setFormError(null);
    const maxPhotos = 8;
    const availableSlots = Math.max(0, maxPhotos - productForm.galleryImages.length);
    if (availableSlots === 0) {
      setFormError(`Maximum ${maxPhotos} photos allowed per product. Remove or replace one first.`);
      return;
    }

    const filesToProcess = selectedFiles.slice(0, availableSlots);
    setUploadingImage(true);
    const uploadedUrls: string[] = [];
    const errors: string[] = [];

    try {
      for (let i = 0; i < filesToProcess.length; i += 1) {
        const file = filesToProcess[i];
        setUploadProgress({ current: i + 1, total: filesToProcess.length, fileName: file.name });
        const res = await uploadAdminMediaFile(file, { maxWidth: 1080 });
        if (res.ok && res.url) {
          uploadedUrls.push(res.url);
        } else {
          errors.push(res.error || `Failed to upload "${file.name}".`);
        }
      }

      if (uploadedUrls.length > 0) {
        setProductForm((prev) => {
          const nextGallery = [...prev.galleryImages, ...uploadedUrls];
          return { ...prev, galleryImages: nextGallery, imageUrl: nextGallery[0] || prev.imageUrl };
        });
      }
      if (selectedFiles.length > availableSlots) {
        errors.push(`Only the first ${availableSlots} photo(s) were added.`);
      }
      if (errors.length > 0) setFormError(errors.join(' '));
    } finally {
      setUploadingImage(false);
      setUploadProgress(null);
    }
  };

  const handleReplaceImageAt = async (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFormError(null);
    setUploadingImage(true);
    setUploadProgress({ current: 1, total: 1, fileName: file.name });
    try {
      const res = await uploadAdminMediaFile(file, { maxWidth: 1080 });
      if (!res.ok || !res.url) {
        setFormError(res.error || 'Failed to replace photo.');
        return;
      }
      const nextUrl = res.url;
      setProductForm((prev) => {
        const nextGallery = [...prev.galleryImages];
        nextGallery[index] = nextUrl;
        return { ...prev, galleryImages: nextGallery, imageUrl: nextGallery[0] || nextUrl };
      });
    } finally {
      setUploadingImage(false);
      setUploadProgress(null);
    }
  };

  const handleSetMainImage = (index: number) => {
    setProductForm((prev) => {
      if (index < 0 || index >= prev.galleryImages.length) return prev;
      const chosen = prev.galleryImages[index];
      const nextGallery = [chosen, ...prev.galleryImages.filter((_, i) => i !== index)];
      return { ...prev, galleryImages: nextGallery, imageUrl: chosen };
    });
  };

  const handleRemoveImageAt = (index: number) => {
    setProductForm((prev) => {
      const nextGallery = prev.galleryImages.filter((_, i) => i !== index);
      return { ...prev, galleryImages: nextGallery, imageUrl: nextGallery[0] || '' };
    });
  };

  const handleAddImageUrl = () => {
    const clean = newPhotoUrl.trim();
    if (!clean) return;
    setFormError(null);
    if (!isSafeImageSource(clean)) {
      setFormError('Enter a valid image URL (https://...) or upload a JPG, PNG, or WEBP photo.');
      return;
    }
    if (productForm.galleryImages.length >= 8) {
      setFormError('Maximum 8 photos allowed per product.');
      return;
    }
    setProductForm((prev) => {
      const nextGallery = prev.galleryImages.includes(clean)
        ? prev.galleryImages
        : [...prev.galleryImages, clean];
      return { ...prev, galleryImages: nextGallery, imageUrl: nextGallery[0] || clean };
    });
    setNewPhotoUrl('');
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedPrice = Number(productForm.price);
    const parsedCompare = productForm.compareAtPrice ? Number(productForm.compareAtPrice) : undefined;
    const parsedStock = Math.max(0, Math.floor(Number(productForm.stock) || 0));
    const parsedSizes = productForm.sizesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (!productForm.name.trim()) {
      setFormError('Product name is required.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setFormError('Enter a valid selling price in ₹.');
      return;
    }
    if (parsedSizes.length === 0) {
      setFormError('Add at least one size (e.g. S, M, L).');
      return;
    }

    const resolvedCategory =
      productForm.category === '__custom__'
        ? customCategoryDraft.trim()
        : productForm.category.trim();
    if (!resolvedCategory) {
      setFormError('Please select a category or enter a custom category name.');
      return;
    }

    const cleanGallery = Array.from(
      new Set(
        (productForm.galleryImages.length > 0
          ? productForm.galleryImages
          : productForm.imageUrl.trim()
            ? [productForm.imageUrl.trim()]
            : []
        )
          .map((u) => u.trim())
          .filter(Boolean)
      )
    );
    const mainImageUrl =
      cleanGallery[0] || productForm.imageUrl.trim() || getCategoryFallbackSvg(resolvedCategory);

    const payload = {
      name: productForm.name.trim(),
      category: resolvedCategory,
      price: Math.round(parsedPrice),
      compareAtPrice:
        parsedCompare && parsedCompare > parsedPrice ? Math.round(parsedCompare) : undefined,
      stock: parsedStock,
      description:
        productForm.description.trim() ||
        'Contemporary Nimo wardrobe staple crafted for comfort and durability.',
      fabricCare: productForm.fabricCare.trim() || 'Machine wash cold',
      imageUrl: mainImageUrl,
      galleryImages: cleanGallery.length > 0 ? cleanGallery : [mainImageUrl],
      sizes: parsedSizes,
      colors:
        productForm.colors.length > 0
          ? productForm.colors
          : [{ name: 'Obsidian', hex: '#18181B' }],
      featured: productForm.featured,
      isNewArrival: productForm.isNewArrival,
    };

    setSavingProduct(true);
    try {
      const res = editingProductId
        ? await updateProduct(editingProductId, payload)
        : await addProduct(payload);
      if (!res.ok) {
        setFormError(res.error || 'Could not save product.');
        return;
      }
      setShowProductForm(false);
      setEditingProductId(null);
    } finally {
      setSavingProduct(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Admin Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 pb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Nimo Store Operations
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-950">
            Admin Dashboard
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Signed in as{' '}
            <strong className="text-zinc-800">
              {currentUser?.username ? `@${currentUser.username} · ` : ''}
              {currentUser?.email}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void resetDemoCatalog()}
            className="min-h-[44px] px-3.5 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 inline-flex items-center gap-1.5 hover:bg-stone-50 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restore Sample Catalog</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              await logout();
              if (onAdminLoggedOut) {
                onAdminLoggedOut();
              } else if (onNavigate) {
                onNavigate('admin-login');
              }
            }}
            className="min-h-[44px] px-4 rounded-lg bg-zinc-950 text-white text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 hover:bg-zinc-800 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1 bg-stone-100 rounded-xl w-full">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'products', label: `Catalogue (${products.length})` },
            { id: 'orders', label: `Orders & Delivery (${orders.length})` },
            { id: 'payments', label: `Payment Settings (${paymentTransactions.length})` },
            { id: 'customers', label: `Customers (${customerAccounts.length})` },
            { id: 'reels', label: `Reels (${reels.length})` },
            { id: 'wheel', label: `Lucky Wheel` },
            { id: 'offers', label: `Coupons & Offers (${coupons.length})` },
            {
              id: 'cards',
              label:
                pendingMemberCards.length > 0
                  ? `Cards (${memberCards.length} · ${pendingMemberCards.length} Pending)`
                  : `Member Cards (${memberCards.length})`,
            },
            {
              id: 'delivery',
              label:
                pendingDeliveryBoys.length > 0
                  ? `Riders (${deliveryBoys.length} · ${pendingDeliveryBoys.length} Pending)`
                  : `Delivery Boys (${deliveryBoys.length})`,
            },
            { id: 'referrals', label: `Referrals (${referrals.length})` },
            { id: 'categories', label: `Categories (${categories.length})` },
            { id: 'upi', label: 'UPI Payment' },
            { id: 'store', label: 'Storefront & Security' },
          ] as { id: AdminTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-white text-zinc-950 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-950'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
            <div className="border border-zinc-200 rounded-xl p-4 sm:p-5 bg-white">
              <p className="text-xs font-medium text-zinc-500">Total Revenue</p>
              <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-zinc-950 tabular-nums">
                {formatINR(stats.revenue)}
              </p>
            </div>
            <div className="border border-zinc-200 rounded-xl p-4 sm:p-5 bg-white">
              <p className="text-xs font-medium text-zinc-500">Active Orders</p>
              <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-zinc-950 tabular-nums">
                {stats.pendingOrders}
              </p>
            </div>
            <div className="border border-zinc-200 rounded-xl p-4 sm:p-5 bg-white">
              <p className="text-xs font-medium text-zinc-500">Catalog Products</p>
              <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-zinc-950 tabular-nums">
                {products.length}
              </p>
            </div>
            <div className="border border-zinc-200 rounded-xl p-4 sm:p-5 bg-white">
              <p className="text-xs font-medium text-zinc-500">Low Stock (≤5)</p>
              <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-zinc-950 tabular-nums">
                {stats.lowStockCount}
              </p>
            </div>
          </div>

          {pendingDeliveryBoys.length > 0 && (
            <div className="border border-sky-200 bg-sky-50/70 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Truck className="w-5 h-5 text-sky-900 shrink-0" />
                  <div>
                    <h2 className="font-display text-lg font-bold text-zinc-950">
                      Pending Delivery Boy Applications ({pendingDeliveryBoys.length})
                    </h2>
                    <p className="text-xs text-sky-900">
                      Review ID details and approve riders so they can receive order assignments.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('delivery')}
                  className="text-xs font-semibold text-zinc-950 underline underline-offset-4 cursor-pointer"
                >
                  Open Delivery Boys
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {pendingDeliveryBoys.map((rider) => (
                  <div
                    key={rider.id}
                    className="p-4 rounded-xl border border-sky-200 bg-white flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start gap-3">
                      {rider.profilePhotoUrl && isSafeImageSource(rider.profilePhotoUrl) ? (
                        <img
                          src={rider.profilePhotoUrl}
                          alt={rider.fullName}
                          className="w-11 h-11 rounded-xl object-cover border border-zinc-200 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-xl bg-stone-100 border border-zinc-200 flex items-center justify-center text-xs font-bold text-zinc-700 shrink-0">
                          {rider.fullName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-mono text-xs font-bold text-zinc-950">
                          {rider.deliveryBoyId}
                        </p>
                        <p className="text-sm font-semibold text-zinc-950 truncate">
                          {rider.fullName} · +91 {rider.mobile}
                        </p>
                        <p className="text-xs text-zinc-500 line-clamp-1">{rider.address}</p>
                        <p className="text-[11px] font-mono text-zinc-600">
                          Aadhaar: {rider.aadhaarMasked}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void approveDeliveryBoy(rider.id)}
                        className="flex-1 min-h-[40px] px-3 rounded-lg bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Approve &amp; Activate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void rejectDeliveryBoy(rider.id)}
                        className="min-h-[40px] px-3 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-red-700 hover:border-red-400 cursor-pointer whitespace-nowrap"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {pendingMemberCards.length > 0 && (
            <div className="border border-amber-200 bg-amber-50/70 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-amber-900 shrink-0" />
                  <div>
                    <h2 className="font-display text-lg font-bold text-zinc-950">
                      Pending Membership Card Approvals ({pendingMemberCards.length})
                    </h2>
                    <p className="text-xs text-amber-900">
                      Approve {formatINR(memberCardConfig.price)} card purchases to activate{' '}
                      {memberCardConfig.discountPercent}% instant savings.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('cards')}
                  className="text-xs font-semibold text-zinc-950 underline underline-offset-4 cursor-pointer"
                >
                  Open Member Cards
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {pendingMemberCards.map((card) => (
                  <div
                    key={card.id}
                    className="p-4 rounded-xl border border-amber-200 bg-white flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-zinc-950">
                          {card.memberId}
                        </span>
                        <span className="text-[11px] font-semibold text-amber-800">
                          {card.paymentMethod} · {formatINR(card.price)}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-zinc-950">
                        {card.customerName}
                        {card.mobile ? ` · +91 ${card.mobile}` : ''}
                      </p>
                      {card.addressLine && (
                        <p className="text-xs text-zinc-500">
                          {card.addressLine}, {card.district}, {card.state} - {card.pinCode}
                        </p>
                      )}
                      {card.upiTransactionId && (
                        <p className="text-xs font-mono text-zinc-600">
                          UTR: {card.upiTransactionId}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void adminApproveMemberCard(card.id)}
                        className="flex-1 min-h-[40px] px-3 rounded-lg bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Approve {card.discountPercent}% Card</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void adminUpdateMemberCard(card.id, {
                            status: 'Cancelled',
                            paymentStatus: 'Payment Not Received',
                          })
                        }
                        className="min-h-[40px] px-3 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-red-700 hover:border-red-400 cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="border border-zinc-200 rounded-2xl p-5 space-y-3 bg-white">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-zinc-950">Latest Orders</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('orders')}
                  className="text-xs font-medium underline cursor-pointer"
                >
                  Manage all
                </button>
              </div>
              {orders.length === 0 ? (
                <p className="text-sm text-zinc-500 py-4">
                  No customer orders placed yet.
                </p>
              ) : (
                <div className="divide-y divide-zinc-100">
                  {orders.slice(0, 5).map((o) => (
                    <div key={o.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold text-zinc-950">
                          {o.id} {o.trackingNumber ? `· ${o.trackingNumber}` : ''}
                        </p>
                        <p className="text-xs text-zinc-500 truncate">
                          {o.address.fullName} · {o.address.district}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-semibold tabular-nums">{formatINR(o.total)}</p>
                        <p className="text-[11px] text-zinc-500">{o.status}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border border-zinc-200 rounded-2xl p-5 space-y-3 bg-white">
              <h2 className="font-display text-lg font-bold text-zinc-950">
                Customer Support Tickets ({tickets.length})
              </h2>
              {tickets.length === 0 ? (
                <p className="text-sm text-zinc-500 py-4">No support requests submitted yet.</p>
              ) : (
                <div className="divide-y divide-zinc-100">
                  {tickets.slice(0, 5).map((t) => (
                    <div key={t.id} className="py-2.5 text-xs sm:text-sm space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-zinc-950">
                          {t.name} · {t.topic}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-xs text-zinc-500">{t.id}</span>
                          <button
                            type="button"
                            onClick={() =>
                              void updateTicketStatus(
                                t.id,
                                t.status === 'Resolved' ? 'Open' : 'Resolved'
                              )
                            }
                            className={`min-h-[28px] px-2.5 rounded-md border text-[11px] font-medium cursor-pointer ${
                              t.status === 'Resolved'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-950'
                            }`}
                          >
                            {t.status === 'Resolved' ? 'Resolved' : 'Mark Resolved'}
                          </button>
                        </div>
                      </div>
                      <p className="text-zinc-600 line-clamp-2">{t.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB: CATALOGUE */}
      {activeTab === 'products' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-zinc-950">
                Catalogue Management
              </h2>
              <p className="text-xs text-zinc-500">
                Add, edit, or delete Nimo products, multi-photo galleries, prices, and stock.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[180px] sm:w-56">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder="Search product or category..."
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 text-xs sm:text-sm border border-zinc-300 rounded-xl bg-white focus:outline-none focus:border-zinc-950"
                />
              </div>
              <button
                type="button"
                onClick={() => startCreateProduct('Others')}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#2874F0] bg-[#EFF6FF] text-[#1D4ED8] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-[#2874F0] hover:text-white whitespace-nowrap cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Add Others Product</span>
              </button>
              <button
                type="button"
                onClick={() => startCreateProduct()}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-zinc-950 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:bg-zinc-800 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Product</span>
              </button>
            </div>
          </div>

          {showProductForm && (
            <form
              onSubmit={handleSaveProduct}
              className="border border-zinc-300 rounded-2xl p-5 sm:p-6 bg-stone-50 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-zinc-200 pb-3">
                <h3 className="font-display text-lg font-bold text-zinc-950">
                  {editingProductId
                    ? 'Edit Product'
                    : productForm.category === 'Others'
                      ? 'Add Others Product'
                      : 'Add New Product'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowProductForm(false)}
                  aria-label="Close product form"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center text-zinc-500 hover:text-zinc-950 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Product Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={productForm.name}
                    onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                    placeholder="e.g. Classic Linen Shirt"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Category *
                  </label>
                  <select
                    value={productForm.category}
                    onChange={(e) => {
                      const nextCat = e.target.value;
                      setProductForm((prev) => ({
                        ...prev,
                        category: nextCat,
                        sizesText:
                          !editingProductId && nextCat === 'Others' && prev.sizesText === 'S, M, L, XL'
                            ? 'Free Size'
                            : prev.sizesText,
                      }));
                    }}
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                  >
                    {(categories.some((c) => c.toLowerCase() === 'others')
                      ? categories
                      : [...categories, 'Others']
                    ).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    <option value="__custom__">+ Create New Category...</option>
                  </select>
                  {productForm.category === '__custom__' && (
                    <input
                      type="text"
                      required
                      value={customCategoryDraft}
                      onChange={(e) => setCustomCategoryDraft(e.target.value)}
                      placeholder="Enter category name"
                      className="mt-2 w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-[#2874F0] rounded-lg focus:outline-none"
                    />
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                      Price (₹) *
                    </label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={productForm.price}
                      onChange={(e) => setProductForm({ ...productForm, price: e.target.value })}
                      className="w-full min-h-[44px] px-2.5 py-2 text-sm font-mono bg-white border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                      MRP (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={productForm.compareAtPrice}
                      onChange={(e) =>
                        setProductForm({ ...productForm, compareAtPrice: e.target.value })
                      }
                      className="w-full min-h-[44px] px-2.5 py-2 text-sm font-mono bg-white border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                      Stock *
                    </label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={productForm.stock}
                      onChange={(e) => setProductForm({ ...productForm, stock: e.target.value })}
                      className="w-full min-h-[44px] px-2.5 py-2 text-sm font-mono bg-white border border-zinc-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* Multi-Photo Upload */}
              <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs sm:text-sm font-bold text-zinc-950">
                      Product Photos ({productForm.galleryImages.length}/8)
                    </h4>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Upload multiple JPG, PNG, or WEBP images directly to the Nimo media server.
                    </p>
                  </div>

                  <label className="min-h-[44px] px-4 py-2 rounded-lg bg-[#2874F0] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#1E5FCC] cursor-pointer shrink-0">
                    <ImagePlus className="w-4 h-4 shrink-0" />
                    <span>
                      {uploadingImage
                        ? 'Uploading...'
                        : productForm.galleryImages.length > 0
                          ? 'Add Photos from Gallery'
                          : 'Select Photos from Gallery'}
                    </span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      multiple
                      disabled={uploadingImage}
                      onChange={handleMultiImageUpload}
                      className="sr-only"
                    />
                  </label>
                </div>

                {uploadingImage && uploadProgress && (
                  <div className="rounded-lg bg-blue-50 border border-blue-200 p-3 text-xs text-blue-950">
                    Uploading photo {uploadProgress.current} of {uploadProgress.total}:{' '}
                    {uploadProgress.fileName}
                  </div>
                )}

                {productForm.galleryImages.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-300 bg-stone-50 p-5 flex items-center gap-4">
                    <div className="w-20 aspect-[4/3] rounded-lg overflow-hidden bg-white border border-zinc-200 shrink-0">
                      <ProductMedia
                        imageUrl={
                          productForm.imageUrl ||
                          getCategoryFallbackSvg(
                            productForm.category === '__custom__'
                              ? customCategoryDraft || 'Others'
                              : productForm.category
                          )
                        }
                        alt={productForm.name || 'Preview'}
                        category={productForm.category}
                      />
                    </div>
                    <p className="text-xs text-zinc-500">
                      Tap &ldquo;Select Photos from Gallery&rdquo; on mobile or desktop to upload multiple angles.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {productForm.galleryImages.map((imgSrc, idx) => {
                      const isMain = idx === 0;
                      return (
                        <div
                          key={`${imgSrc}-${idx}`}
                          className={`rounded-xl border p-2 bg-stone-50/70 space-y-2 ${
                            isMain ? 'border-[#2874F0] ring-1 ring-[#2874F0]/30' : 'border-zinc-200'
                          }`}
                        >
                          <div className="aspect-[4/3] w-full rounded-lg overflow-hidden bg-white border border-zinc-200 relative">
                            <ProductMedia
                              imageUrl={imgSrc}
                              alt={`${productForm.name || 'Product'} photo ${idx + 1}`}
                              category={productForm.category}
                            />
                            <span
                              className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                isMain ? 'bg-[#2874F0] text-white' : 'bg-zinc-900/75 text-white'
                              }`}
                            >
                              {isMain ? 'Main Image' : `Photo ${idx + 1}`}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {!isMain && (
                              <button
                                type="button"
                                onClick={() => handleSetMainImage(idx)}
                                className="flex-1 min-h-[34px] px-2 rounded-md border border-blue-200 bg-[#EFF6FF] text-[#1D4ED8] text-[11px] font-semibold inline-flex items-center justify-center gap-1 hover:bg-[#2874F0] hover:text-white cursor-pointer"
                              >
                                <Star className="w-3 h-3 shrink-0" />
                                <span>Set Main</span>
                              </button>
                            )}
                            <label className="flex-1 min-h-[34px] px-2 rounded-md border border-zinc-300 bg-white text-zinc-800 text-[11px] font-semibold inline-flex items-center justify-center gap-1 hover:border-zinc-950 cursor-pointer">
                              <RefreshCw className="w-3 h-3 shrink-0" />
                              <span>Replace</span>
                              <input
                                type="file"
                                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                                disabled={uploadingImage}
                                onChange={(e) => handleReplaceImageAt(idx, e)}
                                className="sr-only"
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => handleRemoveImageAt(idx)}
                              aria-label={`Remove photo ${idx + 1}`}
                              className="min-h-[34px] min-w-[34px] px-2 rounded-md border border-red-200 bg-red-50 text-red-700 inline-flex items-center justify-center hover:bg-red-100 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="pt-1 border-t border-zinc-100 flex gap-2">
                  <input
                    type="text"
                    value={newPhotoUrl}
                    onChange={(e) => setNewPhotoUrl(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddImageUrl();
                      }
                    }}
                    placeholder="Or paste https:// image URL..."
                    className="flex-1 min-h-[40px] px-3 py-1.5 text-xs font-mono bg-white border border-zinc-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={handleAddImageUrl}
                    className="min-h-[40px] px-3.5 rounded-lg border border-zinc-300 bg-stone-50 text-xs font-semibold text-zinc-900 hover:border-zinc-950 cursor-pointer"
                  >
                    Add URL
                  </button>
                </div>
              </div>

              {/* Sizes & Colors */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-zinc-700">Sizes *</label>
                    <div className="flex gap-1.5">
                      {Object.entries(SIZE_PRESETS).map(([label, list]) => (
                        <button
                          key={label}
                          type="button"
                          onClick={() =>
                            setProductForm({ ...productForm, sizesText: list.join(', ') })
                          }
                          className="text-[11px] px-2 py-0.5 rounded bg-white border border-zinc-300 text-zinc-700 hover:border-zinc-950 cursor-pointer"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="text"
                    required
                    value={productForm.sizesText}
                    onChange={(e) => setProductForm({ ...productForm, sizesText: e.target.value })}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">Colors</label>
                  <div className="flex gap-2 mb-2">
                    <input
                      type="color"
                      value={newColorHex}
                      onChange={(e) => setNewColorHex(e.target.value)}
                      className="w-11 h-11 p-1 rounded-lg border border-zinc-300 bg-white cursor-pointer"
                    />
                    <input
                      type="text"
                      value={newColorName}
                      onChange={(e) => setNewColorName(e.target.value)}
                      placeholder="Color name"
                      className="flex-1 min-h-[44px] px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newColorName.trim()) return;
                        setProductForm((prev) => ({
                          ...prev,
                          colors: [...prev.colors, { name: newColorName.trim(), hex: newColorHex }],
                        }));
                        setNewColorName('');
                      }}
                      className="min-h-[44px] px-3.5 rounded-lg border border-zinc-300 bg-white text-xs font-semibold cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {productForm.colors.map((c, idx) => (
                      <span
                        key={`${c.name}-${idx}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-zinc-200 rounded-lg text-xs"
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-zinc-300"
                          style={{ backgroundColor: c.hex }}
                        />
                        <span>{c.name}</span>
                        {productForm.colors.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setProductForm((prev) => ({
                                ...prev,
                                colors: prev.colors.filter((_, i) => i !== idx),
                              }))
                            }
                            className="text-zinc-400 hover:text-red-600 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    value={productForm.description}
                    onChange={(e) =>
                      setProductForm({ ...productForm, description: e.target.value })
                    }
                    className="w-full px-3.5 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
                  />
                </div>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                      Fabric &amp; Care
                    </label>
                    <input
                      type="text"
                      value={productForm.fabricCare}
                      onChange={(e) =>
                        setProductForm({ ...productForm, fabricCare: e.target.value })
                      }
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div className="flex flex-wrap gap-5 pt-1">
                    <label className="inline-flex items-center gap-2 text-sm font-medium text-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={productForm.featured}
                        onChange={(e) =>
                          setProductForm({ ...productForm, featured: e.target.checked })
                        }
                        className="w-4 h-4 accent-zinc-950"
                      />
                      <span>Featured on Home</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-sm font-medium text-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={productForm.isNewArrival}
                        onChange={(e) =>
                          setProductForm({ ...productForm, isNewArrival: e.target.checked })
                        }
                        className="w-4 h-4 accent-zinc-950"
                      />
                      <span>New Arrival</span>
                    </label>
                  </div>
                </div>
              </div>

              {formError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowProductForm(false)}
                  className="min-h-[44px] px-4 rounded-xl border border-zinc-300 bg-white text-sm font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="min-h-[44px] px-6 rounded-xl bg-zinc-950 text-white text-sm font-semibold hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                >
                  {savingProduct
                    ? 'Saving...'
                    : editingProductId
                      ? 'Save Changes'
                      : 'Publish Product'}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {products
              .filter((p) => {
                const q = catalogSearch.trim().toLowerCase();
                if (!q) return true;
                return p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
              })
              .map((p) => (
                <div
                  key={p.id}
                  className="border border-zinc-200 rounded-2xl p-4 bg-white flex gap-4 items-start"
                >
                  <div className="w-24 aspect-[4/3] rounded-xl overflow-hidden bg-stone-100 border border-zinc-200/70 shrink-0">
                    <ProductMedia imageUrl={p.imageUrl} alt={p.name} category={p.category} />
                  </div>

                  <div className="flex-1 min-w-0 space-y-1">
                    <p className="text-[11px] uppercase tracking-wider text-zinc-500 font-medium">
                      {p.category} · Stock {p.stock}
                      {p.galleryImages && p.galleryImages.length > 1
                        ? ` · ${p.galleryImages.length} photos`
                        : ''}
                    </p>
                    <h3 className="text-sm sm:text-base font-semibold text-zinc-950 truncate">
                      {p.name}
                    </h3>
                    <p className="text-sm font-bold text-zinc-950 tabular-nums">
                      {formatINR(p.price)}
                    </p>
                    <p className="text-xs text-zinc-500 truncate">Sizes: {p.sizes.join(', ')}</p>

                    <div className="flex items-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => startEditProduct(p)}
                        className="min-h-[40px] px-3 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-800 inline-flex items-center gap-1.5 hover:border-zinc-950 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>

                      {confirmDeleteId === p.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteProduct(p.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[40px] px-3 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[40px] px-2.5 rounded-lg border border-zinc-200 text-xs cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(p.id)}
                          className="min-h-[40px] px-3 rounded-lg border border-zinc-200 text-xs font-medium text-red-600 inline-flex items-center gap-1.5 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* TAB: ORDERS & TRACKING & DELIVERY ASSIGNMENTS */}
      {activeTab === 'orders' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-display text-xl font-bold text-zinc-950">
              Customer Orders &amp; Tracking ({orders.length})
            </h2>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(['ALL', 'Verified & Paid', 'Pending Verification', 'Pay on Delivery', 'Refunded', 'Partially Refunded', 'Payment Not Received'] as const).map(
                (pf) => (
                  <button
                    key={pf}
                    type="button"
                    onClick={() => setPaymentFilter(pf)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                      paymentFilter === pf
                        ? 'bg-zinc-950 text-white'
                        : 'bg-stone-100 text-zinc-700 hover:bg-zinc-200'
                    }`}
                  >
                    {pf === 'ALL' ? 'All Orders' : pf}
                  </button>
                )
              )}
            </div>
          </div>

          {/* Delivery Charge Editor */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setDeliveryChargeMsg(null);
              const chargeNum = Number(deliveryChargeDraft || 0);
              const thresholdNum = Number(freeThresholdDraft || 0);
              const res = await updateDeliveryChargeSettings(chargeNum, thresholdNum);
              setDeliveryChargeMsg(
                res.ok
                  ? {
                      ok: true,
                      text:
                        chargeNum <= 0
                          ? 'Delivery is now Free (₹0) on all orders.'
                          : thresholdNum > 0
                            ? `Saved: ${formatINR(chargeNum)} delivery charge (Free ${formatINR(thresholdNum)}+).`
                            : `Saved: Flat ${formatINR(chargeNum)} delivery charge.`,
                    }
                  : { ok: false, text: res.error || 'Could not update delivery charge.' }
              );
            }}
            className="border border-zinc-200 rounded-2xl p-4 sm:p-5 bg-white space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
                  Customer Delivery Charge Settings
                </p>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Set ₹0 for Free Delivery, or configure flat shipping + optional free-delivery threshold.
                </p>
              </div>
              <span className="text-xs font-semibold text-[#1D4ED8] bg-[#EFF6FF] border border-blue-200 px-2.5 py-1 rounded-lg tabular-nums">
                Active:{' '}
                {(storeSettings.deliveryCharge ?? 0) === 0
                  ? 'Free (₹0)'
                  : (storeSettings.freeDeliveryThreshold ?? 0) > 0
                    ? `${formatINR(storeSettings.deliveryCharge!)} · Free ${formatINR(storeSettings.freeDeliveryThreshold!)}+`
                    : `${formatINR(storeSettings.deliveryCharge!)} Flat`}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Delivery Charge (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  value={deliveryChargeDraft}
                  onChange={(e) => setDeliveryChargeDraft(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono tabular-nums border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Free Delivery Above (₹, 0 = Always Charge)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50000}
                  value={freeThresholdDraft}
                  onChange={(e) => setFreeThresholdDraft(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono tabular-nums border border-zinc-300 rounded-lg"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 min-h-[40px] px-4 rounded-lg bg-[#2874F0] text-white text-xs sm:text-sm font-semibold hover:bg-[#1E5FCC] cursor-pointer"
                >
                  Save Delivery Charge
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setDeliveryChargeDraft('0');
                    setFreeThresholdDraft('0');
                    await updateDeliveryChargeSettings(0, 0);
                    setDeliveryChargeMsg({ ok: true, text: 'Reset delivery charge to Free (₹0).' });
                  }}
                  className="min-h-[40px] px-3 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-700 cursor-pointer"
                >
                  Set Free
                </button>
              </div>
            </div>

            {deliveryChargeMsg && (
              <p
                className={`text-xs px-3 py-2 rounded-lg border ${
                  deliveryChargeMsg.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {deliveryChargeMsg.text}
              </p>
            )}
          </form>

          {/* UTR Lookup */}
          <div className="border border-zinc-200 rounded-2xl p-4 sm:p-5 bg-stone-50 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-600">
              Transaction Checking (UTR Lookup &amp; Validation)
            </p>
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={txnCheckQuery}
                onChange={(e) => setTxnCheckQuery(e.target.value.trim())}
                placeholder="Paste 12-digit UTR, Order ID, or NIMO Tracking Number..."
                className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm font-mono bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
              />
            </div>

            {txnCheckQuery &&
              (() => {
                const clean = txnCheckQuery.toUpperCase();
                const matchedOrder = orders.find(
                  (o) =>
                    o.id.toUpperCase() === clean ||
                    (o.trackingNumber && o.trackingNumber.toUpperCase() === clean) ||
                    (o.upiTransactionId && o.upiTransactionId.toUpperCase() === clean) ||
                    (o.gatewayPaymentId && o.gatewayPaymentId.toUpperCase() === clean)
                );
                if (matchedOrder) {
                  return (
                    <div className="p-3.5 rounded-xl bg-white border border-zinc-200 text-xs sm:text-sm flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-mono font-bold text-zinc-950">
                          Matched {matchedOrder.id} · UTR: {matchedOrder.upiTransactionId || 'COD'}
                        </p>
                        <p className="text-zinc-600">
                          {matchedOrder.address.fullName} (+91 {matchedOrder.address.mobile}) ·{' '}
                          <strong className="tabular-nums">{formatINR(matchedOrder.total)}</strong> ·{' '}
                          {matchedOrder.paymentStatus}
                        </p>
                      </div>
                      {matchedOrder.paymentMethod === 'UPI' && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void updateOrderPaymentStatus(matchedOrder.id, 'Verified & Paid')
                            }
                            className="min-h-[38px] px-3 rounded-lg bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Verify &amp; Approve</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void updateOrderPaymentStatus(
                                matchedOrder.id,
                                'Payment Not Received'
                              )
                            }
                            className="min-h-[38px] px-3 rounded-lg border border-red-300 bg-red-50 text-red-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Reject UTR</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                }
                const formatCheck = validateUpiTransaction(clean, [...orders, ...memberCards]);
                return (
                  <div
                    className={`p-3 rounded-xl border text-xs ${
                      formatCheck.valid
                        ? 'bg-white border-zinc-200 text-zinc-700'
                        : 'bg-red-50 border-red-200 text-red-900'
                    }`}
                  >
                    {formatCheck.valid
                      ? `No order found for ${clean}, and the UTR format is valid and unused.`
                      : formatCheck.reason}
                  </div>
                );
              })()}
          </div>

          {orders.length === 0 ? (
            <div className="border border-zinc-200 rounded-2xl p-10 text-center bg-stone-50">
              <p className="text-sm text-zinc-600">No orders yet.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {orders
                .filter((o) => paymentFilter === 'ALL' || o.paymentStatus === paymentFilter)
                .map((order) => {
                  const tDraft = trackingDrafts[order.id] || {
                    courier: order.trackingCourier || 'NIMO Express (Goalpara Local)',
                    number: order.trackingNumber || '',
                    eta: order.estimatedDeliveryDate || '',
                  };

                  return (
                    <div
                      key={order.id}
                      className="border border-zinc-200 rounded-2xl p-5 bg-white space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-100 pb-3.5">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-mono text-sm font-bold text-zinc-950">{order.id}</p>
                            {order.trackingNumber && (
                              <span className="font-mono text-[11px] font-semibold bg-blue-50 text-[#1D4ED8] border border-blue-200 px-2 py-0.5 rounded">
                                Tracking: {order.trackingNumber}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-zinc-500 mt-0.5">
                            {formatDateIN(order.createdAt)} · {order.paymentSubMethod || order.paymentMethod} ({order.paymentStatus})
                            {order.estimatedDeliveryDate
                              ? ` · ETA ${formatDateIN(order.estimatedDeliveryDate)}`
                              : ''}
                          </p>
                          {order.upiTransactionId && (
                            <p className="text-xs font-mono font-semibold text-zinc-800 mt-0.5">
                              UPI UTR: {order.upiTransactionId}
                            </p>
                          )}
                          {order.gatewayPaymentId && (
                            <p className="text-xs font-mono font-semibold text-emerald-800 mt-0.5">
                              Gateway Payment ID: {order.gatewayPaymentId}
                              {order.refundAmount ? ` · Refunded ${formatINR(order.refundAmount)}` : ''}
                            </p>
                          )}
                          {order.status === 'Cancelled' && order.cancelReason && (
                            <p className="text-xs text-red-700 mt-0.5">
                              Cancelled ({order.cancelledBy || 'customer'}): {order.cancelReason}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          {order.paymentMethod === 'UPI' &&
                            order.paymentStatus === 'Pending Verification' &&
                            order.status !== 'Cancelled' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void updateOrderPaymentStatus(order.id, 'Verified & Paid')
                                  }
                                  className="min-h-[40px] px-3 rounded-lg bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 hover:bg-emerald-800 cursor-pointer"
                                >
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  <span>Verify UTR</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void updateOrderPaymentStatus(order.id, 'Payment Not Received')
                                  }
                                  className="min-h-[40px] px-3 rounded-lg border border-red-300 bg-red-50 text-red-800 text-xs font-semibold inline-flex items-center gap-1 hover:bg-red-100 cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>Not Received</span>
                                </button>
                              </>
                            )}

                          <select
                            value={order.paymentStatus}
                            onChange={(e) =>
                              void updateOrderPaymentStatus(
                                order.id,
                                e.target.value as PaymentStatus
                              )
                            }
                            className="min-h-[40px] px-2.5 py-1.5 text-xs font-medium border border-zinc-300 rounded-lg bg-white cursor-pointer"
                          >
                            {PAYMENT_STATUSES.map((ps) => (
                              <option key={ps} value={ps}>
                                {ps}
                              </option>
                            ))}
                          </select>

                          <select
                            value={order.status}
                            onChange={(e) =>
                              void updateOrderStatus(order.id, e.target.value as OrderStatus)
                            }
                            className="min-h-[40px] px-2.5 py-1.5 text-xs font-medium border border-zinc-300 rounded-lg bg-white cursor-pointer"
                          >
                            {ORDER_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>

                          {confirmDeleteOrderId === order.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteOrder(order.id);
                                  setConfirmDeleteOrderId(null);
                                }}
                                className="min-h-[40px] px-3 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteOrderId(null)}
                                className="min-h-[40px] px-2.5 rounded-lg border border-zinc-200 bg-white text-xs cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteOrderId(order.id)}
                              className="min-h-[40px] px-3 rounded-lg border border-zinc-200 text-xs font-medium text-red-600 inline-flex items-center gap-1.5 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm">
                        <div className="space-y-1">
                          <p className="font-semibold text-zinc-950">
                            {order.address.fullName} (+91 {order.address.mobile})
                          </p>
                          <p className="text-zinc-600">{order.address.addressLine}</p>
                          <p className="text-zinc-600">
                            {order.address.district}, {order.address.state} —{' '}
                            <span className="font-mono">{order.address.pinCode}</span>
                          </p>
                        </div>

                        <div className="space-y-1.5">
                          {order.items.map((item) => (
                            <div key={item.id} className="flex justify-between gap-2">
                              <span className="text-zinc-700">
                                {item.quantity} × {item.name} ({item.size}, {item.colorName})
                              </span>
                              <span className="font-medium tabular-nums shrink-0">
                                {formatINR(item.price * item.quantity)}
                              </span>
                            </div>
                          ))}
                          {(order.memberCardDiscountAmount ?? 0) > 0 && (
                            <div className="flex justify-between text-xs text-emerald-700">
                              <span>Member Card ({order.memberCardId})</span>
                              <span className="tabular-nums">
                                -{formatINR(order.memberCardDiscountAmount!)}
                              </span>
                            </div>
                          )}
                          {(order.offerDiscountAmount ?? 0) > 0 && (
                            <div className="flex justify-between text-xs text-emerald-700">
                              <span>Store Offer Discount</span>
                              <span className="tabular-nums">
                                -{formatINR(order.offerDiscountAmount!)}
                              </span>
                            </div>
                          )}
                          {(order.couponDiscountAmount ?? 0) > 0 && (
                            <div className="flex justify-between text-xs text-emerald-700">
                              <span>Coupon ({order.couponCode})</span>
                              <span className="tabular-nums">
                                -{formatINR(order.couponDiscountAmount!)}
                              </span>
                            </div>
                          )}
                          {(order.discountAmount ?? 0) > 0 && (
                            <div className="flex justify-between text-xs text-emerald-700">
                              <span>UPI Discount (3%)</span>
                              <span className="tabular-nums">-{formatINR(order.discountAmount!)}</span>
                            </div>
                          )}
                          {(order.bonusUsedAmount ?? 0) > 0 && (
                            <div className="flex justify-between text-xs text-blue-700">
                              <span>Bonus Wallet Used</span>
                              <span className="tabular-nums">
                                -{formatINR(order.bonusUsedAmount!)}
                              </span>
                            </div>
                          )}
                          <div className="flex justify-between pt-2 border-t border-zinc-100 font-bold text-zinc-950">
                            <span>Total</span>
                            <span className="tabular-nums">{formatINR(order.total)}</span>
                          </div>
                        </div>
                      </div>

                      {/* NIMO Auto Tracking & ETA Editor */}
                      <div className="pt-3 border-t border-zinc-100 flex flex-col sm:flex-row gap-2 sm:items-center">
                        <span className="text-xs font-semibold text-zinc-600 shrink-0">
                          NIMO Tracking &amp; ETA:
                        </span>
                        <input
                          type="text"
                          value={tDraft.courier}
                          onChange={(e) =>
                            setTrackingDrafts((prev) => ({
                              ...prev,
                              [order.id]: { ...tDraft, courier: e.target.value },
                            }))
                          }
                          placeholder="NIMO Express (Goalpara Local)"
                          className="min-h-[38px] px-3 py-1 text-xs border border-zinc-200 rounded-lg bg-stone-50 focus:bg-white"
                        />
                        <input
                          type="text"
                          value={tDraft.number}
                          onChange={(e) =>
                            setTrackingDrafts((prev) => ({
                              ...prev,
                              [order.id]: { ...tDraft, number: e.target.value },
                            }))
                          }
                          placeholder="NIMO-YYYYMMDD-XXXX"
                          className="flex-1 min-h-[38px] px-3 py-1 text-xs font-mono border border-zinc-200 rounded-lg bg-stone-50 focus:bg-white"
                        />
                        <input
                          type="date"
                          value={tDraft.eta ? tDraft.eta.slice(0, 10) : ''}
                          onChange={(e) =>
                            setTrackingDrafts((prev) => ({
                              ...prev,
                              [order.id]: { ...tDraft, eta: e.target.value },
                            }))
                          }
                          aria-label="Estimated delivery date"
                          className="min-h-[38px] px-3 py-1 text-xs font-mono border border-zinc-200 rounded-lg bg-stone-50 focus:bg-white"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            void updateOrderTracking(
                              order.id,
                              tDraft.courier,
                              tDraft.number,
                              tDraft.eta || undefined
                            )
                          }
                          className="min-h-[38px] px-3.5 rounded-lg border border-zinc-300 bg-white text-xs font-semibold hover:border-zinc-950 cursor-pointer"
                        >
                          Save Tracking
                        </button>
                      </div>

                      {/* Delivery Boy Assignment */}
                      <div className="pt-3 border-t border-zinc-100 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs">
                            <Truck className="w-3.5 h-3.5 text-zinc-600 shrink-0" />
                            <span className="font-semibold text-zinc-700">Delivery Partner:</span>
                            {order.assignedDeliveryBoyName ? (
                              <span className="text-zinc-950 font-medium">
                                {order.assignedDeliveryBoyName} ({order.assignedDeliveryBoyCode})
                                {order.assignedDeliveryBoyPhone
                                  ? ` · +91 ${order.assignedDeliveryBoyPhone}`
                                  : ''}{' '}
                                ·{' '}
                                <span
                                  className={
                                    order.deliveryStatus === 'Delivered'
                                      ? 'text-emerald-700 font-semibold'
                                      : order.deliveryStatus === 'Failed' ||
                                          order.deliveryStatus === 'Rejected'
                                        ? 'text-red-700 font-semibold'
                                        : 'text-sky-800 font-semibold'
                                  }
                                >
                                  {order.deliveryStatus || 'Assigned'}
                                </span>
                                {typeof order.deliveryFee === 'number' &&
                                  ` · Fee ₹${order.deliveryFee}`}
                              </span>
                            ) : (
                              <span className="text-zinc-500">Not assigned yet</span>
                            )}
                          </div>
                          {order.deliveryFailureReason && (
                            <span className="text-xs text-red-700 font-medium">
                              Note: {order.deliveryFailureReason}
                            </span>
                          )}
                        </div>

                        {order.status !== 'Cancelled' && order.status !== 'Delivered' && (
                          <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                            {approvedActiveDeliveryBoys.length === 0 ? (
                              <div className="flex flex-wrap items-center gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 w-full">
                                <span>No approved &amp; active Delivery Boys available.</span>
                                <button
                                  type="button"
                                  onClick={() => setActiveTab('delivery')}
                                  className="font-semibold underline underline-offset-4 cursor-pointer"
                                >
                                  Manage Delivery Boys
                                </button>
                              </div>
                            ) : (
                              <>
                                <select
                                  value={
                                    selectedRiderByOrder[order.id] ??
                                    order.assignedDeliveryBoyId ??
                                    ''
                                  }
                                  onChange={(e) => {
                                    const riderId = e.target.value;
                                    setSelectedRiderByOrder((prev) => ({
                                      ...prev,
                                      [order.id]: riderId,
                                    }));
                                    const found = approvedActiveDeliveryBoys.find(
                                      (r) => r.id === riderId
                                    );
                                    if (found) {
                                      setFeeByOrder((prev) => ({
                                        ...prev,
                                        [order.id]: String(found.perDeliveryFee),
                                      }));
                                    }
                                  }}
                                  className="flex-1 min-h-[38px] px-3 py-1 text-xs border border-zinc-200 rounded-lg bg-stone-50 focus:bg-white"
                                >
                                  <option value="">Select approved Delivery Boy...</option>
                                  {approvedActiveDeliveryBoys.map((rider) => (
                                    <option key={rider.id} value={rider.id}>
                                      {rider.fullName} ({rider.deliveryBoyId}) · +91 {rider.mobile} · ₹
                                      {rider.perDeliveryFee}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="number"
                                  min={0}
                                  max={5000}
                                  value={
                                    feeByOrder[order.id] !== undefined
                                      ? feeByOrder[order.id]
                                      : order.deliveryFee !== undefined
                                        ? String(order.deliveryFee)
                                        : ''
                                  }
                                  onChange={(e) =>
                                    setFeeByOrder((prev) => ({
                                      ...prev,
                                      [order.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Earning ₹"
                                  className="w-full sm:w-28 min-h-[38px] px-3 py-1 text-xs tabular-nums border border-zinc-200 rounded-lg bg-stone-50"
                                />
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const riderId =
                                      selectedRiderByOrder[order.id] ??
                                      order.assignedDeliveryBoyId ??
                                      '';
                                    if (!riderId) {
                                      setAssignMsgByOrder((prev) => ({
                                        ...prev,
                                        [order.id]: {
                                          ok: false,
                                          text: 'Please choose a Delivery Boy first.',
                                        },
                                      }));
                                      return;
                                    }
                                    const rawFee = feeByOrder[order.id];
                                    const parsedFee =
                                      rawFee !== undefined && rawFee.trim() !== ''
                                        ? Number(rawFee)
                                        : undefined;
                                    const res = await assignDeliveryBoyToOrder(
                                      order.id,
                                      riderId,
                                      parsedFee
                                    );
                                    setAssignMsgByOrder((prev) => ({
                                      ...prev,
                                      [order.id]: res.ok
                                        ? {
                                            ok: true,
                                            text: 'Order assigned & delivery boy notified.',
                                          }
                                        : { ok: false, text: res.error || 'Could not assign.' },
                                    }));
                                  }}
                                  className="min-h-[38px] px-3.5 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 whitespace-nowrap cursor-pointer"
                                >
                                  {order.assignedDeliveryBoyId ? 'Reassign Order' : 'Assign Order'}
                                </button>
                              </>
                            )}
                          </div>
                        )}

                        {assignMsgByOrder[order.id] && (
                          <p
                            className={`text-xs px-3 py-2 rounded-lg border ${
                              assignMsgByOrder[order.id].ok
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : 'bg-red-50 border-red-200 text-red-700'
                            }`}
                          >
                            {assignMsgByOrder[order.id].text}
                          </p>
                        )}
                      </div>

                      {/* Order Packing Video */}
                      <div className="pt-3 border-t border-zinc-100 space-y-2.5">
                        <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                          <span className="text-xs font-semibold text-zinc-600 shrink-0">
                            Order Video:
                          </span>
                          <input
                            type="url"
                            value={
                              orderVideoInputs[order.id] !== undefined
                                ? orderVideoInputs[order.id]
                                : order.videoUrl || ''
                            }
                            onChange={(e) =>
                              setOrderVideoInputs((prev) => ({
                                ...prev,
                                [order.id]: e.target.value,
                              }))
                            }
                            placeholder="Paste https:// link or upload MP4/WebM clip"
                            className="flex-1 min-h-[38px] px-3 py-1 text-xs border border-zinc-200 rounded-lg bg-stone-50"
                          />
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={async () => {
                                const draft =
                                  orderVideoInputs[order.id] !== undefined
                                    ? orderVideoInputs[order.id]
                                    : order.videoUrl || '';
                                await updateOrderVideo(order.id, draft);
                                setOrderVideoStatus({
                                  orderId: order.id,
                                  ok: true,
                                  text: draft.trim() ? 'Order video saved.' : 'Order video cleared.',
                                });
                              }}
                              className="min-h-[38px] px-3 rounded-lg bg-zinc-950 text-white text-xs font-medium cursor-pointer"
                            >
                              Save Link
                            </button>
                            <label className="min-h-[38px] px-3 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-900 inline-flex items-center gap-1.5 hover:border-zinc-950 cursor-pointer">
                              <Video className="w-3.5 h-3.5" />
                              <span>
                                {uploadingOrderVideoId === order.id
                                  ? 'Uploading...'
                                  : 'Upload Video'}
                              </span>
                              <input
                                type="file"
                                accept="video/*"
                                disabled={uploadingOrderVideoId === order.id}
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = '';
                                  if (!file) return;
                                  setUploadingOrderVideoId(order.id);
                                  const res = await uploadAdminMediaFile(file);
                                  setUploadingOrderVideoId(null);
                                  if (!res.ok || !res.url) {
                                    setOrderVideoStatus({
                                      orderId: order.id,
                                      ok: false,
                                      text: res.error || 'Video upload failed.',
                                    });
                                    return;
                                  }
                                  setOrderVideoInputs((prev) => ({
                                    ...prev,
                                    [order.id]: res.url!,
                                  }));
                                  await updateOrderVideo(order.id, res.url, res.fileName);
                                  setOrderVideoStatus({
                                    orderId: order.id,
                                    ok: true,
                                    text: `Uploaded ${res.fileName || 'video'} to order.`,
                                  });
                                }}
                                className="sr-only"
                              />
                            </label>
                            {(order.uploadedVideoName || isSafeExternalUrl(order.videoUrl || '')) && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await updateOrderVideo(order.id, '', '');
                                  setOrderVideoInputs((prev) => ({ ...prev, [order.id]: '' }));
                                  setOrderVideoStatus({
                                    orderId: order.id,
                                    ok: true,
                                    text: 'Order video removed.',
                                  });
                                }}
                                className="min-h-[38px] px-2.5 rounded-lg border border-zinc-200 text-xs font-medium text-red-600 cursor-pointer"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </div>

                        {orderVideoStatus?.orderId === order.id && (
                          <p
                            className={`text-xs px-3 py-2 rounded-lg border ${
                              orderVideoStatus.ok
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : 'bg-red-50 border-red-200 text-red-700'
                            }`}
                          >
                            {orderVideoStatus.text}
                          </p>
                        )}

                        {isSafeExternalUrl(order.videoUrl || '') && (
                          <div className="max-w-md">
                            <VideoPlayerPanel
                              videoUrl={order.videoUrl}
                              uploadedVideoName={order.uploadedVideoName}
                              title={`Order ${order.id} Video`}
                              compact
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* TAB: CUSTOMERS MANAGEMENT */}
      {activeTab === 'customers' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-zinc-950 flex items-center gap-2">
                <Users className="w-5 h-5 text-[#2874F0]" />
                <span>Registered Customers ({customerAccounts.length})</span>
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Inspect customer accounts, order totals, member cards, bonus wallets, and issue personal reward coupons.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="Search name, +91 phone, email..."
                className="w-full min-h-[42px] pl-9 pr-3 text-xs sm:text-sm border border-zinc-300 rounded-xl bg-white focus:outline-none focus:border-[#2874F0]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="border border-zinc-200 rounded-xl p-4 bg-white">
              <p className="text-xs font-medium text-zinc-500">Total Customers</p>
              <p className="mt-1 font-display text-2xl font-bold text-zinc-950 tabular-nums">
                {customerAccounts.length}
              </p>
            </div>
            <div className="border border-zinc-200 rounded-xl p-4 bg-white">
              <p className="text-xs font-medium text-zinc-500">Ordering Customers</p>
              <p className="mt-1 font-display text-2xl font-bold text-zinc-950 tabular-nums">
                {
                  customerAccounts.filter((c) =>
                    orders.some((o) => o.customerId === c.id && o.status !== 'Cancelled')
                  ).length
                }
              </p>
            </div>
            <div className="border border-zinc-200 rounded-xl p-4 bg-white">
              <p className="text-xs font-medium text-zinc-500">Active Member Cards</p>
              <p className="mt-1 font-display text-2xl font-bold text-zinc-950 tabular-nums">
                {memberCards.filter((mc) => mc.status === 'Active' && isMemberCardCurrentlyValid(mc).valid).length}
              </p>
            </div>
            <div className="border border-zinc-200 rounded-xl p-4 bg-white">
              <p className="text-xs font-medium text-zinc-500">Total Wallet Bonus</p>
              <p className="mt-1 font-display text-2xl font-bold text-zinc-950 tabular-nums">
                {formatINR(customerAccounts.reduce((sum, c) => sum + (c.bonusBalance || 0), 0))}
              </p>
            </div>
          </div>

          {customerActionMsg && (
            <p
              className={`text-xs px-3.5 py-2.5 rounded-xl border ${
                customerActionMsg.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {customerActionMsg.text}
            </p>
          )}

          {customerAccounts.length === 0 ? (
            <div className="border border-dashed border-zinc-300 rounded-2xl p-10 text-center text-sm text-zinc-500 bg-white">
              No customers have registered yet. Customers appear here once they create an account.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {customerAccounts
                .filter((cust) => {
                  const q = customerSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    cust.name.toLowerCase().includes(q) ||
                    (cust.phone || '').includes(q) ||
                    (cust.email || '').toLowerCase().includes(q) ||
                    (cust.referralCode || '').toLowerCase().includes(q)
                  );
                })
                .map((cust) => {
                  const custOrders = orders.filter((o) => o.customerId === cust.id);
                  const totalSpent = custOrders
                    .filter((o) => o.status !== 'Cancelled')
                    .reduce((sum, o) => sum + o.total, 0);
                  const custCards = memberCards.filter(
                    (mc) =>
                      mc.customerId === cust.id || (cust.phone && mc.mobile === cust.phone)
                  );
                  const activeCard = custCards.find(
                    (mc) => mc.status === 'Active' && isMemberCardCurrentlyValid(mc).valid
                  );
                  const custCoupons = coupons.filter(
                    (cp) => cp.assignedUserId === cust.id && cp.status === 'UNUSED'
                  );

                  return (
                    <div
                      key={cust.id}
                      className="border border-zinc-200 rounded-2xl p-5 bg-white space-y-3.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-base font-bold text-zinc-950">
                              {cust.name}
                            </h3>
                            {activeCard && (
                              <span className="text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded">
                                {activeCard.memberId} ({activeCard.discountPercent}% OFF)
                              </span>
                            )}
                            {cust.referralSuspended && (
                              <span className="text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200 px-2 py-0.5 rounded">
                                Referral Suspended
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-zinc-600 mt-0.5">
                            {cust.phone ? `+91 ${cust.phone}` : 'No mobile'} · Joined{' '}
                            {formatDateIN(cust.createdAt)}
                          </p>
                          {cust.email && !cust.email.endsWith('@otp.nimofashion.in') && (
                            <p className="text-xs text-zinc-500">{cust.email}</p>
                          )}
                        </div>
                        <span className="font-mono text-[11px] bg-stone-100 text-zinc-700 px-2 py-1 rounded">
                          Ref: {cust.referralCode || 'N/A'}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center bg-stone-50 rounded-xl p-2.5 border border-zinc-200">
                        <div>
                          <p className="text-[11px] text-zinc-500">Orders</p>
                          <p className="font-bold text-sm text-zinc-950 tabular-nums">
                            {custOrders.length}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-zinc-500">Total Spent</p>
                          <p className="font-bold text-sm text-zinc-950 tabular-nums">
                            {formatINR(totalSpent)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-zinc-500">Bonus Wallet</p>
                          <p className="font-bold text-sm text-emerald-700 tabular-nums">
                            {formatINR(cust.bonusBalance || 0)}
                          </p>
                        </div>
                      </div>

                      {cust.savedAddress && (
                        <p className="text-xs text-zinc-600 bg-zinc-50 px-3 py-2 rounded-lg border border-zinc-200">
                          Saved Address: {cust.savedAddress.addressLine}, {cust.savedAddress.district},{' '}
                          {cust.savedAddress.state} - {cust.savedAddress.pinCode}
                        </p>
                      )}

                      {custCoupons.length > 0 && (
                        <p className="text-xs text-blue-800">
                          Unused Coupons:{' '}
                          <span className="font-mono font-semibold">
                            {custCoupons.map((c) => c.code).join(', ')}
                          </span>
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (custOrders[0]?.id) {
                              setTxnCheckQuery(custOrders[0].id);
                            }
                            setActiveTab('orders');
                          }}
                          className="min-h-[36px] px-3 rounded-lg border border-zinc-300 bg-white text-xs font-semibold text-zinc-800 hover:bg-stone-50 cursor-pointer"
                        >
                          View Orders ({custOrders.length})
                        </button>
                        <button
                          type="button"
                          disabled={customerCouponBusyId === cust.id}
                          onClick={async () => {
                            setCustomerActionMsg(null);
                            setCustomerCouponBusyId(cust.id);
                            try {
                              const res = await issueCoupon({
                                title: `VIP Appreciation 10% Off (${cust.name})`,
                                description: 'Single-use Admin appreciation reward coupon.',
                                discountType: 'percent',
                                discountValue: 10,
                                maxDiscountAmount: 300,
                                minOrderAmount: 299,
                                assignedUserId: cust.id,
                                restoreOnCancel: true,
                              });
                              setCustomerActionMsg(
                                res.ok && res.coupon
                                  ? {
                                      ok: true,
                                      text: `Issued single-use 10% coupon "${res.coupon.code}" to ${cust.name}.`,
                                    }
                                  : {
                                      ok: false,
                                      text: res.error || 'Could not issue coupon.',
                                    }
                              );
                            } finally {
                              setCustomerCouponBusyId(null);
                            }
                          }}
                          className="min-h-[36px] px-3 rounded-lg bg-[#2874F0] text-white text-xs font-semibold inline-flex items-center gap-1 hover:bg-[#1E5FCC] disabled:opacity-50 cursor-pointer"
                        >
                          <Ticket className="w-3.5 h-3.5" />
                          <span>
                            {customerCouponBusyId === cust.id ? 'Issuing...' : 'Send 10% Coupon'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await toggleUserReferralSuspension(cust.id, !cust.referralSuspended);
                            setCustomerActionMsg({
                              ok: true,
                              text: `${cust.referralSuspended ? 'Reinstated' : 'Suspended'} referral privileges for ${cust.name}.`,
                            });
                          }}
                          className="min-h-[36px] px-3 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-stone-50 cursor-pointer"
                        >
                          {cust.referralSuspended ? 'Reinstate Referral' : 'Suspend Referral'}
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* TAB: PRODUCT REELS MANAGEMENT */}
      {activeTab === 'reels' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setReelMsg(null);
              const res = await createReel({
                productId: reelProductId,
                videoUrl: reelVideoUrl,
                thumbnailUrl: reelThumbUrl || undefined,
                caption: reelCaption,
                active: reelActive,
              });
              if (!res.ok) {
                setReelMsg({ ok: false, text: res.error || 'Could not publish product reel.' });
                return;
              }
              setReelVideoUrl('');
              setReelThumbUrl('');
              setReelCaption('');
              setReelActive(true);
              setReelMsg({ ok: true, text: 'Product Reel published and live on the Reels feed.' });
            }}
            className="lg:col-span-5 border border-zinc-200 rounded-2xl p-5 sm:p-6 bg-white space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-bold text-zinc-950">
                  Upload Product Reel
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Upload a vertical MP4/WebM/MOV showcase video linked to any catalog product.
                </p>
              </div>
              <Clapperboard className="w-5 h-5 text-[#2874F0] shrink-0 mt-1" />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Link Product *
              </label>
              <select
                required
                value={reelProductId}
                onChange={(e) => setReelProductId(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {formatINR(p.price)} ({p.category})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-zinc-700">
                Reel Video (MP4 / WebM / MOV, max 38 MB) *
              </label>
              <div className="flex flex-wrap gap-2">
                <label className="min-h-[42px] px-4 py-2 rounded-lg bg-[#2874F0] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#1E5FCC] cursor-pointer">
                  <Video className="w-4 h-4" />
                  <span>{uploadingReelVideo ? 'Uploading Video...' : 'Upload Video'}</span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
                    disabled={uploadingReelVideo}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setReelMsg(null);
                      setUploadingReelVideo(true);
                      const res = await uploadAdminMediaFile(file);
                      setUploadingReelVideo(false);
                      if (!res.ok || !res.url) {
                        setReelMsg({ ok: false, text: res.error || 'Video upload failed.' });
                        return;
                      }
                      setReelVideoUrl(res.url);
                      setReelMsg({ ok: true, text: `Video ready: ${res.fileName || res.url}` });
                    }}
                    className="sr-only"
                  />
                </label>
              </div>
              <input
                type="text"
                value={reelVideoUrl}
                onChange={(e) => setReelVideoUrl(e.target.value)}
                placeholder="Uploaded /uploads/... URL or paste direct MP4 https://..."
                className="w-full min-h-[40px] px-3 py-1.5 text-xs font-mono border border-zinc-300 rounded-lg"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-zinc-700">
                Thumbnail Poster (Optional)
              </label>
              <div className="flex items-center gap-2">
                <label className="min-h-[40px] px-3.5 py-2 rounded-lg border border-zinc-300 bg-stone-50 text-xs font-semibold text-zinc-900 inline-flex items-center gap-1.5 hover:border-zinc-950 cursor-pointer shrink-0">
                  <ImagePlus className="w-4 h-4" />
                  <span>{uploadingReelThumb ? 'Uploading...' : 'Upload Poster'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingReelThumb}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setUploadingReelThumb(true);
                      const res = await uploadAdminMediaFile(file, { maxWidth: 720 });
                      setUploadingReelThumb(false);
                      if (res.ok && res.url) setReelThumbUrl(res.url);
                    }}
                    className="sr-only"
                  />
                </label>
                <input
                  type="text"
                  value={reelThumbUrl}
                  onChange={(e) => setReelThumbUrl(e.target.value)}
                  placeholder="Optional poster URL"
                  className="flex-1 min-h-[40px] px-3 py-1.5 text-xs font-mono border border-zinc-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">Caption *</label>
              <textarea
                rows={2}
                required
                value={reelCaption}
                onChange={(e) => setReelCaption(e.target.value)}
                placeholder="Fresh Goalpara drop — see fabric drape & fit in motion"
                className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-800 cursor-pointer">
              <input
                type="checkbox"
                checked={reelActive}
                onChange={(e) => setReelActive(e.target.checked)}
                className="w-4 h-4 accent-[#2874F0]"
              />
              <span>Publish Reel Immediately (Active)</span>
            </label>

            {reelMsg && (
              <p
                className={`text-xs p-3 rounded-lg border ${
                  reelMsg.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {reelMsg.text}
              </p>
            )}

            <button
              type="submit"
              disabled={!reelVideoUrl || !reelProductId}
              className="min-h-[44px] w-full rounded-xl bg-zinc-950 text-white text-sm font-semibold hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
            >
              Publish Product Reel
            </button>
          </form>

          <div className="lg:col-span-7 border border-zinc-200 rounded-2xl p-5 sm:p-6 bg-white space-y-4">
            <h3 className="font-display text-lg font-bold text-zinc-950">
              Uploaded Product Reels ({reels.length})
            </h3>
            {reels.length === 0 ? (
              <div className="p-8 rounded-xl border border-dashed border-zinc-200 bg-stone-50 text-center text-sm text-zinc-500">
                No Product Reels uploaded yet. Upload your first vertical video clip on the left.
              </div>
            ) : (
              <div className="space-y-3">
                {reels.map((reel: ProductReel) => {
                  const linked = products.find((p) => p.id === reel.productId);
                  const isEditing = editingReelId === reel.id;
                  return (
                    <div
                      key={reel.id}
                      className="p-4 rounded-xl border border-zinc-200 bg-stone-50/70 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-16 h-24 rounded-lg overflow-hidden bg-zinc-950 border border-zinc-200 shrink-0">
                            <video
                              src={reel.videoUrl}
                              poster={reel.thumbnailUrl || linked?.imageUrl}
                              muted
                              playsInline
                              preload="metadata"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`text-[11px] font-bold px-2 py-0.5 rounded border ${
                                  reel.active
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                    : 'bg-zinc-100 border-zinc-300 text-zinc-600'
                                }`}
                              >
                                {reel.active ? 'Active' : 'Hidden'}
                              </span>
                              <span className="text-[11px] text-zinc-500">
                                {reel.likesCount} likes · {reel.sharesCount} shares
                              </span>
                            </div>
                            <p className="text-sm font-semibold text-zinc-950 truncate">
                              {linked ? `${linked.name} (${formatINR(linked.price)})` : reel.productId}
                            </p>
                            <p className="text-xs text-zinc-600 line-clamp-2">{reel.caption}</p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void updateReel(reel.id, { active: !reel.active })}
                            className="min-h-[36px] px-2.5 rounded-lg border border-zinc-300 bg-white text-xs font-medium cursor-pointer"
                          >
                            {reel.active ? 'Pause' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingReelId(reel.id);
                              setEditReelCaption(reel.caption);
                              setEditReelProductId(reel.productId);
                            }}
                            className="min-h-[36px] px-2.5 rounded-lg border border-zinc-300 bg-white text-xs font-medium cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteReel(reel.id)}
                            className="min-h-[36px] px-2.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-medium cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </div>

                      {isEditing && (
                        <div className="pt-2 border-t border-zinc-200 space-y-2">
                          <select
                            value={editReelProductId}
                            onChange={(e) => setEditReelProductId(e.target.value)}
                            className="w-full min-h-[38px] px-3 text-xs border border-zinc-300 rounded-lg bg-white"
                          >
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({formatINR(p.price)})
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={editReelCaption}
                            onChange={(e) => setEditReelCaption(e.target.value)}
                            className="w-full min-h-[38px] px-3 text-xs border border-zinc-300 rounded-lg bg-white"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                await updateReel(reel.id, {
                                  productId: editReelProductId,
                                  caption: editReelCaption,
                                });
                                setEditingReelId(null);
                              }}
                              className="min-h-[34px] px-3 rounded-lg bg-zinc-950 text-white text-xs font-semibold cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingReelId(null)}
                              className="min-h-[34px] px-3 rounded-lg border border-zinc-300 bg-white text-xs cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: LUCKY WHEEL SETTINGS & HISTORY */}
      {activeTab === 'wheel' && (
        <div className="space-y-6 max-w-5xl">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setWheelSaveMsg(null);
              const res = await updateLuckyWheelSettings({
                enabled: wheelEnabledDraft,
                dailySpinLimit: Math.max(1, Number(wheelLimitDraft) || 1),
                minOrderAmount: Math.max(0, Number(wheelMinOrderDraft) || 0),
                rewardExpiryDays: Math.max(1, Number(wheelExpiryDaysDraft) || 14),
                maxDiscountAmount: Math.max(0, Number(wheelMaxDiscountDraft) || 500),
                slices: wheelSlicesDraft,
              });
              setWheelSaveMsg({
                ok: res.ok,
                text: res.ok
                  ? 'Lucky Wheel configuration & reward probabilities saved.'
                  : res.error || 'Could not update Lucky Wheel settings.',
              });
            }}
            className="border border-zinc-200 rounded-2xl p-5 sm:p-6 bg-white space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-500" />
                <div>
                  <h2 className="font-display text-xl font-bold text-zinc-950">
                    Lucky Wheel / Spin &amp; Win Rules
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Server picks weighted outcomes cryptographically and issues single-use coupons or wallet bonus automatically.
                  </p>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={wheelEnabledDraft}
                  onChange={(e) => setWheelEnabledDraft(e.target.checked)}
                  className="w-4 h-4 accent-[#2874F0]"
                />
                <span>Lucky Wheel Active</span>
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Spins Per Day
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={wheelLimitDraft}
                  onChange={(e) => setWheelLimitDraft(e.target.value)}
                  className="w-full min-h-[40px] px-3 text-sm font-mono border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Min Order Subtotal (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={wheelMinOrderDraft}
                  onChange={(e) => setWheelMinOrderDraft(e.target.value)}
                  className="w-full min-h-[40px] px-3 text-sm font-mono border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Reward Expiry (Days)
                </label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={wheelExpiryDaysDraft}
                  onChange={(e) => setWheelExpiryDaysDraft(e.target.value)}
                  className="w-full min-h-[40px] px-3 text-sm font-mono border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Max % Discount Cap (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={wheelMaxDiscountDraft}
                  onChange={(e) => setWheelMaxDiscountDraft(e.target.value)}
                  className="w-full min-h-[40px] px-3 text-sm font-mono border border-zinc-300 rounded-lg"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                  Wheel Slices ({wheelSlicesDraft.length})
                </h3>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setWheelSlicesDraft(DEFAULT_LUCKY_WHEEL_SETTINGS.slices)}
                    className="text-xs font-semibold text-zinc-600 underline cursor-pointer"
                  >
                    Reset Default Slices
                  </button>
                  {wheelSlicesDraft.length < 12 && (
                    <button
                      type="button"
                      onClick={() =>
                        setWheelSlicesDraft((prev) => [
                          ...prev,
                          {
                            id: `slice-${Date.now()}`,
                            label: '5% OFF',
                            type: 'percent_discount',
                            value: 5,
                            probabilityWeight: 10,
                            color: '#2874F0',
                            enabled: true,
                          },
                        ])
                      }
                      className="text-xs font-semibold text-[#1D4ED8] cursor-pointer"
                    >
                      + Add Slice
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                {wheelSlicesDraft.map((sl, idx) => (
                  <div
                    key={sl.id}
                    className="p-3 rounded-xl border border-zinc-200 bg-stone-50 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                  >
                    <div className="sm:col-span-3 flex items-center gap-2">
                      <input
                        type="color"
                        value={sl.color}
                        onChange={(e) =>
                          setWheelSlicesDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, color: e.target.value } : item
                            )
                          )
                        }
                        className="w-9 h-9 rounded border border-zinc-300 bg-white cursor-pointer shrink-0"
                      />
                      <input
                        type="text"
                        value={sl.label}
                        onChange={(e) =>
                          setWheelSlicesDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, label: e.target.value } : item
                            )
                          )
                        }
                        placeholder="Label"
                        className="w-full min-h-[38px] px-2.5 text-xs border border-zinc-300 rounded-lg bg-white"
                      />
                    </div>

                    <select
                      value={sl.type}
                      onChange={(e) =>
                        setWheelSlicesDraft((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, type: e.target.value as LuckyWheelRewardType }
                              : item
                          )
                        )
                      }
                      className="sm:col-span-4 min-h-[38px] px-2.5 text-xs border border-zinc-300 rounded-lg bg-white"
                    >
                      {(Object.entries(WHEEL_REWARD_TYPE_LABELS) as [LuckyWheelRewardType, string][]).map(
                        ([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        )
                      )}
                    </select>

                    <input
                      type="number"
                      min={0}
                      value={sl.value}
                      onChange={(e) =>
                        setWheelSlicesDraft((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, value: Number(e.target.value) || 0 } : item
                          )
                        )
                      }
                      title="Reward value (% or ₹)"
                      className="sm:col-span-2 min-h-[38px] px-2.5 text-xs font-mono border border-zinc-300 rounded-lg bg-white"
                    />

                    <input
                      type="number"
                      min={0}
                      value={sl.probabilityWeight}
                      onChange={(e) =>
                        setWheelSlicesDraft((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, probabilityWeight: Number(e.target.value) || 0 }
                              : item
                          )
                        )
                      }
                      title="Probability Weight"
                      className="sm:col-span-2 min-h-[38px] px-2.5 text-xs font-mono border border-zinc-300 rounded-lg bg-white"
                    />

                    <div className="sm:col-span-1 flex items-center justify-end gap-1.5">
                      <input
                        type="checkbox"
                        checked={sl.enabled}
                        onChange={(e) =>
                          setWheelSlicesDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, enabled: e.target.checked } : item
                            )
                          )
                        }
                        title="Slice Enabled"
                        className="accent-[#2874F0]"
                      />
                      {wheelSlicesDraft.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setWheelSlicesDraft((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label="Remove slice"
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {wheelSaveMsg && (
              <p
                className={`text-xs p-3 rounded-lg border ${
                  wheelSaveMsg.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {wheelSaveMsg.text}
              </p>
            )}

            <button
              type="submit"
              className="min-h-[44px] px-6 rounded-xl bg-zinc-950 text-white text-sm font-semibold hover:bg-zinc-800 cursor-pointer"
            >
              Save Lucky Wheel Settings
            </button>
          </form>

          {/* Spin History */}
          <div className="border border-zinc-200 rounded-2xl p-5 bg-white space-y-3">
            <h3 className="font-display text-lg font-bold text-zinc-950">
              Customer Spin History ({wheelSpins.length})
            </h3>
            {wheelSpins.length === 0 ? (
              <p className="text-xs text-zinc-500">No Lucky Wheel spins recorded yet.</p>
            ) : (
              <div className="divide-y divide-zinc-100 max-h-80 overflow-y-auto">
                {wheelSpins.map((sp) => (
                  <div
                    key={sp.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-zinc-950">
                        {sp.userName} · Won <span className="text-[#1D4ED8]">{sp.rewardLabel}</span>
                      </p>
                      <p className="text-zinc-500">
                        {formatDateIN(sp.createdAt)}
                        {sp.couponCode ? ` · Coupon: ${sp.couponCode}` : ''}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded font-semibold border ${
                        sp.redeemed
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-stone-50 border-zinc-200 text-zinc-700'
                      }`}
                    >
                      {sp.redeemed ? 'Redeemed' : 'Issued'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: OFFERS & SINGLE-USE COUPONS */}
      {activeTab === 'offers' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Store Offers Form */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setOfferMsg(null);
                const payload = {
                  name: offerName.trim(),
                  description: offerDesc.trim(),
                  discountType: offerType,
                  discountValue: Math.max(1, Number(offerValue) || 10),
                  maxDiscountAmount: offerMaxDiscount ? Number(offerMaxDiscount) : undefined,
                  minOrderAmount: Math.max(0, Number(offerMinOrder) || 0),
                  startsAt: new Date().toISOString(),
                  expiresAt: new Date(offerExpiry + 'T23:59:59.000Z').toISOString(),
                  eligibleProductIds: [],
                  eligibleMemberCardIds: [],
                  eligibleCustomerIds: [],
                  active: offerActive,
                };
                const res = editingOfferId
                  ? await updateOffer(editingOfferId, payload)
                  : await createOffer(payload);
                if (!res.ok) {
                  setOfferMsg({ ok: false, text: res.error || 'Could not save offer.' });
                  return;
                }
                setOfferMsg({
                  ok: true,
                  text: editingOfferId ? 'Offer updated.' : 'Store offer created.',
                });
                setEditingOfferId(null);
                setOfferName('');
                setOfferDesc('');
              }}
              className="lg:col-span-5 border border-zinc-200 rounded-2xl p-5 bg-white space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-zinc-950">
                  {editingOfferId ? 'Edit Store Offer' : 'Create Store Offer'}
                </h2>
                <Tag className="w-5 h-5 text-[#2874F0]" />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">Offer Name *</label>
                <input
                  type="text"
                  required
                  value={offerName}
                  onChange={(e) => setOfferName(e.target.value)}
                  placeholder="Weekend Festive Offer"
                  className="w-full min-h-[42px] px-3 text-sm border border-zinc-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">Description</label>
                <input
                  type="text"
                  value={offerDesc}
                  onChange={(e) => setOfferDesc(e.target.value)}
                  placeholder="Instant savings on orders ₹499+"
                  className="w-full min-h-[42px] px-3 text-sm border border-zinc-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Discount Type
                  </label>
                  <select
                    value={offerType}
                    onChange={(e) => setOfferType(e.target.value as 'percent' | 'fixed')}
                    className="w-full min-h-[42px] px-3 text-sm border border-zinc-300 rounded-lg bg-white"
                  >
                    <option value="percent">Percent (%)</option>
                    <option value="fixed">Flat ₹ Off</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">Value *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={offerValue}
                    onChange={(e) => setOfferValue(e.target.value)}
                    className="w-full min-h-[42px] px-3 text-sm font-mono border border-zinc-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Max Cap (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={offerMaxDiscount}
                    onChange={(e) => setOfferMaxDiscount(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 text-xs font-mono border border-zinc-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Min Order (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={offerMinOrder}
                    onChange={(e) => setOfferMinOrder(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 text-xs font-mono border border-zinc-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">Expires</label>
                  <input
                    type="date"
                    required
                    value={offerExpiry}
                    onChange={(e) => setOfferExpiry(e.target.value)}
                    className="w-full min-h-[40px] px-2 text-xs font-mono border border-zinc-300 rounded-lg"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={offerActive}
                  onChange={(e) => setOfferActive(e.target.checked)}
                  className="accent-[#2874F0]"
                />
                <span>Offer Active</span>
              </label>

              {offerMsg && (
                <p
                  className={`text-xs p-2.5 rounded-lg border ${
                    offerMsg.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  {offerMsg.text}
                </p>
              )}

              <div className="flex gap-2">
                {editingOfferId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingOfferId(null);
                      setOfferName('');
                      setOfferDesc('');
                    }}
                    className="min-h-[42px] px-4 rounded-xl border border-zinc-300 text-xs font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  className="flex-1 min-h-[42px] px-4 rounded-xl bg-zinc-950 text-white text-sm font-semibold hover:bg-zinc-800 cursor-pointer"
                >
                  {editingOfferId ? 'Update Offer' : 'Create Offer'}
                </button>
              </div>
            </form>

            {/* Offers List */}
            <div className="lg:col-span-7 border border-zinc-200 rounded-2xl p-5 bg-white space-y-3">
              <h3 className="font-display text-lg font-bold text-zinc-950">
                Active &amp; Scheduled Store Offers ({offers.length})
              </h3>
              {offers.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4">No store offers created yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {offers.map((off: Offer) => (
                    <div
                      key={off.id}
                      className="p-3.5 rounded-xl border border-zinc-200 bg-stone-50 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-zinc-950">{off.name}</span>
                          <span
                            className={`px-2 py-0.5 rounded font-semibold border ${
                              off.active
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : 'bg-zinc-100 border-zinc-300 text-zinc-600'
                            }`}
                          >
                            {off.active ? 'Active' : 'Paused'}
                          </span>
                        </div>
                        <p className="text-zinc-600">
                          {off.discountType === 'percent'
                            ? `${off.discountValue}% OFF`
                            : `${formatINR(off.discountValue)} OFF`}{' '}
                          · Min Order {formatINR(off.minOrderAmount)} · Valid till{' '}
                          {formatDateIN(off.expiresAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void updateOffer(off.id, { active: !off.active })}
                          className="min-h-[34px] px-2.5 rounded-lg border border-zinc-300 bg-white text-xs cursor-pointer"
                        >
                          {off.active ? 'Pause' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingOfferId(off.id);
                            setOfferName(off.name);
                            setOfferDesc(off.description);
                            setOfferType(off.discountType);
                            setOfferValue(String(off.discountValue));
                            setOfferMaxDiscount(String(off.maxDiscountAmount || ''));
                            setOfferMinOrder(String(off.minOrderAmount));
                            setOfferExpiry(off.expiresAt.slice(0, 10));
                            setOfferActive(off.active);
                          }}
                          className="min-h-[34px] px-2.5 rounded-lg border border-zinc-300 bg-white text-xs cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteOffer(off.id)}
                          className="min-h-[34px] px-2.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Secure Single-Use Coupons */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setCpnMsg(null);
                const res = await issueCoupon({
                  code: cpnCode.trim() || undefined,
                  title: cpnTitle.trim() || 'Special NIMO Reward',
                  discountType: cpnType,
                  discountValue: Math.max(1, Number(cpnValue) || 10),
                  maxDiscountAmount: cpnMaxDiscount ? Number(cpnMaxDiscount) : undefined,
                  minOrderAmount: Math.max(0, Number(cpnMinOrder) || 0),
                  assignedUserPhone: cpnPhone.trim() || undefined,
                  assignedMemberCardId: cpnCardId.trim() || undefined,
                  expiresAt: new Date(cpnExpiry + 'T23:59:59.000Z').toISOString(),
                  restoreOnCancel: cpnRestoreOnCancel,
                });
                if (!res.ok || !res.coupon) {
                  setCpnMsg({ ok: false, text: res.error || 'Could not issue coupon.' });
                  return;
                }
                setCpnCode('');
                setCpnTitle('');
                setCpnPhone('');
                setCpnCardId('');
                setCpnMsg({
                  ok: true,
                  text: `Issued single-use coupon ${res.coupon.code}.`,
                });
              }}
              className="lg:col-span-5 border border-zinc-200 rounded-2xl p-5 bg-white space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold text-zinc-950">
                    Issue Single-Use Coupon
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Atomic server lock prevents double use or coupon replay.
                  </p>
                </div>
                <Ticket className="w-5 h-5 text-[#2874F0]" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Custom Code (Optional)
                  </label>
                  <input
                    type="text"
                    value={cpnCode}
                    onChange={(e) => setCpnCode(e.target.value.toUpperCase())}
                    placeholder="Auto-generate"
                    className="w-full min-h-[40px] px-3 text-xs font-mono border border-zinc-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">Title *</label>
                  <input
                    type="text"
                    required
                    value={cpnTitle}
                    onChange={(e) => setCpnTitle(e.target.value)}
                    placeholder="VIP 10% Reward"
                    className="w-full min-h-[40px] px-3 text-xs border border-zinc-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <select
                  value={cpnType}
                  onChange={(e) => setCpnType(e.target.value as 'percent' | 'fixed')}
                  className="min-h-[40px] px-2 text-xs border border-zinc-300 rounded-lg bg-white"
                >
                  <option value="percent">% Off</option>
                  <option value="fixed">Flat ₹ Off</option>
                </select>
                <input
                  type="number"
                  min={1}
                  required
                  value={cpnValue}
                  onChange={(e) => setCpnValue(e.target.value)}
                  placeholder="Value"
                  className="min-h-[40px] px-2.5 text-xs font-mono border border-zinc-300 rounded-lg"
                />
                <input
                  type="number"
                  min={0}
                  value={cpnMaxDiscount}
                  onChange={(e) => setCpnMaxDiscount(e.target.value)}
                  placeholder="Max ₹"
                  className="min-h-[40px] px-2.5 text-xs font-mono border border-zinc-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Assign Customer Mobile
                  </label>
                  <input
                    type="tel"
                    maxLength={10}
                    value={cpnPhone}
                    onChange={(e) => setCpnPhone(e.target.value.replace(/[^\d]/g, '').slice(0, 10))}
                    placeholder="Optional 10-digit phone"
                    className="w-full min-h-[40px] px-3 text-xs font-mono border border-zinc-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Or Member Card ID
                  </label>
                  <input
                    type="text"
                    value={cpnCardId}
                    onChange={(e) => setCpnCardId(e.target.value.toUpperCase())}
                    placeholder="NIMO-CARD-..."
                    className="w-full min-h-[40px] px-3 text-xs font-mono border border-zinc-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Min Order (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={cpnMinOrder}
                    onChange={(e) => setCpnMinOrder(e.target.value)}
                    className="w-full min-h-[40px] px-3 text-xs font-mono border border-zinc-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">Expires</label>
                  <input
                    type="date"
                    required
                    value={cpnExpiry}
                    onChange={(e) => setCpnExpiry(e.target.value)}
                    className="w-full min-h-[40px] px-3 text-xs font-mono border border-zinc-300 rounded-lg"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cpnRestoreOnCancel}
                  onChange={(e) => setCpnRestoreOnCancel(e.target.checked)}
                  className="accent-[#2874F0]"
                />
                <span>Restore coupon to UNUSED if customer order is cancelled</span>
              </label>

              {cpnMsg && (
                <p
                  className={`text-xs p-2.5 rounded-lg border ${
                    cpnMsg.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  {cpnMsg.text}
                </p>
              )}

              <button
                type="submit"
                className="min-h-[42px] w-full rounded-xl bg-[#2874F0] text-white text-sm font-semibold hover:bg-[#1E5FCC] cursor-pointer"
              >
                Issue Single-Use Coupon
              </button>
            </form>

            {/* Coupons Table */}
            <div className="lg:col-span-7 border border-zinc-200 rounded-2xl p-5 bg-white space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-lg font-bold text-zinc-950">
                  Issued Coupons ({coupons.length})
                </h3>
                <div className="flex gap-1">
                  {(['ALL', 'UNUSED', 'USED', 'EXPIRED', 'CANCELLED'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setCpnFilter(st)}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                        cpnFilter === st ? 'bg-zinc-950 text-white' : 'bg-stone-100 text-zinc-700'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 max-h-[420px] overflow-y-auto">
                {coupons
                  .filter((c) => cpnFilter === 'ALL' || c.status === cpnFilter)
                  .map((c) => (
                    <div
                      key={c.id}
                      className="p-3 rounded-xl border border-zinc-200 bg-stone-50 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <p className="font-mono font-bold text-sm text-zinc-950">
                          {c.code}{' '}
                          <span className="font-sans font-normal text-xs text-zinc-600">
                            · {c.title}
                          </span>
                        </p>
                        <p className="text-zinc-600">
                          {c.discountType === 'percent'
                            ? `${c.discountValue}% OFF`
                            : `${formatINR(c.discountValue)} OFF`}{' '}
                          · Min {formatINR(c.minOrderAmount)}
                          {c.assignedUserPhone ? ` · +91 ${c.assignedUserPhone}` : ''}
                          {c.assignedMemberCardId ? ` · Card ${c.assignedMemberCardId}` : ''}
                          {c.usedOrderId ? ` · Used on ${c.usedOrderId}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded font-semibold border ${
                            c.status === 'UNUSED'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : c.status === 'USED'
                                ? 'bg-blue-50 border-blue-200 text-blue-800'
                                : 'bg-red-50 border-red-200 text-red-700'
                          }`}
                        >
                          {c.status}
                        </span>
                        {c.status === 'UNUSED' && (
                          <button
                            type="button"
                            onClick={() => void cancelCoupon(c.id)}
                            className="px-2.5 py-1 rounded border border-red-200 bg-white text-red-700 font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: MEMBER CARDS & CONFIG */}
      {activeTab === 'cards' && (
        <div className="space-y-6">
          {/* Editable Global Membership Card Settings */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setMcConfigMsg(null);
              const res = await updateMemberCardConfig({
                cardName: mcName.trim() || DEFAULT_MEMBER_CARD_CONFIG.cardName,
                subtitle: mcSubtitle.trim(),
                price: Math.max(0, Number(mcPrice) || 151),
                discountPercent: Math.min(90, Math.max(1, Number(mcDiscountPct) || 10)),
                validityLabel: mcValidityLabel.trim() || '1 Year Validity',
                eligibilityNote: mcEligibilityNote.trim(),
                benefits: mcBenefitsText
                  .split('\n')
                  .map((l) => l.trim())
                  .filter(Boolean),
              });
              setMcConfigMsg({
                ok: res.ok,
                text: res.ok
                  ? 'Membership Card name, price, discount %, and benefits updated across the app.'
                  : res.error || 'Could not update card config.',
              });
            }}
            className="border border-zinc-200 rounded-2xl p-5 bg-white space-y-4"
          >
            <h2 className="font-display text-lg font-bold text-zinc-950">
              Membership Card Plan Settings
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">Card Name</label>
                <input
                  type="text"
                  required
                  value={mcName}
                  onChange={(e) => setMcName(e.target.value)}
                  className="w-full min-h-[40px] px-3 text-sm border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">Price (₹)</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={mcPrice}
                  onChange={(e) => setMcPrice(e.target.value)}
                  className="w-full min-h-[40px] px-3 text-sm font-mono border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">Discount (%)</label>
                <input
                  type="number"
                  min={1}
                  max={90}
                  required
                  value={mcDiscountPct}
                  onChange={(e) => setMcDiscountPct(e.target.value)}
                  className="w-full min-h-[40px] px-3 text-sm font-mono border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Validity Label
                </label>
                <input
                  type="text"
                  value={mcValidityLabel}
                  onChange={(e) => setMcValidityLabel(e.target.value)}
                  className="w-full min-h-[40px] px-3 text-sm border border-zinc-300 rounded-lg"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">Subtitle</label>
                <input
                  type="text"
                  value={mcSubtitle}
                  onChange={(e) => setMcSubtitle(e.target.value)}
                  className="w-full min-h-[40px] px-3 text-sm border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Eligibility Note
                </label>
                <input
                  type="text"
                  value={mcEligibilityNote}
                  onChange={(e) => setMcEligibilityNote(e.target.value)}
                  className="w-full min-h-[40px] px-3 text-sm border border-zinc-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Benefits (one per line)
              </label>
              <textarea
                rows={3}
                value={mcBenefitsText}
                onChange={(e) => setMcBenefitsText(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
              />
            </div>
            {mcConfigMsg && (
              <p
                className={`text-xs p-2.5 rounded-lg border ${
                  mcConfigMsg.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {mcConfigMsg.text}
              </p>
            )}
            <button
              type="submit"
              className="min-h-[42px] px-5 rounded-xl bg-zinc-950 text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              Save Card Plan Config
            </button>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Issue / Edit Individual Member Card */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setCardFormMsg(null);
                if (editingCardId) {
                  const res = await adminUpdateMemberCard(editingCardId, {
                    customerName: cardCustomerName,
                    mobile: cardMobile,
                    memberId: cardMemberId,
                    issueDate: cardIssueDate,
                    validDate: cardValidDate,
                    discountPercent: Number(cardDiscountPct) || memberCardConfig.discountPercent,
                    status: cardStatus,
                    paymentStatus: cardPaymentStatus,
                  });
                  if (!res.ok) {
                    setCardFormMsg({ ok: false, text: res.error || 'Could not update card.' });
                    return;
                  }
                  setCardFormMsg({ ok: true, text: `Updated card ${cardMemberId}.` });
                  setEditingCardId(null);
                } else {
                  const res = await adminCreateMemberCard({
                    customerName: cardCustomerName,
                    mobile: cardMobile,
                    memberId: cardMemberId,
                    issueDate: cardIssueDate,
                    validDate: cardValidDate,
                    discountPercent: Number(cardDiscountPct) || memberCardConfig.discountPercent,
                    status: cardStatus,
                    paymentStatus: cardPaymentStatus,
                  });
                  if (!res.ok) {
                    setCardFormMsg({ ok: false, text: res.error || 'Could not issue card.' });
                    return;
                  }
                  setCardFormMsg({
                    ok: true,
                    text: `Issued Member Card ${cardMemberId} to ${cardCustomerName}.`,
                  });
                }
                const today = getTodayIsoDate();
                setCardCustomerName('');
                setCardMobile('');
                setCardMemberId(`NIMO-CARD-${Math.floor(1000 + Math.random() * 9000)}`);
                setCardIssueDate(today);
                setCardValidDate(addOneYearIsoDate(today));
                setCardDiscountPct(String(memberCardConfig.discountPercent));
                setCardStatus('Active');
                setCardPaymentStatus('Verified & Paid');
              }}
              className="lg:col-span-5 border border-zinc-200 rounded-2xl p-5 sm:p-6 bg-white space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-zinc-950">
                    {editingCardId
                      ? 'Edit Member Card'
                      : `Issue ${formatINR(memberCardConfig.price)} Card`}
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Create or modify a customer Member Card and validity window.
                  </p>
                </div>
                <CreditCard className="w-5 h-5 text-zinc-950 shrink-0 mt-1" />
              </div>

              <MemberCardGraphic
                customerName={cardCustomerName}
                memberId={cardMemberId}
                issueDate={cardIssueDate}
                validDate={cardValidDate}
                statusLabel={cardStatus}
                cardName={memberCardConfig.cardName}
                discountPercent={Number(cardDiscountPct) || memberCardConfig.discountPercent}
                price={memberCardConfig.price}
              />

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Member Name *
                </label>
                <input
                  type="text"
                  required
                  value={cardCustomerName}
                  onChange={(e) => setCardCustomerName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Mobile (+91)
                  </label>
                  <input
                    type="tel"
                    maxLength={10}
                    value={cardMobile}
                    onChange={(e) =>
                      setCardMobile(e.target.value.replace(/[^\d]/g, '').slice(0, 10))
                    }
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-zinc-700">Member ID *</label>
                    <button
                      type="button"
                      onClick={() =>
                        setCardMemberId(`NIMO-CARD-${Math.floor(1000 + Math.random() * 9000)}`)
                      }
                      className="text-[11px] font-semibold text-zinc-600 underline cursor-pointer"
                    >
                      Auto ID
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={cardMemberId}
                    onChange={(e) => setCardMemberId(e.target.value.toUpperCase())}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">Issue *</label>
                  <input
                    type="date"
                    required
                    value={cardIssueDate}
                    onChange={(e) => {
                      const nextIssue = e.target.value;
                      setCardIssueDate(nextIssue);
                      if (nextIssue) setCardValidDate(addOneYearIsoDate(nextIssue));
                    }}
                    className="w-full min-h-[42px] px-2 text-xs font-mono border border-zinc-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">Valid *</label>
                  <input
                    type="date"
                    required
                    value={cardValidDate}
                    onChange={(e) => setCardValidDate(e.target.value)}
                    className="w-full min-h-[42px] px-2 text-xs font-mono border border-zinc-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">Disc %</label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={cardDiscountPct}
                    onChange={(e) => setCardDiscountPct(e.target.value)}
                    className="w-full min-h-[42px] px-2.5 text-xs font-mono border border-zinc-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <select
                  value={cardStatus}
                  onChange={(e) => setCardStatus(e.target.value as MemberCardStatus)}
                  className="min-h-[44px] px-3 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
                >
                  {CARD_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <select
                  value={cardPaymentStatus}
                  onChange={(e) => setCardPaymentStatus(e.target.value as PaymentStatus)}
                  className="min-h-[44px] px-3 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
                >
                  {PAYMENT_STATUSES.map((ps) => (
                    <option key={ps} value={ps}>
                      {ps}
                    </option>
                  ))}
                </select>
              </div>

              {cardFormMsg && (
                <p
                  className={`text-xs p-3 rounded-lg border ${
                    cardFormMsg.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  {cardFormMsg.text}
                </p>
              )}

              <div className="flex gap-2">
                {editingCardId && (
                  <button
                    type="button"
                    onClick={() => setEditingCardId(null)}
                    className="min-h-[44px] px-4 rounded-xl border border-zinc-300 text-xs font-medium cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] px-5 rounded-xl bg-zinc-950 text-white text-sm font-semibold cursor-pointer"
                >
                  {editingCardId ? 'Save Card Changes' : 'Issue Member Card'}
                </button>
              </div>
            </form>

            {/* Cards List */}
            <div className="lg:col-span-7 border border-zinc-200 rounded-2xl p-5 sm:p-6 bg-white space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="font-display text-lg font-bold text-zinc-950">
                  Issued &amp; Purchased Cards ({memberCards.length})
                </h3>
                <div className="relative w-full sm:w-56">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={cardSearch}
                    onChange={(e) => setCardSearch(e.target.value)}
                    placeholder="Search name or Member ID..."
                    className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-xs border border-zinc-300 rounded-lg"
                  />
                </div>
              </div>

              {memberCards.length === 0 ? (
                <p className="text-sm text-zinc-500 py-6 text-center">No member cards yet.</p>
              ) : (
                <div className="space-y-3">
                  {memberCards
                    .filter((c) => {
                      const q = cardSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        c.customerName.toLowerCase().includes(q) ||
                        c.memberId.toLowerCase().includes(q) ||
                        c.mobile.includes(q)
                      );
                    })
                    .map((card: MemberCard) => {
                      const validity = isMemberCardCurrentlyValid(card);
                      return (
                        <div
                          key={card.id}
                          className="p-4 rounded-xl border border-zinc-200 bg-stone-50 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="font-mono text-sm font-bold text-zinc-950">
                                {card.memberId}
                              </p>
                              <p className="text-sm font-semibold text-zinc-900">
                                {card.customerName}
                                {card.mobile ? ` · +91 ${card.mobile}` : ''}
                              </p>
                              <p className="text-xs text-zinc-500 font-mono mt-0.5">
                                Issue: {formatDateIN(card.issueDate)} · Valid Till:{' '}
                                {formatDateIN(card.validDate)}
                              </p>
                              {card.upiTransactionId && (
                                <p className="text-xs font-mono text-zinc-700 mt-0.5">
                                  UPI UTR: {card.upiTransactionId}
                                </p>
                              )}
                            </div>
                            <div className="text-right">
                              <span
                                className={`text-xs font-semibold ${
                                  validity.valid ? 'text-emerald-700' : 'text-amber-800'
                                }`}
                              >
                                {validity.valid ? `Active · ${card.discountPercent}% Off` : card.status}
                              </span>
                              <p className="text-[11px] text-zinc-500 mt-0.5">
                                {formatINR(card.price)} · {card.paymentStatus}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {(card.status === 'Pending Approval' ||
                              card.paymentStatus === 'Pending Verification') && (
                              <button
                                type="button"
                                onClick={() => void adminApproveMemberCard(card.id)}
                                className="min-h-[38px] px-3 rounded-lg bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>Approve &amp; Activate</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCardId(card.id);
                                setCardCustomerName(card.customerName);
                                setCardMobile(card.mobile);
                                setCardMemberId(card.memberId);
                                setCardIssueDate(card.issueDate);
                                setCardValidDate(card.validDate);
                                setCardDiscountPct(String(card.discountPercent));
                                setCardStatus(card.status);
                                setCardPaymentStatus(card.paymentStatus);
                              }}
                              className="min-h-[38px] px-3 rounded-lg border border-zinc-300 bg-white text-xs font-medium cursor-pointer"
                            >
                              Edit
                            </button>
                            {confirmDeleteCardId === card.id ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  await adminDeleteMemberCard(card.id);
                                  setConfirmDeleteCardId(null);
                                }}
                                className="min-h-[38px] px-3 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                              >
                                Confirm Delete
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCardId(card.id)}
                                className="min-h-[38px] px-3 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-red-600 cursor-pointer"
                              >
                                Delete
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
      )}

      {/* TAB: DELIVERY BOYS */}
      {activeTab === 'delivery' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="border border-zinc-200 rounded-xl p-4 bg-white">
              <p className="text-xs font-medium text-zinc-500">Registered Riders</p>
              <p className="mt-1 font-display text-2xl font-bold text-zinc-950 tabular-nums">
                {deliveryBoys.length}
              </p>
            </div>
            <div className="border border-zinc-200 rounded-xl p-4 bg-white">
              <p className="text-xs font-medium text-zinc-500">Pending Approval</p>
              <p className="mt-1 font-display text-2xl font-bold text-amber-700 tabular-nums">
                {pendingDeliveryBoys.length}
              </p>
            </div>
            <div className="border border-zinc-200 rounded-xl p-4 bg-white">
              <p className="text-xs font-medium text-zinc-500">Approved &amp; Active</p>
              <p className="mt-1 font-display text-2xl font-bold text-emerald-700 tabular-nums">
                {approvedActiveDeliveryBoys.length}
              </p>
            </div>
            <div className="border border-zinc-200 rounded-xl p-4 bg-white">
              <p className="text-xs font-medium text-zinc-500">Active Assignments</p>
              <p className="mt-1 font-display text-2xl font-bold text-zinc-950 tabular-nums">
                {
                  orders.filter(
                    (o) =>
                      o.assignedDeliveryBoyId &&
                      o.deliveryStatus !== 'Delivered' &&
                      o.deliveryStatus !== 'Failed' &&
                      o.deliveryStatus !== 'Rejected' &&
                      o.status !== 'Cancelled'
                  ).length
                }
              </p>
            </div>
          </div>

          {deliveryBoyMsg && (
            <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 text-xs text-emerald-800 flex items-center justify-between">
              <span>{deliveryBoyMsg.text}</span>
              <button
                type="button"
                onClick={() => setDeliveryBoyMsg(null)}
                className="p-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="border border-zinc-200 rounded-2xl p-5 bg-white space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold text-zinc-950">
                Delivery Boy Accounts &amp; Earnings ({deliveryBoys.length})
              </h2>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={deliveryBoySearch}
                  onChange={(e) => setDeliveryBoySearch(e.target.value)}
                  placeholder="Search ID, name, or mobile..."
                  className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-xs border border-zinc-300 rounded-lg"
                />
              </div>
            </div>

            {deliveryBoys.length === 0 ? (
              <p className="text-sm text-zinc-500 text-center py-8">No delivery boys registered yet.</p>
            ) : (
              <div className="space-y-4">
                {deliveryBoys
                  .filter((rider) => {
                    const q = deliveryBoySearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      rider.fullName.toLowerCase().includes(q) ||
                      rider.deliveryBoyId.toLowerCase().includes(q) ||
                      rider.mobile.includes(q)
                    );
                  })
                  .map((rider) => {
                    const todayIso = getTodayIsoDate();
                    const monthPrefix = todayIso.slice(0, 7);
                    const riderOrders = orders.filter((o) => o.assignedDeliveryBoyId === rider.id);
                    const deliveredOrders = riderOrders.filter(
                      (o) => o.deliveryStatus === 'Delivered' || o.status === 'Delivered'
                    );
                    const dailyEarnings = deliveredOrders
                      .filter((o) => (o.deliveryCompletedAt || o.updatedAt).startsWith(todayIso))
                      .reduce((sum, o) => sum + (o.deliveryFee ?? rider.perDeliveryFee), 0);
                    const monthlyEarnings = deliveredOrders
                      .filter((o) => (o.deliveryCompletedAt || o.updatedAt).startsWith(monthPrefix))
                      .reduce((sum, o) => sum + (o.deliveryFee ?? rider.perDeliveryFee), 0);
                    const feeDraft =
                      feeDraftByRider[rider.id] !== undefined
                        ? feeDraftByRider[rider.id]
                        : String(rider.perDeliveryFee);

                    return (
                      <div
                        key={rider.id}
                        className="border border-zinc-200 rounded-xl p-4 sm:p-5 bg-stone-50/60 space-y-4"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                          <div className="flex items-start gap-3.5 min-w-0">
                            {rider.profilePhotoUrl && isSafeImageSource(rider.profilePhotoUrl) ? (
                              <img
                                src={rider.profilePhotoUrl}
                                alt={rider.fullName}
                                className="w-14 h-14 rounded-xl object-cover border border-zinc-200 shrink-0"
                              />
                            ) : (
                              <div className="w-14 h-14 rounded-xl bg-white border border-zinc-200 flex items-center justify-center text-sm font-bold text-zinc-700 shrink-0">
                                {rider.fullName.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-xs font-bold text-zinc-950 bg-white border border-zinc-200 px-2 py-0.5 rounded">
                                  {rider.deliveryBoyId}
                                </span>
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded border bg-white">
                                  {rider.approvalStatus}
                                </span>
                              </div>
                              <p className="text-base font-bold text-zinc-950">{rider.fullName}</p>
                              <p className="text-xs text-zinc-700">+91 {rider.mobile}</p>
                              <p className="text-xs text-zinc-500">{rider.address}</p>
                              <p className="text-[11px] font-mono text-zinc-600">
                                Aadhaar: {rider.aadhaarMasked}
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2 text-center shrink-0">
                            <div className="px-3 py-2 rounded-lg bg-white border border-zinc-200">
                              <p className="text-[10px] uppercase text-zinc-500">Delivered</p>
                              <p className="text-sm font-bold tabular-nums">
                                {deliveredOrders.length}/{riderOrders.length}
                              </p>
                            </div>
                            <div className="px-3 py-2 rounded-lg bg-white border border-zinc-200">
                              <p className="text-[10px] uppercase text-zinc-500">Today</p>
                              <p className="text-sm font-bold text-emerald-700 tabular-nums">
                                {formatINR(dailyEarnings)}
                              </p>
                            </div>
                            <div className="px-3 py-2 rounded-lg bg-white border border-zinc-200">
                              <p className="text-[10px] uppercase text-zinc-500">Monthly</p>
                              <p className="text-sm font-bold tabular-nums">
                                {formatINR(monthlyEarnings)}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <label className="text-xs font-medium text-zinc-600">
                              Per-Delivery Fee (₹):
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={5000}
                              value={feeDraft}
                              onChange={(e) =>
                                setFeeDraftByRider((prev) => ({
                                  ...prev,
                                  [rider.id]: e.target.value,
                                }))
                              }
                              className="w-24 min-h-[38px] px-2.5 text-xs border border-zinc-300 rounded-lg bg-white"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                await updateDeliveryBoyFee(rider.id, Number(feeDraft));
                                setDeliveryBoyMsg({
                                  ok: true,
                                  text: `Updated fee for ${rider.deliveryBoyId}.`,
                                });
                              }}
                              className="min-h-[38px] px-3 rounded-lg border border-zinc-300 bg-white text-xs font-medium cursor-pointer"
                            >
                              Save Fee
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {rider.approvalStatus !== 'Approved' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await approveDeliveryBoy(rider.id);
                                  setDeliveryBoyMsg({
                                    ok: true,
                                    text: `${rider.fullName} approved.`,
                                  });
                                }}
                                className="min-h-[38px] px-3.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                <span>Approve &amp; Activate</span>
                              </button>
                            )}
                            {rider.approvalStatus === 'Pending Approval' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await rejectDeliveryBoy(rider.id);
                                  setDeliveryBoyMsg({
                                    ok: true,
                                    text: `${rider.fullName} rejected.`,
                                  });
                                }}
                                className="min-h-[38px] px-3.5 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-red-700 inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <UserX className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            )}
                            {rider.approvalStatus === 'Approved' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await toggleDeliveryBoyActive(rider.id);
                                  setDeliveryBoyMsg({
                                    ok: true,
                                    text: `Updated active status for ${rider.fullName}.`,
                                  });
                                }}
                                className="min-h-[38px] px-3.5 rounded-lg border border-zinc-300 bg-white text-xs font-semibold cursor-pointer"
                              >
                                {rider.isActive ? 'Deactivate Account' : 'Activate Account'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: REFERRALS */}
      {activeTab === 'referrals' && (
        <div className="space-y-8 max-w-5xl">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="border border-zinc-200 rounded-xl p-4 bg-white">
              <p className="text-xs font-medium text-zinc-500">Total Referrals</p>
              <p className="mt-1 font-display text-2xl font-bold text-zinc-950 tabular-nums">
                {referrals.length}
              </p>
            </div>
            <div className="border border-zinc-200 rounded-xl p-4 bg-white">
              <p className="text-xs font-medium text-zinc-500">Rewards Credited</p>
              <p className="mt-1 font-display text-2xl font-bold text-emerald-700 tabular-nums">
                {referralSummaryStats.creditedCount}
              </p>
            </div>
            <div className="border border-zinc-200 rounded-xl p-4 bg-white">
              <p className="text-xs font-medium text-zinc-500">Total Bonus Issued</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#1D4ED8] tabular-nums">
                {formatINR(referralSummaryStats.totalCreditedAmount)}
              </p>
            </div>
            <div className="border border-zinc-200 rounded-xl p-4 bg-white">
              <p className="text-xs font-medium text-zinc-500">Redeemed at Checkout</p>
              <p className="mt-1 font-display text-2xl font-bold text-zinc-950 tabular-nums">
                {formatINR(referralSummaryStats.totalRedeemedAmount)}
              </p>
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setRefSettingsMsg(null);
              const res = await updateReferralSettings({
                enabled: refEnabledDraft,
                referrerBonusAmount: Number(refReferrerBonusDraft),
                refereeBonusAmount: Number(refRefereeBonusDraft),
                minimumEligibleOrderAmount: Number(refMinOrderDraft),
                qualifyingTrigger: refTriggerDraft,
                requireVerifiedPaymentForReward: refVerifyPayDraft,
                minOrderToRedeemBonus: Number(refMinRedeemDraft),
                maxBonusUsagePercentPerOrder: Number(refMaxPercentDraft),
                rewardNote: refNoteDraft.trim() || DEFAULT_REFERRAL_SETTINGS.rewardNote,
              });
              setRefSettingsMsg({
                ok: res.ok,
                text: res.ok
                  ? 'Referral bonus amounts & eligibility rules updated.'
                  : res.error || 'Could not update referral settings.',
              });
            }}
            className="border border-zinc-200 rounded-2xl p-5 sm:p-6 bg-white space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Gift className="w-5 h-5 text-[#2874F0]" />
                <h2 className="font-display text-lg font-bold text-zinc-950">
                  Referral Bonus &amp; Eligibility Rules
                </h2>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={refEnabledDraft}
                  onChange={(e) => setRefEnabledDraft(e.target.checked)}
                  className="accent-[#2874F0]"
                />
                <span>Program Active</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Referrer Bonus (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={refReferrerBonusDraft}
                  onChange={(e) => setRefReferrerBonusDraft(e.target.value)}
                  className="w-full min-h-[42px] px-3 text-sm font-mono border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Friend Welcome Bonus (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={refRefereeBonusDraft}
                  onChange={(e) => setRefRefereeBonusDraft(e.target.value)}
                  className="w-full min-h-[42px] px-3 text-sm font-mono border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Min Eligible Order (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={refMinOrderDraft}
                  onChange={(e) => setRefMinOrderDraft(e.target.value)}
                  className="w-full min-h-[42px] px-3 text-sm font-mono border border-zinc-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Qualifying Trigger
                </label>
                <select
                  value={refTriggerDraft}
                  onChange={(e) => setRefTriggerDraft(e.target.value as ReferralQualifyingTrigger)}
                  className="w-full min-h-[42px] px-3 text-sm border border-zinc-300 rounded-lg bg-white"
                >
                  <option value="Delivered">When Order is Delivered</option>
                  <option value="Confirmed">When Order is Confirmed</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Min Order to Redeem (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={refMinRedeemDraft}
                  onChange={(e) => setRefMinRedeemDraft(e.target.value)}
                  className="w-full min-h-[42px] px-3 text-sm font-mono border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Max Bonus Usage %
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={refMaxPercentDraft}
                  onChange={(e) => setRefMaxPercentDraft(e.target.value)}
                  className="w-full min-h-[42px] px-3 text-sm font-mono border border-zinc-300 rounded-lg"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-zinc-800 cursor-pointer">
              <input
                type="checkbox"
                checked={refVerifyPayDraft}
                onChange={(e) => setRefVerifyPayDraft(e.target.checked)}
                className="accent-[#2874F0]"
              />
              <span>Require verified payment for UPI orders before crediting referral bonus</span>
            </label>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Program Note</label>
              <input
                type="text"
                value={refNoteDraft}
                onChange={(e) => setRefNoteDraft(e.target.value)}
                className="w-full min-h-[42px] px-3 text-sm border border-zinc-300 rounded-lg"
              />
            </div>

            {refSettingsMsg && (
              <p
                className={`text-xs p-3 rounded-lg border ${
                  refSettingsMsg.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                {refSettingsMsg.text}
              </p>
            )}

            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-zinc-950 text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              Save Referral Settings
            </button>
          </form>

          {refActionMsg && (
            <div
              className={`p-3.5 rounded-xl border text-xs ${
                refActionMsg.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              {refActionMsg.text}
            </div>
          )}

          {/* Referral Records */}
          <div className="border border-zinc-200 rounded-2xl p-5 bg-white space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="font-display text-lg font-bold text-zinc-950">
                Referral Records ({referrals.length})
              </h3>
              <input
                type="text"
                value={refSearch}
                onChange={(e) => setRefSearch(e.target.value)}
                placeholder="Search name, code, order ID..."
                className="w-full sm:w-64 min-h-[40px] px-3 text-xs border border-zinc-300 rounded-lg"
              />
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(
                ['ALL', 'Signed Up', 'Order Placed', 'Reward Credited', 'Reversed', 'Rejected (Fraud)'] as const
              ).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setRefFilterStatus(st)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                    refFilterStatus === st ? 'bg-zinc-950 text-white' : 'bg-stone-100 text-zinc-700'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="space-y-3">
              {referrals
                .filter((r) => {
                  if (refFilterStatus !== 'ALL' && r.status !== refFilterStatus) return false;
                  const q = refSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    r.referrerName.toLowerCase().includes(q) ||
                    r.referrerCode.toLowerCase().includes(q) ||
                    r.refereeName.toLowerCase().includes(q)
                  );
                })
                .map((r) => (
                  <div
                    key={r.id}
                    className="p-4 rounded-xl border border-zinc-200 bg-stone-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <p className="font-semibold text-sm text-zinc-950">
                        {r.refereeName} · <span className="text-xs font-normal">{r.status}</span>
                      </p>
                      <p className="text-zinc-600">
                        Referrer: <strong>{r.referrerName}</strong> ({r.referrerCode}) · Reward{' '}
                        {formatINR(r.referrerBonusAmount)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {r.status === 'Reward Credited' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await reverseReferralReward(r.id, 'Reversed by Store Admin');
                            setRefActionMsg({
                              ok: res.ok,
                              text: res.ok ? 'Reward reversed.' : res.error || 'Failed.',
                            });
                          }}
                          className="min-h-[36px] px-3 rounded-lg border border-red-300 bg-white text-red-700 font-semibold cursor-pointer"
                        >
                          Reverse Reward
                        </button>
                      )}
                      {(r.status === 'Signed Up' || r.status === 'Order Placed') && (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await markReferralFraudulent(
                              r.id,
                              'Marked fraud by Admin',
                              true
                            );
                            setRefActionMsg({
                              ok: res.ok,
                              text: res.ok ? 'Marked fraudulent & suspended.' : res.error || 'Failed.',
                            });
                          }}
                          className="min-h-[36px] px-3 rounded-lg bg-red-600 text-white font-semibold cursor-pointer"
                        >
                          Reject Fraud
                        </button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          </div>

          {/* Customer Referral Accounts */}
          <div className="border border-zinc-200 rounded-2xl p-5 bg-white space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="font-display text-lg font-bold text-zinc-950">
                Customer Wallets ({customerAccounts.length})
              </h3>
              <input
                type="text"
                value={refCustomerSearch}
                onChange={(e) => setRefCustomerSearch(e.target.value)}
                placeholder="Search customer, phone, code..."
                className="w-full sm:w-64 min-h-[40px] px-3 text-xs border border-zinc-300 rounded-lg"
              />
            </div>
            <div className="divide-y divide-zinc-200">
              {customerAccounts
                .filter((c) => {
                  const q = refCustomerSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    c.name.toLowerCase().includes(q) ||
                    (c.phone || '').includes(q) ||
                    (c.referralCode || '').toLowerCase().includes(q)
                  );
                })
                .map((cust) => (
                  <div
                    key={cust.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-sm text-zinc-950">
                        {cust.name}{' '}
                        <span className="font-mono text-[11px] bg-stone-100 px-1.5 py-0.5 rounded">
                          {cust.referralCode}
                        </span>
                      </p>
                      <p className="text-zinc-600">
                        +91 {cust.phone} · Wallet: {formatINR(cust.bonusBalance ?? 0)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await toggleUserReferralSuspension(cust.id, !cust.referralSuspended);
                        setRefActionMsg({
                          ok: true,
                          text: `Updated referral status for ${cust.name}.`,
                        });
                      }}
                      className="min-h-[36px] px-3 rounded-lg border border-zinc-300 bg-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>{cust.referralSuspended ? 'Reinstate' : 'Suspend'}</span>
                    </button>
                  </div>
                ))}
            </div>
          </div>

          <div className="border border-zinc-200 rounded-2xl p-5 bg-white space-y-3">
            <div className="flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#2874F0]" />
              <h3 className="font-display text-lg font-bold text-zinc-950">
                Bonus Transactions Ledger ({bonusTransactions.length})
              </h3>
            </div>
            <div className="divide-y divide-zinc-100 max-h-80 overflow-y-auto">
              {bonusTransactions.map((tx) => (
                <div key={tx.id} className="py-2 flex justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold text-zinc-950">
                      {tx.userName} · {tx.type}
                    </p>
                    <p className="text-zinc-600">{tx.note}</p>
                  </div>
                  <span
                    className={`font-bold tabular-nums ${
                      tx.direction === 'credit' ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {tx.direction === 'credit' ? '+' : '-'}
                    {formatINR(tx.amount)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB: CATEGORIES */}
      {activeTab === 'categories' && (
        <div className="max-w-2xl space-y-5">
          <h2 className="font-display text-xl font-bold text-zinc-950">Manage Categories</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setCategoryError(null);
              const res = await addCategory(newCategoryName);
              if (!res.ok) {
                setCategoryError(res.error || 'Could not add category.');
                return;
              }
              setNewCategoryName('');
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="New category name (e.g. Jackets)"
              className="flex-1 min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
            />
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-lg bg-zinc-950 text-white text-sm font-semibold cursor-pointer"
            >
              Add
            </button>
          </form>

          {categoryError && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
              {categoryError}
            </p>
          )}

          <div className="divide-y divide-zinc-200 border border-zinc-200 rounded-2xl bg-white overflow-hidden">
            {categories.map((cat) => {
              const count = products.filter((p) => p.category === cat).length;
              const isRenaming = renamingCategory === cat;
              return (
                <div key={cat} className="p-4 flex items-center justify-between gap-3">
                  {isRenaming ? (
                    <div className="flex-1 flex items-center gap-2">
                      <input
                        type="text"
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        className="flex-1 min-h-[40px] px-3 text-sm border border-zinc-300 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          setCategoryError(null);
                          const res = await renameCategory(cat, renameValue);
                          if (!res.ok) {
                            setCategoryError(res.error || 'Rename failed.');
                            return;
                          }
                          setRenamingCategory(null);
                        }}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-zinc-950 text-white cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingCategory(null)}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-zinc-200 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div>
                        <p className="text-sm font-semibold text-zinc-950">{cat}</p>
                        <p className="text-xs text-zinc-500 tabular-nums">
                          {count} product{count === 1 ? '' : 's'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingCategory(cat);
                            setRenameValue(cat);
                            setCategoryError(null);
                          }}
                          className="min-h-[40px] px-3 rounded-lg border border-zinc-200 text-xs font-medium cursor-pointer"
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            setCategoryError(null);
                            const res = await deleteCategory(cat);
                            if (!res.ok) setCategoryError(res.error || 'Cannot delete.');
                          }}
                          className="min-h-[40px] px-3 rounded-lg border border-zinc-200 text-xs font-medium text-red-600 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB: PAYMENT GATEWAY SETTINGS, TRANSACTIONS & REFUNDS */}
      {activeTab === 'payments' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-zinc-950">
                Payment Settings, Gateway Credentials &amp; Reports
              </h2>
              <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">
                Configure Razorpay or Cashfree PG credentials, enable/disable checkout methods, audit transactions, and issue gateway refunds.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#EFF6FF] border border-blue-200 text-[#1D4ED8] self-start">
              <ShieldCheck className="w-4 h-4" />
              <span>
                Active: {paymentSettings.activeGateway === 'cashfree' ? 'Cashfree' : 'Razorpay'} ({paymentSettings.gatewayMode.toUpperCase()})
              </span>
            </span>
          </div>

          {/* Payment Reports */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="border border-zinc-200 rounded-xl p-4 bg-white">
              <p className="text-xs font-medium text-zinc-500">Online Captured</p>
              <p className="mt-1 font-display text-2xl font-bold text-emerald-700 tabular-nums">
                {formatINR(paymentReportStats.totalOnlineCaptured)}
              </p>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                {paymentReportStats.capturedCount} verified payment(s)
              </p>
            </div>
            <div className="border border-zinc-200 rounded-xl p-4 bg-white">
              <p className="text-xs font-medium text-zinc-500">Total Refunded</p>
              <p className="mt-1 font-display text-2xl font-bold text-amber-700 tabular-nums">
                {formatINR(paymentReportStats.totalRefunded)}
              </p>
              <p className="text-[11px] text-zinc-500 mt-0.5">Full &amp; partial gateway refunds</p>
            </div>
            <div className="border border-zinc-200 rounded-xl p-4 bg-white">
              <p className="text-xs font-medium text-zinc-500">Pending / Failed Online</p>
              <p className="mt-1 font-display text-2xl font-bold text-zinc-950 tabular-nums">
                {paymentReportStats.pendingOrFailedCount}
              </p>
              <p className="text-[11px] text-zinc-500 mt-0.5">Unfinished or declined attempts</p>
            </div>
            <div className="border border-zinc-200 rounded-xl p-4 bg-white">
              <p className="text-xs font-medium text-zinc-500">Method Breakdown</p>
              <div className="mt-1.5 space-y-0.5 text-[11px] text-zinc-700 tabular-nums">
                <p>UPI: <strong>{formatINR(paymentReportStats.byMethod.UPI)}</strong></p>
                <p>Cards: <strong>{formatINR(paymentReportStats.byMethod.CARD)}</strong></p>
                <p>NetBank: <strong>{formatINR(paymentReportStats.byMethod.NETBANKING)}</strong> · COD: <strong>{formatINR(paymentReportStats.byMethod.COD)}</strong></p>
              </div>
            </div>
          </div>

          {/* Gateway Config & Method Toggles Form */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setPaySaveBusy(true);
              setPaySaveMsg(null);
              try {
                const res = await updatePaymentSettings({
                  activeGateway: payActiveGateway,
                  gatewayMode: payGatewayMode,
                  methods: payMethodsDraft,
                  razorpayKeyId: payRzpKeyId,
                  razorpayKeySecret: payRzpSecret || undefined,
                  razorpayWebhookSecret: payRzpWebhookSecret || undefined,
                  cashfreeAppId: payCfAppId,
                  cashfreeSecretKey: payCfSecret || undefined,
                });
                if (!res.ok) {
                  setPaySaveMsg({ ok: false, text: res.error || 'Could not save payment settings.' });
                } else {
                  setPayRzpSecret('');
                  setPayRzpWebhookSecret('');
                  setPayCfSecret('');
                  setPaySaveMsg({
                    ok: true,
                    text: 'Payment methods & encrypted gateway credentials saved securely on the backend.',
                  });
                }
              } finally {
                setPaySaveBusy(false);
              }
            }}
            className="border border-zinc-200 rounded-2xl p-5 sm:p-6 bg-white space-y-6"
          >
            {/* Method Toggles */}
            <div className="space-y-3">
              <h3 className="font-display text-base font-bold text-zinc-950">
                Enable / Disable Checkout Payment Methods
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {(
                  [
                    { key: 'upi', label: 'UPI Payment (Master Toggle)' },
                    { key: 'gpay', label: 'Google Pay (UPI)' },
                    { key: 'phonepe', label: 'PhonePe (UPI)' },
                    { key: 'paytm', label: 'Paytm (UPI)' },
                    { key: 'otherUpi', label: 'Other UPI Apps / ID / QR' },
                    { key: 'card', label: 'Debit Card & Credit Card' },
                    { key: 'netbanking', label: 'Net Banking' },
                    { key: 'cod', label: 'Cash on Delivery (COD)' },
                    { key: 'manualUpiQr', label: 'Manual Store QR + UTR Fallback' },
                  ] as { key: keyof PaymentMethodsConfig; label: string }[]
                ).map((item) => (
                  <label
                    key={item.key}
                    className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer text-xs font-medium ${
                      payMethodsDraft[item.key]
                        ? 'border-blue-200 bg-[#EFF6FF] text-zinc-950'
                        : 'border-zinc-200 bg-stone-50 text-zinc-500'
                    }`}
                  >
                    <span>{item.label}</span>
                    <input
                      type="checkbox"
                      checked={payMethodsDraft[item.key]}
                      onChange={(e) =>
                        setPayMethodsDraft((prev) => ({
                          ...prev,
                          [item.key]: e.target.checked,
                        }))
                      }
                      className="accent-[#2874F0]"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Active Gateway & Mode */}
            <div className="pt-4 border-t border-zinc-100 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Active Indian Payment Gateway
                </label>
                <select
                  value={payActiveGateway}
                  onChange={(e) => setPayActiveGateway(e.target.value as PaymentGatewayProvider)}
                  className="w-full min-h-[42px] px-3 text-sm font-medium border border-zinc-300 rounded-lg bg-white"
                >
                  <option value="razorpay">Razorpay (UPI Intent, GPay, PhonePe, Paytm, Cards, NetBanking)</option>
                  <option value="cashfree">Cashfree Payment Gateway (UPI, Cards, NetBanking)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Gateway Environment Mode
                </label>
                <select
                  value={payGatewayMode}
                  onChange={(e) => setPayGatewayMode(e.target.value as 'test' | 'live')}
                  className="w-full min-h-[42px] px-3 text-sm font-medium border border-zinc-300 rounded-lg bg-white"
                >
                  <option value="test">Test / Sandbox Mode (Recommended while testing)</option>
                  <option value="live">Live / Production Mode (Real INR charges)</option>
                </select>
              </div>
            </div>

            {/* Razorpay Credentials */}
            <div className="pt-4 border-t border-zinc-100 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-zinc-950">
                    Razorpay API Credentials
                  </h3>
                  <p className="text-[11px] text-zinc-500">
                    Secrets are stored server-side only and never sent to customer browsers.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-1 rounded-md border ${
                      paymentSettings.razorpayConfigured
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                  >
                    {paymentSettings.razorpayConfigured ? 'Configured' : 'Keys Missing'}
                    {paymentSettings.configSource.razorpayEnv ? ' (Env Override)' : ''}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await clearGatewaySecrets('razorpay');
                      setPayRzpKeyId('');
                      setPayRzpSecret('');
                      setPayRzpWebhookSecret('');
                    }}
                    className="text-[11px] font-medium text-red-600 underline cursor-pointer"
                  >
                    Clear Stored Keys
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Razorpay Key ID
                  </label>
                  <input
                    type="text"
                    value={payRzpKeyId}
                    onChange={(e) => setPayRzpKeyId(e.target.value.trim())}
                    placeholder="rzp_test_xxxxxxxxxxxx"
                    className="w-full min-h-[40px] px-3 text-xs font-mono border border-zinc-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Razorpay Key Secret
                  </label>
                  <input
                    type="password"
                    value={payRzpSecret}
                    onChange={(e) => setPayRzpSecret(e.target.value.trim())}
                    placeholder={
                      paymentSettings.razorpaySecretHint
                        ? `Saved (${paymentSettings.razorpaySecretHint}) — enter to replace`
                        : 'Enter Razorpay Key Secret'
                    }
                    className="w-full min-h-[40px] px-3 text-xs font-mono border border-zinc-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Razorpay Webhook Secret
                  </label>
                  <input
                    type="password"
                    value={payRzpWebhookSecret}
                    onChange={(e) => setPayRzpWebhookSecret(e.target.value.trim())}
                    placeholder={
                      paymentSettings.razorpayWebhookHint
                        ? `Saved (${paymentSettings.razorpayWebhookHint}) — enter to replace`
                        : 'Optional webhook signing secret'
                    }
                    className="w-full min-h-[40px] px-3 text-xs font-mono border border-zinc-300 rounded-lg"
                  />
                </div>
              </div>
            </div>

            {/* Cashfree Credentials */}
            <div className="pt-4 border-t border-zinc-100 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-zinc-950">
                    Cashfree Payment Gateway Credentials
                  </h3>
                  <p className="text-[11px] text-zinc-500">
                    Used when Cashfree is selected as active gateway.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-1 rounded-md border ${
                      paymentSettings.cashfreeConfigured
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                  >
                    {paymentSettings.cashfreeConfigured ? 'Configured' : 'Keys Missing'}
                    {paymentSettings.configSource.cashfreeEnv ? ' (Env Override)' : ''}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await clearGatewaySecrets('cashfree');
                      setPayCfAppId('');
                      setPayCfSecret('');
                    }}
                    className="text-[11px] font-medium text-red-600 underline cursor-pointer"
                  >
                    Clear Stored Keys
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Cashfree App ID
                  </label>
                  <input
                    type="text"
                    value={payCfAppId}
                    onChange={(e) => setPayCfAppId(e.target.value.trim())}
                    placeholder="Cashfree x-client-id"
                    className="w-full min-h-[40px] px-3 text-xs font-mono border border-zinc-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Cashfree Secret Key
                  </label>
                  <input
                    type="password"
                    value={payCfSecret}
                    onChange={(e) => setPayCfSecret(e.target.value.trim())}
                    placeholder={
                      paymentSettings.cashfreeSecretHint
                        ? `Saved (${paymentSettings.cashfreeSecretHint}) — enter to replace`
                        : 'Enter Cashfree Secret Key'
                    }
                    className="w-full min-h-[40px] px-3 text-xs font-mono border border-zinc-300 rounded-lg"
                  />
                </div>
              </div>
            </div>

            {/* Webhook Endpoints */}
            <div className="rounded-xl bg-stone-50 border border-zinc-200 p-4 space-y-2 text-xs">
              <p className="font-semibold text-zinc-800">
                Gateway Webhook URLs (Register in Razorpay / Cashfree Dashboard)
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {(
                  [
                    { id: 'razorpay', path: '/api/webhooks/razorpay', label: 'Razorpay Webhook' },
                    { id: 'cashfree', path: '/api/webhooks/cashfree', label: 'Cashfree Webhook' },
                  ] as const
                ).map((wh) => {
                  const fullUrl =
                    typeof window !== 'undefined' ? `${window.location.origin}${wh.path}` : wh.path;
                  return (
                    <div
                      key={wh.id}
                      className="flex items-center justify-between gap-2 bg-white border border-zinc-200 rounded-lg px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
                          {wh.label}
                        </p>
                        <p className="font-mono text-[11px] text-zinc-900 truncate">{fullUrl}</p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(fullUrl);
                            setCopiedWebhook(wh.id);
                            setTimeout(() => setCopiedWebhook(null), 1800);
                          } catch {
                            // Ignore
                          }
                        }}
                        className="px-2.5 py-1 rounded border border-zinc-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Copy className="w-3 h-3" />
                        <span>{copiedWebhook === wh.id ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {paySaveMsg && (
              <p
                className={`text-xs p-3 rounded-lg border ${
                  paySaveMsg.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {paySaveMsg.text}
              </p>
            )}

            <button
              type="submit"
              disabled={paySaveBusy}
              className="min-h-[44px] px-6 rounded-xl bg-[#2874F0] text-white text-sm font-semibold hover:bg-[#1E5FCC] disabled:opacity-50 cursor-pointer"
            >
              {paySaveBusy ? 'Saving...' : 'Save Payment Gateway Settings'}
            </button>
          </form>

          {/* Payment Transactions & Refunds */}
          <div className="border border-zinc-200 rounded-2xl p-5 sm:p-6 bg-white space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-zinc-950">
                  Payment Transactions &amp; Refunds ({paymentTransactions.length})
                </h3>
                <p className="text-xs text-zinc-500">
                  Every checkout payment attempt, gateway reference ID, linked Order ID, and refund action.
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={txSearchQuery}
                  onChange={(e) => setTxSearchQuery(e.target.value)}
                  placeholder="Search TXN, Gateway ID, Order ID..."
                  className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-xs font-mono border border-zinc-300 rounded-lg"
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(['ALL', 'captured', 'pending', 'failed', 'cancelled', 'partially_refunded', 'refunded'] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setTxStatusFilter(st)}
                    className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold capitalize whitespace-nowrap cursor-pointer ${
                      txStatusFilter === st
                        ? 'bg-zinc-950 text-white'
                        : 'bg-stone-100 text-zinc-700 hover:bg-zinc-200'
                    }`}
                  >
                    {st.replace('_', ' ')}
                  </button>
                )
              )}
            </div>

            {refundMsg && (
              <p
                className={`text-xs p-3 rounded-lg border ${
                  refundMsg.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {refundMsg.text}
              </p>
            )}

            {paymentTransactions.length === 0 ? (
              <div className="p-8 text-center rounded-xl bg-stone-50 border border-zinc-200 text-xs text-zinc-500">
                No payment transactions recorded yet.
              </div>
            ) : (
              <div className="space-y-3">
                {paymentTransactions
                  .filter((tx) => txStatusFilter === 'ALL' || tx.status === txStatusFilter)
                  .filter((tx) => {
                    const q = txSearchQuery.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      tx.id.toLowerCase().includes(q) ||
                      (tx.orderId || '').toLowerCase().includes(q) ||
                      (tx.gatewayPaymentId || '').toLowerCase().includes(q) ||
                      (tx.gatewayOrderId || '').toLowerCase().includes(q) ||
                      (tx.customerName || '').toLowerCase().includes(q) ||
                      (tx.customerPhone || '').includes(q)
                    );
                  })
                  .map((tx) => {
                    const linkedOrder = tx.orderId
                      ? orders.find((o) => o.id === tx.orderId)
                      : undefined;
                    const maxRefundable = Math.max(0, tx.amount - (tx.refundAmount || 0));
                    const canRefund =
                      (tx.gateway === 'razorpay' || tx.gateway === 'cashfree') &&
                      (tx.status === 'captured' || tx.status === 'partially_refunded') &&
                      maxRefundable > 0;
                    const isRefundingThis = refundTxId === tx.id;

                    return (
                      <div
                        key={tx.id}
                        className="p-4 rounded-xl border border-zinc-200 bg-stone-50/50 space-y-2.5 text-xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-bold text-zinc-950">{tx.id}</span>
                              {tx.orderId && (
                                <span className="font-mono text-[11px] bg-white border border-zinc-200 px-2 py-0.5 rounded text-zinc-800">
                                  Order: {tx.orderId}
                                </span>
                              )}
                              <span
                                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                                  tx.status === 'captured'
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                    : tx.status === 'refunded' || tx.status === 'partially_refunded'
                                      ? 'bg-amber-50 border-amber-200 text-amber-800'
                                      : tx.status === 'failed' || tx.status === 'cancelled'
                                        ? 'bg-red-50 border-red-200 text-red-800'
                                        : 'bg-blue-50 border-blue-200 text-blue-800'
                                }`}
                              >
                                {tx.status.replace('_', ' ')}
                              </span>
                            </div>
                            <p className="text-zinc-600 mt-1">
                              {tx.customerName || 'Customer'}
                              {tx.customerPhone ? ` (+91 ${tx.customerPhone})` : ''} ·{' '}
                              <strong>{tx.subMethod || tx.method}</strong> via{' '}
                              <span className="capitalize">{tx.gateway}</span> ·{' '}
                              {formatDateIN(tx.createdAt)}
                            </p>
                            {(tx.gatewayPaymentId || tx.gatewayOrderId || tx.upiVpa) && (
                              <p className="font-mono text-[11px] text-zinc-600 mt-0.5">
                                {tx.gatewayPaymentId ? `PayID: ${tx.gatewayPaymentId} ` : ''}
                                {tx.gatewayOrderId ? `· GW Order: ${tx.gatewayOrderId} ` : ''}
                                {tx.upiVpa ? `· VPA: ${tx.upiVpa}` : ''}
                              </p>
                            )}
                            {tx.failureReason && (
                              <p className="text-red-700 mt-0.5">Note: {tx.failureReason}</p>
                            )}
                            {(tx.refundAmount ?? 0) > 0 && (
                              <p className="text-amber-800 font-semibold mt-0.5">
                                Refunded: {formatINR(tx.refundAmount!)} ({tx.refundStatus || 'processed'}
                                {tx.refundId ? ` · ${tx.refundId}` : ''})
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="font-display text-base font-bold text-zinc-950 tabular-nums">
                              {formatINR(tx.amount)}
                            </span>
                            {linkedOrder && (
                              <button
                                type="button"
                                onClick={() => downloadOrderReceipt(linkedOrder, storeSettings, tx)}
                                className="min-h-[34px] px-2.5 rounded-lg border border-zinc-300 bg-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Download className="w-3 h-3" />
                                <span>Receipt</span>
                              </button>
                            )}
                            {canRefund && !isRefundingThis && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRefundTxId(tx.id);
                                  setRefundAmountDraft(String(maxRefundable));
                                  setRefundReasonDraft('');
                                  setRefundMsg(null);
                                }}
                                className="min-h-[34px] px-3 rounded-lg bg-amber-700 text-white text-[11px] font-semibold hover:bg-amber-800 cursor-pointer"
                              >
                                Refund
                              </button>
                            )}
                          </div>
                        </div>

                        {isRefundingThis && (
                          <div className="pt-2.5 border-t border-zinc-200 flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                            <input
                              type="number"
                              min={1}
                              max={maxRefundable}
                              value={refundAmountDraft}
                              onChange={(e) => setRefundAmountDraft(e.target.value)}
                              placeholder={`Amount (max ₹${maxRefundable})`}
                              className="sm:w-36 min-h-[36px] px-3 py-1 bg-white border border-zinc-300 rounded-lg font-mono"
                            />
                            <input
                              type="text"
                              value={refundReasonDraft}
                              onChange={(e) => setRefundReasonDraft(e.target.value)}
                              placeholder="Refund reason (e.g. Order cancelled / item returned)"
                              className="flex-1 min-h-[36px] px-3 py-1 bg-white border border-zinc-300 rounded-lg"
                            />
                            <button
                              type="button"
                              disabled={refundBusy}
                              onClick={async () => {
                                setRefundBusy(true);
                                setRefundMsg(null);
                                try {
                                  const amt = Number(refundAmountDraft || maxRefundable);
                                  const res = await processPaymentRefund(tx.id, {
                                    amount: amt,
                                    reason: refundReasonDraft || undefined,
                                  });
                                  if (res.ok) {
                                    setRefundTxId(null);
                                    setRefundMsg({
                                      ok: true,
                                      text: `Refund of ${formatINR(amt)} initiated via ${tx.gateway}.`,
                                    });
                                  } else {
                                    setRefundMsg({
                                      ok: false,
                                      text: res.error || 'Refund request failed.',
                                    });
                                  }
                                } finally {
                                  setRefundBusy(false);
                                }
                              }}
                              className="min-h-[36px] px-4 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                            >
                              {refundBusy ? 'Processing...' : 'Confirm Gateway Refund'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setRefundTxId(null)}
                              className="min-h-[36px] px-3 rounded-lg border border-zinc-300 bg-white font-medium cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: UPI PAYMENT */}
      {activeTab === 'upi' && (
        <div className="max-w-2xl space-y-5">
          <h2 className="font-display text-xl font-bold text-zinc-950">
            UPI QR &amp; Merchant Settings
          </h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setUpiError(null);
              setUpiSavedMsg(null);
              const res = await updateUpiSettings({
                qrImageUrl: upiQrDraft,
                upiId: upiIdDraft,
                merchantName: merchantNameDraft,
              });
              if (!res.ok) {
                setUpiError(res.error || 'Could not save UPI settings.');
                return;
              }
              setUpiSavedMsg('UPI payment settings saved.');
            }}
            className="border border-zinc-200 rounded-2xl p-5 sm:p-6 bg-white space-y-5"
          >
            <div className="flex flex-col sm:flex-row gap-5 items-center">
              <div className="w-44 h-44 bg-stone-50 border border-zinc-200 rounded-xl p-2 flex items-center justify-center shrink-0">
                {isSafeImageSource(upiQrDraft) ? (
                  <img
                    src={upiQrDraft}
                    alt="Active Nimo UPI QR"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <span className="text-xs text-zinc-500">No QR</span>
                )}
              </div>

              <div className="space-y-3 flex-1 w-full">
                <div className="flex flex-wrap gap-2">
                  <label className="min-h-[44px] px-4 py-2 rounded-lg bg-zinc-950 text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
                    <ImagePlus className="w-4 h-4" />
                    <span>{uploadingQr ? 'Uploading...' : 'Upload New QR Image'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingQr}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        setUploadingQr(true);
                        const res = await uploadAdminMediaFile(file, { maxWidth: 720 });
                        setUploadingQr(false);
                        if (!res.ok || !res.url) {
                          setUpiError(res.error || 'Failed to upload QR.');
                          return;
                        }
                        setUpiQrDraft(res.url);
                      }}
                      className="sr-only"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setUpiQrDraft(DEFAULT_UPI_SETTINGS.qrImageUrl)}
                    className="min-h-[44px] px-3.5 rounded-lg border border-zinc-200 text-xs font-medium cursor-pointer"
                  >
                    Restore Default QR
                  </button>
                </div>

                <input
                  type="text"
                  value={merchantNameDraft}
                  onChange={(e) => setMerchantNameDraft(e.target.value)}
                  placeholder="Merchant Name"
                  className="w-full min-h-[44px] px-3.5 text-sm border border-zinc-300 rounded-lg"
                />
                <input
                  type="text"
                  value={upiIdDraft}
                  onChange={(e) => setUpiIdDraft(e.target.value)}
                  placeholder="Merchant UPI ID (e.g. yourname@ybl)"
                  className="w-full min-h-[44px] px-3.5 text-sm font-mono border border-zinc-300 rounded-lg"
                />
              </div>
            </div>

            {upiError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                {upiError}
              </p>
            )}
            {upiSavedMsg && (
              <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                {upiSavedMsg}
              </p>
            )}

            <button
              type="submit"
              className="min-h-[44px] px-6 rounded-xl bg-zinc-950 text-white text-sm font-semibold cursor-pointer"
            >
              Save UPI Settings
            </button>
          </form>
        </div>
      )}

      {/* TAB: STOREFRONT & APP LOGO SETTINGS */}
      {activeTab === 'store' && (
        <div className="max-w-3xl space-y-5">
          <div>
            <h2 className="font-display text-xl font-bold text-zinc-950">
              Storefront Brand Logo, Banner &amp; Contact Settings
            </h2>
            <p className="text-xs sm:text-sm text-zinc-500 mt-1">
              Upload your custom NIMO app logo (PNG, JPG, WEBP, SVG) and configure homepage banners and Goalpara contact details.
            </p>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setStoreError(null);
              setStoreSavedMsg(null);
              const res = await updateStoreSettings({
                appLogoUrl: appLogoDraft,
                heroKicker: heroKickerDraft,
                heroHeadline: heroHeadlineDraft,
                heroSubtitle: heroSubtitleDraft,
                heroImageUrl: heroImageDraft,
                whatsappNumber: whatsappDraft,
                supportEmail: supportEmailDraft,
                storeLocation: storeLocationDraft,
                deliveryCharge: Number(deliveryChargeDraft || 0),
                freeDeliveryThreshold: Number(freeThresholdDraft || 0),
              });
              if (!res.ok) {
                setStoreError(res.error || 'Could not save storefront settings.');
                return;
              }
              setStoreSavedMsg('Storefront logo, banner, delivery charge, and contact settings updated.');
            }}
            className="border border-zinc-200 rounded-2xl p-5 sm:p-6 bg-white space-y-5"
          >
            {/* App Logo Upload */}
            <div className="rounded-xl border border-zinc-200 bg-stone-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                  Header App Logo
                </p>
                <div className="inline-flex items-center px-3 py-2 rounded-lg bg-[#2874F0]">
                  {appLogoDraft && isSafeImageSource(appLogoDraft) ? (
                    <img
                      src={appLogoDraft}
                      alt="App logo preview"
                      className="h-8 max-w-[160px] object-contain"
                    />
                  ) : (
                    <NimoLogo tone="light" />
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <label className="min-h-[42px] px-4 py-2 rounded-lg bg-[#2874F0] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer">
                  <ImagePlus className="w-4 h-4" />
                  <span>{uploadingLogo ? 'Uploading Logo...' : 'Upload App Logo'}</span>
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml"
                    disabled={uploadingLogo}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setStoreError(null);
                      setUploadingLogo(true);
                      const res = await uploadAdminMediaFile(file, { maxWidth: 512 });
                      setUploadingLogo(false);
                      if (!res.ok || !res.url) {
                        setStoreError(res.error || 'Could not upload app logo.');
                        return;
                      }
                      setAppLogoDraft(res.url);
                      setStoreSavedMsg(null);
                    }}
                    className="sr-only"
                  />
                </label>
                {appLogoDraft && (
                  <button
                    type="button"
                    onClick={() => setAppLogoDraft('')}
                    className="min-h-[42px] px-3.5 rounded-lg border border-zinc-300 bg-white text-xs font-medium cursor-pointer"
                  >
                    Reset Default Text Logo
                  </button>
                )}
              </div>
            </div>

            {/* Hero Banner */}
            <div className="flex flex-col sm:flex-row gap-5 items-start">
              <div className="w-full sm:w-56 aspect-[16/9] rounded-xl overflow-hidden bg-stone-100 border border-zinc-200 shrink-0">
                {isSafeImageSource(heroImageDraft) ? (
                  <img
                    src={heroImageDraft}
                    alt="Hero banner preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-zinc-500">
                    No banner
                  </div>
                )}
              </div>

              <div className="flex-1 space-y-3 w-full">
                <div className="flex flex-wrap gap-2">
                  <label className="min-h-[44px] px-4 py-2 rounded-lg bg-zinc-950 text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
                    <ImagePlus className="w-4 h-4" />
                    <span>{uploadingHeroImage ? 'Uploading...' : 'Upload Hero Banner'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingHeroImage}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        setUploadingHeroImage(true);
                        const res = await uploadAdminMediaFile(file, { maxWidth: 1280 });
                        setUploadingHeroImage(false);
                        if (!res.ok || !res.url) {
                          setStoreError(res.error || 'Banner upload failed.');
                          return;
                        }
                        setHeroImageDraft(res.url);
                      }}
                      className="sr-only"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setHeroImageDraft(HERO_BANNER_IMAGE)}
                    className="min-h-[44px] px-3.5 rounded-lg border border-zinc-200 text-xs font-medium cursor-pointer"
                  >
                    Restore Default Banner
                  </button>
                </div>
                <input
                  type="text"
                  value={heroKickerDraft}
                  onChange={(e) => setHeroKickerDraft(e.target.value)}
                  placeholder="Hero Kicker Label"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Hero Headline *
              </label>
              <input
                type="text"
                required
                value={heroHeadlineDraft}
                onChange={(e) => setHeroHeadlineDraft(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Hero Subtitle
              </label>
              <textarea
                rows={2}
                value={heroSubtitleDraft}
                onChange={(e) => setHeroSubtitleDraft(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-zinc-100">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Customer Care WhatsApp (10-digit) *
                </label>
                <input
                  type="tel"
                  required
                  maxLength={10}
                  value={whatsappDraft}
                  onChange={(e) =>
                    setWhatsappDraft(e.target.value.replace(/[^\d]/g, '').slice(0, 10))
                  }
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Support Email
                </label>
                <input
                  type="email"
                  value={supportEmailDraft}
                  onChange={(e) => setSupportEmailDraft(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Store Location *
              </label>
              <input
                type="text"
                required
                value={storeLocationDraft}
                onChange={(e) => setStoreLocationDraft(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
              />
            </div>

            {storeError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                {storeError}
              </p>
            )}
            {storeSavedMsg && (
              <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                {storeSavedMsg}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setAppLogoDraft('');
                  setHeroKickerDraft(DEFAULT_STORE_SETTINGS.heroKicker);
                  setHeroHeadlineDraft(DEFAULT_STORE_SETTINGS.heroHeadline);
                  setHeroSubtitleDraft(DEFAULT_STORE_SETTINGS.heroSubtitle);
                  setHeroImageDraft(DEFAULT_STORE_SETTINGS.heroImageUrl);
                  setWhatsappDraft(DEFAULT_STORE_SETTINGS.whatsappNumber);
                  setSupportEmailDraft(DEFAULT_STORE_SETTINGS.supportEmail);
                  setStoreLocationDraft(DEFAULT_STORE_SETTINGS.storeLocation);
                }}
                className="min-h-[44px] px-4 rounded-xl border border-zinc-200 text-xs font-medium cursor-pointer"
              >
                Reset Draft to Defaults
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-6 rounded-xl bg-zinc-950 text-white text-sm font-semibold cursor-pointer"
              >
                Save Storefront Settings
              </button>
            </div>
          </form>

          {/* Admin Credentials & Security */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setCredMsg(null);
              setSavingCreds(true);
              try {
                const res = await updateAdminCredentials({
                  currentPassword: credCurrentPassword,
                  username: credUsernameDraft,
                  email: credEmailDraft,
                  newPassword: credNewPassword || undefined,
                });
                if (res.ok) {
                  setCredCurrentPassword('');
                  setCredNewPassword('');
                  setCredMsg({
                    ok: true,
                    text: 'Admin login credentials updated and saved securely.',
                  });
                } else {
                  setCredMsg({
                    ok: false,
                    text: res.error || 'Could not update Admin credentials.',
                  });
                }
              } finally {
                setSavingCreds(false);
              }
            }}
            className="border border-zinc-200 rounded-2xl p-6 bg-white space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4 text-[#2874F0]" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-zinc-950">
                  Admin Account &amp; Password Security
                </h3>
                <p className="text-xs text-zinc-500">
                  Update your Admin login username, email address, or password.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Admin Username
                </label>
                <input
                  type="text"
                  minLength={3}
                  maxLength={32}
                  pattern="[A-Za-z0-9._-]+"
                  value={credUsernameDraft}
                  onChange={(e) => setCredUsernameDraft(e.target.value)}
                  placeholder="nimo_admin"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Admin Email *
                </label>
                <input
                  type="email"
                  required
                  value={credEmailDraft}
                  onChange={(e) => setCredEmailDraft(e.target.value)}
                  placeholder="admin@nimofashion.in"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Current Password *
                </label>
                <input
                  type="password"
                  required
                  value={credCurrentPassword}
                  onChange={(e) => setCredCurrentPassword(e.target.value)}
                  placeholder="Verify current password"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  New Password (optional, min 8 chars)
                </label>
                <input
                  type="password"
                  minLength={8}
                  value={credNewPassword}
                  onChange={(e) => setCredNewPassword(e.target.value)}
                  placeholder="Leave blank to keep current password"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                />
              </div>
            </div>

            {credMsg && (
              <p
                className={`text-xs px-3 py-2.5 rounded-lg border ${
                  credMsg.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {credMsg.text}
              </p>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingCreds}
                className="min-h-[42px] px-5 rounded-xl bg-[#2874F0] text-white text-xs sm:text-sm font-semibold hover:bg-[#1E5FCC] disabled:opacity-50 cursor-pointer"
              >
                {savingCreds ? 'Updating...' : 'Update Admin Credentials'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
