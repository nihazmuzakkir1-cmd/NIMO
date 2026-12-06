import { CreditCard } from 'lucide-react';
import { formatDateIN, formatINR } from '../utils/format';

interface MemberCardGraphicProps {
  customerName: string;
  memberId: string;
  issueDate: string;
  validDate: string;
  statusLabel?: string;
  cardName?: string;
  discountPercent?: number;
  price?: number;
  compact?: boolean;
}

export function MemberCardGraphic({
  customerName,
  memberId,
  issueDate,
  validDate,
  statusLabel = '1 Year Validity',
  cardName = 'NIMO Privilege Card',
  discountPercent = 10,
  price = 151,
  compact = false,
}: MemberCardGraphicProps) {
  return (
    <div
      className={`relative overflow-hidden rounded-2xl bg-zinc-950 text-white border border-zinc-800 shadow-sm w-full flex flex-col justify-between select-none ${
        compact ? 'p-4 max-w-sm aspect-[1.68/1]' : 'p-5 sm:p-6 max-w-md aspect-[1.58/1]'
      }`}
    >
      {/* Subtle architectural corner lines */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-12 w-44 h-44 rounded-full border border-white/10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-6 -top-6 w-28 h-28 rounded-full border border-white/10"
      />

      {/* Top row */}
      <div className="flex items-start justify-between gap-3 relative z-10">
        <div className="min-w-0">
          <p className="font-display text-lg sm:text-xl font-bold tracking-[0.2em] uppercase">
            NIMO
          </p>
          <p className="text-[11px] uppercase tracking-widest text-zinc-400 mt-0.5 truncate">
            {cardName}
          </p>
        </div>

        <div className="text-right shrink-0">
          <p className="font-display text-lg sm:text-xl font-bold tabular-nums text-white">
            {discountPercent}% OFF
          </p>
          <p className="text-[11px] text-zinc-300 tabular-nums">
            {formatINR(price)} · {statusLabel}
          </p>
        </div>
      </div>

      {/* Middle row: Member ID */}
      <div className="relative z-10 flex items-center justify-between gap-3 py-2">
        <div>
          <p className="text-[10px] uppercase tracking-widest text-zinc-400">
            Member ID
          </p>
          <p className="font-mono text-sm sm:text-base font-semibold tracking-wider text-white mt-0.5 tabular-nums">
            {memberId || 'NIMO-CARD-XXXX'}
          </p>
        </div>
        <CreditCard className="w-6 h-6 text-zinc-400 shrink-0" strokeWidth={1.5} />
      </div>

      {/* Bottom row: Customer Name + Dates */}
      <div className="relative z-10 flex items-end justify-between gap-4 border-t border-white/10 pt-3">
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-widest text-zinc-400">
            Member Name
          </p>
          <p className="text-sm sm:text-base font-semibold text-white truncate mt-0.5">
            {customerName.trim() || 'Your Name'}
          </p>
        </div>

        <div className="flex items-center gap-4 shrink-0 text-right">
          <div>
            <p className="text-[10px] uppercase tracking-widest text-zinc-400">
              Issue Date
            </p>
            <p className="font-mono text-xs font-medium text-zinc-200 tabular-nums mt-0.5">
              {issueDate ? formatDateIN(issueDate) : 'Admin Set'}
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-widest text-zinc-400">
              Valid Date
            </p>
            <p className="font-mono text-xs font-medium text-zinc-200 tabular-nums mt-0.5">
              {validDate ? formatDateIN(validDate) : '+1 Year'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
