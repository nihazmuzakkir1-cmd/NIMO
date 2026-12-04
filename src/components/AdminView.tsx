import {
  Ban,
  Check,
  CreditCard,
  Edit3,
  Gift,
  ImagePlus,
  Lock,
  LogOut,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  Truck,
  UserCheck,
  UserX,
  Video,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import {
  DEFAULT_STORE_SETTINGS,
  DEFAULT_UPI_QR_PATH,
  useStore,
} from '../context/StoreContext';
import { HERO_BANNER_IMAGE } from '../data/seedCatalog';
import {
  MemberCard,
  MemberCardStatus,
  OrderStatus,
  PaymentStatus,
  Product,
  ProductColor,
  ReferralQualifyingTrigger,
  ReferralStatus,
} from '../types/store';
import {
  addOneYearIsoDate,
  formatDateIN,
  formatINR,
  getTodayIsoDate,
  isMemberCardCurrentlyValid,
  isSafeExternalUrl,
  isSafeImageSource,
  MEMBER_CARD_PRICE,
  validateUpiTransaction,
} from '../utils/format';
import {
  compressImageFile,
  optimizeAndStoreProductImage,
} from '../utils/imageCompression';
import { deleteVideoFile, saveVideoFile } from '../utils/videoStorage';
import { MemberCardGraphic } from './MemberCardGraphic';
import { ProductMedia } from './ProductMedia';
import { VideoPlayerPanel } from './VideoPlayerPanel';

type AdminTab =
  | 'overview'
  | 'products'
  | 'cards'
  | 'live'
  | 'orders'
  | 'delivery'
  | 'referrals'
  | 'categories'
  | 'upi'
  | 'store';

const CARD_STATUSES: MemberCardStatus[] = [
  'Active',
  'Pending Approval',
  'Cancelled',
];

const PAYMENT_STATUSES: PaymentStatus[] = [
  'Pending Verification',
  'Verified & Paid',
  'Pay on Delivery',
  'Payment Not Received',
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

export function AdminView({ initialTab = 'overview' }: { initialTab?: AdminTab }) {
  const {
    products,
    categories,
    orders,
    tickets,
    currentUser,
    hasAdminAccount,
    isAdmin,
    storageWarning,
    upiSettings,
    liveSell,
    storeSettings,
    memberCards,
    deliveryBoys,
    referralSettings,
    referrals,
    bonusTransactions,
    customerAccounts,
    setupInitialAdmin,
    loginAccount,
    logout,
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
  } = useStore();

  // Auth states
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Dashboard states
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [showProductForm, setShowProductForm] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{
    current: number;
    total: number;
    fileName: string;
  } | null>(null);
  const [newPhotoUrl, setNewPhotoUrl] = useState('');

  // Color picker inputs
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#18181B');

  // Category states
  const [newCategoryName, setNewCategoryName] = useState('');
  const [customCategoryDraft, setCustomCategoryDraft] = useState('');
  const [renamingCategory, setRenamingCategory] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [categoryError, setCategoryError] = useState<string | null>(null);

  // UPI settings states
  const [upiQrDraft, setUpiQrDraft] = useState(upiSettings.qrImageUrl);
  const [upiIdDraft, setUpiIdDraft] = useState(upiSettings.upiId);
  const [merchantNameDraft, setMerchantNameDraft] = useState(upiSettings.merchantName);
  const [upiSavedMsg, setUpiSavedMsg] = useState<string | null>(null);
  const [upiError, setUpiError] = useState<string | null>(null);

  // Admin Transaction Checker states
  const [txnCheckQuery, setTxnCheckQuery] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<'ALL' | PaymentStatus>('ALL');
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = useState<string | null>(null);

  // Live Sell draft states
  const [liveActiveDraft, setLiveActiveDraft] = useState(liveSell.active);
  const [liveTitleDraft, setLiveTitleDraft] = useState(liveSell.title);
  const [liveDescDraft, setLiveDescDraft] = useState(liveSell.description);
  const [liveUrlDraft, setLiveUrlDraft] = useState(liveSell.liveStreamUrl);
  const [liveSavedMsg, setLiveSavedMsg] = useState<string | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveUploadingVideo, setLiveUploadingVideo] = useState(false);
  const [liveProductSearch, setLiveProductSearch] = useState('');

  // Order video draft states
  const [orderVideoInputs, setOrderVideoInputs] = useState<Record<string, string>>({});
  const [orderVideoStatus, setOrderVideoStatus] = useState<{
    orderId: string;
    ok: boolean;
    text: string;
  } | null>(null);
  const [uploadingOrderVideoId, setUploadingOrderVideoId] = useState<string | null>(null);
  const [catalogSearch, setCatalogSearch] = useState('');

  // Storefront Hero & Contact draft states
  const [heroKickerDraft, setHeroKickerDraft] = useState(storeSettings.heroKicker);
  const [heroHeadlineDraft, setHeroHeadlineDraft] = useState(storeSettings.heroHeadline);
  const [heroSubtitleDraft, setHeroSubtitleDraft] = useState(storeSettings.heroSubtitle);
  const [heroImageDraft, setHeroImageDraft] = useState(storeSettings.heroImageUrl);
  const [whatsappDraft, setWhatsappDraft] = useState(storeSettings.whatsappNumber);
  const [supportEmailDraft, setSupportEmailDraft] = useState(storeSettings.supportEmail);
  const [storeLocationDraft, setStoreLocationDraft] = useState(storeSettings.storeLocation);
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
  const [storeSavedMsg, setStoreSavedMsg] = useState<string | null>(null);
  const [storeError, setStoreError] = useState<string | null>(null);
  const [uploadingHeroImage, setUploadingHeroImage] = useState(false);

  // Member Cards Admin states
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [cardCustomerName, setCardCustomerName] = useState('');
  const [cardMobile, setCardMobile] = useState('');
  const [cardMemberId, setCardMemberId] = useState(
    () => `NIMO-CARD-${Math.floor(1000 + Math.random() * 9000)}`
  );
  const [cardIssueDate, setCardIssueDate] = useState(() => getTodayIsoDate());
  const [cardValidDate, setCardValidDate] = useState(() =>
    addOneYearIsoDate(getTodayIsoDate())
  );
  const [cardStatus, setCardStatus] = useState<MemberCardStatus>('Active');
  const [cardPaymentStatus, setCardPaymentStatus] =
    useState<PaymentStatus>('Verified & Paid');
  const [cardSearch, setCardSearch] = useState('');
  const [cardFormMsg, setCardFormMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [confirmDeleteCardId, setConfirmDeleteCardId] = useState<string | null>(null);

  // Delivery Boy Admin states
  const [selectedRiderByOrder, setSelectedRiderByOrder] = useState<Record<string, string>>({});
  const [feeByOrder, setFeeByOrder] = useState<Record<string, string>>({});
  const [assignMsgByOrder, setAssignMsgByOrder] = useState<
    Record<string, { ok: boolean; text: string }>
  >({});
  const [feeDraftByRider, setFeeDraftByRider] = useState<Record<string, string>>({});
  const [deliveryBoyMsg, setDeliveryBoyMsg] = useState<{ ok: boolean; text: string } | null>(
    null
  );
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
  const [refSettingsMsg, setRefSettingsMsg] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const [refFilterStatus, setRefFilterStatus] = useState<'ALL' | ReferralStatus>('ALL');
  const [refSearch, setRefSearch] = useState('');
  const [refCustomerSearch, setRefCustomerSearch] = useState('');
  const [refActionMsg, setRefActionMsg] = useState<{ ok: boolean; text: string } | null>(
    null
  );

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
      fabricCare: isOthers
        ? 'Standard Nimo Quality Care'
        : '100% Cotton · Machine wash cold',
      imageUrl: '',
      galleryImages: [],
      sizesText: isOthers ? 'Free Size' : 'S, M, L, XL',
      colors: [{ name: 'Obsidian', hex: '#18181B' }],
      featured: false,
      isNewArrival: true,
    };
  };

  const [productForm, setProductForm] = useState<ProductFormState>(emptyForm);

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
    const pendingCount = referrals.filter(
      (r) => r.status === 'Signed Up' || r.status === 'Order Placed'
    ).length;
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
    return {
      creditedCount,
      pendingCount,
      totalCreditedAmount,
      totalRedeemedAmount,
    };
  }, [referrals, bonusTransactions]);

  // First-run Admin Setup or Sign In
  if (!isAdmin) {
    return (
      <div className="max-w-md mx-auto px-4 sm:px-6 py-10">
        <div className="border border-zinc-200 rounded-2xl p-6 bg-white space-y-5">
          <div className="flex items-center gap-2.5 text-zinc-950">
            <Lock className="w-5 h-5" />
            <h1 className="font-display text-2xl font-bold">
              {hasAdminAccount ? 'Store Admin Sign In' : 'Set Up Store Admin'}
            </h1>
          </div>

          {currentUser && currentUser.role !== 'admin' ? (
            <div className="space-y-4">
              <p className="text-sm text-zinc-600">
                You are currently signed in as customer <strong>{currentUser.email}</strong>. Sign out to log in with your Store Admin account.
              </p>
              <button
                type="button"
                onClick={logout}
                className="min-h-[48px] w-full rounded-xl bg-zinc-950 text-white text-sm font-semibold hover:bg-zinc-800 cursor-pointer"
              >
                Sign Out Customer Session
              </button>
            </div>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setAuthError(null);
                setAuthBusy(true);
                try {
                  if (!hasAdminAccount) {
                    const res = await setupInitialAdmin({
                      name: authName,
                      email: authEmail,
                      password: authPassword,
                    });
                    if (!res.ok) setAuthError(res.error || 'Setup failed.');
                  } else {
                    const res = await loginAccount(authEmail, authPassword);
                    if (!res.ok) {
                      setAuthError(res.error || 'Invalid credentials.');
                    } else if (res.user?.role !== 'admin') {
                      logout();
                      setAuthError('This account does not have Admin permissions.');
                    }
                  }
                } finally {
                  setAuthBusy(false);
                }
              }}
              className="space-y-4"
            >
              <p className="text-xs sm:text-sm text-zinc-500">
                {hasAdminAccount
                  ? 'Enter your Nimo administrator credentials to manage catalog, stock, and orders.'
                  : 'Create the primary Store Admin account for this Nimo store. Credentials are salted and hashed securely.'}
              </p>

              {!hasAdminAccount && (
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Admin Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    placeholder="Store Owner Name"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Admin Email *
                </label>
                <input
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="admin@nimofashion.in"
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
                  minLength={hasAdminAccount ? 6 : 8}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder={hasAdminAccount ? 'Enter password' : 'Minimum 8 characters'}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
              </div>

              {authError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="min-h-[48px] w-full rounded-xl bg-zinc-950 text-white text-sm font-semibold hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
              >
                {authBusy
                  ? 'Verifying...'
                  : hasAdminAccount
                    ? 'Sign In as Admin'
                    : 'Claim Admin & Open Dashboard'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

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
      new Set(
        [p.imageUrl, ...(p.galleryImages || [])]
          .map((u) => (u || '').trim())
          .filter(Boolean)
      )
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
    if (selectedFiles.length === 0) return;

    setFormError(null);
    const maxPhotos = 8;
    const availableSlots = Math.max(0, maxPhotos - productForm.galleryImages.length);
    if (availableSlots === 0) {
      setFormError(`Maximum ${maxPhotos} photos allowed per product. Remove or replace an image first.`);
      e.target.value = '';
      return;
    }

    const filesToProcess = selectedFiles.slice(0, availableSlots);
    setUploadingImage(true);
    const uploadedRefs: string[] = [];
    const errors: string[] = [];

    try {
      for (let i = 0; i < filesToProcess.length; i += 1) {
        const file = filesToProcess[i];
        setUploadProgress({
          current: i + 1,
          total: filesToProcess.length,
          fileName: file.name,
        });
        try {
          const ref = await optimizeAndStoreProductImage(file);
          uploadedRefs.push(ref);
        } catch (err) {
          errors.push(err instanceof Error ? err.message : `Failed to process "${file.name}".`);
        }
      }

      if (uploadedRefs.length > 0) {
        setProductForm((prev) => {
          const nextGallery = [...prev.galleryImages, ...uploadedRefs];
          return {
            ...prev,
            galleryImages: nextGallery,
            imageUrl: nextGallery[0] || prev.imageUrl,
          };
        });
      }

      if (selectedFiles.length > availableSlots) {
        errors.push(`Only the first ${availableSlots} photo(s) were added (limit ${maxPhotos} per product).`);
      }

      if (errors.length > 0) {
        setFormError(errors.join(' '));
      }
    } finally {
      setUploadingImage(false);
      setUploadProgress(null);
      e.target.value = '';
    }
  };

  const handleReplaceImageAt = async (
    index: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    setUploadingImage(true);
    setUploadProgress({ current: 1, total: 1, fileName: file.name });
    try {
      const ref = await optimizeAndStoreProductImage(file);
      setProductForm((prev) => {
        const nextGallery = [...prev.galleryImages];
        nextGallery[index] = ref;
        return {
          ...prev,
          galleryImages: nextGallery,
          imageUrl: nextGallery[0] || ref,
        };
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to replace product photo.');
    } finally {
      setUploadingImage(false);
      setUploadProgress(null);
      e.target.value = '';
    }
  };

  const handleSetMainImage = (index: number) => {
    setProductForm((prev) => {
      if (index < 0 || index >= prev.galleryImages.length) return prev;
      const chosen = prev.galleryImages[index];
      const nextGallery = [
        chosen,
        ...prev.galleryImages.filter((_, i) => i !== index),
      ];
      return {
        ...prev,
        galleryImages: nextGallery,
        imageUrl: chosen,
      };
    });
  };

  const handleRemoveImageAt = (index: number) => {
    setProductForm((prev) => {
      const nextGallery = prev.galleryImages.filter((_, i) => i !== index);
      return {
        ...prev,
        galleryImages: nextGallery,
        imageUrl: nextGallery[0] || '',
      };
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
      return {
        ...prev,
        galleryImages: nextGallery,
        imageUrl: nextGallery[0] || clean,
      };
    });
    setNewPhotoUrl('');
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedPrice = Number(productForm.price);
    const parsedCompare = productForm.compareAtPrice
      ? Number(productForm.compareAtPrice)
      : undefined;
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
      cleanGallery[0] ||
      productForm.imageUrl.trim() ||
      getCategoryFallbackSvg(resolvedCategory);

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

    const res = editingProductId
      ? updateProduct(editingProductId, payload)
      : addProduct(payload);

    if (!res.ok) {
      setFormError(res.error || 'Could not save product.');
      return;
    }

    setShowProductForm(false);
    setEditingProductId(null);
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
            Signed in as {currentUser?.email}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={resetDemoCatalog}
            className="min-h-[44px] px-3.5 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 inline-flex items-center gap-1.5 hover:bg-stone-50 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restore Sample Catalog</span>
          </button>
          <button
            type="button"
            onClick={logout}
            className="min-h-[44px] px-4 rounded-lg bg-zinc-950 text-white text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 hover:bg-zinc-800 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {storageWarning && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
          {storageWarning}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1 bg-stone-100 rounded-xl w-full sm:w-fit">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'products', label: `Catalogue (${products.length})` },
            {
              id: 'cards',
              label:
                pendingMemberCards.length > 0
                  ? `Member Cards (${memberCards.length} · ${pendingMemberCards.length} Pending)`
                  : `Member Cards (${memberCards.length})`,
            },
            { id: 'live', label: `Live Sell (${liveSell.productIds.length})` },
            { id: 'orders', label: `Orders (${orders.length})` },
            {
              id: 'delivery',
              label:
                pendingDeliveryBoys.length > 0
                  ? `Delivery Boys (${deliveryBoys.length} · ${pendingDeliveryBoys.length} Pending)`
                  : `Delivery Boys (${deliveryBoys.length})`,
            },
            { id: 'referrals', label: `Referrals (${referrals.length})` },
            { id: 'categories', label: `Categories (${categories.length})` },
            { id: 'upi', label: 'UPI Payment' },
            { id: 'store', label: 'Storefront' },
          ] as { id: AdminTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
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
                        onClick={() => approveDeliveryBoy(rider.id)}
                        className="flex-1 min-h-[40px] px-3 rounded-lg bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Approve & Activate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => rejectDeliveryBoy(rider.id)}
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
                      Approve ₹151 card purchases to automatically activate 10% discount across all items for 1 year.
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
                      {card.email && (
                        <p className="text-xs text-zinc-600">{card.email}</p>
                      )}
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
                        onClick={() => approveMemberCardByAdmin(card.id)}
                        className="flex-1 min-h-[40px] px-3 rounded-lg bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Approve 10% Card</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateMemberCardByAdmin(card.id, {
                            customerName: card.customerName,
                            mobile: card.mobile,
                            memberId: card.memberId,
                            issueDate: card.issueDate,
                            validDate: card.validDate,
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
            <div className="border border-zinc-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-zinc-950">
                  Latest Orders
                </h2>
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
                  No customer orders placed yet. Place a test COD order from the Storefront to inspect it here.
                </p>
              ) : (
                <div className="divide-y divide-zinc-100">
                  {orders.slice(0, 5).map((o) => (
                    <div key={o.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold text-zinc-950">{o.id}</p>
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

            <div className="border border-zinc-200 rounded-2xl p-5 space-y-3">
              <h2 className="font-display text-lg font-bold text-zinc-950">
                Customer Support Tickets ({tickets.length})
              </h2>
              {tickets.length === 0 ? (
                <p className="text-sm text-zinc-500 py-4">
                  No support requests submitted yet.
                </p>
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
                              updateSupportTicketStatus(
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
                Add, edit, or delete Nimo catalogue products, prices, photos, and stock.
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
                    onChange={(e) =>
                      setProductForm({ ...productForm, name: e.target.value })
                    }
                    placeholder={
                      productForm.category === 'Others'
                        ? 'e.g. Leather Belt, Watch, Hoodie, Cap'
                        : 'e.g. Classic Linen Shirt'
                    }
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
                      placeholder="Enter category name (e.g. Jackets, Watches)"
                      className="mt-2 w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-[#2874F0] rounded-lg focus:outline-none"
                    />
                  )}
                  {productForm.category === 'Others' && (
                    <p className="text-[11px] text-zinc-500 mt-1">
                      For jackets, kurtas, watches, bags, belts, caps &amp; accessories.
                    </p>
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
                      onChange={(e) =>
                        setProductForm({ ...productForm, price: e.target.value })
                      }
                      placeholder="1499"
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
                        setProductForm({
                          ...productForm,
                          compareAtPrice: e.target.value,
                        })
                      }
                      placeholder="1999"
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
                      onChange={(e) =>
                        setProductForm({ ...productForm, stock: e.target.value })
                      }
                      className="w-full min-h-[44px] px-2.5 py-2 text-sm font-mono bg-white border border-zinc-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* Multi-Photo Product Image Gallery Upload + Preview */}
              <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs sm:text-sm font-bold text-zinc-950">
                      Product Photos ({productForm.galleryImages.length}/8)
                    </h4>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Select one or multiple JPG, JPEG, PNG, or WEBP photos from your phone gallery. Automatically optimized &amp; saved.
                    </p>
                  </div>

                  <label className="min-h-[44px] px-4 py-2 rounded-lg bg-[#2874F0] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#1E5FCC] cursor-pointer shrink-0">
                    <ImagePlus className="w-4 h-4 shrink-0" />
                    <span>
                      {uploadingImage
                        ? 'Optimizing...'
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
                  <div className="rounded-lg bg-blue-50 border border-blue-200 p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-medium text-blue-950">
                      <span className="truncate pr-2">
                        Optimizing photo {uploadProgress.current} of {uploadProgress.total}:{' '}
                        {uploadProgress.fileName}
                      </span>
                      <span className="font-mono tabular-nums shrink-0">
                        {Math.round((uploadProgress.current / uploadProgress.total) * 100)}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-blue-200 overflow-hidden">
                      <div
                        className="h-full bg-[#2874F0] transition-all duration-200"
                        style={{
                          width: `${Math.round(
                            (uploadProgress.current / uploadProgress.total) * 100
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {productForm.galleryImages.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-300 bg-stone-50 p-5 flex flex-col sm:flex-row items-center gap-4">
                    <div className="w-24 aspect-[4/3] rounded-lg overflow-hidden bg-white border border-zinc-200 shrink-0">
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
                        category={
                          productForm.category === '__custom__'
                            ? customCategoryDraft || 'Others'
                            : productForm.category
                        }
                      />
                    </div>
                    <div className="text-center sm:text-left">
                      <p className="text-xs sm:text-sm font-semibold text-zinc-900">
                        No product photos uploaded yet
                      </p>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        Tap &ldquo;Select Photos from Gallery&rdquo; on mobile or desktop to upload multiple product angles. The first photo becomes the main thumbnail.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {productForm.galleryImages.map((imgSrc, idx) => {
                      const isMain = idx === 0;
                      return (
                        <div
                          key={`${imgSrc}-${idx}`}
                          className={`rounded-xl border p-2 bg-stone-50/70 space-y-2 ${
                            isMain
                              ? 'border-[#2874F0] ring-1 ring-[#2874F0]/30'
                              : 'border-zinc-200'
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
                                isMain
                                  ? 'bg-[#2874F0] text-white'
                                  : 'bg-zinc-900/75 text-white'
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

                            <label
                              className={`${
                                isMain ? 'flex-1' : ''
                              } min-h-[34px] px-2 rounded-md border border-zinc-300 bg-white text-zinc-800 text-[11px] font-semibold inline-flex items-center justify-center gap-1 hover:border-zinc-950 cursor-pointer`}
                            >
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
                              className="min-h-[34px] min-w-[34px] px-2 rounded-md border border-red-200 bg-red-50 text-red-700 text-[11px] font-semibold inline-flex items-center justify-center hover:bg-red-100 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="pt-1 border-t border-zinc-100">
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Or Add Photo by Image URL
                  </label>
                  <div className="flex gap-2">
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
                      placeholder="https://example.com/shirt-photo.jpg"
                      className="flex-1 min-h-[40px] px-3 py-1.5 text-xs font-mono bg-white border border-zinc-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={handleAddImageUrl}
                      className="min-h-[40px] px-3.5 rounded-lg border border-zinc-300 bg-stone-50 text-xs font-semibold text-zinc-900 hover:border-zinc-950 cursor-pointer whitespace-nowrap"
                    >
                      Add URL
                    </button>
                  </div>
                </div>
              </div>

              {/* Sizes & Colors */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-zinc-700">
                      Sizes (comma separated) *
                    </label>
                    <div className="flex gap-1.5">
                      {Object.entries(SIZE_PRESETS).map(([label, list]) => (
                        <button
                          key={label}
                          type="button"
                          onClick={() =>
                            setProductForm({
                              ...productForm,
                              sizesText: list.join(', '),
                            })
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
                    onChange={(e) =>
                      setProductForm({ ...productForm, sizesText: e.target.value })
                    }
                    placeholder="S, M, L, XL"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Colors
                  </label>
                  <div className="flex gap-2 mb-2">
                    <input
                      type="color"
                      value={newColorHex}
                      onChange={(e) => setNewColorHex(e.target.value)}
                      aria-label="Pick color swatch"
                      className="w-11 h-11 p-1 rounded-lg border border-zinc-300 bg-white cursor-pointer"
                    />
                    <input
                      type="text"
                      value={newColorName}
                      onChange={(e) => setNewColorName(e.target.value)}
                      placeholder="Color name (e.g. Navy)"
                      className="flex-1 min-h-[44px] px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newColorName.trim()) return;
                        setProductForm((prev) => ({
                          ...prev,
                          colors: [
                            ...prev.colors,
                            { name: newColorName.trim(), hex: newColorHex },
                          ],
                        }));
                        setNewColorName('');
                      }}
                      className="min-h-[44px] px-3.5 rounded-lg border border-zinc-300 bg-white text-xs font-semibold hover:border-zinc-950 cursor-pointer"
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
                            aria-label={`Remove ${c.name}`}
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
                    placeholder="Fit, fabric weight, styling details..."
                    className="w-full px-3.5 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
                  />
                </div>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                      Fabric & Care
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
                          setProductForm({
                            ...productForm,
                            isNewArrival: e.target.checked,
                          })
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
                  className="min-h-[44px] px-6 rounded-xl bg-zinc-950 text-white text-sm font-semibold hover:bg-zinc-800 cursor-pointer"
                >
                  {editingProductId ? 'Save Changes' : 'Publish Product'}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {products
              .filter((p) => {
                const q = catalogSearch.trim().toLowerCase();
                if (!q) return true;
                return (
                  p.name.toLowerCase().includes(q) ||
                  p.category.toLowerCase().includes(q)
                );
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
                  <p className="text-xs text-zinc-500 truncate">
                    Sizes: {p.sizes.join(', ')}
                  </p>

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
                          onClick={() => {
                            deleteProduct(p.id);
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

      {/* TAB: ORDERS & TRANSACTION CHECKING */}
      {activeTab === 'orders' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-display text-xl font-bold text-zinc-950">
              Customer Orders & Transaction Check ({orders.length})
            </h2>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(
                ['ALL', 'Pending Verification', 'Verified & Paid', 'Payment Not Received'] as const
              ).map((pf) => (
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
              ))}
            </div>
          </div>

          {/* Admin Delivery Charge Editor */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setDeliveryChargeMsg(null);
              const chargeNum = Number(deliveryChargeDraft || 0);
              const thresholdNum = Number(freeThresholdDraft || 0);
              const res = updateDeliveryChargeSettings(chargeNum, thresholdNum);
              if (!res.ok) {
                setDeliveryChargeMsg({
                  ok: false,
                  text: res.error || 'Could not update delivery charge.',
                });
                return;
              }
              setDeliveryChargeMsg({
                ok: true,
                text:
                  chargeNum <= 0
                    ? 'Delivery is now set to Free (₹0) on all orders.'
                    : thresholdNum > 0
                      ? `Saved: ${formatINR(chargeNum)} delivery charge (Free on orders ${formatINR(
                          thresholdNum
                        )}+).`
                      : `Saved: Flat ${formatINR(chargeNum)} delivery charge on all orders.`,
              });
            }}
            className="border border-zinc-200 rounded-2xl p-4 sm:p-5 bg-white space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
                  Customer Delivery Charge Settings
                </p>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Set ₹0 for Free Delivery, or set a flat shipping charge and optional free-delivery order subtotal.
                </p>
              </div>
              <span className="text-xs font-semibold text-[#1D4ED8] bg-[#EFF6FF] border border-blue-200 px-2.5 py-1 rounded-lg tabular-nums">
                Active:{' '}
                {(storeSettings.deliveryCharge ?? 0) === 0
                  ? 'Free (₹0)'
                  : (storeSettings.freeDeliveryThreshold ?? 0) > 0
                    ? `${formatINR(storeSettings.deliveryCharge!)} · Free ${formatINR(
                        storeSettings.freeDeliveryThreshold!
                      )}+`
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
                  onChange={(e) => {
                    setDeliveryChargeDraft(e.target.value);
                    setDeliveryChargeMsg(null);
                  }}
                  placeholder="0 for Free"
                  className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono tabular-nums border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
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
                  onChange={(e) => {
                    setFreeThresholdDraft(e.target.value);
                    setDeliveryChargeMsg(null);
                  }}
                  placeholder="e.g. 999 or 0"
                  className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono tabular-nums border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
              </div>

              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 min-h-[40px] px-4 rounded-lg bg-[#2874F0] text-white text-xs sm:text-sm font-semibold hover:bg-[#1E5FCC] whitespace-nowrap cursor-pointer"
                >
                  Save Delivery Charge
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeliveryChargeDraft('0');
                    setFreeThresholdDraft('0');
                    updateDeliveryChargeSettings(0, 0);
                    setDeliveryChargeMsg({
                      ok: true,
                      text: 'Reset delivery charge to Free (₹0).',
                    });
                  }}
                  className="min-h-[40px] px-3 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-700 hover:border-zinc-950 whitespace-nowrap cursor-pointer"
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

          {/* Transaction Checking Tool */}
          <div className="border border-zinc-200 rounded-2xl p-4 sm:p-5 bg-stone-50 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-600">
              Transaction Checking (UTR Lookup & Validation)
            </p>
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={txnCheckQuery}
                onChange={(e) => setTxnCheckQuery(e.target.value.trim())}
                placeholder="Paste 12-digit UTR or Order ID to verify..."
                className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm font-mono bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
              />
            </div>

            {txnCheckQuery && (() => {
              const clean = txnCheckQuery.toUpperCase();
              const matchedOrder = orders.find(
                (o) =>
                  o.id.toUpperCase() === clean ||
                  (o.upiTransactionId && o.upiTransactionId.toUpperCase() === clean)
              );
              if (matchedOrder) {
                return (
                  <div className="p-3.5 rounded-xl bg-white border border-zinc-200 text-xs sm:text-sm flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-mono font-bold text-zinc-950">
                        Matched {matchedOrder.id} · UTR: {matchedOrder.upiTransactionId || 'COD'}
                      </p>
                      <p className="text-zinc-600">
                        {matchedOrder.address.fullName} (+91 {matchedOrder.address.mobile}) · Expected{' '}
                        <strong className="tabular-nums">{formatINR(matchedOrder.total)}</strong> ·{' '}
                        {matchedOrder.paymentStatus}
                      </p>
                    </div>
                    {matchedOrder.paymentMethod === 'UPI' && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            updateOrderPaymentStatus(matchedOrder.id, 'Verified & Paid')
                          }
                          className="min-h-[38px] px-3 rounded-lg bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Verify & Approve</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateOrderPaymentStatus(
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
              const formatCheck = validateUpiTransaction(clean, [
                ...orders,
                ...memberCards,
              ]);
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
              <p className="text-sm text-zinc-600">
                No orders yet. Completed checkouts will appear here for dispatch management.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {orders
                .filter((o) => paymentFilter === 'ALL' || o.paymentStatus === paymentFilter)
                .map((order) => (
                <div
                  key={order.id}
                  className="border border-zinc-200 rounded-2xl p-5 bg-white space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-100 pb-3.5">
                    <div>
                      <p className="font-mono text-sm font-bold text-zinc-950">
                        {order.id}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {formatDateIN(order.createdAt)} · {order.paymentMethod} ({order.paymentStatus})
                      </p>
                      {order.upiTransactionId && (
                        <p className="text-xs font-mono font-semibold text-zinc-800 mt-0.5">
                          UPI UTR: {order.upiTransactionId}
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
                                updateOrderPaymentStatus(order.id, 'Verified & Paid')
                              }
                              className="min-h-[40px] px-3 rounded-lg bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 hover:bg-emerald-800 cursor-pointer"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>Verify UTR</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateOrderPaymentStatus(
                                  order.id,
                                  'Payment Not Received'
                                )
                              }
                              className="min-h-[40px] px-3 rounded-lg border border-red-300 bg-red-50 text-red-800 text-xs font-semibold inline-flex items-center gap-1 hover:bg-red-100 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Not Received</span>
                            </button>
                          </>
                        )}

                      <div className="flex items-center gap-1.5">
                        <label className="text-xs font-semibold text-zinc-600">
                          Payment:
                        </label>
                        <select
                          value={order.paymentStatus}
                          onChange={(e) =>
                            updateOrderPaymentStatus(
                              order.id,
                              e.target.value as PaymentStatus
                            )
                          }
                          className="min-h-[40px] px-2.5 py-1.5 text-xs font-medium border border-zinc-300 rounded-lg bg-white focus:outline-none focus:border-zinc-950 cursor-pointer"
                        >
                          {PAYMENT_STATUSES.map((ps) => (
                            <option key={ps} value={ps}>
                              {ps}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <label className="text-xs font-semibold text-zinc-600">
                          Order:
                        </label>
                        <select
                          value={order.status}
                          onChange={(e) =>
                            updateOrderStatus(order.id, e.target.value as OrderStatus)
                          }
                          className="min-h-[40px] px-2.5 py-1.5 text-xs font-medium border border-zinc-300 rounded-lg bg-white focus:outline-none focus:border-zinc-950 cursor-pointer"
                        >
                          {ORDER_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>

                      {confirmDeleteOrderId === order.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              deleteOrder(order.id);
                              setConfirmDeleteOrderId(null);
                            }}
                            className="min-h-[40px] px-3 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 whitespace-nowrap cursor-pointer"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteOrderId(null)}
                            className="min-h-[40px] px-2.5 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-700 hover:border-zinc-950 whitespace-nowrap cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteOrderId(order.id)}
                          aria-label={`Delete order ${order.id}`}
                          className="min-h-[40px] px-3 rounded-lg border border-zinc-200 text-xs font-medium text-red-600 inline-flex items-center gap-1.5 hover:bg-red-50 whitespace-nowrap cursor-pointer"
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
                          <span>Member Card (10% · {order.memberCardId})</span>
                          <span className="font-medium tabular-nums">
                            -{formatINR(order.memberCardDiscountAmount!)}
                          </span>
                        </div>
                      )}
                      {(order.discountAmount ?? 0) > 0 && (
                        <div className="flex justify-between text-xs text-emerald-700">
                          <span>UPI Discount (3%)</span>
                          <span className="font-medium tabular-nums">
                            -{formatINR(order.discountAmount!)}
                          </span>
                        </div>
                      )}
                      {(order.bonusUsedAmount ?? 0) > 0 && (
                        <div className="flex justify-between text-xs text-blue-700">
                          <span>Bonus Wallet Used</span>
                          <span className="font-medium tabular-nums">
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

                  {/* Courier & Tracking Number for Order Tracker */}
                  <div className="pt-3 border-t border-zinc-100 flex flex-col sm:flex-row gap-2 sm:items-center">
                    <span className="text-xs font-semibold text-zinc-600 shrink-0">
                      Order Tracker:
                    </span>
                    <input
                      type="text"
                      defaultValue={order.trackingCourier || ''}
                      placeholder="Courier (e.g. Delhivery)"
                      onBlur={(e) =>
                        updateOrderTracking(
                          order.id,
                          e.target.value,
                          order.trackingNumber || ''
                        )
                      }
                      className="min-h-[38px] px-3 py-1 text-xs border border-zinc-200 rounded-lg bg-stone-50 focus:bg-white focus:outline-none focus:border-zinc-950"
                    />
                    <input
                      type="text"
                      defaultValue={order.trackingNumber || ''}
                      placeholder="Tracking / AWB number"
                      onBlur={(e) =>
                        updateOrderTracking(
                          order.id,
                          order.trackingCourier || '',
                          e.target.value
                        )
                      }
                      className="flex-1 min-h-[38px] px-3 py-1 text-xs font-mono border border-zinc-200 rounded-lg bg-stone-50 focus:bg-white focus:outline-none focus:border-zinc-950"
                    />
                  </div>

                  {/* Delivery Boy Assignment */}
                  <div className="pt-3 border-t border-zinc-100 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs">
                        <Truck className="w-3.5 h-3.5 text-zinc-600 shrink-0" />
                        <span className="font-semibold text-zinc-700">Delivery Partner:</span>
                        {order.assignedDeliveryBoyName ? (
                          <span className="text-zinc-950 font-medium">
                            {order.assignedDeliveryBoyName} ({order.assignedDeliveryBoyCode}) ·{' '}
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
                            <span>
                              No approved &amp; active Delivery Boys available for assignment.
                            </span>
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
                              aria-label={`Select Delivery Boy for Order ${order.id}`}
                              className="flex-1 min-h-[38px] px-3 py-1 text-xs border border-zinc-200 rounded-lg bg-stone-50 focus:bg-white focus:outline-none focus:border-zinc-950"
                            >
                              <option value="">Select approved &amp; active Delivery Boy...</option>
                              {approvedActiveDeliveryBoys.map((rider) => (
                                <option key={rider.id} value={rider.id}>
                                  {rider.fullName} ({rider.deliveryBoyId}) · +91 {rider.mobile} ·
                                  ₹{rider.perDeliveryFee}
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
                              className="w-full sm:w-28 min-h-[38px] px-3 py-1 text-xs tabular-nums border border-zinc-200 rounded-lg bg-stone-50 focus:bg-white focus:outline-none focus:border-zinc-950"
                            />
                            <button
                              type="button"
                              onClick={() => {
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
                                const res = assignOrderToDeliveryBoy(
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
                                    : {
                                        ok: false,
                                        text: res.error || 'Could not assign order.',
                                      },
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

                  {/* Order Video Link & Video Upload */}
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
                        placeholder="Paste video link (https://...) or upload clip"
                        className="flex-1 min-h-[38px] px-3 py-1 text-xs border border-zinc-200 rounded-lg bg-stone-50 focus:bg-white focus:outline-none focus:border-zinc-950"
                      />
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const draft =
                              orderVideoInputs[order.id] !== undefined
                                ? orderVideoInputs[order.id]
                                : order.videoUrl || '';
                            const res = updateOrderVideo(order.id, draft);
                            setOrderVideoStatus({
                              orderId: order.id,
                              ok: res.ok,
                              text: res.ok
                                ? draft.trim()
                                  ? 'Order video link saved.'
                                  : 'Order video link cleared.'
                                : res.error || 'Invalid video link.',
                            });
                          }}
                          className="min-h-[38px] px-3 rounded-lg bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 whitespace-nowrap cursor-pointer"
                        >
                          Save Link
                        </button>

                        <label className="min-h-[38px] px-3 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-900 inline-flex items-center gap-1.5 hover:border-zinc-950 whitespace-nowrap cursor-pointer">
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
                              const saved = await saveVideoFile(`order_${order.id}`, file);
                              setUploadingOrderVideoId(null);
                              if (!saved.ok) {
                                setOrderVideoStatus({
                                  orderId: order.id,
                                  ok: false,
                                  text: saved.error,
                                });
                                return;
                              }
                              const draftUrl =
                                orderVideoInputs[order.id] !== undefined
                                  ? orderVideoInputs[order.id]
                                  : order.videoUrl || '';
                              updateOrderVideo(order.id, draftUrl, saved.fileName);
                              setOrderVideoStatus({
                                orderId: order.id,
                                ok: true,
                                text: `Uploaded ${saved.fileName} to order.`,
                              });
                            }}
                            className="sr-only"
                          />
                        </label>

                        {(order.uploadedVideoName || isSafeExternalUrl(order.videoUrl || '')) && (
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteVideoFile(`order_${order.id}`);
                              updateOrderVideo(order.id, '', '');
                              setOrderVideoInputs((prev) => ({
                                ...prev,
                                [order.id]: '',
                              }));
                              setOrderVideoStatus({
                                orderId: order.id,
                                ok: true,
                                text: 'Order video removed.',
                              });
                            }}
                            className="min-h-[38px] px-2.5 rounded-lg border border-zinc-200 text-xs font-medium text-red-600 hover:bg-red-50 whitespace-nowrap cursor-pointer"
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

                    {(order.uploadedVideoName || isSafeExternalUrl(order.videoUrl || '')) && (
                      <div className="max-w-md">
                        <VideoPlayerPanel
                          storageKey={`order_${order.id}`}
                          uploadedVideoName={order.uploadedVideoName}
                          videoUrl={order.videoUrl}
                          title={`Order ${order.id} Video`}
                          compact
                        />
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: CATEGORIES */}
      {activeTab === 'categories' && (
        <div className="max-w-2xl space-y-5">
          <h2 className="font-display text-xl font-bold text-zinc-950">
            Manage Categories
          </h2>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setCategoryError(null);
              const res = addCategory(newCategoryName);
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
              className="flex-1 min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg bg-white focus:outline-none focus:border-zinc-950"
            />
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-lg bg-zinc-950 text-white text-sm font-semibold hover:bg-zinc-800 cursor-pointer"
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
                <div
                  key={cat}
                  className="p-4 flex items-center justify-between gap-3"
                >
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
                        onClick={() => {
                          setCategoryError(null);
                          const res = renameCategory(cat, renameValue);
                          if (!res.ok) {
                            setCategoryError(res.error || 'Rename failed.');
                            return;
                          }
                          setRenamingCategory(null);
                        }}
                        aria-label="Save category name"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-zinc-950 text-white cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingCategory(null)}
                        aria-label="Cancel rename"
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
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('products');
                            startCreateProduct(cat);
                          }}
                          className="min-h-[40px] px-3 rounded-lg border border-blue-200 bg-[#EFF6FF] text-[#1D4ED8] text-xs font-semibold hover:bg-[#2874F0] hover:text-white inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Product</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingCategory(cat);
                            setRenameValue(cat);
                            setCategoryError(null);
                          }}
                          className="min-h-[40px] px-3 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-800 hover:border-zinc-950 cursor-pointer"
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCategoryError(null);
                            const res = deleteCategory(cat);
                            if (!res.ok) setCategoryError(res.error || 'Cannot delete.');
                          }}
                          className="min-h-[40px] px-3 rounded-lg border border-zinc-200 text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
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

      {/* TAB: UPI PAYMENT SETTINGS */}
      {activeTab === 'upi' && (
        <div className="max-w-2xl space-y-5">
          <div>
            <h2 className="font-display text-xl font-bold text-zinc-950">
              UPI QR & Merchant Settings
            </h2>
            <p className="text-xs sm:text-sm text-zinc-500 mt-1">
              Your PhonePe QR code is active at checkout. Optionally add your UPI ID (e.g. yourname@ybl) to enable one-tap UPI app launch on Android.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setUpiError(null);
              setUpiSavedMsg(null);
              const res = updateUpiSettings({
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
                  <label className="min-h-[44px] px-4 py-2 rounded-lg bg-zinc-950 text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 hover:bg-zinc-800 cursor-pointer">
                    <ImagePlus className="w-4 h-4" />
                    <span>Upload New QR Image</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const compressed = await compressImageFile(file, 720, 0.9);
                          setUpiQrDraft(compressed);
                          setUpiSavedMsg(null);
                        } catch (err) {
                          setUpiError(
                            err instanceof Error ? err.message : 'Failed to load QR image.'
                          );
                        }
                      }}
                      className="sr-only"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setUpiQrDraft(DEFAULT_UPI_QR_PATH);
                      setUpiSavedMsg(null);
                    }}
                    className="min-h-[44px] px-3.5 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:border-zinc-950 cursor-pointer"
                  >
                    Restore PhonePe QR
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Merchant Display Name
                  </label>
                  <input
                    type="text"
                    value={merchantNameDraft}
                    onChange={(e) => setMerchantNameDraft(e.target.value)}
                    placeholder="Nimo Fashion"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Merchant UPI ID (Optional, for one-tap app launch)
                  </label>
                  <input
                    type="text"
                    value={upiIdDraft}
                    onChange={(e) => setUpiIdDraft(e.target.value)}
                    placeholder="e.g. yournumber@ybl"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                  />
                </div>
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
              className="min-h-[44px] px-6 rounded-xl bg-zinc-950 text-white text-sm font-semibold hover:bg-zinc-800 cursor-pointer"
            >
              Save UPI Settings
            </button>
          </form>
        </div>
      )}

      {/* TAB: LIVE SELL */}
      {activeTab === 'live' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setLiveError(null);
              setLiveSavedMsg(null);
              const res = updateLiveSell({
                active: liveActiveDraft,
                title: liveTitleDraft,
                description: liveDescDraft,
                liveStreamUrl: liveUrlDraft,
                productIds: liveSell.productIds,
              });
              if (!res.ok) {
                setLiveError(res.error || 'Could not save Live Sell settings.');
                return;
              }
              setLiveSavedMsg('Live Sell settings updated on storefront.');
            }}
            className="lg:col-span-5 border border-zinc-200 rounded-2xl p-5 sm:p-6 bg-white space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-zinc-950">
                  Live Sell Session
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Configure your live selling drop, optional stream link, and storefront visibility.
                </p>
              </div>
              <Radio className="w-5 h-5 text-zinc-950 shrink-0 mt-1" />
            </div>

            <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-zinc-200 bg-stone-50 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-zinc-950">
                  Show Live Sell on Storefront
                </p>
                <p className="text-xs text-zinc-500">
                  {liveActiveDraft
                    ? 'Active: customers see Live Sell on Home, Shop & Live tab'
                    : 'Paused: hidden from storefront navigation'}
                </p>
              </div>
              <input
                type="checkbox"
                checked={liveActiveDraft}
                onChange={(e) => {
                  setLiveActiveDraft(e.target.checked);
                  setLiveSavedMsg(null);
                }}
                className="w-5 h-5 accent-zinc-950 shrink-0"
              />
            </label>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Live Sell Headline *
              </label>
              <input
                type="text"
                required
                value={liveTitleDraft}
                onChange={(e) => {
                  setLiveTitleDraft(e.target.value);
                  setLiveSavedMsg(null);
                }}
                placeholder="e.g. Weekend Live Studio Drop"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Session Offer Note
              </label>
              <textarea
                rows={3}
                value={liveDescDraft}
                onChange={(e) => {
                  setLiveDescDraft(e.target.value);
                  setLiveSavedMsg(null);
                }}
                placeholder="Describe featured styles, sizing tips, or live offers..."
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Live / Video Link (Optional https:// URL)
              </label>
              <input
                type="url"
                value={liveUrlDraft}
                onChange={(e) => {
                  setLiveUrlDraft(e.target.value);
                  setLiveSavedMsg(null);
                }}
                placeholder="https://youtube.com/live/... or Instagram Live link"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
              />
            </div>

            <div className="space-y-2.5 pt-1">
              <label className="block text-xs font-semibold text-zinc-700">
                Upload Live / Product Video (MP4, WebM, MOV · max 25 MB)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="min-h-[44px] px-4 py-2 rounded-lg border border-zinc-300 bg-stone-50 text-xs sm:text-sm font-medium text-zinc-950 inline-flex items-center gap-2 hover:border-zinc-950 whitespace-nowrap cursor-pointer">
                  <Video className="w-4 h-4" />
                  <span>
                    {liveUploadingVideo
                      ? 'Uploading video...'
                      : liveSell.uploadedVideoName
                        ? 'Replace Video'
                        : 'Upload Video from Phone'}
                  </span>
                  <input
                    type="file"
                    accept="video/*"
                    disabled={liveUploadingVideo}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setLiveError(null);
                      setLiveSavedMsg(null);
                      setLiveUploadingVideo(true);
                      const saved = await saveVideoFile('live_sell_video', file);
                      setLiveUploadingVideo(false);
                      if (!saved.ok) {
                        setLiveError(saved.error);
                        return;
                      }
                      const res = updateLiveSell({
                        active: liveActiveDraft,
                        title: liveTitleDraft || liveSell.title,
                        description: liveDescDraft,
                        liveStreamUrl: liveUrlDraft,
                        uploadedVideoName: saved.fileName,
                        productIds: liveSell.productIds,
                      });
                      if (!res.ok) {
                        setLiveError(res.error || 'Failed to attach video.');
                        return;
                      }
                      setLiveSavedMsg(`Uploaded "${saved.fileName}" to Live Sell.`);
                    }}
                    className="sr-only"
                  />
                </label>

                {liveSell.uploadedVideoName && (
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteVideoFile('live_sell_video');
                      updateLiveSell({
                        active: liveActiveDraft,
                        title: liveTitleDraft || liveSell.title,
                        description: liveDescDraft,
                        liveStreamUrl: liveUrlDraft,
                        uploadedVideoName: '',
                        productIds: liveSell.productIds,
                      });
                      setLiveSavedMsg('Uploaded Live Sell video removed.');
                    }}
                    className="min-h-[44px] px-3.5 rounded-lg border border-zinc-200 text-xs font-medium text-red-600 hover:bg-red-50 whitespace-nowrap cursor-pointer"
                  >
                    Remove Video
                  </button>
                )}
              </div>

              {(liveSell.uploadedVideoName || isSafeExternalUrl(liveUrlDraft)) && (
                <VideoPlayerPanel
                  storageKey="live_sell_video"
                  uploadedVideoName={liveSell.uploadedVideoName}
                  videoUrl={liveUrlDraft}
                  title={liveTitleDraft || 'Live Sell Video Preview'}
                  compact
                />
              )}
            </div>

            {liveError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                {liveError}
              </p>
            )}
            {liveSavedMsg && (
              <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                {liveSavedMsg}
              </p>
            )}

            <button
              type="submit"
              className="min-h-[44px] w-full px-5 rounded-xl bg-zinc-950 text-white text-sm font-semibold hover:bg-zinc-800 cursor-pointer"
            >
              Save Live Sell Settings
            </button>
          </form>

          {/* Pin / Unpin Products in Live Sell */}
          <div className="lg:col-span-7 border border-zinc-200 rounded-2xl p-5 sm:p-6 bg-white space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-zinc-950">
                  Live Sell Products ({liveSell.productIds.length})
                </h3>
                <p className="text-xs text-zinc-500">
                  Tap any item below to add or remove it from the Live Sell showcase.
                </p>
              </div>

              <div className="relative w-full sm:w-56">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={liveProductSearch}
                  onChange={(e) => setLiveProductSearch(e.target.value)}
                  placeholder="Filter products..."
                  className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-xs border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
              </div>
            </div>

            <div className="divide-y divide-zinc-200 border border-zinc-200 rounded-xl overflow-hidden">
              {products
                .filter((p) => {
                  const q = liveProductSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    p.name.toLowerCase().includes(q) ||
                    p.category.toLowerCase().includes(q)
                  );
                })
                .map((p) => {
                  const isPinned = liveSell.productIds.includes(p.id);
                  return (
                    <div
                      key={p.id}
                      className="p-3.5 flex items-center justify-between gap-3 bg-white"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-14 aspect-[4/3] rounded-lg overflow-hidden bg-stone-100 border border-zinc-200 shrink-0">
                          <ProductMedia
                            imageUrl={p.imageUrl}
                            alt={p.name}
                            category={p.category}
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-zinc-950 truncate">
                            {p.name}
                          </p>
                          <p className="text-xs text-zinc-500 tabular-nums">
                            {p.category} · {formatINR(p.price)} · Stock {p.stock}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleLiveSellProduct(p.id)}
                        className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                          isPinned
                            ? 'bg-zinc-950 text-white hover:bg-zinc-800'
                            : 'border border-zinc-300 bg-white text-zinc-900 hover:border-zinc-950'
                        }`}
                      >
                        {isPinned ? 'In Live Sell · Remove' : 'Add to Live Sell'}
                      </button>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* TAB: STOREFRONT HERO & CONTACT SETTINGS */}
      {activeTab === 'store' && (
        <div className="max-w-3xl space-y-5">
          <div>
            <h2 className="font-display text-xl font-bold text-zinc-950">
              Storefront Banner & Contact Settings
            </h2>
            <p className="text-xs sm:text-sm text-zinc-500 mt-1">
              All homepage hero imagery, copy, store location, and WhatsApp support details are editable exclusively from this Admin Portal.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setStoreError(null);
              setStoreSavedMsg(null);
              const res = updateStoreSettings({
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
              setStoreSavedMsg('Storefront banner, delivery charge, and contact settings updated.');
            }}
            className="border border-zinc-200 rounded-2xl p-5 sm:p-6 bg-white space-y-5"
          >
            <div className="flex flex-col sm:flex-row gap-5 items-start">
              <div className="w-full sm:w-56 aspect-[16/9] rounded-xl overflow-hidden bg-stone-100 border border-zinc-200 shrink-0">
                {isSafeImageSource(heroImageDraft) ? (
                  <img
                    src={heroImageDraft}
                    alt="Storefront hero banner preview"
                    referrerPolicy="no-referrer"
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
                  <label className="min-h-[44px] px-4 py-2 rounded-lg bg-zinc-950 text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 hover:bg-zinc-800 cursor-pointer">
                    <ImagePlus className="w-4 h-4" />
                    <span>
                      {uploadingHeroImage ? 'Processing...' : 'Upload Hero Banner'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingHeroImage}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        setStoreError(null);
                        setStoreSavedMsg(null);
                        setUploadingHeroImage(true);
                        try {
                          const compressed = await compressImageFile(file, 1280, 0.85);
                          setHeroImageDraft(compressed);
                        } catch (err) {
                          setStoreError(
                            err instanceof Error ? err.message : 'Failed to load banner image.'
                          );
                        } finally {
                          setUploadingHeroImage(false);
                        }
                      }}
                      className="sr-only"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      setHeroImageDraft(HERO_BANNER_IMAGE);
                      setStoreSavedMsg(null);
                    }}
                    className="min-h-[44px] px-3.5 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:border-zinc-950 cursor-pointer"
                  >
                    Restore Default Banner
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Hero Kicker Label
                  </label>
                  <input
                    type="text"
                    value={heroKickerDraft}
                    onChange={(e) => {
                      setHeroKickerDraft(e.target.value);
                      setStoreSavedMsg(null);
                    }}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>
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
                onChange={(e) => {
                  setHeroHeadlineDraft(e.target.value);
                  setStoreSavedMsg(null);
                }}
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
                onChange={(e) => {
                  setHeroSubtitleDraft(e.target.value);
                  setStoreSavedMsg(null);
                }}
                className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-zinc-100">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Customer Care WhatsApp (10-digit Indian Mobile) *
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  maxLength={10}
                  value={whatsappDraft}
                  onChange={(e) => {
                    setWhatsappDraft(e.target.value.replace(/[^\d]/g, '').slice(0, 10));
                    setStoreSavedMsg(null);
                  }}
                  placeholder="9395433499"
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
                  onChange={(e) => {
                    setSupportEmailDraft(e.target.value);
                    setStoreSavedMsg(null);
                  }}
                  placeholder="care@nimofashion.in"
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
                onChange={(e) => {
                  setStoreLocationDraft(e.target.value);
                  setStoreSavedMsg(null);
                }}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-zinc-100">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Customer Delivery Charge (₹, 0 = Free Delivery)
                </label>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  value={deliveryChargeDraft}
                  onChange={(e) => {
                    setDeliveryChargeDraft(e.target.value);
                    setStoreSavedMsg(null);
                  }}
                  placeholder="0"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Free Delivery Minimum Subtotal (₹, 0 = Always Apply Charge)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50000}
                  value={freeThresholdDraft}
                  onChange={(e) => {
                    setFreeThresholdDraft(e.target.value);
                    setStoreSavedMsg(null);
                  }}
                  placeholder="0"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-lg"
                />
              </div>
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
                  setHeroKickerDraft(DEFAULT_STORE_SETTINGS.heroKicker);
                  setHeroHeadlineDraft(DEFAULT_STORE_SETTINGS.heroHeadline);
                  setHeroSubtitleDraft(DEFAULT_STORE_SETTINGS.heroSubtitle);
                  setHeroImageDraft(DEFAULT_STORE_SETTINGS.heroImageUrl);
                  setWhatsappDraft(DEFAULT_STORE_SETTINGS.whatsappNumber);
                  setSupportEmailDraft(DEFAULT_STORE_SETTINGS.supportEmail);
                  setStoreLocationDraft(DEFAULT_STORE_SETTINGS.storeLocation);
                  setDeliveryChargeDraft(String(DEFAULT_STORE_SETTINGS.deliveryCharge ?? 0));
                  setFreeThresholdDraft(
                    String(DEFAULT_STORE_SETTINGS.freeDeliveryThreshold ?? 0)
                  );
                  setStoreSavedMsg(null);
                }}
                className="min-h-[44px] px-4 rounded-xl border border-zinc-200 text-xs font-medium text-zinc-700 hover:border-zinc-950 cursor-pointer"
              >
                Reset Draft to Defaults
              </button>

              <button
                type="submit"
                className="min-h-[44px] px-6 rounded-xl bg-zinc-950 text-white text-sm font-semibold hover:bg-zinc-800 cursor-pointer"
              >
                Save Storefront Settings
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB: MEMBER CARDS (ADMIN ISSUE & EDIT) */}
      {activeTab === 'cards' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Admin Card Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setCardFormMsg(null);
              if (editingCardId) {
                const res = updateMemberCardByAdmin(editingCardId, {
                  customerName: cardCustomerName,
                  mobile: cardMobile,
                  memberId: cardMemberId,
                  issueDate: cardIssueDate,
                  validDate: cardValidDate,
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
                const res = issueMemberCardByAdmin({
                  customerName: cardCustomerName,
                  mobile: cardMobile,
                  memberId: cardMemberId,
                  issueDate: cardIssueDate,
                  validDate: cardValidDate,
                  status: cardStatus,
                  paymentStatus: cardPaymentStatus,
                });
                if (!res.ok || !res.card) {
                  setCardFormMsg({ ok: false, text: res.error || 'Could not issue card.' });
                  return;
                }
                setCardFormMsg({
                  ok: true,
                  text: `Issued 1-year 10% Member Card ${res.card.memberId} to ${res.card.customerName}.`,
                });
              }
              const today = getTodayIsoDate();
              setCardCustomerName('');
              setCardMobile('');
              setCardMemberId(`NIMO-CARD-${Math.floor(1000 + Math.random() * 9000)}`);
              setCardIssueDate(today);
              setCardValidDate(addOneYearIsoDate(today));
              setCardStatus('Active');
              setCardPaymentStatus('Verified & Paid');
            }}
            className="lg:col-span-5 border border-zinc-200 rounded-2xl p-5 sm:p-6 bg-white space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-zinc-950">
                  {editingCardId ? 'Edit Member Card' : `Issue ${formatINR(MEMBER_CARD_PRICE)} Offer Card`}
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Admin controls Member ID, Issue Date, and 1-Year Valid Date for every 10% offer card.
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
            />

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Member Name *
              </label>
              <input
                type="text"
                required
                value={cardCustomerName}
                onChange={(e) => {
                  setCardCustomerName(e.target.value);
                  setCardFormMsg(null);
                }}
                placeholder="Member full name"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Mobile Number (+91)
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={cardMobile}
                  onChange={(e) =>
                    setCardMobile(e.target.value.replace(/[^\d]/g, '').slice(0, 10))
                  }
                  placeholder="10-digit mobile"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-zinc-700">
                    Member ID (Admin) *
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setCardMemberId(
                        `NIMO-CARD-${Math.floor(1000 + Math.random() * 9000)}`
                      )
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
                  placeholder="NIMO-CARD-1001"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Issue Date (Only Admin) *
                </label>
                <input
                  type="date"
                  required
                  value={cardIssueDate}
                  onChange={(e) => {
                    const nextIssue = e.target.value;
                    setCardIssueDate(nextIssue);
                    if (nextIssue) {
                      setCardValidDate(addOneYearIsoDate(nextIssue));
                    }
                  }}
                  className="w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg bg-white"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-zinc-700">
                    Valid Date (Only Admin) *
                  </label>
                  <button
                    type="button"
                    onClick={() => setCardValidDate(addOneYearIsoDate(cardIssueDate))}
                    className="text-[11px] font-semibold text-zinc-600 underline cursor-pointer"
                  >
                    +1 Year
                  </button>
                </div>
                <input
                  type="date"
                  required
                  value={cardValidDate}
                  onChange={(e) => setCardValidDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Card Status
                </label>
                <select
                  value={cardStatus}
                  onChange={(e) => setCardStatus(e.target.value as MemberCardStatus)}
                  className="w-full min-h-[44px] px-3 py-2 text-xs sm:text-sm border border-zinc-300 rounded-lg bg-white"
                >
                  {CARD_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  ₹151 Payment Status
                </label>
                <select
                  value={cardPaymentStatus}
                  onChange={(e) => setCardPaymentStatus(e.target.value as PaymentStatus)}
                  className="w-full min-h-[44px] px-3 py-2 text-xs sm:text-sm border border-zinc-300 rounded-lg bg-white"
                >
                  {PAYMENT_STATUSES.map((ps) => (
                    <option key={ps} value={ps}>
                      {ps}
                    </option>
                  ))}
                </select>
              </div>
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

            <div className="flex flex-wrap gap-2">
              {editingCardId && (
                <button
                  type="button"
                  onClick={() => {
                    const today = getTodayIsoDate();
                    setEditingCardId(null);
                    setCardCustomerName('');
                    setCardMobile('');
                    setCardMemberId(
                      `NIMO-CARD-${Math.floor(1000 + Math.random() * 9000)}`
                    );
                    setCardIssueDate(today);
                    setCardValidDate(addOneYearIsoDate(today));
                    setCardStatus('Active');
                    setCardPaymentStatus('Verified & Paid');
                    setCardFormMsg(null);
                  }}
                  className="min-h-[44px] px-4 rounded-xl border border-zinc-300 text-xs sm:text-sm font-medium cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
              <button
                type="submit"
                className="flex-1 min-h-[44px] px-5 rounded-xl bg-zinc-950 text-white text-sm font-semibold hover:bg-zinc-800 cursor-pointer"
              >
                {editingCardId ? 'Save Card Changes' : 'Issue 1-Year Card'}
              </button>
            </div>
          </form>

          {/* Issued & Customer-Purchased Cards List */}
          <div className="lg:col-span-7 border border-zinc-200 rounded-2xl p-5 sm:p-6 bg-white space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-zinc-950">
                  Issued & Purchased Cards ({memberCards.length})
                </h3>
                <p className="text-xs text-zinc-500">
                  Verify ₹151 card payments or edit Member ID, Issue Date, and Valid Date.
                </p>
              </div>
              <div className="relative w-full sm:w-56">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={cardSearch}
                  onChange={(e) => setCardSearch(e.target.value)}
                  placeholder="Search name or Member ID..."
                  className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-xs border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
              </div>
            </div>

            {memberCards.length === 0 ? (
              <div className="p-8 rounded-xl border border-zinc-200 bg-stone-50 text-center text-sm text-zinc-500">
                No ₹151 Member Cards purchased or issued yet.
              </div>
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
                            {card.email && (
                              <p className="text-xs text-zinc-600">{card.email}</p>
                            )}
                            {card.addressLine && (
                              <p className="text-xs text-zinc-500">
                                {card.addressLine}, {card.district}, {card.state} - {card.pinCode}
                              </p>
                            )}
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
                              {validity.valid ? 'Active · 10% Off' : card.status}
                            </span>
                            <p className="text-[11px] text-zinc-500 mt-0.5">
                              {formatINR(card.price)} · {card.paymentStatus}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {(card.status === 'Pending Approval' ||
                            card.paymentStatus === 'Pending Verification') && (
                            <>
                              <button
                                type="button"
                                onClick={() => approveMemberCardByAdmin(card.id)}
                                className="min-h-[38px] px-3 rounded-lg bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>Approve & Activate (1 Year)</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateMemberCardByAdmin(card.id, {
                                    customerName: card.customerName,
                                    mobile: card.mobile,
                                    memberId: card.memberId,
                                    issueDate: card.issueDate,
                                    validDate: card.validDate,
                                    status: 'Cancelled',
                                    paymentStatus: 'Payment Not Received',
                                  })
                                }
                                className="min-h-[38px] px-3 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-red-700 hover:border-red-400 cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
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
                              setCardStatus(card.status);
                              setCardPaymentStatus(card.paymentStatus);
                              setCardFormMsg(null);
                            }}
                            className="min-h-[38px] px-3 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-800 inline-flex items-center gap-1.5 hover:border-zinc-950 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit Details</span>
                          </button>

                          {confirmDeleteCardId === card.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  deleteMemberCard(card.id);
                                  if (editingCardId === card.id) setEditingCardId(null);
                                  setConfirmDeleteCardId(null);
                                }}
                                className="min-h-[38px] px-3 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCardId(null)}
                                className="min-h-[38px] px-2.5 rounded-lg border border-zinc-200 bg-white text-xs cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCardId(card.id)}
                              className="min-h-[38px] px-3 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-red-600 inline-flex items-center gap-1.5 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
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
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                deliveryBoyMsg.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              <span>{deliveryBoyMsg.text}</span>
              <button
                type="button"
                onClick={() => setDeliveryBoyMsg(null)}
                className="p-1 text-current cursor-pointer"
                aria-label="Dismiss message"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="border border-zinc-200 rounded-2xl p-5 bg-white space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-zinc-950">
                  Delivery Boy Accounts &amp; Earnings ({deliveryBoys.length})
                </h2>
                <p className="text-xs text-zinc-500">
                  Approve or reject new rider applications, activate/deactivate accounts, and manage per-delivery fees.
                </p>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={deliveryBoySearch}
                  onChange={(e) => setDeliveryBoySearch(e.target.value)}
                  placeholder="Search ID, name, or mobile..."
                  className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-xs border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
              </div>
            </div>

            {deliveryBoys.length === 0 ? (
              <div className="text-center py-10 border border-dashed border-zinc-200 rounded-xl bg-stone-50">
                <Truck className="w-8 h-8 text-zinc-400 mx-auto mb-2" />
                <p className="text-sm font-semibold text-zinc-900">
                  No delivery boys registered yet
                </p>
                <p className="text-xs text-zinc-500 mt-1">
                  Delivery partners can register from the &ldquo;Delivery Boy&rdquo; menu or login screen.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {deliveryBoys
                  .filter((rider) => {
                    const q = deliveryBoySearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      rider.fullName.toLowerCase().includes(q) ||
                      rider.deliveryBoyId.toLowerCase().includes(q) ||
                      rider.mobile.includes(q) ||
                      (rider.email && rider.email.toLowerCase().includes(q))
                    );
                  })
                  .map((rider) => {
                    const todayIso = getTodayIsoDate();
                    const monthPrefix = todayIso.slice(0, 7);
                    const riderOrders = orders.filter(
                      (o) => o.assignedDeliveryBoyId === rider.id
                    );
                    const deliveredOrders = riderOrders.filter(
                      (o) => o.deliveryStatus === 'Delivered' || o.status === 'Delivered'
                    );
                    const dailyEarnings = deliveredOrders
                      .filter((o) =>
                        (o.deliveryCompletedAt || o.updatedAt).startsWith(todayIso)
                      )
                      .reduce((sum, o) => sum + (o.deliveryFee ?? rider.perDeliveryFee), 0);
                    const monthlyEarnings = deliveredOrders
                      .filter((o) =>
                        (o.deliveryCompletedAt || o.updatedAt).startsWith(monthPrefix)
                      )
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
                            {rider.profilePhotoUrl &&
                            isSafeImageSource(rider.profilePhotoUrl) ? (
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
                                <span
                                  className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                                    rider.approvalStatus === 'Approved'
                                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                      : rider.approvalStatus === 'Rejected'
                                      ? 'bg-red-50 border-red-200 text-red-700'
                                      : 'bg-amber-50 border-amber-200 text-amber-800'
                                  }`}
                                >
                                  {rider.approvalStatus}
                                </span>
                                {rider.approvalStatus === 'Approved' && (
                                  <span
                                    className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                                      rider.isActive
                                        ? 'bg-sky-50 border-sky-200 text-sky-800'
                                        : 'bg-zinc-100 border-zinc-300 text-zinc-700'
                                    }`}
                                  >
                                    {rider.isActive ? 'Active' : 'Deactivated'}
                                  </span>
                                )}
                              </div>

                              <p className="text-base font-bold text-zinc-950">
                                {rider.fullName}
                              </p>
                              <p className="text-xs text-zinc-700">
                                +91 {rider.mobile}
                                {rider.email ? ` · ${rider.email}` : ''}
                              </p>
                              <p className="text-xs text-zinc-500">{rider.address}</p>
                              <div className="flex flex-wrap gap-x-4 gap-y-1 pt-0.5 text-[11px] font-mono text-zinc-600">
                                <span>Aadhaar: {rider.aadhaarMasked}</span>
                                {rider.drivingLicenceMasked && (
                                  <span>DL: {rider.drivingLicenceMasked}</span>
                                )}
                                <span>Joined: {formatDateIN(rider.createdAt)}</span>
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-3 sm:grid-cols-3 gap-2 text-center shrink-0">
                            <div className="px-3 py-2 rounded-lg bg-white border border-zinc-200">
                              <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                                Delivered
                              </p>
                              <p className="text-sm font-bold text-zinc-950 tabular-nums">
                                {deliveredOrders.length}/{riderOrders.length}
                              </p>
                            </div>
                            <div className="px-3 py-2 rounded-lg bg-white border border-zinc-200">
                              <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                                Today
                              </p>
                              <p className="text-sm font-bold text-emerald-700 tabular-nums">
                                {formatINR(dailyEarnings)}
                              </p>
                            </div>
                            <div className="px-3 py-2 rounded-lg bg-white border border-zinc-200">
                              <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                                Monthly
                              </p>
                              <p className="text-sm font-bold text-zinc-950 tabular-nums">
                                {formatINR(monthlyEarnings)}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2">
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
                              className="w-24 min-h-[38px] px-2.5 py-1 text-xs tabular-nums border border-zinc-300 rounded-lg bg-white focus:outline-none focus:border-zinc-950"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const res = updateDeliveryBoyFee(
                                  rider.id,
                                  Number(feeDraft)
                                );
                                setDeliveryBoyMsg(
                                  res.ok
                                    ? {
                                        ok: true,
                                        text: `Updated per-delivery fee for ${rider.deliveryBoyId} to ₹${Math.round(
                                          Number(feeDraft)
                                        )}.`,
                                      }
                                    : { ok: false, text: res.error || 'Invalid fee.' }
                                );
                              }}
                              className="min-h-[38px] px-3 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-900 hover:border-zinc-950 cursor-pointer whitespace-nowrap"
                            >
                              Save Fee
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {rider.approvalStatus !== 'Approved' && (
                              <button
                                type="button"
                                onClick={() => {
                                  const res = approveDeliveryBoy(rider.id);
                                  setDeliveryBoyMsg(
                                    res.ok
                                      ? {
                                          ok: true,
                                          text: `${rider.fullName} (${rider.deliveryBoyId}) approved and activated.`,
                                        }
                                      : {
                                          ok: false,
                                          text: res.error || 'Approval failed.',
                                        }
                                  );
                                }}
                                className="min-h-[38px] px-3.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                <span>Approve &amp; Activate</span>
                              </button>
                            )}

                            {rider.approvalStatus === 'Pending Approval' && (
                              <button
                                type="button"
                                onClick={() => {
                                  const res = rejectDeliveryBoy(rider.id);
                                  setDeliveryBoyMsg(
                                    res.ok
                                      ? {
                                          ok: true,
                                          text: `${rider.fullName} (${rider.deliveryBoyId}) rejected.`,
                                        }
                                      : {
                                          ok: false,
                                          text: res.error || 'Rejection failed.',
                                        }
                                  );
                                }}
                                className="min-h-[38px] px-3.5 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-red-700 inline-flex items-center gap-1.5 hover:border-red-400 cursor-pointer whitespace-nowrap"
                              >
                                <UserX className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            )}

                            {rider.approvalStatus === 'Approved' && (
                              <button
                                type="button"
                                onClick={() => {
                                  const res = toggleDeliveryBoyActive(rider.id);
                                  setDeliveryBoyMsg(
                                    res.ok
                                      ? {
                                          ok: true,
                                          text: `${rider.fullName} (${rider.deliveryBoyId}) is now ${
                                            rider.isActive ? 'Deactivated' : 'Active'
                                          }.`,
                                        }
                                      : {
                                          ok: false,
                                          text: res.error || 'Status update failed.',
                                        }
                                  );
                                }}
                                className={`min-h-[38px] px-3.5 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap ${
                                  rider.isActive
                                    ? 'border-zinc-300 bg-white text-amber-800 hover:border-amber-500'
                                    : 'border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800'
                                }`}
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

      {/* TAB: REFERRAL MANAGEMENT & BONUS WALLET */}
      {activeTab === 'referrals' && (
        <div className="space-y-8 max-w-5xl">
          {/* Summary Stats */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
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

          {/* Configure Referral Bonus & Eligibility Rules */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setRefSettingsMsg(null);
              const res = updateReferralSettings({
                enabled: refEnabledDraft,
                referrerBonusAmount: Number(refReferrerBonusDraft),
                refereeBonusAmount: Number(refRefereeBonusDraft),
                minimumEligibleOrderAmount: Number(refMinOrderDraft),
                qualifyingTrigger: refTriggerDraft,
                requireVerifiedPaymentForReward: refVerifyPayDraft,
                minOrderToRedeemBonus: Number(refMinRedeemDraft),
                maxBonusUsagePercentPerOrder: Number(refMaxPercentDraft),
                rewardNote: refNoteDraft.trim(),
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
                <div>
                  <h2 className="font-display text-lg font-bold text-zinc-950">
                    Referral Bonus &amp; Eligibility Rules
                  </h2>
                  <p className="text-xs text-zinc-500">
                    All customer Refer &amp; Earn screens, signup rewards, and checkout redemption limits update automatically from these settings.
                  </p>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-900 cursor-pointer">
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
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Referrer Bonus Amount (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={refReferrerBonusDraft}
                  onChange={(e) => setRefReferrerBonusDraft(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Friend Welcome Bonus (₹, 0 = none)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={refRefereeBonusDraft}
                  onChange={(e) => setRefRefereeBonusDraft(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Min Eligible Order Subtotal (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={refMinOrderDraft}
                  onChange={(e) => setRefMinOrderDraft(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Qualifying Order Trigger
                </label>
                <select
                  value={refTriggerDraft}
                  onChange={(e) =>
                    setRefTriggerDraft(e.target.value as ReferralQualifyingTrigger)
                  }
                  className="w-full min-h-[42px] px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white focus:outline-none focus:border-zinc-950"
                >
                  <option value="Delivered">When Order is Delivered</option>
                  <option value="Confirmed">When Order is Confirmed</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Min Order to Redeem Bonus (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={refMinRedeemDraft}
                  onChange={(e) => setRefMinRedeemDraft(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Max Bonus Usage % per Order (1–100%)
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={refMaxPercentDraft}
                  onChange={(e) => setRefMaxPercentDraft(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
              </div>
            </div>

            <div className="space-y-3">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={refVerifyPayDraft}
                  onChange={(e) => setRefVerifyPayDraft(e.target.checked)}
                  className="accent-[#2874F0]"
                />
                <span>
                  Require verified payment (&quot;Verified &amp; Paid&quot;) for UPI orders before crediting referral bonus
                </span>
              </label>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Customer Program Note
                </label>
                <input
                  type="text"
                  value={refNoteDraft}
                  onChange={(e) => setRefNoteDraft(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
              </div>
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
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-zinc-950 text-white text-xs sm:text-sm font-semibold hover:bg-zinc-800 cursor-pointer"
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

          {/* Referral Records & Qualifying Order Status */}
          <div className="border border-zinc-200 rounded-2xl p-5 bg-white space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-zinc-950">
                  Referral Records ({referrals.length})
                </h3>
                <p className="text-xs text-zinc-500">
                  Track referred signups, qualifying order status, reward reversals, and fraud rejections.
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={refSearch}
                  onChange={(e) => setRefSearch(e.target.value)}
                  placeholder="Search name, code, order ID..."
                  className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-xs border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  'ALL',
                  'Signed Up',
                  'Order Placed',
                  'Reward Credited',
                  'Reversed',
                  'Rejected (Fraud)',
                ] as const
              ).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setRefFilterStatus(st)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                    refFilterStatus === st
                      ? 'bg-zinc-950 text-white'
                      : 'bg-stone-100 text-zinc-700 hover:bg-stone-200'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            {referrals.filter((r) => {
              if (refFilterStatus !== 'ALL' && r.status !== refFilterStatus) return false;
              const q = refSearch.trim().toLowerCase();
              if (!q) return true;
              return (
                r.referrerName.toLowerCase().includes(q) ||
                r.referrerCode.toLowerCase().includes(q) ||
                r.refereeName.toLowerCase().includes(q) ||
                r.refereeEmail.toLowerCase().includes(q) ||
                (r.qualifyingOrderId || '').toLowerCase().includes(q)
              );
            }).length === 0 ? (
              <p className="text-xs text-zinc-500 py-4">
                No referral records match this filter yet.
              </p>
            ) : (
              <div className="space-y-3">
                {referrals
                  .filter((r) => {
                    if (refFilterStatus !== 'ALL' && r.status !== refFilterStatus)
                      return false;
                    const q = refSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      r.referrerName.toLowerCase().includes(q) ||
                      r.referrerCode.toLowerCase().includes(q) ||
                      r.refereeName.toLowerCase().includes(q) ||
                      r.refereeEmail.toLowerCase().includes(q) ||
                      (r.qualifyingOrderId || '').toLowerCase().includes(q)
                    );
                  })
                  .map((r) => {
                    const linkedOrder = r.qualifyingOrderId
                      ? orders.find((o) => o.id === r.qualifyingOrderId)
                      : undefined;
                    return (
                      <div
                        key={r.id}
                        className="p-4 rounded-xl border border-zinc-200 bg-stone-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-sm text-zinc-950">
                              {r.refereeName}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                                r.status === 'Reward Credited'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : r.status === 'Reversed' ||
                                      r.status === 'Rejected (Fraud)'
                                    ? 'bg-red-50 text-red-800 border-red-200'
                                    : r.status === 'Order Placed'
                                      ? 'bg-blue-50 text-blue-800 border-blue-200'
                                      : 'bg-white text-zinc-700 border-zinc-200'
                              }`}
                            >
                              {r.status}
                            </span>
                          </div>
                          <p className="text-zinc-600">
                            Referrer: <strong>{r.referrerName}</strong> (
                            <span className="font-mono">{r.referrerCode}</span>) · Friend:{' '}
                            {r.refereeEmail}
                          </p>
                          <p className="text-zinc-600">
                            {r.qualifyingOrderId ? (
                              <>
                                Order <strong className="font-mono">{r.qualifyingOrderId}</strong>{' '}
                                ({formatINR(r.qualifyingOrderAmount || 0)}) · Order Status:{' '}
                                <strong>{linkedOrder?.status || 'Removed'}</strong>
                                {linkedOrder ? ` (${linkedOrder.paymentStatus})` : ''}
                              </>
                            ) : (
                              'Waiting for friend’s first eligible order'
                            )}
                            {' · '}Reward: <strong>{formatINR(r.referrerBonusAmount)}</strong>
                          </p>
                          {r.reverseReason && (
                            <p className="text-[11px] text-red-700">{r.reverseReason}</p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {r.status === 'Reward Credited' && (
                            <button
                              type="button"
                              onClick={() => {
                                const res = reverseReferralReward(
                                  r.id,
                                  'Reversed by Store Admin'
                                );
                                setRefActionMsg({
                                  ok: res.ok,
                                  text: res.ok
                                    ? `Reward reversed for ${r.referrerName}.`
                                    : res.error || 'Could not reverse reward.',
                                });
                              }}
                              className="min-h-[36px] px-3 rounded-lg border border-red-300 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                            >
                              Reverse Reward
                            </button>
                          )}
                          {(r.status === 'Signed Up' || r.status === 'Order Placed') && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  const res = rejectReferralAsFraud(
                                    r.id,
                                    'Rejected by Admin',
                                    false
                                  );
                                  setRefActionMsg({
                                    ok: res.ok,
                                    text: res.ok
                                      ? `Marked referral from ${r.refereeName} as fraud.`
                                      : res.error || 'Could not reject referral.',
                                  });
                                }}
                                className="min-h-[36px] px-3 rounded-lg border border-amber-300 bg-white text-xs font-semibold text-amber-800 hover:bg-amber-50 cursor-pointer"
                              >
                                Reject Fraud
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const res = rejectReferralAsFraud(
                                    r.id,
                                    'Fraudulent referral activity',
                                    true
                                  );
                                  setRefActionMsg({
                                    ok: res.ok,
                                    text: res.ok
                                      ? `Rejected referral & suspended ${r.referrerName}.`
                                      : res.error || 'Could not suspend account.',
                                  });
                                }}
                                className="min-h-[36px] px-3 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
                              >
                                Reject &amp; Suspend
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>

          {/* Customer Referral Accounts (Suspend / Reinstate) */}
          <div className="border border-zinc-200 rounded-2xl p-5 bg-white space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-zinc-950">
                  Customer Referral Accounts &amp; Wallets ({customerAccounts.length})
                </h3>
                <p className="text-xs text-zinc-500">
                  Monitor customer referral codes, wallet balances, and suspend abusive referral accounts.
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={refCustomerSearch}
                  onChange={(e) => setRefCustomerSearch(e.target.value)}
                  placeholder="Search customer, email, code..."
                  className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-xs border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
              </div>
            </div>

            {customerAccounts.filter((c) => {
              const q = refCustomerSearch.trim().toLowerCase();
              if (!q) return true;
              return (
                c.name.toLowerCase().includes(q) ||
                c.email.toLowerCase().includes(q) ||
                (c.phone || '').includes(q) ||
                (c.referralCode || '').toLowerCase().includes(q)
              );
            }).length === 0 ? (
              <p className="text-xs text-zinc-500 py-3">
                No registered customer accounts match your search.
              </p>
            ) : (
              <div className="divide-y divide-zinc-200">
                {customerAccounts
                  .filter((c) => {
                    const q = refCustomerSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      c.name.toLowerCase().includes(q) ||
                      c.email.toLowerCase().includes(q) ||
                      (c.phone || '').includes(q) ||
                      (c.referralCode || '').toLowerCase().includes(q)
                    );
                  })
                  .map((cust) => (
                    <div
                      key={cust.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-zinc-950">
                            {cust.name}
                          </span>
                          <span className="font-mono text-[11px] bg-stone-100 border border-zinc-200 px-2 py-0.5 rounded">
                            {cust.referralCode || 'N/A'}
                          </span>
                          {cust.referralSuspended && (
                            <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 font-semibold">
                              Suspended
                            </span>
                          )}
                        </div>
                        <p className="text-zinc-600">
                          {cust.email}
                          {cust.phone ? ` · +91 ${cust.phone}` : ''}
                          {cust.referredByCode ? ` · Joined via ${cust.referredByCode}` : ''}
                        </p>
                        <p className="text-zinc-700">
                          Available Wallet: <strong>{formatINR(cust.bonusBalance ?? 0)}</strong> ·
                          Total Earned: <strong>{formatINR(cust.totalBonusEarned ?? 0)}</strong>
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const nextSusp = !cust.referralSuspended;
                          const res = toggleUserReferralSuspension(
                            cust.id,
                            nextSusp,
                            nextSusp ? 'Suspended by Store Admin' : undefined
                          );
                          setRefActionMsg({
                            ok: res.ok,
                            text: res.ok
                              ? `${cust.name} referral account ${
                                  nextSusp ? 'suspended' : 'reinstated'
                                }.`
                              : res.error || 'Could not update referral status.',
                          });
                        }}
                        className={`min-h-[38px] px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                          cust.referralSuspended
                            ? 'border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800'
                            : 'border-red-300 bg-white text-red-700 hover:bg-red-50'
                        }`}
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>
                          {cust.referralSuspended ? 'Reinstate Referral' : 'Suspend Referral'}
                        </span>
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>

          {/* Bonus Wallet Transactions Ledger */}
          <div className="border border-zinc-200 rounded-2xl p-5 bg-white space-y-3.5">
            <div className="flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#2874F0]" />
              <h3 className="font-display text-lg font-bold text-zinc-950">
                Bonus Transactions Ledger ({bonusTransactions.length})
              </h3>
            </div>

            {bonusTransactions.length === 0 ? (
              <p className="text-xs text-zinc-500">
                No bonus credits, redemptions, or reversals recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-zinc-100 max-h-96 overflow-y-auto pr-1">
                {bonusTransactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="py-2.5 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-zinc-950">
                        {tx.userName} · {tx.type}
                      </p>
                      <p className="text-zinc-600 mt-0.5">{tx.note}</p>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        {formatDateIN(tx.createdAt)}
                        {tx.orderId ? ` · Order ${tx.orderId}` : ''} · Balance After:{' '}
                        {formatINR(tx.balanceAfter)}
                      </p>
                    </div>
                    <span
                      className={`font-bold tabular-nums shrink-0 ${
                        tx.direction === 'credit' ? 'text-emerald-700' : 'text-red-700'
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
    </div>
  );
}
