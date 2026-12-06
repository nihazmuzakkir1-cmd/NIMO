import { Check, Copy, Share2, X } from 'lucide-react';
import React, { useState } from 'react';

interface ProductShareButtonProps {
  title: string;
  text: string;
  url: string;
  variant?: 'icon' | 'button' | 'reel';
  className?: string;
  onShared?: () => void;
}

export function ProductShareButton({
  title,
  text,
  url,
  variant = 'icon',
  className = '',
  onShared,
}: ProductShareButtonProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const shareTextWithUrl = `${text} ${url}`.trim();
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(shareTextWithUrl)}`;
  const facebookHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;

  const handleTrigger = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text, url });
        onShared?.();
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }
    setOpen(true);
  };

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      onShared?.();
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <>
      {variant === 'icon' && (
        <button
          type="button"
          onClick={handleTrigger}
          aria-label={`Share ${title}`}
          className={`w-8 h-8 rounded-full bg-white/90 backdrop-blur-xs border border-slate-200/80 shadow-xs flex items-center justify-center text-slate-600 hover:text-[#2874F0] transition-colors cursor-pointer ${className}`}
        >
          <Share2 className="w-3.5 h-3.5" />
        </button>
      )}

      {variant === 'button' && (
        <button
          type="button"
          onClick={handleTrigger}
          className={`min-h-[40px] px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:border-[#2874F0] hover:text-[#2874F0] inline-flex items-center gap-1.5 cursor-pointer ${className}`}
        >
          <Share2 className="w-4 h-4 shrink-0" />
          <span>Share</span>
        </button>
      )}

      {variant === 'reel' && (
        <button
          type="button"
          onClick={handleTrigger}
          aria-label={`Share ${title}`}
          className={`w-11 h-11 rounded-full bg-slate-900/60 backdrop-blur-md text-white flex items-center justify-center hover:bg-slate-900/80 cursor-pointer ${className}`}
        >
          <Share2 className="w-5 h-5" />
        </button>
      )}

      {open && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setOpen(false);
          }}
          className="fixed inset-0 z-50 bg-slate-950/55 flex items-end sm:items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Share ${title}`}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-2xl p-5 shadow-xl border border-slate-200 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#2874F0]">
                  Share via NIMO
                </p>
                <h3 className="text-sm font-bold text-slate-950 truncate mt-0.5">{title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close share sheet"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onShared?.()}
                className="min-h-[44px] px-2 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center text-center hover:bg-emerald-700"
              >
                WhatsApp
              </a>
              <a
                href={facebookHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onShared?.()}
                className="min-h-[44px] px-2 py-2.5 rounded-xl bg-[#1877F2] text-white text-xs font-semibold flex items-center justify-center text-center hover:opacity-95"
              >
                Facebook
              </a>
              <button
                type="button"
                onClick={handleCopy}
                className="min-h-[44px] px-2 py-2.5 rounded-xl bg-gradient-to-tr from-amber-500 via-rose-500 to-purple-600 text-white text-xs font-semibold flex items-center justify-center text-center cursor-pointer"
              >
                {copied ? 'Copied!' : 'Instagram Link'}
              </button>
            </div>

            <div className="flex items-center gap-2 p-2 rounded-lg bg-slate-100 border border-slate-200">
              <input
                type="text"
                readOnly
                value={url}
                className="flex-1 bg-transparent text-[11px] font-mono text-slate-700 focus:outline-none truncate"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="min-h-[32px] px-2.5 rounded-md bg-white border border-slate-300 text-[11px] font-semibold text-slate-800 inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
