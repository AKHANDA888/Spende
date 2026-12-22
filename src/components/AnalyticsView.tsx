import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Info,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  formatInr,
  formatMonthLabel,
  formatScorePoints,
  summaryReportToCsv,
  transactionsToCsv,
  type SpendyCategoryBudget,
  type SpendyProfile,
  type SpendySummary,
  type SpendyTransaction,
} from '../utils/spendy';
import type { SpendyView } from './AppShell';
import { MonthSwitcherBar } from './MonthSwitcherBar';

interface AnalyticsViewProps {
  profile: SpendyProfile;
  summary: SpendySummary;
  transactions: SpendyTransaction[];
  budgets: SpendyCategoryBudget[];
  selectedMonthKey: string;
  currentMonthKey: string;
  isSignedIn: boolean;
  onShiftMonth: (delta: number) => void;
  onResetToCurrentMonth: () => void;
  onNavigate: (view: SpendyView) => void;
  onExportSummaryCsv?: (monthKey: string) => void;
  onExportTransactionsCsv?: (monthKey: string) => void;
}

function downloadCsvFile(filename: string, csvText: string): void {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatRatioPct(val: number | null, signed = false): string {
  if (val === null || !Number.isFinite(val)) return 'N/A';
  const sign = signed && val > 0 ? '+' : '';
  return `${sign}${val.toFixed(1)}%`;
}

export function AnalyticsView({
  profile,
  summary,
  transactions,
  budgets,
  selectedMonthKey,
  currentMonthKey,
  isSignedIn,
  onShiftMonth,
  onResetToCurrentMonth,
  onNavigate,
  onExportSummaryCsv,
  onExportTransactionsCsv,
}: AnalyticsViewProps) {
  const hs = summary.healthScore;
  const healthBandBadge = !hs.available
    ? 'bg-[#181310]/8 dark:bg-white/10 text-[#6B5E53] dark:text-[#B8AFA6]'
    : hs.band === 'Excellent'
      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
      : hs.band === 'Good'
        ? 'bg-orange-500/15 text-[#EA580C] dark:text-[#FDBA74]'
        : hs.band === 'Needs Attention'
          ? 'bg-amber-500/18 text-amber-800 dark:text-amber-300'
          : 'bg-red-500/15 text-red-700 dark:text-red-300';

  const totalCategorizedSpend =
    summary.ratios.essentialSpendingInr + summary.ratios.discretionarySpendingInr;
  const essentialShare =
    totalCategorizedSpend > 0
      ? Math.round((summary.ratios.essentialSpendingInr / totalCategorizedSpend) * 100)
      : 0;
  const discretionaryShare = totalCategorizedSpend > 0 ? Math.max(0, 100 - essentialShare) : 0;

  const activeMonthTxs = transactions.filter((t) => t.txDate.startsWith(selectedMonthKey));

  const ratioCards = [
    {
      label: 'Savings Rate',
      value: formatRatioPct(summary.ratios.savingsRatePct),
      formula: '(Income − Expenses) / Income',
      baseline: 'Target ≥ 20%',
      tone:
        summary.ratios.savingsRatePct === null
          ? 'text-[#6B5E53] dark:text-[#A89D93]'
          : summary.ratios.savingsRatePct >= 20
            ? 'text-emerald-700 dark:text-emerald-400'
            : 'text-[#EA580C] dark:text-[#FB923C]',
    },
    {
      label: 'Budget Utilization',
      value: formatRatioPct(summary.ratios.budgetUtilizationPct),
      formula: 'Living Expenses / Budget Target',
      baseline: 'Healthy ≤ 85%',
      tone:
        summary.ratios.budgetUtilizationPct === null
          ? 'text-[#6B5E53] dark:text-[#A89D93]'
          : summary.ratios.budgetUtilizationPct > 100
            ? 'text-red-600 dark:text-red-400'
            : 'text-[#181310] dark:text-[#FAF8F5]',
    },
    {
      label: 'Income Growth (MoM)',
      value: formatRatioPct(summary.ratios.incomeGrowthPct, true),
      formula: 'vs ' + formatMonthLabel(summary.previousMonthKey),
      baseline: 'Positive preferred',
      tone:
        summary.ratios.incomeGrowthPct === null
          ? 'text-[#6B5E53] dark:text-[#A89D93]'
          : summary.ratios.incomeGrowthPct >= 0
            ? 'text-emerald-700 dark:text-emerald-400'
            : 'text-[#EA580C] dark:text-[#FB923C]',
    },
    {
      label: 'Expense Growth (MoM)',
      value: formatRatioPct(summary.ratios.expenseGrowthPct, true),
      formula: 'vs ' + formatMonthLabel(summary.previousMonthKey),
      baseline: 'Stable or lower',
      tone:
        summary.ratios.expenseGrowthPct === null
          ? 'text-[#6B5E53] dark:text-[#A89D93]'
          : summary.ratios.expenseGrowthPct <= 0
            ? 'text-emerald-700 dark:text-emerald-400'
            : 'text-[#EA580C] dark:text-[#FB923C]',
    },
    {
      label: 'Savings Growth (MoM)',
      value: formatRatioPct(summary.ratios.savingsGrowthPct, true),
      formula: 'Monthly Savings MoM delta',
      baseline: 'Compounding pace',
      tone:
        summary.ratios.savingsGrowthPct === null
          ? 'text-[#6B5E53] dark:text-[#A89D93]'
          : summary.ratios.savingsGrowthPct >= 0
            ? 'text-emerald-700 dark:text-emerald-400'
            : 'text-red-600 dark:text-red-400',
    },
    {
      label: 'Essential Spending Ratio',
      value: formatRatioPct(summary.ratios.essentialRatioPct),
      formula: 'Groceries + Rent/Bills + Commute',
      baseline: 'Core needs share',
      tone: 'text-[#181310] dark:text-[#FAF8F5]',
    },
    {
      label: 'Discretionary Ratio',
      value: formatRatioPct(summary.ratios.discretionaryRatioPct),
      formula: 'Dining + Entertainment + Shopping',
      baseline: 'Keep ≤ 30%',
      tone:
        summary.ratios.discretionaryRatioPct !== null && summary.ratios.discretionaryRatioPct > 35
          ? 'text-[#EA580C] dark:text-[#FB923C]'
          : 'text-[#181310] dark:text-[#FAF8F5]',
    },
    {
      label: 'Investment Allocation',
      value: formatRatioPct(summary.ratios.investmentAllocationPct),
      formula: 'Portfolio / (Portfolio + Liquid Cash)',
      baseline: 'Long-term wealth weight',
      tone: 'text-[#EA580C] dark:text-[#FB923C]',
    },
  ];

  return (
    <div className="space-y-6">
      <MonthSwitcherBar
        selectedMonthKey={selectedMonthKey}
        currentMonthKey={currentMonthKey}
        onShiftMonth={onShiftMonth}
        onResetToCurrent={onResetToCurrentMonth}
      />

      {/* Financial Health Score Methodology & Recommendations */}
      <section
        aria-label="Financial Health Score Breakdown"
        className="glass-panel-featured rounded-3xl p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#EA580C] dark:text-[#FB923C]">
              Methodology &amp; Diagnostics
            </p>
            <h2 className="text-xl font-extrabold tracking-[-0.025em] text-[#181310] dark:text-[#FAF8F5] mt-0.5">
              Financial Health Score
            </h2>
            <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6] mt-1">
              Weighted across Savings Rate (35%), Budget Discipline (30%), Spending Mix (20%), and Investment Momentum (15%)
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="glass-subpanel rounded-2xl px-4 py-2.5 flex items-baseline gap-1.5 tabular-nums">
              <span className="text-2xl font-extrabold text-[#181310] dark:text-[#FAF8F5]">
                {hs.available && hs.score !== null ? hs.score : '—'}
              </span>
              <span className="text-xs font-semibold text-[#6B5E53] dark:text-[#B8AFA6]">/ 100</span>
            </div>
            <span className={`px-3 py-1.5 rounded-xl text-xs font-bold ${healthBandBadge}`}>
              {hs.band}
            </span>
          </div>
        </div>

        {!hs.available ? (
          <div className="glass-subpanel rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-bold text-[#181310] dark:text-[#FAF8F5]">
                Insufficient Data for {formatMonthLabel(selectedMonthKey)}
              </p>
              <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6]">{hs.reason}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('budgets')}
              className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-[#F97316] to-[#EA580C] text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              Configure Budgets →
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {hs.components.map((comp) => {
                const pct = Math.round((comp.score / comp.maxScore) * 100);
                return (
                  <div key={comp.id} className="glass-subpanel rounded-2xl p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#181310] dark:text-[#FAF8F5]">
                        {comp.label}
                      </span>
                      <span className="text-sm font-extrabold text-[#EA580C] dark:text-[#FB923C] tabular-nums">
                        {comp.score}/{comp.maxScore}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#181310]/10 dark:bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#F97316] to-[#FB923C]"
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-[#6B5E53] dark:text-[#B8AFA6]">{comp.detail}</p>
                  </div>
                );
              })}
            </div>

            <div className="lg:col-span-5 glass-subpanel rounded-2xl p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h3 className="text-xs font-bold uppercase tracking-[0.06em] text-[#6B5E53] dark:text-[#B8AFA6]">
                    Actionable Recommendations
                  </h3>
                  {hs.delta !== null && (
                    <span className="text-xs font-bold text-[#EA580C] dark:text-[#FB923C] tabular-nums">
                      {formatScorePoints(hs.delta)} MoM
                    </span>
                  )}
                </div>
                <ol className="space-y-2">
                  {hs.recommendations.map((rec, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2.5 text-xs text-[#52473E] dark:text-[#D6CEC5] leading-relaxed"
                    >
                      <span className="w-5 h-5 rounded-md bg-orange-500/15 text-[#EA580C] dark:text-[#FB923C] font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                        {i + 1}
                      </span>
                      <span>{rec}</span>
                    </li>
                  ))}
                </ol>
              </div>
              <p className="text-[11px] text-[#6B5E53] dark:text-[#A89D93] pt-2 border-t border-[#181310]/10 dark:border-white/10">
                Scored strictly from recorded {formatMonthLabel(selectedMonthKey)} transactions and {budgets.length} category caps.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* All 8 Financial Ratios Grid */}
      <section aria-label="8 Financial Ratios" className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#EA580C] dark:text-[#FB923C]" aria-hidden="true" />
            <h2 className="text-lg font-extrabold tracking-[-0.025em] text-[#181310] dark:text-[#FAF8F5]">
              All 8 Financial Ratios
            </h2>
          </div>
          <span className="text-xs text-[#6B5E53] dark:text-[#B8AFA6] tabular-nums">
            Total Financial Assets: <strong className="text-[#181310] dark:text-[#FAF8F5]">{formatInr(summary.ratios.totalFinancialAssetsInr)}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {ratioCards.map((card) => (
            <article key={card.label} className="glass-subpanel rounded-2xl p-4 space-y-1.5">
              <p className="text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5]">
                {card.label}
              </p>
              <p className={`text-2xl font-extrabold tabular-nums tracking-[-0.02em] ${card.tone}`}>
                {card.value}
              </p>
              <p className="text-[11px] text-[#6B5E53] dark:text-[#B8AFA6]">{card.formula}</p>
              <p className="text-[11px] font-medium text-[#8A7D72] dark:text-[#A89D93]">
                {card.baseline}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Essential vs Discretionary Bar + Category MoM Comparison Table */}
      <section
        aria-label="Essential vs Discretionary analysis and category MoM comparison"
        className="glass-panel rounded-3xl p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#6B5E53] dark:text-[#B8AFA6]">
              Spending Behavior Analysis
            </p>
            <h2 className="text-lg font-extrabold tracking-[-0.025em] text-[#181310] dark:text-[#FAF8F5] mt-0.5">
              Essential vs. Discretionary &amp; Category MoM Trends
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('budgets')}
            className="group min-h-[40px] text-xs font-semibold text-[#EA580C] dark:text-[#FB923C] hover:underline inline-flex items-center gap-1"
          >
            <span>Adjust category limits</span>
            <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
          </button>
        </div>

        <div className="glass-subpanel rounded-2xl p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#181310] dark:text-[#FAF8F5]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#52473E] dark:bg-[#D6CEC5]" aria-hidden="true" />
                Essential: {formatInr(summary.ratios.essentialSpendingInr)} ({formatRatioPct(summary.ratios.essentialRatioPct)})
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#EA580C] dark:text-[#FB923C]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#F97316]" aria-hidden="true" />
                Discretionary: {formatInr(summary.ratios.discretionarySpendingInr)} ({formatRatioPct(summary.ratios.discretionaryRatioPct)})
              </span>
            </div>
            <span className="text-[#6B5E53] dark:text-[#B8AFA6] tabular-nums">
              Total Living Spend: {formatInr(summary.totalSpentInr)}
            </span>
          </div>
          <div className="h-3 w-full rounded-full bg-[#181310]/10 dark:bg-white/10 overflow-hidden flex gap-0.5 p-0.5">
            {totalCategorizedSpend > 0 ? (
              <>
                <div
                  className="h-full rounded-full bg-[#52473E] dark:bg-[#D6CEC5] transition-all duration-500"
                  style={{ width: `${Math.max(4, essentialShare)}%` }}
                />
                <div
                  className="h-full rounded-full bg-[#F97316] transition-all duration-500"
                  style={{ width: `${Math.max(4, discretionaryShare)}%` }}
                />
              </>
            ) : (
              <div className="h-full w-full" />
            )}
          </div>
        </div>

        {/* Mobile stacked cards (avoids horizontal scroll at 390px) */}
        <div className="sm:hidden space-y-2.5" data-testid="category-mom-mobile-cards">
          {summary.categorySummaries.map((cat) => (
            <div
              key={cat.category}
              className="glass-subpanel rounded-2xl p-3.5 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#181310] dark:text-[#FAF8F5] truncate">
                    {cat.label}
                  </p>
                  <span
                    className={`mt-1 inline-block px-2 py-0.5 rounded-md text-[10px] font-bold ${
                      cat.isEssential
                        ? 'bg-[#181310]/8 dark:bg-white/10 text-[#52473E] dark:text-[#D6CEC5]'
                        : 'bg-orange-500/14 text-[#EA580C] dark:text-[#FB923C]'
                    }`}
                  >
                    {cat.isEssential ? 'Essential' : 'Discretionary'}
                  </span>
                </div>
                <div className="text-right tabular-nums shrink-0">
                  <p className="text-sm font-extrabold text-[#181310] dark:text-[#FAF8F5]">
                    {formatInr(cat.spentInr)}
                  </p>
                  <p
                    className={`text-xs font-semibold ${
                      cat.momChangePct === null
                        ? 'text-[#8A7D72] dark:text-[#A89D93]'
                        : cat.momChangePct <= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-[#EA580C] dark:text-[#FB923C]'
                    }`}
                  >
                    {cat.momChangePct === null
                      ? 'No prior month'
                      : `${cat.momChangePct > 0 ? '+' : ''}${cat.momChangePct.toFixed(1)}% MoM`}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#181310]/8 dark:border-white/10 text-xs text-[#6B5E53] dark:text-[#B8AFA6] tabular-nums">
                <span>Budget {formatInr(cat.limitInr)}</span>
                <span>Prev {formatInr(cat.prevSpentInr)}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop & tablet table */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#181310]/10 dark:border-white/10 text-[11px] font-bold uppercase tracking-[0.06em] text-[#6B5E53] dark:text-[#B8AFA6]">
                <th className="py-2.5 pr-3">Category</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3 text-right">Spent</th>
                <th className="py-2.5 px-3 text-right">Budget</th>
                <th className="py-2.5 px-3 text-right">Prev Month</th>
                <th className="py-2.5 pl-3 text-right">MoM Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#181310]/8 dark:divide-white/10 text-xs tabular-nums">
              {summary.categorySummaries.map((cat) => (
                <tr key={cat.category} className="hover:bg-white/35 dark:hover:bg-white/[0.03]">
                  <td className="py-3 pr-3 font-semibold text-[#181310] dark:text-[#FAF8F5]">
                    {cat.label}
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        cat.isEssential
                          ? 'bg-[#181310]/8 dark:bg-white/10 text-[#52473E] dark:text-[#D6CEC5]'
                          : 'bg-orange-500/14 text-[#EA580C] dark:text-[#FB923C]'
                      }`}
                    >
                      {cat.isEssential ? 'Essential' : 'Discretionary'}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-[#181310] dark:text-[#FAF8F5]">
                    {formatInr(cat.spentInr)}
                  </td>
                  <td className="py-3 px-3 text-right text-[#6B5E53] dark:text-[#B8AFA6]">
                    {formatInr(cat.limitInr)}
                  </td>
                  <td className="py-3 px-3 text-right text-[#6B5E53] dark:text-[#B8AFA6]">
                    {formatInr(cat.prevSpentInr)}
                  </td>
                  <td
                    className={`py-3 pl-3 text-right font-semibold ${
                      cat.momChangePct === null
                        ? 'text-[#8A7D72] dark:text-[#A89D93]'
                        : cat.momChangePct <= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-[#EA580C] dark:text-[#FB923C]'
                    }`}
                  >
                    {cat.momChangePct === null
                      ? 'N/A'
                      : `${cat.momChangePct > 0 ? '+' : ''}${cat.momChangePct.toFixed(1)}%`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Complete Smart Insights + Reports & CSV Exports */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <article
          aria-label="Complete Smart Insights Feed"
          className="lg:col-span-7 glass-panel rounded-3xl p-5 sm:p-6 space-y-4"
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#6B5E53] dark:text-[#B8AFA6]">
              Full Diagnostic Feed
            </p>
            <h2 className="text-lg font-extrabold tracking-[-0.025em] text-[#181310] dark:text-[#FAF8F5] mt-0.5">
              All Smart Insights ({summary.insights.length})
            </h2>
          </div>

          <div className="space-y-2.5">
            {summary.insights.map((insight) => {
              const style =
                insight.severity === 'risk'
                  ? {
                      border: 'border-l-red-500',
                      iconBg: 'bg-red-500/14 text-red-600 dark:text-red-400',
                      badge: 'bg-red-500/12 text-red-700 dark:text-red-300',
                      Icon: ShieldAlert,
                    }
                  : insight.severity === 'warning'
                    ? {
                        border: 'border-l-[#F97316]',
                        iconBg: 'bg-orange-500/15 text-[#EA580C] dark:text-[#FB923C]',
                        badge: 'bg-orange-500/14 text-[#EA580C] dark:text-[#FDBA74]',
                        Icon: AlertTriangle,
                      }
                    : insight.severity === 'positive'
                      ? {
                          border: 'border-l-emerald-500',
                          iconBg: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
                          badge: 'bg-emerald-500/14 text-emerald-700 dark:text-emerald-300',
                          Icon: CheckCircle2,
                        }
                      : {
                          border: 'border-l-[#786B5E]',
                          iconBg: 'bg-[#181310]/10 dark:bg-white/10 text-[#52473E] dark:text-[#D6CEC5]',
                          badge: 'bg-[#181310]/8 dark:bg-white/10 text-[#52473E] dark:text-[#D6CEC5]',
                          Icon: Info,
                        };
              const SeverityIcon = style.Icon;
              return (
                <div
                  key={insight.id}
                  className={`glass-subpanel rounded-2xl p-3.5 border-l-4 ${style.border} flex items-start justify-between gap-3`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${style.iconBg}`}
                    >
                      <SeverityIcon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#181310] dark:text-[#FAF8F5]">
                        {insight.title}
                      </p>
                      <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6] mt-0.5 leading-relaxed">
                        {insight.detail}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-bold tabular-nums whitespace-nowrap shrink-0 ${style.badge}`}
                  >
                    {insight.metricLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </article>

        <article
          aria-label="Financial Reports and CSV Exports"
          className="lg:col-span-5 glass-panel-featured rounded-3xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#EA580C] dark:text-[#FB923C]">
                Reports &amp; Exports
              </p>
              <h2 className="text-lg font-extrabold tracking-[-0.025em] text-[#181310] dark:text-[#FAF8F5] mt-0.5">
                Download Financial Statements
              </h2>
            </div>
            <FileSpreadsheet className="w-5 h-5 text-[#EA580C] dark:text-[#FB923C] shrink-0" aria-hidden="true" />
          </div>

          <div className="glass-subpanel rounded-2xl p-4 space-y-2 text-xs text-[#52473E] dark:text-[#D6CEC5]">
            <div className="flex items-center justify-between gap-2">
              <span>Account Holder</span>
              <strong className="text-[#181310] dark:text-[#FAF8F5]">{profile.displayName}</strong>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Reporting Period</span>
              <strong className="text-[#181310] dark:text-[#FAF8F5]">
                {formatMonthLabel(selectedMonthKey)}
              </strong>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Period Ledger Rows</span>
              <strong className="text-[#181310] dark:text-[#FAF8F5] tabular-nums">
                {activeMonthTxs.length} ({transactions.length} total)
              </strong>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Workspace Mode</span>
              <strong className="inline-flex items-center gap-1 text-[#181310] dark:text-[#FAF8F5]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#F97316]" aria-hidden="true" />
                {isSignedIn ? 'Cloud Synced' : 'Local Browser Demo'}
              </strong>
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              data-testid="download-summary-csv"
              onClick={() => {
                if (isSignedIn && onExportSummaryCsv) {
                  onExportSummaryCsv(selectedMonthKey);
                  return;
                }
                downloadCsvFile(`spendy-summary-${selectedMonthKey}.csv`, summaryReportToCsv(summary));
              }}
              className="w-full min-h-[44px] px-4 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-gradient-to-r from-[#F97316] to-[#EA580C] hover:brightness-110 rounded-2xl shadow-md shadow-orange-950/25 active:scale-[0.97] transition-all"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Download Monthly Summary CSV</span>
            </button>

            <button
              type="button"
              data-testid="download-transactions-csv"
              onClick={() => {
                if (isSignedIn && onExportTransactionsCsv) {
                  onExportTransactionsCsv(selectedMonthKey);
                  return;
                }
                downloadCsvFile(
                  `spendy-transactions-${selectedMonthKey}.csv`,
                  transactionsToCsv(transactions)
                );
              }}
              className="w-full min-h-[44px] px-4 inline-flex items-center justify-center gap-2 text-xs font-semibold text-[#181310] dark:text-[#FAF8F5] glass-subpanel hover:bg-white/80 dark:hover:bg-white/12 rounded-2xl active:scale-[0.97] transition-all"
            >
              <Download className="w-3.5 h-3.5 text-[#EA580C] dark:text-[#FB923C]" aria-hidden="true" />
              <span>Download Full Transactions CSV</span>
            </button>
          </div>
        </article>
      </section>
    </div>
  );
}
