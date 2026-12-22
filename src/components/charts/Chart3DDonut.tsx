import { useId, useState, type MouseEvent } from 'react';
import { formatInr } from '../../utils/spendy';

interface DonutSegment {
  id: 'expenses' | 'invested' | 'cash';
  label: string;
  amountInr: number;
  topColor: string;
  sideColor: string;
  dotClass: string;
}

interface Chart3DDonutProps {
  expensesInr: number;
  investedInr: number;
  remainingCashInr: number;
  totalBalanceInr: number;
}

const RADIUS = 62;
const STROKE_WIDTH = 24;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const DEPTH_LAYERS = 7;

export function Chart3DDonut({
  expensesInr,
  investedInr,
  remainingCashInr,
  totalBalanceInr,
}: Chart3DDonutProps) {
  const uid = useId();
  const shadowGradId = `${uid}-donutGroundShadow`;
  const [activeId, setActiveId] = useState<DonutSegment['id'] | null>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const safeExpenses = Math.max(0, expensesInr);
  const safeInvested = Math.max(0, investedInr);
  const safeCash = Math.max(0, remainingCashInr);
  const grandTotal = Math.max(1, safeExpenses + safeInvested + safeCash);

  const segments: DonutSegment[] = [
    {
      id: 'invested',
      label: 'Invested',
      amountInr: safeInvested,
      topColor: '#10B981',
      sideColor: '#047857',
      dotClass: 'bg-emerald-500',
    },
    {
      id: 'expenses',
      label: 'Expenses',
      amountInr: safeExpenses,
      topColor: '#F97316',
      sideColor: '#C2410C',
      dotClass: 'bg-[#F97316]',
    },
    {
      id: 'cash',
      label: 'Cash Left',
      amountInr: safeCash,
      topColor: '#786B5E',
      sideColor: '#4A4037',
      dotClass: 'bg-[#786B5E] dark:bg-[#D6CEC5]',
    },
  ];

  // Compute dash offsets sequentially
  let cumulative = 0;
  const computed = segments.map((seg) => {
    const fraction = seg.amountInr / grandTotal;
    const dashLen = fraction * CIRCUMFERENCE;
    const offset = -cumulative;
    cumulative += dashLen;
    return {
      ...seg,
      percent: Math.round(fraction * 100),
      dashLen,
      offset,
    };
  });

  const activeSeg = computed.find((s) => s.id === activeId) ?? null;

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: -ny * 8, y: nx * 10 });
  };

  return (
    <div
      className="relative flex flex-col items-center select-none perspective-3d"
      onMouseMove={handleMouseMove}
      onMouseLeave={() => {
        setTilt({ x: 0, y: 0 });
        setActiveId(null);
      }}
    >
      {/* Floating Glassmorphic Tooltip */}
      {activeSeg && (
        <div
          role="status"
          className="absolute top-1 left-1/2 -translate-x-1/2 z-20 px-3 py-1.5 rounded-xl glass-tooltip pointer-events-none whitespace-nowrap"
        >
          <p className="text-xs font-semibold text-[#181310] dark:text-[#FAF8F5] tabular-nums">
            {activeSeg.label}: {formatInr(activeSeg.amountInr)} ({activeSeg.percent}%)
          </p>
        </div>
      )}

      {/* 3D Extruded SVG Donut Stage */}
      <div
        className="relative w-[240px] h-[205px] flex items-center justify-center transition-transform duration-200 ease-out"
        style={{
          transform: `rotateX(${20 + tilt.x}deg) rotateY(${tilt.y}deg)`,
          transformStyle: 'preserve-3d',
        }}
      >
        <svg
          viewBox="0 0 180 164"
          className="w-full h-full overflow-visible"
          role="img"
          aria-label="3D donut chart splitting expenses, investments, and remaining cash"
          onClick={() => setActiveId(null)}
        >
          <defs>
            <radialGradient id={shadowGradId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0F172A" stopOpacity="0.22" />
              <stop offset="70%" stopColor="#0F172A" stopOpacity="0.07" />
              <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Ground Contact Shadow */}
          <ellipse cx="90" cy="108" rx="74" ry="52" fill={`url(#${shadowGradId})`} />

          {/* Extruded 3D Side-Wall Depth Layers */}
          {Array.from({ length: DEPTH_LAYERS }).map((_, layerIdx) => {
            const depthOffset = (DEPTH_LAYERS - layerIdx) * 1.9;
            return (
              <g
                key={layerIdx}
                transform={`translate(90, ${74 + depthOffset}) rotate(-90)`}
              >
                {computed.map((seg) => {
                  const isActive = activeId === seg.id;
                  const dimmed = activeId !== null && !isActive;
                  return (
                    <circle
                      key={seg.id}
                      r={RADIUS}
                      cx={0}
                      cy={0}
                      fill="none"
                      stroke={seg.sideColor}
                      strokeWidth={STROKE_WIDTH}
                      strokeDasharray={`${Math.max(0, seg.dashLen - 0.8)} ${CIRCUMFERENCE}`}
                      strokeDashoffset={seg.offset}
                      opacity={dimmed ? 0.45 : isActive ? 1 : 0.92}
                      style={{
                        transform: isActive ? 'translateX(3px)' : undefined,
                        transition: 'transform 160ms ease, opacity 160ms ease',
                      }}
                    />
                  );
                })}
              </g>
            );
          })}

          {/* Illuminated Top Ring Face */}
          <g transform="translate(90, 74) rotate(-90)">
            {computed.map((seg) => {
              const isActive = activeId === seg.id;
              const dimmed = activeId !== null && !isActive;
              return (
                <g key={seg.id}>
                  {isActive && (
                    <circle
                      r={RADIUS}
                      cx={0}
                      cy={0}
                      fill="none"
                      stroke={seg.topColor}
                      strokeOpacity={0.26}
                      strokeWidth={STROKE_WIDTH + 9}
                      strokeDasharray={`${Math.max(0, seg.dashLen - 0.8)} ${CIRCUMFERENCE}`}
                      strokeDashoffset={seg.offset}
                      pointerEvents="none"
                    />
                  )}
                  <circle
                    r={RADIUS}
                    cx={0}
                    cy={0}
                    fill="none"
                    stroke={seg.topColor}
                    strokeWidth={isActive ? STROKE_WIDTH + 3 : STROKE_WIDTH}
                    strokeDasharray={`${Math.max(0, seg.dashLen - 0.8)} ${CIRCUMFERENCE}`}
                    strokeDashoffset={seg.offset}
                    opacity={dimmed ? 0.45 : 1}
                    className="cursor-pointer transition-all duration-150"
                    onPointerEnter={(e) => {
                      if (e.pointerType === 'mouse') setActiveId(seg.id);
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveId((prev) => (prev === seg.id ? null : seg.id));
                    }}
                  />
                </g>
              );
            })}
            {/* Subtle Inner Specular Rim */}
            <circle
              r={RADIUS - STROKE_WIDTH / 2 + 1}
              cx={0}
              cy={0}
              fill="none"
              stroke="#FFFFFF"
              strokeOpacity="0.22"
              strokeWidth={1.5}
              pointerEvents="none"
            />
          </g>
        </svg>

        {/* Center Balance Callout */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none pb-4">
          <span
            className={`text-[11px] font-medium ${
              !activeSeg && totalBalanceInr < 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-[#6B5E53] dark:text-[#B8AFA6]'
            }`}
          >
            {activeSeg ? activeSeg.label : totalBalanceInr < 0 ? 'Cash Deficit' : 'Balance'}
          </span>
          <span
            className={`text-base font-bold tabular-nums ${
              !activeSeg && totalBalanceInr < 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-[#181310] dark:text-[#FAF8F5]'
            }`}
          >
            {formatInr(activeSeg ? activeSeg.amountInr : totalBalanceInr)}
          </span>
        </div>
      </div>

      {/* Interactive Legend Row */}
      <div className="w-full grid grid-cols-3 gap-2 pt-2 border-t border-[#181310]/10 dark:border-white/10">
        {computed.map((seg) => {
          const selected = activeId === seg.id;
          const dimmed = activeId !== null && !selected;
          return (
            <button
              key={seg.id}
              type="button"
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') setActiveId(seg.id);
              }}
              onClick={() => setActiveId((prev) => (prev === seg.id ? null : seg.id))}
              className={`min-h-[44px] px-2 py-1.5 rounded-xl text-left transition-all active:scale-[0.97] ${
                selected
                  ? 'glass-subpanel ring-1 ring-orange-500/40'
                  : dimmed
                    ? 'opacity-45 hover:opacity-100'
                    : 'hover:bg-white/45 dark:hover:bg-white/[0.06]'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full shrink-0 ${seg.dotClass}`} aria-hidden="true" />
                <span className="text-[11px] font-medium text-[#52473E] dark:text-[#D6CEC5] truncate">
                  {seg.label}
                </span>
              </div>
              <p className="text-xs font-bold text-[#181310] dark:text-[#FAF8F5] tabular-nums mt-0.5 truncate">
                {formatInr(seg.amountInr)}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
