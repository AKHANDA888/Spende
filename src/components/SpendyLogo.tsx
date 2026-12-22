export type SpendyLogoSize = 'sm' | 'md' | 'lg';

interface SpendyMarkProps {
  size?: SpendyLogoSize;
  className?: string;
}

interface SpendyLogoProps {
  size?: SpendyLogoSize;
  showWordmark?: boolean;
  className?: string;
}

const MARK_SIZE_CLASSES: Record<SpendyLogoSize, string> = {
  sm: 'w-7 h-7 rounded-[9px]',
  md: 'w-8 h-8 rounded-[10px]',
  lg: 'w-9 h-9 rounded-[11px]',
};

const WORDMARK_SIZE_CLASSES: Record<SpendyLogoSize, string> = {
  sm: 'text-base',
  md: 'text-lg',
  lg: 'text-lg',
};

export function SpendyMark({ size = 'md', className = '' }: SpendyMarkProps) {
  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 overflow-hidden bg-[#181310] dark:bg-[#231B15] ring-1 ring-[#181310]/15 dark:ring-[#FB923C]/35 shadow-xs ${MARK_SIZE_CLASSES[size]} ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full block"
      >
        <path
          d="M 24.5 6.5 H 11 Q 7.5 6.5 7.5 10 V 14.6 Q 7.5 18.1 11 18.1 H 13.5 L 15.9 13.9 H 11.7 V 10.7 H 22.1 Z"
          fill="#FB923C"
        />
        <path
          d="M 7.5 25.5 H 21 Q 24.5 25.5 24.5 22 V 17.4 Q 24.5 13.9 21 13.9 H 18.5 L 16.1 18.1 H 20.3 V 21.3 H 9.9 Z"
          fill="#FAF8F5"
        />
      </svg>
    </span>
  );
}

export function SpendyLogo({
  size = 'md',
  showWordmark = true,
  className = '',
}: SpendyLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      <SpendyMark size={size} />
      {showWordmark && (
        <span
          className={`font-extrabold tracking-[-0.035em] text-[#181310] dark:text-[#FAF8F5] whitespace-nowrap shrink-0 leading-none ${WORDMARK_SIZE_CLASSES[size]}`}
        >
          Spendy
        </span>
      )}
    </span>
  );
}
