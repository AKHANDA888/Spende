import { useState, type MouseEvent, type PointerEvent } from 'react';
import { formatInr, getNiceAxisTicks, type MonthlyComparisonPoint } from '../../utils/spendy';

interface Chart3DBarCompareProps {
  data: MonthlyComparisonPoint[];
  currentBudgetOverride?: number;
}

interface PrismProps {
  x: number;
  yBottom: number;
  width: number;
  height: number;
  depthX: number;
  depthY: number;
  frontColor: string;
  sideColor: string;
  topColor: string;
  active: boolean;
  onEnter: (e: PointerEvent<SVGGElement>) => void;
  onTap: (e: MouseEvent<SVGGElement>) => void;
}

function formatAxisTick(val: number): string {
  if (val <= 0) return '₹0';
  if (val < 1000) return formatInr(val);
  return `₹${Math.round(val / 1000)}k`;
}

function IsometricPrism({
  x,
  yBottom,
  width,
  height,
  depthX,
  depthY,
  frontColor,
  sideColor,
  topColor,
  active,
  onEnter,
  onTap,
}: PrismProps) {
  if (height <= 0.5) {
    return (
      <g className="cursor-pointer" onPointerEnter={onEnter} onClick={onTap}>
        <line
          x1={x}
          y1={yBottom}
          x2={x + width}
          y2={yBottom}
          stroke={frontColor}
          strokeOpacity="0.45"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </g>
    );
  }

  const safeH = Math.max(6, height);
  const yTop = yBottom - safeH;
  const lift = active ? -3 : 0;

  // Front face
  const frontPath = `M ${x} ${yTop + lift} L ${x + width} ${yTop + lift} L ${x + width} ${yBottom} L ${x} ${yBottom} Z`;
  // Right extruded side face
  const sidePath = `M ${x + width} ${yTop + lift} L ${x + width + depthX} ${yTop - depthY + lift} L ${x + width + depthX} ${yBottom - depthY} L ${x + width} ${yBottom} Z`;
  // Top extruded cap
  const topPath = `M ${x} ${yTop + lift} L ${x + depthX} ${yTop - depthY + lift} L ${x + width + depthX} ${yTop - depthY + lift} L ${x + width} ${yTop + lift} Z`;

  return (
    <g
      className="cursor-pointer transition-opacity duration-150"
      onPointerEnter={onEnter}
      onClick={onTap}
    >
      <path d={sidePath} fill={sideColor} />
      <path d={topPath} fill={topColor} />
      <path d={frontPath} fill={frontColor} />
      <line
        x1={x}
        y1={yTop + lift}
        x2={x + width}
        y2={yTop + lift}
        stroke="#FFFFFF"
        strokeOpacity="0.35"
        strokeWidth="1"
      />
    </g>
  );
}

export function Chart3DBarCompare({
  data,
  currentBudgetOverride,
}: Chart3DBarCompareProps) {
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const effectiveData: MonthlyComparisonPoint[] =
    data.length > 0
      ? data.map((d, idx) =>
          idx === data.length - 1 && typeof currentBudgetOverride === 'number'
            ? { ...d, budgetInr: Math.max(0, currentBudgetOverride) }
            : d
        )
      : [{ month: 'Now', budgetInr: Math.max(0, currentBudgetOverride ?? 0), investedInr: 0, spentInr: 0 }];

  const rawMax = Math.max(...effectiveData.flatMap((d) => [d.budgetInr, d.investedInr]), 0);
  const allZero = rawMax === 0;
  const axisTicks = getNiceAxisTicks(0, allZero ? 1000 : rawMax);
  const maxVal = allZero ? 1000 : axisTicks.max;

  const chartH = 148;
  const yBase = 172;
  const groupStarts =
    effectiveData.length === 1
      ? [146]
      : effectiveData.length === 2
        ? [88, 206]
        : [44, 152, 260];

  const activeDatum = effectiveData.find((d) => d.month === hoveredMonth) ?? null;

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: -ny * 4, y: nx * 5 });
  };

  return (
    <div
      className="relative w-full select-none perspective-3d"
      onMouseMove={handleMouseMove}
      onMouseLeave={() => {
        setTilt({ x: 0, y: 0 });
        setHoveredMonth(null);
      }}
    >
      {/* Clamped Floating Glassmorphic Tooltip */}
      {activeDatum && (
        <div
          role="status"
          className="absolute top-1 left-1/2 -translate-x-1/2 z-20 px-3.5 py-2 rounded-xl glass-tooltip pointer-events-none max-w-[92%]"
        >
          <p className="text-[11px] font-semibold text-[#6B5E53] dark:text-[#B8AFA6]">
            {activeDatum.month} Split
          </p>
          <p className="text-xs font-bold text-[#181310] dark:text-[#FAF8F5] tabular-nums whitespace-nowrap">
            Budget {formatInr(activeDatum.budgetInr)} · Invested{' '}
            {formatInr(activeDatum.investedInr)}
          </p>
        </div>
      )}

      <div
        className="transition-transform duration-200 ease-out"
        style={{
          transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
          transformStyle: 'preserve-3d',
        }}
      >
        <svg
          viewBox="0 0 360 205"
          className="w-full h-auto overflow-visible"
          role="img"
          aria-label="3D column chart comparing monthly budget against monthly investments"
          onClick={() => setHoveredMonth(null)}
        >
          {/* Subtle Horizontal Gridlines */}
          {[
            { ratio: 0, tickVal: axisTicks.min },
            { ratio: 0.5, tickVal: axisTicks.mid },
            { ratio: 1, tickVal: axisTicks.max },
          ].map(({ ratio, tickVal }) => {
            const y = yBase - ratio * chartH;
            return (
              <g key={ratio} pointerEvents="none">
                <line
                  x1="32"
                  y1={y}
                  x2="340"
                  y2={y}
                  stroke="currentColor"
                  className="text-[#181310]/12 dark:text-white/12"
                  strokeDasharray={ratio === 0 ? undefined : '3 3'}
                />
                {(!allZero || ratio === 0) && (
                  <text
                    x="26"
                    y={y + 3}
                    textAnchor="end"
                    className="fill-[#786B5E] dark:fill-[#A89D93] text-[9px] tabular-nums"
                  >
                    {formatAxisTick(allZero && ratio > 0 ? 0 : tickVal)}
                  </text>
                )}
              </g>
            );
          })}

          {effectiveData.map((d, idx) => {
            const gx = groupStarts[idx] ?? 44 + idx * 108;
            const budgetH = rawMax > 0 ? (d.budgetInr / maxVal) * chartH : 0;
            const investH = rawMax > 0 ? (d.investedInr / maxVal) * chartH : 0;
            const isActive = hoveredMonth === d.month;
            const isDimmed = hoveredMonth !== null && !isActive;

            return (
              <g
                key={d.month}
                style={{
                  opacity: isDimmed ? 0.45 : 1,
                  transition: 'opacity 150ms ease',
                }}
              >
                {/* Translucent Warm Amber Halo Ring around active month group */}
                {isActive && (
                  <ellipse
                    cx={gx + 34}
                    cy={yBase + 3}
                    rx="44"
                    ry="9"
                    fill="#F97316"
                    fillOpacity="0.18"
                    stroke="#FB923C"
                    strokeOpacity="0.50"
                    strokeWidth="1.2"
                    pointerEvents="none"
                  />
                )}

                {/* Ground Shadow */}
                <ellipse
                  cx={gx + 34}
                  cy={yBase + 3}
                  rx="36"
                  ry="5"
                  fill="#181310"
                  fillOpacity={isActive ? '0.24' : '0.12'}
                  pointerEvents="none"
                />

                {/* Budget 3D Column (Warm Orange) */}
                <IsometricPrism
                  x={gx}
                  yBottom={yBase}
                  width={26}
                  height={budgetH}
                  depthX={10}
                  depthY={7}
                  frontColor="#F97316"
                  sideColor="#C2410C"
                  topColor="#FB923C"
                  active={isActive}
                  onEnter={(e) => {
                    if (e.pointerType === 'mouse') setHoveredMonth(d.month);
                  }}
                  onTap={(e) => {
                    e.stopPropagation();
                    setHoveredMonth((prev) => (prev === d.month ? null : d.month));
                  }}
                />

                {/* Invested 3D Column (Emerald Growth) */}
                <IsometricPrism
                  x={gx + 34}
                  yBottom={yBase}
                  width={26}
                  height={investH}
                  depthX={10}
                  depthY={7}
                  frontColor="#10B981"
                  sideColor="#047857"
                  topColor="#34D399"
                  active={isActive}
                  onEnter={(e) => {
                    if (e.pointerType === 'mouse') setHoveredMonth(d.month);
                  }}
                  onTap={(e) => {
                    e.stopPropagation();
                    setHoveredMonth((prev) => (prev === d.month ? null : d.month));
                  }}
                />

                <text
                  x={gx + 32}
                  y={yBase + 20}
                  textAnchor="middle"
                  className={`text-[11px] font-semibold ${
                    isActive
                      ? 'fill-[#EA580C] dark:fill-[#FB923C]'
                      : 'fill-[#52473E] dark:fill-[#C6BDB4]'
                  }`}
                >
                  {d.month}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Clean Legend */}
      <div className="mt-1 flex items-center justify-center gap-6 text-xs text-[#52473E] dark:text-[#D6CEC5]">
        <span className="inline-flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#F97316]" aria-hidden="true" />
          <span>Monthly Budget</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" aria-hidden="true" />
          <span>Invested</span>
        </span>
      </div>
    </div>
  );
}
