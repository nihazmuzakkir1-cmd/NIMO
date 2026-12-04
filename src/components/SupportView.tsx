import { CheckCircle2, Mail, MapPin, MessageCircle } from 'lucide-react';
import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import {
  formatDateIN,
  formatIndianDisplayPhone,
  formatWhatsAppHref,
} from '../utils/format';

interface SupportViewProps {
  deviceOrderIds?: string[];
}

export function SupportView({ deviceOrderIds = [] }: SupportViewProps) {
  const { currentUser, orders, tickets, storeSettings, submitSupportTicket } = useStore();

  const availableOrderIds = orders
    .filter(
      (o) =>
        (currentUser && o.customerId === currentUser.id) ||
        deviceOrderIds.includes(o.id)
    )
    .map((o) => o.id);

  const [name, setName] = useState(currentUser?.name || '');
  const [contact, setContact] = useState(currentUser?.phone || currentUser?.email || '');
  const [orderId, setOrderId] = useState('');
  const [topic, setTopic] = useState('Order & Delivery');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submittedTicketId, setSubmittedTicketId] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = submitSupportTicket({ name, contact, orderId, topic, message });
    if (!res.ok || !res.ticket) {
      setError(res.error || 'Could not submit inquiry.');
      return;
    }
    setSubmittedTicketId(res.ticket.id);
    setMessage('');
    setOrderId('');
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-10">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950">
          Customer Support
        </h1>
        <p className="text-sm text-zinc-500 mt-1">
          Questions about sizing, order tracking, UPI checks, or exchanges in Goalpara district? Message us on WhatsApp or send an inquiry below.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Direct Contact Channels & FAQs */}
        <div className="lg:col-span-5 space-y-6">
          <div className="border border-zinc-200 rounded-2xl p-5 space-y-4 bg-stone-50">
            <h2 className="font-display text-lg font-bold text-zinc-950">
              Nimo Goalpara Desk
            </h2>

            <div className="space-y-3.5 text-sm text-zinc-700">
              <div className="flex items-start gap-3">
                <MessageCircle className="w-4 h-4 text-zinc-950 shrink-0 mt-1" />
                <div className="space-y-2 flex-1">
                  <div>
                    <p className="font-semibold text-zinc-950">
                      Customer Care (WhatsApp Message Only)
                    </p>
                    <p className="font-mono text-xs text-zinc-800 mt-0.5">
                      {formatIndianDisplayPhone(storeSettings.whatsappNumber)}
                    </p>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      WhatsApp messages only — voice calls are not supported. Replies Mon–Sat, 10 AM – 7 PM IST.
                    </p>
                  </div>
                  <a
                    href={formatWhatsAppHref(
                      storeSettings.whatsappNumber,
                      'Hi Nimo Customer Care, I need assistance with my order.'
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-4 py-2 rounded-lg bg-zinc-950 text-white text-xs font-semibold inline-flex items-center gap-2 hover:bg-zinc-800 transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Message on WhatsApp</span>
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3 border-t border-zinc-200 pt-3">
                <Mail className="w-4 h-4 text-zinc-950 shrink-0 mt-1" />
                <div>
                  <p className="font-semibold text-zinc-950">Email Support</p>
                  <p className="text-xs text-zinc-600">{storeSettings.supportEmail}</p>
                </div>
              </div>

              <div className="flex items-start gap-3 border-t border-zinc-200 pt-3">
                <MapPin className="w-4 h-4 text-zinc-950 shrink-0 mt-1" />
                <div>
                  <p className="font-semibold text-zinc-950">Store Location</p>
                  <p className="text-xs text-zinc-600">{storeSettings.storeLocation}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="border border-zinc-200 rounded-2xl p-5 space-y-3.5">
            <h2 className="font-display text-base font-bold text-zinc-950">
              Common Questions
            </h2>
            <div className="space-y-3 text-xs sm:text-sm">
              <div>
                <p className="font-semibold text-zinc-950">How does Cash on Delivery work?</p>
                <p className="text-zinc-600 mt-0.5">
                  Choose Cash on Delivery at checkout and pay via cash or courier UPI scan upon parcel arrival.
                </p>
              </div>
              <div className="border-t border-zinc-100 pt-3">
                <p className="font-semibold text-zinc-950">How long does delivery take?</p>
                <p className="text-zinc-600 mt-0.5">
                  Delivery is available across Goalpara district, Assam (PIN codes 783101–783199) and typically arrives within 1–3 business days.
                </p>
              </div>
              <div className="border-t border-zinc-100 pt-3">
                <p className="font-semibold text-zinc-950">Can I exchange my size?</p>
                <p className="text-zinc-600 mt-0.5">
                  Yes, unworn items with original tags qualify for a free 7-day size exchange.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Support Form */}
        <div className="lg:col-span-7 space-y-6">
          <form
            onSubmit={handleSubmit}
            className="border border-zinc-200 rounded-2xl p-5 sm:p-6 space-y-4 bg-white"
          >
            <h2 className="font-display text-lg font-bold text-zinc-950">
              Send an Inquiry
            </h2>

            {submittedTicketId && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-900 flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Request recorded under reference{' '}
                  <strong className="font-mono">{submittedTicketId}</strong>.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Your Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Mobile or Email *
                </label>
                <input
                  type="text"
                  required
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="98XXXXXXXX or email"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Topic
                </label>
                <select
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white focus:outline-none focus:border-zinc-950"
                >
                  <option>Order & Delivery</option>
                  <option>Size & Fit Help</option>
                  <option>Return or Exchange</option>
                  <option>Cash on Delivery Query</option>
                  <option>Other</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Order ID (Optional)
                </label>
                <input
                  type="text"
                  list="available-order-ids"
                  value={orderId}
                  onChange={(e) => setOrderId(e.target.value)}
                  placeholder="NIMO-2026-XXXX"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                />
                {availableOrderIds.length > 0 && (
                  <>
                    <datalist id="available-order-ids">
                      {availableOrderIds.map((id) => (
                        <option key={id} value={id} />
                      ))}
                    </datalist>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {availableOrderIds.slice(0, 3).map((id) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setOrderId(id)}
                          className="text-[11px] font-mono px-2 py-0.5 rounded border border-zinc-200 bg-stone-50 text-zinc-800 hover:border-zinc-950 cursor-pointer"
                        >
                          {id}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Message *
              </label>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us how we can help..."
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
              />
            </div>

            {error && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                {error}
              </p>
            )}

            <button
              type="submit"
              className="min-h-[48px] w-full sm:w-auto px-6 py-2.5 rounded-xl bg-zinc-950 text-white text-sm font-semibold hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              Submit Inquiry
            </button>
          </form>

          {tickets.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                Recent Inquiries ({tickets.length})
              </h3>
              <div className="space-y-2.5">
                {tickets.slice(0, 4).map((t) => (
                  <div
                    key={t.id}
                    className="border border-zinc-200 rounded-xl p-4 text-xs sm:text-sm space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-zinc-950">
                        {t.id} · {t.topic}
                      </span>
                      <span className="text-zinc-500">{formatDateIN(t.createdAt)}</span>
                    </div>
                    <p className="text-zinc-600">{t.message}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
