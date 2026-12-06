export interface ProductColor {
  name: string;
  hex: string;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  compareAtPrice?: number;
  description: string;
  fabricCare: string;
  imageUrl: string;
  galleryImages?: string[];
  sizes: string[];
  colors: ProductColor[];
  stock: number;
  featured: boolean;
  isNewArrival: boolean;
  createdAt: string;
}

export interface ProductReview {
  id: string;
  productId: string;
  authorName: string;
  rating: number;
  comment: string;
  verifiedPurchase: boolean;
  createdAt: string;
}

export interface CartItem {
  id: string;
  productId: string;
  name: string;
  category: string;
  price: number;
  imageUrl: string;
  size: string;
  colorName: string;
  colorHex: string;
  quantity: number;
}

export interface ShippingAddress {
  fullName: string;
  mobile: string;
  addressLine: string;
  state: string;
  district: string;
  pinCode: string;
}

export type PaymentMethod = 'COD' | 'UPI' | 'CARD' | 'NETBANKING';
export type UpiAppChoice = 'gpay' | 'phonepe' | 'paytm' | 'other';
export type PaymentGatewayProvider = 'razorpay' | 'cashfree';
export type PaymentStatus =
  | 'Pay on Delivery'
  | 'Pending Verification'
  | 'Verified & Paid'
  | 'Payment Not Received'
  | 'Refunded'
  | 'Partially Refunded'
  | 'Failed';
export type OrderStatus =
  | 'Confirmed'
  | 'Packed'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled';

export type DeliveryBoyApprovalStatus = 'Pending Approval' | 'Approved' | 'Rejected';
export type DeliveryAssignmentStatus =
  | 'Assigned'
  | 'Accepted'
  | 'Picked Up'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Failed'
  | 'Rejected';

export type PaymentTransactionStatus =
  | 'created'
  | 'pending'
  | 'captured'
  | 'failed'
  | 'cancelled'
  | 'refunded'
  | 'partially_refunded';

export interface PaymentMethodsConfig {
  upi: boolean;
  gpay: boolean;
  phonepe: boolean;
  paytm: boolean;
  otherUpi: boolean;
  card: boolean;
  netbanking: boolean;
  cod: boolean;
  manualUpiQr: boolean;
}

export interface PaymentSettingsPublic {
  activeGateway: PaymentGatewayProvider;
  gatewayMode: 'test' | 'live';
  razorpayKeyId: string;
  razorpayConfigured: boolean;
  razorpayWebhookConfigured: boolean;
  cashfreeAppId: string;
  cashfreeConfigured: boolean;
  cashfreeWebhookConfigured: boolean;
  methods: PaymentMethodsConfig;
  configSource: {
    razorpayEnv: boolean;
    cashfreeEnv: boolean;
  };
  razorpaySecretHint?: string;
  razorpayWebhookHint?: string;
  cashfreeSecretHint?: string;
}

export interface PaymentTransaction {
  id: string;
  checkoutIntentId: string;
  orderId?: string;
  customerId: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  gateway: PaymentGatewayProvider | 'manual_upi' | 'cod';
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  method: PaymentMethod;
  subMethod?: string;
  upiVpa?: string;
  amount: number;
  currency: string;
  status: PaymentTransactionStatus;
  failureReason?: string;
  refundId?: string;
  refundAmount?: number;
  refundStatus?: 'pending' | 'processed' | 'failed';
  receiptNumber?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Order {
  id: string;
  customerId: string | null;
  customerEmail?: string;
  items: CartItem[];
  subtotal: number;
  memberCardId?: string;
  memberCardDiscountAmount?: number;
  couponCode?: string;
  couponDiscountAmount?: number;
  offerTitle?: string;
  offerDiscountAmount?: number;
  bonusUsedAmount?: number;
  discountAmount?: number;
  shippingFee: number;
  total: number;
  referralRewardCredited?: boolean;
  referralRecordId?: string;
  address: ShippingAddress;
  paymentMethod: PaymentMethod;
  paymentSubMethod?: string;
  paymentGateway?: PaymentGatewayProvider | 'manual_upi' | 'cod';
  paymentStatus: PaymentStatus;
  paymentTransactionId?: string;
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  paymentReceiptNumber?: string;
  paidAt?: string;
  refundStatus?: 'none' | 'pending' | 'processed' | 'failed';
  refundAmount?: number;
  refundId?: string;
  refundedAt?: string;
  upiTransactionId?: string;
  trackingCourier?: string;
  trackingNumber?: string;
  estimatedDeliveryDate?: string;
  videoUrl?: string;
  uploadedVideoName?: string;
  status: OrderStatus;
  assignedDeliveryBoyId?: string;
  assignedDeliveryBoyCode?: string;
  assignedDeliveryBoyName?: string;
  assignedDeliveryBoyPhone?: string;
  deliveryStatus?: DeliveryAssignmentStatus;
  deliveryFee?: number;
  deliveryAssignedAt?: string;
  deliveryAcceptedAt?: string;
  deliveryPickedUpAt?: string;
  deliveryCompletedAt?: string;
  deliveryFailureReason?: string;
  deliveryNotificationUnread?: boolean;
  cancelReason?: string;
  cancelledAt?: string;
  cancelledBy?: 'customer' | 'admin';
  createdAt: string;
  updatedAt: string;
}

export type MemberCardStatus = 'Active' | 'Pending Approval' | 'Cancelled';

export interface MemberCard {
  id: string;
  memberId: string;
  customerId: string | null;
  customerName: string;
  mobile: string;
  email?: string;
  addressLine?: string;
  district?: string;
  state?: string;
  pinCode?: string;
  price: number;
  discountPercent: number;
  issueDate: string;
  validDate: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  upiTransactionId?: string;
  status: MemberCardStatus;
  createdAt: string;
  updatedAt: string;
}

export interface MembershipCardConfig {
  cardName: string;
  subtitle: string;
  price: number;
  discountPercent: number;
  validityLabel: string;
  eligibilityNote: string;
  benefits: string[];
}

export type CouponStatus = 'UNUSED' | 'USED' | 'EXPIRED' | 'CANCELLED';

export interface Offer {
  id: string;
  name: string;
  description: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  maxDiscountAmount?: number;
  minOrderAmount: number;
  startsAt: string;
  expiresAt: string;
  eligibleProductIds: string[];
  eligibleMemberCardIds: string[];
  eligibleCustomerIds: string[];
  active: boolean;
  redeemedCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Coupon {
  id: string;
  code: string;
  source: 'lucky_wheel' | 'admin_assigned' | 'offer';
  title: string;
  description?: string;
  discountType: 'percent' | 'fixed' | 'member_card';
  discountValue: number;
  maxDiscountAmount?: number;
  minOrderAmount: number;
  eligibleProductIds: string[];
  assignedUserId?: string | null;
  assignedUserPhone?: string;
  assignedMemberCardId?: string;
  offerId?: string;
  usageLimit: number;
  usedCount: number;
  status: CouponStatus;
  expiresAt: string;
  restoreOnCancel: boolean;
  usedOrderId?: string;
  usedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type LuckyWheelRewardType =
  | 'percent_discount'
  | 'fixed_discount'
  | 'wallet_bonus'
  | 'member_card'
  | 'try_again';

export interface LuckyWheelSlice {
  id: string;
  label: string;
  type: LuckyWheelRewardType;
  value: number;
  probabilityWeight: number;
  color: string;
  enabled: boolean;
}

export interface LuckyWheelSettings {
  enabled: boolean;
  dailySpinLimit: number;
  minOrderAmount: number;
  rewardExpiryDays: number;
  maxDiscountAmount: number;
  slices: LuckyWheelSlice[];
}

export interface LuckyWheelSpinRecord {
  id: string;
  userId: string;
  userName: string;
  sliceId: string;
  rewardLabel: string;
  rewardType: LuckyWheelRewardType;
  rewardValue: number;
  couponCode?: string;
  redeemed: boolean;
  createdAt: string;
}

export interface WheelStatusInfo {
  enabled: boolean;
  dailySpinLimit: number;
  spinsUsedToday: number;
  remainingSpinsToday: number;
  canSpin: boolean;
  secondsUntilNextSpin: number;
  nextSpinAtIso: string | null;
}

export interface ProductReel {
  id: string;
  productId: string;
  videoUrl: string;
  thumbnailUrl?: string;
  caption: string;
  likesCount: number;
  sharesCount: number;
  likedByMe?: boolean;
  active: boolean;
  createdAt: string;
}

export interface UpiSettings {
  qrImageUrl: string;
  upiId: string;
  merchantName: string;
}

export interface StoreSettings {
  appLogoUrl?: string;
  heroKicker: string;
  heroHeadline: string;
  heroSubtitle: string;
  heroImageUrl: string;
  whatsappNumber: string;
  supportEmail: string;
  storeLocation: string;
  deliveryCharge?: number;
  freeDeliveryThreshold?: number;
}

export type UserRole = 'customer' | 'delivery' | 'admin';

export interface DeliveryBoyProfile {
  id: string;
  deliveryBoyId: string;
  fullName: string;
  mobile: string;
  email?: string;
  address: string;
  profilePhotoUrl?: string;
  aadhaarMasked: string;
  aadhaarHash?: string;
  aadhaarSalt?: string;
  drivingLicenceMasked?: string;
  approvalStatus: DeliveryBoyApprovalStatus;
  isActive: boolean;
  perDeliveryFee: number;
  createdAt: string;
  updatedAt: string;
}

export interface PublicUser {
  id: string;
  name: string;
  username?: string;
  email: string;
  phone?: string;
  phoneVerified?: boolean;
  phoneVerifiedAt?: string;
  role: UserRole;
  savedAddress?: ShippingAddress;
  referralCode?: string;
  referredByUserId?: string;
  referredByCode?: string;
  joinedViaReferralAt?: string;
  referralSuspended?: boolean;
  referralSuspensionReason?: string;
  bonusBalance?: number;
  totalBonusEarned?: number;
  createdAt: string;
}

export type ReferralQualifyingTrigger = 'Delivered' | 'Confirmed';

export interface ReferralSettings {
  enabled: boolean;
  referrerBonusAmount: number;
  refereeBonusAmount: number;
  minimumEligibleOrderAmount: number;
  qualifyingTrigger: ReferralQualifyingTrigger;
  requireVerifiedPaymentForReward: boolean;
  minOrderToRedeemBonus: number;
  maxBonusUsagePercentPerOrder: number;
  rewardNote: string;
}

export type ReferralStatus =
  | 'Signed Up'
  | 'Order Placed'
  | 'Reward Credited'
  | 'Reversed'
  | 'Rejected (Fraud)';

export interface ReferralRecord {
  id: string;
  referrerId: string;
  referrerName: string;
  referrerCode: string;
  refereeId: string;
  refereeName: string;
  refereeEmail: string;
  status: ReferralStatus;
  qualifyingOrderId?: string;
  qualifyingOrderAmount?: number;
  qualifyingOrderStatus?: OrderStatus;
  referrerBonusAmount: number;
  refereeBonusAmount: number;
  creditedAt?: string;
  reversedAt?: string;
  reverseReason?: string;
  createdAt: string;
  updatedAt: string;
}

export type BonusTransactionType =
  | 'Referral Reward'
  | 'Welcome Referral Bonus'
  | 'Lucky Wheel Bonus'
  | 'Checkout Redemption'
  | 'Order Cancellation Refund'
  | 'Reward Reversal';

export interface BonusTransaction {
  id: string;
  userId: string;
  userName: string;
  type: BonusTransactionType;
  direction: 'credit' | 'debit';
  amount: number;
  balanceAfter: number;
  orderId?: string;
  referralId?: string;
  note: string;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  name: string;
  contact: string;
  orderId?: string;
  topic: string;
  message: string;
  createdAt: string;
  status: 'Open' | 'Resolved';
}

export type AppView =
  | 'home'
  | 'shop'
  | 'reels'
  | 'wheel'
  | 'wishlist'
  | 'card'
  | 'refer'
  | 'product'
  | 'cart'
  | 'checkout'
  | 'orders'
  | 'delivery'
  | 'support'
  | 'account'
  | 'admin'
  | 'admin-login';
