import { Calendar, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { formatMonthLabel } from '../utils/spendy';

interface MonthSwitcherBarProps {
  selectedMonthKey: string;
  currentMonthKey: string;
  onShiftMonth: (delta: number) => void;
  onResetToCurrent: () => void;
}

export function MonthSwitcherBar({
  selectedMonthKey,
  currentMonthKey,
  onShiftMonth,
  onResetToCurrent,
}: MonthSwitcherBarProps) {
  const isCurrent = selectedMonthKey === currentMonthKey;

  return (
    <div
      aria-label="Active month selector"
      className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-2xl glass-panel"
    >
      <div className="flex items-center gap-2 text-xs text-[#6B5E53] dark:text-[#B8AFA6]">
        <Calendar className="w-4 h-4 text-[#EA580C] dark:text-[#FB923C] shrink-0" aria-hidden="true" />
        <span className="font-semibold text-[#181310] dark:text-[#FAF8F5]">
          {formatMonthLabel(selectedMonthKey)}
        </span>
        <span
          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
            isCurrent
              ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
              : 'bg-orange-500/15 text-[#EA580C] dark:text-[#FDBA74]'
          }`}
        >
          {isCurrent ? 'Current Month' : 'Historical View'}
        </span>
      </div>

      <div className="flex items-center gap-2">
        {!isCurrent && (
          <button
            type="button"
            onClick={onResetToCurrent}
            className="min-h-[40px] px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#EA580C] dark:text-[#FB923C] glass-subpanel hover:bg-white/80 dark:hover:bg-white/15 rounded-xl active:scale-[0.97] transition-all whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to {formatMonthLabel(currentMonthKey)}</span>
          </button>
        )}

        <div className="inline-flex items-center gap-1 p-0.5 rounded-xl glass-subpanel">
          <button
            type="button"
            onClick={() => onShiftMonth(-1)}
            aria-label="Previous month"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#52473E] dark:text-[#FAF8F5] hover:bg-white/75 dark:hover:bg-white/12 active:scale-[0.95] transition-all"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <span className="px-2 text-xs font-bold tabular-nums text-[#181310] dark:text-[#FAF8F5] min-w-[74px] text-center">
            {formatMonthLabel(selectedMonthKey)}
          </span>
          <button
            type="button"
            disabled={isCurrent}
            onClick={() => onShiftMonth(1)}
            aria-label="Next month"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#52473E] dark:text-[#FAF8F5] hover:bg-white/75 dark:hover:bg-white/12 active:scale-[0.95] transition-all disabled:opacity-35 disabled:pointer-events-none"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
