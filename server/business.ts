import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type {
  BonusTransaction,
  CartItem,
  Coupon,
  CouponStatus,
  LuckyWheelSlice,
  MemberCard,
  Offer,
  Order,
  PaymentGatewayProvider,
  PaymentMethod,
  PaymentStatus,
  PaymentTransaction,
  Product,
  ReferralRecord,
  ReferralSettings,
  ShippingAddress,
} from '../src/types/store.ts';
import {
  calculateMemberCardDiscount,
  calculateShipping,
  calculateUpiDiscount,
  isMemberCardCurrentlyValid,
  normalizeIndianMobile,
  validateUpiTransaction,
} from '../src/utils/format.ts';
import {
  type DbPaymentTransactionRow,
  dbUserToPublic,
  type DbUserRow,
  generateEstimatedDeliveryIso,
  generateNextTrackingNumber,
  getMemberCardConfig,
  getProductById,
  getReferralSettings,
  getStoreSettings,
  listCoupons,
  listMemberCards,
  listOffers,
  listOrders,
  mapPaymentTransactionRow,
  runTransaction,
} from './db.ts';

export interface EvaluatedOrderSummary {
  verifiedItems: CartItem[];
  subtotal: number;
  appliedCard?: MemberCard;
  memberCardDiscountAmount: number;
  appliedCoupon?: Coupon;
  couponDiscountAmount: number;
  appliedOffer?: Offer;
  offerDiscountAmount: number;
  upiDiscountAmount: number;
  shippingFee: number;
  bonusUsedAmount: number;
  total: number;
}

export function evaluateCouponOnItems(
  db: DatabaseSync,
  codeInput: string,
  userId: string,
  items: CartItem[],
  subtotal: number,
  customerCards: MemberCard[]
): { valid: boolean; coupon?: Coupon; discountAmount: number; reason?: string } {
  const cleanCode = codeInput.trim().toUpperCase();
  if (!cleanCode) {
    return { valid: false, discountAmount: 0, reason: 'Enter a coupon code.' };
  }

  const allCoupons = listCoupons(db);
  const coupon = allCoupons.find((c) => c.code.toUpperCase() === cleanCode);
  if (!coupon) {
    return { valid: false, discountAmount: 0, reason: `Coupon code "${cleanCode}" not found.` };
  }

  const nowIso = new Date().toISOString();
  if (coupon.status === 'CANCELLED') {
    return { valid: false, discountAmount: 0, reason: 'This coupon has been cancelled.' };
  }
  if (coupon.status === 'USED' || coupon.usedCount >= coupon.usageLimit) {
    return { valid: false, discountAmount: 0, reason: 'This coupon has already been redeemed.' };
  }
  if (coupon.status === 'EXPIRED' || (coupon.expiresAt && nowIso > coupon.expiresAt)) {
    return { valid: false, discountAmount: 0, reason: 'This coupon has expired.' };
  }

  if (coupon.assignedUserId && coupon.assignedUserId !== userId) {
    return {
      valid: false,
      discountAmount: 0,
      reason: 'This coupon belongs to another customer account.',
    };
  }

  if (coupon.assignedMemberCardId) {
    const ownsCard = customerCards.some(
      (c) =>
        c.memberId.toUpperCase() === coupon.assignedMemberCardId!.toUpperCase() &&
        isMemberCardCurrentlyValid(c).valid
    );
    if (!ownsCard) {
      return {
        valid: false,
        discountAmount: 0,
        reason: `This coupon requires active Member Card ${coupon.assignedMemberCardId}.`,
      };
    }
  }

  const priorRedemption = db
    .prepare('SELECT id FROM coupon_redemptions WHERE coupon_id = ? AND user_id = ?')
    .get(coupon.id, userId) as { id: string } | undefined;
  if (priorRedemption) {
    return {
      valid: false,
      discountAmount: 0,
      reason: 'You have already redeemed this single-use coupon.',
    };
  }

  if (subtotal < coupon.minOrderAmount) {
    return {
      valid: false,
      discountAmount: 0,
      reason: `Minimum order value of ₹${coupon.minOrderAmount} required for this coupon.`,
    };
  }

  let eligibleSubtotal = subtotal;
  if (coupon.eligibleProductIds && coupon.eligibleProductIds.length > 0) {
    eligibleSubtotal = items
      .filter((i) => coupon.eligibleProductIds.includes(i.productId))
      .reduce((sum, i) => sum + i.price * i.quantity, 0);
    if (eligibleSubtotal <= 0) {
      return {
        valid: false,
        discountAmount: 0,
        reason: 'No items in your bag are eligible for this coupon.',
      };
    }
  }

  let rawDiscount = 0;
  if (coupon.discountType === 'percent' || coupon.discountType === 'member_card') {
    rawDiscount = Math.round((eligibleSubtotal * coupon.discountValue) / 100);
    if (coupon.maxDiscountAmount && coupon.maxDiscountAmount > 0) {
      rawDiscount = Math.min(rawDiscount, coupon.maxDiscountAmount);
    }
  } else {
    rawDiscount = Math.round(coupon.discountValue);
  }

  const discountAmount = Math.max(0, Math.min(eligibleSubtotal, rawDiscount));
  return { valid: true, coupon, discountAmount };
}

export function findBestActiveOffer(
  db: DatabaseSync,
  userId: string,
  items: CartItem[],
  subtotal: number,
  customerCards: MemberCard[]
): { offer?: Offer; discountAmount: number } {
  const nowIso = new Date().toISOString();
  const activeOffers = listOffers(db, true);
  let bestOffer: Offer | undefined;
  let bestDiscount = 0;

  for (const offer of activeOffers) {
    if (offer.startsAt && nowIso < offer.startsAt) continue;
    if (offer.expiresAt && nowIso > offer.expiresAt) continue;
    if (subtotal < offer.minOrderAmount) continue;

    if (offer.eligibleCustomerIds.length > 0 && !offer.eligibleCustomerIds.includes(userId)) {
      continue;
    }

    if (offer.eligibleMemberCardIds.length > 0) {
      const cardMatch = customerCards.some(
        (c) =>
          isMemberCardCurrentlyValid(c).valid &&
          offer.eligibleMemberCardIds.some(
            (id) => id.toUpperCase() === c.memberId.toUpperCase()
          )
      );
      if (!cardMatch) continue;
    }

    let eligibleSub = subtotal;
    if (offer.eligibleProductIds.length > 0) {
      eligibleSub = items
        .filter((i) => offer.eligibleProductIds.includes(i.productId))
        .reduce((sum, i) => sum + i.price * i.quantity, 0);
      if (eligibleSub <= 0) continue;
    }

    let disc =
      offer.discountType === 'percent'
        ? Math.round((eligibleSub * offer.discountValue) / 100)
        : Math.round(offer.discountValue);
    if (offer.maxDiscountAmount && offer.maxDiscountAmount > 0) {
      disc = Math.min(disc, offer.maxDiscountAmount);
    }
    disc = Math.max(0, Math.min(eligibleSub, disc));
    if (disc > bestDiscount) {
      bestDiscount = disc;
      bestOffer = offer;
    }
  }

  return { offer: bestOffer, discountAmount: bestDiscount };
}

export function evaluateOrderPricing(
  db: DatabaseSync,
  params: {
    user: DbUserRow;
    items: CartItem[];
    paymentMethod: PaymentMethod;
    memberCardId?: string;
    couponCode?: string;
    bonusAmountToUse?: number;
  }
): { ok: true; summary: EvaluatedOrderSummary } | { ok: false; error: string } {
  const { user, items, paymentMethod, memberCardId, couponCode, bonusAmountToUse = 0 } = params;
  if (!items || items.length === 0) {
    return { ok: false, error: 'Your shopping bag is empty.' };
  }

  const verifiedItems: CartItem[] = [];
  for (const item of items) {
    const product: Product | null = getProductById(db, item.productId);
    if (!product) {
      return { ok: false, error: `${item.name || 'Product'} is no longer available.` };
    }
    const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
    if (product.stock < qty) {
      return {
        ok: false,
        error: `Only ${product.stock} unit(s) left for ${product.name}.`,
      };
    }
    verifiedItems.push({
      id: `${product.id}__${item.size}__${item.colorName}`,
      productId: product.id,
      name: product.name,
      category: product.category,
      price: product.price,
      imageUrl: product.imageUrl,
      size: item.size || product.sizes[0] || 'Standard',
      colorName: item.colorName || product.colors[0]?.name || 'Standard',
      colorHex: item.colorHex || product.colors[0]?.hex || '#18181B',
      quantity: qty,
    });
  }

  const subtotal = verifiedItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const allCards = listMemberCards(db);
  const customerCards = allCards.filter(
    (c) => c.customerId === user.id || (user.phone && c.mobile === user.phone)
  );
  const cardConfig = getMemberCardConfig(db);

  let appliedCard: MemberCard | undefined;
  const cleanCardId = memberCardId?.trim().toUpperCase();
  if (cleanCardId) {
    const foundCard = allCards.find((c) => c.memberId.toUpperCase() === cleanCardId);
    if (!foundCard) {
      return { ok: false, error: `Member Card ID "${cleanCardId}" was not found.` };
    }
    const validCheck = isMemberCardCurrentlyValid(foundCard);
    if (!validCheck.valid) {
      return { ok: false, error: validCheck.reason || 'This Member Card is not valid.' };
    }
    appliedCard = foundCard;
  }

  const cardPct = appliedCard
    ? appliedCard.discountPercent || cardConfig.discountPercent || 10
    : 0;
  const memberCardDiscountAmount = calculateMemberCardDiscount(
    subtotal,
    Boolean(appliedCard),
    cardPct
  );
  let remaining = Math.max(0, subtotal - memberCardDiscountAmount);

  let appliedCoupon: Coupon | undefined;
  let couponDiscountAmount = 0;
  if (couponCode && couponCode.trim()) {
    const couponCheck = evaluateCouponOnItems(
      db,
      couponCode,
      user.id,
      verifiedItems,
      subtotal,
      customerCards
    );
    if (!couponCheck.valid) {
      return { ok: false, error: couponCheck.reason || 'Invalid coupon code.' };
    }
    appliedCoupon = couponCheck.coupon;
    couponDiscountAmount = Math.min(remaining, couponCheck.discountAmount);
    remaining = Math.max(0, remaining - couponDiscountAmount);
  }

  const bestOfferRes = findBestActiveOffer(db, user.id, verifiedItems, subtotal, customerCards);
  const appliedOffer = bestOfferRes.offer;
  const offerDiscountAmount = Math.min(remaining, bestOfferRes.discountAmount);
  remaining = Math.max(0, remaining - offerDiscountAmount);

  const upiDiscountAmount = calculateUpiDiscount(remaining, paymentMethod);
  remaining = Math.max(0, remaining - upiDiscountAmount);

  const storeSettings = getStoreSettings(db);
  const shippingFee = calculateShipping(
    subtotal,
    storeSettings.deliveryCharge ?? 0,
    storeSettings.freeDeliveryThreshold ?? 0
  );
  const payableBeforeBonus = remaining + shippingFee;

  const referralSettings: ReferralSettings = getReferralSettings(db);
  let bonusUsedAmount = 0;
  const requestedBonus = Math.max(0, Math.floor(Number(bonusAmountToUse) || 0));
  if (requestedBonus > 0) {
    if (user.referral_suspended) {
      return {
        ok: false,
        error: 'Your Bonus Wallet is currently suspended by Admin review.',
      };
    }
    if (subtotal < referralSettings.minOrderToRedeemBonus) {
      return {
        ok: false,
        error: `Minimum order of ₹${referralSettings.minOrderToRedeemBonus} is required to redeem Bonus Wallet balance.`,
      };
    }
    const maxByRule = Math.floor(
      (payableBeforeBonus * referralSettings.maxBonusUsagePercentPerOrder) / 100
    );
    bonusUsedAmount = Math.min(
      requestedBonus,
      Math.max(0, Number(user.bonus_balance || 0)),
      maxByRule,
      payableBeforeBonus
    );
  }

  const total = Math.max(0, payableBeforeBonus - bonusUsedAmount);

  return {
    ok: true,
    summary: {
      verifiedItems,
      subtotal,
      appliedCard,
      memberCardDiscountAmount,
      appliedCoupon,
      couponDiscountAmount,
      appliedOffer,
      offerDiscountAmount,
      upiDiscountAmount,
      shippingFee,
      bonusUsedAmount,
      total,
    },
  };
}

export function syncOrderLifecycleInDb(
  db: DatabaseSync,
  updatedOrder: Order,
  options?: { deleted?: boolean }
): Order {
  const now = new Date().toISOString();
  const isCancelledOrDeleted = updatedOrder.status === 'Cancelled' || Boolean(options?.deleted);
  const referralSettings = getReferralSettings(db);

  // 1) Refund bonus wallet if cancelled/deleted
  if (
    isCancelledOrDeleted &&
    (updatedOrder.bonusUsedAmount ?? 0) > 0 &&
    updatedOrder.customerId
  ) {
    const existingRefund = db
      .prepare(
        `SELECT id FROM bonus_transactions WHERE order_id = ? AND type = 'Order Cancellation Refund'`
      )
      .get(updatedOrder.id) as { id: string } | undefined;

    if (!existingRefund) {
      const userRow = db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(updatedOrder.customerId) as DbUserRow | undefined;
      if (userRow) {
        const refundAmt = Math.round(updatedOrder.bonusUsedAmount!);
        const nextBal = Math.max(0, Number(userRow.bonus_balance || 0) + refundAmt);
        db.prepare('UPDATE users SET bonus_balance = ? WHERE id = ?').run(nextBal, userRow.id);
        const tx: BonusTransaction = {
          id: `btx_${Date.now()}_${crypto.randomInt(100, 999)}`,
          userId: userRow.id,
          userName: userRow.name,
          type: 'Order Cancellation Refund',
          direction: 'credit',
          amount: refundAmt,
          balanceAfter: nextBal,
          orderId: updatedOrder.id,
          note: `Bonus refunded after order ${updatedOrder.id} was ${
            options?.deleted ? 'removed' : 'cancelled'
          }.`,
          createdAt: now,
        };
        db.prepare(
          `INSERT INTO bonus_transactions (id, user_id, order_id, referral_id, type, direction, amount, balance_after, data_json, created_at)
           VALUES (?, ?, ?, NULL, ?, 'credit', ?, ?, ?, ?)`
        ).run(tx.id, tx.userId, updatedOrder.id, tx.type, tx.amount, tx.balanceAfter, JSON.stringify(tx), now);
      }
    }
  }

  // 2) Handle coupon restoration on cancellation ONLY if coupon.restoreOnCancel is true
  if (isCancelledOrDeleted && updatedOrder.couponCode && updatedOrder.customerId) {
    const couponRow = db
      .prepare('SELECT data_json FROM coupons WHERE UPPER(code) = ?')
      .get(updatedOrder.couponCode.toUpperCase()) as { data_json: string } | undefined;
    if (couponRow) {
      const coupon = JSON.parse(couponRow.data_json) as Coupon;
      if (coupon.restoreOnCancel && coupon.usedOrderId === updatedOrder.id) {
        db.prepare('DELETE FROM coupon_redemptions WHERE coupon_id = ? AND order_id = ?').run(
          coupon.id,
          updatedOrder.id
        );
        const nextUsedCount = Math.max(0, coupon.usedCount - 1);
        const nextStatus =
          coupon.expiresAt && now > coupon.expiresAt ? 'EXPIRED' : 'UNUSED';
        const updatedCoupon: Coupon = {
          ...coupon,
          usedCount: nextUsedCount,
          status: nextStatus,
          usedOrderId: undefined,
          usedAt: undefined,
          updatedAt: now,
        };
        db.prepare(
          'UPDATE coupons SET status = ?, data_json = ?, updated_at = ? WHERE id = ?'
        ).run(nextStatus, JSON.stringify(updatedCoupon), now, coupon.id);
      }
    }
  }

  // 3) Sync referral record linked to this order
  const refRow = db
    .prepare('SELECT data_json FROM referrals WHERE qualifying_order_id = ?')
    .get(updatedOrder.id) as { data_json: string } | undefined;

  if (!refRow) {
    return updatedOrder;
  }

  let refRec = JSON.parse(refRow.data_json) as ReferralRecord;
  let finalOrder = updatedOrder;

  if (isCancelledOrDeleted) {
    if (refRec.status === 'Order Placed') {
      refRec = {
        ...refRec,
        status: 'Signed Up',
        qualifyingOrderId: undefined,
        qualifyingOrderAmount: undefined,
        qualifyingOrderStatus: undefined,
        updatedAt: now,
      };
      db.prepare(
        `UPDATE referrals SET status = ?, qualifying_order_id = NULL, data_json = ?, updated_at = ? WHERE id = ?`
      ).run(refRec.status, JSON.stringify(refRec), now, refRec.id);
    } else if (refRec.status === 'Reward Credited') {
      const referrer = db.prepare('SELECT * FROM users WHERE id = ?').get(refRec.referrerId) as
        | DbUserRow
        | undefined;
      if (referrer && refRec.referrerBonusAmount > 0) {
        const nextBal = Math.max(0, Number(referrer.bonus_balance || 0) - refRec.referrerBonusAmount);
        const nextEarned = Math.max(
          0,
          Number(referrer.total_bonus_earned || 0) - refRec.referrerBonusAmount
        );
        db.prepare(
          'UPDATE users SET bonus_balance = ?, total_bonus_earned = ? WHERE id = ?'
        ).run(nextBal, nextEarned, referrer.id);
        const tx: BonusTransaction = {
          id: `btx_${Date.now()}_rev1_${crypto.randomInt(100, 999)}`,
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
        };
        db.prepare(
          `INSERT INTO bonus_transactions (id, user_id, order_id, referral_id, type, direction, amount, balance_after, data_json, created_at)
           VALUES (?, ?, ?, ?, ?, 'debit', ?, ?, ?, ?)`
        ).run(tx.id, tx.userId, updatedOrder.id, refRec.id, tx.type, tx.amount, tx.balanceAfter, JSON.stringify(tx), now);
      }

      const referee = db.prepare('SELECT * FROM users WHERE id = ?').get(refRec.refereeId) as
        | DbUserRow
        | undefined;
      if (referee && refRec.refereeBonusAmount > 0) {
        const nextBal = Math.max(0, Number(referee.bonus_balance || 0) - refRec.refereeBonusAmount);
        const nextEarned = Math.max(
          0,
          Number(referee.total_bonus_earned || 0) - refRec.refereeBonusAmount
        );
        db.prepare(
          'UPDATE users SET bonus_balance = ?, total_bonus_earned = ? WHERE id = ?'
        ).run(nextBal, nextEarned, referee.id);
        const tx: BonusTransaction = {
          id: `btx_${Date.now()}_rev2_${crypto.randomInt(100, 999)}`,
          userId: referee.id,
          userName: referee.name,
          type: 'Reward Reversal',
          direction: 'debit',
          amount: refRec.refereeBonusAmount,
          balanceAfter: nextBal,
          orderId: updatedOrder.id,
          referralId: refRec.id,
          note: `Welcome referral bonus reversed (${updatedOrder.id} ${
            options?.deleted ? 'deleted' : 'cancelled'
          }).`,
          createdAt: now,
        };
        db.prepare(
          `INSERT INTO bonus_transactions (id, user_id, order_id, referral_id, type, direction, amount, balance_after, data_json, created_at)
           VALUES (?, ?, ?, ?, ?, 'debit', ?, ?, ?, ?)`
        ).run(tx.id, tx.userId, updatedOrder.id, refRec.id, tx.type, tx.amount, tx.balanceAfter, JSON.stringify(tx), now);
      }

      refRec = {
        ...refRec,
        status: 'Reversed',
        qualifyingOrderStatus: updatedOrder.status,
        reversedAt: now,
        reverseReason: options?.deleted
          ? 'Qualifying order deleted by Admin'
          : 'Qualifying order cancelled',
        updatedAt: now,
      };
      db.prepare('UPDATE referrals SET status = ?, data_json = ?, updated_at = ? WHERE id = ?').run(
        refRec.status,
        JSON.stringify(refRec),
        now,
        refRec.id
      );
    }
    return finalOrder;
  }

  // Active order update
  refRec = {
    ...refRec,
    qualifyingOrderStatus: updatedOrder.status,
    updatedAt: now,
  };

  const alreadyCredited = db
    .prepare(
      `SELECT id FROM bonus_transactions WHERE referral_id = ? AND type = 'Referral Reward' AND direction = 'credit'`
    )
    .get(refRec.id) as { id: string } | undefined;

  if (
    refRec.status === 'Order Placed' &&
    !updatedOrder.referralRewardCredited &&
    !alreadyCredited &&
    referralSettings.enabled
  ) {
    const referrer = db.prepare('SELECT * FROM users WHERE id = ?').get(refRec.referrerId) as
      | DbUserRow
      | undefined;
    const referee = db.prepare('SELECT * FROM users WHERE id = ?').get(refRec.refereeId) as
      | DbUserRow
      | undefined;

    const isFraudFree = Boolean(
      referrer &&
        referee &&
        referrer.id !== referee.id &&
        (!referrer.phone || !referee.phone || referrer.phone !== referee.phone) &&
        !referrer.referral_suspended &&
        !referee.referral_suspended
    );

    const triggerMet =
      referralSettings.qualifyingTrigger === 'Delivered'
        ? updatedOrder.status === 'Delivered'
        : updatedOrder.status !== 'Cancelled';

    const paymentMet =
      !referralSettings.requireVerifiedPaymentForReward ||
      updatedOrder.paymentStatus === 'Verified & Paid' ||
      (updatedOrder.paymentMethod === 'COD' && updatedOrder.status === 'Delivered');

    const amountMet = updatedOrder.subtotal >= referralSettings.minimumEligibleOrderAmount;

    if (isFraudFree && triggerMet && paymentMet && amountMet && referrer && referee) {
      const awardReferrer = Math.max(0, Math.round(referralSettings.referrerBonusAmount));
      const awardReferee = Math.max(0, Math.round(referralSettings.refereeBonusAmount));

      if (awardReferrer > 0) {
        const nextBal = Number(referrer.bonus_balance || 0) + awardReferrer;
        const nextEarned = Number(referrer.total_bonus_earned || 0) + awardReferrer;
        db.prepare(
          'UPDATE users SET bonus_balance = ?, total_bonus_earned = ? WHERE id = ?'
        ).run(nextBal, nextEarned, referrer.id);
        const tx: BonusTransaction = {
          id: `btx_${Date.now()}_rr_${crypto.randomInt(100, 999)}`,
          userId: referrer.id,
          userName: referrer.name,
          type: 'Referral Reward',
          direction: 'credit',
          amount: awardReferrer,
          balanceAfter: nextBal,
          orderId: updatedOrder.id,
          referralId: refRec.id,
          note: `Referral bonus earned for ${referee.name}'s qualifying order ${updatedOrder.id}.`,
          createdAt: now,
        };
        db.prepare(
          `INSERT INTO bonus_transactions (id, user_id, order_id, referral_id, type, direction, amount, balance_after, data_json, created_at)
           VALUES (?, ?, ?, ?, ?, 'credit', ?, ?, ?, ?)`
        ).run(tx.id, tx.userId, updatedOrder.id, refRec.id, tx.type, tx.amount, tx.balanceAfter, JSON.stringify(tx), now);
      }

      if (awardReferee > 0) {
        const nextBal = Number(referee.bonus_balance || 0) + awardReferee;
        const nextEarned = Number(referee.total_bonus_earned || 0) + awardReferee;
        db.prepare(
          'UPDATE users SET bonus_balance = ?, total_bonus_earned = ? WHERE id = ?'
        ).run(nextBal, nextEarned, referee.id);
        const tx: BonusTransaction = {
          id: `btx_${Date.now()}_wb_${crypto.randomInt(100, 999)}`,
          userId: referee.id,
          userName: referee.name,
          type: 'Welcome Referral Bonus',
          direction: 'credit',
          amount: awardReferee,
          balanceAfter: nextBal,
          orderId: updatedOrder.id,
          referralId: refRec.id,
          note: `Welcome referral bonus unlocked after first qualifying order ${updatedOrder.id}.`,
          createdAt: now,
        };
        db.prepare(
          `INSERT INTO bonus_transactions (id, user_id, order_id, referral_id, type, direction, amount, balance_after, data_json, created_at)
           VALUES (?, ?, ?, ?, ?, 'credit', ?, ?, ?, ?)`
        ).run(tx.id, tx.userId, updatedOrder.id, refRec.id, tx.type, tx.amount, tx.balanceAfter, JSON.stringify(tx), now);
      }

      refRec = {
        ...refRec,
        status: 'Reward Credited',
        referrerBonusAmount: awardReferrer,
        refereeBonusAmount: awardReferee,
        creditedAt: now,
        updatedAt: now,
      };
      finalOrder = { ...updatedOrder, referralRewardCredited: true, updatedAt: now };
      db.prepare('UPDATE orders SET data_json = ?, updated_at = ? WHERE id = ?').run(
        JSON.stringify(finalOrder),
        now,
        finalOrder.id
      );
    }
  }

  db.prepare('UPDATE referrals SET status = ?, data_json = ?, updated_at = ? WHERE id = ?').run(
    refRec.status,
    JSON.stringify(refRec),
    now,
    refRec.id
  );

  return finalOrder;
}

export function pickWeightedSlice(slices: LuckyWheelSlice[]): LuckyWheelSlice | null {
  const enabled = slices.filter((s) => s.enabled && s.probabilityWeight > 0);
  if (enabled.length === 0) return null;
  const totalWeight = enabled.reduce((sum, s) => sum + Math.round(s.probabilityWeight), 0);
  if (totalWeight <= 0) return enabled[0];
  let roll = crypto.randomInt(0, totalWeight);
  for (const slice of enabled) {
    roll -= Math.round(slice.probabilityWeight);
    if (roll < 0) return slice;
  }
  return enabled[enabled.length - 1];
}

export function validateUpiForDb(
  db: DatabaseSync,
  rawUtr: string,
  currentOrderId?: string
): { valid: boolean; normalized: string; reason?: string } {
  const orders = listOrders(db);
  const cards = listMemberCards(db);
  return validateUpiTransaction(rawUtr, [...orders, ...cards], currentOrderId);
}

export function getPublicUsersForAdmin(db: DatabaseSync) {
  const rows = db
    .prepare(`SELECT * FROM users WHERE role = 'customer' ORDER BY created_at DESC`)
    .all() as unknown as DbUserRow[];
  return rows.map(dbUserToPublic);
}

export interface CheckoutSnapshot {
  address: ShippingAddress;
  items: CartItem[];
  paymentMethod: PaymentMethod;
  subMethod?: string;
  memberCardId?: string;
  couponCode?: string;
  bonusAmountToUse?: number;
  checkoutIntentId?: string;
}

export interface CreateOrderAtomicallyParams {
  user: DbUserRow;
  address: ShippingAddress;
  items: CartItem[];
  paymentMethod: PaymentMethod;
  paymentSubMethod?: string;
  paymentGateway?: PaymentGatewayProvider | 'manual_upi' | 'cod';
  paymentStatus: PaymentStatus;
  paymentTransactionId?: string;
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  paymentReceiptNumber?: string;
  paidAt?: string;
  upiTransactionId?: string;
  memberCardId?: string;
  couponCode?: string;
  bonusAmountToUse?: number;
  checkoutIntentId?: string;
}

export function createOrderAtomically(
  db: DatabaseSync,
  params: CreateOrderAtomicallyParams
): Order {
  const {
    user,
    address,
    items,
    paymentMethod,
    paymentSubMethod,
    paymentGateway,
    paymentStatus,
    paymentTransactionId,
    gatewayOrderId,
    gatewayPaymentId,
    paymentReceiptNumber,
    paidAt,
    upiTransactionId,
    memberCardId,
    couponCode,
    bonusAmountToUse,
    checkoutIntentId,
  } = params;

  if (checkoutIntentId) {
    const existingOrderRow = db
      .prepare('SELECT data_json FROM orders WHERE checkout_intent_id = ? LIMIT 1')
      .get(checkoutIntentId) as { data_json: string } | undefined;
    if (existingOrderRow) {
      return JSON.parse(existingOrderRow.data_json) as Order;
    }
  }

  const evalRes = evaluateOrderPricing(db, {
    user,
    items,
    paymentMethod,
    memberCardId,
    couponCode,
    bonusAmountToUse,
  });
  if (!evalRes.ok) {
    throw new Error(evalRes.error);
  }

  const { summary } = evalRes;
  const now = new Date().toISOString();
  const orderId = `NIMO-2026-${crypto.randomInt(1000, 9999)}`;
  const trackingNumber = generateNextTrackingNumber(db);
  const estimatedDeliveryDate = generateEstimatedDeliveryIso(2);

  for (const item of summary.verifiedItems) {
    const prod = getProductById(db, item.productId);
    if (!prod || prod.stock < item.quantity) {
      throw new Error(`Insufficient stock for ${item.name}.`);
    }
    const nextProd: Product = { ...prod, stock: prod.stock - item.quantity };
    db.prepare('UPDATE products SET data_json = ? WHERE id = ?').run(
      JSON.stringify(nextProd),
      prod.id
    );
  }

  if (summary.appliedCoupon) {
    const c = summary.appliedCoupon;
    db.prepare(
      `INSERT INTO coupon_redemptions (id, coupon_id, user_id, order_id, redeemed_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      `cred_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      c.id,
      user.id,
      orderId,
      now
    );

    const nextUsed = c.usedCount + 1;
    const nextStatus: CouponStatus = nextUsed >= c.usageLimit ? 'USED' : 'UNUSED';
    const updatedCoupon: Coupon = {
      ...c,
      usedCount: nextUsed,
      status: nextStatus,
      usedOrderId: orderId,
      usedAt: now,
      updatedAt: now,
    };
    db.prepare('UPDATE coupons SET status = ?, data_json = ?, updated_at = ? WHERE id = ?').run(
      nextStatus,
      JSON.stringify(updatedCoupon),
      now,
      c.id
    );

    if (c.source === 'lucky_wheel') {
      db.prepare('UPDATE wheel_spins SET redeemed = 1 WHERE coupon_code = ?').run(c.code);
    }
  }

  if (summary.appliedOffer) {
    const nextOffer: Offer = {
      ...summary.appliedOffer,
      redeemedCount: (summary.appliedOffer.redeemedCount || 0) + 1,
      updatedAt: now,
    };
    db.prepare('UPDATE offers SET data_json = ?, updated_at = ? WHERE id = ?').run(
      JSON.stringify(nextOffer),
      now,
      nextOffer.id
    );
  }

  if (summary.bonusUsedAmount > 0) {
    const nextBal = Math.max(0, Number(user.bonus_balance || 0) - summary.bonusUsedAmount);
    db.prepare('UPDATE users SET bonus_balance = ? WHERE id = ?').run(nextBal, user.id);
    const tx: BonusTransaction = {
      id: `btx_${Date.now()}_use_${crypto.randomInt(100, 999)}`,
      userId: user.id,
      userName: user.name,
      type: 'Checkout Redemption',
      direction: 'debit',
      amount: summary.bonusUsedAmount,
      balanceAfter: nextBal,
      orderId,
      note: `Redeemed Bonus Wallet towards order ${orderId}.`,
      createdAt: now,
    };
    db.prepare(
      `INSERT INTO bonus_transactions (id, user_id, order_id, referral_id, type, direction, amount, balance_after, data_json, created_at)
       VALUES (?, ?, ?, NULL, ?, 'debit', ?, ?, ?, ?)`
    ).run(
      tx.id,
      tx.userId,
      orderId,
      tx.type,
      tx.amount,
      tx.balanceAfter,
      JSON.stringify(tx),
      now
    );
  }

  const cleanAddress: ShippingAddress = {
    fullName: address.fullName.trim(),
    mobile: normalizeIndianMobile(address.mobile),
    addressLine: address.addressLine.trim(),
    state: 'Assam',
    district: address.district.trim(),
    pinCode: address.pinCode.trim(),
  };
  db.prepare('UPDATE users SET saved_address_json = ? WHERE id = ?').run(
    JSON.stringify(cleanAddress),
    user.id
  );

  let newOrder: Order = {
    id: orderId,
    customerId: user.id,
    customerEmail: user.phone ? `+91 ${user.phone}` : user.email,
    items: summary.verifiedItems,
    subtotal: summary.subtotal,
    memberCardId: summary.appliedCard?.memberId,
    memberCardDiscountAmount: summary.memberCardDiscountAmount || undefined,
    couponCode: summary.appliedCoupon?.code,
    couponDiscountAmount: summary.couponDiscountAmount || undefined,
    offerTitle: summary.appliedOffer?.name,
    offerDiscountAmount: summary.offerDiscountAmount || undefined,
    bonusUsedAmount: summary.bonusUsedAmount || undefined,
    discountAmount: summary.upiDiscountAmount || undefined,
    shippingFee: summary.shippingFee,
    total: summary.total,
    address: cleanAddress,
    paymentMethod,
    paymentSubMethod,
    paymentGateway,
    paymentStatus,
    paymentTransactionId,
    gatewayOrderId,
    gatewayPaymentId,
    paymentReceiptNumber,
    paidAt,
    refundStatus: 'none',
    upiTransactionId,
    trackingCourier: 'NIMO Express',
    trackingNumber,
    estimatedDeliveryDate,
    status: 'Confirmed',
    createdAt: now,
    updatedAt: now,
  };

  const refRow = db
    .prepare('SELECT data_json FROM referrals WHERE referee_id = ?')
    .get(user.id) as { data_json: string } | undefined;
  if (refRow) {
    const refRec = JSON.parse(refRow.data_json) as ReferralRecord;
    const refSettings = getReferralSettings(db);
    if (
      refRec.status === 'Signed Up' &&
      !refRec.qualifyingOrderId &&
      newOrder.subtotal >= refSettings.minimumEligibleOrderAmount
    ) {
      const updatedRef: ReferralRecord = {
        ...refRec,
        status: 'Order Placed',
        qualifyingOrderId: newOrder.id,
        qualifyingOrderAmount: newOrder.subtotal,
        qualifyingOrderStatus: newOrder.status,
        updatedAt: now,
      };
      db.prepare(
        'UPDATE referrals SET status = ?, qualifying_order_id = ?, data_json = ?, updated_at = ? WHERE id = ?'
      ).run(
        updatedRef.status,
        newOrder.id,
        JSON.stringify(updatedRef),
        now,
        updatedRef.id
      );
      newOrder.referralRecordId = updatedRef.id;
    }
  }

  db.prepare(
    `INSERT INTO orders (id, customer_id, tracking_number, status, payment_status, upi_transaction_id, assigned_delivery_boy_id, checkout_intent_id, data_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)`
  ).run(
    newOrder.id,
    newOrder.customerId,
    newOrder.trackingNumber || null,
    newOrder.status,
    newOrder.paymentStatus,
    newOrder.upiTransactionId || null,
    checkoutIntentId || null,
    JSON.stringify(newOrder),
    now,
    now
  );

  newOrder = syncOrderLifecycleInDb(db, newOrder);
  return newOrder;
}

export function finalizeCapturedPaymentTransaction(
  db: DatabaseSync,
  params: {
    transactionId: string;
    gatewayPaymentId: string;
    gatewayOrderId?: string;
    upiVpa?: string;
    subMethod?: string;
    gatewayPayload?: unknown;
  }
): {
  order: Order;
  transaction: PaymentTransaction;
  alreadyFinalized: boolean;
} {
  return runTransaction(db, () => {
    const txRow = db
      .prepare('SELECT * FROM payment_transactions WHERE id = ?')
      .get(params.transactionId) as DbPaymentTransactionRow | undefined;
    if (!txRow) {
      throw new Error('Payment transaction record was not found.');
    }

    const now = new Date().toISOString();

    if (txRow.order_id) {
      const existingOrderRow = db
        .prepare('SELECT data_json FROM orders WHERE id = ?')
        .get(txRow.order_id) as { data_json: string } | undefined;
      if (existingOrderRow) {
        if (txRow.status !== 'captured' && txRow.status !== 'refunded' && txRow.status !== 'partially_refunded') {
          db.prepare(
            `UPDATE payment_transactions
             SET status = 'captured',
                 gateway_payment_id = COALESCE(gateway_payment_id, ?),
                 gateway_order_id = COALESCE(gateway_order_id, ?),
                 upi_vpa = COALESCE(upi_vpa, ?),
                 failure_reason = NULL,
                 updated_at = ?
             WHERE id = ?`
          ).run(
            params.gatewayPaymentId,
            params.gatewayOrderId || null,
            params.upiVpa || null,
            now,
            txRow.id
          );
        }
        const refreshedTx = db
          .prepare('SELECT * FROM payment_transactions WHERE id = ?')
          .get(txRow.id) as unknown as DbPaymentTransactionRow;
        return {
          order: JSON.parse(existingOrderRow.data_json) as Order,
          transaction: mapPaymentTransactionRow(refreshedTx),
          alreadyFinalized: true,
        };
      }
    }

    const freshUser = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(txRow.customer_id) as unknown as DbUserRow | undefined;
    if (!freshUser) {
      throw new Error('Customer account for this payment no longer exists.');
    }

    const snapshot = JSON.parse(txRow.checkout_snapshot_json) as CheckoutSnapshot;
    const receiptNumber =
      txRow.receipt_number ||
      `RCPT-${Date.now().toString(36).toUpperCase()}-${crypto.randomInt(100, 999)}`;

    const createdOrder = createOrderAtomically(db, {
      user: freshUser,
      address: snapshot.address,
      items: snapshot.items,
      paymentMethod: snapshot.paymentMethod,
      paymentSubMethod: params.subMethod || snapshot.subMethod || txRow.sub_method || undefined,
      paymentGateway: txRow.gateway,
      paymentStatus: 'Verified & Paid',
      paymentTransactionId: txRow.id,
      gatewayOrderId: params.gatewayOrderId || txRow.gateway_order_id || undefined,
      gatewayPaymentId: params.gatewayPaymentId,
      paymentReceiptNumber: receiptNumber,
      paidAt: now,
      upiTransactionId: params.upiVpa || params.gatewayPaymentId,
      memberCardId: snapshot.memberCardId,
      couponCode: snapshot.couponCode,
      bonusAmountToUse: snapshot.bonusAmountToUse,
      checkoutIntentId: txRow.checkout_intent_id,
    });

    db.prepare(
      `UPDATE payment_transactions
       SET order_id = ?,
           gateway_order_id = COALESCE(?, gateway_order_id),
           gateway_payment_id = ?,
           sub_method = COALESCE(?, sub_method),
           upi_vpa = COALESCE(?, upi_vpa),
           status = 'captured',
           failure_reason = NULL,
           receipt_number = ?,
           gateway_response_json = ?,
           updated_at = ?
       WHERE id = ?`
    ).run(
      createdOrder.id,
      params.gatewayOrderId || null,
      params.gatewayPaymentId,
      params.subMethod || null,
      params.upiVpa || null,
      receiptNumber,
      params.gatewayPayload ? JSON.stringify(params.gatewayPayload) : txRow.gateway_response_json,
      now,
      txRow.id
    );

    const updatedTxRow = db
      .prepare('SELECT * FROM payment_transactions WHERE id = ?')
      .get(txRow.id) as unknown as DbPaymentTransactionRow;

    return {
      order: createdOrder,
      transaction: mapPaymentTransactionRow(updatedTxRow),
      alreadyFinalized: false,
    };
  });
}
