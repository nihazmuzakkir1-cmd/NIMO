import type {
  LuckyWheelSettings,
  MembershipCardConfig,
  PaymentSettingsPublic,
  Product,
  ReferralSettings,
  StoreSettings,
  UpiSettings,
} from '../src/types/store.ts';

export const DEFAULT_CATEGORIES: string[] = [
  'Shirts',
  'T-shirts',
  'Jeans',
  'Pants',
  'Shoes',
  'Others',
];

export const HERO_BANNER_IMAGE = '/src/assets/images/hero_nimo_fashion_1796307505478.jpg';

export const DEFAULT_UPI_QR_PATH =
  '/assets/aistudio/Screenshot_2026-12-03-20-05-25-419_com.phonepe.app-edit_d3e23532.jpg';

export const DEFAULT_UPI_SETTINGS: UpiSettings = {
  qrImageUrl: DEFAULT_UPI_QR_PATH,
  upiId: '',
  merchantName: 'Nimo Fashion',
};

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettingsPublic = {
  activeGateway: 'razorpay',
  gatewayMode: 'test',
  razorpayKeyId: '',
  razorpayConfigured: false,
  razorpayWebhookConfigured: false,
  cashfreeAppId: '',
  cashfreeConfigured: false,
  cashfreeWebhookConfigured: false,
  methods: {
    upi: true,
    gpay: true,
    phonepe: true,
    paytm: true,
    otherUpi: true,
    card: true,
    netbanking: true,
    cod: true,
    manualUpiQr: false,
  },
  configSource: {
    razorpayEnv: false,
    cashfreeEnv: false,
  },
};

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  appLogoUrl: '',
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

export const DEFAULT_MEMBER_CARD_CONFIG: MembershipCardConfig = {
  cardName: 'Nimo Privilege Card',
  subtitle: 'Exclusive annual member savings across all clothing & footwear',
  price: 151,
  discountPercent: 10,
  validityLabel: '1 Year Validity',
  eligibilityNote:
    'One active card per customer account or device. Details are locked after purchase; Admin approval activates benefits.',
  benefits: [
    'Flat 10% instant discount on every Nimo order',
    'Priority order verification & Goalpara dispatch',
    'Exclusive member-only offers & special coupon drops',
    'Valid for 1 full year across Shirts, T-shirts, Jeans, Pants, Shoes & Others',
  ],
};

export const DEFAULT_LUCKY_WHEEL_SETTINGS: LuckyWheelSettings = {
  enabled: true,
  dailySpinLimit: 1,
  minOrderAmount: 299,
  rewardExpiryDays: 14,
  maxDiscountAmount: 500,
  slices: [
    {
      id: 'slice-2pct',
      label: '2% OFF',
      type: 'percent_discount',
      value: 2,
      probabilityWeight: 28,
      color: '#2874F0',
      enabled: true,
    },
    {
      id: 'slice-10pct',
      label: '10% OFF',
      type: 'percent_discount',
      value: 10,
      probabilityWeight: 12,
      color: '#F59E0B',
      enabled: true,
    },
    {
      id: 'slice-3pct',
      label: '3% OFF',
      type: 'percent_discount',
      value: 3,
      probabilityWeight: 22,
      color: '#10B981',
      enabled: true,
    },
    {
      id: 'slice-20pct',
      label: '20% OFF',
      type: 'percent_discount',
      value: 20,
      probabilityWeight: 4,
      color: '#EC4899',
      enabled: true,
    },
    {
      id: 'slice-50bonus',
      label: '₹50 Bonus',
      type: 'wallet_bonus',
      value: 50,
      probabilityWeight: 7,
      color: '#8B5CF6',
      enabled: true,
    },
    {
      id: 'slice-20bonus',
      label: '₹20 Bonus',
      type: 'wallet_bonus',
      value: 20,
      probabilityWeight: 15,
      color: '#0EA5E9',
      enabled: true,
    },
    {
      id: 'slice-try',
      label: 'Try Again',
      type: 'try_again',
      value: 0,
      probabilityWeight: 12,
      color: '#475569',
      enabled: true,
    },
  ],
};

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'nimo-shirt-01',
    name: 'Pure Linen Resort Shirt',
    category: 'Shirts',
    price: 1999,
    compareAtPrice: 2499,
    description:
      'Breathable 100% European flax linen tailored for humid Indian summers. Features mother-of-pearl buttons, a relaxed camp-ready collar, and clean French seams.',
    fabricCare: '100% Pure Linen · Cold gentle wash · Dry in shade',
    imageUrl: '/src/assets/images/product_white_shirt_1796307506455.jpg',
    sizes: ['S', 'M', 'L', 'XL'],
    colors: [
      { name: 'Ivory Chalk', hex: '#F6F5F0' },
      { name: 'Sandstone', hex: '#D6CCBE' },
      { name: 'Obsidian', hex: '#18181B' },
    ],
    stock: 28,
    featured: true,
    isNewArrival: true,
    createdAt: '2026-11-28T10:00:00.000Z',
  },
  {
    id: 'nimo-tshirt-01',
    name: 'Heavyweight 260GSM Boxy Tee',
    category: 'T-shirts',
    price: 899,
    compareAtPrice: 1199,
    description:
      'Structured combed Indian cotton jersey knitted at 260 GSM for a crisp, boxy drape that holds its shape all day. Finished with a thick 1x1 ribbed crew collar.',
    fabricCare: '100% Combed Cotton (260 GSM) · Machine wash cold',
    imageUrl: '/src/assets/images/product_black_tshirt_1796307506467.jpg',
    sizes: ['S', 'M', 'L', 'XL'],
    colors: [
      { name: 'Jet Black', hex: '#111113' },
      { name: 'Bone White', hex: '#F4F4F0' },
      { name: 'Slate Ash', hex: '#52525B' },
    ],
    stock: 44,
    featured: true,
    isNewArrival: true,
    createdAt: '2026-11-29T10:00:00.000Z',
  },
  {
    id: 'nimo-jeans-01',
    name: 'Raw Selvedge Straight Jeans',
    category: 'Jeans',
    price: 2799,
    compareAtPrice: 3499,
    description:
      '13.5 oz indigo-dyed cotton denim with subtle red-line selvedge cuff detailing, antique brass rivets, and a clean mid-rise straight silhouette.',
    fabricCare: '100% Cotton Selvedge Denim · Wash inside out sparingly',
    imageUrl: '/src/assets/images/product_indigo_jeans_1796307506865.jpg',
    sizes: ['28', '30', '32', '34', '36'],
    colors: [
      { name: 'Raw Indigo', hex: '#1E293B' },
      { name: 'Washed Black', hex: '#27272A' },
    ],
    stock: 19,
    featured: true,
    isNewArrival: false,
    createdAt: '2026-11-25T10:00:00.000Z',
  },
  {
    id: 'nimo-pants-01',
    name: 'Pleated Stone Studio Chinos',
    category: 'Pants',
    price: 2199,
    compareAtPrice: 2699,
    description:
      'Double-pleated tailored trousers crafted from stretch cotton twill. Designed to transition effortlessly from office desks to evening plans.',
    fabricCare: '98% Cotton, 2% Elastane Twill · Warm iron safe',
    imageUrl: '/src/assets/images/product_chino_pants_1796307507792.jpg',
    sizes: ['28', '30', '32', '34', '36'],
    colors: [
      { name: 'Warm Stone', hex: '#C8B9A6' },
      { name: 'Charcoal', hex: '#27272A' },
      { name: 'Olive Moss', hex: '#4B5340' },
    ],
    stock: 24,
    featured: true,
    isNewArrival: true,
    createdAt: '2026-11-30T10:00:00.000Z',
  },
  {
    id: 'nimo-shoes-01',
    name: 'Court Full-Grain Sneakers',
    category: 'Shoes',
    price: 3499,
    compareAtPrice: 4299,
    description:
      'Minimalist low-top court sneakers constructed with supple full-grain leather uppers, cushioned OrthoLite insoles, and stitched Margom-style rubber cupsoles.',
    fabricCare: 'Full-Grain Leather Upper · Wipe with damp cloth',
    imageUrl: '/src/assets/images/product_court_shoes_1796307508459.jpg',
    sizes: ['UK 7', 'UK 8', 'UK 9', 'UK 10'],
    colors: [
      { name: 'Chalk / Obsidian', hex: '#EFECE6' },
      { name: 'Triple Black', hex: '#18181B' },
    ],
    stock: 15,
    featured: true,
    isNewArrival: false,
    createdAt: '2026-11-24T10:00:00.000Z',
  },
  {
    id: 'nimo-shirt-02',
    name: 'Oxford Weave Button-Down',
    category: 'Shirts',
    price: 1699,
    compareAtPrice: 2199,
    description:
      'Crisp yarn-dyed Oxford cotton shirt with a softly structured button-down collar and curved hem. Pre-washed for zero shrinkage.',
    fabricCare: '100% Organic Cotton Oxford · Machine wash warm',
    imageUrl: 'svg:shirt-oxford',
    sizes: ['S', 'M', 'L', 'XL'],
    colors: [
      { name: 'Sky Oxford', hex: '#CBD5E1' },
      { name: 'Crisp White', hex: '#F8FAFC' },
      { name: 'Deep Navy', hex: '#1E293B' },
    ],
    stock: 32,
    featured: false,
    isNewArrival: true,
    createdAt: '2026-12-01T10:00:00.000Z',
  },
  {
    id: 'nimo-tshirt-02',
    name: 'Supima Drop-Shoulder Tee',
    category: 'T-shirts',
    price: 799,
    description:
      'Ultra-soft long-staple Supima cotton tee with dropped shoulders and clean tonal neck binding for effortless everyday layering.',
    fabricCare: '100% Supima Cotton · Gentle wash · Do not tumble dry',
    imageUrl: 'svg:tshirt-supima',
    sizes: ['S', 'M', 'L', 'XL'],
    colors: [
      { name: 'Oatmeal', hex: '#E7E5E4' },
      { name: 'Forest', hex: '#28362B' },
      { name: 'Graphite', hex: '#3F3F46' },
    ],
    stock: 50,
    featured: false,
    isNewArrival: false,
    createdAt: '2026-11-20T10:00:00.000Z',
  },
  {
    id: 'nimo-jeans-02',
    name: 'Washed Charcoal Tapered Jeans',
    category: 'Jeans',
    price: 2499,
    compareAtPrice: 2999,
    description:
      'Enzyme-washed comfort-stretch denim cut with room in the thigh and a clean taper below the knee. Ideal for pairing with low-top sneakers.',
    fabricCare: '99% Cotton, 1% Elastane · Wash separately',
    imageUrl: 'svg:jeans-tapered',
    sizes: ['28', '30', '32', '34', '36'],
    colors: [
      { name: 'Charcoal Fade', hex: '#3F3F46' },
      { name: 'Mid Blue', hex: '#475569' },
    ],
    stock: 22,
    featured: false,
    isNewArrival: true,
    createdAt: '2026-12-01T12:00:00.000Z',
  },
  {
    id: 'nimo-pants-02',
    name: 'Relaxed Twill Utility Pants',
    category: 'Pants',
    price: 2299,
    description:
      'Architectural straight-leg utility pants with concealed elasticated back waist, articulated knee pleats, and deep side pockets.',
    fabricCare: '100% Brushed Cotton Twill · Cold wash',
    imageUrl: 'svg:pants-utility',
    sizes: ['28', '30', '32', '34'],
    colors: [
      { name: 'Espresso', hex: '#3C2F2F' },
      { name: 'Slate', hex: '#334155' },
    ],
    stock: 16,
    featured: false,
    isNewArrival: false,
    createdAt: '2026-11-22T10:00:00.000Z',
  },
  {
    id: 'nimo-shoes-02',
    name: 'Suede & Mesh City Runners',
    category: 'Shoes',
    price: 3899,
    compareAtPrice: 4699,
    description:
      'Lightweight everyday runner combining Italian-style split suede overlays, breathable open-weave mesh, and a high-rebound EVA midsole.',
    fabricCare: 'Suede & Technical Mesh · Use dry suede brush',
    imageUrl: 'svg:shoes-runner',
    sizes: ['UK 7', 'UK 8', 'UK 9', 'UK 10'],
    colors: [
      { name: 'Stone / Cream', hex: '#D6D3D1' },
      { name: 'Obsidian / Grey', hex: '#27272A' },
    ],
    stock: 12,
    featured: false,
    isNewArrival: true,
    createdAt: '2026-12-02T09:00:00.000Z',
  },
];
