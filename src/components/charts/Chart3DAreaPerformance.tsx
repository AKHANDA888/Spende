import { useId, useState, type MouseEvent } from 'react';
import { formatInr, getNiceAxisTicks, type PerformancePoint } from '../../utils/spendy';

interface Chart3DAreaPerformanceProps {
  points: PerformancePoint[];
}

function formatAxisTick(val: number): string {
  if (val <= 0) return '₹0';
  if (val < 1000) return formatInr(val);
  return `₹${Math.round(val / 1000)}k`;
}

export function Chart3DAreaPerformance({ points }: Chart3DAreaPerformanceProps) {
  const uid = useId();
  const frontGradId = `${uid}-area3DFront`;
  const backGradId = `${uid}-area3DBack`;
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const safePoints: PerformancePoint[] =
    points.length > 0 ? points : [{ month: 'Now', valueInr: 0, investedInr: 0, growthPercent: 0 }];

  const rawMax = Math.max(...safePoints.map((p) => p.valueInr), 0);
  const isEmpty = rawMax === 0 && safePoints.every((p) => p.investedInr === 0);

  const rawMin = isEmpty ? 0 : Math.max(0, Math.min(...safePoints.map((p) => p.investedInr)) * 0.7);
  const axisTicks = getNiceAxisTicks(rawMin, isEmpty ? 1000 : rawMax * 1.12);
  const maxVal = axisTicks.max;
  const minVal = axisTicks.min;
  const span = Math.max(1, maxVal - minVal);

  const width = 380;
  const leftPad = 48;
  const rightPad = 28;
  const topPad = 24;
  const bottomY = 156;
  const plotH = bottomY - topPad;
  const plotW = width - leftPad - rightPad;

  const coords = safePoints.map((pt, i) => {
    const x =
      safePoints.length === 1
        ? leftPad + plotW / 2
        : leftPad + (i / (safePoints.length - 1)) * plotW;
    const y = isEmpty ? bottomY : bottomY - ((pt.valueInr - minVal) / span) * plotH;
    return { ...pt, x, y };
  });

  const buildCurve = (pts: { x: number; y: number }[], dx = 0, dy = 0) => {
    if (pts.length === 0) return '';
    return pts
      .map((p, idx) => {
        if (idx === 0) return `M ${p.x + dx} ${p.y + dy}`;
        const prev = pts[idx - 1];
        const midX = (prev.x + p.x) / 2 + dx;
        return `C ${midX} ${prev.y + dy}, ${midX} ${p.y + dy}, ${p.x + dx} ${p.y + dy}`;
      })
      .join(' ');
  };

  const frontLine = buildCurve(coords, 0, 0);
  const backLine = buildCurve(coords, 10, -8);

  const frontArea = `${frontLine} L ${coords[coords.length - 1].x} ${bottomY} L ${coords[0].x} ${bottomY} Z`;
  const backArea = `${backLine} L ${coords[coords.length - 1].x + 10} ${bottomY - 8} L ${coords[0].x + 10} ${bottomY - 8} Z`;

  // Extruded 3D crest ribbon connecting front line and back depth line
  const ribbonPath = `${frontLine} L ${coords[coords.length - 1].x + 10} ${coords[coords.length - 1].y - 8} ${coords
    .slice()
    .reverse()
    .map((p, idx, arr) => {
      if (idx === 0) return '';
      const prev = arr[idx - 1];
      const midX = (prev.x + p.x) / 2 + 10;
      return `C ${midX} ${prev.y - 8}, ${midX} ${p.y - 8}, ${p.x + 10} ${p.y - 8}`;
    })
    .join(' ')} Z`;

  const activePoint = activeIdx !== null ? coords[activeIdx] : null;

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
        setActiveIdx(null);
      }}
    >
      {/* Clamped Floating Glassmorphic Tooltip */}
      {activePoint && (
        <div
          role="status"
          className="absolute top-1 left-1/2 -translate-x-1/2 z-20 px-3.5 py-2 rounded-xl glass-tooltip pointer-events-none max-w-[92%]"
        >
          <p className="text-[11px] font-semibold text-[#6B5E53] dark:text-[#B8AFA6]">
            {activePoint.month} Portfolio Value
          </p>
          <p className="text-xs font-bold text-[#181310] dark:text-[#FAF8F5] tabular-nums whitespace-nowrap">
            {formatInr(activePoint.valueInr)} ({activePoint.growthPercent >= 0 ? '+' : ''}
            {activePoint.growthPercent}%)
          </p>
        </div>
      )}

      {isEmpty && (
        <div className="absolute inset-x-12 top-1/2 -translate-y-6 flex justify-center pointer-events-none z-10">
          <span className="px-3 py-1.5 rounded-xl glass-subpanel text-[11px] font-medium text-[#6B5E53] dark:text-[#B8AFA6] text-center">
            Add an investment holding to track 3-month growth
          </span>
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
          viewBox="0 0 396 186"
          className="w-full h-auto overflow-visible"
          role="img"
          aria-label="3D layered 3-month investment portfolio performance area chart"
          onClick={() => setActiveIdx(null)}
        >
          <defs>
            <linearGradient id={frontGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F97316" stopOpacity="0.46" />
              <stop offset="100%" stopColor="#F97316" stopOpacity="0.03" />
            </linearGradient>
            <linearGradient id={backGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#C2410C" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#C2410C" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Reference Y Gridlines */}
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
                  x2={width - rightPad + 10}
                  y2={y}
                  stroke="currentColor"
                  className="text-[#181310]/12 dark:text-white/12"
                  strokeDasharray={ratio === 0 ? undefined : '3 3'}
                />
                {(!isEmpty || ratio === 0) && (
                  <text
                    x={leftPad - 8}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-[#786B5E] dark:fill-[#A89D93] text-[9px] tabular-nums"
                  >
                    {formatAxisTick(isEmpty ? 0 : val)}
                  </text>
                )}
              </g>
            );
          })}

          {!isEmpty && (
            <>
              {/* Back Depth Layer */}
              <path d={backArea} fill={`url(#${backGradId})`} pointerEvents="none" />

              {/* Extruded 3D Crest Ribbon */}
              <path d={ribbonPath} fill="#C2410C" fillOpacity="0.42" pointerEvents="none" />

              {/* Front Area Fill */}
              <path d={frontArea} fill={`url(#${frontGradId})`} pointerEvents="none" />
            </>
          )}

          {/* Crest Line */}
          <path
            d={frontLine}
            fill="none"
            stroke="#F97316"
            strokeOpacity={isEmpty ? 0.35 : 1}
            strokeWidth={isEmpty ? '2' : '2.75'}
            strokeLinecap="round"
            pointerEvents="none"
          />

          {/* Interactive Data Nodes */}
          {coords.map((pt, idx) => {
            const isActive = activeIdx === idx;
            const isDimmed = activeIdx !== null && !isActive;
            return (
              <g
                key={pt.month}
                className="cursor-pointer transition-opacity duration-150"
                style={{ opacity: isDimmed ? 0.45 : 1 }}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') setActiveIdx(idx);
                }}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveIdx((prev) => (prev === idx ? null : idx));
                }}
              >
                {/* Generous invisible hit area for effortless mouse hover and touch */}
                <circle cx={pt.x} cy={pt.y} r={22} fill="transparent" />
                <rect
                  x={pt.x - 28}
                  y={topPad}
                  width={56}
                  height={bottomY - topPad + 28}
                  fill="transparent"
                />
                {isActive && (
                  <>
                    <line
                      x1={pt.x}
                      y1={pt.y}
                      x2={pt.x}
                      y2={bottomY}
                      stroke="#F97316"
                      strokeDasharray="3 3"
                      strokeOpacity="0.7"
                      pointerEvents="none"
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={13}
                      fill="#F97316"
                      fillOpacity="0.22"
                      stroke="#FB923C"
                      strokeOpacity="0.6"
                      strokeWidth="1.2"
                      pointerEvents="none"
                    />
                  </>
                )}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isActive ? 7 : 5}
                  className="fill-[#FAF8F5] dark:fill-[#1A1410]"
                  stroke="#F97316"
                  strokeWidth="2.5"
                  pointerEvents="none"
                />
                <text
                  x={pt.x}
                  y={bottomY + 18}
                  textAnchor="middle"
                  className={`text-[11px] font-semibold ${
                    isActive
                      ? 'fill-[#EA580C] dark:fill-[#FB923C]'
                      : 'fill-[#52473E] dark:fill-[#C6BDB4]'
                  }`}
                >
                  {pt.month}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
