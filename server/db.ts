import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  BonusTransaction,
  Coupon,
  DeliveryBoyProfile,
  LuckyWheelSettings,
  LuckyWheelSpinRecord,
  MemberCard,
  MembershipCardConfig,
  Offer,
  Order,
  PaymentGatewayProvider,
  PaymentMethodsConfig,
  PaymentSettingsPublic,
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
  UserRole,
} from '../src/types/store.ts';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_LUCKY_WHEEL_SETTINGS,
  DEFAULT_MEMBER_CARD_CONFIG,
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_REFERRAL_SETTINGS,
  DEFAULT_STORE_SETTINGS,
  DEFAULT_UPI_SETTINGS,
  INITIAL_PRODUCTS,
} from './seedCatalog.ts';

export interface DbUserRow {
  id: string;
  name: string;
  username: string | null;
  email: string;
  phone: string | null;
  phone_verified: number;
  phone_verified_at: string | null;
  role: UserRole;
  password_hash: string;
  salt: string;
  saved_address_json: string | null;
  referral_code: string | null;
  referred_by_user_id: string | null;
  referred_by_code: string | null;
  joined_via_referral_at: string | null;
  referral_suspended: number;
  referral_suspension_reason: string | null;
  bonus_balance: number;
  total_bonus_earned: number;
  created_at: string;
}

export function hashSecret(secret: string, salt?: string): { hash: string; salt: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, usedSalt, 32).toString('hex');
  return { hash: derived, salt: usedSalt };
}

export function verifySecret(secret: string, salt: string, expectedHash: string): boolean {
  if (!secret || !salt || !expectedHash) return false;
  const computed = crypto.scryptSync(secret, salt, 32);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (computed.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(computed, expectedBuf);
}

export function dbUserToPublic(row: DbUserRow): PublicUser {
  let savedAddress: ShippingAddress | undefined;
  if (row.saved_address_json) {
    try {
      savedAddress = JSON.parse(row.saved_address_json) as ShippingAddress;
    } catch {
      savedAddress = undefined;
    }
  }
  return {
    id: row.id,
    name: row.name,
    username: row.username || undefined,
    email: row.email,
    phone: row.phone || undefined,
    phoneVerified: Boolean(row.phone_verified),
    phoneVerifiedAt: row.phone_verified_at || undefined,
    role: row.role,
    savedAddress,
    referralCode: row.referral_code || undefined,
    referredByUserId: row.referred_by_user_id || undefined,
    referredByCode: row.referred_by_code || undefined,
    joinedViaReferralAt: row.joined_via_referral_at || undefined,
    referralSuspended: Boolean(row.referral_suspended),
    referralSuspensionReason: row.referral_suspension_reason || undefined,
    bonusBalance: Math.max(0, Number(row.bonus_balance || 0)),
    totalBonusEarned: Math.max(0, Number(row.total_bonus_earned || 0)),
    createdAt: row.created_at,
  };
}

export function openDatabase(customPath?: string): DatabaseSync {
  const dbPath =
    customPath ||
    process.env.NIMO_DB_PATH ||
    path.resolve(process.cwd(), 'data', 'nimo_store.db');
  const dir = path.dirname(dbPath);
  fs.mkdirSync(dir, { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      name TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      data_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      rating INTEGER NOT NULL,
      comment TEXT NOT NULL,
      verified_purchase INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      username TEXT,
      email TEXT NOT NULL,
      phone TEXT,
      role TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      phone_verified INTEGER NOT NULL DEFAULT 0,
      phone_verified_at TEXT,
      saved_address_json TEXT,
      referral_code TEXT,
      referred_by_user_id TEXT,
      referred_by_code TEXT,
      joined_via_referral_at TEXT,
      referral_suspended INTEGER NOT NULL DEFAULT 0,
      referral_suspension_reason TEXT,
      bonus_balance INTEGER NOT NULL DEFAULT 0,
      total_bonus_earned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_customer_phone
      ON users(phone) WHERE role = 'customer' AND phone IS NOT NULL AND phone != '';

    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_customer_email
      ON users(LOWER(email)) WHERE role = 'customer' AND email IS NOT NULL AND email != '';

    CREATE INDEX IF NOT EXISTS idx_users_referral_code
      ON users(referral_code);

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS otp_challenges (
      id TEXT PRIMARY KEY,
      phone TEXT NOT NULL,
      provider TEXT,
      code_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      consumed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_recovery_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      email TEXT NOT NULL,
      token_hash TEXT UNIQUE NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      requested_ip TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS delivery_boys (
      id TEXT PRIMARY KEY,
      delivery_boy_id TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      mobile TEXT NOT NULL,
      email TEXT,
      address TEXT NOT NULL,
      profile_photo_url TEXT,
      aadhaar_masked TEXT NOT NULL,
      aadhaar_hash TEXT NOT NULL,
      aadhaar_salt TEXT NOT NULL,
      driving_licence_masked TEXT,
      approval_status TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      per_delivery_fee INTEGER NOT NULL DEFAULT 50,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS member_cards (
      id TEXT PRIMARY KEY,
      member_id TEXT UNIQUE NOT NULL,
      customer_id TEXT,
      customer_name TEXT NOT NULL,
      mobile TEXT NOT NULL,
      data_json TEXT NOT NULL,
      status TEXT NOT NULL,
      payment_status TEXT NOT NULL,
      upi_transaction_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS offers (
      id TEXT PRIMARY KEY,
      active INTEGER NOT NULL DEFAULT 1,
      data_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS coupons (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      assigned_user_id TEXT,
      assigned_member_card_id TEXT,
      status TEXT NOT NULL,
      data_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS coupon_redemptions (
      id TEXT PRIMARY KEY,
      coupon_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      order_id TEXT NOT NULL,
      redeemed_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_coupon_single_redemption
      ON coupon_redemptions(coupon_id, user_id);

    CREATE TABLE IF NOT EXISTS wheel_spins (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      slice_id TEXT NOT NULL,
      reward_label TEXT NOT NULL,
      reward_type TEXT NOT NULL,
      reward_value INTEGER NOT NULL,
      coupon_code TEXT,
      redeemed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reels (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      video_url TEXT NOT NULL,
      thumbnail_url TEXT,
      caption TEXT NOT NULL,
      likes_count INTEGER NOT NULL DEFAULT 0,
      shares_count INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reel_likes (
      reel_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (reel_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      customer_id TEXT,
      tracking_number TEXT UNIQUE,
      status TEXT NOT NULL,
      payment_status TEXT NOT NULL,
      upi_transaction_id TEXT,
      assigned_delivery_boy_id TEXT,
      data_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON orders(customer_id);

    CREATE TABLE IF NOT EXISTS referrals (
      id TEXT PRIMARY KEY,
      referrer_id TEXT NOT NULL,
      referee_id TEXT UNIQUE NOT NULL,
      status TEXT NOT NULL,
      qualifying_order_id TEXT,
      data_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bonus_transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      order_id TEXT,
      referral_id TEXT,
      type TEXT NOT NULL,
      direction TEXT NOT NULL,
      amount INTEGER NOT NULL,
      balance_after INTEGER NOT NULL,
      data_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tickets (
      id TEXT PRIMARY KEY,
      data_json TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tracking_seq (
      day_key TEXT PRIMARY KEY,
      seq INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payment_transactions (
      id TEXT PRIMARY KEY,
      checkout_intent_id TEXT UNIQUE NOT NULL,
      order_id TEXT,
      customer_id TEXT NOT NULL,
      gateway TEXT NOT NULL,
      gateway_order_id TEXT UNIQUE,
      gateway_payment_id TEXT UNIQUE,
      method TEXT NOT NULL,
      sub_method TEXT,
      upi_vpa TEXT,
      amount INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      status TEXT NOT NULL,
      failure_reason TEXT,
      refund_id TEXT,
      refund_amount INTEGER,
      refund_status TEXT,
      receipt_number TEXT,
      checkout_snapshot_json TEXT NOT NULL,
      gateway_response_json TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_ptx_customer_id ON payment_transactions(customer_id);
    CREATE INDEX IF NOT EXISTS idx_ptx_order_id ON payment_transactions(order_id);

    CREATE TABLE IF NOT EXISTS payment_gateway_secrets (
      id TEXT PRIMARY KEY,
      active_gateway TEXT NOT NULL DEFAULT 'razorpay',
      gateway_mode TEXT NOT NULL DEFAULT 'test',
      razorpay_key_id TEXT,
      razorpay_key_secret TEXT,
      razorpay_webhook_secret TEXT,
      cashfree_app_id TEXT,
      cashfree_secret_key TEXT,
      methods_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  const userCols = db.prepare(`PRAGMA table_info(users)`).all() as Array<{ name: string }>;
  if (!userCols.some((c) => c.name === 'username')) {
    db.exec(`ALTER TABLE users ADD COLUMN username TEXT;`);
  }
  if (!userCols.some((c) => c.name === 'phone_verified')) {
    db.exec(`ALTER TABLE users ADD COLUMN phone_verified INTEGER NOT NULL DEFAULT 1;`);
  }
  if (!userCols.some((c) => c.name === 'phone_verified_at')) {
    db.exec(`ALTER TABLE users ADD COLUMN phone_verified_at TEXT;`);
  }
  const otpCols = db.prepare(`PRAGMA table_info(otp_challenges)`).all() as Array<{ name: string }>;
  if (!otpCols.some((c) => c.name === 'provider')) {
    db.exec(`ALTER TABLE otp_challenges ADD COLUMN provider TEXT;`);
  }
  const orderCols = db.prepare(`PRAGMA table_info(orders)`).all() as Array<{ name: string }>;
  if (!orderCols.some((c) => c.name === 'checkout_intent_id')) {
    db.exec(`ALTER TABLE orders ADD COLUMN checkout_intent_id TEXT;`);
  }
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_checkout_intent
      ON orders(checkout_intent_id) WHERE checkout_intent_id IS NOT NULL AND checkout_intent_id != '';
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_admin_username
      ON users(LOWER(username)) WHERE role = 'admin' AND username IS NOT NULL AND username != '';
  `);

  seedInitialDefaults(db);
  return db;
}

function getSettingRaw<T>(db: DatabaseSync, key: string): T | null {
  const row = db.prepare('SELECT value_json FROM settings WHERE key = ?').get(key) as
    | { value_json: string }
    | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.value_json) as T;
  } catch {
    return null;
  }
}

export function setSetting<T>(db: DatabaseSync, key: string, value: T): void {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO settings (key, value_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
  ).run(key, JSON.stringify(value), now);
}

function seedInitialDefaults(db: DatabaseSync): void {
  const catCount = (
    db.prepare('SELECT COUNT(*) as cnt FROM categories').get() as { cnt: number }
  ).cnt;
  if (catCount === 0) {
    const insertCat = db.prepare(
      'INSERT OR IGNORE INTO categories (name, sort_order) VALUES (?, ?)'
    );
    DEFAULT_CATEGORIES.forEach((cat, idx) => insertCat.run(cat, idx));
  }

  const prodCount = (
    db.prepare('SELECT COUNT(*) as cnt FROM products').get() as { cnt: number }
  ).cnt;
  if (prodCount === 0) {
    const insertProd = db.prepare(
      'INSERT OR IGNORE INTO products (id, category, data_json, created_at) VALUES (?, ?, ?, ?)'
    );
    for (const prod of INITIAL_PRODUCTS) {
      insertProd.run(prod.id, prod.category, JSON.stringify(prod), prod.createdAt);
    }
  }

  if (!getSettingRaw<StoreSettings>(db, 'storeSettings')) {
    setSetting(db, 'storeSettings', DEFAULT_STORE_SETTINGS);
  }
  if (!getSettingRaw<UpiSettings>(db, 'upiSettings')) {
    setSetting(db, 'upiSettings', DEFAULT_UPI_SETTINGS);
  }
  if (!getSettingRaw<ReferralSettings>(db, 'referralSettings')) {
    setSetting(db, 'referralSettings', DEFAULT_REFERRAL_SETTINGS);
  }
  if (!getSettingRaw<MembershipCardConfig>(db, 'memberCardConfig')) {
    setSetting(db, 'memberCardConfig', DEFAULT_MEMBER_CARD_CONFIG);
  }
  if (!getSettingRaw<LuckyWheelSettings>(db, 'luckyWheelSettings')) {
    setSetting(db, 'luckyWheelSettings', DEFAULT_LUCKY_WHEEL_SETTINGS);
  }
  const gwSecretRow = db
    .prepare('SELECT id FROM payment_gateway_secrets WHERE id = ?')
    .get('default') as { id: string } | undefined;
  if (!gwSecretRow) {
    db.prepare(
      `INSERT INTO payment_gateway_secrets (id, active_gateway, gateway_mode, methods_json, updated_at)
       VALUES ('default', 'razorpay', 'test', ?, ?)`
    ).run(JSON.stringify(DEFAULT_PAYMENT_SETTINGS.methods), new Date().toISOString());
  }
}

export function runTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback errors
    }
    throw err;
  }
}

export function getStoreSettings(db: DatabaseSync): StoreSettings {
  return {
    ...DEFAULT_STORE_SETTINGS,
    ...(getSettingRaw<StoreSettings>(db, 'storeSettings') || {}),
  };
}

export function getUpiSettings(db: DatabaseSync): UpiSettings {
  return {
    ...DEFAULT_UPI_SETTINGS,
    ...(getSettingRaw<UpiSettings>(db, 'upiSettings') || {}),
  };
}

export function getReferralSettings(db: DatabaseSync): ReferralSettings {
  return {
    ...DEFAULT_REFERRAL_SETTINGS,
    ...(getSettingRaw<ReferralSettings>(db, 'referralSettings') || {}),
  };
}

export function getMemberCardConfig(db: DatabaseSync): MembershipCardConfig {
  return {
    ...DEFAULT_MEMBER_CARD_CONFIG,
    ...(getSettingRaw<MembershipCardConfig>(db, 'memberCardConfig') || {}),
  };
}

export function getLuckyWheelSettings(db: DatabaseSync): LuckyWheelSettings {
  const stored = getSettingRaw<LuckyWheelSettings>(db, 'luckyWheelSettings');
  return {
    ...DEFAULT_LUCKY_WHEEL_SETTINGS,
    ...(stored || {}),
    slices:
      stored?.slices && stored.slices.length > 0
        ? stored.slices
        : DEFAULT_LUCKY_WHEEL_SETTINGS.slices,
  };
}

export function listCategories(db: DatabaseSync): string[] {
  const rows = db
    .prepare('SELECT name FROM categories ORDER BY sort_order ASC, name ASC')
    .all() as { name: string }[];
  return rows.map((r) => r.name);
}

export function listProducts(db: DatabaseSync): Product[] {
  const rows = db
    .prepare('SELECT data_json FROM products ORDER BY created_at DESC')
    .all() as { data_json: string }[];
  return rows.map((r) => JSON.parse(r.data_json) as Product);
}

export function getProductById(db: DatabaseSync, id: string): Product | null {
  const row = db
    .prepare('SELECT data_json FROM products WHERE id = ?')
    .get(id) as { data_json: string } | undefined;
  return row ? (JSON.parse(row.data_json) as Product) : null;
}

export function listReviews(db: DatabaseSync): ProductReview[] {
  const rows = db
    .prepare('SELECT * FROM reviews ORDER BY created_at DESC')
    .all() as {
    id: string;
    product_id: string;
    author_name: string;
    rating: number;
    comment: string;
    verified_purchase: number;
    created_at: string;
  }[];
  return rows.map((r) => ({
    id: r.id,
    productId: r.product_id,
    authorName: r.author_name,
    rating: r.rating,
    comment: r.comment,
    verifiedPurchase: Boolean(r.verified_purchase),
    createdAt: r.created_at,
  }));
}

export function listOffers(db: DatabaseSync, onlyActive = false): Offer[] {
  const rows = (
    onlyActive
      ? db.prepare('SELECT data_json FROM offers WHERE active = 1 ORDER BY created_at DESC').all()
      : db.prepare('SELECT data_json FROM offers ORDER BY created_at DESC').all()
  ) as { data_json: string }[];
  return rows.map((r) => JSON.parse(r.data_json) as Offer);
}

export function listCoupons(db: DatabaseSync): Coupon[] {
  const rows = db
    .prepare('SELECT data_json FROM coupons ORDER BY created_at DESC')
    .all() as { data_json: string }[];
  const now = new Date().toISOString();
  return rows.map((r) => {
    const c = JSON.parse(r.data_json) as Coupon;
    if (c.status === 'UNUSED' && c.expiresAt && now > c.expiresAt) {
      return { ...c, status: 'EXPIRED' };
    }
    return c;
  });
}

export function listCouponsForCustomer(
  db: DatabaseSync,
  userId: string,
  memberCardIds: string[]
): Coupon[] {
  const all = listCoupons(db);
  return all.filter((c) => {
    if (c.assignedUserId) {
      return c.assignedUserId === userId;
    }
    if (c.assignedMemberCardId) {
      return memberCardIds.includes(c.assignedMemberCardId);
    }
    return false;
  });
}

export function listWheelSpins(db: DatabaseSync, userId?: string): LuckyWheelSpinRecord[] {
  const rows = (
    userId
      ? db
          .prepare('SELECT * FROM wheel_spins WHERE user_id = ? ORDER BY created_at DESC')
          .all(userId)
      : db.prepare('SELECT * FROM wheel_spins ORDER BY created_at DESC LIMIT 200').all()
  ) as {
    id: string;
    user_id: string;
    user_name: string;
    slice_id: string;
    reward_label: string;
    reward_type: LuckyWheelSpinRecord['rewardType'];
    reward_value: number;
    coupon_code: string | null;
    redeemed: number;
    created_at: string;
  }[];

  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    userName: r.user_name,
    sliceId: r.slice_id,
    rewardLabel: r.reward_label,
    rewardType: r.reward_type,
    rewardValue: r.reward_value,
    couponCode: r.coupon_code || undefined,
    redeemed: Boolean(r.redeemed),
    createdAt: r.created_at,
  }));
}

export function listReels(db: DatabaseSync, viewerUserId?: string, includeInactive = false): ProductReel[] {
  const rows = (
    includeInactive
      ? db.prepare('SELECT * FROM reels ORDER BY created_at DESC').all()
      : db.prepare('SELECT * FROM reels WHERE active = 1 ORDER BY created_at DESC').all()
  ) as {
    id: string;
    product_id: string;
    video_url: string;
    thumbnail_url: string | null;
    caption: string;
    likes_count: number;
    shares_count: number;
    active: number;
    created_at: string;
  }[];

  let likedSet = new Set<string>();
  if (viewerUserId) {
    const likeRows = db
      .prepare('SELECT reel_id FROM reel_likes WHERE user_id = ?')
      .all(viewerUserId) as { reel_id: string }[];
    likedSet = new Set(likeRows.map((l) => l.reel_id));
  }

  return rows.map((r) => ({
    id: r.id,
    productId: r.product_id,
    videoUrl: r.video_url,
    thumbnailUrl: r.thumbnail_url || undefined,
    caption: r.caption,
    likesCount: r.likes_count,
    sharesCount: r.shares_count,
    likedByMe: viewerUserId ? likedSet.has(r.id) : false,
    active: Boolean(r.active),
    createdAt: r.created_at,
  }));
}

export function listMemberCards(db: DatabaseSync): MemberCard[] {
  const rows = db
    .prepare('SELECT data_json FROM member_cards ORDER BY created_at DESC')
    .all() as { data_json: string }[];
  return rows.map((r) => JSON.parse(r.data_json) as MemberCard);
}

export function listDeliveryBoys(db: DatabaseSync, includeSensitiveHashes = false): DeliveryBoyProfile[] {
  const rows = db
    .prepare('SELECT * FROM delivery_boys ORDER BY created_at DESC')
    .all() as {
    id: string;
    delivery_boy_id: string;
    full_name: string;
    mobile: string;
    email: string | null;
    address: string;
    profile_photo_url: string | null;
    aadhaar_masked: string;
    aadhaar_hash: string;
    aadhaar_salt: string;
    driving_licence_masked: string | null;
    approval_status: DeliveryBoyProfile['approvalStatus'];
    is_active: number;
    per_delivery_fee: number;
    created_at: string;
    updated_at: string;
  }[];
  return rows.map((r) => ({
    id: r.id,
    deliveryBoyId: r.delivery_boy_id,
    fullName: r.full_name,
    mobile: r.mobile,
    email: r.email || undefined,
    address: r.address,
    profilePhotoUrl: r.profile_photo_url || undefined,
    aadhaarMasked: r.aadhaar_masked,
    ...(includeSensitiveHashes
      ? { aadhaarHash: r.aadhaar_hash, aadhaarSalt: r.aadhaar_salt }
      : {}),
    drivingLicenceMasked: r.driving_licence_masked || undefined,
    approvalStatus: r.approval_status,
    isActive: Boolean(r.is_active),
    perDeliveryFee: r.per_delivery_fee,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export function listOrders(db: DatabaseSync): Order[] {
  const rows = db
    .prepare('SELECT data_json FROM orders ORDER BY created_at DESC')
    .all() as { data_json: string }[];
  return rows.map((r) => JSON.parse(r.data_json) as Order);
}

export function listOrdersByCustomer(db: DatabaseSync, customerId: string): Order[] {
  const rows = db
    .prepare('SELECT data_json FROM orders WHERE customer_id = ? ORDER BY created_at DESC')
    .all(customerId) as { data_json: string }[];
  return rows.map((r) => JSON.parse(r.data_json) as Order);
}

export function listOrdersByDeliveryBoy(db: DatabaseSync, deliveryBoyId: string): Order[] {
  const rows = db
    .prepare(
      'SELECT data_json FROM orders WHERE assigned_delivery_boy_id = ? ORDER BY created_at DESC'
    )
    .all(deliveryBoyId) as { data_json: string }[];
  return rows.map((r) => JSON.parse(r.data_json) as Order);
}

export function listReferrals(db: DatabaseSync): ReferralRecord[] {
  const rows = db
    .prepare('SELECT data_json FROM referrals ORDER BY created_at DESC')
    .all() as { data_json: string }[];
  return rows.map((r) => JSON.parse(r.data_json) as ReferralRecord);
}

export function listBonusTransactions(db: DatabaseSync, userId?: string): BonusTransaction[] {
  const rows = (
    userId
      ? db
          .prepare(
            'SELECT data_json FROM bonus_transactions WHERE user_id = ? ORDER BY created_at DESC'
          )
          .all(userId)
      : db.prepare('SELECT data_json FROM bonus_transactions ORDER BY created_at DESC').all()
  ) as { data_json: string }[];
  return rows.map((r) => JSON.parse(r.data_json) as BonusTransaction);
}

export function listTickets(db: DatabaseSync): SupportTicket[] {
  const rows = db
    .prepare('SELECT data_json FROM tickets ORDER BY created_at DESC')
    .all() as { data_json: string }[];
  return rows.map((r) => JSON.parse(r.data_json) as SupportTicket);
}

export interface DbPaymentGatewayRow {
  id: string;
  active_gateway: PaymentGatewayProvider;
  gateway_mode: 'test' | 'live';
  razorpay_key_id: string | null;
  razorpay_key_secret: string | null;
  razorpay_webhook_secret: string | null;
  cashfree_app_id: string | null;
  cashfree_secret_key: string | null;
  methods_json: string;
  updated_at: string;
}

export interface ResolvedGatewayConfig {
  activeGateway: PaymentGatewayProvider;
  gatewayMode: 'test' | 'live';
  razorpayKeyId: string;
  razorpayKeySecret: string;
  razorpayWebhookSecret: string;
  razorpayFromEnv: boolean;
  cashfreeAppId: string;
  cashfreeSecretKey: string;
  cashfreeEnv: 'sandbox' | 'production';
  cashfreeFromEnv: boolean;
  methods: PaymentMethodsConfig;
}

function maskSecretHint(secret: string): string | undefined {
  const s = secret.trim();
  if (!s) return undefined;
  if (s.length <= 4) return '••••';
  return `••••••••${s.slice(-4)}`;
}

export function getResolvedGatewayConfig(db: DatabaseSync): ResolvedGatewayConfig {
  const row = db
    .prepare('SELECT * FROM payment_gateway_secrets WHERE id = ?')
    .get('default') as DbPaymentGatewayRow | undefined;

  let storedMethods = DEFAULT_PAYMENT_SETTINGS.methods;
  if (row?.methods_json) {
    try {
      storedMethods = {
        ...DEFAULT_PAYMENT_SETTINGS.methods,
        ...(JSON.parse(row.methods_json) as Partial<PaymentMethodsConfig>),
      };
    } catch {
      storedMethods = DEFAULT_PAYMENT_SETTINGS.methods;
    }
  }

  const envRzpId = process.env.RAZORPAY_KEY_ID?.trim() || '';
  const envRzpSecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
  const envRzpWebhook = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || '';
  const razorpayFromEnv = Boolean(envRzpId && envRzpSecret);

  const envCfId = process.env.CASHFREE_APP_ID?.trim() || '';
  const envCfSecret = process.env.CASHFREE_SECRET_KEY?.trim() || '';
  const cashfreeFromEnv = Boolean(envCfId && envCfSecret);
  const envCfMode =
    process.env.CASHFREE_ENV?.trim().toLowerCase() === 'production' ? 'production' : 'sandbox';

  const gatewayMode: 'test' | 'live' =
    row?.gateway_mode === 'live' || envCfMode === 'production' ? 'live' : 'test';

  return {
    activeGateway: row?.active_gateway === 'cashfree' ? 'cashfree' : 'razorpay',
    gatewayMode,
    razorpayKeyId: envRzpId || row?.razorpay_key_id?.trim() || '',
    razorpayKeySecret: envRzpSecret || row?.razorpay_key_secret?.trim() || '',
    razorpayWebhookSecret: envRzpWebhook || row?.razorpay_webhook_secret?.trim() || '',
    razorpayFromEnv,
    cashfreeAppId: envCfId || row?.cashfree_app_id?.trim() || '',
    cashfreeSecretKey: envCfSecret || row?.cashfree_secret_key?.trim() || '',
    cashfreeEnv: cashfreeFromEnv
      ? envCfMode
      : gatewayMode === 'live'
        ? 'production'
        : 'sandbox',
    cashfreeFromEnv,
    methods: storedMethods,
  };
}

export function getPublicPaymentSettings(
  db: DatabaseSync,
  includeAdminHints = false
): PaymentSettingsPublic {
  const cfg = getResolvedGatewayConfig(db);
  const razorpayConfigured = Boolean(cfg.razorpayKeyId && cfg.razorpayKeySecret);
  const cashfreeConfigured = Boolean(cfg.cashfreeAppId && cfg.cashfreeSecretKey);
  return {
    activeGateway: cfg.activeGateway,
    gatewayMode: cfg.gatewayMode,
    razorpayKeyId: cfg.razorpayKeyId,
    razorpayConfigured,
    razorpayWebhookConfigured: Boolean(cfg.razorpayWebhookSecret),
    cashfreeAppId: cfg.cashfreeAppId,
    cashfreeConfigured,
    cashfreeWebhookConfigured: Boolean(cfg.cashfreeSecretKey),
    methods: cfg.methods,
    configSource: {
      razorpayEnv: cfg.razorpayFromEnv,
      cashfreeEnv: cfg.cashfreeFromEnv,
    },
    ...(includeAdminHints
      ? {
          razorpaySecretHint: maskSecretHint(cfg.razorpayKeySecret),
          razorpayWebhookHint: maskSecretHint(cfg.razorpayWebhookSecret),
          cashfreeSecretHint: maskSecretHint(cfg.cashfreeSecretKey),
        }
      : {}),
  };
}

export interface DbPaymentTransactionRow {
  id: string;
  checkout_intent_id: string;
  order_id: string | null;
  customer_id: string;
  gateway: 'razorpay' | 'cashfree' | 'manual_upi' | 'cod';
  gateway_order_id: string | null;
  gateway_payment_id: string | null;
  method: PaymentTransaction['method'];
  sub_method: string | null;
  upi_vpa: string | null;
  amount: number;
  currency: string;
  status: PaymentTransaction['status'];
  failure_reason: string | null;
  refund_id: string | null;
  refund_amount: number | null;
  refund_status: PaymentTransaction['refundStatus'] | null;
  receipt_number: string | null;
  checkout_snapshot_json: string;
  gateway_response_json: string | null;
  created_at: string;
  updated_at: string;
}

export function mapPaymentTransactionRow(
  r: DbPaymentTransactionRow,
  userLookup?: Map<string, { name: string; phone?: string; email?: string }>
): PaymentTransaction {
  const userInfo = userLookup?.get(r.customer_id);
  return {
    id: r.id,
    checkoutIntentId: r.checkout_intent_id,
    orderId: r.order_id || undefined,
    customerId: r.customer_id,
    customerName: userInfo?.name,
    customerPhone: userInfo?.phone,
    customerEmail: userInfo?.email,
    gateway: r.gateway,
    gatewayOrderId: r.gateway_order_id || undefined,
    gatewayPaymentId: r.gateway_payment_id || undefined,
    method: r.method,
    subMethod: r.sub_method || undefined,
    upiVpa: r.upi_vpa || undefined,
    amount: r.amount,
    currency: r.currency,
    status: r.status,
    failureReason: r.failure_reason || undefined,
    refundId: r.refund_id || undefined,
    refundAmount: r.refund_amount ?? undefined,
    refundStatus: r.refund_status || undefined,
    receiptNumber: r.receipt_number || undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function listPaymentTransactions(
  db: DatabaseSync,
  customerId?: string
): PaymentTransaction[] {
  const userRows = db
    .prepare('SELECT id, name, phone, email FROM users')
    .all() as { id: string; name: string; phone: string | null; email: string }[];
  const userMap = new Map(
    userRows.map((u) => [
      u.id,
      { name: u.name, phone: u.phone || undefined, email: u.email || undefined },
    ])
  );
  const rows = (
    customerId
      ? db
          .prepare('SELECT * FROM payment_transactions WHERE customer_id = ? ORDER BY created_at DESC')
          .all(customerId)
      : db.prepare('SELECT * FROM payment_transactions ORDER BY created_at DESC').all()
  ) as unknown as DbPaymentTransactionRow[];
  return rows.map((r) => mapPaymentTransactionRow(r, userMap));
}

export function generateNextTrackingNumber(db: DatabaseSync): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const dayKey = `${y}${m}${d}`;

  const existing = db
    .prepare('SELECT seq FROM tracking_seq WHERE day_key = ?')
    .get(dayKey) as { seq: number } | undefined;
  const nextSeq = existing ? existing.seq + 1 : 1;
  db.prepare(
    `INSERT INTO tracking_seq (day_key, seq)
     VALUES (?, ?)
     ON CONFLICT(day_key) DO UPDATE SET seq = excluded.seq`
  ).run(dayKey, nextSeq);

  const suffix = String(nextSeq).padStart(4, '0');
  return `NIMO-${dayKey}-${suffix}`;
}

export function generateEstimatedDeliveryIso(daysAhead = 2): string {
  const target = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(target.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const REF_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateUniqueReferralCodeDb(db: DatabaseSync, name: string): string {
  const letters = name
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase()
    .slice(0, 3)
    .padEnd(2, 'X');
  for (let i = 0; i < 30; i += 1) {
    let suffix = '';
    for (let j = 0; j < 4; j += 1) {
      suffix += REF_CODE_CHARS[crypto.randomInt(0, REF_CODE_CHARS.length)];
    }
    const candidate = `NIMO${letters}${suffix}`;
    const hit = db
      .prepare('SELECT id FROM users WHERE UPPER(referral_code) = ?')
      .get(candidate) as { id: string } | undefined;
    if (!hit) return candidate;
  }
  return `NIMO${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export function generateUniqueCouponCodeDb(db: DatabaseSync, prefix = 'NIMO'): string {
  const cleanPrefix = prefix.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6) || 'NIMO';
  for (let i = 0; i < 30; i += 1) {
    let suffix = '';
    for (let j = 0; j < 6; j += 1) {
      suffix += REF_CODE_CHARS[crypto.randomInt(0, REF_CODE_CHARS.length)];
    }
    const code = `${cleanPrefix}-${suffix}`;
    const hit = db.prepare('SELECT id FROM coupons WHERE UPPER(code) = ?').get(code) as
      | { id: string }
      | undefined;
    if (!hit) return code;
  }
  return `${cleanPrefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}
