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

export type PaymentMethod = 'COD' | 'UPI';
export type PaymentStatus =
  | 'Pay on Delivery'
  | 'Pending Verification'
  | 'Verified & Paid'
  | 'Payment Not Received';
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

export interface Order {
  id: string;
  customerId: string | null;
  customerEmail?: string;
  items: CartItem[];
  subtotal: number;
  memberCardId?: string;
  memberCardDiscountAmount?: number;
  bonusUsedAmount?: number;
  discountAmount?: number;
  shippingFee: number;
  total: number;
  referralRewardCredited?: boolean;
  referralRecordId?: string;
  address: ShippingAddress;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  upiTransactionId?: string;
  trackingCourier?: string;
  trackingNumber?: string;
  videoUrl?: string;
  uploadedVideoName?: string;
  status: OrderStatus;
  assignedDeliveryBoyId?: string;
  assignedDeliveryBoyCode?: string;
  assignedDeliveryBoyName?: string;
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

export interface UpiSettings {
  qrImageUrl: string;
  upiId: string;
  merchantName: string;
}

export interface LiveSellConfig {
  active: boolean;
  title: string;
  description: string;
  liveStreamUrl: string;
  uploadedVideoName?: string;
  productIds: string[];
  updatedAt: string;
}

export interface StoreSettings {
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
  aadhaarHash: string;
  aadhaarSalt: string;
  drivingLicenceMasked?: string;
  approvalStatus: DeliveryBoyApprovalStatus;
  isActive: boolean;
  perDeliveryFee: number;
  createdAt: string;
  updatedAt: string;
}

export interface StoredUserAccount {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  passwordHash: string;
  salt: string;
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

export type PublicUser = Omit<StoredUserAccount, 'passwordHash' | 'salt'>;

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
  | 'live'
  | 'card'
  | 'refer'
  | 'product'
  | 'cart'
  | 'checkout'
  | 'orders'
  | 'delivery'
  | 'support'
  | 'account'
  | 'admin';
