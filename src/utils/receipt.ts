import { Order, PaymentTransaction, StoreSettings } from '../types/store';
import { formatDateIN, formatINR } from './format';

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildOrderReceiptHtml(
  order: Order,
  storeSettings: StoreSettings,
  transaction?: PaymentTransaction
): string {
  const receiptNo =
    order.paymentReceiptNumber ||
    transaction?.receiptNumber ||
    `RCPT-${order.id.replace(/[^A-Z0-9]/gi, '').slice(-8).toUpperCase()}`;

  const paymentMethodLabel = order.paymentSubMethod
    ? `${order.paymentMethod} (${order.paymentSubMethod})`
    : order.paymentMethod;

  const gatewayLabel =
    order.paymentGateway === 'razorpay'
      ? 'Razorpay Gateway'
      : order.paymentGateway === 'cashfree'
        ? 'Cashfree Gateway'
        : order.paymentGateway === 'manual_upi'
          ? 'Manual UPI QR'
          : order.paymentMethod === 'COD'
            ? 'Cash on Delivery'
            : 'NIMO Payments';

  const paymentRef =
    order.gatewayPaymentId ||
    transaction?.gatewayPaymentId ||
    order.upiTransactionId ||
    'N/A';

  const itemsRows = order.items
    .map(
      (item) => `
        <tr>
          <td>${escapeHtml(item.name)}<div class="sub">${escapeHtml(item.size)} · ${escapeHtml(item.colorName)}</div></td>
          <td class="num">${escapeHtml(item.quantity)}</td>
          <td class="num">${escapeHtml(formatINR(item.price))}</td>
          <td class="num">${escapeHtml(formatINR(item.price * item.quantity))}</td>
        </tr>`
    )
    .join('');

  const discountRows: string[] = [];
  if ((order.memberCardDiscountAmount ?? 0) > 0) {
    discountRows.push(
      `<tr><td colspan="3">Member Card Discount (${escapeHtml(order.memberCardId || '')})</td><td class="num green">-${escapeHtml(formatINR(order.memberCardDiscountAmount!))}</td></tr>`
    );
  }
  if ((order.couponDiscountAmount ?? 0) > 0) {
    discountRows.push(
      `<tr><td colspan="3">Coupon (${escapeHtml(order.couponCode || '')})</td><td class="num green">-${escapeHtml(formatINR(order.couponDiscountAmount!))}</td></tr>`
    );
  }
  if ((order.offerDiscountAmount ?? 0) > 0) {
    discountRows.push(
      `<tr><td colspan="3">Offer (${escapeHtml(order.offerTitle || 'Special Offer')})</td><td class="num green">-${escapeHtml(formatINR(order.offerDiscountAmount!))}</td></tr>`
    );
  }
  if ((order.discountAmount ?? 0) > 0) {
    discountRows.push(
      `<tr><td colspan="3">UPI Instant Discount (3%)</td><td class="num green">-${escapeHtml(formatINR(order.discountAmount!))}</td></tr>`
    );
  }
  if ((order.bonusUsedAmount ?? 0) > 0) {
    discountRows.push(
      `<tr><td colspan="3">Bonus Wallet Redeemed</td><td class="num blue">-${escapeHtml(formatINR(order.bonusUsedAmount!))}</td></tr>`
    );
  }

  const refundRow =
    (order.refundAmount ?? 0) > 0
      ? `<div class="notice refund"><strong>Refund Issued:</strong> ${escapeHtml(formatINR(order.refundAmount!))} (${escapeHtml(order.refundStatus || 'processed')}${order.refundId ? ` · Ref: ${escapeHtml(order.refundId)}` : ''})</div>`
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>NIMO Fashion Receipt - ${escapeHtml(receiptNo)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f5f5f4; color: #18181b; margin: 0; padding: 24px; }
    .card { max-width: 720px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; padding: 28px; }
    .header { display: flex; justify-content: space-between; gap: 16px; border-bottom: 1px solid #e4e4e7; padding-bottom: 18px; flex-wrap: wrap; }
    .brand { font-size: 22px; font-weight: 800; letter-spacing: 0.04em; color: #18181b; }
    .muted { color: #71717a; font-size: 12px; margin-top: 4px; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 6px; font-size: 11px; font-weight: 700; text-transform: uppercase; background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; }
    .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin: 20px 0; }
    .box { background: #fafaf9; border: 1px solid #e4e4e7; border-radius: 10px; padding: 12px 14px; font-size: 12px; line-height: 1.55; }
    .box h3 { margin: 0 0 6px 0; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #71717a; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13px; }
    th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #71717a; border-bottom: 1px solid #e4e4e7; padding: 8px 6px; }
    td { padding: 10px 6px; border-bottom: 1px solid #f4f4f5; vertical-align: top; }
    .sub { font-size: 11px; color: #71717a; margin-top: 2px; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .green { color: #047857; font-weight: 600; }
    .blue { color: #1d4ed8; font-weight: 600; }
    .total-row td { font-size: 15px; font-weight: 800; border-top: 2px solid #18181b; border-bottom: none; padding-top: 12px; }
    .notice { margin-top: 16px; padding: 10px 14px; border-radius: 8px; font-size: 12px; }
    .notice.refund { background: #fffbeb; border: 1px solid #fde68a; color: #92400e; }
    .footer { margin-top: 24px; padding-top: 14px; border-top: 1px solid #e4e4e7; font-size: 11px; color: #71717a; text-align: center; }
    @media print { body { background: #ffffff; padding: 0; } .card { border: none; } }
    @media (max-width: 560px) { .grid { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div>
        <div class="brand">NIMO FASHION</div>
        <div class="muted">${escapeHtml(storeSettings.storeLocation)}</div>
        <div class="muted">Support: ${escapeHtml(storeSettings.supportEmail)} · WhatsApp: +91 ${escapeHtml(storeSettings.whatsappNumber)}</div>
      </div>
      <div style="text-align:right">
        <div class="badge">${escapeHtml(order.paymentStatus)}</div>
        <div class="muted" style="margin-top:8px"><strong>Receipt No:</strong> ${escapeHtml(receiptNo)}</div>
        <div class="muted"><strong>Order ID:</strong> ${escapeHtml(order.id)}</div>
        <div class="muted"><strong>Date:</strong> ${escapeHtml(formatDateIN(order.paidAt || order.createdAt))}</div>
      </div>
    </div>

    <div class="grid">
      <div class="box">
        <h3>Billed &amp; Shipped To</h3>
        <div><strong>${escapeHtml(order.address.fullName)}</strong></div>
        <div>+91 ${escapeHtml(order.address.mobile)}</div>
        <div>${escapeHtml(order.address.addressLine)}</div>
        <div>${escapeHtml(order.address.district)}, ${escapeHtml(order.address.state)} — ${escapeHtml(order.address.pinCode)}</div>
        ${order.trackingNumber ? `<div><strong>Tracking No:</strong> ${escapeHtml(order.trackingNumber)}</div>` : ''}
      </div>
      <div class="box">
        <h3>Payment Information</h3>
        <div><strong>Method:</strong> ${escapeHtml(paymentMethodLabel)}</div>
        <div><strong>Gateway:</strong> ${escapeHtml(gatewayLabel)}</div>
        <div><strong>Payment Ref / ID:</strong> ${escapeHtml(paymentRef)}</div>
        ${transaction?.upiVpa ? `<div><strong>UPI ID:</strong> ${escapeHtml(transaction.upiVpa)}</div>` : ''}
        ${order.gatewayOrderId ? `<div><strong>Gateway Order:</strong> ${escapeHtml(order.gatewayOrderId)}</div>` : ''}
        <div><strong>Order Status:</strong> ${escapeHtml(order.status)}</div>
      </div>
    </div>

    ${refundRow}

    <table>
      <thead>
        <tr>
          <th>Item Description</th>
          <th class="num">Qty</th>
          <th class="num">Price</th>
          <th class="num">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${itemsRows}
        <tr>
          <td colspan="3">Items Subtotal</td>
          <td class="num">${escapeHtml(formatINR(order.subtotal))}</td>
        </tr>
        ${discountRows.join('')}
        <tr>
          <td colspan="3">Delivery Charge</td>
          <td class="num">${escapeHtml(order.shippingFee === 0 ? 'Free' : formatINR(order.shippingFee))}</td>
        </tr>
        <tr class="total-row">
          <td colspan="3">Total Paid / Payable</td>
          <td class="num">${escapeHtml(formatINR(order.total))}</td>
        </tr>
      </tbody>
    </table>

    <div class="footer">
      Thank you for shopping with NIMO Fashion. This is an electronically generated payment receipt.
    </div>
  </div>
</body>
</html>`;
}

export function downloadOrderReceipt(
  order: Order,
  storeSettings: StoreSettings,
  transaction?: PaymentTransaction
): void {
  const html = buildOrderReceiptHtml(order, storeSettings, transaction);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `NIMO-Receipt-${order.id.replace(/[^a-zA-Z0-9_-]/g, '')}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
