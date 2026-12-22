import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  BellRing,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Info,
  Pencil,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  CATEGORY_LABELS,
  formatDisplayDate,
  formatInr,
  formatScorePoints,
  getRecurringDueStatus,
  type SpendyGoal,
  type SpendyInvestment,
  type SpendyProfile,
  type SpendyRecurringItem,
  type SpendySummary,
  type SpendyTransaction,
} from '../utils/spendy';
import type { SpendyView } from './AppShell';
import { CollapsibleDeleteItem } from './CollapsibleDeleteItem';
import { GoalModal } from './GoalModal';
import { MonthSwitcherBar } from './MonthSwitcherBar';
import { RupeeInput } from './RupeeInput';
import {
  AnimatedNumber,
  AssetBucketBadge,
  CategoryBadge,
  ConfettiBurst,
  RAIL_ACCENT_DOT,
} from './VisualPrimitives';
import { Chart3DAreaPerformance } from './charts/Chart3DAreaPerformance';
import { Chart3DBarCompare } from './charts/Chart3DBarCompare';
import { Chart3DDonut } from './charts/Chart3DDonut';
import { ChartHalfYearSpline } from './charts/ChartHalfYearSpline';

interface OverviewViewProps {
  profile: SpendyProfile;
  summary: SpendySummary;
  transactions: SpendyTransaction[];
  investments: SpendyInvestment[];
  goals: SpendyGoal[];
  recurringItems: SpendyRecurringItem[];
  selectedMonthKey: string;
  currentMonthKey: string;
  isCurrentMonth: boolean;
  daysLeftInMonth: number;
  currentMonthShort: string;
  isSignedIn?: boolean;
  onShiftMonth: (delta: number) => void;
  onResetToCurrentMonth: () => void;
  onNavigate: (view: SpendyView) => void;
  onOpenQuickAdd: () => void;
  onInvestDifference: (investmentId: string, amountInr: number) => Promise<void> | void;
  onSaveGoal: (goal: Omit<SpendyGoal, 'id'>, existingId?: string) => Promise<void> | void;
  onContributeGoal: (goalId: string, addInr: number) => Promise<void> | void;
  onDeleteGoal: (goalId: string) => Promise<void> | void;
  onLogRecurringNow: (item: SpendyRecurringItem) => Promise<void> | void;
}

export function OverviewView({
  profile,
  summary,
  transactions,
  investments,
  goals,
  recurringItems,
  selectedMonthKey,
  currentMonthKey,
  isCurrentMonth,
  daysLeftInMonth,
  currentMonthShort,
  isSignedIn = false,
  onShiftMonth,
  onResetToCurrentMonth,
  onNavigate,
  onOpenQuickAdd,
  onInvestDifference,
  onSaveGoal,
  onContributeGoal,
  onDeleteGoal,
  onLogRecurringNow,
}: OverviewViewProps) {
  const remainingCashInr = Math.max(
    0,
    summary.monthlyIncomeInr - summary.totalSpentInr - summary.investedThisMonthInr
  );
  const needsBudgetSetup = summary.monthlyIncomeInr === 0 && summary.budgetLimitInr === 0;

  const [selectedInvestmentId, setSelectedInvestmentId] = useState(investments[0]?.id ?? '');
  const [transferAmount, setTransferAmount] = useState(() =>
    summary.readyToInvestInr > 0
      ? String(Math.min(summary.readyToInvestInr, 5000))
      : remainingCashInr > 0
        ? String(Math.min(remainingCashInr, 1000))
        : ''
  );
  const [transferError, setTransferError] = useState('');
  const [celebrationMsg, setCelebrationMsg] = useState('');
  const [confettiKey, setConfettiKey] = useState(0);
  const [investing, setInvesting] = useState(false);
  const [upiCopied, setUpiCopied] = useState(false);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SpendyGoal | null>(null);
  const [confirmDeleteGoalId, setConfirmDeleteGoalId] = useState<string | null>(null);
  const [loggingRecId, setLoggingRecId] = useState<string | null>(null);
  const [scoreBreakdownOpen, setScoreBreakdownOpen] = useState(false);

  useEffect(() => {
    if (!upiCopied) return;
    const t = window.setTimeout(() => setUpiCopied(false), 1500);
    return () => window.clearTimeout(t);
  }, [upiCopied]);

  useEffect(() => {
    if (!celebrationMsg) return;
    const t = window.setTimeout(() => setCelebrationMsg(''), 3200);
    return () => window.clearTimeout(t);
  }, [celebrationMsg]);

  useEffect(() => {
    if (!investments.some((inv) => inv.id === selectedInvestmentId)) {
      setSelectedInvestmentId(investments[0]?.id ?? '');
    }
  }, [investments, selectedInvestmentId]);

  useEffect(() => {
    setTransferAmount((prev) => {
      if (remainingCashInr <= 0) {
        return '';
      }
      if (summary.readyToInvestInr > 0 && Number(prev) > summary.readyToInvestInr) {
        return String(summary.readyToInvestInr);
      }
      if (Number(prev) > remainingCashInr) {
        return String(remainingCashInr);
      }
      return prev;
    });
  }, [summary.readyToInvestInr, remainingCashInr]);

  const flowTotal = Math.max(
    1,
    summary.investedThisMonthInr + summary.totalSpentInr + remainingCashInr
  );
  const investedPct = Math.round((summary.investedThisMonthInr / flowTotal) * 100);
  const expensesPct = Math.round((summary.totalSpentInr / flowTotal) * 100);
  const cashLeftPct = Math.max(0, 100 - investedPct - expensesPct);

  const budgetStatusLabel = needsBudgetSetup
    ? 'Setup pending'
    : summary.isOverBudget
      ? 'Over budget'
      : summary.budgetUsedPercent >= 80
        ? 'Near budget'
        : 'On track';

  const handleCopyUpi = () => {
    try {
      const p = navigator.clipboard?.writeText(profile.upiHandle);
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
    } catch {
      // Ignore clipboard failures
    }
    setUpiCopied(true);
  };

  const handleInvestSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setCelebrationMsg('');
    const amountNum = Math.round(Number(transferAmount));
    if (!selectedInvestmentId) {
      setTransferError('Add an investment holding first in Investments.');
      return;
    }
    if (!Number.isFinite(amountNum) || amountNum < 100) {
      setTransferError('Enter at least ₹100 to invest.');
      return;
    }
    if (amountNum > remainingCashInr) {
      setTransferError(`Amount exceeds remaining cash (${formatInr(remainingCashInr)}).`);
      return;
    }

    const surplusBefore = summary.readyToInvestInr;
    setTransferError('');
    setInvesting(true);
    try {
      await onInvestDifference(selectedInvestmentId, amountNum);
      const holdingName =
        investments.find((i) => i.id === selectedInvestmentId)?.name ?? 'Portfolio';
      const remainingAfter = Math.max(0, surplusBefore - amountNum);
      setConfettiKey((k) => k + 1);
      setCelebrationMsg(
        `Invested ${formatInr(amountNum)} into ${holdingName} · ${formatInr(remainingAfter)} surplus left this month`
      );
    } catch {
      setTransferError('Could not complete transfer. Please try again.');
    } finally {
      setInvesting(false);
    }
  };

  const monthFilteredTxs = transactions.filter((t) => t.txDate.startsWith(selectedMonthKey));
  const recentTransactions = [...monthFilteredTxs]
    .sort((a, b) => b.txDate.localeCompare(a.txDate))
    .slice(0, 6);

  const totalGoalsTarget = goals.reduce((s, g) => s + g.targetInr, 0);
  const totalGoalsSaved = goals.reduce((s, g) => s + g.savedInr, 0);
  const overallGoalPct =
    totalGoalsTarget > 0 ? Math.min(100, Math.round((totalGoalsSaved / totalGoalsTarget) * 100)) : 0;

  const dueRecurringCount = recurringItems.filter(
    (item) => item.lastLoggedMonth !== selectedMonthKey
  ).length;

  useEffect(() => {
    if (!confirmDeleteGoalId) return;
    const t = window.setTimeout(() => setConfirmDeleteGoalId(null), 3000);
    return () => window.clearTimeout(t);
  }, [confirmDeleteGoalId]);

  const formatMomBadge = (pct: number | null, invertPolarity = false) => {
    if (pct === null) {
      return {
        text: 'No prior month',
        tone: 'text-[#6B5E53] dark:text-[#A89D93]',
      };
    }
    const sign = pct > 0 ? '+' : '';
    const isGood = invertPolarity ? pct <= 0 : pct >= 0;
    return {
      text: `${sign}${pct.toFixed(1)}% MoM`,
      tone: isGood
        ? 'text-emerald-700 dark:text-emerald-400'
        : 'text-[#EA580C] dark:text-[#FB923C]',
    };
  };

  const incomeMom = formatMomBadge(summary.ratios.incomeGrowthPct, false);
  const expenseMom = formatMomBadge(summary.ratios.expenseGrowthPct, true);
  const savingsMom = formatMomBadge(summary.ratios.savingsGrowthPct, false);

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

  const healthBarFill = !hs.available
    ? 'bg-[#8A7D72]'
    : hs.band === 'Excellent'
      ? 'bg-emerald-500'
      : hs.band === 'Good'
        ? 'bg-[#F97316]'
        : hs.band === 'Needs Attention'
          ? 'bg-amber-500'
          : 'bg-red-500';

  const totalCategorizedSpend =
    summary.ratios.essentialSpendingInr + summary.ratios.discretionarySpendingInr;
  const essentialShare =
    totalCategorizedSpend > 0
      ? Math.round((summary.ratios.essentialSpendingInr / totalCategorizedSpend) * 100)
      : 0;
  const discretionaryShare = totalCategorizedSpend > 0 ? Math.max(0, 100 - essentialShare) : 0;

  return (
    <div className="space-y-6">
      <MonthSwitcherBar
        selectedMonthKey={selectedMonthKey}
        currentMonthKey={currentMonthKey}
        onShiftMonth={onShiftMonth}
        onResetToCurrent={onResetToCurrentMonth}
      />

      {!isSignedIn && (
        <div
          data-testid="demo-workspace-banner"
          className="glass-subpanel rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <div className="flex items-center gap-2 text-[#52473E] dark:text-[#D6CEC5]">
            <span className="w-2 h-2 rounded-full bg-[#F97316] shrink-0" aria-hidden="true" />
            <span>
              <strong className="font-semibold text-[#181310] dark:text-[#FAF8F5]">
                Demo Workspace
              </strong>{' '}
              (Sample ₹ Data) · Stored locally in your browser
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('account')}
            className="font-semibold text-[#EA580C] dark:text-[#FB923C] hover:underline whitespace-nowrap"
          >
            Sync via Cloud →
          </button>
        </div>
      )}

      {/* Tactile Hero Smoked-Obsidian Vault Card + Visual Cash-Flow Rail */}
      <section
        aria-label="Balance and daily safe-to-spend summary"
        className="relative overflow-hidden rounded-3xl glass-vault-card text-white p-5 sm:p-7"
      >
        {/* Subtle decorative warm amber geometric arc rings */}
        <svg
          aria-hidden="true"
          viewBox="0 0 260 260"
          className="pointer-events-none absolute -right-12 -top-16 w-64 h-64 opacity-25"
        >
          <circle cx="130" cy="130" r="115" fill="none" stroke="#FB923C" strokeWidth="1.2" />
          <circle cx="130" cy="130" r="82" fill="none" stroke="#F59E0B" strokeWidth="1" strokeDasharray="6 6" />
          <circle cx="130" cy="130" r="48" fill="none" stroke="#FDE68A" strokeWidth="1.2" />
        </svg>

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-[#D6CEC5]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#FB923C] shrink-0" aria-hidden="true" />
                <span
                  className={`font-medium ${
                    summary.isNegativeCashFlow ? 'text-red-300 font-semibold' : ''
                  }`}
                >
                  {summary.isNegativeCashFlow ? 'Cash Deficit' : 'Total Balance'}
                </span>
              </span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <button
                type="button"
                onClick={handleCopyUpi}
                aria-label={`Copy UPI ID ${profile.upiHandle}`}
                className="inline-flex items-center gap-1 min-h-[28px] px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 font-semibold text-[#FAF8F5] transition-colors active:scale-[0.97]"
              >
                <span>{upiCopied ? 'Copied ✓' : profile.upiHandle}</span>
                {upiCopied ? (
                  <Check className="w-3 h-3 text-[#FB923C]" aria-hidden="true" />
                ) : (
                  <Copy className="w-3 h-3 opacity-75" aria-hidden="true" />
                )}
              </button>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                  summary.isOverBudget
                    ? 'bg-orange-500/20 text-[#FDBA74]'
                    : 'bg-emerald-500/18 text-[#6EE7B7]'
                }`}
              >
                {budgetStatusLabel}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-3">
              <p
                data-testid="kpi-balance"
                className="text-4xl sm:text-[42px] font-extrabold text-white tabular-nums tracking-[-0.035em] leading-none"
              >
                <AnimatedNumber value={summary.totalBalanceInr} />
              </p>
              <span
                data-testid="safe-daily-badge"
                className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold tabular-nums border ${
                  summary.isOverBudget
                    ? 'bg-orange-500/20 border-orange-400/35 text-[#FDBA74]'
                    : 'bg-emerald-500/18 border-emerald-400/30 text-[#A7F3D0]'
                }`}
              >
                Safe-to-Spend: <AnimatedNumber value={summary.safeDailySpendInr} className="ml-1" />/day
              </span>
              <span className="text-xs font-medium text-[#D6CEC5] tabular-nums">
                {isCurrentMonth
                  ? `· ${daysLeftInMonth} days left in ${currentMonthShort}`
                  : `· ${currentMonthShort} completed`}
              </span>
            </div>

            {/* Live 3-Segment Visual Cash-Flow Bar (no nested backdrop-blur inside vault card) */}
            <div className="mt-4 max-w-xl rounded-2xl bg-white/[0.08] border border-white/15 p-3.5">
              <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden flex gap-0.5 p-0.5">
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all duration-500 ease-out"
                  style={{ width: `${Math.max(4, investedPct)}%` }}
                  title={`Invested ${formatInr(summary.investedThisMonthInr)}`}
                />
                <div
                  className="h-full rounded-full bg-[#F97316] transition-all duration-500 ease-out"
                  style={{ width: `${Math.max(4, expensesPct)}%` }}
                  title={`Expenses ${formatInr(summary.totalSpentInr)}`}
                />
                <div
                  className="h-full rounded-full bg-[#E7E2DC]/75 transition-all duration-500 ease-out"
                  style={{ width: `${Math.max(4, cashLeftPct)}%` }}
                  title={`Cash Left ${formatInr(remainingCashInr)}`}
                />
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 sm:grid sm:grid-cols-3 sm:gap-2 text-xs text-[#EAE4DC] tabular-nums">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
                  <span>Invested {formatInr(summary.investedThisMonthInr)}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-2 h-2 rounded-full bg-[#F97316] shrink-0" aria-hidden="true" />
                  <span>Expenses {formatInr(summary.totalSpentInr)}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-2 h-2 rounded-full bg-[#E7E2DC]/85 shrink-0" aria-hidden="true" />
                  <span>Cash Left {formatInr(remainingCashInr)}</span>
                </span>
              </div>
            </div>

            {needsBudgetSetup && (
              <div className="mt-3 max-w-xl rounded-2xl bg-orange-500/18 border border-orange-400/35 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#FFEDD5]">
                <span>Set your monthly income and budget to activate Safe-to-Spend tracking.</span>
                <button
                  type="button"
                  onClick={() => onNavigate('budgets')}
                  className="font-bold text-[#FDBA74] hover:underline whitespace-nowrap"
                >
                  Set Budget →
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('activity')}
              className="flex-1 sm:flex-initial min-h-[44px] px-5 py-2.5 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-gradient-to-r from-[#F97316] to-[#EA580C] hover:brightness-110 rounded-2xl shadow-md shadow-orange-950/35 active:scale-[0.97] transition-all whitespace-nowrap"
            >
              <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
              <span>UPI Activity</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('invest')}
              className="flex-1 sm:flex-initial min-h-[44px] px-5 py-2.5 inline-flex items-center justify-center gap-2 text-sm font-semibold text-[#FAF8F5] bg-white/12 hover:bg-white/20 border border-white/20 rounded-2xl active:scale-[0.97] transition-all whitespace-nowrap"
            >
              <TrendingUp className="w-4 h-4 text-[#FB923C]" aria-hidden="true" />
              <span>View Investments</span>
            </button>
          </div>
        </div>
      </section>

      {/* 6-Card Financial Overview KPI Strip */}
      <section
        aria-label="Key monthly financial KPIs"
        data-testid="overview-kpi-strip"
        className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5"
      >
        <article className="glass-panel rounded-2xl p-4 flex flex-col justify-between gap-1.5">
          <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#6B5E53] dark:text-[#B8AFA6]">
            Liquid Balance
          </p>
          <p
            className={`text-lg font-extrabold tabular-nums tracking-[-0.02em] ${
              summary.isNegativeCashFlow
                ? 'text-red-600 dark:text-red-400'
                : 'text-[#181310] dark:text-[#FAF8F5]'
            }`}
          >
            {formatInr(summary.totalBalanceInr)}
          </p>
          <p className="text-[11px] text-[#6B5E53] dark:text-[#A89D93] truncate">
            {summary.isNegativeCashFlow ? 'Cash Deficit' : 'After spend & SIPs'}
          </p>
        </article>

        <article className="glass-panel rounded-2xl p-4 flex flex-col justify-between gap-1.5">
          <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#6B5E53] dark:text-[#B8AFA6]">
            Monthly Income
          </p>
          <p className="text-lg font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums tracking-[-0.02em]">
            {formatInr(summary.monthlyIncomeInr)}
          </p>
          <p className={`text-[11px] font-semibold tabular-nums truncate ${incomeMom.tone}`}>
            {incomeMom.text}
          </p>
        </article>

        <article className="glass-panel rounded-2xl p-4 flex flex-col justify-between gap-1.5">
          <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#6B5E53] dark:text-[#B8AFA6]">
            Living Expenses
          </p>
          <p className="text-lg font-extrabold text-[#181310] dark:text-[#FAF8F5] tabular-nums tracking-[-0.02em]">
            {formatInr(summary.totalSpentInr)}
          </p>
          <p className={`text-[11px] font-semibold tabular-nums truncate ${expenseMom.tone}`}>
            {expenseMom.text}
          </p>
        </article>

        <article className="glass-panel rounded-2xl p-4 flex flex-col justify-between gap-1.5">
          <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#6B5E53] dark:text-[#B8AFA6]">
            Total Savings
          </p>
          <p
            className={`text-lg font-extrabold tabular-nums tracking-[-0.02em] ${
              summary.totalSavingsInr < 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-[#181310] dark:text-[#FAF8F5]'
            }`}
          >
            {formatInr(summary.totalSavingsInr)}
          </p>
          <p className={`text-[11px] font-semibold tabular-nums truncate ${savingsMom.tone}`}>
            Rate {summary.ratios.savingsRatePct !== null ? `${summary.ratios.savingsRatePct}%` : 'N/A'}
          </p>
        </article>

        <article className="glass-panel rounded-2xl p-4 flex flex-col justify-between gap-1.5">
          <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#6B5E53] dark:text-[#B8AFA6]">
            Monthly Cash Flow
          </p>
          <p
            className={`text-lg font-extrabold tabular-nums tracking-[-0.02em] ${
              summary.isNegativeCashFlow
                ? 'text-red-600 dark:text-red-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {formatInr(summary.netCashFlowInr)}
          </p>
          <p
            className={`text-[11px] font-semibold truncate ${
              summary.isNegativeCashFlow
                ? 'text-red-600 dark:text-red-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {summary.isNegativeCashFlow ? 'Deficit outflow' : 'Net Surplus'}
          </p>
        </article>

        <article className="glass-panel rounded-2xl p-4 flex flex-col justify-between gap-1.5">
          <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#6B5E53] dark:text-[#B8AFA6]">
            Portfolio Value
          </p>
          <p className="text-lg font-extrabold text-[#181310] dark:text-[#FAF8F5] tabular-nums tracking-[-0.02em]">
            {formatInr(summary.totalPortfolioValueInr)}
          </p>
          <p
            className={`text-[11px] font-semibold tabular-nums truncate ${
              summary.portfolioGainInr >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {summary.portfolioGainInr >= 0 ? '+' : ''}
            {formatInr(summary.portfolioGainInr)} ({summary.portfolioGainPercent >= 0 ? '+' : ''}
            {summary.portfolioGainPercent}%)
          </p>
        </article>
      </section>

      {/* Intelligence Row: Financial Health Score (/100) + Smart Financial Insights */}
      <section
        aria-label="Financial health score and smart insights"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
      >
        <article
          data-testid="health-score-card"
          className="lg:col-span-5 glass-panel-featured rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#EA580C] dark:text-[#FB923C]">
                Financial Health
              </p>
              <h2 className="text-lg font-extrabold tracking-[-0.025em] text-[#181310] dark:text-[#FAF8F5] mt-0.5">
                Health Score
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="group text-xs font-semibold text-[#EA580C] dark:text-[#FB923C] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>Full Analytics</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
            </button>
          </div>

          <div className="glass-subpanel rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-baseline gap-1.5 tabular-nums">
                <span className="text-3xl font-extrabold text-[#181310] dark:text-[#FAF8F5]">
                  {hs.available && hs.score !== null ? hs.score : '—'}
                </span>
                <span className="text-sm font-semibold text-[#6B5E53] dark:text-[#B8AFA6]">
                  / 100
                </span>
              </div>

              <span className={`px-2.5 py-1 rounded-lg text-xs font-bold ${healthBandBadge}`}>
                {hs.band}
              </span>
            </div>

            <div className="h-2.5 w-full rounded-full bg-[#181310]/10 dark:bg-white/10 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${healthBarFill}`}
                style={{
                  width: `${hs.available && hs.score !== null ? Math.max(4, hs.score) : 0}%`,
                }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B5E53] dark:text-[#B8AFA6] tabular-nums">
              <span>
                {hs.delta !== null
                  ? `${formatScorePoints(hs.delta)} vs prior month`
                  : 'MoM baseline pending'}
              </span>
              {hs.available && (
                <button
                  type="button"
                  aria-expanded={scoreBreakdownOpen}
                  onClick={() => setScoreBreakdownOpen((v) => !v)}
                  className="font-semibold text-[#EA580C] dark:text-[#FB923C] hover:underline"
                >
                  {scoreBreakdownOpen ? 'Hide breakdown' : 'Show methodology & breakdown'}
                </button>
              )}
            </div>
          </div>

          {!hs.available ? (
            <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6] leading-relaxed">
              {hs.reason}
            </p>
          ) : (
            <>
              {scoreBreakdownOpen && (
                <div className="space-y-2.5 pt-1">
                  {hs.components.map((comp) => {
                    const pct = Math.round((comp.score / comp.maxScore) * 100);
                    return (
                      <div key={comp.id} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#181310] dark:text-[#FAF8F5]">
                            {comp.label}
                          </span>
                          <span className="font-bold text-[#EA580C] dark:text-[#FB923C] tabular-nums">
                            {comp.score}/{comp.maxScore}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[#181310]/10 dark:bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#F97316] to-[#FB923C]"
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-[#6B5E53] dark:text-[#A89D93]">{comp.detail}</p>
                      </div>
                    );
                  })}
                </div>
              )}

              {hs.recommendations[0] && (
                <p className="text-xs text-[#52473E] dark:text-[#D6CEC5] pt-2 border-t border-[#181310]/10 dark:border-white/10 leading-relaxed">
                  <strong className="font-semibold text-[#181310] dark:text-[#FAF8F5]">
                    Next action:
                  </strong>{' '}
                  {hs.recommendations[0]}
                </p>
              )}
            </>
          )}
        </article>

        <article
          data-testid="smart-insights-card"
          className="lg:col-span-7 glass-panel rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#6B5E53] dark:text-[#B8AFA6]">
                Behavioral Intelligence
              </p>
              <h2 className="text-lg font-extrabold tracking-[-0.025em] text-[#181310] dark:text-[#FAF8F5] mt-0.5">
                Smart Financial Insights
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="group text-xs font-semibold text-[#181310] dark:text-[#EAE4DC] hover:text-[#EA580C] dark:hover:text-[#FB923C] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>View all ({summary.insights.length})</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-2.5 my-auto">
            {summary.insights.slice(0, 4).map((insight) => {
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
      </section>

      {/* Key Ratios & Essential vs Discretionary Split Strip */}
      <section
        aria-label="Key financial ratios and essential vs discretionary spending"
        className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#EA580C] dark:text-[#FB923C]" aria-hidden="true" />
            <h2 className="text-base font-extrabold tracking-[-0.02em] text-[#181310] dark:text-[#FAF8F5]">
              Key Financial Ratios &amp; Spending Mix
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('analytics')}
            className="group text-xs font-semibold text-[#EA580C] dark:text-[#FB923C] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
          >
            <span>All 8 ratios &amp; CSV reports</span>
            <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="glass-subpanel rounded-2xl p-3.5">
            <p className="text-[11px] font-semibold text-[#6B5E53] dark:text-[#B8AFA6]">
              Savings Rate
            </p>
            <p className="text-lg font-extrabold text-[#181310] dark:text-[#FAF8F5] tabular-nums mt-0.5">
              {summary.ratios.savingsRatePct !== null
                ? `${summary.ratios.savingsRatePct.toFixed(1)}%`
                : 'N/A'}
            </p>
            <p className="text-[11px] text-[#6B5E53] dark:text-[#A89D93]">Target 20%+</p>
          </div>

          <div className="glass-subpanel rounded-2xl p-3.5">
            <p className="text-[11px] font-semibold text-[#6B5E53] dark:text-[#B8AFA6]">
              Budget Utilization
            </p>
            <p
              className={`text-lg font-extrabold tabular-nums mt-0.5 ${
                summary.isOverBudget
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-[#181310] dark:text-[#FAF8F5]'
              }`}
            >
              {summary.ratios.budgetUtilizationPct !== null
                ? `${summary.ratios.budgetUtilizationPct.toFixed(1)}%`
                : 'N/A'}
            </p>
            <p className="text-[11px] text-[#6B5E53] dark:text-[#A89D93]">Of monthly cap</p>
          </div>

          <div className="glass-subpanel rounded-2xl p-3.5">
            <p className="text-[11px] font-semibold text-[#6B5E53] dark:text-[#B8AFA6]">
              Investment Allocation
            </p>
            <p className="text-lg font-extrabold text-[#EA580C] dark:text-[#FB923C] tabular-nums mt-0.5">
              {summary.ratios.investmentAllocationPct !== null
                ? `${summary.ratios.investmentAllocationPct.toFixed(1)}%`
                : 'N/A'}
            </p>
            <p className="text-[11px] text-[#6B5E53] dark:text-[#A89D93]">Of total assets</p>
          </div>

          <div className="glass-subpanel rounded-2xl p-3.5">
            <p className="text-[11px] font-semibold text-[#6B5E53] dark:text-[#B8AFA6]">
              Expense Growth (MoM)
            </p>
            <p className={`text-lg font-extrabold tabular-nums mt-0.5 ${expenseMom.tone}`}>
              {summary.ratios.expenseGrowthPct !== null
                ? `${summary.ratios.expenseGrowthPct > 0 ? '+' : ''}${summary.ratios.expenseGrowthPct.toFixed(1)}%`
                : 'N/A'}
            </p>
            <p className="text-[11px] text-[#6B5E53] dark:text-[#A89D93]">vs prior month</p>
          </div>
        </div>

        {/* Essential vs Discretionary Stacked Bar */}
        <div className="glass-subpanel rounded-2xl p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#181310] dark:text-[#FAF8F5]">
              Essential vs. Discretionary Spend Split
            </span>
            <span className="text-[#6B5E53] dark:text-[#B8AFA6] tabular-nums">
              Essential{' '}
              <strong className="text-[#181310] dark:text-[#FAF8F5]">
                {formatInr(summary.ratios.essentialSpendingInr)}
              </strong>{' '}
              ({summary.ratios.essentialRatioPct !== null ? `${summary.ratios.essentialRatioPct.toFixed(1)}%` : 'N/A'})
              {' · '}
              Discretionary{' '}
              <strong className="text-[#EA580C] dark:text-[#FB923C]">
                {formatInr(summary.ratios.discretionarySpendingInr)}
              </strong>{' '}
              ({summary.ratios.discretionaryRatioPct !== null ? `${summary.ratios.discretionaryRatioPct.toFixed(1)}%` : 'N/A'})
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-[#181310]/10 dark:bg-white/10 overflow-hidden flex gap-0.5 p-0.5">
            {totalCategorizedSpend > 0 ? (
              <>
                <div
                  className="h-full rounded-full bg-[#52473E] dark:bg-[#D6CEC5] transition-all duration-500"
                  style={{ width: `${Math.max(4, essentialShare)}%` }}
                  title={`Essential ${essentialShare}%`}
                />
                <div
                  className="h-full rounded-full bg-[#F97316] transition-all duration-500"
                  style={{ width: `${Math.max(4, discretionaryShare)}%` }}
                  title={`Discretionary ${discretionaryShare}%`}
                />
              </>
            ) : (
              <div className="h-full w-full rounded-full bg-transparent" />
            )}
          </div>
        </div>
      </section>

      {/* Primary Row: Multi-Series Half-Year Spline Chart + 3D Cash Flow Split Donut */}
      <section
        aria-label="Half-year earnings vs expenses spline and 3D financial split"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
      >
        {/* Left: Statistic — Multi-Series Smoothed Spline Line Chart */}
        <article className="lg:col-span-7 glass-panel-featured rounded-3xl p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#EA580C] dark:text-[#FB923C]">
                Statistic
              </p>
              <h2 className="text-lg font-extrabold tracking-[-0.025em] text-[#181310] dark:text-[#FAF8F5] mt-0.5">
                Half-Year Earning &amp; Expenses
              </h2>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="px-3 py-1 rounded-full glass-subpanel text-[11px] font-semibold text-[#52473E] dark:text-[#D6CEC5] tabular-nums whitespace-nowrap">
                {summary.halfYearRangeLabel}
              </span>
            </div>
          </div>

          <div className="my-auto">
            <ChartHalfYearSpline points={summary.halfYearSpline} />
          </div>

          <div className="mt-3 pt-3 border-t border-[#181310]/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B5E53] dark:text-[#B8AFA6] tabular-nums">
            <span>
              This month income{' '}
              <strong className="font-bold text-[#181310] dark:text-[#FAF8F5]">
                {formatInr(summary.monthlyIncomeInr)}
              </strong>
            </span>
            <span>
              Spent{' '}
              <strong className="font-bold text-[#181310] dark:text-[#FAF8F5]">
                {formatInr(summary.totalSpentInr)}
              </strong>
            </span>
          </div>
        </article>

        {/* Right: 3D Donut Chart */}
        <article className="lg:col-span-5 glass-panel rounded-3xl p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-4 mb-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#6B5E53] dark:text-[#B8AFA6]">
                Cash Flow Split
              </p>
              <h2 className="text-lg font-extrabold tracking-[-0.025em] text-[#181310] dark:text-[#FAF8F5] mt-0.5">
                Expenses vs. Savings
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('activity')}
              className="group text-xs font-semibold text-[#181310] dark:text-[#EAE4DC] hover:text-[#EA580C] dark:hover:text-[#FB923C] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>All activity</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
            </button>
          </div>

          <div className="my-auto py-2">
            <Chart3DDonut
              expensesInr={summary.totalSpentInr}
              investedInr={summary.investedThisMonthInr}
              remainingCashInr={remainingCashInr}
              totalBalanceInr={summary.totalBalanceInr}
            />
          </div>

          <div className="mt-3 pt-3 border-t border-[#181310]/10 dark:border-white/10 flex items-center justify-between text-xs text-[#6B5E53] dark:text-[#B8AFA6] tabular-nums">
            <span>Income {formatInr(summary.monthlyIncomeInr)}</span>
            <span>Monthly Budget {formatInr(summary.budgetLimitInr)}</span>
          </div>
        </article>
      </section>

      {/* Goals & Recurring Row: My Goals Bento Card + Recurring Bills & SIP Reminders */}
      <section
        aria-label="Savings goals and recurring bills"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
      >
        {/* Left: My Goals */}
        <article
          data-testid="my-goals-card"
          className="lg:col-span-6 glass-panel-featured rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#EA580C] dark:text-[#FB923C]">
                Savings Targets
              </p>
              <h2 className="text-lg font-extrabold tracking-[-0.025em] text-[#181310] dark:text-[#FAF8F5] mt-0.5">
                My Goals
              </h2>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {goals.length > 0 && (
                <span className="px-2.5 py-1 rounded-full glass-subpanel text-[11px] font-bold text-[#181310] dark:text-[#FAF8F5] tabular-nums">
                  {overallGoalPct}% funded
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setEditingGoal(null);
                  setGoalModalOpen(true);
                }}
                aria-label="Add savings goal"
                className="min-h-[38px] min-w-[38px] px-3 inline-flex items-center justify-center gap-1 rounded-full bg-gradient-to-r from-[#F97316] to-[#EA580C] text-white text-xs font-semibold shadow-sm hover:brightness-110 active:scale-[0.96] transition-all"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Add Goal</span>
              </button>
            </div>
          </div>

          {goals.length === 0 ? (
            <div className="p-6 my-auto rounded-2xl glass-subpanel flex flex-col items-center justify-center text-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-orange-500/15 text-[#EA580C] dark:text-[#FB923C] flex items-center justify-center">
                <Target className="w-5 h-5" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-[#181310] dark:text-[#FAF8F5]">
                No savings goals yet
              </p>
              <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6] max-w-xs">
                Create a target for your Emergency Fund, Travel, or next Upgrade.
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditingGoal(null);
                  setGoalModalOpen(true);
                }}
                className="min-h-[38px] px-4 text-xs font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-xl active:scale-[0.97]"
              >
                Create First Goal
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 my-auto">
              {goals.map((goal) => {
                const pct =
                  goal.targetInr > 0
                    ? Math.min(100, Math.round((goal.savedInr / goal.targetInr) * 100))
                    : 0;
                const isConfirming = confirmDeleteGoalId === goal.id;
                return (
                  <CollapsibleDeleteItem key={goal.id} onDelete={() => onDeleteGoal(goal.id)}>
                    {({ isDeleting, triggerDelete }) => (
                      <div className="glass-subpanel rounded-2xl p-3.5 flex flex-col justify-between gap-2.5 h-full">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#EA580C] dark:text-[#FB923C]">
                              {goal.category}
                            </span>
                            <h3 className="text-sm font-bold text-[#181310] dark:text-[#FAF8F5] truncate">
                              {goal.name}
                            </h3>
                          </div>
                          <span className="text-lg font-extrabold text-[#181310] dark:text-[#FAF8F5] tabular-nums shrink-0">
                            {pct}%
                          </span>
                        </div>

                        <div className="h-2 w-full rounded-full bg-[#181310]/10 dark:bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#F97316] to-[#FB923C] transition-all duration-500"
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#6B5E53] dark:text-[#B8AFA6] tabular-nums">
                          <span>
                            {formatInr(goal.savedInr)} / {formatInr(goal.targetInr)}
                          </span>
                          <span>{goal.targetDate.slice(0, 7)}</span>
                        </div>

                        <div className="pt-2 border-t border-[#181310]/8 dark:border-white/10 flex items-center justify-between gap-1.5">
                          <button
                            type="button"
                            onClick={() => onContributeGoal(goal.id, 1000)}
                            className="min-h-[38px] px-3 text-xs font-semibold text-[#EA580C] dark:text-[#FB923C] bg-orange-500/10 hover:bg-orange-500/18 rounded-xl active:scale-[0.96] transition-all whitespace-nowrap"
                          >
                            +₹1,000
                          </button>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingGoal(goal);
                                setGoalModalOpen(true);
                              }}
                              aria-label={`Edit goal ${goal.name}`}
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[#6B5E53] dark:text-[#B8AFA6] hover:text-[#181310] dark:hover:text-[#FAF8F5] hover:bg-white/70 dark:hover:bg-white/10 transition-colors"
                            >
                              <Pencil className="w-4 h-4" aria-hidden="true" />
                            </button>
                            {isConfirming ? (
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => {
                                  setConfirmDeleteGoalId(null);
                                  triggerDelete();
                                }}
                                aria-label={`Confirm delete goal ${goal.name}`}
                                className="min-h-[38px] px-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                              >
                                Confirm?
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => setConfirmDeleteGoalId(goal.id)}
                                aria-label={`Delete goal ${goal.name}`}
                                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[#8A7D72] hover:text-red-600 hover:bg-red-500/10 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </CollapsibleDeleteItem>
                );
              })}
            </div>
          )}

          {goals.length > 0 && (
            <div className="pt-2 border-t border-[#181310]/10 dark:border-white/10 flex items-center justify-between text-xs text-[#6B5E53] dark:text-[#B8AFA6] tabular-nums">
              <span>Total saved {formatInr(totalGoalsSaved)}</span>
              <span>Target {formatInr(totalGoalsTarget)}</span>
            </div>
          )}
        </article>

        {/* Right: Recurring Bills & SIP Reminders */}
        <article
          data-testid="recurring-reminders-card"
          className="lg:col-span-6 glass-panel rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#6B5E53] dark:text-[#B8AFA6]">
                Monthly Schedule
              </p>
              <h2 className="text-lg font-extrabold tracking-[-0.025em] text-[#181310] dark:text-[#FAF8F5] mt-0.5">
                Recurring Bills &amp; SIPs
              </h2>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums ${
                  dueRecurringCount > 0
                    ? 'bg-orange-500/14 text-[#EA580C] dark:text-[#FB923C]'
                    : 'bg-emerald-500/14 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {dueRecurringCount > 0 ? `${dueRecurringCount} pending` : 'All logged'}
              </span>
              <button
                type="button"
                onClick={() => onNavigate('activity')}
                className="group text-xs font-semibold text-[#181310] dark:text-[#EAE4DC] hover:text-[#EA580C] dark:hover:text-[#FB923C] inline-flex items-center gap-1 whitespace-nowrap"
              >
                <span>Manage</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {recurringItems.length === 0 ? (
            <div className="p-6 my-auto rounded-2xl glass-subpanel flex flex-col items-center justify-center text-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-orange-500/12 text-[#EA580C] dark:text-[#FB923C] flex items-center justify-center">
                <BellRing className="w-5 h-5" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-[#181310] dark:text-[#FAF8F5]">
                No recurring bills or SIPs yet
              </p>
              <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6] max-w-xs">
                Add rent, internet bills, or monthly SIP reminders in UPI Activity for 1-tap logging.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('activity')}
                className="min-h-[38px] px-4 text-xs font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-xl active:scale-[0.97]"
              >
                Set Up Reminders
              </button>
            </div>
          ) : (
            <div className="space-y-2.5 my-auto">
              {recurringItems.slice(0, 4).map((item) => {
                const due = getRecurringDueStatus(item, selectedMonthKey);
                const isLogged = due.status === 'logged';
                const statusBadgeClass =
                  due.status === 'logged'
                    ? 'bg-emerald-500/14 text-emerald-700 dark:text-emerald-300'
                    : due.status === 'overdue' || due.status === 'due_today'
                      ? 'bg-orange-500/15 text-[#EA580C] dark:text-[#FDBA74]'
                      : 'bg-[#181310]/8 dark:bg-white/10 text-[#52473E] dark:text-[#D6CEC5]';

                return (
                  <div
                    key={item.id}
                    className="glass-subpanel rounded-2xl p-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CategoryBadge category={item.category} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#181310] dark:text-[#FAF8F5] truncate">
                          {item.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#6B5E53] dark:text-[#B8AFA6] mt-0.5">
                          <span className={`px-1.5 py-0.5 rounded-md font-semibold ${statusBadgeClass}`}>
                            {due.label}
                          </span>
                          <span>·</span>
                          <span>Day {item.dueDay}</span>
                          <span>·</span>
                          <span>{item.rail.replace(' UPI', '')}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-sm font-bold text-[#181310] dark:text-[#FAF8F5] tabular-nums">
                        {formatInr(item.amountInr)}
                      </span>
                      <button
                        type="button"
                        disabled={isLogged || loggingRecId === item.id}
                        onClick={async () => {
                          setLoggingRecId(item.id);
                          try {
                            await onLogRecurringNow(item);
                          } finally {
                            setLoggingRecId(null);
                          }
                        }}
                        className={`min-h-[40px] px-3.5 text-xs font-semibold rounded-xl transition-all active:scale-[0.96] whitespace-nowrap ${
                          isLogged
                            ? 'bg-emerald-500/14 text-emerald-700 dark:text-emerald-300 cursor-default'
                            : 'bg-gradient-to-r from-[#F97316] to-[#EA580C] text-white hover:brightness-110 shadow-xs'
                        }`}
                      >
                        {isLogged ? 'Logged ✓' : loggingRecId === item.id ? 'Logging...' : 'Log Now'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-2 border-t border-[#181310]/10 dark:border-white/10 flex items-center justify-between text-xs text-[#6B5E53] dark:text-[#B8AFA6] tabular-nums">
            <span>
              Monthly scheduled total{' '}
              <strong className="font-bold text-[#181310] dark:text-[#FAF8F5]">
                {formatInr(
                  recurringItems
                    .filter((r) => r.type === 'expense')
                    .reduce((s, r) => s + r.amountInr, 0)
                )}
              </strong>
            </span>
            <span>{recurringItems.length} active</span>
          </div>
        </article>
      </section>

      {/* Secondary Row: 3D Budget vs Invest Column Chart + Recent Transactions */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: 3D Budget vs Invest Bar Chart + Invest the Difference Action */}
        <article className="relative lg:col-span-6 glass-panel rounded-3xl p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-4 mb-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#EA580C] dark:text-[#FB923C]">
                  Invest the Difference
                </p>
                <h2 className="text-lg font-extrabold tracking-[-0.025em] text-[#181310] dark:text-[#FAF8F5] mt-0.5">
                  Monthly Budget vs. Invest
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('budgets')}
                className="group text-xs font-semibold text-[#181310] dark:text-[#EAE4DC] hover:text-[#EA580C] dark:hover:text-[#FB923C] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <span>Edit budgets</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
              </button>
            </div>

            <Chart3DBarCompare data={summary.monthlyComparison} />
          </div>

          {/* 1-Click Move Surplus Form */}
          <form
            onSubmit={handleInvestSubmit}
            className="relative mt-4 pt-4 border-t border-[#181310]/10 dark:border-white/10 space-y-2.5"
          >
            <ConfettiBurst burstKey={confettiKey} />

            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#181310] dark:text-[#FAF8F5]">
                Move surplus into portfolio
              </span>
              <span
                data-testid="kpi-ready-invest"
                className="font-bold text-[#EA580C] dark:text-[#FB923C] tabular-nums"
              >
                <AnimatedNumber value={summary.readyToInvestInr} /> left to invest
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-start">
              <div className="sm:col-span-3 relative">
                <label htmlFor="invest-holding-select" className="sr-only">
                  Select portfolio holding
                </label>
                <select
                  id="invest-holding-select"
                  value={selectedInvestmentId}
                  onChange={(e) => setSelectedInvestmentId(e.target.value)}
                  className="w-full h-10 pl-3 pr-9 text-sm text-[#181310] dark:text-[#FAF8F5] glass-input rounded-xl appearance-none focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                >
                  {investments.length === 0 ? (
                    <option value="" className="bg-[#FAF8F5] dark:bg-[#1E1712] text-[#181310] dark:text-[#FAF8F5]">
                      No holdings yet
                    </option>
                  ) : (
                    investments.map((inv) => (
                      <option
                        key={inv.id}
                        value={inv.id}
                        className="bg-[#FAF8F5] dark:bg-[#1E1712] text-[#181310] dark:text-[#FAF8F5]"
                      >
                        {inv.name}
                      </option>
                    ))
                  )}
                </select>
                <ChevronDown
                  className="w-4 h-4 text-[#6B5E53] dark:text-[#A89D93] pointer-events-none absolute right-3 top-3"
                  aria-hidden="true"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="invest-amount-input" className="sr-only">
                  Amount in rupees to invest
                </label>
                <RupeeInput
                  id="invest-amount-input"
                  placeholder="1000"
                  value={transferAmount}
                  onChange={setTransferAmount}
                  inputClassName="h-10 text-sm rounded-xl"
                />
              </div>
            </div>

            {transferError && (
              <p className="text-xs text-red-600 dark:text-red-400">{transferError}</p>
            )}
            {celebrationMsg && (
              <div
                role="status"
                className="animate-celebrate flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
              >
                <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{celebrationMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={investing || investments.length === 0}
              className="w-full min-h-[42px] px-4 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-gradient-to-r from-[#F97316] to-[#EA580C] hover:brightness-110 rounded-2xl shadow-sm active:scale-[0.97] transition-all whitespace-nowrap disabled:opacity-60"
            >
              <span>{investing ? 'Investing...' : 'Invest the Difference'}</span>
              <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        </article>

        {/* Right: Recent UPI & Investment Activity */}
        <article
          aria-label="Recent UPI activity"
          className="lg:col-span-6 glass-panel rounded-3xl overflow-hidden flex flex-col"
        >
          <div className="px-5 sm:px-6 py-4 border-b border-[#181310]/10 dark:border-white/10 flex items-center justify-between gap-4">
            <h2 className="text-lg font-extrabold tracking-[-0.025em] text-[#181310] dark:text-[#FAF8F5]">
              Recent Transactions
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('activity')}
              className="group text-xs font-semibold text-[#181310] dark:text-[#EAE4DC] hover:text-[#EA580C] dark:hover:text-[#FB923C] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>See all ({transactions.length})</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="p-8 my-auto flex flex-col items-center justify-center text-center gap-3">
              <div className="w-11 h-11 rounded-2xl glass-subpanel flex items-center justify-center text-[#EA580C] dark:text-[#FB923C]">
                <ArrowLeftRight className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#181310] dark:text-[#FAF8F5]">
                  No UPI activity yet
                </p>
                <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6]">
                  Log your first daily payment to see live cash-flow tracking here.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenQuickAdd}
                className="min-h-[38px] px-4 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-xl active:scale-[0.97] transition-all"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Expense</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#181310]/8 dark:divide-white/10">
              {recentTransactions.map((tx) => {
                const isIncome = tx.type === 'income';
                const isInvest = tx.category === 'Investment Transfer';
                return (
                  <div
                    key={tx.id}
                    className="px-5 sm:px-6 py-3 flex items-center justify-between gap-3.5 hover:bg-white/45 dark:hover:bg-white/[0.05] transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <CategoryBadge category={tx.category} />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#181310] dark:text-[#FAF8F5] truncate">
                          {tx.title}
                        </p>
                        <p className="text-xs text-[#6B5E53] dark:text-[#A89D93] truncate mt-0.5 flex items-center gap-1.5">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${RAIL_ACCENT_DOT[tx.rail]}`}
                            aria-hidden="true"
                          />
                          <span>{CATEGORY_LABELS[tx.category]}</span>
                          <span aria-hidden="true">·</span>
                          <span>{tx.rail.replace(' UPI', '')}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatDisplayDate(tx.txDate)}</span>
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0 tabular-nums">
                      <p
                        className={`text-sm font-bold ${
                          isIncome
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : isInvest
                              ? 'text-[#EA580C] dark:text-[#FB923C]'
                              : 'text-[#181310] dark:text-[#FAF8F5]'
                        }`}
                      >
                        {isIncome ? '+' : '-'}
                        {formatInr(tx.amountInr)}
                      </p>
                      {(isIncome || isInvest) && (
                        <p
                          className={`text-[11px] font-medium ${
                            isIncome
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-[#EA580C] dark:text-[#FB923C]'
                          }`}
                        >
                          {isIncome ? 'Income' : 'SIP / Invest'}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </article>
      </section>

      {/* Bottom Row: 3-Month 3D Portfolio Performance + Allocation & Target Goals */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <article className="lg:col-span-5 glass-panel rounded-3xl p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-4 mb-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#6B5E53] dark:text-[#B8AFA6]">
                Portfolio Performance (3 Months)
              </p>
              <p className="text-2xl font-extrabold tracking-[-0.03em] text-[#181310] dark:text-[#FAF8F5] tabular-nums mt-1">
                <AnimatedNumber value={summary.totalPortfolioValueInr} />{' '}
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  ({summary.portfolioGainPercent >= 0 ? '+' : ''}
                  {summary.portfolioGainPercent}%)
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('invest')}
              className="group text-xs font-semibold text-[#EA580C] dark:text-[#FB923C] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>Details</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
            </button>
          </div>

          <Chart3DAreaPerformance points={summary.threeMonthPerformance} />
        </article>

        <article className="lg:col-span-7 glass-panel rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#6B5E53] dark:text-[#B8AFA6]">
                Portfolio Mix &amp; SIP Goal
              </p>
              <h2 className="text-lg font-extrabold tracking-[-0.025em] text-[#181310] dark:text-[#FAF8F5] mt-0.5">
                Allocation &amp; Monthly Target
              </h2>
            </div>
            <span className="px-3 py-1 rounded-full glass-subpanel text-xs font-bold text-[#EA580C] dark:text-[#FB923C] tabular-nums whitespace-nowrap">
              {summary.investGoalPercent}% of {formatInr(summary.monthlyInvestGoalInr)}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {summary.portfolioBuckets.map((b) => {
              const share =
                summary.totalPortfolioValueInr > 0
                  ? Math.round((b.currentValueInr / summary.totalPortfolioValueInr) * 100)
                  : 0;
              return (
                <div
                  key={b.bucket}
                  className="glass-subpanel rounded-2xl p-3.5 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <AssetBucketBadge bucket={b.bucket} />
                    <span className="text-lg font-extrabold text-[#181310] dark:text-[#FAF8F5] tabular-nums">
                      {share}%
                    </span>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#181310] dark:text-[#FAF8F5] truncate">
                      {b.bucket}
                    </p>
                    <p className="text-xs font-semibold text-[#6B5E53] dark:text-[#B8AFA6] tabular-nums mt-0.5">
                      {formatInr(b.currentValueInr)}
                    </p>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#181310]/10 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#F97316] transition-all duration-500"
                      style={{ width: `${Math.max(4, share)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-[#181310]/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B5E53] dark:text-[#B8AFA6] tabular-nums">
            <span>Active SIPs {formatInr(summary.monthlySipTotalInr)}/mo</span>
            <button
              type="button"
              onClick={() => onNavigate('invest')}
              className="group font-semibold text-[#181310] dark:text-[#FAF8F5] hover:text-[#EA580C] dark:hover:text-[#FB923C] inline-flex items-center gap-1"
            >
              <span>Manage holdings</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
            </button>
          </div>
        </article>
      </section>

      <GoalModal
        isOpen={goalModalOpen}
        editingGoal={editingGoal}
        onClose={() => {
          setGoalModalOpen(false);
          setEditingGoal(null);
        }}
        onSaveGoal={onSaveGoal}
      />
    </div>
  );
}

