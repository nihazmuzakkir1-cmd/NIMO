import React, { useEffect, useState } from 'react';
import { isSafeImageSource } from '../utils/format';
import {
  isStoredImageRef,
  loadStoredImageAsync,
  resolveStoredImageUrl,
} from '../utils/imageStorage';

interface ProductMediaProps {
  imageUrl: string;
  alt: string;
  category?: string;
  className?: string;
  imgClassName?: string;
  imgStyle?: React.CSSProperties;
}

function GarmentVectorIllustration({ variant, label }: { variant: string; label: string }) {
  return (
    <div
      className="w-full h-full bg-stone-100 flex flex-col items-center justify-center p-6 select-none relative overflow-hidden"
      role="img"
      aria-label={label}
    >
      {variant === 'shirt-oxford' && (
        <svg viewBox="0 0 240 180" className="w-4/5 h-4/5 text-zinc-900" fill="none">
          <path
            d="M84 32L60 44L34 88L54 98L68 74V152H172V74L186 98L206 88L180 44L156 32C146 42 134 46 120 46C106 46 94 42 84 32Z"
            fill="#E2E8F0"
            stroke="#18181B"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path d="M92 34L120 56L148 34" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M120 56V152" stroke="#18181B" strokeWidth="1.8" strokeDasharray="3 5" />
          <rect x="134" y="76" width="24" height="26" rx="2" stroke="#18181B" strokeWidth="1.8" fill="#F8FAFC" />
          <circle cx="120" cy="68" r="2" fill="#18181B" />
          <circle cx="120" cy="90" r="2" fill="#18181B" />
          <circle cx="120" cy="112" r="2" fill="#18181B" />
          <circle cx="120" cy="134" r="2" fill="#18181B" />
        </svg>
      )}

      {variant === 'tshirt-supima' && (
        <svg viewBox="0 0 240 180" className="w-4/5 h-4/5 text-zinc-900" fill="none">
          <path
            d="M86 34L50 48L28 84L54 96L68 76V150H172V76L186 96L212 84L190 48L154 34C144 46 132 50 120 50C108 50 96 46 86 34Z"
            fill="#E7E5E4"
            stroke="#18181B"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d="M86 34C96 48 108 53 120 53C132 53 144 48 154 34"
            stroke="#18181B"
            strokeWidth="2.5"
          />
          <path d="M68 142H172" stroke="#71717A" strokeWidth="1.5" strokeDasharray="4 4" />
        </svg>
      )}

      {variant === 'jeans-tapered' && (
        <svg viewBox="0 0 240 180" className="w-4/5 h-4/5 text-zinc-900" fill="none">
          <path
            d="M72 28H168L176 154H136L120 82L104 154H64L72 28Z"
            fill="#3F3F46"
            stroke="#09090B"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path d="M72 42H168" stroke="#A1A1AA" strokeWidth="1.8" />
          <path d="M120 42V76" stroke="#A1A1AA" strokeWidth="1.8" />
          <path d="M74 62C88 62 96 54 98 42" stroke="#D4D4D8" strokeWidth="1.8" />
          <path d="M166 62C152 62 144 54 142 42" stroke="#D4D4D8" strokeWidth="1.8" />
          <circle cx="120" cy="35" r="2.8" fill="#E4E4E7" />
        </svg>
      )}

      {variant === 'pants-utility' && (
        <svg viewBox="0 0 240 180" className="w-4/5 h-4/5 text-zinc-900" fill="none">
          <path
            d="M70 28H170L178 154H134L120 78L106 154H62L70 28Z"
            fill="#44403C"
            stroke="#18181B"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path d="M70 42H170" stroke="#D6D3D1" strokeWidth="1.6" />
          <rect x="65" y="76" width="20" height="28" rx="2" fill="#57534E" stroke="#18181B" strokeWidth="1.8" />
          <rect x="155" y="76" width="20" height="28" rx="2" fill="#57534E" stroke="#18181B" strokeWidth="1.8" />
          <path d="M98 42V66M142 42V66" stroke="#D6D3D1" strokeWidth="1.5" />
        </svg>
      )}

      {variant === 'shoes-runner' && (
        <svg viewBox="0 0 240 180" className="w-4/5 h-4/5 text-zinc-900" fill="none">
          <path
            d="M42 118C42 104 54 94 74 90L106 62L134 82C152 94 176 96 196 102C206 105 212 114 210 124H42V118Z"
            fill="#E7E5E4"
            stroke="#18181B"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d="M38 124H212C214 132 208 140 194 140H52C40 140 36 132 38 124Z"
            fill="#FFFFFF"
            stroke="#18181B"
            strokeWidth="2.5"
          />
          <path d="M114 70L130 88M124 64L140 82" stroke="#18181B" strokeWidth="2" strokeLinecap="round" />
          <path d="M62 112L94 94L114 114" stroke="#71717A" strokeWidth="1.8" />
        </svg>
      )}

      {!['shirt-oxford', 'tshirt-supima', 'jeans-tapered', 'pants-utility', 'shoes-runner'].includes(
        variant
      ) && (
        <div className="text-center">
          <span className="font-display text-xl font-bold tracking-[0.16em] text-zinc-400">
            NIMO
          </span>
          <p className="text-xs text-zinc-500 mt-1">{label}</p>
        </div>
      )}
    </div>
  );
}

export function ProductMedia({
  imageUrl,
  alt,
  category,
  className = '',
  imgClassName = '',
  imgStyle,
}: ProductMediaProps) {
  const [hasError, setHasError] = useState(false);
  const [asyncResolved, setAsyncResolved] = useState<string>(() =>
    resolveStoredImageUrl(imageUrl)
  );

  useEffect(() => {
    setHasError(false);
    const immediate = resolveStoredImageUrl(imageUrl);
    setAsyncResolved(immediate);
    if (!immediate && isStoredImageRef(imageUrl)) {
      let active = true;
      loadStoredImageAsync(imageUrl).then((res) => {
        if (active && res) setAsyncResolved(res);
      });
      return () => {
        active = false;
      };
    }
  }, [imageUrl]);

  if (imageUrl.startsWith('svg:')) {
    const key = imageUrl.replace('svg:', '');
    return (
      <div className={`w-full h-full overflow-hidden bg-stone-100 ${className}`}>
        <div className="w-full h-full" style={imgStyle}>
          <GarmentVectorIllustration variant={key} label={alt} />
        </div>
      </div>
    );
  }

  const resolvedSrc = asyncResolved || resolveStoredImageUrl(imageUrl);

  if (hasError || !isSafeImageSource(imageUrl) || !resolvedSrc) {
    return (
      <div
        className={`w-full h-full bg-stone-100 flex flex-col items-center justify-center p-4 text-center ${className}`}
      >
        <span className="font-display text-sm font-bold tracking-[0.16em] text-zinc-400">
          NIMO
        </span>
        {category && (
          <span className="text-[11px] uppercase tracking-wider text-zinc-500 mt-1">
            {category}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={`w-full h-full overflow-hidden bg-stone-100 ${className}`}>
      <img
        src={resolvedSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setHasError(true)}
        style={imgStyle}
        className={
          imgClassName ||
          'w-full h-full object-cover object-center transition-transform duration-300 ease-out group-hover:scale-[1.03]'
        }
        loading="lazy"
      />
    </div>
  );
}
