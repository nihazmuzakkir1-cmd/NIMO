import {
  Calendar,
  Check,
  Copy,
  Download,
  FileText,
  Lock,
  MessageCircle,
  Package,
  Phone,
  Search,
  ShieldCheck,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useStore } from '../context/StoreContext';
import { Order, OrderStatus } from '../types/store';
import {
  formatDateIN,
  formatINR,
  formatWhatsAppHref,
  isSafeExternalUrl,
} from '../utils/format';
import { downloadOrderReceipt } from '../utils/receipt';
import { VideoPlayerPanel } from './VideoPlayerPanel';

interface OrdersViewProps {
  onStartShopping: () => void;
  onOpenLogin: () => void;
}

const TRACKING_STEPS: OrderStatus[] = [
  'Confirmed',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

const CANCEL_REASONS = [
  'Ordered by mistake',
  'Need to change size or color',
  'Wrong delivery address / PIN',
  'Want to switch payment method',
  'Delivery taking too long',
];

function OrderProgressTracker({
  order,
  onCopyTracking,
  copiedTracking,
}: {
  order: Order;
  onCopyTracking: (code: string) => void;
  copiedTracking: boolean;
}) {
  if (order.status === 'Cancelled') {
    return (
      <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 space-y-1">
        <p className="font-semibold">
          Order Cancelled {order.cancelledAt ? `on ${formatDateIN(order.cancelledAt)}` : ''}
        </p>
        {order.cancelReason && <p>Reason: {order.cancelReason}</p>}
      </div>
    );
  }

  const currentIdx = Math.max(0, TRACKING_STEPS.indexOf(order.status));

  return (
    <div className="p-3.5 sm:p-4 rounded-xl bg-stone-50 border border-zinc-200 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-950">
          <Truck className="w-3.5 h-3.5 text-[#2874F0]" />
          <span>Nimo Order Tracker</span>
        </span>
        <span className="text-[11px] text-zinc-500">
          Updated {formatDateIN(order.updatedAt)}
        </span>
      </div>

      {/* 5-step progress track */}
      <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
        {TRACKING_STEPS.map((step, idx) => {
          const completed = idx <= currentIdx;
          const isCurrent = idx === currentIdx;
          return (
            <div key={step} className="flex flex-col items-start gap-1.5">
              <div className="w-full flex items-center gap-1">
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                    completed
                      ? 'bg-[#2874F0] text-white'
                      : 'bg-white border border-zinc-300 text-zinc-400'
                  }`}
                >
                  {completed ? <Check className="w-3 h-3" /> : idx + 1}
                </span>
                {idx < TRACKING_STEPS.length - 1 && (
                  <span
                    className={`h-0.5 flex-1 rounded ${
                      idx < currentIdx ? 'bg-[#2874F0]' : 'bg-zinc-200'
                    }`}
                  />
                )}
              </div>
              <span
                className={`text-[10px] sm:text-[11px] leading-tight ${
                  isCurrent
                    ? 'font-semibold text-zinc-950'
                    : completed
                      ? 'font-medium text-zinc-700'
                      : 'text-zinc-400'
                }`}
              >
                {step}
              </span>
            </div>
          );
        })}
      </div>

      {/* NIMO Tracking Number, Estimated Delivery & Delivery Partner Contact */}
      <div className="pt-2.5 border-t border-zinc-200 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-zinc-700">
        {order.trackingNumber && (
          <div className="flex items-center justify-between gap-2 bg-white border border-zinc-200 rounded-lg px-3 py-2">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
                NIMO Tracking Number
              </p>
              <p className="font-mono font-bold text-zinc-950 truncate">
                {order.trackingNumber}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onCopyTracking(order.trackingNumber!)}
              className="px-2 py-1 rounded border border-zinc-200 text-[11px] font-medium text-zinc-700 hover:border-zinc-950 cursor-pointer shrink-0"
            >
              {copiedTracking ? 'Copied' : 'Copy'}
            </button>
          </div>
        )}

        {order.estimatedDeliveryDate && (
          <div className="bg-white border border-zinc-200 rounded-lg px-3 py-2 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#2874F0] shrink-0" />
            <div>
              <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
                Estimated Delivery Date
              </p>
              <p className="font-semibold text-zinc-950">
                {formatDateIN(order.estimatedDeliveryDate)}
              </p>
            </div>
          </div>
        )}

        {order.assignedDeliveryBoyName ? (
          <div className="sm:col-span-2 bg-[#EFF6FF] border border-blue-200 rounded-lg px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#1D4ED8] font-semibold">
                Assigned Delivery Partner
              </p>
              <p className="font-semibold text-slate-950">
                {order.assignedDeliveryBoyName}{' '}
                {order.assignedDeliveryBoyCode && (
                  <span className="font-mono text-xs text-slate-600">
                    ({order.assignedDeliveryBoyCode})
                  </span>
                )}
              </p>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Current Delivery Status:{' '}
                <strong className="text-slate-950">
                  {order.deliveryStatus || order.status}
                </strong>
              </p>
            </div>

            {order.assignedDeliveryBoyPhone && (
              <a
                href={`tel:+91${order.assignedDeliveryBoyPhone}`}
                className="min-h-[36px] px-3 rounded-lg bg-[#2874F0] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#1E5FCC]"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Call +91 {order.assignedDeliveryBoyPhone}</span>
              </a>
            )}
          </div>
        ) : (
          <div className="sm:col-span-2 bg-white border border-zinc-200 rounded-lg px-3 py-2 text-[11px] text-zinc-600">
            Delivery Partner: <strong className="text-zinc-900">Assigning soon</strong> · Status:{' '}
            <strong className="text-zinc-900">{order.status}</strong>
          </div>
        )}
      </div>
    </div>
  );
}

export function OrdersView({ onStartShopping, onOpenLogin }: OrdersViewProps) {
  const { currentUser, customerOrders, paymentTransactions, storeSettings, cancelCustomerOrder } =
    useStore();
  const [lookupInput, setLookupInput] = useState('');
  const [lookupResult, setLookupResult] = useState<Order | null | undefined>(undefined);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState(CANCEL_REASONS[0]);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelMessage, setCancelMessage] = useState<{
    orderId: string;
    ok: boolean;
    text: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedTrackingId, setCopiedTrackingId] = useState<string | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);

  const visibleOrders = useMemo(() => customerOrders, [customerOrders]);

  if (!currentUser || currentUser.role !== 'customer') {
    return (
      <div className="max-w-lg mx-auto px-4 py-14 text-center">
        <div className="border border-zinc-200 rounded-2xl bg-white p-7 space-y-4">
          <div className="w-12 h-12 rounded-full bg-[#EFF6FF] text-[#2874F0] flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-bold text-zinc-950">
            Sign In to View Your Orders
          </h1>
          <p className="text-sm text-zinc-600">
            Order history and NIMO tracking details are protected and strictly isolated per customer account. Sign in with your Gmail or mobile account to view your orders.
          </p>
          <button
            type="button"
            onClick={onOpenLogin}
            className="min-h-[46px] px-6 rounded-xl bg-[#2874F0] text-white text-sm font-semibold hover:bg-[#1E5FCC] cursor-pointer"
          >
            Sign In / Register
          </button>
        </div>
      </div>
    );
  }

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = lookupInput.trim().toUpperCase();
    if (!clean) {
      setLookupResult(undefined);
      return;
    }
    const found = visibleOrders.find(
      (o) =>
        o.id.toUpperCase() === clean ||
        (o.upiTransactionId && o.upiTransactionId.toUpperCase() === clean) ||
        (o.gatewayPaymentId && o.gatewayPaymentId.toUpperCase() === clean) ||
        (o.paymentReceiptNumber && o.paymentReceiptNumber.toUpperCase() === clean) ||
        (o.trackingNumber && o.trackingNumber.toUpperCase() === clean)
    );
    setLookupResult(found || null);
  };

  const canCustomerCancel = (order: Order) => {
    return ['Confirmed', 'Packed'].includes(order.status);
  };

  const renderOrderCard = (order: Order) => {
    const isConfirmingCancel = cancellingOrderId === order.id;
    const whatsappHref = formatWhatsAppHref(
      storeSettings.whatsappNumber,
      `Hi Nimo Support, I need help with Order ${order.id} (Tracking: ${order.trackingNumber || 'N/A'}, Status: ${order.status}).`
    );

    return (
      <article
        key={order.id}
        className="border border-zinc-200 rounded-2xl bg-white p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-100 pb-3.5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-mono text-sm font-bold text-zinc-950">{order.id}</p>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(order.id);
                    setCopiedId(order.id);
                    setTimeout(() => setCopiedId(null), 1800);
                  } catch {
                    // Ignore
                  }
                }}
                aria-label={`Copy Order ID ${order.id}`}
                className="min-h-[28px] px-2 rounded border border-zinc-200 bg-stone-50 text-[11px] font-medium text-zinc-700 inline-flex items-center gap-1 hover:border-zinc-950 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                <span>{copiedId === order.id ? 'Copied' : 'Copy ID'}</span>
              </button>
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              Placed {formatDateIN(order.createdAt)} · {order.paymentSubMethod || order.paymentMethod} ({order.paymentStatus})
            </p>
            {order.upiTransactionId && (
              <p className="text-xs font-mono text-zinc-700 mt-0.5">
                UTR: {order.upiTransactionId}
              </p>
            )}
            {order.gatewayPaymentId && (
              <p className="text-xs font-mono text-zinc-700 mt-0.5">
                Payment ID: {order.gatewayPaymentId}
                {order.paymentReceiptNumber ? ` · Receipt: ${order.paymentReceiptNumber}` : ''}
              </p>
            )}
          </div>
          <span
            className={`text-xs font-semibold uppercase tracking-wider px-2.5 py-1 rounded-md border ${
              order.status === 'Cancelled'
                ? 'bg-red-50 text-red-800 border-red-200'
                : order.status === 'Delivered'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-stone-100 text-zinc-900 border-zinc-200'
            }`}
          >
            {order.status}
          </span>
        </div>

        {/* Live 5-step Order Tracker */}
        <OrderProgressTracker
          order={order}
          copiedTracking={copiedTrackingId === order.id}
          onCopyTracking={async (code) => {
            try {
              await navigator.clipboard.writeText(code);
              setCopiedTrackingId(order.id);
              setTimeout(() => setCopiedTrackingId(null), 1800);
            } catch {
              // Ignore
            }
          }}
        />

        {/* Order Video */}
        {(order.uploadedVideoName || isSafeExternalUrl(order.videoUrl || '')) && (
          <div className="p-3.5 sm:p-4 rounded-xl bg-stone-50 border border-zinc-200 space-y-2.5">
            <p className="text-xs font-semibold text-zinc-950">Order Packing Clip</p>
            <VideoPlayerPanel
              storageKey={`order_${order.id}`}
              uploadedVideoName={order.uploadedVideoName}
              videoUrl={order.videoUrl}
              title={`Order ${order.id} Video`}
              compact
            />
          </div>
        )}

        {/* Online Gateway Payment / Refund Status Banner */}
        {order.paymentMethod !== 'COD' &&
          order.paymentGateway !== 'manual_upi' &&
          (order.gatewayPaymentId || order.paymentGateway === 'razorpay' || order.paymentGateway === 'cashfree') && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                order.paymentStatus === 'Refunded' || order.paymentStatus === 'Partially Refunded'
                  ? 'bg-amber-50 border-amber-200 text-amber-950'
                  : order.paymentStatus === 'Failed' || order.paymentStatus === 'Payment Not Received'
                    ? 'bg-red-50 border-red-200 text-red-950'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-950'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  {order.paymentSubMethod || order.paymentMethod} ({order.paymentGateway || 'Online Gateway'}) · {order.paymentStatus}
                </p>
                {order.gatewayPaymentId && (
                  <p className="mt-0.5 opacity-90 font-mono">
                    Gateway Ref: {order.gatewayPaymentId}
                  </p>
                )}
                {(order.refundAmount ?? 0) > 0 && (
                  <p className="mt-0.5 font-medium">
                    Refund Processed: {formatINR(order.refundAmount!)} ({order.refundStatus || 'processed'}
                    {order.refundId ? ` · ${order.refundId}` : ''})
                  </p>
                )}
              </div>
            </div>
          )}

        {/* Transaction Verification Status Banner for Manual UPI */}
        {order.paymentMethod === 'UPI' &&
          (order.paymentGateway === 'manual_upi' || (!order.paymentGateway && order.upiTransactionId)) && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
              order.paymentStatus === 'Verified & Paid'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : order.paymentStatus === 'Payment Not Received'
                  ? 'bg-red-50 border-red-200 text-red-950'
                  : 'bg-amber-50 border-amber-200 text-amber-950'
            }`}
          >
            {order.paymentStatus === 'Verified & Paid' ? (
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            ) : order.paymentStatus === 'Payment Not Received' ? (
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <Package className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <div>
              <p className="font-semibold">
                Transaction Check: {order.paymentStatus}
              </p>
              <p className="mt-0.5 opacity-90">
                {order.paymentStatus === 'Verified & Paid'
                  ? `UTR ${order.upiTransactionId} verified by Nimo store team.`
                  : order.paymentStatus === 'Payment Not Received'
                    ? `UTR ${order.upiTransactionId} could not be matched. Please message WhatsApp support or cancel and reorder.`
                    : `Checking UTR ${order.upiTransactionId} against merchant settlement.`}
              </p>
            </div>
          </div>
        )}

        <div className="space-y-2">
          {order.items.map((item) => (
            <div key={item.id} className="flex justify-between text-sm gap-3">
              <span className="text-zinc-700">
                {item.quantity} × {item.name} ({item.size}, {item.colorName})
              </span>
              <span className="font-medium text-zinc-950 tabular-nums shrink-0">
                {formatINR(item.price * item.quantity)}
              </span>
            </div>
          ))}
          {(order.memberCardDiscountAmount ?? 0) > 0 && (
            <div className="flex justify-between text-xs text-emerald-700 pt-1">
              <span>Member Card Offer ({order.memberCardId})</span>
              <span className="font-medium tabular-nums">
                -{formatINR(order.memberCardDiscountAmount!)}
              </span>
            </div>
          )}
          {(order.couponDiscountAmount ?? 0) > 0 && (
            <div className="flex justify-between text-xs text-emerald-700 pt-1">
              <span>Coupon ({order.couponCode})</span>
              <span className="font-medium tabular-nums">
                -{formatINR(order.couponDiscountAmount!)}
              </span>
            </div>
          )}
          {(order.offerDiscountAmount ?? 0) > 0 && (
            <div className="flex justify-between text-xs text-emerald-700 pt-1">
              <span>Offer ({order.offerTitle || 'Special Offer'})</span>
              <span className="font-medium tabular-nums">
                -{formatINR(order.offerDiscountAmount!)}
              </span>
            </div>
          )}
          {(order.discountAmount ?? 0) > 0 && (
            <div className="flex justify-between text-xs text-emerald-700 pt-1">
              <span>UPI Discount (3%)</span>
              <span className="font-medium tabular-nums">
                -{formatINR(order.discountAmount!)}
              </span>
            </div>
          )}
          {(order.bonusUsedAmount ?? 0) > 0 && (
            <div className="flex justify-between text-xs text-blue-700 pt-1">
              <span>Bonus Wallet Used</span>
              <span className="font-medium tabular-nums">
                -{formatINR(order.bonusUsedAmount!)}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-100 text-xs text-zinc-600">
          <span>
            Deliver to {order.address.district}, {order.address.state} ({order.address.pinCode})
          </span>
          <span className="text-sm font-bold text-zinc-950 tabular-nums">
            Total {formatINR(order.total)}
          </span>
        </div>

        {cancelMessage && cancelMessage.orderId === order.id && (
          <p
            className={`text-xs p-3 rounded-lg border ${
              cancelMessage.ok
                ? 'bg-stone-50 border-zinc-200 text-zinc-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {cancelMessage.text}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => setReceiptOrder(order)}
            className="min-h-[40px] px-3.5 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-900 inline-flex items-center gap-1.5 hover:border-zinc-950 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Receipt</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const matchedTx = paymentTransactions.find(
                (t) => t.id === order.paymentTransactionId || t.orderId === order.id
              );
              downloadOrderReceipt(order, storeSettings, matchedTx);
            }}
            className="min-h-[40px] px-3.5 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-900 inline-flex items-center gap-1.5 hover:border-zinc-950 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Receipt</span>
          </button>

          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-3.5 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-900 inline-flex items-center gap-1.5 hover:border-zinc-950"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>WhatsApp Help (Message Only)</span>
          </a>

          {canCustomerCancel(order) && !isConfirmingCancel && (
            <button
              type="button"
              onClick={() => {
                setCancellingOrderId(order.id);
                setCancelMessage(null);
              }}
              className="min-h-[40px] px-4 rounded-lg border border-zinc-300 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
            >
              Cancel Order
            </button>
          )}
        </div>

        {canCustomerCancel(order) && isConfirmingCancel && (
          <div className="p-4 rounded-xl bg-stone-50 border border-zinc-200 space-y-3">
            <p className="text-xs font-semibold text-zinc-950">
              Cancel order {order.id}? Item stock will be released immediately.
            </p>
            <select
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="w-full min-h-[40px] px-3 py-1.5 text-xs border border-zinc-300 rounded-lg bg-white"
            >
              {CANCEL_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={cancelBusy}
                onClick={async () => {
                  setCancelBusy(true);
                  try {
                    const res = await cancelCustomerOrder(order.id, cancelReason);
                    setCancellingOrderId(null);
                    setCancelMessage({
                      orderId: order.id,
                      ok: res.ok,
                      text: res.ok
                        ? 'Order cancelled successfully.'
                        : res.error || 'Could not cancel order.',
                    });
                  } finally {
                    setCancelBusy(false);
                  }
                }}
                className="min-h-[40px] px-4 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50 cursor-pointer"
              >
                {cancelBusy ? 'Cancelling...' : 'Confirm Cancel'}
              </button>
              <button
                type="button"
                onClick={() => setCancellingOrderId(null)}
                className="min-h-[40px] px-4 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-800 cursor-pointer"
              >
                Keep Order
              </button>
            </div>
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950">
            My Orders &amp; NIMO Tracking
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 mt-1">
            Signed in as <strong>{currentUser.name}</strong> (
            {currentUser.phone ? `+91 ${currentUser.phone}` : currentUser.email}) · Showing only your orders.
          </p>
        </div>

        <form onSubmit={handleLookup} className="flex gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={lookupInput}
              onChange={(e) => setLookupInput(e.target.value)}
              placeholder="Order ID, NIMO Tracking, or UTR..."
              className="w-full min-h-[44px] pl-9 pr-3 py-2 text-xs sm:text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
            />
          </div>
          <button
            type="submit"
            className="min-h-[44px] px-4 rounded-lg bg-[#2874F0] text-white text-xs sm:text-sm font-medium hover:bg-[#1E5FCC] cursor-pointer"
          >
            Track
          </button>
        </form>
      </div>

      {visibleOrders.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-zinc-500">Quick Track:</span>
          {visibleOrders.slice(0, 5).map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => {
                setLookupInput(o.trackingNumber || o.id);
                setLookupResult(o);
              }}
              className="min-h-[34px] px-2.5 py-1 rounded-lg border border-zinc-200 bg-stone-50 font-mono font-medium text-zinc-900 hover:border-[#2874F0] cursor-pointer"
            >
              {o.trackingNumber || o.id}
            </button>
          ))}
        </div>
      )}

      {lookupResult === null && (
        <div className="p-4 rounded-xl border border-zinc-200 bg-stone-50 text-sm text-zinc-700">
          No order found in your account matching{' '}
          <span className="font-mono font-semibold">{lookupInput}</span>.
        </div>
      )}

      {lookupResult && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Live Tracking Result
            </p>
            <button
              type="button"
              onClick={() => {
                setLookupInput('');
                setLookupResult(undefined);
              }}
              className="text-xs underline text-zinc-600 cursor-pointer"
            >
              Clear
            </button>
          </div>
          {renderOrderCard(lookupResult)}
        </div>
      )}

      {visibleOrders.length === 0 ? (
        <div className="border border-zinc-200 rounded-2xl bg-stone-50 px-6 py-14 text-center">
          <Package className="w-10 h-10 text-zinc-400 mx-auto" strokeWidth={1.5} />
          <h2 className="mt-4 font-display text-xl font-bold text-zinc-950">
            No orders placed on this account yet
          </h2>
          <p className="mt-1.5 text-sm text-zinc-500 max-w-sm mx-auto">
            Once you place an order, your NIMO tracking number, delivery partner contact, and live status appear here.
          </p>
          <button
            type="button"
            onClick={onStartShopping}
            className="mt-6 min-h-[44px] px-6 py-2.5 rounded-xl bg-[#2874F0] text-white text-sm font-semibold hover:bg-[#1E5FCC] transition-colors cursor-pointer"
          >
            Start Shopping
          </button>
        </div>
      ) : (
        <div className="space-y-4">{visibleOrders.map(renderOrderCard)}</div>
      )}

      {receiptOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 p-4 flex items-center justify-center">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-4 border border-zinc-200 shadow-xl">
            <div className="flex items-start justify-between gap-2 border-b border-zinc-100 pb-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  NIMO Fashion · Payment Receipt
                </p>
                <p className="font-mono text-sm font-bold text-zinc-950 mt-0.5">
                  {receiptOrder.paymentReceiptNumber || receiptOrder.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReceiptOrder(null)}
                aria-label="Close receipt modal"
                className="p-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:text-zinc-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs bg-stone-50 border border-zinc-200 rounded-xl p-3.5">
              <div>
                <p className="text-zinc-500">Order ID</p>
                <p className="font-mono font-semibold text-zinc-950">{receiptOrder.id}</p>
              </div>
              <div>
                <p className="text-zinc-500">Payment Status</p>
                <p className="font-semibold text-zinc-950">{receiptOrder.paymentStatus}</p>
              </div>
              <div>
                <p className="text-zinc-500">Method</p>
                <p className="font-semibold text-zinc-950">
                  {receiptOrder.paymentSubMethod || receiptOrder.paymentMethod}
                </p>
              </div>
              <div>
                <p className="text-zinc-500">Payment Reference</p>
                <p className="font-mono font-semibold text-zinc-950 truncate">
                  {receiptOrder.gatewayPaymentId || receiptOrder.upiTransactionId || 'COD'}
                </p>
              </div>
            </div>

            <div className="space-y-2 text-xs border-t border-b border-zinc-100 py-3">
              {receiptOrder.items.map((item) => (
                <div key={item.id} className="flex justify-between gap-2">
                  <span className="text-zinc-700">
                    {item.quantity} × {item.name} ({item.size}, {item.colorName})
                  </span>
                  <span className="font-medium tabular-nums">
                    {formatINR(item.price * item.quantity)}
                  </span>
                </div>
              ))}
              <div className="flex justify-between pt-2 border-t border-zinc-100 font-bold text-sm text-zinc-950">
                <span>Total Amount</span>
                <span className="tabular-nums">{formatINR(receiptOrder.total)}</span>
              </div>
            </div>

            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => {
                  const matchedTx = paymentTransactions.find(
                    (t) =>
                      t.id === receiptOrder.paymentTransactionId ||
                      t.orderId === receiptOrder.id
                  );
                  downloadOrderReceipt(receiptOrder, storeSettings, matchedTx);
                }}
                className="min-h-[40px] px-4 rounded-lg bg-[#2874F0] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download HTML Receipt</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
