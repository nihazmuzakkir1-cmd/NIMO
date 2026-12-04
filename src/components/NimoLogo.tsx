interface NimoLogoProps {
  className?: string;
}

export function NimoLogo({ className = '' }: NimoLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width="26"
        height="26"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="28" height="28" rx="7" fill="#2874F0" />
        <path
          d="M8.5 20V8H11.2L16.8 16.2V8H19.5V20H16.8L11.2 11.8V20H8.5Z"
          fill="#FFFFFF"
        />
      </svg>
      <span className="font-display text-lg font-bold tracking-[0.12em] text-slate-950">
        NIMO
      </span>
    </span>
  );
}
