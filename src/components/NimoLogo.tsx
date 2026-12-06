import { useStore } from '../context/StoreContext';
import { isSafeImageSource } from '../utils/format';

interface NimoLogoProps {
  className?: string;
  logoUrlOverride?: string;
  compact?: boolean;
  tone?: 'dark' | 'light';
  size?: 'md' | 'lg';
}

export function NimoLogo({
  className = '',
  logoUrlOverride,
  compact = false,
  tone = 'dark',
  size = 'md',
}: NimoLogoProps) {
  const { storeSettings } = useStore();
  const customLogo = logoUrlOverride !== undefined ? logoUrlOverride : storeSettings.appLogoUrl;
  const hasCustomLogo = Boolean(customLogo && isSafeImageSource(customLogo));
  const iconSizeClass = size === 'lg' ? 'h-9 w-9' : 'h-7 w-7';
  const textClass =
    tone === 'light'
      ? size === 'lg'
        ? 'text-2xl text-white'
        : 'text-lg text-white'
      : size === 'lg'
        ? 'text-2xl text-slate-950'
        : 'text-lg text-slate-950';

  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${className}`}>
      {hasCustomLogo ? (
        <img
          src={customLogo}
          alt="NIMO Fashion Logo"
          className={`${iconSizeClass} rounded-lg object-cover border border-slate-200 bg-white shrink-0`}
        />
      ) : (
        <svg
          width={size === 'lg' ? 34 : 26}
          height={size === 'lg' ? 34 : 26}
          viewBox="0 0 28 28"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className="shrink-0"
        >
          <rect
            width="28"
            height="28"
            rx="7"
            fill={tone === 'light' ? '#FFFFFF' : '#2874F0'}
          />
          <path
            d="M8.5 20V8H11.2L16.8 16.2V8H19.5V20H16.8L11.2 11.8V20H8.5Z"
            fill={tone === 'light' ? '#2874F0' : '#FFFFFF'}
          />
        </svg>
      )}
      {!compact && (
        <span className={`font-display font-bold tracking-[0.12em] ${textClass}`}>
          NIMO
        </span>
      )}
    </span>
  );
}
