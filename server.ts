import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import nodemailer from 'nodemailer';
import Razorpay from 'razorpay';
import { createServer as createViteServer } from 'vite';
import type {
  BonusTransaction,
  CartItem,
  Coupon,
  CouponStatus,
  DeliveryAssignmentStatus,
  DeliveryBoyProfile,
  LuckyWheelSettings,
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
  PaymentStatus,
  PaymentTransaction,
  Product,
  ProductReel,
  ProductReview,
  ReferralRecord,
  ReferralSettings,
  ShippingAddress,
  StoreSettings,
  SupportTicket,
  UpiSettings,
  WheelStatusInfo,
} from './src/types/store.ts';
import {
  addOneYearIsoDate,
  getTodayIsoDate,
  isGoalparaDistrictAddress,
  isMemberCardCurrentlyValid,
  isSafeExternalUrl,
  isSafeImageSource,
  isValidEmailAddress,
  isValidIndianMobile,
  isValidIndianPinCode,
  isValidUpiId,
  normalizeIndianMobile,
} from './src/utils/format.ts';
import {
  type CheckoutSnapshot,
  createOrderAtomically,
  evaluateCouponOnItems,
  evaluateOrderPricing,
  finalizeCapturedPaymentTransaction,
  getPublicUsersForAdmin,
  pickWeightedSlice,
  syncOrderLifecycleInDb,
  validateUpiForDb,
} from './server/business.ts';
import {
  type DbPaymentTransactionRow,
  type DbUserRow,
  dbUserToPublic,
  generateEstimatedDeliveryIso,
  generateNextTrackingNumber,
  generateUniqueCouponCodeDb,
  generateUniqueReferralCodeDb,
  getLuckyWheelSettings,
  getMemberCardConfig,
  getProductById,
  getPublicPaymentSettings,
  getReferralSettings,
  getResolvedGatewayConfig,
  getStoreSettings,
  getUpiSettings,
  hashSecret,
  listBonusTransactions,
  listCategories,
  listCoupons,
  listCouponsForCustomer,
  listDeliveryBoys,
  listMemberCards,
  listOffers,
  listOrders,
  listOrdersByCustomer,
  listOrdersByDeliveryBoy,
  listPaymentTransactions,
  listProducts,
  listReels,
  listReferrals,
  listReviews,
  listTickets,
  listWheelSpins,
  mapPaymentTransactionRow,
  openDatabase,
  type ResolvedGatewayConfig,
  runTransaction,
  setSetting,
  verifySecret,
} from './server/db.ts';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_STORE_SETTINGS,
  INITIAL_PRODUCTS,
} from './server/seedCatalog.ts';

const PORT = 3000;
const SESSION_COOKIE_NAME = 'nimo_sid';
const UPLOAD_DIR = path.resolve(process.cwd(), 'data', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED_IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg']);
const ALLOWED_VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov', '.m4v']);

const EXT_TO_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/mp4',
};

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function setSessionCookie(req: express.Request, res: express.Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'Max-Age=2592000',
  ];
  if (isHttps) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: express.Request, res: express.Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (isHttps) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function saveBase64MediaFile(params: {
  fileName: string;
  mimeType?: string;
  dataBase64: string;
  allowVideo: boolean;
  maxBytes: number;
}): { ok: true; url: string; fileName: string } | { ok: false; error: string } {
  const baseName = path.basename(params.fileName || 'upload.bin');
  const rawExt = path.extname(baseName).toLowerCase();
  const isImg = ALLOWED_IMAGE_EXTS.has(rawExt);
  const isVid = params.allowVideo && ALLOWED_VIDEO_EXTS.has(rawExt);
  if (!isImg && !isVid) {
    return {
      ok: false,
      error: params.allowVideo
        ? 'Unsupported file type. Upload PNG, JPG, WEBP, SVG, MP4, WEBM, or MOV.'
        : 'Unsupported image type. Upload PNG, JPG, JPEG, WEBP, or SVG.',
    };
  }

  let cleanB64 = (params.dataBase64 || '').trim();
  const commaIdx = cleanB64.indexOf(',');
  if (commaIdx !== -1 && cleanB64.slice(0, commaIdx).includes(';base64')) {
    cleanB64 = cleanB64.slice(commaIdx + 1);
  }
  if (!cleanB64) {
    return { ok: false, error: 'Empty upload payload.' };
  }

  const buffer = Buffer.from(cleanB64, 'base64');
  if (buffer.length === 0 || buffer.length > params.maxBytes) {
    return {
      ok: false,
      error: `File exceeds maximum allowed size (${Math.round(
        params.maxBytes / (1024 * 1024)
      )} MB).`,
    };
  }

  const safeSlug = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}${rawExt}`;
  const resolved = path.resolve(UPLOAD_DIR, safeSlug);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) {
    return { ok: false, error: 'Invalid upload destination.' };
  }
  fs.writeFileSync(resolved, buffer);
  return { ok: true, url: `/uploads/${safeSlug}`, fileName: safeSlug };
}

function getLocalDayBoundsIso(): { dayStartIso: string; nextDayStartIso: string; dayStr: string } {
  const now = new Date();
  // Use IST (UTC+5:30) day boundaries so Indian customers reset cleanly at midnight IST
  const istOffsetMs = 330 * 60 * 1000;
  const istNow = new Date(now.getTime() + istOffsetMs);
  const y = istNow.getUTCFullYear();
  const m = String(istNow.getUTCMonth() + 1).padStart(2, '0');
  const d = String(istNow.getUTCDate()).padStart(2, '0');
  const dayStr = `${y}-${m}-${d}`;
  const startUtcMs = Date.UTC(y, istNow.getUTCMonth(), istNow.getUTCDate(), 0, 0, 0) - istOffsetMs;
  const nextUtcMs = startUtcMs + 24 * 60 * 60 * 1000;
  return {
    dayStartIso: new Date(startUtcMs).toISOString(),
    nextDayStartIso: new Date(nextUtcMs).toISOString(),
    dayStr,
  };
}

type OtpProviderConfig =
  | {
      mode: 'msg91';
      authKey: string;
      templateId: string;
      senderId?: string;
      baseUrl: string;
    }
  | {
      mode: 'twilio_verify';
      accountSid: string;
      authToken: string;
      verifyServiceSid: string;
      baseUrl: string;
    }
  | {
      mode: 'sms_gateway';
      url: string;
      apiKey?: string;
    }
  | null;

function isValidOtpServiceUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (process.env.NODE_ENV === 'production') {
      return parsed.protocol === 'https:';
    }
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function getOtpProviderConfig(): OtpProviderConfig {
  const msg91AuthKey = process.env.MSG91_AUTH_KEY?.trim();
  const msg91TemplateId = process.env.MSG91_TEMPLATE_ID?.trim();
  if (msg91AuthKey && msg91TemplateId) {
    const customMsg91Base = process.env.MSG91_BASE_URL?.trim();
    const baseUrl =
      process.env.NODE_ENV !== 'production' &&
      customMsg91Base &&
      isValidOtpServiceUrl(customMsg91Base)
        ? customMsg91Base.replace(/\/+$/, '')
        : 'https://control.msg91.com/api/v5';
    return {
      mode: 'msg91',
      authKey: msg91AuthKey,
      templateId: msg91TemplateId,
      senderId: process.env.MSG91_SENDER_ID?.trim() || undefined,
      baseUrl,
    };
  }

  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const verifyServiceSid = process.env.TWILIO_VERIFY_SERVICE_SID?.trim();
  if (accountSid && authToken && verifyServiceSid) {
    const customBase = process.env.TWILIO_VERIFY_BASE_URL?.trim();
    const baseUrl =
      process.env.NODE_ENV !== 'production' && customBase && isValidOtpServiceUrl(customBase)
        ? customBase.replace(/\/+$/, '')
        : 'https://verify.twilio.com/v2';
    return {
      mode: 'twilio_verify',
      accountSid,
      authToken,
      verifyServiceSid,
      baseUrl,
    };
  }

  const smsGatewayUrl = process.env.SMS_GATEWAY_URL?.trim();
  if (smsGatewayUrl && isValidOtpServiceUrl(smsGatewayUrl)) {
    const apiKey =
      process.env.SMS_GATEWAY_API_KEY?.trim() ||
      process.env.SMS_GATEWAY_AUTH_TOKEN?.trim() ||
      undefined;
    return {
      mode: 'sms_gateway',
      url: smsGatewayUrl,
      apiKey,
    };
  }

  return null;
}

const AUTHORIZED_ADMIN_RECOVERY_EMAIL = 'nihazmuzakkir1@gmail.com';

type EmailProviderConfig =
  | {
      mode: 'smtp' | 'gmail';
      host: string;
      port: number;
      secure: boolean;
      user: string;
      pass: string;
      from: string;
      allowSelfSigned: boolean;
    }
  | {
      mode: 'resend';
      apiKey: string;
      from: string;
    }
  | null;

function getEmailProviderConfig(): EmailProviderConfig {
  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  if (smtpHost && smtpUser && smtpPass) {
    const port = Number(process.env.SMTP_PORT?.trim() || 587);
    const secure =
      process.env.SMTP_SECURE?.trim() === 'true' || port === 465;
    return {
      mode: 'smtp',
      host: smtpHost,
      port: Number.isFinite(port) && port > 0 ? port : 587,
      secure,
      user: smtpUser,
      pass: smtpPass,
      from: process.env.SMTP_FROM?.trim() || process.env.EMAIL_FROM?.trim() || smtpUser,
      allowSelfSigned:
        process.env.NODE_ENV !== 'production' &&
        process.env.SMTP_ALLOW_SELF_SIGNED === 'true',
    };
  }

  const gmailUser = process.env.GMAIL_USER?.trim();
  const gmailPass = process.env.GMAIL_APP_PASSWORD?.trim();
  if (gmailUser && gmailPass) {
    return {
      mode: 'gmail',
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      user: gmailUser,
      pass: gmailPass,
      from: process.env.SMTP_FROM?.trim() || process.env.EMAIL_FROM?.trim() || gmailUser,
      allowSelfSigned: false,
    };
  }

  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  if (resendApiKey) {
    return {
      mode: 'resend',
      apiKey: resendApiKey,
      from:
        process.env.EMAIL_FROM?.trim() ||
        process.env.SMTP_FROM?.trim() ||
        'NIMO Fashion Security <onboarding@resend.dev>',
    };
  }

  return null;
}

function resolveSafeAppBaseUrl(req: express.Request): string {
  const configured = process.env.APP_BASE_URL?.trim();
  if (configured) {
    try {
      const u = new URL(configured);
      if (u.protocol === 'https:' || (process.env.NODE_ENV !== 'production' && u.protocol === 'http:')) {
        return `${u.protocol}//${u.host}`;
      }
    } catch {
      // Ignore malformed APP_BASE_URL
    }
  }
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
    .split(',')[0]
    .trim();
  const safeHost = /^[a-z0-9.-]+(:\d{1,5})?$/i.test(rawHost) ? rawHost : 'localhost:3000';
  const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const safeProto = rawProto === 'http' || rawProto === 'https' ? rawProto : 'https';
  return `${safeProto}://${safeHost}`;
}

async function sendAdminRecoveryEmail(
  provider: Exclude<EmailProviderConfig, null>,
  options: {
    to: string;
    subject: string;
    text: string;
    html: string;
  }
): Promise<void> {
  if (provider.mode === 'resend') {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${provider.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: provider.from,
        to: [options.to],
        subject: options.subject,
        text: options.text,
        html: options.html,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) {
      let msg = 'Email delivery provider rejected the recovery message.';
      try {
        const parsed = (await resp.json()) as { message?: string };
        if (parsed?.message) msg = parsed.message;
      } catch {
        // Ignore parse failure
      }
      throw new Error(msg);
    }
    return;
  }

  const transporter = nodemailer.createTransport({
    host: provider.host,
    port: provider.port,
    secure: provider.secure,
    auth: {
      user: provider.user,
      pass: provider.pass,
    },
    ...(provider.allowSelfSigned ? { tls: { rejectUnauthorized: false } } : {}),
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 10000,
  });

  await transporter.sendMail({
    from: provider.from,
    to: options.to,
    subject: options.subject,
    text: options.text,
    html: options.html,
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function createNimoApp(customDbPath?: string) {
  const db = openDatabase(customDbPath);
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(
    express.json({
      limit: '55mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );

  // CSRF check on cookie-authenticated mutating API requests when Bearer header is absent
  app.use('/api', (req, res, next) => {
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      next();
      return;
    }
    if (req.path.startsWith('/webhooks/')) {
      next();
      return;
    }
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      next();
      return;
    }
    const cookies = parseCookies(req.headers.cookie);
    if (!cookies[SESSION_COOKIE_NAME]) {
      next();
      return;
    }
    const xrw = req.headers['x-requested-with'];
    const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
    const originHeader = (req.headers.origin || req.headers.referer || '').toString();
    let sameOrigin = false;
    if (originHeader && host) {
      try {
        sameOrigin = new URL(originHeader).host === host;
      } catch {
        sameOrigin = false;
      }
    }
    if (xrw === 'NIMO-SPA' || sameOrigin) {
      next();
      return;
    }
    res.status(403).json({ ok: false, error: 'Cross-site request blocked.' });
  });

  const deliveryPhotoRateLimit = new Map<string, number[]>();
  const adminLoginRateLimit = new Map<string, number[]>();
  const customerLoginIpRateLimit = new Map<string, number[]>();
  const customerRegisterIpRateLimit = new Map<string, number[]>();
  const deliveryLoginIpRateLimit = new Map<string, number[]>();
  const otpRequestIpRateLimit = new Map<string, number[]>();
  const otpVerifyIpRateLimit = new Map<string, number[]>();
  const adminRecoveryIpRateLimit = new Map<string, number[]>();
  const adminRecoveryResetIpRateLimit = new Map<string, number[]>();
  const paymentCreateRateLimit = new Map<string, number[]>();
  const paymentVerifyRateLimit = new Map<string, number[]>();
  let lastAdminRecoverySentMs = 0;

  function checkAndRecordIpWindow(
    map: Map<string, number[]>,
    key: string,
    maxCount: number,
    windowMs: number
  ): boolean {
    const now = Date.now();
    const fresh = (map.get(key) || []).filter((t) => now - t < windowMs);
    if (fresh.length >= maxCount) {
      map.set(key, fresh);
      return false;
    }
    fresh.push(now);
    map.set(key, fresh);
    return true;
  }

  function getSessionFromRequest(req: express.Request): {
    token: string;
    user: DbUserRow;
  } | null {
    const authHeader = req.headers.authorization;
    let token = '';
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    }
    if (!token) {
      const cookies = parseCookies(req.headers.cookie);
      token = cookies[SESSION_COOKIE_NAME] || '';
    }
    if (!token) return null;

    const sessRow = db
      .prepare('SELECT token, user_id, expires_at FROM sessions WHERE token = ?')
      .get(token) as { token: string; user_id: string; expires_at: string } | undefined;
    if (!sessRow) return null;

    if (new Date().toISOString() > sessRow.expires_at) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
      return null;
    }

    const userRow = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(sessRow.user_id) as unknown as DbUserRow | undefined;
    if (!userRow) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
      return null;
    }
    return { token, user: userRow };
  }

  function createSessionForUser(
    req: express.Request,
    res: express.Response,
    user: DbUserRow
  ): string {
    const token = crypto.randomBytes(32).toString('hex');
    const now = new Date();
    const expires = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    db.prepare(
      'INSERT INTO sessions (token, user_id, role, expires_at, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(token, user.id, user.role, expires.toISOString(), now.toISOString());
    setSessionCookie(req, res, token);
    return token;
  }

  function requireAuth(
    req: express.Request,
    res: express.Response
  ): { token: string; user: DbUserRow } | null {
    const sess = getSessionFromRequest(req);
    if (!sess) {
      res.status(401).json({ ok: false, error: 'Please sign in to continue.' });
      return null;
    }
    return sess;
  }

  function requireAdmin(
    req: express.Request,
    res: express.Response
  ): { token: string; user: DbUserRow } | null {
    const sess = requireAuth(req, res);
    if (!sess) return null;
    if (sess.user.role !== 'admin') {
      res.status(403).json({ ok: false, error: 'Admin access required.' });
      return null;
    }
    return sess;
  }

  function requireCustomer(
    req: express.Request,
    res: express.Response
  ): { token: string; user: DbUserRow } | null {
    const sess = requireAuth(req, res);
    if (!sess) return null;
    if (sess.user.role !== 'customer') {
      res.status(403).json({
        ok: false,
        error: 'Please sign in with a customer account to continue.',
      });
      return null;
    }
    return sess;
  }

  function buildWheelStatusForUser(userId?: string): WheelStatusInfo {
    const wheelSettings = getLuckyWheelSettings(db);
    if (!userId) {
      return {
        enabled: wheelSettings.enabled,
        dailySpinLimit: wheelSettings.dailySpinLimit,
        spinsUsedToday: 0,
        remainingSpinsToday: wheelSettings.enabled ? wheelSettings.dailySpinLimit : 0,
        canSpin: false,
        secondsUntilNextSpin: 0,
        nextSpinAtIso: null,
      };
    }

    const { dayStartIso, nextDayStartIso } = getLocalDayBoundsIso();
    const countRow = db
      .prepare(
        'SELECT COUNT(*) as cnt FROM wheel_spins WHERE user_id = ? AND created_at >= ? AND created_at < ?'
      )
      .get(userId, dayStartIso, nextDayStartIso) as { cnt: number };

    const used = Number(countRow?.cnt || 0);
    const limit = Math.max(1, Math.floor(wheelSettings.dailySpinLimit || 1));
    const remaining = Math.max(0, limit - used);
    const secondsUntil =
      remaining === 0
        ? Math.max(0, Math.floor((new Date(nextDayStartIso).getTime() - Date.now()) / 1000))
        : 0;

    return {
      enabled: wheelSettings.enabled,
      dailySpinLimit: limit,
      spinsUsedToday: used,
      remainingSpinsToday: wheelSettings.enabled ? remaining : 0,
      canSpin: wheelSettings.enabled && remaining > 0,
      secondsUntilNextSpin: secondsUntil,
      nextSpinAtIso: remaining === 0 ? nextDayStartIso : null,
    };
  }

  // Serve uploaded media safely
  app.get('/uploads/:fileName', (req, res) => {
    const safeName = path.basename(req.params.fileName || '');
    const ext = path.extname(safeName).toLowerCase();
    if (!ALLOWED_IMAGE_EXTS.has(ext) && !ALLOWED_VIDEO_EXTS.has(ext)) {
      res.status(404).end();
      return;
    }
    const target = path.resolve(UPLOAD_DIR, safeName);
    if (!target.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(target)) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', EXT_TO_MIME[ext] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'public, max-age=604800');
    res.sendFile(target);
  });

  // Bootstrap Endpoint: Strict Role-Scoped Data Isolation
  app.get('/api/bootstrap', (req, res) => {
    const sess = getSessionFromRequest(req);
    const user = sess?.user || null;
    const adminRow = db
      .prepare(`SELECT id FROM users WHERE role = 'admin' LIMIT 1`)
      .get() as { id: string } | undefined;
    const hasAdminAccount = Boolean(adminRow);
    const hasEnvAdminPasscode = Boolean(process.env.ADMIN_PASSCODE?.trim());
    const otpProvider = getOtpProviderConfig();
    const otpProviderConfigured = Boolean(otpProvider);
    const otpProviderName = otpProvider ? otpProvider.mode : null;
    const emailProviderConfigured = Boolean(getEmailProviderConfig());

    const products = listProducts(db);
    const categories = listCategories(db);
    const reviews = listReviews(db);
    const storeSettings = getStoreSettings(db);
    const upiSettings = getUpiSettings(db);
    const referralSettings = getReferralSettings(db);
    const memberCardConfig = getMemberCardConfig(db);
    const luckyWheelSettings = getLuckyWheelSettings(db);
    const reels = listReels(db, user?.id, user?.role === 'admin');
    const activeOffers = listOffers(db, true);
    const paymentSettings = getPublicPaymentSettings(db, user?.role === 'admin');

    if (!user) {
      res.json({
        ok: true,
        currentUser: null,
        hasAdminAccount,
        hasEnvAdminPasscode,
        otpProviderConfigured,
        otpProviderName,
        emailProviderConfigured,
        products,
        categories,
        reviews,
        storeSettings,
        upiSettings,
        paymentSettings,
        paymentTransactions: [],
        referralSettings,
        memberCardConfig,
        luckyWheelSettings,
        reels,
        offers: activeOffers,
        orders: [],
        memberCards: [],
        coupons: [],
        wheelSpins: [],
        wheelStatus: buildWheelStatusForUser(undefined),
        deliveryBoys: [],
        referrals: [],
        bonusTransactions: [],
        customerAccounts: [],
        tickets: [],
      });
      return;
    }

    if (user.role === 'admin') {
      res.json({
        ok: true,
        currentUser: dbUserToPublic(user),
        hasAdminAccount,
        hasEnvAdminPasscode,
        otpProviderConfigured,
        otpProviderName,
        emailProviderConfigured,
        products,
        categories,
        reviews,
        storeSettings,
        upiSettings,
        paymentSettings,
        paymentTransactions: listPaymentTransactions(db),
        referralSettings,
        memberCardConfig,
        luckyWheelSettings,
        reels,
        offers: listOffers(db, false),
        orders: listOrders(db),
        memberCards: listMemberCards(db),
        coupons: listCoupons(db),
        wheelSpins: listWheelSpins(db),
        wheelStatus: buildWheelStatusForUser(user.id),
        deliveryBoys: listDeliveryBoys(db, false),
        referrals: listReferrals(db),
        bonusTransactions: listBonusTransactions(db),
        customerAccounts: getPublicUsersForAdmin(db),
        tickets: listTickets(db),
      });
      return;
    }

    if (user.role === 'delivery') {
      const myProfile = listDeliveryBoys(db, false).find((d) => d.id === user.id);
      const isApprovedAndActive = Boolean(
        myProfile && myProfile.approvalStatus === 'Approved' && myProfile.isActive
      );
      const assignedOrders = isApprovedAndActive ? listOrdersByDeliveryBoy(db, user.id) : [];
      res.json({
        ok: true,
        currentUser: dbUserToPublic(user),
        hasAdminAccount,
        hasEnvAdminPasscode,
        otpProviderConfigured,
        otpProviderName,
        emailProviderConfigured,
        products,
        categories,
        reviews,
        storeSettings,
        upiSettings,
        paymentSettings,
        paymentTransactions: [],
        referralSettings,
        memberCardConfig,
        luckyWheelSettings,
        reels,
        offers: activeOffers,
        orders: assignedOrders,
        memberCards: [],
        coupons: [],
        wheelSpins: [],
        wheelStatus: buildWheelStatusForUser(user.id),
        deliveryBoys: myProfile ? [myProfile] : [],
        referrals: [],
        bonusTransactions: [],
        customerAccounts: [],
        tickets: [],
      });
      return;
    }

    // Authenticated Customer: Strictly scoped ONLY to their user.id
    const myOrders = listOrdersByCustomer(db, user.id);
    const allCards = listMemberCards(db);
    const myCards = allCards.filter(
      (c) => c.customerId === user.id || (user.phone && c.mobile === user.phone)
    );
    const myCardIds = myCards.map((c) => c.memberId);
    const myCoupons = listCouponsForCustomer(db, user.id, myCardIds);
    const mySpins = listWheelSpins(db, user.id);
    const myReferrals = listReferrals(db).filter(
      (r) => r.referrerId === user.id || r.refereeId === user.id
    );
    const myBonusTx = listBonusTransactions(db, user.id);

    res.json({
      ok: true,
      currentUser: dbUserToPublic(user),
      hasAdminAccount,
      hasEnvAdminPasscode,
      otpProviderConfigured,
      otpProviderName,
      emailProviderConfigured,
      products,
      categories,
      reviews,
      storeSettings,
      upiSettings,
      paymentSettings,
      paymentTransactions: listPaymentTransactions(db, user.id),
      referralSettings,
      memberCardConfig,
      luckyWheelSettings,
      reels,
      offers: activeOffers,
      orders: myOrders,
      memberCards: myCards,
      coupons: myCoupons,
      wheelSpins: mySpins,
      wheelStatus: buildWheelStatusForUser(user.id),
      deliveryBoys: [],
      referrals: myReferrals,
      bonusTransactions: myBonusTx,
      customerAccounts: [],
      tickets: [],
    });
  });

  // Public Member Card Validity Check (masked output only)
  app.get('/api/member-cards/verify', (req, res) => {
    const memberId = String(req.query.memberId || '')
      .trim()
      .toUpperCase();
    if (!memberId) {
      res.status(400).json({ ok: false, error: 'Enter a Member Card ID.' });
      return;
    }
    const card = listMemberCards(db).find((c) => c.memberId.toUpperCase() === memberId);
    if (!card) {
      res.status(404).json({ ok: false, error: `No Member Card found for ${memberId}.` });
      return;
    }
    res.json({
      ok: true,
      card: {
        id: card.id,
        memberId: card.memberId,
        customerName: card.customerName,
        discountPercent: card.discountPercent,
        issueDate: card.issueDate,
        validDate: card.validDate,
        status: card.status,
        paymentStatus: card.paymentStatus,
      },
    });
  });

  // Customer Referral Code Check
  app.get('/api/referrals/validate', (req, res) => {
    const code = String(req.query.code || '')
      .trim()
      .toUpperCase();
    if (!code) {
      res.status(400).json({ valid: false, error: 'Enter a referral code.' });
      return;
    }
    const row = db
      .prepare(`SELECT * FROM users WHERE role = 'customer' AND UPPER(referral_code) = ?`)
      .get(code) as unknown as DbUserRow | undefined;
    if (!row) {
      res.json({ valid: false, error: 'Invalid or unrecognized referral code.' });
      return;
    }
    if (row.referral_suspended) {
      res.json({ valid: false, error: 'This referral code is temporarily disabled.' });
      return;
    }
    res.json({ valid: true, referrerName: row.name, code: row.referral_code });
  });

  // ---------------------------------------------------------------------------
  // CUSTOMER PHONE + SMS OTP AUTHENTICATION ONLY (NO WHATSAPP / NO GMAIL)
  // ---------------------------------------------------------------------------
  app.get('/api/auth/otp/status', (_req, res) => {
    const provider = getOtpProviderConfig();
    res.json({
      ok: true,
      configured: Boolean(provider),
      providerName: provider ? provider.mode : null,
      smsOnly: true,
    });
  });

  app.post('/api/auth/otp/request', async (req, res) => {
    const provider = getOtpProviderConfig();
    if (!provider) {
      res.status(503).json({
        ok: false,
        providerMissing: true,
        error:
          'SMS OTP service is not configured on the server. Set MSG91 (MSG91_AUTH_KEY, MSG91_TEMPLATE_ID), Twilio Verify SMS (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_VERIFY_SERVICE_SID), or SMS_GATEWAY_URL in server environment secrets.',
      });
      return;
    }

    const ip = req.ip || 'unknown';
    if (!checkAndRecordIpWindow(otpRequestIpRateLimit, ip, 15, 15 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        retryAfterSeconds: 120,
        error: 'Too many OTP requests from this network. Please wait a few minutes and try again.',
      });
      return;
    }

    const rawPhone = String(req.body?.phone || '');
    const phone = normalizeIndianMobile(rawPhone);
    if (!isValidIndianMobile(phone)) {
      res.status(400).json({
        ok: false,
        error: 'Enter a valid 10-digit Indian mobile number starting with 6–9.',
      });
      return;
    }

    const nowMs = Date.now();
    const thirtySecondsAgo = new Date(nowMs - 30 * 1000).toISOString();
    const latestRecent = db
      .prepare(
        'SELECT created_at FROM otp_challenges WHERE phone = ? AND created_at > ? ORDER BY created_at DESC LIMIT 1'
      )
      .get(phone, thirtySecondsAgo) as { created_at: string } | undefined;

    if (latestRecent) {
      const waitSec = Math.max(
        1,
        Math.ceil((new Date(latestRecent.created_at).getTime() + 30000 - nowMs) / 1000)
      );
      res.status(429).json({
        ok: false,
        retryAfterSeconds: waitSec,
        error: `Please wait ${waitSec}s before requesting another SMS OTP.`,
      });
      return;
    }

    const tenMinAgo = new Date(nowMs - 10 * 60 * 1000).toISOString();
    const windowCount = db
      .prepare('SELECT COUNT(*) as cnt FROM otp_challenges WHERE phone = ? AND created_at > ?')
      .get(phone, tenMinAgo) as { cnt: number };
    if (Number(windowCount?.cnt || 0) >= 6) {
      res.status(429).json({
        ok: false,
        retryAfterSeconds: 120,
        error: 'Too many OTP requests for this number. Please wait a couple of minutes and try again.',
      });
      return;
    }

    const existingUser = db
      .prepare(`SELECT id, name FROM users WHERE role = 'customer' AND phone = ?`)
      .get(phone) as { id: string; name: string } | undefined;

    const challengeId = `otp_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const createdAt = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + 5 * 60 * 1000).toISOString();

    if (provider.mode === 'msg91') {
      try {
        const query = new URLSearchParams({
          template_id: provider.templateId,
          mobile: `91${phone}`,
          otp_length: '6',
          otp_expiry: '5',
        });
        if (provider.senderId) {
          query.set('sender', provider.senderId);
        }
        const msgResp = await fetch(`${provider.baseUrl}/otp?${query.toString()}`, {
          method: 'POST',
          headers: {
            authkey: provider.authKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({}),
          signal: AbortSignal.timeout(10000),
        });

        let msgData: { type?: string; message?: string; request_id?: string } | null = null;
        try {
          msgData = (await msgResp.json()) as {
            type?: string;
            message?: string;
            request_id?: string;
          };
        } catch {
          msgData = null;
        }

        if (!msgResp.ok || msgData?.type !== 'success') {
          res.status(msgResp.status === 400 ? 400 : 502).json({
            ok: false,
            error:
              msgData?.message ||
              'Failed to deliver SMS OTP via MSG91. Verify your MSG91 Auth Key, DLT Template ID, and mobile number.',
          });
          return;
        }

        db.prepare(
          `INSERT INTO otp_challenges (id, phone, provider, code_hash, salt, expires_at, attempts, consumed, created_at)
           VALUES (?, ?, 'msg91', 'msg91', ?, ?, 0, 0, ?)`
        ).run(challengeId, phone, msgData?.request_id || '', expiresAt, createdAt);
      } catch {
        res.status(502).json({
          ok: false,
          error: 'Could not reach the MSG91 SMS OTP service. Please try again shortly.',
        });
        return;
      }
    } else if (provider.mode === 'twilio_verify') {
      try {
        const params = new URLSearchParams();
        params.set('To', `+91${phone}`);
        params.set('Channel', 'sms');
        const authCreds = Buffer.from(`${provider.accountSid}:${provider.authToken}`).toString(
          'base64'
        );
        const twResp = await fetch(
          `${provider.baseUrl}/Services/${encodeURIComponent(
            provider.verifyServiceSid
          )}/Verifications`,
          {
            method: 'POST',
            headers: {
              Authorization: `Basic ${authCreds}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: params.toString(),
            signal: AbortSignal.timeout(10000),
          }
        );

        let twData: { sid?: string; message?: string; code?: number } | null = null;
        try {
          twData = (await twResp.json()) as { sid?: string; message?: string; code?: number };
        } catch {
          twData = null;
        }

        if (!twResp.ok) {
          res.status(twResp.status === 400 ? 400 : 502).json({
            ok: false,
            error:
              twData?.message ||
              'Failed to send SMS OTP via Twilio Verify. Check your Twilio credentials and phone number.',
          });
          return;
        }

        db.prepare(
          `INSERT INTO otp_challenges (id, phone, provider, code_hash, salt, expires_at, attempts, consumed, created_at)
           VALUES (?, ?, 'twilio_verify', 'twilio_verify', ?, ?, 0, 0, ?)`
        ).run(challengeId, phone, twData?.sid || '', expiresAt, createdAt);
      } catch {
        res.status(502).json({
          ok: false,
          error: 'Could not reach the Twilio Verify SMS OTP service. Please try again shortly.',
        });
        return;
      }
    } else {
      const otp = String(crypto.randomInt(100000, 1000000));
      const { hash, salt } = hashSecret(otp);

      db.prepare(
        `INSERT INTO otp_challenges (id, phone, provider, code_hash, salt, expires_at, attempts, consumed, created_at)
         VALUES (?, ?, 'sms_gateway', ?, ?, ?, 0, 0, ?)`
      ).run(challengeId, phone, hash, salt, expiresAt, createdAt);

      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (provider.apiKey) {
          headers.Authorization = `Bearer ${provider.apiKey}`;
          headers['x-api-key'] = provider.apiKey;
        }
        const smsResp = await fetch(provider.url, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            channel: 'sms',
            phone: `+91${phone}`,
            nationalPhone: phone,
            otp,
            message: `Your NIMO Fashion verification OTP is ${otp}. Valid for 5 minutes.`,
          }),
          signal: AbortSignal.timeout(10000),
        });

        if (!smsResp.ok) {
          db.prepare('DELETE FROM otp_challenges WHERE id = ?').run(challengeId);
          res.status(502).json({
            ok: false,
            error: 'Failed to deliver SMS OTP through gateway. Please verify your SMS provider configuration.',
          });
          return;
        }
      } catch {
        db.prepare('DELETE FROM otp_challenges WHERE id = ?').run(challengeId);
        res.status(502).json({
          ok: false,
          error: 'Could not connect to SMS OTP gateway. Please check your SMS provider settings.',
        });
        return;
      }
    }

    res.json({
      ok: true,
      isExistingCustomer: Boolean(existingUser),
      customerNameHint: existingUser?.name || undefined,
      expiresInSeconds: 300,
      resendAfterSeconds: 30,
      provider: provider.mode,
      channel: 'sms',
    });
  });

  app.post('/api/auth/otp/verify', async (req, res) => {
    const provider = getOtpProviderConfig();
    if (!provider) {
      res.status(503).json({
        ok: false,
        providerMissing: true,
        error:
          'SMS OTP verification provider is not configured on the server. Configure MSG91, Twilio Verify, or SMS_GATEWAY_URL before signing in.',
      });
      return;
    }

    const ip = req.ip || 'unknown';
    if (!checkAndRecordIpWindow(otpVerifyIpRateLimit, ip, 25, 15 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        error: 'Too many OTP verification attempts from this network. Please wait a few minutes and try again.',
      });
      return;
    }

    const phone = normalizeIndianMobile(String(req.body?.phone || ''));
    const otp = String(req.body?.otp || '').replace(/[^\d]/g, '');
    const nameInput = String(req.body?.name || '').trim();
    const rawReferralCode = String(req.body?.referralCode || '')
      .trim()
      .toUpperCase();

    if (!isValidIndianMobile(phone)) {
      res.status(400).json({ ok: false, error: 'Invalid 10-digit Indian mobile number.' });
      return;
    }
    if (!/^\d{6}$/.test(otp)) {
      res.status(400).json({ ok: false, error: 'Enter a valid 6-digit OTP.' });
      return;
    }

    const challenge = db
      .prepare(
        `SELECT * FROM otp_challenges WHERE phone = ? AND consumed = 0 ORDER BY created_at DESC LIMIT 1`
      )
      .get(phone) as
      | {
          id: string;
          provider: string | null;
          code_hash: string;
          salt: string;
          expires_at: string;
          attempts: number;
        }
      | undefined;

    if (!challenge) {
      res.status(400).json({
        ok: false,
        error: 'No active OTP found for this number. Tap Send OTP first.',
      });
      return;
    }

    if (new Date().toISOString() > challenge.expires_at) {
      db.prepare('UPDATE otp_challenges SET consumed = 1 WHERE id = ?').run(challenge.id);
      res.status(400).json({
        ok: false,
        expired: true,
        error: 'OTP expired. Please request a new OTP.',
      });
      return;
    }

    if (challenge.attempts >= 5) {
      db.prepare('UPDATE otp_challenges SET consumed = 1 WHERE id = ?').run(challenge.id);
      res.status(429).json({
        ok: false,
        error: 'Too many invalid OTP attempts. Please request a new OTP.',
      });
      return;
    }

    let existingUser = db
      .prepare(`SELECT * FROM users WHERE role = 'customer' AND phone = ?`)
      .get(phone) as unknown as DbUserRow | undefined;

    const challengeMode =
      challenge.provider ||
      (challenge.code_hash === 'msg91'
        ? 'msg91'
        : challenge.code_hash === 'twilio_verify'
          ? 'twilio_verify'
          : 'sms_gateway');

    if (challengeMode === 'msg91') {
      if (provider.mode !== 'msg91') {
        res.status(503).json({
          ok: false,
          providerMissing: true,
          error: 'MSG91 configuration changed. Request a new SMS OTP to verify.',
        });
        return;
      }

      if (!existingUser && nameInput.length < 2) {
        res.status(400).json({
          ok: false,
          needsName: true,
          error: 'New mobile number — please enter your full name to finish creating your account.',
        });
        return;
      }

      try {
        const query = new URLSearchParams({
          otp,
          mobile: `91${phone}`,
        });
        const msgResp = await fetch(`${provider.baseUrl}/otp/verify?${query.toString()}`, {
          method: 'GET',
          headers: {
            authkey: provider.authKey,
          },
          signal: AbortSignal.timeout(10000),
        });

        let msgData: { type?: string; message?: string } | null = null;
        try {
          msgData = (await msgResp.json()) as { type?: string; message?: string };
        } catch {
          msgData = null;
        }

        if (!msgResp.ok) {
          res.status(502).json({
            ok: false,
            error:
              msgData?.message ||
              'MSG91 OTP verification failed on provider. Please try again.',
          });
          return;
        }

        if (msgData?.type !== 'success') {
          const msgLower = String(msgData?.message || '').toLowerCase();
          if (msgLower.includes('expired')) {
            db.prepare('UPDATE otp_challenges SET consumed = 1 WHERE id = ?').run(challenge.id);
            res.status(400).json({
              ok: false,
              expired: true,
              error: 'OTP expired. Please request a new OTP.',
            });
            return;
          }
          const nextAttempts = challenge.attempts + 1;
          db.prepare(
            'UPDATE otp_challenges SET attempts = ?, consumed = ? WHERE id = ?'
          ).run(nextAttempts, nextAttempts >= 5 ? 1 : 0, challenge.id);
          const left = Math.max(0, 5 - nextAttempts);
          res.status(400).json({
            ok: false,
            attemptsRemaining: left,
            error:
              left > 0
                ? `Incorrect OTP. ${left} attempt(s) remaining.`
                : 'Incorrect OTP. Too many failed attempts — please request a new OTP.',
          });
          return;
        }
      } catch {
        res.status(502).json({
          ok: false,
          error: 'Could not reach the MSG91 OTP verification service. Please try again.',
        });
        return;
      }
    } else if (challengeMode === 'twilio_verify') {
      if (provider.mode !== 'twilio_verify') {
        res.status(503).json({
          ok: false,
          providerMissing: true,
          error: 'Twilio Verify configuration changed. Request a new OTP to verify.',
        });
        return;
      }

      if (!existingUser && nameInput.length < 2) {
        res.status(400).json({
          ok: false,
          needsName: true,
          error: 'New mobile number — please enter your full name to finish creating your account.',
        });
        return;
      }

      try {
        const params = new URLSearchParams();
        params.set('To', `+91${phone}`);
        params.set('Code', otp);
        const authCreds = Buffer.from(`${provider.accountSid}:${provider.authToken}`).toString(
          'base64'
        );
        const twResp = await fetch(
          `${provider.baseUrl}/Services/${encodeURIComponent(
            provider.verifyServiceSid
          )}/VerificationCheck`,
          {
            method: 'POST',
            headers: {
              Authorization: `Basic ${authCreds}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: params.toString(),
            signal: AbortSignal.timeout(10000),
          }
        );

        let twData: { status?: string; valid?: boolean; message?: string } | null = null;
        try {
          twData = (await twResp.json()) as {
            status?: string;
            valid?: boolean;
            message?: string;
          };
        } catch {
          twData = null;
        }

        if (twResp.status === 404) {
          db.prepare('UPDATE otp_challenges SET consumed = 1 WHERE id = ?').run(challenge.id);
          res.status(400).json({
            ok: false,
            expired: true,
            error: 'OTP expired or not found. Please request a new OTP.',
          });
          return;
        }

        if (twResp.status === 429) {
          db.prepare('UPDATE otp_challenges SET consumed = 1 WHERE id = ?').run(challenge.id);
          res.status(429).json({
            ok: false,
            error: 'Too many verification attempts. Please request a new OTP.',
          });
          return;
        }

        if (!twResp.ok) {
          res.status(502).json({
            ok: false,
            error: twData?.message || 'OTP verification failed on provider. Please try again.',
          });
          return;
        }

        if (twData?.status !== 'approved') {
          db.prepare('UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = ?').run(
            challenge.id
          );
          const left = Math.max(0, 4 - challenge.attempts);
          res.status(400).json({
            ok: false,
            attemptsRemaining: left,
            error:
              left > 0
                ? `Incorrect OTP. ${left} attempt(s) remaining.`
                : 'Incorrect OTP. Please request a new OTP.',
          });
          return;
        }
      } catch {
        res.status(502).json({
          ok: false,
          error: 'Could not reach the OTP verification provider. Please try again.',
        });
        return;
      }
    } else {
      const validOtp = verifySecret(otp, challenge.salt, challenge.code_hash);
      if (!validOtp) {
        db.prepare('UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = ?').run(
          challenge.id
        );
        const left = Math.max(0, 4 - challenge.attempts);
        res.status(400).json({
          ok: false,
          attemptsRemaining: left,
          error:
            left > 0
              ? `Incorrect OTP. ${left} attempt(s) remaining.`
              : 'Incorrect OTP. Please request a new OTP.',
        });
        return;
      }

      if (!existingUser && nameInput.length < 2) {
        res.status(400).json({
          ok: false,
          needsName: true,
          error: 'New mobile number — please enter your full name to finish creating your account.',
        });
        return;
      }
    }

    let joinedViaReferral = false;
    let referrerName: string | undefined;

    try {
      const finalUser = runTransaction(db, () => {
        db.prepare('UPDATE otp_challenges SET consumed = 1 WHERE id = ?').run(challenge.id);
        const now = new Date().toISOString();

        if (existingUser) {
          let nextRefCode = existingUser.referral_code;
          if (!nextRefCode) {
            nextRefCode = generateUniqueReferralCodeDb(db, existingUser.name);
          }
          db.prepare(
            'UPDATE users SET referral_code = ?, phone_verified = 1, phone_verified_at = COALESCE(phone_verified_at, ?) WHERE id = ?'
          ).run(nextRefCode, now, existingUser.id);
          existingUser = db
            .prepare('SELECT * FROM users WHERE id = ?')
            .get(existingUser.id) as unknown as DbUserRow;
          return existingUser;
        }

        let matchedReferrer: DbUserRow | undefined;
        if (rawReferralCode) {
          const candidate = db
            .prepare(`SELECT * FROM users WHERE role = 'customer' AND UPPER(referral_code) = ?`)
            .get(rawReferralCode) as unknown as DbUserRow | undefined;
          if (!candidate) {
            throw new Error('Referral code was not recognized. Check or clear the code.');
          }
          if (candidate.referral_suspended) {
            throw new Error('This referral code is temporarily suspended by Admin.');
          }
          if (candidate.phone === phone) {
            throw new Error('Self-referral using your own mobile number is not allowed.');
          }
          matchedReferrer = candidate;
        }

        const userId = `usr_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
        const myReferralCode = generateUniqueReferralCodeDb(db, nameInput);
        const dummySecret = hashSecret(crypto.randomBytes(24).toString('hex'));

        db.prepare(
          `INSERT INTO users (
            id, name, email, phone, role, password_hash, salt,
            phone_verified, phone_verified_at,
            referral_code, referred_by_user_id, referred_by_code, joined_via_referral_at,
            referral_suspended, bonus_balance, total_bonus_earned, created_at
          ) VALUES (?, ?, ?, ?, 'customer', ?, ?, 1, ?, ?, ?, ?, ?, 0, 0, 0, ?)`
        ).run(
          userId,
          nameInput,
          '',
          phone,
          dummySecret.hash,
          dummySecret.salt,
          now,
          myReferralCode,
          matchedReferrer?.id || null,
          matchedReferrer?.referral_code || null,
          matchedReferrer ? now : null,
          now
        );

        if (matchedReferrer) {
          const refSettings = getReferralSettings(db);
          const refRecord: ReferralRecord = {
            id: `ref_${Date.now()}_${crypto.randomInt(100, 999)}`,
            referrerId: matchedReferrer.id,
            referrerName: matchedReferrer.name,
            referrerCode: matchedReferrer.referral_code || rawReferralCode,
            refereeId: userId,
            refereeName: nameInput,
            refereeEmail: `+91 ${phone}`,
            status: 'Signed Up',
            referrerBonusAmount: refSettings.referrerBonusAmount,
            refereeBonusAmount: refSettings.refereeBonusAmount,
            createdAt: now,
            updatedAt: now,
          };
          db.prepare(
            `INSERT INTO referrals (id, referrer_id, referee_id, status, qualifying_order_id, data_json, created_at, updated_at)
             VALUES (?, ?, ?, ?, NULL, ?, ?, ?)`
          ).run(
            refRecord.id,
            refRecord.referrerId,
            refRecord.refereeId,
            refRecord.status,
            JSON.stringify(refRecord),
            now,
            now
          );
          joinedViaReferral = true;
          referrerName = matchedReferrer.name;
        }

        // Attach any prior member cards created with the same verified mobile to this customer ID
        const allCards = listMemberCards(db);
        for (const card of allCards) {
          if (!card.customerId && card.mobile === phone) {
            const updatedCard: MemberCard = { ...card, customerId: userId, updatedAt: now };
            db.prepare('UPDATE member_cards SET customer_id = ?, data_json = ? WHERE id = ?').run(
              userId,
              JSON.stringify(updatedCard),
              card.id
            );
          }
        }

        return db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as DbUserRow;
      });

      const token = createSessionForUser(req, res, finalUser);
      res.json({
        ok: true,
        token,
        user: dbUserToPublic(finalUser),
        joinedViaReferral,
        referrerName,
      });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to complete verification.',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // CUSTOMER REGISTRATION & LOGIN (Gmail or Mobile Number + Password)
  // ---------------------------------------------------------------------------
  app.post('/api/auth/register', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkAndRecordIpWindow(customerRegisterIpRateLimit, ip, 12, 15 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        error: 'Too many registration attempts. Please wait a few minutes and try again.',
      });
      return;
    }

    const nameInput = String(req.body?.name || '').trim();
    const rawEmail = String(req.body?.email || '').trim().toLowerCase();
    const rawMobile = String(req.body?.mobile || '').trim();
    const password = String(req.body?.password || '');
    const rawReferralCode = String(req.body?.referralCode || '')
      .trim()
      .toUpperCase();

    if (nameInput.length < 2) {
      res.status(400).json({ ok: false, error: 'Please enter your full name (at least 2 characters).' });
      return;
    }
    if (!rawEmail && !rawMobile) {
      res.status(400).json({
        ok: false,
        error: 'Enter a valid Gmail address or a 10-digit mobile number to register.',
      });
      return;
    }
    if (rawEmail && !isValidEmailAddress(rawEmail)) {
      res.status(400).json({ ok: false, error: 'Enter a valid Gmail / email address.' });
      return;
    }

    let normalizedPhone = '';
    if (rawMobile) {
      normalizedPhone = normalizeIndianMobile(rawMobile);
      if (!isValidIndianMobile(rawMobile)) {
        res.status(400).json({
          ok: false,
          error: 'Enter a valid 10-digit Indian mobile number starting with 6–9.',
        });
        return;
      }
    }

    if (password.length < 6 || password.length > 128) {
      res.status(400).json({
        ok: false,
        error: 'Password must be between 6 and 128 characters.',
      });
      return;
    }

    if (normalizedPhone) {
      const existingPhone = db
        .prepare(`SELECT id FROM users WHERE role = 'customer' AND phone = ? LIMIT 1`)
        .get(normalizedPhone) as { id: string } | undefined;
      if (existingPhone) {
        res.status(409).json({
          ok: false,
          error: 'This mobile number is already registered. Please log in.',
        });
        return;
      }
    }

    if (rawEmail) {
      const existingEmail = db
        .prepare(`SELECT id FROM users WHERE role = 'customer' AND LOWER(email) = ? LIMIT 1`)
        .get(rawEmail) as { id: string } | undefined;
      if (existingEmail) {
        res.status(409).json({
          ok: false,
          error: 'This email address is already registered. Please log in.',
        });
        return;
      }
    }

    let joinedViaReferral = false;
    let referrerName: string | undefined;

    try {
      const finalUser = runTransaction(db, () => {
        const now = new Date().toISOString();

        let matchedReferrer: DbUserRow | undefined;
        if (rawReferralCode) {
          const candidate = db
            .prepare(`SELECT * FROM users WHERE role = 'customer' AND UPPER(referral_code) = ?`)
            .get(rawReferralCode) as unknown as DbUserRow | undefined;
          if (!candidate) {
            throw new Error('Referral code was not recognized. Check or clear the code.');
          }
          if (candidate.referral_suspended) {
            throw new Error('This referral code is temporarily suspended by Admin.');
          }
          if (normalizedPhone && candidate.phone === normalizedPhone) {
            throw new Error('Self-referral using your own mobile number is not allowed.');
          }
          if (rawEmail && candidate.email && candidate.email.toLowerCase() === rawEmail) {
            throw new Error('Self-referral using your own email address is not allowed.');
          }
          matchedReferrer = candidate;
        }

        const userId = `usr_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
        const myReferralCode = generateUniqueReferralCodeDb(db, nameInput);
        const pwdSec = hashSecret(password);

        db.prepare(
          `INSERT INTO users (
            id, name, email, phone, role, password_hash, salt,
            phone_verified, phone_verified_at,
            referral_code, referred_by_user_id, referred_by_code, joined_via_referral_at,
            referral_suspended, bonus_balance, total_bonus_earned, created_at
          ) VALUES (?, ?, ?, ?, 'customer', ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?)`
        ).run(
          userId,
          nameInput,
          rawEmail || '',
          normalizedPhone || null,
          pwdSec.hash,
          pwdSec.salt,
          normalizedPhone ? 1 : 0,
          normalizedPhone ? now : null,
          myReferralCode,
          matchedReferrer?.id || null,
          matchedReferrer?.referral_code || null,
          matchedReferrer ? now : null,
          now
        );

        if (matchedReferrer) {
          const refSettings = getReferralSettings(db);
          const refRecord: ReferralRecord = {
            id: `ref_${Date.now()}_${crypto.randomInt(100, 999)}`,
            referrerId: matchedReferrer.id,
            referrerName: matchedReferrer.name,
            referrerCode: matchedReferrer.referral_code || rawReferralCode,
            refereeId: userId,
            refereeName: nameInput,
            refereeEmail: rawEmail || `+91 ${normalizedPhone}`,
            status: 'Signed Up',
            referrerBonusAmount: refSettings.referrerBonusAmount,
            refereeBonusAmount: refSettings.refereeBonusAmount,
            createdAt: now,
            updatedAt: now,
          };
          db.prepare(
            `INSERT INTO referrals (id, referrer_id, referee_id, status, qualifying_order_id, data_json, created_at, updated_at)
             VALUES (?, ?, ?, ?, NULL, ?, ?, ?)`
          ).run(
            refRecord.id,
            refRecord.referrerId,
            refRecord.refereeId,
            refRecord.status,
            JSON.stringify(refRecord),
            now,
            now
          );
          joinedViaReferral = true;
          referrerName = matchedReferrer.name;
        }

        if (normalizedPhone) {
          const allCards = listMemberCards(db);
          for (const card of allCards) {
            if (!card.customerId && card.mobile === normalizedPhone) {
              const updatedCard: MemberCard = { ...card, customerId: userId, updatedAt: now };
              db.prepare('UPDATE member_cards SET customer_id = ?, data_json = ? WHERE id = ?').run(
                userId,
                JSON.stringify(updatedCard),
                card.id
              );
            }
          }
        }

        return db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as DbUserRow;
      });

      const token = createSessionForUser(req, res, finalUser);
      res.json({
        ok: true,
        token,
        user: dbUserToPublic(finalUser),
        joinedViaReferral,
        referrerName,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to register customer account.';
      if (msg.includes('idx_users_customer_phone')) {
        res.status(409).json({
          ok: false,
          error: 'This mobile number is already registered. Please log in.',
        });
        return;
      }
      if (msg.includes('idx_users_customer_email')) {
        res.status(409).json({
          ok: false,
          error: 'This email address is already registered. Please log in.',
        });
        return;
      }
      res.status(400).json({ ok: false, error: msg });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    const ip = req.ip || 'unknown';
    const nowMs = Date.now();
    const recentFailures = (customerLoginIpRateLimit.get(ip) || []).filter(
      (t) => nowMs - t < 10 * 60 * 1000
    );
    if (recentFailures.length >= 15) {
      res.status(429).json({
        ok: false,
        error: 'Too many failed login attempts. Please wait a few minutes and try again.',
      });
      return;
    }

    const rawIdentifier = String(
      req.body?.identifier || req.body?.email || req.body?.mobile || ''
    ).trim();
    const password = String(req.body?.password || '');

    if (!rawIdentifier || !password) {
      res.status(400).json({
        ok: false,
        error: 'Enter your registered Gmail or mobile number and password.',
      });
      return;
    }

    let userRow: DbUserRow | undefined;
    if (rawIdentifier.includes('@')) {
      const cleanEmail = rawIdentifier.toLowerCase();
      if (!isValidEmailAddress(cleanEmail)) {
        res.status(400).json({ ok: false, error: 'Enter a valid Gmail / email address.' });
        return;
      }
      userRow = db
        .prepare(`SELECT * FROM users WHERE role = 'customer' AND LOWER(email) = ? LIMIT 1`)
        .get(cleanEmail) as unknown as DbUserRow | undefined;
    } else {
      const normalizedPhone = normalizeIndianMobile(rawIdentifier);
      if (!isValidIndianMobile(rawIdentifier)) {
        res.status(400).json({
          ok: false,
          error: 'Enter a valid 10-digit mobile number or Gmail address.',
        });
        return;
      }
      userRow = db
        .prepare(`SELECT * FROM users WHERE role = 'customer' AND phone = ? LIMIT 1`)
        .get(normalizedPhone) as unknown as DbUserRow | undefined;
    }

    if (!userRow || !verifySecret(password, userRow.salt, userRow.password_hash)) {
      recentFailures.push(nowMs);
      customerLoginIpRateLimit.set(ip, recentFailures);
      res.status(401).json({
        ok: false,
        error: 'Invalid Gmail/mobile number or password.',
      });
      return;
    }

    customerLoginIpRateLimit.delete(ip);
    if (!userRow.referral_code) {
      const nextRefCode = generateUniqueReferralCodeDb(db, userRow.name);
      db.prepare('UPDATE users SET referral_code = ? WHERE id = ?').run(nextRefCode, userRow.id);
      userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userRow.id) as unknown as DbUserRow;
    }

    const token = createSessionForUser(req, res, userRow);
    res.json({
      ok: true,
      token,
      user: dbUserToPublic(userRow),
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const sess = getSessionFromRequest(req);
    if (sess) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(sess.token);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // PRIVATE ADMIN AUTH (/admin/login)
  // ---------------------------------------------------------------------------
  app.get('/api/admin/status', (_req, res) => {
    const adminRow = db
      .prepare(`SELECT id FROM users WHERE role = 'admin' LIMIT 1`)
      .get() as { id: string } | undefined;
    res.json({
      ok: true,
      hasAdminAccount: Boolean(adminRow),
      hasEnvPasscode: Boolean(process.env.ADMIN_PASSCODE?.trim()),
      emailProviderConfigured: Boolean(getEmailProviderConfig()),
    });
  });

  app.post('/api/admin/bootstrap', (req, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      res.status(409).json({
        ok: false,
        error: 'Admin access is locked to environment configuration. Sign in with your Admin credentials.',
      });
      return;
    }
    const existingAdmin = db
      .prepare(`SELECT id FROM users WHERE role = 'admin' LIMIT 1`)
      .get() as { id: string } | undefined;
    if (existingAdmin) {
      res.status(409).json({
        ok: false,
        error: 'An Admin account is already configured. Sign in with your Admin email/username and password.',
      });
      return;
    }
    const name = String(req.body?.name || 'NIMO Store Admin').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const rawUsername = String(req.body?.username || '').trim().toLowerCase();
    const username = rawUsername || (email.split('@')[0] || '').replace(/[^a-z0-9._-]/g, '');
    const password = String(req.body?.password || '');

    if (name.length < 2) {
      res.status(400).json({ ok: false, error: 'Admin name is required.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ ok: false, error: 'Valid Admin email is required.' });
      return;
    }
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      res.status(400).json({
        ok: false,
        error: 'Admin username must be 3–32 characters (letters, numbers, dot, underscore, or hyphen).',
      });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ ok: false, error: 'Admin password must be at least 8 characters.' });
      return;
    }

    const { hash, salt } = hashSecret(password);
    const id = `adm_${Date.now()}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO users (id, name, username, email, phone, role, password_hash, salt, created_at)
       VALUES (?, ?, ?, ?, NULL, 'admin', ?, ?, ?)`
    ).run(id, name, username, email, hash, salt, now);

    const adminRow = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as DbUserRow;
    const token = createSessionForUser(req, res, adminRow);
    res.json({ ok: true, token, user: dbUserToPublic(adminRow) });
  });

  app.post('/api/admin/login', (req, res) => {
    const ip = req.ip || 'unknown';
    const nowMs = Date.now();
    const recentFailures = (adminLoginRateLimit.get(ip) || []).filter(
      (t) => nowMs - t < 10 * 60 * 1000
    );
    if (recentFailures.length >= 10) {
      res.status(429).json({
        ok: false,
        error: 'Too many failed Admin sign-in attempts. Please wait a few minutes and try again.',
      });
      return;
    }

    const identifier = String(req.body?.identifier || req.body?.email || req.body?.username || '')
      .trim()
      .toLowerCase();
    const password = String(req.body?.password || '');
    const passcode = String(req.body?.passcode || '');

    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode && passcode) {
      const passBuf = Buffer.from(passcode);
      const envBuf = Buffer.from(envPasscode);
      const matchesEnv =
        passBuf.length === envBuf.length && crypto.timingSafeEqual(passBuf, envBuf);
      if (matchesEnv) {
        let adminRow = db
          .prepare(`SELECT * FROM users WHERE role = 'admin' LIMIT 1`)
          .get() as unknown as DbUserRow | undefined;
        if (!adminRow) {
          const { hash, salt } = hashSecret(crypto.randomBytes(24).toString('hex'));
          const id = `adm_${Date.now()}`;
          const now = new Date().toISOString();
          const fallbackEmail =
            identifier && identifier.includes('@') ? identifier : 'admin@nimofashion.in';
          db.prepare(
            `INSERT INTO users (id, name, username, email, phone, role, password_hash, salt, created_at)
             VALUES (?, 'NIMO Store Admin', 'admin', ?, NULL, 'admin', ?, ?, ?)`
          ).run(id, fallbackEmail, hash, salt, now);
          adminRow = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as DbUserRow;
        }
        adminLoginRateLimit.delete(ip);
        const token = createSessionForUser(req, res, adminRow);
        res.json({ ok: true, token, user: dbUserToPublic(adminRow) });
        return;
      }
      recentFailures.push(nowMs);
      adminLoginRateLimit.set(ip, recentFailures);
      res.status(401).json({ ok: false, error: 'Invalid Admin passcode.' });
      return;
    }

    if (!identifier || !password) {
      res.status(400).json({ ok: false, error: 'Enter your Admin email/username and password.' });
      return;
    }

    const adminRow = db
      .prepare(
        `SELECT * FROM users
         WHERE role = 'admin'
           AND (LOWER(email) = ? OR (username IS NOT NULL AND LOWER(username) = ?))
         LIMIT 1`
      )
      .get(identifier, identifier) as unknown as DbUserRow | undefined;

    if (!adminRow || !verifySecret(password, adminRow.salt, adminRow.password_hash)) {
      recentFailures.push(nowMs);
      adminLoginRateLimit.set(ip, recentFailures);
      res.status(401).json({ ok: false, error: 'Invalid Admin email/username or password.' });
      return;
    }

    adminLoginRateLimit.delete(ip);
    const token = createSessionForUser(req, res, adminRow);
    res.json({ ok: true, token, user: dbUserToPublic(adminRow) });
  });

  app.patch('/api/admin/credentials', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const currentPassword = String(req.body?.currentPassword || '');
    const newEmail = String(req.body?.email || sess.user.email).trim().toLowerCase();
    const newUsername = String(req.body?.username || sess.user.username || '')
      .trim()
      .toLowerCase();
    const newPassword = String(req.body?.newPassword || '');

    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const curBuf = Buffer.from(currentPassword, 'utf8');
    const envBuf = envPasscode ? Buffer.from(envPasscode, 'utf8') : null;
    const matchesEnvPasscode = Boolean(
      envBuf && curBuf.length === envBuf.length && crypto.timingSafeEqual(curBuf, envBuf)
    );
    if (!verifySecret(currentPassword, sess.user.salt, sess.user.password_hash) && !matchesEnvPasscode) {
      res.status(401).json({ ok: false, error: 'Current password is incorrect.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
      res.status(400).json({ ok: false, error: 'Enter a valid Admin email address.' });
      return;
    }
    if (newUsername && !/^[a-z0-9._-]{3,32}$/.test(newUsername)) {
      res.status(400).json({
        ok: false,
        error: 'Username must be 3–32 characters (letters, numbers, dot, underscore, or hyphen).',
      });
      return;
    }
    if (newPassword && newPassword.length < 8) {
      res.status(400).json({ ok: false, error: 'New password must be at least 8 characters.' });
      return;
    }

    const nextSec = newPassword
      ? hashSecret(newPassword)
      : { hash: sess.user.password_hash, salt: sess.user.salt };

    db.prepare(
      `UPDATE users SET email = ?, username = ?, password_hash = ?, salt = ? WHERE id = ?`
    ).run(newEmail, newUsername || null, nextSec.hash, nextSec.salt, sess.user.id);

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(sess.user.id) as unknown as DbUserRow;
    res.json({ ok: true, user: dbUserToPublic(updated) });
  });

  // ---------------------------------------------------------------------------
  // ADMIN USERNAME & PASSWORD RECOVERY (Authorized Email Allowlist ONLY)
  // ---------------------------------------------------------------------------
  app.post('/api/admin/recovery/request', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkAndRecordIpWindow(adminRecoveryIpRateLimit, ip, 5, 15 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        error: 'Too many recovery requests from this network. Please wait 15 minutes before trying again.',
      });
      return;
    }

    const emailProvider = getEmailProviderConfig();
    if (!emailProvider) {
      res.status(503).json({
        ok: false,
        emailProviderMissing: true,
        error:
          'Recovery email service is not configured on the server. Set SMTP_HOST, SMTP_USER & SMTP_PASS (or GMAIL_USER & GMAIL_APP_PASSWORD, or RESEND_API_KEY) in server Secrets.',
      });
      return;
    }

    const submittedEmail = String(req.body?.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(submittedEmail)) {
      res.status(400).json({ ok: false, error: 'Enter a valid email address.' });
      return;
    }

    if (submittedEmail !== AUTHORIZED_ADMIN_RECOVERY_EMAIL) {
      res.status(403).json({
        ok: false,
        error: 'Recovery is restricted strictly to the authorized store administrator email address.',
      });
      return;
    }

    const adminRow = db
      .prepare(`SELECT * FROM users WHERE role = 'admin' LIMIT 1`)
      .get() as unknown as DbUserRow | undefined;
    if (!adminRow) {
      res.status(400).json({
        ok: false,
        error: 'No Admin account has been initialized yet. Complete first-time Admin setup on this page.',
      });
      return;
    }

    const nowMs = Date.now();
    if (lastAdminRecoverySentMs > 0 && nowMs - lastAdminRecoverySentMs < 60 * 1000) {
      const waitSec = Math.max(1, Math.ceil((60 * 1000 - (nowMs - lastAdminRecoverySentMs)) / 1000));
      res.status(429).json({
        ok: false,
        retryAfterSeconds: waitSec,
        error: `Please wait ${waitSec}s before requesting another recovery email.`,
      });
      return;
    }

    const modeRaw = String(req.body?.mode || 'both').toLowerCase();
    const mode: 'username' | 'password' | 'both' =
      modeRaw === 'username' || modeRaw === 'password' ? modeRaw : 'both';

    const includeUsername = mode === 'username' || mode === 'both';
    const includePasswordReset = mode === 'password' || mode === 'both';

    let tokenId: string | null = null;
    let resetUrl = '';
    const nowIso = new Date(nowMs).toISOString();
    const expiresAtIso = new Date(nowMs + 15 * 60 * 1000).toISOString();

    if (includePasswordReset) {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      tokenId = `rec_${nowMs}_${crypto.randomBytes(4).toString('hex')}`;
      const baseUrl = resolveSafeAppBaseUrl(req);
      resetUrl = `${baseUrl}/admin/login?recoveryToken=${encodeURIComponent(rawToken)}`;

      db.prepare(
        `INSERT INTO admin_recovery_tokens (id, user_id, email, token_hash, expires_at, used_at, requested_ip, created_at)
         VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`
      ).run(
        tokenId,
        adminRow.id,
        AUTHORIZED_ADMIN_RECOVERY_EMAIL,
        tokenHash,
        expiresAtIso,
        ip,
        nowIso
      );
    }

    const adminUsername = adminRow.username || adminRow.email;
    const subject =
      mode === 'username'
        ? 'NIMO Fashion Admin — Username Reminder'
        : 'NIMO Fashion Admin — Secure Account Recovery';

    const textParts: string[] = [
      'NIMO Fashion Admin Recovery',
      '--------------------------------',
      'A recovery request was initiated for your NIMO Store Admin portal.',
    ];
    if (includeUsername) {
      textParts.push(`Admin Username: ${adminUsername}`);
      if (adminRow.email && adminRow.email !== adminUsername) {
        textParts.push(`Admin Login Email: ${adminRow.email}`);
      }
    }
    if (includePasswordReset) {
      textParts.push('');
      textParts.push('Use this single-use link within 15 minutes to set a new Admin password:');
      textParts.push(resetUrl);
    }
    textParts.push('');
    textParts.push('If you did not request this, you can safely ignore this email.');

    const htmlParts: string[] = [
      '<div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">',
      '<h2 style="margin:0 0 12px;color:#0f172a;font-size:18px;">NIMO Fashion Admin Recovery</h2>',
      '<p style="color:#475569;font-size:14px;line-height:1.5;">A recovery request was initiated for your NIMO Store Admin dashboard.</p>',
    ];
    if (includeUsername) {
      htmlParts.push(
        `<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px 14px;margin:14px 0;">
          <div style="font-size:12px;color:#64748b;">Admin Username</div>
          <div style="font-size:15px;font-weight:700;color:#0f172a;font-family:monospace;">${escapeHtml(
            adminUsername
          )}</div>
        </div>`
      );
    }
    if (includePasswordReset) {
      htmlParts.push(
        `<p style="color:#475569;font-size:14px;line-height:1.5;">Click below within <strong>15 minutes</strong> to create a new Admin password (single-use link):</p>
        <p style="margin:18px 0;">
          <a href="${escapeHtml(
            resetUrl
          )}" style="display:inline-block;background:#2874F0;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 20px;border-radius:8px;">Reset Admin Password</a>
        </p>
        <p style="color:#64748b;font-size:12px;word-break:break-all;">Or copy this link: ${escapeHtml(
          resetUrl
        )}</p>`
      );
    }
    htmlParts.push(
      '<p style="color:#94a3b8;font-size:12px;margin-top:20px;">If you did not request this, you can safely ignore this message.</p></div>'
    );

    try {
      await sendAdminRecoveryEmail(emailProvider, {
        to: AUTHORIZED_ADMIN_RECOVERY_EMAIL,
        subject,
        text: textParts.join('\n'),
        html: htmlParts.join(''),
      });
      lastAdminRecoverySentMs = Date.now();
      res.json({
        ok: true,
        message: includePasswordReset
          ? 'Recovery email sent to the authorized administrator email address. Check your inbox and open the 15-minute reset link.'
          : 'Your Admin username reminder has been sent to the authorized administrator email address.',
      });
    } catch (err) {
      if (tokenId) {
        db.prepare('DELETE FROM admin_recovery_tokens WHERE id = ?').run(tokenId);
      }
      res.status(502).json({
        ok: false,
        error:
          err instanceof Error && err.message
            ? `Failed to deliver recovery email: ${err.message}`
            : 'Failed to send recovery email. Verify your SMTP/Gmail/Resend credentials.',
      });
    }
  });

  app.get('/api/admin/recovery/verify', (req, res) => {
    const rawToken = String(req.query.token || '').trim();
    if (!/^[a-f0-9]{32,128}$/i.test(rawToken)) {
      res.status(400).json({ ok: false, valid: false, error: 'Invalid recovery link.' });
      return;
    }
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const row = db
      .prepare('SELECT id, expires_at, used_at FROM admin_recovery_tokens WHERE token_hash = ?')
      .get(tokenHash) as { id: string; expires_at: string; used_at: string | null } | undefined;

    if (!row) {
      res.status(404).json({ ok: false, valid: false, error: 'Recovery link not found or invalid.' });
      return;
    }
    if (row.used_at) {
      res.status(400).json({
        ok: false,
        valid: false,
        error: 'This recovery link has already been used. Request a new recovery email.',
      });
      return;
    }
    if (new Date().toISOString() > row.expires_at) {
      res.status(400).json({
        ok: false,
        valid: false,
        expired: true,
        error: 'This recovery link has expired. Request a new recovery email.',
      });
      return;
    }
    res.json({ ok: true, valid: true });
  });

  app.post('/api/admin/recovery/reset', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkAndRecordIpWindow(adminRecoveryResetIpRateLimit, ip, 10, 15 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        error: 'Too many password reset attempts. Please wait and try again.',
      });
      return;
    }

    const rawToken = String(req.body?.token || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    if (!/^[a-f0-9]{32,128}$/i.test(rawToken)) {
      res.status(400).json({ ok: false, error: 'Invalid or malformed recovery token.' });
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({
        ok: false,
        error: 'New Admin password must be between 8 and 128 characters.',
      });
      return;
    }

    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    try {
      runTransaction(db, () => {
        const row = db
          .prepare('SELECT * FROM admin_recovery_tokens WHERE token_hash = ?')
          .get(tokenHash) as
          | {
              id: string;
              user_id: string;
              email: string;
              expires_at: string;
              used_at: string | null;
            }
          | undefined;

        if (!row) {
          throw new Error('Recovery link is invalid or has not been issued.');
        }
        if (row.used_at) {
          throw new Error('This recovery link has already been used.');
        }
        const nowIso = new Date().toISOString();
        if (nowIso > row.expires_at) {
          throw new Error('This recovery link has expired. Request a new recovery email.');
        }
        if (row.email !== AUTHORIZED_ADMIN_RECOVERY_EMAIL) {
          throw new Error('Unauthorized recovery record.');
        }

        const adminRow = db
          .prepare(`SELECT id FROM users WHERE id = ? AND role = 'admin'`)
          .get(row.user_id) as { id: string } | undefined;
        if (!adminRow) {
          throw new Error('Admin account not found.');
        }

        const nextSec = hashSecret(newPassword);
        db.prepare('UPDATE users SET password_hash = ?, salt = ? WHERE id = ?').run(
          nextSec.hash,
          nextSec.salt,
          row.user_id
        );
        db.prepare('UPDATE admin_recovery_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL').run(
          nowIso,
          row.user_id
        );
        // Revoke all existing Admin sessions so old credentials/sessions cannot persist
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.user_id);
      });

      adminLoginRateLimit.delete(ip);
      res.json({
        ok: true,
        message: 'Admin password updated successfully. Sign in using your new password.',
      });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to reset Admin password.',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // DELIVERY BOY AUTH & OPERATIONS (Preserved & Server-Backed)
  // ---------------------------------------------------------------------------
  app.post('/api/delivery/photo-upload', (req, res) => {
    const ip = req.ip || 'unknown';
    const now = Date.now();
    const stamps = (deliveryPhotoRateLimit.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
    if (stamps.length >= 10) {
      res.status(429).json({ ok: false, error: 'Too many photo uploads. Try again shortly.' });
      return;
    }
    stamps.push(now);
    deliveryPhotoRateLimit.set(ip, stamps);

    const saved = saveBase64MediaFile({
      fileName: String(req.body?.fileName || 'rider.jpg'),
      mimeType: String(req.body?.mimeType || ''),
      dataBase64: String(req.body?.dataBase64 || ''),
      allowVideo: false,
      maxBytes: 2 * 1024 * 1024,
    });
    if (!saved.ok) {
      res.status(400).json(saved);
      return;
    }
    res.json(saved);
  });

  app.post('/api/delivery/register', (req, res) => {
    const fullName = String(req.body?.fullName || '').trim();
    const rawMobile = String(req.body?.mobile || '').trim();
    const mobile = normalizeIndianMobile(rawMobile);
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const profilePhotoUrl = String(req.body?.profilePhotoUrl || '').trim();
    const address = String(req.body?.address || '').trim();
    const aadhaarClean = String(req.body?.aadhaarNumber || '').replace(/[\s-]/g, '');
    const dlClean = String(req.body?.drivingLicenceNumber || '')
      .trim()
      .toUpperCase();

    if (fullName.length < 2) {
      res.status(400).json({ ok: false, error: 'Full name is required.' });
      return;
    }
    if (!isValidIndianMobile(rawMobile)) {
      res.status(400).json({ ok: false, error: 'Enter a valid 10-digit Indian mobile number.' });
      return;
    }
    if (email && !isValidEmailAddress(email)) {
      res.status(400).json({ ok: false, error: 'Enter a valid Gmail / email address.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ ok: false, error: 'Password must be at least 6 characters.' });
      return;
    }
    if (address.length < 8) {
      res.status(400).json({ ok: false, error: 'Complete residential address is required.' });
      return;
    }
    if (!/^\d{12}$/.test(aadhaarClean)) {
      res.status(400).json({ ok: false, error: 'Enter a valid 12-digit Aadhaar number.' });
      return;
    }
    if (profilePhotoUrl && !isSafeImageSource(profilePhotoUrl)) {
      res.status(400).json({ ok: false, error: 'Invalid profile photo.' });
      return;
    }

    const dupMobile = db
      .prepare('SELECT id FROM delivery_boys WHERE mobile = ?')
      .get(mobile) as { id: string } | undefined;
    if (dupMobile) {
      res.status(409).json({
        ok: false,
        error: 'A Delivery Boy account already exists with this mobile number.',
      });
      return;
    }

    if (email) {
      const dupEmail = db
        .prepare('SELECT id FROM delivery_boys WHERE LOWER(email) = ?')
        .get(email) as { id: string } | undefined;
      if (dupEmail) {
        res.status(409).json({
          ok: false,
          error: 'A Delivery Boy account already exists with this email address.',
        });
        return;
      }
    }

    const now = new Date().toISOString();
    const id = `db_${Date.now()}_${crypto.randomInt(100, 999)}`;
    const deliveryBoyCode = `NIMO-DB-${crypto.randomInt(1000, 9999)}`;
    const pwdSec = hashSecret(password);
    const aadhaarSec = hashSecret(aadhaarClean);
    const aadhaarMasked = `XXXX-XXXX-${aadhaarClean.slice(-4)}`;
    const dlMasked = dlClean ? `XXXX-${dlClean.slice(-4)}` : undefined;

    runTransaction(db, () => {
      db.prepare(
        `INSERT INTO users (id, name, email, phone, role, password_hash, salt, created_at)
         VALUES (?, ?, ?, ?, 'delivery', ?, ?, ?)`
      ).run(
        id,
        fullName,
        email || `${deliveryBoyCode.toLowerCase()}@delivery.nimofashion.in`,
        mobile,
        pwdSec.hash,
        pwdSec.salt,
        now
      );

      db.prepare(
        `INSERT INTO delivery_boys (
          id, delivery_boy_id, full_name, mobile, email, address, profile_photo_url,
          aadhaar_masked, aadhaar_hash, aadhaar_salt, driving_licence_masked,
          approval_status, is_active, per_delivery_fee, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending Approval', 1, 50, ?, ?)`
      ).run(
        id,
        deliveryBoyCode,
        fullName,
        mobile,
        email || null,
        address,
        profilePhotoUrl || null,
        aadhaarMasked,
        aadhaarSec.hash,
        aadhaarSec.salt,
        dlMasked || null,
        now,
        now
      );
    });

    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as DbUserRow;
    const token = createSessionForUser(req, res, userRow);
    const profile = listDeliveryBoys(db, false).find((d) => d.id === id);
    res.json({
      ok: true,
      token,
      user: dbUserToPublic(userRow),
      pendingApproval: true,
      deliveryBoyId: deliveryBoyCode,
      profile,
    });
  });

  app.post('/api/delivery/login', (req, res) => {
    const ip = req.ip || 'unknown';
    const nowMs = Date.now();
    const recentFailures = (deliveryLoginIpRateLimit.get(ip) || []).filter(
      (t) => nowMs - t < 10 * 60 * 1000
    );
    if (recentFailures.length >= 15) {
      res.status(429).json({
        ok: false,
        error: 'Too many failed Delivery Boy sign-in attempts. Please wait a few minutes.',
      });
      return;
    }

    const cleanId = String(req.body?.identifier || '').trim();
    const password = String(req.body?.password || '');
    if (!cleanId || !password) {
      res.status(400).json({ ok: false, error: 'Enter your Mobile, Gmail, or Delivery Boy ID and password.' });
      return;
    }

    const normalizedMob = normalizeIndianMobile(cleanId);
    const profileRow = db
      .prepare(
        `SELECT id FROM delivery_boys WHERE mobile = ? OR UPPER(delivery_boy_id) = ? OR LOWER(email) = ?`
      )
      .get(normalizedMob || cleanId, cleanId.toUpperCase(), cleanId.toLowerCase()) as
      | { id: string }
      | undefined;

    if (!profileRow) {
      recentFailures.push(nowMs);
      deliveryLoginIpRateLimit.set(ip, recentFailures);
      res.status(401).json({ ok: false, error: 'Invalid Delivery Boy credentials.' });
      return;
    }

    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(profileRow.id) as
      | DbUserRow
      | undefined;
    if (!userRow || !verifySecret(password, userRow.salt, userRow.password_hash)) {
      recentFailures.push(nowMs);
      deliveryLoginIpRateLimit.set(ip, recentFailures);
      res.status(401).json({ ok: false, error: 'Incorrect password.' });
      return;
    }

    deliveryLoginIpRateLimit.delete(ip);
    const token = createSessionForUser(req, res, userRow);
    res.json({ ok: true, token, user: dbUserToPublic(userRow) });
  });

  // ---------------------------------------------------------------------------
  // CUSTOMER PROFILE, REVIEWS & SUPPORT
  // ---------------------------------------------------------------------------
  app.patch('/api/profile', (req, res) => {
    const sess = requireCustomer(req, res);
    if (!sess) return;

    const name = String(req.body?.name || sess.user.name).trim();
    const address = req.body?.savedAddress as ShippingAddress | undefined;
    if (name.length < 2) {
      res.status(400).json({ ok: false, error: 'Name must be at least 2 characters.' });
      return;
    }

    if (address) {
      const check = isGoalparaDistrictAddress(address.state, address.district, address.pinCode);
      if (!check.valid) {
        res.status(400).json({ ok: false, error: check.reason || 'Goalpara address required.' });
        return;
      }
      const cleanAddress: ShippingAddress = {
        fullName: address.fullName?.trim() || name,
        mobile: normalizeIndianMobile(address.mobile || sess.user.phone || ''),
        addressLine: address.addressLine.trim(),
        state: 'Assam',
        district: address.district.trim(),
        pinCode: address.pinCode.trim(),
      };
      db.prepare('UPDATE users SET name = ?, saved_address_json = ? WHERE id = ?').run(
        name,
        JSON.stringify(cleanAddress),
        sess.user.id
      );
    } else {
      db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, sess.user.id);
    }

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(sess.user.id) as unknown as DbUserRow;
    res.json({ ok: true, user: dbUserToPublic(updated) });
  });

  app.post('/api/reviews', (req, res) => {
    const productId = String(req.body?.productId || '').trim();
    const authorName = String(req.body?.authorName || '').trim();
    const comment = String(req.body?.comment || '').trim();
    const rating = Math.min(5, Math.max(1, Math.round(Number(req.body?.rating) || 5)));

    if (!getProductById(db, productId)) {
      res.status(404).json({ ok: false, error: 'Product not found.' });
      return;
    }
    if (authorName.length < 2) {
      res.status(400).json({ ok: false, error: 'Enter your name to submit a review.' });
      return;
    }
    if (comment.length < 5) {
      res.status(400).json({ ok: false, error: 'Please write at least 5 characters.' });
      return;
    }

    const sess = getSessionFromRequest(req);
    const verifiedPurchase = Boolean(
      sess &&
        listOrdersByCustomer(db, sess.user.id).some(
          (o) => o.status !== 'Cancelled' && o.items.some((i) => i.productId === productId)
        )
    );

    const rev: ProductReview = {
      id: `rev_${Date.now()}_${crypto.randomInt(100, 999)}`,
      productId,
      authorName,
      rating,
      comment,
      verifiedPurchase,
      createdAt: new Date().toISOString(),
    };

    db.prepare(
      `INSERT INTO reviews (id, product_id, author_name, rating, comment, verified_purchase, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      rev.id,
      rev.productId,
      rev.authorName,
      rev.rating,
      rev.comment,
      rev.verifiedPurchase ? 1 : 0,
      rev.createdAt
    );

    res.json({ ok: true, review: rev });
  });

  app.post('/api/support', (req, res) => {
    const name = String(req.body?.name || '').trim();
    const contact = String(req.body?.contact || '').trim();
    const orderId = String(req.body?.orderId || '').trim();
    const topic = String(req.body?.topic || 'General').trim();
    const message = String(req.body?.message || '').trim();
    if (!name || !contact || message.length < 8) {
      res.status(400).json({
        ok: false,
        error: 'Provide your name, contact number/email, and message (min 8 chars).',
      });
      return;
    }
    const ticket: SupportTicket = {
      id: `SUP-${crypto.randomInt(1000, 9999)}`,
      name,
      contact,
      orderId: orderId || undefined,
      topic,
      message,
      createdAt: new Date().toISOString(),
      status: 'Open',
    };
    db.prepare(
      'INSERT INTO tickets (id, data_json, status, created_at) VALUES (?, ?, ?, ?)'
    ).run(ticket.id, JSON.stringify(ticket), ticket.status, ticket.createdAt);
    res.json({ ok: true, ticket });
  });

  // ---------------------------------------------------------------------------
  // COUPON VALIDATION, CHECKOUT & ISOLATED CUSTOMER ORDERS
  // ---------------------------------------------------------------------------
  app.post('/api/coupons/validate', (req, res) => {
    const sess = requireCustomer(req, res);
    if (!sess) return;

    const code = String(req.body?.code || '').trim();
    const items = (req.body?.items || []) as CartItem[];
    let subtotal = 0;
    for (const item of items) {
      const p = getProductById(db, item.productId);
      if (p) subtotal += p.price * Math.max(1, Math.floor(Number(item.quantity) || 1));
    }

    const cards = listMemberCards(db).filter(
      (c) => c.customerId === sess.user.id || (sess.user.phone && c.mobile === sess.user.phone)
    );
    const result = evaluateCouponOnItems(db, code, sess.user.id, items, subtotal, cards);
    if (!result.valid) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  app.get('/api/orders/mine', (req, res) => {
    const sess = requireCustomer(req, res);
    if (!sess) return;
    const orders = listOrdersByCustomer(db, sess.user.id);
    res.json({ ok: true, orders });
  });

  function validateCheckoutAddressInput(address: ShippingAddress | undefined): string | null {
    if (!address || !address.fullName?.trim() || address.fullName.trim().length < 2) {
      return 'Please enter a valid customer name.';
    }
    if (!isValidIndianMobile(address.mobile || '')) {
      return 'Enter a valid 10-digit Indian mobile number.';
    }
    if (!address.addressLine?.trim() || address.addressLine.trim().length < 8) {
      return 'Please enter your complete house/street address.';
    }
    const goalparaCheck = isGoalparaDistrictAddress(
      address.state || '',
      address.district || '',
      address.pinCode || ''
    );
    if (!goalparaCheck.valid) {
      return goalparaCheck.reason || 'Delivery is currently available only in Goalpara district, Assam.';
    }
    return null;
  }

  function checkPaymentMethodEnabled(
    cfg: ResolvedGatewayConfig,
    method: PaymentMethod,
    subMethod?: string
  ): string | null {
    if (method === 'COD') {
      return cfg.methods.cod ? null : 'Cash on Delivery is currently disabled by Store Admin.';
    }
    if (method === 'CARD') {
      return cfg.methods.card
        ? null
        : 'Debit / Credit Card payments are currently disabled by Store Admin.';
    }
    if (method === 'NETBANKING') {
      return cfg.methods.netbanking
        ? null
        : 'Net Banking payments are currently disabled by Store Admin.';
    }
    if (method === 'UPI') {
      if (!cfg.methods.upi) {
        return 'UPI payments are currently disabled by Store Admin.';
      }
      if (subMethod === 'gpay' && !cfg.methods.gpay) {
        return 'Google Pay UPI is currently disabled by Store Admin.';
      }
      if (subMethod === 'phonepe' && !cfg.methods.phonepe) {
        return 'PhonePe UPI is currently disabled by Store Admin.';
      }
      if (subMethod === 'paytm' && !cfg.methods.paytm) {
        return 'Paytm UPI is currently disabled by Store Admin.';
      }
      if (subMethod === 'other' && !cfg.methods.otherUpi) {
        return 'Other UPI Apps / VPA option is currently disabled by Store Admin.';
      }
      return null;
    }
    return 'Unsupported payment method selected.';
  }

  function getCashfreeBaseUrl(cfg: ResolvedGatewayConfig): string {
    return cfg.cashfreeEnv === 'production'
      ? 'https://api.cashfree.com/pg'
      : 'https://sandbox.cashfree.com/pg';
  }

  function mapGatewayMethodLabel(method: PaymentMethod, subMethod?: string): string {
    if (method === 'CARD') return 'Debit / Credit Card';
    if (method === 'NETBANKING') return 'Net Banking';
    if (method === 'COD') return 'Cash on Delivery';
    if (subMethod === 'gpay') return 'Google Pay (UPI)';
    if (subMethod === 'phonepe') return 'PhonePe (UPI)';
    if (subMethod === 'paytm') return 'Paytm (UPI)';
    if (subMethod === 'manual_qr') return 'Manual UPI QR';
    return 'UPI Payment';
  }

  async function syncPaymentWithGatewayStatus(
    txRow: DbPaymentTransactionRow
  ): Promise<{
    paymentState: 'captured' | 'pending' | 'failed';
    order?: Order;
    transaction: PaymentTransaction;
    reason?: string;
  }> {
    if (txRow.order_id && (txRow.status === 'captured' || txRow.status === 'refunded' || txRow.status === 'partially_refunded')) {
      const orderRow = db
        .prepare('SELECT data_json FROM orders WHERE id = ?')
        .get(txRow.order_id) as { data_json: string } | undefined;
      return {
        paymentState: 'captured',
        order: orderRow ? (JSON.parse(orderRow.data_json) as Order) : undefined,
        transaction: mapPaymentTransactionRow(txRow),
      };
    }

    const cfg = getResolvedGatewayConfig(db);
    const now = new Date().toISOString();

    if (txRow.gateway === 'razorpay' && txRow.gateway_order_id && cfg.razorpayKeyId && cfg.razorpayKeySecret) {
      try {
        const rzp = new Razorpay({
          key_id: cfg.razorpayKeyId,
          key_secret: cfg.razorpayKeySecret,
        });
        const orderPayments = await rzp.orders.fetchPayments(txRow.gateway_order_id);
        const items = Array.isArray(orderPayments?.items) ? orderPayments.items : [];

        const capturedPay = items.find(
          (p) =>
            p.status === 'captured' &&
            Number(p.amount) === txRow.amount * 100 &&
            String(p.currency || 'INR').toUpperCase() === 'INR'
        );
        if (capturedPay) {
          const finalized = finalizeCapturedPaymentTransaction(db, {
            transactionId: txRow.id,
            gatewayPaymentId: String(capturedPay.id),
            gatewayOrderId: txRow.gateway_order_id,
            upiVpa: capturedPay.vpa || undefined,
            gatewayPayload: capturedPay,
          });
          return {
            paymentState: 'captured',
            order: finalized.order,
            transaction: finalized.transaction,
          };
        }

        const authorizedPay = items.find(
          (p) =>
            p.status === 'authorized' &&
            Number(p.amount) === txRow.amount * 100 &&
            String(p.currency || 'INR').toUpperCase() === 'INR'
        );
        if (authorizedPay) {
          try {
            const cap = await rzp.payments.capture(
              String(authorizedPay.id),
              txRow.amount * 100,
              'INR'
            );
            if (cap && cap.status === 'captured') {
              const finalized = finalizeCapturedPaymentTransaction(db, {
                transactionId: txRow.id,
                gatewayPaymentId: String(cap.id || authorizedPay.id),
                gatewayOrderId: txRow.gateway_order_id,
                upiVpa: cap.vpa || authorizedPay.vpa || undefined,
                gatewayPayload: cap,
              });
              return {
                paymentState: 'captured',
                order: finalized.order,
                transaction: finalized.transaction,
              };
            }
          } catch {
            // Fall through to pending if capture is awaiting settlement
          }
          db.prepare(
            `UPDATE payment_transactions SET status = 'pending', gateway_payment_id = COALESCE(gateway_payment_id, ?), updated_at = ? WHERE id = ?`
          ).run(String(authorizedPay.id), now, txRow.id);
          const pendingRow = db
            .prepare('SELECT * FROM payment_transactions WHERE id = ?')
            .get(txRow.id) as unknown as DbPaymentTransactionRow;
          return {
            paymentState: 'pending',
            transaction: mapPaymentTransactionRow(pendingRow),
          };
        }

        const failedPay = items.find((p) => p.status === 'failed');
        if (failedPay) {
          const reason =
            failedPay.error_description ||
            failedPay.error_reason ||
            'Payment failed on payment gateway.';
          db.prepare(
            `UPDATE payment_transactions SET status = 'failed', gateway_payment_id = COALESCE(gateway_payment_id, ?), failure_reason = ?, gateway_response_json = ?, updated_at = ? WHERE id = ?`
          ).run(String(failedPay.id), reason, JSON.stringify(failedPay), now, txRow.id);
          const failRow = db
            .prepare('SELECT * FROM payment_transactions WHERE id = ?')
            .get(txRow.id) as unknown as DbPaymentTransactionRow;
          return {
            paymentState: 'failed',
            transaction: mapPaymentTransactionRow(failRow),
            reason,
          };
        }
      } catch {
        // Gateway check temporary network failure - return current DB state
      }
    }

    if (txRow.gateway === 'cashfree' && txRow.gateway_order_id && cfg.cashfreeAppId && cfg.cashfreeSecretKey) {
      try {
        const cfBase = getCashfreeBaseUrl(cfg);
        const cfResp = await fetch(
          `${cfBase}/orders/${encodeURIComponent(txRow.gateway_order_id)}/payments`,
          {
            method: 'GET',
            headers: {
              'x-client-id': cfg.cashfreeAppId,
              'x-client-secret': cfg.cashfreeSecretKey,
              'x-api-version': '2023-08-01',
            },
            signal: AbortSignal.timeout(10000),
          }
        );
        if (cfResp.ok) {
          const payments = (await cfResp.json()) as Array<{
            cf_payment_id?: string | number;
            payment_status?: string;
            payment_amount?: number;
            payment_currency?: string;
            payment_message?: string;
            payment_method?: { upi?: { upi_id?: string } };
          }>;
          const list = Array.isArray(payments) ? payments : [];
          const paid = list.find(
            (p) =>
              String(p.payment_status || '').toUpperCase() === 'SUCCESS' &&
              Math.round(Number(p.payment_amount || 0)) === txRow.amount &&
              String(p.payment_currency || 'INR').toUpperCase() === 'INR'
          );
          if (paid && paid.cf_payment_id) {
            const finalized = finalizeCapturedPaymentTransaction(db, {
              transactionId: txRow.id,
              gatewayPaymentId: String(paid.cf_payment_id),
              gatewayOrderId: txRow.gateway_order_id,
              upiVpa: paid.payment_method?.upi?.upi_id || undefined,
              gatewayPayload: paid,
            });
            return {
              paymentState: 'captured',
              order: finalized.order,
              transaction: finalized.transaction,
            };
          }
          const pending = list.find((p) =>
            ['PENDING', 'NOT_ATTEMPTED'].includes(String(p.payment_status || '').toUpperCase())
          );
          if (pending) {
            db.prepare(
              `UPDATE payment_transactions SET status = 'pending', updated_at = ? WHERE id = ?`
            ).run(now, txRow.id);
            const pRow = db
              .prepare('SELECT * FROM payment_transactions WHERE id = ?')
              .get(txRow.id) as unknown as DbPaymentTransactionRow;
            return { paymentState: 'pending', transaction: mapPaymentTransactionRow(pRow) };
          }
          const failed = list.find((p) =>
            ['FAILED', 'USER_DROPPED', 'VOID', 'CANCELLED'].includes(
              String(p.payment_status || '').toUpperCase()
            )
          );
          if (failed) {
            const reason = failed.payment_message || 'Payment did not complete on Cashfree.';
            db.prepare(
              `UPDATE payment_transactions SET status = 'failed', failure_reason = ?, gateway_response_json = ?, updated_at = ? WHERE id = ?`
            ).run(reason, JSON.stringify(failed), now, txRow.id);
            const fRow = db
              .prepare('SELECT * FROM payment_transactions WHERE id = ?')
              .get(txRow.id) as unknown as DbPaymentTransactionRow;
            return {
              paymentState: 'failed',
              transaction: mapPaymentTransactionRow(fRow),
              reason,
            };
          }
        }
      } catch {
        // Ignore transient Cashfree polling error
      }
    }

    const latestRow = db
      .prepare('SELECT * FROM payment_transactions WHERE id = ?')
      .get(txRow.id) as unknown as DbPaymentTransactionRow;
    return {
      paymentState:
        latestRow.status === 'failed' || latestRow.status === 'cancelled'
          ? 'failed'
          : 'pending',
      transaction: mapPaymentTransactionRow(latestRow),
      reason: latestRow.failure_reason || undefined,
    };
  }

  app.post('/api/orders', (req, res) => {
    const sess = requireCustomer(req, res);
    if (!sess) return;

    const address = req.body?.address as ShippingAddress;
    const items = (req.body?.items || []) as CartItem[];
    const paymentMethod = req.body?.paymentMethod as PaymentMethod;
    const upiTransactionId = String(req.body?.upiTransactionId || '').trim();
    const memberCardId = req.body?.memberCardId ? String(req.body.memberCardId) : undefined;
    const couponCode = req.body?.couponCode ? String(req.body.couponCode) : undefined;
    const bonusAmountToUse = Number(req.body?.bonusAmountToUse || 0);
    const checkoutIntentId =
      String(req.body?.checkoutIntentId || '').trim() ||
      `cod_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;

    const addrErr = validateCheckoutAddressInput(address);
    if (addrErr) {
      res.status(400).json({ ok: false, error: addrErr });
      return;
    }

    const gatewayCfg = getResolvedGatewayConfig(db);
    if (paymentMethod !== 'COD' && paymentMethod !== 'UPI') {
      res.status(400).json({
        ok: false,
        error: 'Online card and net banking payments must be completed and verified through the payment gateway.',
      });
      return;
    }
    if (paymentMethod === 'UPI' && !gatewayCfg.methods.manualUpiQr) {
      res.status(400).json({
        ok: false,
        error:
          'Online UPI orders must be verified through the payment gateway. Click Pay Now to complete UPI payment.',
      });
      return;
    }

    const methodDisabledErr = checkPaymentMethodEnabled(gatewayCfg, paymentMethod);
    if (methodDisabledErr) {
      res.status(403).json({ ok: false, error: methodDisabledErr });
      return;
    }

    try {
      const created = runTransaction(db, () => {
        const freshUser = db
          .prepare('SELECT * FROM users WHERE id = ?')
          .get(sess.user.id) as unknown as DbUserRow;

        let normalizedUtr: string | undefined;
        if (paymentMethod === 'UPI') {
          const utrCheck = validateUpiForDb(db, upiTransactionId);
          if (!utrCheck.valid) {
            throw new Error(utrCheck.reason || 'Invalid UPI transaction reference.');
          }
          normalizedUtr = utrCheck.normalized;
        }

        const existingOrderRow = db
          .prepare('SELECT data_json FROM orders WHERE checkout_intent_id = ? LIMIT 1')
          .get(checkoutIntentId) as { data_json: string } | undefined;
        if (existingOrderRow) {
          return JSON.parse(existingOrderRow.data_json) as Order;
        }

        const now = new Date().toISOString();
        const txId = `ptx_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
        const receiptNumber = `RCPT-${Date.now().toString(36).toUpperCase()}-${crypto.randomInt(100, 999)}`;

        const newOrder = createOrderAtomically(db, {
          user: freshUser,
          address,
          items,
          paymentMethod,
          paymentSubMethod: paymentMethod === 'UPI' ? 'Manual UPI QR' : 'Cash on Delivery',
          paymentGateway: paymentMethod === 'UPI' ? 'manual_upi' : 'cod',
          paymentStatus:
            paymentMethod === 'UPI' ? 'Pending Verification' : 'Pay on Delivery',
          paymentTransactionId: txId,
          paymentReceiptNumber: receiptNumber,
          upiTransactionId: normalizedUtr,
          memberCardId,
          couponCode,
          bonusAmountToUse,
          checkoutIntentId,
        });

        const snapshot: CheckoutSnapshot = {
          address,
          items: newOrder.items,
          paymentMethod,
          subMethod: paymentMethod === 'UPI' ? 'manual_qr' : 'cod',
          memberCardId,
          couponCode,
          bonusAmountToUse,
          checkoutIntentId,
        };

        db.prepare(
          `INSERT OR IGNORE INTO payment_transactions (
            id, checkout_intent_id, order_id, customer_id, gateway, gateway_order_id, gateway_payment_id,
            method, sub_method, upi_vpa, amount, currency, status, receipt_number,
            checkout_snapshot_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, NULL, ?, 'INR', ?, ?, ?, ?, ?)`
        ).run(
          txId,
          checkoutIntentId,
          newOrder.id,
          freshUser.id,
          paymentMethod === 'UPI' ? 'manual_upi' : 'cod',
          normalizedUtr || null,
          paymentMethod,
          mapGatewayMethodLabel(paymentMethod, paymentMethod === 'UPI' ? 'manual_qr' : 'cod'),
          newOrder.total,
          'pending',
          receiptNumber,
          JSON.stringify(snapshot),
          now,
          now
        );

        return newOrder;
      });

      const updatedUser = db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(sess.user.id) as unknown as DbUserRow;
      res.json({ ok: true, order: created, user: dbUserToPublic(updatedUser) });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Could not place order.',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // ONLINE PAYMENT GATEWAY (RAZORPAY & CASHFREE) — CREATE, VERIFY, POLL, WEBHOOKS
  // ---------------------------------------------------------------------------
  app.post('/api/payments/create-order', async (req, res) => {
    const sess = requireCustomer(req, res);
    if (!sess) return;

    const ip = req.ip || 'unknown';
    if (!checkAndRecordIpWindow(paymentCreateRateLimit, `${sess.user.id}:${ip}`, 25, 10 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        error: 'Too many payment initiation attempts. Please wait a minute and try again.',
      });
      return;
    }

    const address = req.body?.address as ShippingAddress;
    const items = (req.body?.items || []) as CartItem[];
    const paymentMethod = req.body?.paymentMethod as PaymentMethod;
    const subMethod = req.body?.subMethod ? String(req.body.subMethod).trim().toLowerCase() : undefined;
    const upiVpa = req.body?.upiVpa ? String(req.body.upiVpa).trim() : '';
    const memberCardId = req.body?.memberCardId ? String(req.body.memberCardId) : undefined;
    const couponCode = req.body?.couponCode ? String(req.body.couponCode) : undefined;
    const bonusAmountToUse = Number(req.body?.bonusAmountToUse || 0);
    const checkoutIntentId =
      String(req.body?.checkoutIntentId || '').trim() ||
      `intent_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;

    const addrErr = validateCheckoutAddressInput(address);
    if (addrErr) {
      res.status(400).json({ ok: false, error: addrErr });
      return;
    }

    if (paymentMethod !== 'UPI' && paymentMethod !== 'CARD' && paymentMethod !== 'NETBANKING') {
      res.status(400).json({
        ok: false,
        error: 'Select UPI, Debit/Credit Card, or Net Banking for online payment.',
      });
      return;
    }

    if (upiVpa && !isValidUpiId(upiVpa)) {
      res.status(400).json({
        ok: false,
        error: 'Enter a valid UPI ID (e.g. yourname@okicici or mobile@ybl).',
      });
      return;
    }

    const cfg = getResolvedGatewayConfig(db);
    const methodDisabledErr = checkPaymentMethodEnabled(cfg, paymentMethod, subMethod);
    if (methodDisabledErr) {
      res.status(403).json({ ok: false, error: methodDisabledErr });
      return;
    }

    const evalRes = evaluateOrderPricing(db, {
      user: sess.user,
      items,
      paymentMethod,
      memberCardId,
      couponCode,
      bonusAmountToUse,
    });
    if (!evalRes.ok) {
      res.status(400).json({ ok: false, error: evalRes.error });
      return;
    }
    const { summary } = evalRes;

    if (summary.total < 1) {
      res.status(400).json({
        ok: false,
        error: 'Payable online amount must be at least ₹1. Adjust wallet bonus or select Cash on Delivery.',
      });
      return;
    }

    // Check idempotency for existing checkoutIntentId
    const existingTx = db
      .prepare('SELECT * FROM payment_transactions WHERE checkout_intent_id = ?')
      .get(checkoutIntentId) as DbPaymentTransactionRow | undefined;

    if (existingTx) {
      if (existingTx.customer_id !== sess.user.id) {
        res.status(403).json({ ok: false, error: 'Invalid checkout session identifier.' });
        return;
      }
      if (existingTx.order_id && existingTx.status === 'captured') {
        const ordRow = db
          .prepare('SELECT data_json FROM orders WHERE id = ?')
          .get(existingTx.order_id) as { data_json: string } | undefined;
        res.json({
          ok: true,
          alreadyPaid: true,
          order: ordRow ? (JSON.parse(ordRow.data_json) as Order) : undefined,
          transaction: mapPaymentTransactionRow(existingTx),
        });
        return;
      }
      if (
        existingTx.gateway === cfg.activeGateway &&
        existingTx.amount === summary.total &&
        existingTx.method === paymentMethod &&
        existingTx.gateway_order_id &&
        (existingTx.status === 'created' || existingTx.status === 'pending')
      ) {
        const reusedCfg = getResolvedGatewayConfig(db);
        res.json({
          ok: true,
          reused: true,
          gateway: reusedCfg.activeGateway,
          gatewayMode: reusedCfg.gatewayMode,
          transaction: mapPaymentTransactionRow(existingTx),
          keyId: reusedCfg.activeGateway === 'razorpay' ? reusedCfg.razorpayKeyId : reusedCfg.cashfreeAppId,
          gatewayOrderId: existingTx.gateway_order_id,
          paymentSessionId:
            existingTx.gateway === 'cashfree' && existingTx.gateway_response_json
              ? (JSON.parse(existingTx.gateway_response_json) as { payment_session_id?: string })
                  .payment_session_id
              : undefined,
          amount: existingTx.amount,
          amountPaise: existingTx.amount * 100,
          currency: 'INR',
          prefill: {
            name: address.fullName.trim(),
            email: sess.user.email,
            contact: normalizeIndianMobile(address.mobile || sess.user.phone || ''),
            vpa: upiVpa || undefined,
          },
        });
        return;
      }
    }

    const gatewayReady =
      cfg.activeGateway === 'razorpay'
        ? Boolean(cfg.razorpayKeyId && cfg.razorpayKeySecret)
        : Boolean(cfg.cashfreeAppId && cfg.cashfreeSecretKey);

    if (!gatewayReady) {
      res.status(503).json({
        ok: false,
        gatewayNotConfigured: true,
        activeGateway: cfg.activeGateway,
        error: `${cfg.activeGateway === 'razorpay' ? 'Razorpay' : 'Cashfree'} API credentials are not configured yet. Store Admin can add Key ID / Secret in Admin Dashboard → Payment Settings or configure environment Secrets.`,
      });
      return;
    }

    const now = new Date().toISOString();
    const txId =
      existingTx && !existingTx.order_id
        ? existingTx.id
        : `ptx_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const subMethodLabel = mapGatewayMethodLabel(paymentMethod, subMethod);
    const snapshot: CheckoutSnapshot = {
      address: {
        ...address,
        fullName: address.fullName.trim(),
        mobile: normalizeIndianMobile(address.mobile),
        addressLine: address.addressLine.trim(),
        state: 'Assam',
        district: address.district.trim(),
        pinCode: address.pinCode.trim(),
      },
      items: summary.verifiedItems,
      paymentMethod,
      subMethod: subMethodLabel,
      memberCardId,
      couponCode,
      bonusAmountToUse: summary.bonusUsedAmount,
      checkoutIntentId,
    };

    if (cfg.activeGateway === 'razorpay') {
      try {
        const rzp = new Razorpay({
          key_id: cfg.razorpayKeyId,
          key_secret: cfg.razorpayKeySecret,
        });
        const rzpOrder = await rzp.orders.create({
          amount: summary.total * 100,
          currency: 'INR',
          receipt: txId.slice(0, 40),
          notes: {
            transactionId: txId,
            checkoutIntentId,
            customerId: sess.user.id,
            method: paymentMethod,
            subMethod: subMethodLabel,
          },
        });

        db.prepare(
          `INSERT INTO payment_transactions (
            id, checkout_intent_id, order_id, customer_id, gateway, gateway_order_id, gateway_payment_id,
            method, sub_method, upi_vpa, amount, currency, status, failure_reason,
            checkout_snapshot_json, gateway_response_json, created_at, updated_at
          ) VALUES (?, ?, NULL, ?, 'razorpay', ?, NULL, ?, ?, ?, ?, 'INR', 'created', NULL, ?, ?, ?, ?)
          ON CONFLICT(checkout_intent_id) DO UPDATE SET
            gateway = 'razorpay',
            gateway_order_id = excluded.gateway_order_id,
            gateway_payment_id = NULL,
            method = excluded.method,
            sub_method = excluded.sub_method,
            upi_vpa = excluded.upi_vpa,
            amount = excluded.amount,
            status = 'created',
            failure_reason = NULL,
            checkout_snapshot_json = excluded.checkout_snapshot_json,
            gateway_response_json = excluded.gateway_response_json,
            updated_at = excluded.updated_at`
        ).run(
          txId,
          checkoutIntentId,
          sess.user.id,
          rzpOrder.id,
          paymentMethod,
          subMethodLabel,
          upiVpa || null,
          summary.total,
          JSON.stringify(snapshot),
          JSON.stringify(rzpOrder),
          now,
          now
        );

        const row = db
          .prepare('SELECT * FROM payment_transactions WHERE id = ?')
          .get(txId) as unknown as DbPaymentTransactionRow;

        res.json({
          ok: true,
          gateway: 'razorpay',
          gatewayMode: cfg.gatewayMode,
          transaction: mapPaymentTransactionRow(row),
          keyId: cfg.razorpayKeyId,
          gatewayOrderId: rzpOrder.id,
          amount: summary.total,
          amountPaise: summary.total * 100,
          currency: 'INR',
          prefill: {
            name: snapshot.address.fullName,
            email: sess.user.email,
            contact: snapshot.address.mobile || sess.user.phone || '',
            vpa: upiVpa || undefined,
          },
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to initiate Razorpay order.';
        res.status(502).json({
          ok: false,
          error: `Razorpay order creation failed: ${msg}`,
        });
      }
      return;
    }

    // Cashfree PG Order Creation
    try {
      const cfBase = getCashfreeBaseUrl(cfg);
      const cfOrderId = `cf_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      const baseUrl = resolveSafeAppBaseUrl(req);
      const cfResp = await fetch(`${cfBase}/orders`, {
        method: 'POST',
        headers: {
          'x-client-id': cfg.cashfreeAppId,
          'x-client-secret': cfg.cashfreeSecretKey,
          'x-api-version': '2023-08-01',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          order_id: cfOrderId,
          order_amount: summary.total,
          order_currency: 'INR',
          customer_details: {
            customer_id: sess.user.id,
            customer_name: snapshot.address.fullName,
            customer_email: sess.user.email || `customer_${sess.user.id.slice(-6)}@nimofashion.in`,
            customer_phone: snapshot.address.mobile || sess.user.phone || '9999999999',
          },
          order_meta: {
            return_url: `${baseUrl}/?cf_tx=${encodeURIComponent(txId)}&order_id={order_id}`,
          },
          order_note: `NIMO Fashion (${subMethodLabel})`,
        }),
        signal: AbortSignal.timeout(12000),
      });

      const cfData = (await cfResp.json().catch(() => null)) as {
        cf_order_id?: string | number;
        order_id?: string;
        payment_session_id?: string;
        message?: string;
      } | null;

      if (!cfResp.ok || !cfData?.payment_session_id) {
        res.status(502).json({
          ok: false,
          error:
            cfData?.message ||
            'Failed to initiate Cashfree payment order. Verify your Cashfree App ID & Secret Key.',
        });
        return;
      }

      db.prepare(
        `INSERT INTO payment_transactions (
          id, checkout_intent_id, order_id, customer_id, gateway, gateway_order_id, gateway_payment_id,
          method, sub_method, upi_vpa, amount, currency, status, failure_reason,
          checkout_snapshot_json, gateway_response_json, created_at, updated_at
        ) VALUES (?, ?, NULL, ?, 'cashfree', ?, NULL, ?, ?, ?, ?, 'INR', 'created', NULL, ?, ?, ?, ?)
        ON CONFLICT(checkout_intent_id) DO UPDATE SET
          gateway = 'cashfree',
          gateway_order_id = excluded.gateway_order_id,
          gateway_payment_id = NULL,
          method = excluded.method,
          sub_method = excluded.sub_method,
          upi_vpa = excluded.upi_vpa,
          amount = excluded.amount,
          status = 'created',
          failure_reason = NULL,
          checkout_snapshot_json = excluded.checkout_snapshot_json,
          gateway_response_json = excluded.gateway_response_json,
          updated_at = excluded.updated_at`
      ).run(
        txId,
        checkoutIntentId,
        sess.user.id,
        cfData.order_id || cfOrderId,
        paymentMethod,
        subMethodLabel,
        upiVpa || null,
        summary.total,
        JSON.stringify(snapshot),
        JSON.stringify(cfData),
        now,
        now
      );

      const row = db
        .prepare('SELECT * FROM payment_transactions WHERE id = ?')
        .get(txId) as unknown as DbPaymentTransactionRow;

      res.json({
        ok: true,
        gateway: 'cashfree',
        gatewayMode: cfg.gatewayMode,
        transaction: mapPaymentTransactionRow(row),
        keyId: cfg.cashfreeAppId,
        gatewayOrderId: cfData.order_id || cfOrderId,
        paymentSessionId: cfData.payment_session_id,
        amount: summary.total,
        amountPaise: summary.total * 100,
        currency: 'INR',
        prefill: {
          name: snapshot.address.fullName,
          email: sess.user.email,
          contact: snapshot.address.mobile || sess.user.phone || '',
          vpa: upiVpa || undefined,
        },
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error:
          err instanceof Error
            ? `Cashfree connection failed: ${err.message}`
            : 'Could not reach Cashfree gateway.',
      });
    }
  });

  app.post('/api/payments/verify', async (req, res) => {
    const sess = requireCustomer(req, res);
    if (!sess) return;

    const ip = req.ip || 'unknown';
    if (!checkAndRecordIpWindow(paymentVerifyRateLimit, `${sess.user.id}:${ip}`, 40, 10 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        error: 'Too many verification checks. Wait a few seconds and try again.',
      });
      return;
    }

    const transactionId = String(req.body?.transactionId || '').trim();
    const razorpayOrderId = String(req.body?.razorpay_order_id || '').trim();
    const razorpayPaymentId = String(req.body?.razorpay_payment_id || '').trim();
    const razorpaySignature = String(req.body?.razorpay_signature || '').trim();

    if (!transactionId) {
      res.status(400).json({ ok: false, error: 'Missing payment transaction ID.' });
      return;
    }

    const txRow = db
      .prepare('SELECT * FROM payment_transactions WHERE id = ?')
      .get(transactionId) as DbPaymentTransactionRow | undefined;
    if (!txRow || txRow.customer_id !== sess.user.id) {
      res.status(404).json({ ok: false, error: 'Payment transaction not found for your account.' });
      return;
    }

    if (txRow.order_id && txRow.status === 'captured') {
      const ordRow = db
        .prepare('SELECT data_json FROM orders WHERE id = ?')
        .get(txRow.order_id) as { data_json: string } | undefined;
      if (ordRow) {
        res.json({
          ok: true,
          paymentState: 'captured',
          order: JSON.parse(ordRow.data_json) as Order,
          transaction: mapPaymentTransactionRow(txRow),
        });
        return;
      }
    }

    const cfg = getResolvedGatewayConfig(db);
    const now = new Date().toISOString();

    if (txRow.gateway === 'razorpay') {
      if (!cfg.razorpayKeyId || !cfg.razorpayKeySecret) {
        res.status(503).json({
          ok: false,
          error: 'Razorpay credentials are not configured on the server.',
        });
        return;
      }
      if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        const synced = await syncPaymentWithGatewayStatus(txRow);
        res.status(synced.paymentState === 'captured' ? 200 : 400).json({
          ok: synced.paymentState === 'captured' || synced.paymentState === 'pending',
          paymentState: synced.paymentState,
          order: synced.order,
          transaction: synced.transaction,
          error: synced.reason || 'Missing Razorpay payment signature fields.',
        });
        return;
      }
      if (razorpayOrderId !== txRow.gateway_order_id) {
        res.status(400).json({
          ok: false,
          paymentState: 'failed',
          error: 'Payment order mismatch detected. Order creation blocked.',
        });
        return;
      }

      const expectedSig = crypto
        .createHmac('sha256', cfg.razorpayKeySecret)
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest('hex');
      const sigBuf = Buffer.from(razorpaySignature, 'utf8');
      const expBuf = Buffer.from(expectedSig, 'utf8');
      const signatureValid =
        sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);

      if (!signatureValid) {
        db.prepare(
          `UPDATE payment_transactions SET status = 'failed', failure_reason = ?, updated_at = ? WHERE id = ?`
        ).run('Invalid Razorpay payment signature verification.', now, txRow.id);
        res.status(400).json({
          ok: false,
          paymentState: 'failed',
          error: 'Payment signature verification failed. Please do not worry — if debited, contact support or try again.',
        });
        return;
      }

      try {
        const rzp = new Razorpay({
          key_id: cfg.razorpayKeyId,
          key_secret: cfg.razorpayKeySecret,
        });
        let payment = await rzp.payments.fetch(razorpayPaymentId);

        if (
          payment.order_id !== txRow.gateway_order_id ||
          Number(payment.amount) !== txRow.amount * 100 ||
          String(payment.currency || 'INR').toUpperCase() !== 'INR'
        ) {
          db.prepare(
            `UPDATE payment_transactions SET status = 'failed', failure_reason = ?, gateway_response_json = ?, updated_at = ? WHERE id = ?`
          ).run(
            'Gateway payment amount or order ID did not match expected order total.',
            JSON.stringify(payment),
            now,
            txRow.id
          );
          res.status(400).json({
            ok: false,
            paymentState: 'failed',
            error: 'Verified payment amount mismatch. Order was not confirmed.',
          });
          return;
        }

        if (payment.status === 'authorized') {
          payment = await rzp.payments.capture(
            razorpayPaymentId,
            txRow.amount * 100,
            'INR'
          );
        }

        if (payment.status === 'captured') {
          try {
            const finalized = finalizeCapturedPaymentTransaction(db, {
              transactionId: txRow.id,
              gatewayPaymentId: String(payment.id),
              gatewayOrderId: razorpayOrderId,
              upiVpa: payment.vpa || undefined,
              gatewayPayload: payment,
            });
            res.json({
              ok: true,
              paymentState: 'captured',
              order: finalized.order,
              transaction: finalized.transaction,
            });
          } catch (orderErr) {
            const reason =
              orderErr instanceof Error ? orderErr.message : 'Order creation failed after capture.';
            db.prepare(
              `UPDATE payment_transactions SET status = 'captured', gateway_payment_id = ?, failure_reason = ?, gateway_response_json = ?, updated_at = ? WHERE id = ?`
            ).run(
              String(payment.id),
              `Captured on gateway; manual order/refund check needed: ${reason}`,
              JSON.stringify(payment),
              now,
              txRow.id
            );
            res.status(409).json({ ok: false, paymentState: 'failed', error: reason });
          }
          return;
        }

        if (payment.status === 'created') {
          db.prepare(
            `UPDATE payment_transactions SET status = 'pending', gateway_payment_id = ?, gateway_response_json = ?, updated_at = ? WHERE id = ?`
          ).run(String(payment.id), JSON.stringify(payment), now, txRow.id);
          const pendingRow = db
            .prepare('SELECT * FROM payment_transactions WHERE id = ?')
            .get(txRow.id) as unknown as DbPaymentTransactionRow;
          res.json({
            ok: true,
            paymentState: 'pending',
            transaction: mapPaymentTransactionRow(pendingRow),
          });
          return;
        }

        const failReason =
          payment.error_description || payment.error_reason || 'Payment failed on Razorpay.';
        db.prepare(
          `UPDATE payment_transactions SET status = 'failed', gateway_payment_id = ?, failure_reason = ?, gateway_response_json = ?, updated_at = ? WHERE id = ?`
        ).run(String(payment.id), failReason, JSON.stringify(payment), now, txRow.id);
        res.status(400).json({ ok: false, paymentState: 'failed', error: failReason });
      } catch (err) {
        res.status(502).json({
          ok: false,
          paymentState: 'pending',
          error:
            err instanceof Error
              ? `Could not confirm payment status with Razorpay yet: ${err.message}`
              : 'Gateway verification temporarily unavailable.',
        });
      }
      return;
    }

    // Cashfree server-to-server verification
    const synced = await syncPaymentWithGatewayStatus(txRow);
    if (synced.paymentState === 'captured' && synced.order) {
      res.json({
        ok: true,
        paymentState: 'captured',
        order: synced.order,
        transaction: synced.transaction,
      });
      return;
    }
    if (synced.paymentState === 'pending') {
      res.json({
        ok: true,
        paymentState: 'pending',
        transaction: synced.transaction,
      });
      return;
    }
    res.status(400).json({
      ok: false,
      paymentState: 'failed',
      transaction: synced.transaction,
      error: synced.reason || 'Payment was not completed.',
    });
  });

  app.get('/api/payments/status/:transactionId', async (req, res) => {
    const sess = requireCustomer(req, res);
    if (!sess) return;
    const txRow = db
      .prepare('SELECT * FROM payment_transactions WHERE id = ?')
      .get(req.params.transactionId) as DbPaymentTransactionRow | undefined;
    if (!txRow || txRow.customer_id !== sess.user.id) {
      res.status(404).json({ ok: false, error: 'Payment transaction not found.' });
      return;
    }
    const synced = await syncPaymentWithGatewayStatus(txRow);
    res.json({
      ok: true,
      paymentState: synced.paymentState,
      order: synced.order,
      transaction: synced.transaction,
      error: synced.reason,
    });
  });

  app.post('/api/payments/mark-failed', async (req, res) => {
    const sess = requireCustomer(req, res);
    if (!sess) return;
    const transactionId = String(req.body?.transactionId || '').trim();
    const cancelled = Boolean(req.body?.cancelled);
    const reason = String(req.body?.reason || '').trim() ||
      (cancelled ? 'Cancelled by customer before completing payment.' : 'Payment failed.');

    const txRow = db
      .prepare('SELECT * FROM payment_transactions WHERE id = ?')
      .get(transactionId) as DbPaymentTransactionRow | undefined;
    if (!txRow || txRow.customer_id !== sess.user.id) {
      res.status(404).json({ ok: false, error: 'Payment transaction not found.' });
      return;
    }

    // Never overwrite a payment that actually succeeded on the gateway
    const synced = await syncPaymentWithGatewayStatus(txRow);
    if (synced.paymentState === 'captured' && synced.order) {
      res.json({
        ok: true,
        paymentState: 'captured',
        order: synced.order,
        transaction: synced.transaction,
      });
      return;
    }

    const nextStatus = cancelled ? 'cancelled' : 'failed';
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE payment_transactions SET status = ?, failure_reason = ?, updated_at = ? WHERE id = ? AND order_id IS NULL`
    ).run(nextStatus, reason, now, txRow.id);

    const updated = db
      .prepare('SELECT * FROM payment_transactions WHERE id = ?')
      .get(txRow.id) as unknown as DbPaymentTransactionRow;
    res.json({
      ok: true,
      paymentState: 'failed',
      transaction: mapPaymentTransactionRow(updated),
      error: reason,
    });
  });

  app.post('/api/webhooks/razorpay', (req, res) => {
    const signature = String(req.headers['x-razorpay-signature'] || '').trim();
    const cfg = getResolvedGatewayConfig(db);
    if (!cfg.razorpayWebhookSecret) {
      res.status(503).json({ ok: false, error: 'Razorpay webhook secret not configured.' });
      return;
    }
    const rawBody =
      (req as express.Request & { rawBody?: Buffer }).rawBody?.toString('utf8') ||
      JSON.stringify(req.body || {});
    let validSig = false;
    try {
      validSig = Razorpay.validateWebhookSignature(rawBody, signature, cfg.razorpayWebhookSecret);
    } catch {
      validSig = false;
    }
    if (!signature || !validSig) {
      res.status(400).json({ ok: false, error: 'Invalid webhook signature.' });
      return;
    }

    const eventName = String(req.body?.event || '');
    const now = new Date().toISOString();

    if (eventName === 'payment.captured' || eventName === 'order.paid') {
      const payEntity = req.body?.payload?.payment?.entity as
        | {
            id?: string;
            order_id?: string;
            amount?: number;
            currency?: string;
            vpa?: string;
            notes?: { transactionId?: string };
          }
        | undefined;
      if (payEntity?.id) {
        const txRow = (
          payEntity.order_id
            ? db
                .prepare('SELECT * FROM payment_transactions WHERE gateway_order_id = ?')
                .get(payEntity.order_id)
            : payEntity.notes?.transactionId
              ? db
                  .prepare('SELECT * FROM payment_transactions WHERE id = ?')
                  .get(payEntity.notes.transactionId)
              : undefined
        ) as DbPaymentTransactionRow | undefined;

        if (
          txRow &&
          Number(payEntity.amount) === txRow.amount * 100 &&
          String(payEntity.currency || 'INR').toUpperCase() === 'INR'
        ) {
          try {
            finalizeCapturedPaymentTransaction(db, {
              transactionId: txRow.id,
              gatewayPaymentId: String(payEntity.id),
              gatewayOrderId: payEntity.order_id,
              upiVpa: payEntity.vpa,
              gatewayPayload: req.body,
            });
          } catch {
            // Keep webhook ACK 200 if stock failed post-capture and flag record
          }
        }
      }
    } else if (eventName === 'payment.failed') {
      const payEntity = req.body?.payload?.payment?.entity as
        | { id?: string; order_id?: string; error_description?: string; error_reason?: string }
        | undefined;
      if (payEntity?.order_id) {
        db.prepare(
          `UPDATE payment_transactions
           SET status = 'failed',
               gateway_payment_id = COALESCE(gateway_payment_id, ?),
               failure_reason = ?,
               gateway_response_json = ?,
               updated_at = ?
           WHERE gateway_order_id = ? AND order_id IS NULL`
        ).run(
          payEntity.id || null,
          payEntity.error_description || payEntity.error_reason || 'Payment failed.',
          JSON.stringify(req.body),
          now,
          payEntity.order_id
        );
      }
    } else if (eventName === 'refund.processed' || eventName === 'refund.created') {
      const refundEntity = req.body?.payload?.refund?.entity as
        | { id?: string; payment_id?: string; amount?: number; status?: string }
        | undefined;
      if (refundEntity?.payment_id) {
        const txRow = db
          .prepare('SELECT * FROM payment_transactions WHERE gateway_payment_id = ?')
          .get(refundEntity.payment_id) as DbPaymentTransactionRow | undefined;
        if (txRow) {
          const refundAmt = Math.round(Number(refundEntity.amount || 0) / 100);
          const totalRefunded = Math.min(txRow.amount, Math.max(txRow.refund_amount || 0, refundAmt));
          const isFull = totalRefunded >= txRow.amount;
          const refundSt: 'pending' | 'processed' | 'failed' =
            refundEntity.status === 'processed' ? 'processed' : 'pending';
          db.prepare(
            `UPDATE payment_transactions
             SET status = ?, refund_id = ?, refund_amount = ?, refund_status = ?, updated_at = ?
             WHERE id = ?`
          ).run(
            isFull ? 'refunded' : 'partially_refunded',
            refundEntity.id || txRow.refund_id || null,
            totalRefunded,
            refundSt,
            now,
            txRow.id
          );
          if (txRow.order_id) {
            const ordRow = db
              .prepare('SELECT data_json FROM orders WHERE id = ?')
              .get(txRow.order_id) as { data_json: string } | undefined;
            if (ordRow) {
              const ord = JSON.parse(ordRow.data_json) as Order;
              const nextPaymentStatus: PaymentStatus = isFull ? 'Refunded' : 'Partially Refunded';
              const nextOrder: Order = {
                ...ord,
                paymentStatus: nextPaymentStatus,
                refundStatus: refundSt,
                refundAmount: totalRefunded,
                refundId: refundEntity.id || ord.refundId,
                refundedAt: now,
                updatedAt: now,
              };
              db.prepare(
                'UPDATE orders SET payment_status = ?, data_json = ?, updated_at = ? WHERE id = ?'
              ).run(nextPaymentStatus, JSON.stringify(nextOrder), now, ord.id);
              syncOrderLifecycleInDb(db, nextOrder);
            }
          }
        }
      }
    }

    res.json({ ok: true });
  });

  app.post('/api/webhooks/cashfree', (req, res) => {
    const signature = String(req.headers['x-webhook-signature'] || '').trim();
    const timestamp = String(req.headers['x-webhook-timestamp'] || '').trim();
    const cfg = getResolvedGatewayConfig(db);
    if (!cfg.cashfreeSecretKey) {
      res.status(503).json({ ok: false, error: 'Cashfree secret key not configured.' });
      return;
    }
    const rawBody =
      (req as express.Request & { rawBody?: Buffer }).rawBody?.toString('utf8') ||
      JSON.stringify(req.body || {});
    const expectedSig = crypto
      .createHmac('sha256', cfg.cashfreeSecretKey)
      .update(`${timestamp}${rawBody}`)
      .digest('base64');
    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (!signature || !timestamp || sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(400).json({ ok: false, error: 'Invalid Cashfree webhook signature.' });
      return;
    }

    const type = String(req.body?.type || '');
    const data = req.body?.data as {
      order?: { order_id?: string };
      payment?: {
        cf_payment_id?: string | number;
        payment_amount?: number;
        payment_currency?: string;
        payment_status?: string;
        payment_message?: string;
        payment_method?: { upi?: { upi_id?: string } };
      };
      refund?: {
        cf_refund_id?: string | number;
        cf_payment_id?: string | number;
        refund_amount?: number;
        refund_status?: string;
      };
    } | undefined;
    const now = new Date().toISOString();

    if (type === 'PAYMENT_SUCCESS_WEBHOOK' && data?.order?.order_id && data?.payment?.cf_payment_id) {
      const txRow = db
        .prepare('SELECT * FROM payment_transactions WHERE gateway_order_id = ?')
        .get(data.order.order_id) as DbPaymentTransactionRow | undefined;
      if (
        txRow &&
        Math.round(Number(data.payment.payment_amount || 0)) === txRow.amount &&
        String(data.payment.payment_currency || 'INR').toUpperCase() === 'INR'
      ) {
        try {
          finalizeCapturedPaymentTransaction(db, {
            transactionId: txRow.id,
            gatewayPaymentId: String(data.payment.cf_payment_id),
            gatewayOrderId: data.order.order_id,
            upiVpa: data.payment.payment_method?.upi?.upi_id,
            gatewayPayload: req.body,
          });
        } catch {
          // Ignore stock race in webhook
        }
      }
    } else if (
      (type === 'PAYMENT_FAILED_WEBHOOK' || type === 'PAYMENT_USER_DROPPED_WEBHOOK') &&
      data?.order?.order_id
    ) {
      db.prepare(
        `UPDATE payment_transactions
         SET status = ?, failure_reason = ?, gateway_response_json = ?, updated_at = ?
         WHERE gateway_order_id = ? AND order_id IS NULL`
      ).run(
        type === 'PAYMENT_USER_DROPPED_WEBHOOK' ? 'cancelled' : 'failed',
        data.payment?.payment_message || 'Payment did not succeed.',
        JSON.stringify(req.body),
        now,
        data.order.order_id
      );
    } else if (type === 'REFUND_STATUS_WEBHOOK' && data?.refund?.cf_payment_id) {
      const txRow = db
        .prepare('SELECT * FROM payment_transactions WHERE gateway_payment_id = ?')
        .get(String(data.refund.cf_payment_id)) as DbPaymentTransactionRow | undefined;
      if (txRow) {
        const refAmt = Math.round(Number(data.refund.refund_amount || 0));
        const totalRefunded = Math.min(txRow.amount, Math.max(txRow.refund_amount || 0, refAmt));
        const isFull = totalRefunded >= txRow.amount;
        const st: 'pending' | 'processed' | 'failed' =
          String(data.refund.refund_status || '').toUpperCase() === 'SUCCESS'
            ? 'processed'
            : String(data.refund.refund_status || '').toUpperCase() === 'FAILED'
              ? 'failed'
              : 'pending';
        db.prepare(
          `UPDATE payment_transactions
           SET status = ?, refund_id = ?, refund_amount = ?, refund_status = ?, updated_at = ?
           WHERE id = ?`
        ).run(
          isFull ? 'refunded' : 'partially_refunded',
          String(data.refund.cf_refund_id || txRow.refund_id || ''),
          totalRefunded,
          st,
          now,
          txRow.id
        );
        if (txRow.order_id) {
          const ordRow = db
            .prepare('SELECT data_json FROM orders WHERE id = ?')
            .get(txRow.order_id) as { data_json: string } | undefined;
          if (ordRow) {
            const ord = JSON.parse(ordRow.data_json) as Order;
            const nextPs: PaymentStatus = isFull ? 'Refunded' : 'Partially Refunded';
            const nextOrd: Order = {
              ...ord,
              paymentStatus: nextPs,
              refundStatus: st,
              refundAmount: totalRefunded,
              refundId: String(data.refund.cf_refund_id || ord.refundId || ''),
              refundedAt: now,
              updatedAt: now,
            };
            db.prepare(
              'UPDATE orders SET payment_status = ?, data_json = ?, updated_at = ? WHERE id = ?'
            ).run(nextPs, JSON.stringify(nextOrd), now, ord.id);
            syncOrderLifecycleInDb(db, nextOrd);
          }
        }
      }
    }

    res.json({ ok: true });
  });

  app.post('/api/orders/:id/cancel', (req, res) => {
    const sess = requireAuth(req, res);
    if (!sess) return;
    if (sess.user.role !== 'customer' && sess.user.role !== 'admin') {
      res.status(403).json({
        ok: false,
        error: 'Only customers or admins can cancel an order.',
      });
      return;
    }
    const orderId = req.params.id;
    const reason = String(req.body?.reason || 'Cancelled by customer').trim();

    try {
      const updatedOrder = runTransaction(db, () => {
        const row = db.prepare('SELECT data_json FROM orders WHERE id = ?').get(orderId) as
          | { data_json: string }
          | undefined;
        if (!row) {
          throw new Error('Order not found.');
        }
        const order = JSON.parse(row.data_json) as Order;
        if (order.customerId !== sess.user.id && sess.user.role !== 'admin') {
          throw new Error('You can only cancel your own orders.');
        }
        if (!['Confirmed', 'Packed'].includes(order.status)) {
          throw new Error(`Orders in "${order.status}" status cannot be cancelled online.`);
        }

        // Release stock
        for (const item of order.items) {
          const prod = getProductById(db, item.productId);
          if (prod) {
            const nextProd: Product = { ...prod, stock: prod.stock + item.quantity };
            db.prepare('UPDATE products SET data_json = ? WHERE id = ?').run(
              JSON.stringify(nextProd),
              prod.id
            );
          }
        }

        const now = new Date().toISOString();
        const cancelledOrder: Order = {
          ...order,
          status: 'Cancelled',
          cancelReason: reason,
          cancelledAt: now,
          cancelledBy: sess.user.role === 'admin' ? 'admin' : 'customer',
          updatedAt: now,
        };

        db.prepare(
          'UPDATE orders SET status = ?, data_json = ?, updated_at = ? WHERE id = ?'
        ).run('Cancelled', JSON.stringify(cancelledOrder), now, cancelledOrder.id);

        return syncOrderLifecycleInDb(db, cancelledOrder);
      });

      const updatedUser = db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(sess.user.id) as unknown as DbUserRow;
      res.json({ ok: true, order: updatedOrder, user: dbUserToPublic(updatedUser) });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Could not cancel order.',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // MEMBERSHIP CARDS (Customer Purchase + Lock Enforcement)
  // ---------------------------------------------------------------------------
  app.post('/api/member-cards', (req, res) => {
    const sess = requireCustomer(req, res);
    if (!sess) return;
    const verifiedPhone = sess.user.phone || '';
    const customerName = String(req.body?.customerName || '').trim();
    const rawSubmittedMobile = String(req.body?.mobile || '').trim();
    const mobile = rawSubmittedMobile ? normalizeIndianMobile(rawSubmittedMobile) : verifiedPhone;
    const email = String(req.body?.email || sess.user.email || '').trim().toLowerCase();
    const addressLine = String(req.body?.addressLine || '').trim();
    const state = String(req.body?.state || '').trim();
    const district = String(req.body?.district || '').trim();
    const pinCode = String(req.body?.pinCode || '').trim();
    const paymentMethod = req.body?.paymentMethod as PaymentMethod;
    const upiTransactionId = String(req.body?.upiTransactionId || '').trim();

    if (customerName.length < 2) {
      res.status(400).json({ ok: false, error: 'Member full name is required.' });
      return;
    }
    if (!isValidIndianMobile(mobile)) {
      res.status(400).json({ ok: false, error: 'Valid 10-digit Indian mobile is required.' });
      return;
    }
    if (verifiedPhone && mobile !== verifiedPhone) {
      res.status(403).json({
        ok: false,
        error: 'Membership card mobile number must match your registered mobile number.',
      });
      return;
    }
    if (email && !isValidEmailAddress(email)) {
      res.status(400).json({ ok: false, error: 'Enter a valid email address.' });
      return;
    }
    if (addressLine.length < 5 || !state || district.length < 2 || !isValidIndianPinCode(pinCode)) {
      res.status(400).json({ ok: false, error: 'Complete address and 6-digit PIN are required.' });
      return;
    }

    const existingCards = listMemberCards(db);
    const activeOwned = existingCards.find(
      (c) =>
        (c.customerId === sess.user.id || (verifiedPhone && c.mobile === verifiedPhone)) &&
        c.status === 'Active' &&
        isMemberCardCurrentlyValid(c).valid
    );
    if (activeOwned) {
      res.status(409).json({
        ok: false,
        error: `Active membership card (${activeOwned.memberId}) already exists for this account/mobile.`,
      });
      return;
    }

    let normalizedUtr: string | undefined;
    if (paymentMethod === 'UPI') {
      const utrCheck = validateUpiForDb(db, upiTransactionId);
      if (!utrCheck.valid) {
        res.status(400).json({ ok: false, error: utrCheck.reason || 'Invalid UPI UTR.' });
        return;
      }
      normalizedUtr = utrCheck.normalized;
    }

    const cardConfig = getMemberCardConfig(db);
    const now = new Date().toISOString();
    const issueDate = getTodayIsoDate();
    const validDate = addOneYearIsoDate(issueDate);
    let memberId = `NIMO-CARD-${crypto.randomInt(1000, 9999)}`;
    while (existingCards.some((c) => c.memberId === memberId)) {
      memberId = `NIMO-CARD-${crypto.randomInt(1000, 9999)}`;
    }

    const newCard: MemberCard = {
      id: `mc_${Date.now()}_${crypto.randomInt(100, 999)}`,
      memberId,
      customerId: sess.user.id,
      customerName,
      mobile,
      email: email || undefined,
      addressLine,
      district,
      state,
      pinCode,
      price: cardConfig.price || 151,
      discountPercent: cardConfig.discountPercent || 10,
      issueDate,
      validDate,
      paymentMethod,
      paymentStatus:
        paymentMethod === 'UPI' ? 'Pending Verification' : 'Pay on Delivery',
      upiTransactionId: normalizedUtr,
      status: 'Pending Approval',
      createdAt: now,
      updatedAt: now,
    };

    db.prepare(
      `INSERT INTO member_cards (id, member_id, customer_id, customer_name, mobile, data_json, status, payment_status, upi_transaction_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      newCard.id,
      newCard.memberId,
      newCard.customerId,
      newCard.customerName,
      newCard.mobile,
      JSON.stringify(newCard),
      newCard.status,
      newCard.paymentStatus,
      newCard.upiTransactionId || null,
      now,
      now
    );

    res.json({ ok: true, card: newCard });
  });

  // ---------------------------------------------------------------------------
  // LUCKY WHEEL / SPIN & WIN
  // ---------------------------------------------------------------------------
  app.get('/api/wheel/status', (req, res) => {
    const sess = getSessionFromRequest(req);
    res.json({
      ok: true,
      settings: getLuckyWheelSettings(db),
      status: buildWheelStatusForUser(sess?.user.id),
      history: sess ? listWheelSpins(db, sess.user.id) : [],
    });
  });

  app.post('/api/wheel/spin', (req, res) => {
    const sess = requireCustomer(req, res);
    if (!sess) return;

    try {
      const outcome = runTransaction(db, () => {
        const wheelSettings = getLuckyWheelSettings(db);
        if (!wheelSettings.enabled) {
          throw new Error('Lucky Wheel is currently paused by Nimo Store Admin.');
        }

        const statusInfo = buildWheelStatusForUser(sess.user.id);
        if (!statusInfo.canSpin) {
          throw new Error(
            'You have already used your daily spin. Come back tomorrow for another spin!'
          );
        }

        const slice = pickWeightedSlice(wheelSettings.slices);
        if (!slice) {
          throw new Error('No active reward slices configured right now.');
        }

        const now = new Date().toISOString();
        const spinId = `spin_${Date.now()}_${crypto.randomInt(100, 999)}`;
        let generatedCoupon: Coupon | null = null;
        let bonusCredited = 0;

        if (slice.type === 'wallet_bonus' && slice.value > 0) {
          const freshUser = db
            .prepare('SELECT * FROM users WHERE id = ?')
            .get(sess.user.id) as unknown as DbUserRow;
          bonusCredited = Math.round(slice.value);
          const nextBal = Number(freshUser.bonus_balance || 0) + bonusCredited;
          const nextEarned = Number(freshUser.total_bonus_earned || 0) + bonusCredited;
          db.prepare(
            'UPDATE users SET bonus_balance = ?, total_bonus_earned = ? WHERE id = ?'
          ).run(nextBal, nextEarned, freshUser.id);

          const tx: BonusTransaction = {
            id: `btx_${Date.now()}_lw_${crypto.randomInt(100, 999)}`,
            userId: freshUser.id,
            userName: freshUser.name,
            type: 'Lucky Wheel Bonus',
            direction: 'credit',
            amount: bonusCredited,
            balanceAfter: nextBal,
            note: `Won ${slice.label} on Nimo Lucky Wheel!`,
            createdAt: now,
          };
          db.prepare(
            `INSERT INTO bonus_transactions (id, user_id, order_id, referral_id, type, direction, amount, balance_after, data_json, created_at)
             VALUES (?, ?, NULL, NULL, ?, 'credit', ?, ?, ?, ?)`
          ).run(
            tx.id,
            tx.userId,
            tx.type,
            tx.amount,
            tx.balanceAfter,
            JSON.stringify(tx),
            now
          );
        } else if (
          (slice.type === 'percent_discount' ||
            slice.type === 'fixed_discount' ||
            slice.type === 'member_card') &&
          slice.value > 0
        ) {
          const expiryDays = Math.max(1, Math.round(wheelSettings.rewardExpiryDays || 14));
          const expiresAt = new Date(Date.now() + expiryDays * 24 * 60 * 60 * 1000).toISOString();
          const code = generateUniqueCouponCodeDb(db, 'SPIN');
          generatedCoupon = {
            id: `cpn_${Date.now()}_${crypto.randomInt(100, 999)}`,
            code,
            source: 'lucky_wheel',
            title: `Lucky Wheel: ${slice.label}`,
            description: `Single-use reward won on Lucky Wheel (${slice.label}).`,
            discountType:
              slice.type === 'fixed_discount'
                ? 'fixed'
                : slice.type === 'member_card'
                  ? 'member_card'
                  : 'percent',
            discountValue: Math.round(slice.value),
            maxDiscountAmount:
              slice.type === 'percent_discount' ? wheelSettings.maxDiscountAmount : undefined,
            minOrderAmount: Math.max(0, Math.round(wheelSettings.minOrderAmount || 0)),
            eligibleProductIds: [],
            assignedUserId: sess.user.id,
            assignedUserPhone: sess.user.phone || undefined,
            usageLimit: 1,
            usedCount: 0,
            status: 'UNUSED',
            expiresAt,
            restoreOnCancel: false,
            createdAt: now,
            updatedAt: now,
          };
          db.prepare(
            `INSERT INTO coupons (id, code, assigned_user_id, assigned_member_card_id, status, data_json, created_at, updated_at)
             VALUES (?, ?, ?, NULL, 'UNUSED', ?, ?, ?)`
          ).run(
            generatedCoupon.id,
            generatedCoupon.code,
            sess.user.id,
            JSON.stringify(generatedCoupon),
            now,
            now
          );
        }

        const spinRecord: LuckyWheelSpinRecord = {
          id: spinId,
          userId: sess.user.id,
          userName: sess.user.name,
          sliceId: slice.id,
          rewardLabel: slice.label,
          rewardType: slice.type,
          rewardValue: slice.value,
          couponCode: generatedCoupon?.code,
          redeemed: slice.type === 'wallet_bonus',
          createdAt: now,
        };

        db.prepare(
          `INSERT INTO wheel_spins (id, user_id, user_name, slice_id, reward_label, reward_type, reward_value, coupon_code, redeemed, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          spinRecord.id,
          spinRecord.userId,
          spinRecord.userName,
          spinRecord.sliceId,
          spinRecord.rewardLabel,
          spinRecord.rewardType,
          spinRecord.rewardValue,
          spinRecord.couponCode || null,
          spinRecord.redeemed ? 1 : 0,
          spinRecord.createdAt
        );

        return { slice, spinRecord, coupon: generatedCoupon, bonusCredited };
      });

      const updatedUser = db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(sess.user.id) as unknown as DbUserRow;

      res.json({
        ok: true,
        ...outcome,
        wheelStatus: buildWheelStatusForUser(sess.user.id),
        user: dbUserToPublic(updatedUser),
      });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to spin right now.',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // PRODUCT REELS (Replacing Live Sale)
  // ---------------------------------------------------------------------------
  app.get('/api/reels', (req, res) => {
    const sess = getSessionFromRequest(req);
    res.json({ ok: true, reels: listReels(db, sess?.user.id, false) });
  });

  app.post('/api/reels/:id/like', (req, res) => {
    const sess = requireCustomer(req, res);
    if (!sess) return;
    const reelId = req.params.id;
    const reelRow = db.prepare('SELECT id, likes_count FROM reels WHERE id = ?').get(reelId) as
      | { id: string; likes_count: number }
      | undefined;
    if (!reelRow) {
      res.status(404).json({ ok: false, error: 'Reel not found.' });
      return;
    }

    const result = runTransaction(db, () => {
      const existing = db
        .prepare('SELECT 1 as ok FROM reel_likes WHERE reel_id = ? AND user_id = ?')
        .get(reelId, sess.user.id);
      if (existing) {
        db.prepare('DELETE FROM reel_likes WHERE reel_id = ? AND user_id = ?').run(
          reelId,
          sess.user.id
        );
      } else {
        db.prepare(
          'INSERT INTO reel_likes (reel_id, user_id, created_at) VALUES (?, ?, ?)'
        ).run(reelId, sess.user.id, new Date().toISOString());
      }
      const cntRow = db
        .prepare('SELECT COUNT(*) as cnt FROM reel_likes WHERE reel_id = ?')
        .get(reelId) as { cnt: number };
      const likesCount = Number(cntRow?.cnt || 0);
      db.prepare('UPDATE reels SET likes_count = ? WHERE id = ?').run(likesCount, reelId);
      return { liked: !existing, likesCount };
    });

    res.json({ ok: true, ...result });
  });

  app.post('/api/reels/:id/share', (req, res) => {
    const reelId = req.params.id;
    const reelRow = db.prepare('SELECT id, shares_count FROM reels WHERE id = ?').get(reelId) as
      | { id: string; shares_count: number }
      | undefined;
    if (!reelRow) {
      res.status(404).json({ ok: false, error: 'Reel not found.' });
      return;
    }
    const nextCount = Number(reelRow.shares_count || 0) + 1;
    db.prepare('UPDATE reels SET shares_count = ? WHERE id = ?').run(nextCount, reelId);
    res.json({ ok: true, sharesCount: nextCount });
  });

  // ---------------------------------------------------------------------------
  // DELIVERY BOY PORTAL ROUTES (Auth: role === 'delivery')
  // ---------------------------------------------------------------------------
  app.post('/api/delivery/orders/:id/respond', (req, res) => {
    const sess = requireAuth(req, res);
    if (!sess) return;
    if (sess.user.role !== 'delivery') {
      res.status(403).json({ ok: false, error: 'Delivery partner sign-in required.' });
      return;
    }
    const profile = listDeliveryBoys(db, false).find((d) => d.id === sess.user.id);
    if (!profile || profile.approvalStatus !== 'Approved' || !profile.isActive) {
      res.status(403).json({ ok: false, error: 'Your Delivery Boy account is not active.' });
      return;
    }

    const orderId = req.params.id;
    const accept = Boolean(req.body?.accept);
    const rejectReason = String(req.body?.rejectReason || '').trim();

    const row = db.prepare('SELECT data_json FROM orders WHERE id = ?').get(orderId) as
      | { data_json: string }
      | undefined;
    if (!row) {
      res.status(404).json({ ok: false, error: 'Order not found.' });
      return;
    }
    const order = JSON.parse(row.data_json) as Order;
    if (order.assignedDeliveryBoyId !== profile.id) {
      res.status(403).json({ ok: false, error: 'This order is not assigned to you.' });
      return;
    }

    const now = new Date().toISOString();
    const updatedOrder: Order = {
      ...order,
      deliveryStatus: accept ? 'Accepted' : 'Rejected',
      deliveryAcceptedAt: accept ? now : order.deliveryAcceptedAt,
      deliveryFailureReason: !accept
        ? rejectReason || 'Rejected by Delivery Boy'
        : undefined,
      deliveryNotificationUnread: false,
      updatedAt: now,
    };

    db.prepare('UPDATE orders SET data_json = ?, updated_at = ? WHERE id = ?').run(
      JSON.stringify(updatedOrder),
      now,
      order.id
    );
    res.json({ ok: true, order: updatedOrder });
  });

  app.post('/api/delivery/orders/:id/status', (req, res) => {
    const sess = requireAuth(req, res);
    if (!sess) return;
    if (sess.user.role !== 'delivery') {
      res.status(403).json({ ok: false, error: 'Delivery partner sign-in required.' });
      return;
    }
    const profile = listDeliveryBoys(db, false).find((d) => d.id === sess.user.id);
    if (!profile || profile.approvalStatus !== 'Approved' || !profile.isActive) {
      res.status(403).json({ ok: false, error: 'Your Delivery Boy account is not active.' });
      return;
    }

    const orderId = req.params.id;
    const nextStatus = req.body?.status as Extract<
      DeliveryAssignmentStatus,
      'Accepted' | 'Picked Up' | 'Out for Delivery' | 'Delivered' | 'Failed'
    >;
    const failureReason = String(req.body?.failureReason || '').trim();

    try {
      const updated = runTransaction(db, () => {
        const row = db.prepare('SELECT data_json FROM orders WHERE id = ?').get(orderId) as
          | { data_json: string }
          | undefined;
        if (!row) throw new Error('Order not found.');
        const order = JSON.parse(row.data_json) as Order;
        if (order.assignedDeliveryBoyId !== profile.id) {
          throw new Error('This order is not assigned to you.');
        }

        const now = new Date().toISOString();
        let nextOrderStatus: OrderStatus = order.status;
        if (nextStatus === 'Out for Delivery') nextOrderStatus = 'Out for Delivery';
        if (nextStatus === 'Delivered') nextOrderStatus = 'Delivered';
        if ((nextStatus === 'Accepted' || nextStatus === 'Picked Up') && order.status === 'Confirmed') {
          nextOrderStatus = 'Shipped';
        }

        const nextOrder: Order = {
          ...order,
          status: nextOrderStatus,
          deliveryStatus: nextStatus,
          deliveryAcceptedAt:
            nextStatus === 'Accepted'
              ? order.deliveryAcceptedAt || now
              : order.deliveryAcceptedAt,
          deliveryPickedUpAt:
            nextStatus === 'Picked Up'
              ? order.deliveryPickedUpAt || now
              : order.deliveryPickedUpAt,
          deliveryCompletedAt:
            nextStatus === 'Delivered' ? now : order.deliveryCompletedAt,
          deliveryFailureReason:
            nextStatus === 'Failed'
              ? failureReason || 'Delivery unsuccessful'
              : undefined,
          deliveryNotificationUnread: false,
          updatedAt: now,
        };

        db.prepare(
          'UPDATE orders SET status = ?, data_json = ?, updated_at = ? WHERE id = ?'
        ).run(nextOrder.status, JSON.stringify(nextOrder), now, nextOrder.id);

        return syncOrderLifecycleInDb(db, nextOrder);
      });
      res.json({ ok: true, order: updated });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to update delivery status.',
      });
    }
  });

  app.post('/api/delivery/notifications/read', (req, res) => {
    const sess = requireAuth(req, res);
    if (!sess) return;
    if (sess.user.role !== 'delivery') {
      res.status(403).json({ ok: false, error: 'Delivery partner only.' });
      return;
    }
    const profile = listDeliveryBoys(db, false).find((d) => d.id === sess.user.id);
    if (!profile || profile.approvalStatus !== 'Approved' || !profile.isActive) {
      res.status(403).json({ ok: false, error: 'Your Delivery Boy account is not active.' });
      return;
    }
    const orders = listOrdersByDeliveryBoy(db, sess.user.id);
    for (const o of orders) {
      if (o.deliveryNotificationUnread) {
        const updated = { ...o, deliveryNotificationUnread: false };
        db.prepare('UPDATE orders SET data_json = ? WHERE id = ?').run(
          JSON.stringify(updated),
          o.id
        );
      }
    }
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // ADMIN PORTAL ROUTES (Strictly requireAdmin)
  // ---------------------------------------------------------------------------
  app.post('/api/admin/upload', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;

    const saved = saveBase64MediaFile({
      fileName: String(req.body?.fileName || 'media.png'),
      mimeType: String(req.body?.mimeType || ''),
      dataBase64: String(req.body?.dataBase64 || ''),
      allowVideo: true,
      maxBytes: 40 * 1024 * 1024,
    });
    if (!saved.ok) {
      res.status(400).json(saved);
      return;
    }
    res.json(saved);
  });

  // Admin: Products & Categories
  app.post('/api/admin/products', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const p = req.body as Omit<Product, 'id' | 'createdAt'>;
    if (!p?.name?.trim() || !(Number(p.price) > 0) || !p.category?.trim()) {
      res.status(400).json({ ok: false, error: 'Product name, category, and price required.' });
      return;
    }
    const now = new Date().toISOString();
    const product: Product = {
      ...p,
      id: `nimo-${Date.now()}-${crypto.randomInt(100, 999)}`,
      name: p.name.trim(),
      category: p.category.trim(),
      price: Math.round(Number(p.price)),
      compareAtPrice:
        p.compareAtPrice && Number(p.compareAtPrice) > Number(p.price)
          ? Math.round(Number(p.compareAtPrice))
          : undefined,
      stock: Math.max(0, Math.floor(Number(p.stock) || 0)),
      createdAt: now,
    };

    db.prepare('INSERT OR IGNORE INTO categories (name, sort_order) VALUES (?, 99)').run(
      product.category
    );
    db.prepare(
      'INSERT INTO products (id, category, data_json, created_at) VALUES (?, ?, ?, ?)'
    ).run(product.id, product.category, JSON.stringify(product), now);

    res.json({ ok: true, product, categories: listCategories(db) });
  });

  app.put('/api/admin/products/:id', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const existing = getProductById(db, req.params.id);
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Product not found.' });
      return;
    }
    const updates = req.body as Partial<Omit<Product, 'id' | 'createdAt'>>;
    const updated: Product = {
      ...existing,
      ...updates,
      id: existing.id,
      createdAt: existing.createdAt,
    };
    db.prepare('INSERT OR IGNORE INTO categories (name, sort_order) VALUES (?, 99)').run(
      updated.category
    );
    db.prepare('UPDATE products SET category = ?, data_json = ? WHERE id = ?').run(
      updated.category,
      JSON.stringify(updated),
      updated.id
    );
    res.json({ ok: true, product: updated, categories: listCategories(db) });
  });

  app.delete('/api/admin/products/:id', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  app.post('/api/admin/products/reset', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    runTransaction(db, () => {
      db.prepare('DELETE FROM products').run();
      db.prepare('DELETE FROM categories').run();
      const insertCat = db.prepare('INSERT INTO categories (name, sort_order) VALUES (?, ?)');
      DEFAULT_CATEGORIES.forEach((c, idx) => insertCat.run(c, idx));
      const insertProd = db.prepare(
        'INSERT INTO products (id, category, data_json, created_at) VALUES (?, ?, ?, ?)'
      );
      for (const p of INITIAL_PRODUCTS) {
        insertProd.run(p.id, p.category, JSON.stringify(p), p.createdAt);
      }
    });
    res.json({ ok: true, products: listProducts(db), categories: listCategories(db) });
  });

  app.post('/api/admin/categories', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const name = String(req.body?.name || '').trim();
    if (name.length < 2) {
      res.status(400).json({ ok: false, error: 'Category name must be at least 2 characters.' });
      return;
    }
    const exists = listCategories(db).some((c) => c.toLowerCase() === name.toLowerCase());
    if (exists) {
      res.status(409).json({ ok: false, error: 'Category already exists.' });
      return;
    }
    db.prepare('INSERT INTO categories (name, sort_order) VALUES (?, 99)').run(name);
    res.json({ ok: true, categories: listCategories(db) });
  });

  app.put('/api/admin/categories', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const oldName = String(req.body?.oldName || '').trim();
    const newName = String(req.body?.newName || '').trim();
    if (newName.length < 2) {
      res.status(400).json({ ok: false, error: 'Enter a valid new category name.' });
      return;
    }
    runTransaction(db, () => {
      db.prepare('UPDATE categories SET name = ? WHERE name = ?').run(newName, oldName);
      const products = listProducts(db);
      for (const p of products) {
        if (p.category === oldName) {
          const next = { ...p, category: newName };
          db.prepare('UPDATE products SET category = ?, data_json = ? WHERE id = ?').run(
            newName,
            JSON.stringify(next),
            p.id
          );
        }
      }
    });
    res.json({ ok: true, categories: listCategories(db), products: listProducts(db) });
  });

  app.delete('/api/admin/categories/:name', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const name = decodeURIComponent(req.params.name || '');
    const all = listCategories(db);
    if (all.length <= 1) {
      res.status(400).json({ ok: false, error: 'At least one category must remain.' });
      return;
    }
    const fallback = all.find((c) => c !== name) || 'Others';
    runTransaction(db, () => {
      db.prepare('DELETE FROM categories WHERE name = ?').run(name);
      const products = listProducts(db);
      for (const p of products) {
        if (p.category === name) {
          const next = { ...p, category: fallback };
          db.prepare('UPDATE products SET category = ?, data_json = ? WHERE id = ?').run(
            fallback,
            JSON.stringify(next),
            p.id
          );
        }
      }
    });
    res.json({ ok: true, categories: listCategories(db), products: listProducts(db) });
  });

  // Admin: Storefront & Logo & Delivery Charges & UPI
  app.put('/api/admin/store-settings', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const s = req.body as StoreSettings;
    if (!s.heroHeadline?.trim()) {
      res.status(400).json({ ok: false, error: 'Hero headline is required.' });
      return;
    }
    if (s.appLogoUrl && !isSafeImageSource(s.appLogoUrl)) {
      res.status(400).json({ ok: false, error: 'Invalid logo image URL.' });
      return;
    }
    const next: StoreSettings = {
      ...DEFAULT_STORE_SETTINGS,
      ...getStoreSettings(db),
      ...s,
      appLogoUrl: s.appLogoUrl ? s.appLogoUrl.trim() : '',
    };
    setSetting(db, 'storeSettings', next);
    res.json({ ok: true, storeSettings: next });
  });

  app.put('/api/admin/delivery-charge', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const deliveryCharge = Math.max(0, Math.round(Number(req.body?.deliveryCharge) || 0));
    const freeDeliveryThreshold = Math.max(
      0,
      Math.round(Number(req.body?.freeDeliveryThreshold) || 0)
    );
    const current = getStoreSettings(db);
    const next: StoreSettings = { ...current, deliveryCharge, freeDeliveryThreshold };
    setSetting(db, 'storeSettings', next);
    res.json({ ok: true, storeSettings: next });
  });

  app.put('/api/admin/upi-settings', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const s = req.body as UpiSettings;
    if (!s.qrImageUrl || !isSafeImageSource(s.qrImageUrl)) {
      res.status(400).json({ ok: false, error: 'Valid UPI QR image required.' });
      return;
    }
    if (s.upiId && !isValidUpiId(s.upiId)) {
      res.status(400).json({ ok: false, error: 'Invalid UPI ID format.' });
      return;
    }
    const next: UpiSettings = {
      qrImageUrl: s.qrImageUrl.trim(),
      upiId: (s.upiId || '').trim(),
      merchantName: (s.merchantName || 'Nimo Fashion').trim(),
    };
    setSetting(db, 'upiSettings', next);
    res.json({ ok: true, upiSettings: next });
  });

  // Admin: Payment Gateway Settings, Method Toggles & Gateway Refunds
  app.put('/api/admin/payment-settings', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;

    const existing = db
      .prepare('SELECT * FROM payment_gateway_secrets WHERE id = ?')
      .get('default') as
      | {
          active_gateway: PaymentGatewayProvider;
          gateway_mode: 'test' | 'live';
          razorpay_key_id: string | null;
          razorpay_key_secret: string | null;
          razorpay_webhook_secret: string | null;
          cashfree_app_id: string | null;
          cashfree_secret_key: string | null;
          methods_json: string;
        }
      | undefined;

    const activeGateway: PaymentGatewayProvider =
      req.body?.activeGateway === 'cashfree' ? 'cashfree' : 'razorpay';
    const gatewayMode: 'test' | 'live' =
      req.body?.gatewayMode === 'live' ? 'live' : 'test';

    const m = (req.body?.methods || {}) as Partial<PaymentMethodsConfig>;
    let existingMethods = DEFAULT_PAYMENT_SETTINGS.methods;
    if (existing?.methods_json) {
      try {
        existingMethods = {
          ...DEFAULT_PAYMENT_SETTINGS.methods,
          ...(JSON.parse(existing.methods_json) as Partial<PaymentMethodsConfig>),
        };
      } catch {
        existingMethods = DEFAULT_PAYMENT_SETTINGS.methods;
      }
    }

    const nextMethods: PaymentMethodsConfig = {
      upi: m.upi !== undefined ? Boolean(m.upi) : existingMethods.upi,
      gpay: m.gpay !== undefined ? Boolean(m.gpay) : existingMethods.gpay,
      phonepe: m.phonepe !== undefined ? Boolean(m.phonepe) : existingMethods.phonepe,
      paytm: m.paytm !== undefined ? Boolean(m.paytm) : existingMethods.paytm,
      otherUpi: m.otherUpi !== undefined ? Boolean(m.otherUpi) : existingMethods.otherUpi,
      card: m.card !== undefined ? Boolean(m.card) : existingMethods.card,
      netbanking: m.netbanking !== undefined ? Boolean(m.netbanking) : existingMethods.netbanking,
      cod: m.cod !== undefined ? Boolean(m.cod) : existingMethods.cod,
      manualUpiQr:
        m.manualUpiQr !== undefined ? Boolean(m.manualUpiQr) : existingMethods.manualUpiQr,
    };

    const nextRzpId =
      req.body?.razorpayKeyId !== undefined
        ? String(req.body.razorpayKeyId).trim()
        : existing?.razorpay_key_id || '';
    const nextRzpSecret =
      typeof req.body?.razorpayKeySecret === 'string' && req.body.razorpayKeySecret.trim()
        ? req.body.razorpayKeySecret.trim()
        : existing?.razorpay_key_secret || '';
    const nextRzpWebhook =
      typeof req.body?.razorpayWebhookSecret === 'string' &&
      req.body.razorpayWebhookSecret.trim()
        ? req.body.razorpayWebhookSecret.trim()
        : existing?.razorpay_webhook_secret || '';

    const nextCfId =
      req.body?.cashfreeAppId !== undefined
        ? String(req.body.cashfreeAppId).trim()
        : existing?.cashfree_app_id || '';
    const nextCfSecret =
      typeof req.body?.cashfreeSecretKey === 'string' && req.body.cashfreeSecretKey.trim()
        ? req.body.cashfreeSecretKey.trim()
        : existing?.cashfree_secret_key || '';

    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO payment_gateway_secrets (
        id, active_gateway, gateway_mode,
        razorpay_key_id, razorpay_key_secret, razorpay_webhook_secret,
        cashfree_app_id, cashfree_secret_key, methods_json, updated_at
      ) VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        active_gateway = excluded.active_gateway,
        gateway_mode = excluded.gateway_mode,
        razorpay_key_id = excluded.razorpay_key_id,
        razorpay_key_secret = excluded.razorpay_key_secret,
        razorpay_webhook_secret = excluded.razorpay_webhook_secret,
        cashfree_app_id = excluded.cashfree_app_id,
        cashfree_secret_key = excluded.cashfree_secret_key,
        methods_json = excluded.methods_json,
        updated_at = excluded.updated_at`
    ).run(
      activeGateway,
      gatewayMode,
      nextRzpId || null,
      nextRzpSecret || null,
      nextRzpWebhook || null,
      nextCfId || null,
      nextCfSecret || null,
      JSON.stringify(nextMethods),
      now
    );

    res.json({ ok: true, paymentSettings: getPublicPaymentSettings(db, true) });
  });

  app.post('/api/admin/payment-settings/clear-secrets', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const target = req.body?.gateway === 'cashfree' ? 'cashfree' : 'razorpay';
    const now = new Date().toISOString();
    if (target === 'razorpay') {
      db.prepare(
        `UPDATE payment_gateway_secrets SET razorpay_key_id = NULL, razorpay_key_secret = NULL, razorpay_webhook_secret = NULL, updated_at = ? WHERE id = 'default'`
      ).run(now);
    } else {
      db.prepare(
        `UPDATE payment_gateway_secrets SET cashfree_app_id = NULL, cashfree_secret_key = NULL, updated_at = ? WHERE id = 'default'`
      ).run(now);
    }
    res.json({ ok: true, paymentSettings: getPublicPaymentSettings(db, true) });
  });

  app.post('/api/admin/payments/:id/refund', async (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;

    const txRow = db
      .prepare('SELECT * FROM payment_transactions WHERE id = ?')
      .get(req.params.id) as DbPaymentTransactionRow | undefined;
    if (!txRow) {
      res.status(404).json({ ok: false, error: 'Payment transaction not found.' });
      return;
    }
    if (txRow.gateway !== 'razorpay' && txRow.gateway !== 'cashfree') {
      res.status(400).json({
        ok: false,
        error: 'Gateway API refunds are supported for Razorpay and Cashfree transactions.',
      });
      return;
    }
    if (txRow.status !== 'captured' && txRow.status !== 'partially_refunded') {
      res.status(400).json({
        ok: false,
        error: 'Only captured online payments can be refunded.',
      });
      return;
    }
    if (!txRow.gateway_payment_id) {
      res.status(400).json({ ok: false, error: 'Missing gateway payment reference ID.' });
      return;
    }

    const alreadyRefunded = Math.max(0, Number(txRow.refund_amount || 0));
    const maxRefundable = Math.max(0, txRow.amount - alreadyRefunded);
    if (maxRefundable <= 0) {
      res.status(400).json({ ok: false, error: 'This payment has already been fully refunded.' });
      return;
    }

    const requestedAmount = req.body?.amount ? Math.round(Number(req.body.amount)) : maxRefundable;
    if (!Number.isFinite(requestedAmount) || requestedAmount <= 0 || requestedAmount > maxRefundable) {
      res.status(400).json({
        ok: false,
        error: `Refund amount must be between ₹1 and ₹${maxRefundable}.`,
      });
      return;
    }
    const reason = String(req.body?.reason || 'Refund issued by NIMO Store Admin').trim();
    const cfg = getResolvedGatewayConfig(db);

    let gatewayRefundId = '';
    let refundStatus: 'pending' | 'processed' | 'failed' = 'processed';

    if (txRow.gateway === 'razorpay') {
      if (!cfg.razorpayKeyId || !cfg.razorpayKeySecret) {
        res.status(503).json({
          ok: false,
          error: 'Razorpay credentials are required to process this refund.',
        });
        return;
      }
      try {
        const rzp = new Razorpay({
          key_id: cfg.razorpayKeyId,
          key_secret: cfg.razorpayKeySecret,
        });
        const refund = await rzp.payments.refund(txRow.gateway_payment_id, {
          amount: requestedAmount * 100,
          notes: { reason, orderId: txRow.order_id || '', adminId: sess.user.id },
        });
        gatewayRefundId = String(refund.id || `rfnd_${Date.now()}`);
        refundStatus = refund.status === 'failed' ? 'failed' : refund.status === 'pending' ? 'pending' : 'processed';
      } catch (err) {
        res.status(502).json({
          ok: false,
          error:
            err instanceof Error
              ? `Razorpay refund failed: ${err.message}`
              : 'Razorpay refund request failed.',
        });
        return;
      }
    } else {
      if (!cfg.cashfreeAppId || !cfg.cashfreeSecretKey || !txRow.gateway_order_id) {
        res.status(503).json({
          ok: false,
          error: 'Cashfree credentials and order reference are required to process this refund.',
        });
        return;
      }
      try {
        const cfBase = getCashfreeBaseUrl(cfg);
        const cfRefundId = `cfr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
        const cfResp = await fetch(
          `${cfBase}/orders/${encodeURIComponent(txRow.gateway_order_id)}/refunds`,
          {
            method: 'POST',
            headers: {
              'x-client-id': cfg.cashfreeAppId,
              'x-client-secret': cfg.cashfreeSecretKey,
              'x-api-version': '2023-08-01',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              refund_amount: requestedAmount,
              refund_id: cfRefundId,
              refund_note: reason,
            }),
            signal: AbortSignal.timeout(12000),
          }
        );
        const cfData = (await cfResp.json().catch(() => null)) as {
          cf_refund_id?: string | number;
          refund_id?: string;
          refund_status?: string;
          message?: string;
        } | null;
        if (!cfResp.ok) {
          res.status(502).json({
            ok: false,
            error: cfData?.message || 'Cashfree refund request failed.',
          });
          return;
        }
        gatewayRefundId = String(cfData?.cf_refund_id || cfData?.refund_id || cfRefundId);
        refundStatus =
          String(cfData?.refund_status || '').toUpperCase() === 'SUCCESS'
            ? 'processed'
            : 'pending';
      } catch (err) {
        res.status(502).json({
          ok: false,
          error:
            err instanceof Error
              ? `Cashfree refund failed: ${err.message}`
              : 'Cashfree refund request failed.',
        });
        return;
      }
    }

    const now = new Date().toISOString();
    const nextTotalRefunded = alreadyRefunded + requestedAmount;
    const isFullRefund = nextTotalRefunded >= txRow.amount;

    const result = runTransaction(db, () => {
      db.prepare(
        `UPDATE payment_transactions
         SET status = ?, refund_id = ?, refund_amount = ?, refund_status = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        isFullRefund ? 'refunded' : 'partially_refunded',
        gatewayRefundId,
        nextTotalRefunded,
        refundStatus,
        now,
        txRow.id
      );

      let updatedOrder: Order | undefined;
      if (txRow.order_id) {
        const ordRow = db
          .prepare('SELECT data_json FROM orders WHERE id = ?')
          .get(txRow.order_id) as { data_json: string } | undefined;
        if (ordRow) {
          const ord = JSON.parse(ordRow.data_json) as Order;
          const nextPaymentStatus: PaymentStatus = isFullRefund ? 'Refunded' : 'Partially Refunded';
          const nextOrd: Order = {
            ...ord,
            paymentStatus: nextPaymentStatus,
            refundStatus,
            refundAmount: nextTotalRefunded,
            refundId: gatewayRefundId,
            refundedAt: now,
            updatedAt: now,
          };
          db.prepare(
            'UPDATE orders SET payment_status = ?, data_json = ?, updated_at = ? WHERE id = ?'
          ).run(nextPaymentStatus, JSON.stringify(nextOrd), now, ord.id);
          updatedOrder = syncOrderLifecycleInDb(db, nextOrd);
        }
      }
      const nextTxRow = db
        .prepare('SELECT * FROM payment_transactions WHERE id = ?')
        .get(txRow.id) as unknown as DbPaymentTransactionRow;
      return { transaction: mapPaymentTransactionRow(nextTxRow), order: updatedOrder };
    });

    res.json({ ok: true, ...result });
  });

  // Admin: Orders
  app.put('/api/admin/orders/:id/status', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const status = req.body?.status as OrderStatus;
    try {
      const updated = runTransaction(db, () => {
        const row = db.prepare('SELECT data_json FROM orders WHERE id = ?').get(req.params.id) as
          | { data_json: string }
          | undefined;
        if (!row) throw new Error('Order not found.');
        const order = JSON.parse(row.data_json) as Order;
        const now = new Date().toISOString();

        if (status === 'Cancelled' && order.status !== 'Cancelled') {
          for (const item of order.items) {
            const prod = getProductById(db, item.productId);
            if (prod) {
              db.prepare('UPDATE products SET data_json = ? WHERE id = ?').run(
                JSON.stringify({ ...prod, stock: prod.stock + item.quantity }),
                prod.id
              );
            }
          }
        }

        const nextOrder: Order = {
          ...order,
          status,
          ...(status === 'Cancelled' && order.status !== 'Cancelled'
            ? {
                cancelledAt: now,
                cancelledBy: 'admin' as const,
                cancelReason: order.cancelReason || 'Cancelled by Admin',
              }
            : {}),
          updatedAt: now,
        };
        db.prepare('UPDATE orders SET status = ?, data_json = ?, updated_at = ? WHERE id = ?').run(
          nextOrder.status,
          JSON.stringify(nextOrder),
          now,
          nextOrder.id
        );
        return syncOrderLifecycleInDb(db, nextOrder);
      });
      res.json({ ok: true, order: updated });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Error' });
    }
  });

  app.put('/api/admin/orders/:id/payment-status', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const paymentStatus = req.body?.paymentStatus as PaymentStatus;
    try {
      const updated = runTransaction(db, () => {
        const row = db.prepare('SELECT data_json FROM orders WHERE id = ?').get(req.params.id) as
          | { data_json: string }
          | undefined;
        if (!row) throw new Error('Order not found.');
        const order = JSON.parse(row.data_json) as Order;
        const now = new Date().toISOString();
        const nextOrder: Order = { ...order, paymentStatus, updatedAt: now };
        db.prepare(
          'UPDATE orders SET payment_status = ?, data_json = ?, updated_at = ? WHERE id = ?'
        ).run(paymentStatus, JSON.stringify(nextOrder), now, nextOrder.id);
        return syncOrderLifecycleInDb(db, nextOrder);
      });
      res.json({ ok: true, order: updated });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Error' });
    }
  });

  app.put('/api/admin/orders/:id/tracking', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const row = db.prepare('SELECT data_json FROM orders WHERE id = ?').get(req.params.id) as
      | { data_json: string }
      | undefined;
    if (!row) {
      res.status(404).json({ ok: false, error: 'Order not found.' });
      return;
    }
    const order = JSON.parse(row.data_json) as Order;
    const now = new Date().toISOString();
    const nextTracking =
      String(req.body?.trackingNumber || '').trim() ||
      order.trackingNumber ||
      generateNextTrackingNumber(db);
    const nextOrder: Order = {
      ...order,
      trackingCourier: String(req.body?.trackingCourier || '').trim() || 'NIMO Express',
      trackingNumber: nextTracking,
      estimatedDeliveryDate:
        String(req.body?.estimatedDeliveryDate || '').trim() ||
        order.estimatedDeliveryDate ||
        generateEstimatedDeliveryIso(2),
      updatedAt: now,
    };
    db.prepare(
      'UPDATE orders SET tracking_number = ?, data_json = ?, updated_at = ? WHERE id = ?'
    ).run(nextTracking, JSON.stringify(nextOrder), now, nextOrder.id);
    res.json({ ok: true, order: nextOrder });
  });

  app.put('/api/admin/orders/:id/video', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const videoUrl = String(req.body?.videoUrl || '').trim();
    const uploadedVideoName = String(req.body?.uploadedVideoName || '').trim();
    if (videoUrl && !isSafeExternalUrl(videoUrl)) {
      res.status(400).json({ ok: false, error: 'Invalid video URL.' });
      return;
    }
    const row = db.prepare('SELECT data_json FROM orders WHERE id = ?').get(req.params.id) as
      | { data_json: string }
      | undefined;
    if (!row) {
      res.status(404).json({ ok: false, error: 'Order not found.' });
      return;
    }
    const order = JSON.parse(row.data_json) as Order;
    const now = new Date().toISOString();
    const nextOrder: Order = {
      ...order,
      videoUrl: videoUrl || undefined,
      uploadedVideoName: uploadedVideoName || undefined,
      updatedAt: now,
    };
    db.prepare('UPDATE orders SET data_json = ?, updated_at = ? WHERE id = ?').run(
      JSON.stringify(nextOrder),
      now,
      nextOrder.id
    );
    res.json({ ok: true, order: nextOrder });
  });

  app.post('/api/admin/orders/:id/assign-delivery', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const deliveryBoyId = String(req.body?.deliveryBoyId || '');
    const deliveryFee = req.body?.deliveryFee ? Number(req.body.deliveryFee) : undefined;
    const rider = listDeliveryBoys(db, false).find((d) => d.id === deliveryBoyId);
    if (!rider || rider.approvalStatus !== 'Approved' || !rider.isActive) {
      res.status(400).json({ ok: false, error: 'Select an active approved Delivery Boy.' });
      return;
    }

    const row = db.prepare('SELECT data_json FROM orders WHERE id = ?').get(req.params.id) as
      | { data_json: string }
      | undefined;
    if (!row) {
      res.status(404).json({ ok: false, error: 'Order not found.' });
      return;
    }
    const order = JSON.parse(row.data_json) as Order;
    const now = new Date().toISOString();
    const nextOrder: Order = {
      ...order,
      trackingCourier: order.trackingCourier || 'NIMO Express',
      trackingNumber: order.trackingNumber || generateNextTrackingNumber(db),
      estimatedDeliveryDate: order.estimatedDeliveryDate || generateEstimatedDeliveryIso(2),
      assignedDeliveryBoyId: rider.id,
      assignedDeliveryBoyCode: rider.deliveryBoyId,
      assignedDeliveryBoyName: rider.fullName,
      assignedDeliveryBoyPhone: rider.mobile,
      deliveryStatus: 'Assigned',
      deliveryFee:
        deliveryFee && deliveryFee >= 0 ? Math.round(deliveryFee) : rider.perDeliveryFee,
      deliveryAssignedAt: now,
      deliveryFailureReason: undefined,
      deliveryNotificationUnread: true,
      updatedAt: now,
    };
    db.prepare(
      'UPDATE orders SET tracking_number = ?, assigned_delivery_boy_id = ?, data_json = ?, updated_at = ? WHERE id = ?'
    ).run(
      nextOrder.trackingNumber || null,
      rider.id,
      JSON.stringify(nextOrder),
      now,
      nextOrder.id
    );
    res.json({ ok: true, order: nextOrder });
  });

  app.delete('/api/admin/orders/:id', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    runTransaction(db, () => {
      const row = db.prepare('SELECT data_json FROM orders WHERE id = ?').get(req.params.id) as
        | { data_json: string }
        | undefined;
      if (!row) return;
      const order = JSON.parse(row.data_json) as Order;
      if (order.status !== 'Cancelled') {
        for (const item of order.items) {
          const prod = getProductById(db, item.productId);
          if (prod) {
            db.prepare('UPDATE products SET data_json = ? WHERE id = ?').run(
              JSON.stringify({ ...prod, stock: prod.stock + item.quantity }),
              prod.id
            );
          }
        }
      }
      syncOrderLifecycleInDb(db, order, { deleted: true });
      db.prepare('DELETE FROM orders WHERE id = ?').run(order.id);
    });
    res.json({ ok: true });
  });

  // Admin: Support Tickets
  app.put('/api/admin/tickets/:id', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const status = req.body?.status === 'Resolved' ? 'Resolved' : 'Open';
    const row = db.prepare('SELECT data_json FROM tickets WHERE id = ?').get(req.params.id) as
      | { data_json: string }
      | undefined;
    if (!row) {
      res.status(404).json({ ok: false, error: 'Ticket not found.' });
      return;
    }
    const ticket: SupportTicket = { ...(JSON.parse(row.data_json) as SupportTicket), status };
    db.prepare('UPDATE tickets SET status = ?, data_json = ? WHERE id = ?').run(
      status,
      JSON.stringify(ticket),
      ticket.id
    );
    res.json({ ok: true, ticket });
  });

  // Admin: Delivery Boys
  app.post('/api/admin/delivery-boys/:id/approve', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE delivery_boys SET approval_status = 'Approved', is_active = 1, updated_at = ? WHERE id = ?`
    ).run(now, req.params.id);
    res.json({ ok: true });
  });

  app.post('/api/admin/delivery-boys/:id/reject', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE delivery_boys SET approval_status = 'Rejected', is_active = 0, updated_at = ? WHERE id = ?`
    ).run(now, req.params.id);
    res.json({ ok: true });
  });

  app.post('/api/admin/delivery-boys/:id/toggle', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE delivery_boys SET is_active = CASE WHEN is_active = 1 THEN 0 ELSE 1 END, updated_at = ? WHERE id = ?`
    ).run(now, req.params.id);
    res.json({ ok: true });
  });

  app.put('/api/admin/delivery-boys/:id/fee', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const fee = Math.max(0, Math.round(Number(req.body?.fee) || 0));
    const now = new Date().toISOString();
    db.prepare('UPDATE delivery_boys SET per_delivery_fee = ?, updated_at = ? WHERE id = ?').run(
      fee,
      now,
      req.params.id
    );
    res.json({ ok: true });
  });

  // Admin: Membership Card Config & Cards CRUD
  app.put('/api/admin/member-card-config', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const body = req.body as MembershipCardConfig;
    if (!body?.cardName?.trim()) {
      res.status(400).json({ ok: false, error: 'Card name is required.' });
      return;
    }
    const next: MembershipCardConfig = {
      cardName: body.cardName.trim(),
      subtitle: (body.subtitle || '').trim(),
      price: Math.max(0, Math.round(Number(body.price) || 151)),
      discountPercent: Math.min(90, Math.max(1, Math.round(Number(body.discountPercent) || 10))),
      validityLabel: (body.validityLabel || '1 Year Validity').trim(),
      eligibilityNote: (body.eligibilityNote || '').trim(),
      benefits: Array.isArray(body.benefits)
        ? body.benefits.map((b) => String(b).trim()).filter(Boolean)
        : [],
    };
    setSetting(db, 'memberCardConfig', next);
    res.json({ ok: true, memberCardConfig: next });
  });

  app.post('/api/admin/member-cards', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const customerName = String(req.body?.customerName || '').trim();
    const mobile = normalizeIndianMobile(String(req.body?.mobile || ''));
    const memberId = String(req.body?.memberId || '').trim().toUpperCase();
    const issueDate = String(req.body?.issueDate || getTodayIsoDate());
    const validDate = String(req.body?.validDate || addOneYearIsoDate(issueDate));
    const status = (req.body?.status || 'Active') as MemberCardStatus;
    const paymentStatus = (req.body?.paymentStatus || 'Verified & Paid') as PaymentStatus;
    const discountPercent = Number(req.body?.discountPercent) || getMemberCardConfig(db).discountPercent || 10;

    if (!customerName || !memberId) {
      res.status(400).json({ ok: false, error: 'Customer name and Member ID required.' });
      return;
    }
    if (listMemberCards(db).some((c) => c.memberId.toUpperCase() === memberId)) {
      res.status(409).json({ ok: false, error: `Member ID "${memberId}" already exists.` });
      return;
    }

    const linkedCustomer = mobile
      ? (db
          .prepare(`SELECT id FROM users WHERE role = 'customer' AND phone = ?`)
          .get(mobile) as { id: string } | undefined)
      : undefined;

    const now = new Date().toISOString();
    const card: MemberCard = {
      id: `mc_${Date.now()}_${crypto.randomInt(100, 999)}`,
      memberId,
      customerId: linkedCustomer?.id || null,
      customerName,
      mobile,
      price: getMemberCardConfig(db).price || 151,
      discountPercent,
      issueDate,
      validDate,
      paymentMethod: 'UPI',
      paymentStatus,
      status,
      createdAt: now,
      updatedAt: now,
    };

    db.prepare(
      `INSERT INTO member_cards (id, member_id, customer_id, customer_name, mobile, data_json, status, payment_status, upi_transaction_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
    ).run(
      card.id,
      card.memberId,
      card.customerId,
      card.customerName,
      card.mobile,
      JSON.stringify(card),
      card.status,
      card.paymentStatus,
      now,
      now
    );

    res.json({ ok: true, card });
  });

  app.put('/api/admin/member-cards/:id', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const row = db
      .prepare('SELECT data_json FROM member_cards WHERE id = ?')
      .get(req.params.id) as { data_json: string } | undefined;
    if (!row) {
      res.status(404).json({ ok: false, error: 'Member card not found.' });
      return;
    }
    const existing = JSON.parse(row.data_json) as MemberCard;
    const now = new Date().toISOString();
    const updated: MemberCard = {
      ...existing,
      customerName: String(req.body?.customerName || existing.customerName).trim(),
      mobile: req.body?.mobile !== undefined ? normalizeIndianMobile(String(req.body.mobile)) : existing.mobile,
      memberId: String(req.body?.memberId || existing.memberId).trim().toUpperCase(),
      issueDate: String(req.body?.issueDate || existing.issueDate),
      validDate: String(req.body?.validDate || existing.validDate),
      discountPercent: Number(req.body?.discountPercent) || existing.discountPercent || 10,
      status: (req.body?.status || existing.status) as MemberCardStatus,
      paymentStatus: (req.body?.paymentStatus || existing.paymentStatus) as PaymentStatus,
      updatedAt: now,
    };
    db.prepare(
      'UPDATE member_cards SET member_id = ?, customer_name = ?, mobile = ?, data_json = ?, status = ?, payment_status = ?, updated_at = ? WHERE id = ?'
    ).run(
      updated.memberId,
      updated.customerName,
      updated.mobile,
      JSON.stringify(updated),
      updated.status,
      updated.paymentStatus,
      now,
      updated.id
    );
    res.json({ ok: true, card: updated });
  });

  app.post('/api/admin/member-cards/:id/approve', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const row = db
      .prepare('SELECT data_json FROM member_cards WHERE id = ?')
      .get(req.params.id) as { data_json: string } | undefined;
    if (!row) {
      res.status(404).json({ ok: false, error: 'Member card not found.' });
      return;
    }
    const existing = JSON.parse(row.data_json) as MemberCard;
    const now = new Date().toISOString();
    const updated: MemberCard = {
      ...existing,
      status: 'Active',
      paymentStatus: 'Verified & Paid',
      updatedAt: now,
    };
    db.prepare(
      `UPDATE member_cards SET status = 'Active', payment_status = 'Verified & Paid', data_json = ?, updated_at = ? WHERE id = ?`
    ).run(JSON.stringify(updated), now, existing.id);
    res.json({ ok: true, card: updated });
  });

  app.delete('/api/admin/member-cards/:id', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    db.prepare('DELETE FROM member_cards WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  // Admin: Offers & Secure One-Time Coupons
  app.post('/api/admin/offers', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const b = req.body;
    if (!b?.name?.trim() || !(Number(b.discountValue) > 0)) {
      res.status(400).json({ ok: false, error: 'Offer name and discount value are required.' });
      return;
    }
    const now = new Date().toISOString();
    const offer: Offer = {
      id: `off_${Date.now()}_${crypto.randomInt(100, 999)}`,
      name: String(b.name).trim(),
      description: String(b.description || '').trim(),
      discountType: b.discountType === 'fixed' ? 'fixed' : 'percent',
      discountValue: Math.round(Number(b.discountValue)),
      maxDiscountAmount: b.maxDiscountAmount ? Math.round(Number(b.maxDiscountAmount)) : undefined,
      minOrderAmount: Math.max(0, Math.round(Number(b.minOrderAmount) || 0)),
      startsAt: b.startsAt || now,
      expiresAt:
        b.expiresAt || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      eligibleProductIds: Array.isArray(b.eligibleProductIds) ? b.eligibleProductIds : [],
      eligibleMemberCardIds: Array.isArray(b.eligibleMemberCardIds) ? b.eligibleMemberCardIds : [],
      eligibleCustomerIds: Array.isArray(b.eligibleCustomerIds) ? b.eligibleCustomerIds : [],
      active: b.active !== false,
      redeemedCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    db.prepare(
      'INSERT INTO offers (id, active, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
    ).run(offer.id, offer.active ? 1 : 0, JSON.stringify(offer), now, now);
    res.json({ ok: true, offer });
  });

  app.put('/api/admin/offers/:id', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const row = db.prepare('SELECT data_json FROM offers WHERE id = ?').get(req.params.id) as
      | { data_json: string }
      | undefined;
    if (!row) {
      res.status(404).json({ ok: false, error: 'Offer not found.' });
      return;
    }
    const existing = JSON.parse(row.data_json) as Offer;
    const now = new Date().toISOString();
    const updated: Offer = {
      ...existing,
      ...req.body,
      id: existing.id,
      redeemedCount: existing.redeemedCount,
      updatedAt: now,
    };
    db.prepare('UPDATE offers SET active = ?, data_json = ?, updated_at = ? WHERE id = ?').run(
      updated.active ? 1 : 0,
      JSON.stringify(updated),
      now,
      updated.id
    );
    res.json({ ok: true, offer: updated });
  });

  app.delete('/api/admin/offers/:id', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    db.prepare('DELETE FROM offers WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  app.post('/api/admin/coupons', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const b = req.body;
    const code = b?.code?.trim()
      ? String(b.code).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '')
      : generateUniqueCouponCodeDb(db, 'NIMO');

    if (listCoupons(db).some((c) => c.code.toUpperCase() === code)) {
      res.status(409).json({ ok: false, error: `Coupon code "${code}" already exists.` });
      return;
    }

    let assignedUserId: string | null = b?.assignedUserId || null;
    const assignedPhone = b?.assignedUserPhone
      ? normalizeIndianMobile(String(b.assignedUserPhone))
      : '';
    if (!assignedUserId && assignedPhone) {
      const cust = db
        .prepare(`SELECT id FROM users WHERE role = 'customer' AND phone = ?`)
        .get(assignedPhone) as { id: string } | undefined;
      if (!cust) {
        res.status(404).json({
          ok: false,
          error: `No registered customer found with mobile +91 ${assignedPhone}.`,
        });
        return;
      }
      assignedUserId = cust.id;
    }

    const now = new Date().toISOString();
    const coupon: Coupon = {
      id: `cpn_${Date.now()}_${crypto.randomInt(100, 999)}`,
      code,
      source: 'admin_assigned',
      title: String(b?.title || `Special Reward (${code})`).trim(),
      description: String(b?.description || '').trim() || undefined,
      discountType: b?.discountType === 'fixed' ? 'fixed' : 'percent',
      discountValue: Math.max(1, Math.round(Number(b?.discountValue) || 10)),
      maxDiscountAmount: b?.maxDiscountAmount ? Math.round(Number(b.maxDiscountAmount)) : undefined,
      minOrderAmount: Math.max(0, Math.round(Number(b?.minOrderAmount) || 0)),
      eligibleProductIds: Array.isArray(b?.eligibleProductIds) ? b.eligibleProductIds : [],
      assignedUserId,
      assignedUserPhone: assignedPhone || undefined,
      assignedMemberCardId: b?.assignedMemberCardId
        ? String(b.assignedMemberCardId).trim().toUpperCase()
        : undefined,
      usageLimit: 1,
      usedCount: 0,
      status: 'UNUSED',
      expiresAt:
        b?.expiresAt || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      restoreOnCancel: Boolean(b?.restoreOnCancel),
      createdAt: now,
      updatedAt: now,
    };

    db.prepare(
      `INSERT INTO coupons (id, code, assigned_user_id, assigned_member_card_id, status, data_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'UNUSED', ?, ?, ?)`
    ).run(
      coupon.id,
      coupon.code,
      coupon.assignedUserId ?? null,
      coupon.assignedMemberCardId || null,
      JSON.stringify(coupon),
      now,
      now
    );

    res.json({ ok: true, coupon });
  });

  app.put('/api/admin/coupons/:id/cancel', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const row = db.prepare('SELECT data_json FROM coupons WHERE id = ?').get(req.params.id) as
      | { data_json: string }
      | undefined;
    if (!row) {
      res.status(404).json({ ok: false, error: 'Coupon not found.' });
      return;
    }
    const existing = JSON.parse(row.data_json) as Coupon;
    const now = new Date().toISOString();
    const updated: Coupon = { ...existing, status: 'CANCELLED', updatedAt: now };
    db.prepare('UPDATE coupons SET status = ?, data_json = ?, updated_at = ? WHERE id = ?').run(
      'CANCELLED',
      JSON.stringify(updated),
      now,
      updated.id
    );
    res.json({ ok: true, coupon: updated });
  });

  // Admin: Lucky Wheel Configuration
  app.put('/api/admin/lucky-wheel', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const b = req.body as LuckyWheelSettings;
    if (!Array.isArray(b?.slices) || b.slices.length < 2) {
      res.status(400).json({ ok: false, error: 'At least 2 wheel slices are required.' });
      return;
    }
    const next: LuckyWheelSettings = {
      enabled: Boolean(b.enabled),
      dailySpinLimit: Math.max(1, Math.round(Number(b.dailySpinLimit) || 1)),
      minOrderAmount: Math.max(0, Math.round(Number(b.minOrderAmount) || 0)),
      rewardExpiryDays: Math.max(1, Math.round(Number(b.rewardExpiryDays) || 14)),
      maxDiscountAmount: Math.max(0, Math.round(Number(b.maxDiscountAmount) || 500)),
      slices: b.slices.map((s) => ({
        ...s,
        value: Math.max(0, Math.round(Number(s.value) || 0)),
        probabilityWeight: Math.max(0, Math.round(Number(s.probabilityWeight) || 0)),
      })),
    };
    setSetting(db, 'luckyWheelSettings', next);
    res.json({ ok: true, luckyWheelSettings: next });
  });

  // Admin: Product Reels CRUD
  app.post('/api/admin/reels', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const productId = String(req.body?.productId || '').trim();
    const videoUrl = String(req.body?.videoUrl || '').trim();
    const thumbnailUrl = String(req.body?.thumbnailUrl || '').trim();
    const caption = String(req.body?.caption || '').trim();
    const active = req.body?.active !== false;

    if (!getProductById(db, productId)) {
      res.status(400).json({ ok: false, error: 'Select a valid product to link this reel.' });
      return;
    }
    if (!videoUrl || !isSafeExternalUrl(videoUrl)) {
      res.status(400).json({ ok: false, error: 'Upload a valid reel video (MP4/WEBM/MOV).' });
      return;
    }
    if (thumbnailUrl && !isSafeImageSource(thumbnailUrl)) {
      res.status(400).json({ ok: false, error: 'Invalid thumbnail image.' });
      return;
    }

    const now = new Date().toISOString();
    const reel: ProductReel = {
      id: `reel_${Date.now()}_${crypto.randomInt(100, 999)}`,
      productId,
      videoUrl,
      thumbnailUrl: thumbnailUrl || undefined,
      caption: caption || 'Featured Nimo look',
      likesCount: 0,
      sharesCount: 0,
      active,
      createdAt: now,
    };

    db.prepare(
      `INSERT INTO reels (id, product_id, video_url, thumbnail_url, caption, likes_count, shares_count, active, created_at)
       VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?)`
    ).run(
      reel.id,
      reel.productId,
      reel.videoUrl,
      reel.thumbnailUrl || null,
      reel.caption,
      reel.active ? 1 : 0,
      now
    );

    res.json({ ok: true, reel });
  });

  app.put('/api/admin/reels/:id', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const existing = db.prepare('SELECT * FROM reels WHERE id = ?').get(req.params.id) as
      | {
          id: string;
          product_id: string;
          video_url: string;
          thumbnail_url: string | null;
          caption: string;
          active: number;
        }
      | undefined;
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Reel not found.' });
      return;
    }
    const productId = String(req.body?.productId || existing.product_id);
    const caption = String(req.body?.caption ?? existing.caption).trim();
    const active = req.body?.active !== undefined ? Boolean(req.body.active) : Boolean(existing.active);
    const thumbnailUrl =
      req.body?.thumbnailUrl !== undefined
        ? String(req.body.thumbnailUrl).trim() || null
        : existing.thumbnail_url;

    db.prepare(
      'UPDATE reels SET product_id = ?, thumbnail_url = ?, caption = ?, active = ? WHERE id = ?'
    ).run(productId, thumbnailUrl, caption, active ? 1 : 0, existing.id);

    res.json({ ok: true });
  });

  app.delete('/api/admin/reels/:id', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    db.prepare('DELETE FROM reel_likes WHERE reel_id = ?').run(req.params.id);
    db.prepare('DELETE FROM reels WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  // Admin: Referral Rules & Moderation
  app.put('/api/admin/referral-settings', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const s = req.body as ReferralSettings;
    const next: ReferralSettings = {
      enabled: Boolean(s.enabled),
      referrerBonusAmount: Math.max(0, Math.round(Number(s.referrerBonusAmount) || 0)),
      refereeBonusAmount: Math.max(0, Math.round(Number(s.refereeBonusAmount) || 0)),
      minimumEligibleOrderAmount: Math.max(
        0,
        Math.round(Number(s.minimumEligibleOrderAmount) || 0)
      ),
      qualifyingTrigger: s.qualifyingTrigger === 'Confirmed' ? 'Confirmed' : 'Delivered',
      requireVerifiedPaymentForReward: Boolean(s.requireVerifiedPaymentForReward),
      minOrderToRedeemBonus: Math.max(0, Math.round(Number(s.minOrderToRedeemBonus) || 0)),
      maxBonusUsagePercentPerOrder: Math.min(
        100,
        Math.max(1, Math.round(Number(s.maxBonusUsagePercentPerOrder) || 50))
      ),
      rewardNote: String(s.rewardNote || '').trim(),
    };
    setSetting(db, 'referralSettings', next);
    res.json({ ok: true, referralSettings: next });
  });

  app.post('/api/admin/referrals/users/:userId/suspend', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const suspended = Boolean(req.body?.suspended);
    const reason = String(req.body?.reason || '').trim() || null;
    db.prepare(
      'UPDATE users SET referral_suspended = ?, referral_suspension_reason = ? WHERE id = ?'
    ).run(suspended ? 1 : 0, suspended ? reason || 'Suspended by Admin' : null, req.params.userId);
    res.json({ ok: true });
  });

  app.post('/api/admin/referrals/:id/reverse', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const reason = String(req.body?.reason || 'Reversed by Store Admin').trim();
    try {
      runTransaction(db, () => {
        const row = db
          .prepare('SELECT data_json FROM referrals WHERE id = ?')
          .get(req.params.id) as { data_json: string } | undefined;
        if (!row) throw new Error('Referral record not found.');
        const rec = JSON.parse(row.data_json) as ReferralRecord;
        if (rec.status !== 'Reward Credited') {
          throw new Error('Only credited referral rewards can be reversed.');
        }
        const now = new Date().toISOString();
        const referrer = db.prepare('SELECT * FROM users WHERE id = ?').get(rec.referrerId) as
          | DbUserRow
          | undefined;
        if (referrer && rec.referrerBonusAmount > 0) {
          const nextBal = Math.max(0, Number(referrer.bonus_balance || 0) - rec.referrerBonusAmount);
          const nextEarned = Math.max(
            0,
            Number(referrer.total_bonus_earned || 0) - rec.referrerBonusAmount
          );
          db.prepare(
            'UPDATE users SET bonus_balance = ?, total_bonus_earned = ? WHERE id = ?'
          ).run(nextBal, nextEarned, referrer.id);
          const tx: BonusTransaction = {
            id: `btx_${Date.now()}_mrev_${crypto.randomInt(100, 999)}`,
            userId: referrer.id,
            userName: referrer.name,
            type: 'Reward Reversal',
            direction: 'debit',
            amount: rec.referrerBonusAmount,
            balanceAfter: nextBal,
            orderId: rec.qualifyingOrderId,
            referralId: rec.id,
            note: reason,
            createdAt: now,
          };
          db.prepare(
            `INSERT INTO bonus_transactions (id, user_id, order_id, referral_id, type, direction, amount, balance_after, data_json, created_at)
             VALUES (?, ?, ?, ?, ?, 'debit', ?, ?, ?, ?)`
          ).run(
            tx.id,
            tx.userId,
            rec.qualifyingOrderId || null,
            rec.id,
            tx.type,
            tx.amount,
            tx.balanceAfter,
            JSON.stringify(tx),
            now
          );
        }

        const updated: ReferralRecord = {
          ...rec,
          status: 'Reversed',
          reversedAt: now,
          reverseReason: reason,
          updatedAt: now,
        };
        db.prepare('UPDATE referrals SET status = ?, data_json = ?, updated_at = ? WHERE id = ?').run(
          'Reversed',
          JSON.stringify(updated),
          now,
          rec.id
        );
      });
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Error' });
    }
  });

  app.post('/api/admin/referrals/:id/fraud', (req, res) => {
    const sess = requireAdmin(req, res);
    if (!sess) return;
    const reason = String(req.body?.reason || 'Marked fraudulent by Admin').trim();
    const suspendUser = Boolean(req.body?.suspendUser);
    const row = db.prepare('SELECT data_json FROM referrals WHERE id = ?').get(req.params.id) as
      | { data_json: string }
      | undefined;
    if (!row) {
      res.status(404).json({ ok: false, error: 'Referral record not found.' });
      return;
    }
    const rec = JSON.parse(row.data_json) as ReferralRecord;
    const now = new Date().toISOString();
    const updated: ReferralRecord = {
      ...rec,
      status: 'Rejected (Fraud)',
      reverseReason: reason,
      updatedAt: now,
    };
    db.prepare('UPDATE referrals SET status = ?, data_json = ?, updated_at = ? WHERE id = ?').run(
      'Rejected (Fraud)',
      JSON.stringify(updated),
      now,
      rec.id
    );
    if (suspendUser) {
      db.prepare(
        'UPDATE users SET referral_suspended = 1, referral_suspension_reason = ? WHERE id = ?'
      ).run(reason, rec.referrerId);
    }
    res.json({ ok: true });
  });

  return { app, db };
}

async function startServer() {
  const { app } = createNimoApp();
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd && fs.existsSync(path.resolve(process.cwd(), 'vite.config.ts'))) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NIMO server listening on http://0.0.0.0:${PORT}`);
  });
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename || '');

if (isEntrypoint) {
  startServer().catch((err) => {
    console.error('Failed to start NIMO server:', err);
    process.exit(1);
  });
}
