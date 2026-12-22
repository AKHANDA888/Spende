import {
  ArrowDownLeft,
  Building2,
  Clapperboard,
  Coins,
  Home,
  Landmark,
  ShoppingBag,
  ShoppingBasket,
  TrainFront,
  TrendingUp,
  Utensils,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import {
  formatInr,
  type PaymentRail,
  type PortfolioBucket,
  type TransactionCategory,
} from '../utils/spendy';

/* -------------------------------------------------------------------------- */
/* 1. AnimatedNumber — Smooth cubic-ease counter interpolation                */
/* -------------------------------------------------------------------------- */

interface AnimatedNumberProps {
  value: number;
  formatter?: (val: number) => string;
  durationMs?: number;
  className?: string;
}

export function AnimatedNumber({
  value,
  formatter = formatInr,
  durationMs = 340,
  className = '',
}: AnimatedNumberProps) {
  const [displayValue, setDisplayValue] = useState<number>(value);
  const previousRef = useRef<number>(value);

  useEffect(() => {
    const startVal = previousRef.current;
    if (startVal === value) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      previousRef.current = value;
      setDisplayValue(value);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const nextVal = Math.round(startVal + (value - startVal) * eased);
      setDisplayValue(nextVal);

      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        previousRef.current = value;
        setDisplayValue(value);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      previousRef.current = value;
    };
  }, [value, durationMs]);

  return <span className={className}>{formatter(displayValue)}</span>;
}

/* -------------------------------------------------------------------------- */
/* 2. CategoryBadge & UPI Rail Dot                                            */
/* -------------------------------------------------------------------------- */

const CATEGORY_VISUALS: Record<
  TransactionCategory,
  {
    icon: typeof ShoppingBasket;
    bgClass: string;
    iconClass: string;
  }
> = {
  Groceries: {
    icon: ShoppingBasket,
    bgClass: 'bg-emerald-500/12 dark:bg-emerald-500/20',
    iconClass: 'text-emerald-600 dark:text-emerald-400',
  },
  'Food & Dining': {
    icon: Utensils,
    bgClass: 'bg-orange-500/14 dark:bg-orange-500/20',
    iconClass: 'text-[#EA580C] dark:text-[#FB923C]',
  },
  'Commute & Fuel': {
    icon: TrainFront,
    bgClass: 'bg-sky-500/12 dark:bg-sky-500/20',
    iconClass: 'text-sky-600 dark:text-sky-400',
  },
  Entertainment: {
    icon: Clapperboard,
    bgClass: 'bg-amber-500/14 dark:bg-amber-500/20',
    iconClass: 'text-amber-600 dark:text-amber-400',
  },
  Shopping: {
    icon: ShoppingBag,
    bgClass: 'bg-rose-500/12 dark:bg-rose-500/20',
    iconClass: 'text-rose-600 dark:text-rose-400',
  },
  'Rent & Bills': {
    icon: Home,
    bgClass: 'bg-stone-500/12 dark:bg-stone-400/15',
    iconClass: 'text-[#52473E] dark:text-[#D6CEC5]',
  },
  'Salary & Income': {
    icon: ArrowDownLeft,
    bgClass: 'bg-emerald-500/14 dark:bg-emerald-500/20',
    iconClass: 'text-emerald-700 dark:text-emerald-400',
  },
  'Investment Transfer': {
    icon: TrendingUp,
    bgClass: 'bg-orange-500/14 dark:bg-orange-500/20',
    iconClass: 'text-[#EA580C] dark:text-[#FB923C]',
  },
};

export function CategoryBadge({
  category,
  size = 'md',
}: {
  category: TransactionCategory;
  size?: 'sm' | 'md';
}) {
  const visual = CATEGORY_VISUALS[category] ?? CATEGORY_VISUALS.Shopping;
  const Icon = visual.icon;
  const boxClass = size === 'sm' ? 'w-8 h-8 rounded-xl' : 'w-10 h-10 rounded-2xl';
  const iconSize = size === 'sm' ? 'w-4 h-4' : 'w-[18px] h-[18px]';

  return (
    <span
      aria-hidden="true"
      className={`${boxClass} ${visual.bgClass} inline-flex items-center justify-center shrink-0`}
    >
      <Icon className={`${iconSize} ${visual.iconClass}`} />
    </span>
  );
}

export function getCategoryIcon(category: TransactionCategory) {
  return (CATEGORY_VISUALS[category] ?? CATEGORY_VISUALS.Shopping).icon;
}

export const RAIL_ACCENT_DOT: Record<PaymentRail, string> = {
  'GPay UPI': 'bg-sky-500',
  'PhonePe UPI': 'bg-amber-500',
  'Paytm UPI': 'bg-cyan-500',
  'BHIM UPI': 'bg-orange-500',
  'Amazon Pay UPI': 'bg-yellow-500',
  'CRED UPI': 'bg-stone-500',
  'UPI Lite': 'bg-teal-500',
  'Bank Transfer': 'bg-emerald-500',
  IMPS: 'bg-emerald-600',
  NEFT: 'bg-indigo-500',
  RTGS: 'bg-violet-500',
  'Credit Card': 'bg-rose-500',
  'Debit Card': 'bg-blue-500',
  'Net Banking': 'bg-slate-500',
};

/* -------------------------------------------------------------------------- */
/* 3. Portfolio Asset Badge & Mini SVG Sparkline                              */
/* -------------------------------------------------------------------------- */

const BUCKET_VISUALS: Record<
  PortfolioBucket,
  {
    icon: typeof TrendingUp;
    bgClass: string;
    iconClass: string;
    barClass: string;
  }
> = {
  'Mutual Funds': {
    icon: TrendingUp,
    bgClass: 'bg-orange-500/14 dark:bg-orange-500/20',
    iconClass: 'text-[#EA580C] dark:text-[#FB923C]',
    barClass: 'bg-[#F97316]',
  },
  Stocks: {
    icon: Coins,
    bgClass: 'bg-emerald-500/14 dark:bg-emerald-500/20',
    iconClass: 'text-emerald-600 dark:text-emerald-400',
    barClass: 'bg-emerald-500',
  },
  'Fixed Deposits': {
    icon: Landmark,
    bgClass: 'bg-stone-500/12 dark:bg-stone-400/20',
    iconClass: 'text-[#52473E] dark:text-[#D6CEC5]',
    barClass: 'bg-[#786B5E] dark:bg-[#A89D93]',
  },
};

export function AssetBucketBadge({ bucket }: { bucket: PortfolioBucket }) {
  const visual = BUCKET_VISUALS[bucket] ?? {
    icon: Building2,
    bgClass: 'bg-stone-500/12',
    iconClass: 'text-[#52473E]',
    barClass: 'bg-stone-500',
  };
  const Icon = visual.icon;

  return (
    <span
      aria-hidden="true"
      className={`w-10 h-10 rounded-2xl ${visual.bgClass} inline-flex items-center justify-center shrink-0`}
    >
      <Icon className={`w-[18px] h-[18px] ${visual.iconClass}`} />
    </span>
  );
}

export function getBucketBarClass(bucket: PortfolioBucket): string {
  return BUCKET_VISUALS[bucket]?.barClass ?? 'bg-stone-500';
}

export function HoldingSparkline({
  investedInr,
  currentValueInr,
}: {
  investedInr: number;
  currentValueInr: number;
  seedId: string;
}) {
  const uid = useId();
  const isFlat = investedInr === 0 && currentValueInr === 0;
  const isGain = currentValueInr >= investedInr;
  const strokeColor = isFlat ? '#94A3B8' : isGain ? '#10B981' : '#EF4444';
  const fillId = `${uid}-spark`;

  const ratioDelta =
    investedInr > 0
      ? Math.max(-0.5, Math.min(0.8, (currentValueInr - investedInr) / investedInr))
      : currentValueInr > 0
        ? 0.25
        : 0;

  const yStart = isFlat ? 15 : isGain ? 20 : 8;
  const swing = Math.max(3, Math.min(13, Math.abs(ratioDelta) * 48));
  const yEnd = isFlat ? 15 : isGain ? Math.max(5, yStart - swing) : Math.min(23, yStart + swing);
  const deltaY = yEnd - yStart;

  const points = [
    [2, yStart],
    [14, yStart + deltaY * 0.14],
    [26, yStart + deltaY * 0.34],
    [38, yStart + deltaY * 0.58],
    [50, yStart + deltaY * 0.82],
    [62, yEnd],
  ];

  const linePath = points
    .map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${Math.max(3, Math.min(25, y)).toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L 62 27 L 2 27 Z`;

  return (
    <svg
      width="64"
      height="28"
      viewBox="0 0 64 28"
      className="shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={fillId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.24" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
        </linearGradient>
      </defs>
      {!isFlat && <path d={areaPath} fill={`url(#${fillId})`} />}
      <path
        d={linePath}
        fill="none"
        stroke={strokeColor}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="62" cy={yEnd} r="2.4" fill={strokeColor} />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. ConfettiBurst — Lightweight celebratory micro-animation on investing    */
/* -------------------------------------------------------------------------- */

const CONFETTI_PARTICLES = [
  { tx: '-54px', ty: '-44px', rot: '-35deg', color: '#F97316', delay: '0ms' },
  { tx: '-34px', ty: '-62px', rot: '25deg', color: '#10B981', delay: '20ms' },
  { tx: '-14px', ty: '-54px', rot: '-50deg', color: '#F59E0B', delay: '10ms' },
  { tx: '10px', ty: '-64px', rot: '45deg', color: '#10B981', delay: '30ms' },
  { tx: '32px', ty: '-52px', rot: '-25deg', color: '#EA580C', delay: '0ms' },
  { tx: '54px', ty: '-42px', rot: '55deg', color: '#34D399', delay: '25ms' },
  { tx: '-46px', ty: '-22px', rot: '40deg', color: '#FB923C', delay: '35ms' },
  { tx: '48px', ty: '-20px', rot: '-40deg', color: '#10B981', delay: '15ms' },
  { tx: '-22px', ty: '-36px', rot: '70deg', color: '#FBBF24', delay: '20ms' },
  { tx: '24px', ty: '-36px', rot: '-65deg', color: '#FB923C', delay: '10ms' },
];

export function ConfettiBurst({ burstKey }: { burstKey: number }) {
  if (burstKey <= 0) return null;

  return (
    <div
      key={burstKey}
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 bottom-6 z-30"
    >
      {CONFETTI_PARTICLES.map((p, idx) => (
        <span
          key={idx}
          className="animate-confetti-piece absolute block w-2 h-2 rounded-xs"
          style={
            {
              backgroundColor: p.color,
              animationDelay: p.delay,
              '--tx': p.tx,
              '--ty': p.ty,
              '--rot': p.rot,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
