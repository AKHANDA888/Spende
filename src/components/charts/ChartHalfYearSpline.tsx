import { useId, useState } from 'react';
import {
  buildCubicSplineSegments,
  formatInr,
  getNiceAxisTicks,
  type HalfYearSplinePoint,
} from '../../utils/spendy';

function formatAxisTick(val: number): string {
  if (val <= 0) return '₹0';
  if (val < 1000) return formatInr(val);
  return `₹${Math.round(val / 1000)}k`;
}

interface ChartHalfYearSplineProps {
  points: HalfYearSplinePoint[];
}

function segmentsToPath(
  segments: ReturnType<typeof buildCubicSplineSegments>
): string {
  if (segments.length === 0) return '';
  const first = segments[0];
  const cmds = [`M ${first.startX.toFixed(2)} ${first.startY.toFixed(2)}`];
  for (const s of segments) {
    cmds.push(
      `C ${s.cp1x.toFixed(2)} ${s.cp1y.toFixed(2)}, ${s.cp2x.toFixed(2)} ${s.cp2y.toFixed(2)}, ${s.endX.toFixed(2)} ${s.endY.toFixed(2)}`
    );
  }
  return cmds.join(' ');
}

export function ChartHalfYearSpline({ points }: ChartHalfYearSplineProps) {
  const uid = useId();
  const orangeAreaGradId = `${uid}-splineOrangeArea`;
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const safePoints: HalfYearSplinePoint[] =
    points.length > 0
      ? points
      : [
          {
            monthKey: 'now',
            month: 'Now',
            earningsInr: 0,
            expensesInr: 0,
            isProjected: false,
            hasRecordedData: false,
          },
        ];

  // Default focus on latest historical peak (index 2 if >= 4 points, else last actual)
  const lastActualIdx = Math.max(
    0,
    safePoints.reduce((acc, p, idx) => (!p.isProjected ? idx : acc), 0)
  );
  const defaultFocusIdx = safePoints.length >= 4 ? Math.max(0, lastActualIdx - 1) : lastActualIdx;
  const activeIdx = hoveredIdx ?? selectedIdx ?? defaultFocusIdx;

  const allVals = safePoints.flatMap((p) => [p.earningsInr, p.expensesInr]);
  const rawMax = Math.max(...allVals, 0);
  const isEmpty = rawMax === 0;

  const rawMin = isEmpty ? 0 : Math.max(0, Math.min(...allVals) * 0.45);
  const axisTicks = getNiceAxisTicks(rawMin, isEmpty ? 1000 : rawMax * 1.12);
  const maxVal = axisTicks.max;
  const minVal = axisTicks.min;
  const span = Math.max(1, maxVal - minVal);

  const width = 520;
  const colPad = safePoints.length > 1 ? 42 : width / 2;
  const leftPad = 56;
  const rightPad = 24;
  const topPad = 42;
  const bottomY = 154;
  const plotH = bottomY - topPad;
  const plotW = width - leftPad - rightPad;

  const earningCoords = safePoints.map((pt, i) => {
    const x =
      safePoints.length === 1
        ? leftPad
        : leftPad + (i / (safePoints.length - 1)) * plotW;
    const y = isEmpty
      ? bottomY - 14
      : bottomY - ((pt.earningsInr - minVal) / span) * plotH;
    return { x, y };
  });

  const expenseCoords = safePoints.map((pt, i) => {
    const x =
      safePoints.length === 1
        ? leftPad
        : leftPad + (i / (safePoints.length - 1)) * plotW;
    const y = isEmpty
      ? bottomY - 4
      : bottomY - ((pt.expensesInr - minVal) / span) * plotH;
    return { x, y };
  });

  const earningSegs = buildCubicSplineSegments(earningCoords, 0.22);
  const expenseSegs = buildCubicSplineSegments(expenseCoords, 0.22);

  // Split segments at the boundary between actual (solid) and projected (dashed)
  const firstProjectedPointIdx = safePoints.findIndex((p) => p.isProjected);
  const solidSegCount =
    firstProjectedPointIdx === -1
      ? earningSegs.length
      : Math.max(0, firstProjectedPointIdx - 1);

  const earningActualPath = segmentsToPath(earningSegs.slice(0, solidSegCount));
  const earningProjectedPath = segmentsToPath(earningSegs.slice(solidSegCount));

  const expenseActualPath = segmentsToPath(expenseSegs.slice(0, solidSegCount));
  const expenseProjectedPath = segmentsToPath(expenseSegs.slice(solidSegCount));

  const earningFullPath = segmentsToPath(earningSegs);
  const areaBottomY = bottomY + 6;
  const orangeAreaPath =
    earningCoords.length >= 2 && !isEmpty
      ? `${earningFullPath} L ${earningCoords[earningCoords.length - 1].x.toFixed(2)} ${areaBottomY} L ${earningCoords[0].x.toFixed(2)} ${areaBottomY} Z`
      : '';

  const activePoint = safePoints[activeIdx] ?? safePoints[0];
  const activeCoord = earningCoords[activeIdx] ?? { x: leftPad, y: bottomY };
  const clampedPctX = Math.max(18, Math.min(82, (activeCoord.x / width) * 100));
  const clampedPctY = Math.max(4, Math.min(54, ((activeCoord.y - 38) / 168) * 100));

  return (
    <div
      className="relative w-full select-none"
      onMouseLeave={() => setHoveredIdx(null)}
    >
      {/* Clean Legend Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
        <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6]">
          6-month Earnings vs. Expenses trend
        </p>
        <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-[11px] font-semibold">
          <span className="inline-flex items-center gap-1.5 text-[#181310] dark:text-[#FAF8F5]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#F97316]" aria-hidden="true" />
            <span>Earnings</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#52473E] dark:text-[#D6CEC5]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#52473E] dark:bg-[#E7E2DC]" aria-hidden="true" />
            <span>Expenses</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#6B5E53] dark:text-[#A89D93]">
            <span className="w-3.5 border-t border-dashed border-current" aria-hidden="true" />
            <span>Projected</span>
          </span>
        </div>
      </div>

      <div className="relative">
        {/* Floating Pill Annotation Badge */}
        {!isEmpty && (
          <div
            role="status"
            data-testid="spline-tooltip-badge"
            style={{
              left: `${clampedPctX}%`,
              top: `${clampedPctY}%`,
              transform: 'translate(-50%, 0)',
            }}
            className="absolute z-10 px-3 py-1.5 rounded-full bg-[#1F1813]/92 dark:bg-[#1E1712]/92 border border-white/20 shadow-lg pointer-events-none transition-all duration-200 ease-out whitespace-nowrap"
          >
            {!activePoint.hasRecordedData && !activePoint.isProjected ? (
              <div className="flex items-center gap-2 text-[11px]">
                <span className="font-semibold text-[#EAE4DC]">{activePoint.month}</span>
                <span className="text-white/40" aria-hidden="true">·</span>
                <span className="font-medium text-[#B8AFA6]">No records</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-[11px] tabular-nums">
                <span className="font-semibold text-[#D6CEC5]">{activePoint.month}</span>
                <span className="text-white/40" aria-hidden="true">·</span>
                <span className="font-bold text-white">
                  {formatInr(activePoint.earningsInr)}
                </span>
                <span className="text-white/40" aria-hidden="true">·</span>
                <span className="font-medium text-[#E7E2DC]">
                  Exp {formatInr(activePoint.expensesInr)}
                </span>
                {activePoint.isProjected && (
                  <span className="text-[10px] font-semibold text-[#FDBA74]">
                    Projected
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {isEmpty && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
            <span className="px-3 py-1.5 rounded-xl glass-subpanel text-[11px] font-medium text-[#6B5E53] dark:text-[#B8AFA6]">
              Set monthly income and expenses to visualize your 6-month trend
            </span>
          </div>
        )}

        <svg
          viewBox="0 0 520 166"
          className="w-full h-auto block"
          role="img"
          aria-label="Multi-series smoothed spline line chart comparing half-year earnings and expenses with projected dashed months"
          onClick={() => setSelectedIdx(null)}
        >
          <defs>
            <linearGradient id={orangeAreaGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F97316" stopOpacity="0.30" />
              <stop offset="72%" stopColor="#F97316" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#F97316" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Subtle Y-Axis Ticks & Reference Gridlines */}
          {[
            { ratio: 0, val: axisTicks.min },
            { ratio: 0.5, val: axisTicks.mid },
            { ratio: 1, val: axisTicks.max },
          ].map(({ ratio, val }) => {
            const y = bottomY - ratio * plotH;
            return (
              <g key={ratio} pointerEvents="none">
                <line
                  x1={leftPad}
                  y1={y}
                  x2={width - rightPad}
                  y2={y}
                  stroke="currentColor"
                  className="text-[#181310]/10 dark:text-white/10"
                  strokeDasharray={ratio === 0 ? undefined : '3 3'}
                />
                {(!isEmpty || ratio === 0) && (
                  <text
                    x={leftPad - 8}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-[#786B5E] dark:fill-[#A89D93] text-[10px] tabular-nums"
                  >
                    {formatAxisTick(isEmpty ? 0 : val)}
                  </text>
                )}
              </g>
            );
          })}

          {/* Subtle Vertical Orange Gradient Fill Under Earnings Curve */}
          {orangeAreaPath && (
            <path d={orangeAreaPath} fill={`url(#${orangeAreaGradId})`} pointerEvents="none" />
          )}

          {/* Series 2 (Expenses): Light Grey/White Solid -> Dashed */}
          {expenseActualPath && (
            <path
              d={expenseActualPath}
              fill="none"
              stroke="currentColor"
              className="text-[#52473E] dark:text-[#EAE4DC]"
              strokeOpacity={isEmpty ? 0.3 : 0.86}
              strokeWidth="2.1"
              strokeLinecap="round"
              pointerEvents="none"
            />
          )}
          {expenseProjectedPath && (
            <path
              d={expenseProjectedPath}
              fill="none"
              stroke="currentColor"
              className="text-[#52473E] dark:text-[#EAE4DC]"
              strokeOpacity={isEmpty ? 0.25 : 0.72}
              strokeWidth="2.1"
              strokeDasharray="5 5"
              strokeLinecap="round"
              pointerEvents="none"
            />
          )}

          {/* Series 1 (Earnings): Warm Orange Solid -> Dashed */}
          {earningActualPath && (
            <path
              d={earningActualPath}
              fill="none"
              stroke="#F97316"
              strokeOpacity={isEmpty ? 0.35 : 1}
              strokeWidth="2.4"
              strokeLinecap="round"
              pointerEvents="none"
            />
          )}
          {earningProjectedPath && (
            <path
              d={earningProjectedPath}
              fill="none"
              stroke="#FB923C"
              strokeOpacity={isEmpty ? 0.28 : 0.85}
              strokeWidth="2.4"
              strokeDasharray="5 5"
              strokeLinecap="round"
              pointerEvents="none"
            />
          )}

          {/* Focused Node Ringed Marker + Interactive Month Hit Targets */}
          {safePoints.map((pt, idx) => {
            const earnPt = earningCoords[idx];
            const expPt = expenseCoords[idx];
            const isActive = idx === activeIdx;

            return (
              <g
                key={pt.monthKey}
                className="cursor-pointer"
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') setHoveredIdx(idx);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedIdx(idx);
                }}
              >
                {/* Invisible generous vertical column hit-target */}
                <rect
                  x={earnPt.x - colPad}
                  y={topPad - 14}
                  width={colPad * 2}
                  height={bottomY - topPad + 24}
                  fill="transparent"
                />

                {!isEmpty && isActive && (
                  <>
                    {/* Soft translucent halo ring */}
                    <circle
                      cx={earnPt.x}
                      cy={earnPt.y}
                      r={10}
                      fill="#F97316"
                      fillOpacity="0.20"
                      pointerEvents="none"
                    />
                    {/* Crisp ringed dot marker matching reference focus node */}
                    <circle
                      cx={earnPt.x}
                      cy={earnPt.y}
                      r={4.5}
                      className="fill-[#FAF8F5] dark:fill-[#1A1410]"
                      stroke="#F97316"
                      strokeWidth="2.5"
                      pointerEvents="none"
                    />
                    {/* Subtle secondary marker on Expense line for active comparison */}
                    <circle
                      cx={expPt.x}
                      cy={expPt.y}
                      r={3.2}
                      className="fill-[#52473E] dark:fill-[#EAE4DC]"
                      pointerEvents="none"
                    />
                  </>
                )}
              </g>
            );
          })}
        </svg>

        {/* X-Axis Month Labels aligned with plot area */}
        <div
          className="grid gap-1 mt-1 pl-[9%] pr-[3%]"
          style={{ gridTemplateColumns: `repeat(${safePoints.length}, minmax(0, 1fr))` }}
        >
          {safePoints.map((pt, idx) => {
            const isActive = idx === activeIdx;
            return (
              <button
                key={pt.monthKey}
                type="button"
                data-testid={`spline-month-${pt.monthKey}`}
                aria-pressed={isActive}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') setHoveredIdx(idx);
                }}
                onClick={() => setSelectedIdx((prev) => (prev === idx ? null : idx))}
                className={`min-h-[36px] text-[11px] font-semibold rounded-lg transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[#EA580C] dark:text-[#FB923C]'
                    : pt.isProjected
                      ? 'text-[#8A7D72] dark:text-[#8F8479] hover:text-[#52473E] dark:hover:text-[#D6CEC5]'
                      : 'text-[#52473E] dark:text-[#C6BDB4] hover:text-[#181310] dark:hover:text-[#FAF8F5]'
                }`}
              >
                {pt.month}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
