import { Check } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  CATEGORY_LABELS,
  formatInr,
  type SpendyCategoryBudget,
  type SpendyProfile,
  type SpendySummary,
} from '../utils/spendy';
import { RupeeInput } from './RupeeInput';
import { MonthSwitcherBar } from './MonthSwitcherBar';
import { AnimatedNumber, CategoryBadge } from './VisualPrimitives';
import { Chart3DBarCompare } from './charts/Chart3DBarCompare';

interface BudgetsViewProps {
  profile: SpendyProfile;
  budgets: SpendyCategoryBudget[];
  summary: SpendySummary;
  selectedMonthKey: string;
  currentMonthKey: string;
  onShiftMonth: (delta: number) => void;
  onResetToCurrentMonth: () => void;
  onUpdateMonthlyBudget: (monthlyBudgetInr: number) => Promise<void> | void;
  onUpdateCategoryBudget: (budget: SpendyCategoryBudget) => Promise<void> | void;
}

function CategoryArcGauge({
  percentUsed,
  strokeColor,
}: {
  percentUsed: number;
  strokeColor: string;
}) {
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percentUsed));
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
      <svg viewBox="0 0 56 56" className="w-14 h-14 -rotate-90" aria-hidden="true">
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="5"
          className="text-[#111827]/10 dark:text-white/10"
        />
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 400ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </svg>
      <span className="absolute text-[11px] font-bold text-[#111827] dark:text-[#F8FAFC] tabular-nums">
        {Math.min(999, percentUsed)}%
      </span>
    </div>
  );
}

export function BudgetsView({
  profile,
  budgets,
  summary,
  selectedMonthKey,
  currentMonthKey,
  onShiftMonth,
  onResetToCurrentMonth,
  onUpdateMonthlyBudget,
  onUpdateCategoryBudget,
}: BudgetsViewProps) {
  const [monthlyBudgetInput, setMonthlyBudgetInput] = useState(String(profile.monthlyBudgetInr));
  const [budgetSavedMsg, setBudgetSavedMsg] = useState('');
  const [budgetError, setBudgetError] = useState('');
  const [draftLimits, setDraftLimits] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const b of budgets) {
      map[b.category] = String(b.limitInr);
    }
    return map;
  });
  const [savingCategory, setSavingCategory] = useState<string | null>(null);
  const [savedCategory, setSavedCategory] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState<string>('');

  useEffect(() => {
    setMonthlyBudgetInput(String(profile.monthlyBudgetInr));
  }, [profile.monthlyBudgetInr]);

  useEffect(() => {
    const map: Record<string, string> = {};
    for (const b of budgets) {
      map[b.category] = String(b.limitInr);
    }
    setDraftLimits(map);
  }, [budgets]);

  useEffect(() => {
    if (!budgetSavedMsg) return;
    const t = window.setTimeout(() => setBudgetSavedMsg(''), 3000);
    return () => window.clearTimeout(t);
  }, [budgetSavedMsg]);

  useEffect(() => {
    if (!savedCategory) return;
    const t = window.setTimeout(() => setSavedCategory(null), 2400);
    return () => window.clearTimeout(t);
  }, [savedCategory]);

  const parsedMonthlyRaw = Number(monthlyBudgetInput);
  const previewLimit =
    monthlyBudgetInput.trim() !== '' && Number.isFinite(parsedMonthlyRaw)
      ? Math.max(0, Math.min(10_000_000, Math.round(parsedMonthlyRaw)))
      : 0;
  const previewSurplus = Math.max(0, summary.monthlyIncomeInr - previewLimit);

  const handleSaveMonthlyLimit = async (e: FormEvent) => {
    e.preventDefault();
    setBudgetSavedMsg('');
    const trimmed = monthlyBudgetInput.trim();
    const num = Number(trimmed);
    if (trimmed === '' || !Number.isFinite(num) || num < 0 || num > 10_000_000) {
      setBudgetError('Enter a valid monthly budget amount in ₹ (0 to 1,00,00,000).');
      return;
    }
    const nextMonthly = Math.round(num);
    setBudgetError('');
    try {
      await onUpdateMonthlyBudget(nextMonthly);
      setBudgetSavedMsg(`Monthly budget updated to ${formatInr(nextMonthly)}`);
    } catch {
      setBudgetError('Could not update monthly budget. Please try again.');
    }
  };

  const handleSaveCategory = async (budget: SpendyCategoryBudget, overrideLimit?: number) => {
    const rawStr = String(overrideLimit ?? (draftLimits[budget.category] ?? budget.limitInr)).trim();
    const rawNum = Number(rawStr);
    if (rawStr === '' || !Number.isFinite(rawNum) || rawNum < 0 || rawNum > 10_000_000) {
      setCategoryError(
        `Enter a valid budget amount for ${CATEGORY_LABELS[budget.category]} (₹0 to ₹1,00,00,000).`
      );
      return;
    }
    const nextLimit = Math.round(rawNum);
    setCategoryError('');
    setSavingCategory(budget.category);
    try {
      await onUpdateCategoryBudget({ ...budget, limitInr: nextLimit });
      setSavedCategory(budget.category);
    } catch {
      setCategoryError(`Could not update ${CATEGORY_LABELS[budget.category]} budget. Please try again.`);
    } finally {
      setSavingCategory(null);
    }
  };

  return (
    <div className="space-y-6">
      <MonthSwitcherBar
        selectedMonthKey={selectedMonthKey}
        currentMonthKey={currentMonthKey}
        onShiftMonth={onShiftMonth}
        onResetToCurrent={onResetToCurrentMonth}
      />

      {/* 3D Budget vs Invest Comparison + Monthly Spending Rule */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <article className="lg:col-span-6 glass-panel rounded-3xl p-5 sm:p-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#EA580C] dark:text-[#FB923C]">
            Monthly Money Split
          </p>
          <h2 className="text-lg font-extrabold tracking-[-0.025em] text-[#181310] dark:text-[#FAF8F5] mt-0.5 mb-2">
            Monthly Budget vs. Invest Split
          </h2>
          <Chart3DBarCompare
            data={summary.monthlyComparison}
            currentBudgetOverride={previewLimit}
          />
        </article>

        <article
          aria-label="Monthly budget limit"
          className="lg:col-span-6 glass-panel rounded-3xl p-5 sm:p-6 flex flex-col justify-between"
        >
          <div>
            <p className="text-xs font-medium text-[#6B5E53] dark:text-[#B8AFA6]">
              Monthly Spending Rule
            </p>
            <h2 className="text-lg font-bold text-[#181310] dark:text-[#FAF8F5] mt-0.5">
              Set your monthly budget
            </h2>
            <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6] mt-1">
              Income {formatInr(summary.monthlyIncomeInr)} · Spend within budget, invest the rest.
            </p>

            {/* Visual Surplus Preview Strip */}
            <div className="mt-4 p-4 rounded-2xl glass-subpanel flex items-center justify-between gap-4">
              <div>
                <p className="text-[11px] font-medium text-[#6B5E53] dark:text-[#B8AFA6]">
                  Monthly Investable Surplus
                </p>
                <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                  <AnimatedNumber value={previewSurplus} />
                </p>
              </div>
              <div className="text-right tabular-nums">
                <p className="text-[11px] text-[#6B5E53] dark:text-[#B8AFA6]">Budget Share</p>
                <p className="text-sm font-bold text-[#181310] dark:text-[#FAF8F5]">
                  {summary.monthlyIncomeInr > 0
                    ? Math.round((previewLimit / summary.monthlyIncomeInr) * 100)
                    : 0}
                  %
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveMonthlyLimit} className="mt-4 space-y-3">
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <label
                    htmlFor="overall-budget-cap"
                    className="font-semibold text-[#52473E] dark:text-[#D6CEC5]"
                  >
                    Monthly Budget (₹)
                  </label>
                  <span className="font-bold tabular-nums text-[#EA580C] dark:text-[#FB923C]">
                    {formatInr(previewLimit)}
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Adjust monthly budget"
                  min={0}
                  max={Math.max(95000, summary.monthlyIncomeInr)}
                  step={1000}
                  value={Math.min(Math.max(0, previewLimit), Math.max(95000, summary.monthlyIncomeInr))}
                  onChange={(e) => {
                    setMonthlyBudgetInput(e.target.value);
                    setBudgetSavedMsg('');
                    setBudgetError('');
                  }}
                  className="glass-range mb-2.5"
                />
                <div className="flex flex-col sm:flex-row items-stretch sm:items-start gap-2.5">
                  <RupeeInput
                    id="overall-budget-cap"
                    value={monthlyBudgetInput}
                    onChange={(val) => {
                      setMonthlyBudgetInput(val);
                      setBudgetSavedMsg('');
                      setBudgetError('');
                    }}
                    wrapperClassName="flex-1"
                    inputClassName="h-11 text-sm rounded-2xl"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] px-5 inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-white bg-gradient-to-r from-[#F97316] to-[#EA580C] hover:brightness-110 rounded-2xl active:scale-[0.97] transition-all whitespace-nowrap"
                  >
                    <Check className="w-4 h-4 text-white" aria-hidden="true" />
                    <span>Save Budget</span>
                  </button>
                </div>
              </div>
            </form>
          </div>

          {budgetError && (
            <p role="alert" className="mt-3 text-xs font-semibold text-red-600 dark:text-red-400">
              {budgetError}
            </p>
          )}
          {budgetSavedMsg && (
            <p className="mt-3 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {budgetSavedMsg}
            </p>
          )}
        </article>
      </section>

      {/* 2-Column Visual Bento Grid for Category Budgets */}
      <section aria-label="Category budgets" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 px-1">
          <div>
            <h2 className="text-base font-bold text-[#181310] dark:text-[#FAF8F5]">
              Category Monthly Budgets
            </h2>
            <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6]">
              Essential vs. Discretionary split and month-over-month spend pacing
            </p>
          </div>
          <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6] tabular-nums">
            Total allocated{' '}
            <span className="font-semibold text-[#181310] dark:text-[#FAF8F5]">
              {formatInr(budgets.reduce((s, b) => s + b.limitInr, 0))}
            </span>
          </p>
        </div>

        {categoryError && (
          <div
            role="alert"
            className="px-4 py-2.5 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-500/30 text-xs font-medium text-red-700 dark:text-red-300"
          >
            {categoryError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {summary.categorySummaries.map((cat) => {
            const budgetObj = budgets.find((b) => b.category === cat.category) ?? {
              id: `b-${cat.category.toLowerCase().replace(/[^a-z]/g, '')}`,
              category: cat.category,
              limitInr: cat.limitInr,
            };

            const draftVal = Math.max(
              0,
              Math.round(Number(draftLimits[cat.category] ?? cat.limitInr) || 0)
            );
            const effectivePercent =
              draftVal > 0 ? Math.min(999, Math.round((cat.spentInr / draftVal) * 100)) : cat.percentUsed;
            const effectiveRemaining = draftVal - cat.spentInr;
            const over = cat.spentInr > draftVal;
            const near = !over && effectivePercent >= 80;

            const statusText = over ? 'Over limit' : near ? 'Near limit' : 'Within limit';
            const statusClass = over
              ? 'text-red-600 dark:text-red-400'
              : near
                ? 'text-[#EA580C] dark:text-[#FDBA74]'
                : 'text-emerald-600 dark:text-emerald-400';
            const strokeColor = over ? '#DC2626' : near ? '#F97316' : '#10B981';
            const isDirty = draftVal !== cat.limitInr;

            return (
              <article
                key={cat.category}
                className="glass-panel rounded-3xl p-5 flex flex-col justify-between gap-4 hover:border-orange-500/30 transition-colors"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <CategoryBadge category={cat.category} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-[#181310] dark:text-[#FAF8F5] truncate">
                          {cat.label}
                        </h3>
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold shrink-0 ${
                            cat.isEssential
                              ? 'bg-[#181310]/8 dark:bg-white/10 text-[#52473E] dark:text-[#D6CEC5]'
                              : 'bg-orange-500/14 text-[#EA580C] dark:text-[#FDBA74]'
                          }`}
                        >
                          {cat.isEssential ? 'Essential' : 'Discretionary'}
                        </span>
                      </div>
                      <p className={`text-xs font-semibold ${statusClass}`}>
                        {statusText}
                        {cat.momChangePct !== null && (
                          <span className="ml-2 text-[#6B5E53] dark:text-[#B8AFA6] font-medium tabular-nums">
                            · {cat.momChangePct >= 0 ? '+' : ''}
                            {cat.momChangePct}% MoM
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <CategoryArcGauge percentUsed={effectivePercent} strokeColor={strokeColor} />
                </div>

                <div className="flex items-baseline justify-between gap-2 tabular-nums">
                  <div>
                    <p className="text-xl font-bold text-[#181310] dark:text-[#FAF8F5]">
                      {effectiveRemaining >= 0
                        ? `${formatInr(effectiveRemaining)} left`
                        : `${formatInr(Math.abs(effectiveRemaining))} over`}
                    </p>
                    <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6] mt-0.5">
                      {formatInr(cat.spentInr)} spent of {formatInr(draftVal)}
                      {cat.prevSpentInr > 0 && ` · Last mo ${formatInr(cat.prevSpentInr)}`}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#181310]/10 dark:border-white/10 space-y-2.5">
                  <input
                    type="range"
                    aria-label={`Slide ${cat.label} budget`}
                    min={0}
                    max={Math.max(25000, Math.ceil(draftVal / 5000) * 5000)}
                    step={500}
                    value={draftVal}
                    onChange={(e) =>
                      setDraftLimits((prev) => ({ ...prev, [cat.category]: e.target.value }))
                    }
                    className="glass-range"
                  />

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor={`cap-${cat.category}`}
                        className="text-xs text-[#6B5E53] dark:text-[#B8AFA6]"
                      >
                        Budget
                      </label>
                      <RupeeInput
                        id={`cap-${cat.category}`}
                        value={draftLimits[cat.category] ?? String(cat.limitInr)}
                        onChange={(val) =>
                          setDraftLimits((prev) => ({ ...prev, [cat.category]: val }))
                        }
                        showPreview={false}
                        wrapperClassName="w-28"
                        inputClassName="h-9 text-xs rounded-xl"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={savingCategory === cat.category}
                      onClick={() => handleSaveCategory(budgetObj)}
                      className={`min-h-[40px] px-3.5 text-xs font-semibold rounded-xl active:scale-[0.97] transition-all whitespace-nowrap disabled:opacity-60 ${
                        isDirty
                          ? 'bg-[#F97316] text-white hover:bg-[#EA580C]'
                          : savedCategory === cat.category
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                            : 'text-[#181310] dark:text-[#FAF8F5] glass-subpanel hover:bg-white/80 dark:hover:bg-white/15'
                      }`}
                    >
                      {savingCategory === cat.category
                        ? 'Saving...'
                        : savedCategory === cat.category && !isDirty
                          ? 'Saved ✓'
                          : 'Update'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
