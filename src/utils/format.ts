export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function formatDateIN(isoDate: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(isoDate));
  } catch {
    return isoDate;
  }
}

export function normalizeIndianMobile(mobile: string): string {
  const trimmed = mobile.trim();
  if (!trimmed) return '';
  const stripped = trimmed.replace(/[\s\-().]/g, '').replace(/^\+/, '');
  if (!/^\d+$/.test(stripped)) return '';
  if (stripped.length === 12 && stripped.startsWith('91')) {
    return stripped.slice(2);
  }
  if (stripped.length === 11 && stripped.startsWith('0')) {
    return stripped.slice(1);
  }
  return stripped;
}

export function isValidIndianMobile(mobile: string): boolean {
  const normalized = normalizeIndianMobile(mobile);
  return /^[6-9]\d{9}$/.test(normalized);
}

export function isValidEmailAddress(email: string): boolean {
  const trimmed = email.trim().toLowerCase();
  if (!trimmed || trimmed.length > 254) return false;
  return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(trimmed);
}

export function isValidIndianPinCode(pin: string): boolean {
  return /^[1-9]\d{5}$/.test(pin.trim());
}

export const GOALPARA_PIN_REGEX = /^7831\d{2}$/;

export const GOALPARA_LOCALITIES: string[] = [
  'Goalpara',
  'Takimari',
  'Lakhipur',
  'Dudhnai',
  'Krishnai',
  'Agia',
  'Matia',
  'Dhupdhara',
  'Balijana',
  'Rangjuli',
  'Rongjuli',
  'Mornoi',
  'Dalgoma',
  'Jaleswar',
  'Kamarpara',
];

export function isValidGoalparaPinCode(pin: string): boolean {
  return GOALPARA_PIN_REGEX.test(pin.trim());
}

export function isGoalparaDistrictAddress(
  state: string,
  district: string,
  pinCode: string
): { valid: boolean; reason?: string } {
  const cleanState = state.trim().toLowerCase();
  const cleanDistrict = district.trim().toLowerCase();
  const cleanPin = pinCode.trim();

  if (cleanState !== 'assam') {
    return {
      valid: false,
      reason: 'Delivery is currently available only in Goalpara district, Assam.',
    };
  }

  const matchesGoalparaDistrict =
    cleanDistrict.includes('goalpara') ||
    GOALPARA_LOCALITIES.some((loc) => cleanDistrict === loc.toLowerCase());

  if (!cleanDistrict || !matchesGoalparaDistrict) {
    return {
      valid: false,
      reason: 'Delivery is currently available only in Goalpara district, Assam.',
    };
  }

  if (!isValidGoalparaPinCode(cleanPin)) {
    return {
      valid: false,
      reason:
        'Delivery is available only for Goalpara district PIN codes (783101–783199, e.g. 783129, 783101).',
    };
  }

  return { valid: true };
}

export function validateGoalparaDeliveryLocationInput(location: string): {
  valid: boolean;
  normalized: string;
  reason?: string;
} {
  const clean = location.trim();
  if (!clean) {
    return {
      valid: false,
      normalized: 'Takimari',
      reason: 'Enter a Goalpara locality or 6-digit PIN (e.g. Takimari, 783129).',
    };
  }

  const pinMatch = clean.match(/\b\d{6}\b/);
  if (pinMatch) {
    if (!isValidGoalparaPinCode(pinMatch[0])) {
      return {
        valid: false,
        normalized: clean,
        reason:
          'Delivery is available only in Goalpara district, Assam (PIN codes 783101–783199).',
      };
    }
    return { valid: true, normalized: clean };
  }

  if (/^\d+$/.test(clean)) {
    return {
      valid: false,
      normalized: clean,
      reason: 'Enter a valid 6-digit Goalpara PIN code (7831xx, e.g. 783129).',
    };
  }

  const lower = clean.toLowerCase();
  const matchesLocality = GOALPARA_LOCALITIES.some((loc) =>
    lower.includes(loc.toLowerCase())
  );
  if (!matchesLocality) {
    return {
      valid: false,
      normalized: clean,
      reason:
        'Delivery is available only in Goalpara district (e.g. Takimari, Lakhipur, Goalpara, Dudhnai).',
    };
  }

  return { valid: true, normalized: clean };
}

export function normalizeIndianWhatsAppDigits(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  return digits || '919395433499';
}

export function formatIndianDisplayPhone(raw: string): string {
  const digits = normalizeIndianWhatsAppDigits(raw);
  const local = digits.length >= 10 ? digits.slice(-10) : digits;
  if (local.length === 10) {
    return `+91 ${local.slice(0, 5)} ${local.slice(5)}`;
  }
  return `+${digits}`;
}

export function formatWhatsAppHref(rawNumber: string, text?: string): string {
  const digits = normalizeIndianWhatsAppDigits(rawNumber);
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

export function isSafeImageSource(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('idb-img://')) return true;
  if (
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('/assets/aistudio/') ||
    trimmed.startsWith('/uploads/')
  ) {
    return true;
  }
  if (trimmed.startsWith('svg:')) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeExternalUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/uploads/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getYouTubeEmbedUrl(url: string): string | null {
  if (!isSafeExternalUrl(url) || url.trim().startsWith('/uploads/')) return null;
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = parsed.pathname.split('/').filter(Boolean)[0] || '';
    } else if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') {
        videoId = parsed.searchParams.get('v') || '';
      } else {
        const parts = parsed.pathname.split('/').filter(Boolean);
        if (['live', 'shorts', 'embed'].includes(parts[0] || '')) {
          videoId = parts[1] || '';
        }
      }
    }
    if (/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
      return `https://www.youtube.com/embed/${videoId}?rel=0`;
    }
    return null;
  } catch {
    return null;
  }
}

export function isDirectVideoUrl(url: string): boolean {
  if (!isSafeExternalUrl(url)) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/uploads/') && /\.(mp4|webm|mov|m4v)$/i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return /\.(mp4|webm|mov|m4v)$/i.test(parsed.pathname);
  } catch {
    return false;
  }
}

const DUMMY_UTRS = new Set([
  '123456789012',
  '012345678901',
  '987654321098',
  '123456123456',
  '111111222222',
]);

export function validateUpiTransaction(
  rawUtr: string,
  existingOrders: { id: string; upiTransactionId?: string; status: string }[] = [],
  currentOrderId?: string
): { valid: boolean; normalized: string; reason?: string } {
  const normalized = rawUtr.trim().toUpperCase();

  if (!normalized) {
    return {
      valid: false,
      normalized,
      reason: 'Please enter your 12-digit UPI UTR or Transaction ID.',
    };
  }

  if (!/^[A-Z0-9]{12,35}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      reason:
        'Invalid transaction ID. Enter a valid 12-digit UTR or 12–35 character UPI reference.',
    };
  }

  const digitCount = (normalized.match(/\d/g) || []).length;
  if (digitCount < 6) {
    return {
      valid: false,
      normalized,
      reason:
        'Invalid transaction format. A valid UPI UTR must contain numeric reference digits.',
    };
  }

  if (/^([A-Z0-9])\1+$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      reason: 'Invalid transaction number. Dummy repeating digits are not allowed.',
    };
  }

  if (DUMMY_UTRS.has(normalized)) {
    return {
      valid: false,
      normalized,
      reason: 'Invalid transaction number. Sequential test digits are not allowed.',
    };
  }

  const duplicate = existingOrders.find(
    (o) =>
      o.id !== currentOrderId &&
      o.status !== 'Cancelled' &&
      o.upiTransactionId &&
      o.upiTransactionId.toUpperCase() === normalized
  );
  if (duplicate) {
    return {
      valid: false,
      normalized,
      reason: `This transaction ID (${normalized}) was already used on order ${duplicate.id}. Duplicate transactions are not allowed.`,
    };
  }

  return { valid: true, normalized };
}

export function isValidUpiUtr(utr: string): boolean {
  return validateUpiTransaction(utr).valid;
}

export function isValidUpiId(upiId: string): boolean {
  return /^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(upiId.trim());
}

export const UPI_DISCOUNT_RATE = 0.03;
export const MEMBER_CARD_PRICE = 151;
export const MEMBER_CARD_DISCOUNT_RATE = 0.1;

export function calculateMemberCardDiscount(
  subtotal: number,
  hasValidCard: boolean,
  discountPercent = 10
): number {
  if (subtotal <= 0 || !hasValidCard || discountPercent <= 0) return 0;
  return Math.round(subtotal * (Math.min(100, discountPercent) / 100));
}

export function calculateUpiDiscount(
  subtotal: number,
  paymentMethod: 'COD' | 'UPI' | 'CARD' | 'NETBANKING'
): number {
  if (subtotal <= 0 || paymentMethod !== 'UPI') return 0;
  return Math.round(subtotal * UPI_DISCOUNT_RATE);
}

export function calculateShipping(
  subtotal: number,
  deliveryCharge = 0,
  freeDeliveryThreshold = 0
): number {
  if (subtotal <= 0) return 0;
  const cleanFee =
    Number.isFinite(deliveryCharge) && deliveryCharge > 0
      ? Math.round(deliveryCharge)
      : 0;
  if (cleanFee === 0) return 0;
  const cleanThreshold =
    Number.isFinite(freeDeliveryThreshold) && freeDeliveryThreshold > 0
      ? Math.round(freeDeliveryThreshold)
      : 0;
  if (cleanThreshold > 0 && subtotal >= cleanThreshold) {
    return 0;
  }
  return cleanFee;
}

export const FREE_SHIPPING_THRESHOLD = 0;

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addOneYearIsoDate(issueDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(issueDate.trim());
  if (!match) {
    const fallback = new Date();
    fallback.setFullYear(fallback.getFullYear() + 1);
    const y = fallback.getFullYear();
    const m = String(fallback.getMonth() + 1).padStart(2, '0');
    const d = String(fallback.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const year = Number(match[1]) + 1;
  const month = Number(match[2]);
  const day = Number(match[3]);
  const daysInTargetMonth = new Date(year, month, 0).getDate();
  const clampedDay = Math.min(day, daysInTargetMonth);
  return `${year}-${String(month).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export function isMemberCardCurrentlyValid(
  card: {
    status: string;
    paymentStatus: string;
    issueDate: string;
    validDate: string;
  },
  referenceDate: string = getTodayIsoDate()
): { valid: boolean; reason?: string } {
  if (card.status === 'Cancelled') {
    return { valid: false, reason: 'This member card has been cancelled.' };
  }
  if (card.status !== 'Active') {
    return {
      valid: false,
      reason: 'This card is awaiting Admin activation and confirmation.',
    };
  }
  if (card.paymentStatus === 'Payment Not Received') {
    return {
      valid: false,
      reason: 'Card payment was not verified by Nimo Admin.',
    };
  }
  if (card.issueDate && referenceDate < card.issueDate) {
    return {
      valid: false,
      reason: `Card validity starts on ${formatDateIN(card.issueDate)}.`,
    };
  }
  if (card.validDate && referenceDate > card.validDate) {
    return {
      valid: false,
      reason: `Card expired on ${formatDateIN(card.validDate)}.`,
    };
  }
  return { valid: true };
}

export function buildProductShareUrl(productId: string): string {
  const origin =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://nimofashion.in';
  return `${origin}/?product=${encodeURIComponent(productId)}`;
}

export function buildReelShareUrl(reelId: string): string {
  const origin =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://nimofashion.in';
  return `${origin}/?reel=${encodeURIComponent(reelId)}`;
}
