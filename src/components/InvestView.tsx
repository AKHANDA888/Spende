import { ChevronDown, Pencil, Plus, Sparkles, Trash2, TrendingUp, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  ASSET_TYPE_TO_BUCKET,
  BUCKET_TO_ASSET_TYPE,
  PORTFOLIO_BUCKETS,
  formatInr,
  validateInvestmentInput,
  type PortfolioBucket,
  type SpendyInvestment,
  type SpendySummary,
} from '../utils/spendy';
import { CollapsibleDeleteItem } from './CollapsibleDeleteItem';
import { RupeeInput } from './RupeeInput';
import {
  AnimatedNumber,
  AssetBucketBadge,
  ConfettiBurst,
  HoldingSparkline,
  getBucketBarClass,
} from './VisualPrimitives';
import { Chart3DAreaPerformance } from './charts/Chart3DAreaPerformance';

interface InvestViewProps {
  investments: SpendyInvestment[];
  summary: SpendySummary;
  onAddInvestment: (inv: Omit<SpendyInvestment, 'id'>) => Promise<void> | void;
  onUpdateInvestment: (investmentId: string, inv: Omit<SpendyInvestment, 'id'>) => Promise<void> | void;
  onTopUpInvestment: (investmentId: string, amountInr: number) => Promise<void> | void;
  onDeleteInvestment: (investmentId: string) => Promise<void> | void;
}

export function InvestView({
  investments,
  summary,
  onAddInvestment,
  onUpdateInvestment,
  onTopUpInvestment,
  onDeleteInvestment,
}: InvestViewProps) {
  const [name, setName] = useState('');
  const [bucket, setBucket] = useState<PortfolioBucket>('Mutual Funds');
  const [monthlySipInr, setMonthlySipInr] = useState('');
  const [investedInr, setInvestedInr] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [celebrationMsg, setCelebrationMsg] = useState('');
  const [topUpError, setTopUpError] = useState('');
  const [confettiKey, setConfettiKey] = useState(0);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [editingInv, setEditingInv] = useState<SpendyInvestment | null>(null);
  const [editName, setEditName] = useState('');
  const [editBucket, setEditBucket] = useState<PortfolioBucket>('Mutual Funds');
  const [editSip, setEditSip] = useState('');
  const [editInvested, setEditInvested] = useState('');
  const [editCurrentVal, setEditCurrentVal] = useState('');
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [editSaving, setEditSaving] = useState(false);

  useEffect(() => {
    if (!celebrationMsg) return;
    const t = window.setTimeout(() => setCelebrationMsg(''), 3200);
    return () => window.clearTimeout(t);
  }, [celebrationMsg]);

  useEffect(() => {
    if (!confirmDeleteId) return;
    const t = window.setTimeout(() => setConfirmDeleteId(null), 3000);
    return () => window.clearTimeout(t);
  }, [confirmDeleteId]);

  useEffect(() => {
    if (!editingInv) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditingInv(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingInv]);

  const openEditHolding = (inv: SpendyInvestment) => {
    setEditingInv(inv);
    setEditName(inv.name);
    setEditBucket(ASSET_TYPE_TO_BUCKET[inv.assetType]);
    setEditSip(String(inv.monthlySipInr));
    setEditInvested(String(inv.investedInr));
    setEditCurrentVal(String(inv.currentValueInr));
    setEditErrors({});
  };

  const handleSaveEditHolding = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingInv) return;
    const validation = validateInvestmentInput({
      name: editName,
      assetType: BUCKET_TO_ASSET_TYPE[editBucket],
      monthlySipInr: editSip === '' ? 0 : editSip,
      investedInr: editInvested === '' ? 0 : editInvested,
      currentValueInr: editCurrentVal === '' ? 0 : editCurrentVal,
    });
    if (!validation.valid) {
      setEditErrors(validation.errors);
      return;
    }
    setEditErrors({});
    setEditSaving(true);
    try {
      await onUpdateInvestment(editingInv.id, validation.sanitized);
      setEditingInv(null);
    } catch {
      setEditErrors({ form: 'Could not update holding. Please try again.' });
    } finally {
      setEditSaving(false);
    }
  };

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setCelebrationMsg('');
    const validation = validateInvestmentInput({
      name,
      assetType: BUCKET_TO_ASSET_TYPE[bucket],
      monthlySipInr: monthlySipInr === '' ? 0 : monthlySipInr,
      investedInr: investedInr === '' ? 0 : investedInr,
      currentValueInr: investedInr === '' ? 0 : investedInr,
    });
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      await onAddInvestment(validation.sanitized);
      setConfettiKey((k) => k + 1);
      setCelebrationMsg(
        `Added ${validation.sanitized.name} to ${bucket} · ${formatInr(summary.readyToInvestInr)} left in invest target`
      );
      setName('');
      setMonthlySipInr('');
      setInvestedInr('');
    } catch {
      setErrors({ form: 'Could not add holding. Please try again.' });
    } finally {
      setSaving(false);
    }
  };

  const remainingCashInr = Math.max(
    0,
    summary.monthlyIncomeInr - summary.totalSpentInr - summary.investedThisMonthInr
  );

  const handleTopUp = async (inv: SpendyInvestment) => {
    setCelebrationMsg('');
    setTopUpError('');
    if (remainingCashInr < 2000) {
      setTopUpError(
        `Need at least ₹2,000 in remaining cash to top up ${inv.name} (${formatInr(remainingCashInr)} left).`
      );
      return;
    }
    const surplusBefore = summary.readyToInvestInr;
    try {
      await onTopUpInvestment(inv.id, 2000);
      const remainingAfter = Math.max(0, surplusBefore - 2000);
      setConfettiKey((k) => k + 1);
      setCelebrationMsg(
        `Topped up ${inv.name} by ₹2,000 · ${formatInr(remainingAfter)} surplus left this month`
      );
    } catch {
      setTopUpError(`Could not top up ${inv.name}. Please try again.`);
    }
  };

  const totalBucketVal = Math.max(1, summary.totalPortfolioValueInr);

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <article className="lg:col-span-5 glass-panel rounded-3xl p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#6B5E53] dark:text-[#B8AFA6]">
              Total Portfolio Valuation
            </p>
            <div className="mt-1.5 flex items-baseline gap-2.5">
              <p
                data-testid="portfolio-total-val"
                className="text-3xl sm:text-4xl font-extrabold tracking-[-0.035em] text-[#181310] dark:text-[#FAF8F5] tabular-nums"
              >
                <AnimatedNumber value={summary.totalPortfolioValueInr} />
              </p>
              <span
                className={`text-xs font-semibold tabular-nums ${
                  summary.portfolioGainInr >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'
                }`}
              >
                {summary.portfolioGainInr >= 0 ? '+' : ''}
                {formatInr(summary.portfolioGainInr)} ({summary.portfolioGainPercent}%)
              </span>
            </div>
            <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6] mt-1 tabular-nums">
              Invested {formatInr(summary.totalPortfolioInvestedInr)} · SIPs{' '}
              {formatInr(summary.monthlySipTotalInr)}/mo
            </p>

            <div className="mt-4 h-2.5 w-full rounded-full bg-[#181310]/10 dark:bg-white/10 overflow-hidden flex gap-0.5 p-0.5">
              {summary.portfolioBuckets.map((b) => {
                const share = Math.round((b.currentValueInr / totalBucketVal) * 100);
                if (share <= 0) return null;
                return (
                  <div
                    key={b.bucket}
                    className={`h-full rounded-full transition-all duration-500 ${getBucketBarClass(b.bucket)}`}
                    style={{ width: `${Math.max(5, share)}%` }}
                    title={`${b.bucket}: ${share}%`}
                  />
                );
              })}
            </div>
          </div>

          <div className="mt-5 divide-y divide-[#181310]/8 dark:divide-white/10">
            {summary.portfolioBuckets.map((b) => {
              const share = Math.round((b.currentValueInr / totalBucketVal) * 100);
              return (
                <div key={b.bucket} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <AssetBucketBadge bucket={b.bucket} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#181310] dark:text-[#FAF8F5] truncate">
                        {b.bucket}
                      </p>
                      <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6] tabular-nums">
                        {share}% share · {formatInr(b.monthlySipInr)}/mo
                      </p>
                    </div>
                  </div>
                  <div className="text-right tabular-nums shrink-0">
                    <p className="text-sm font-bold text-[#181310] dark:text-[#FAF8F5]">
                      {formatInr(b.currentValueInr)}
                    </p>
                    <p
                      className={`text-xs font-medium ${
                        b.gainInr >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'
                      }`}
                    >
                      {b.gainInr >= 0 ? '+' : ''}
                      {formatInr(b.gainInr)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </article>

        <article className="lg:col-span-7 glass-panel rounded-3xl p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-4 mb-2">
            <div>
              <p className="text-xs font-medium text-[#EA580C] dark:text-[#FB923C]">Portfolio Growth</p>
              <h2 className="text-base sm:text-lg font-bold text-[#181310] dark:text-[#FAF8F5] mt-0.5">
                3-Month Portfolio Performance
              </h2>
            </div>
            <span className="text-xs font-semibold text-[#6B5E53] dark:text-[#B8AFA6] tabular-nums">
              {summary.threeMonthRangeLabel}
            </span>
          </div>

          <Chart3DAreaPerformance points={summary.threeMonthPerformance} />
        </article>
      </section>

      {topUpError && (
        <div
          role="alert"
          className="px-4 py-3 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-500/30 text-xs font-semibold text-red-700 dark:text-red-300"
        >
          {topUpError}
        </div>
      )}

      {celebrationMsg && (
        <div
          role="status"
          className="relative animate-celebrate flex items-center gap-2 px-4 py-3 rounded-2xl glass-subpanel border-emerald-500/30 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
        >
          <ConfettiBurst burstKey={confettiKey} />
          <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{celebrationMsg}</span>
        </div>
      )}

      <section
        aria-label="Add investment holding"
        className="glass-panel rounded-3xl p-5 sm:p-6"
      >
        <div className="pb-4 border-b border-[#181310]/10 dark:border-white/10">
          <h2 className="text-base font-bold text-[#181310] dark:text-[#FAF8F5]">
            Add Investment Holding
          </h2>
        </div>

        <form onSubmit={handleAddSubmit} noValidate className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3.5">
          <div className="lg:col-span-2">
            <label htmlFor="inv-name" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
              Fund or Asset Name
            </label>
            <input
              id="inv-name"
              type="text"
              placeholder="e.g. Nifty Next 50 Index Fund"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-10 px-3 text-sm glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
            />
            {errors.name && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.name}</p>}
          </div>

          <div>
            <label htmlFor="inv-type" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
              Category
            </label>
            <div className="relative">
              <select
                id="inv-type"
                value={bucket}
                onChange={(e) => setBucket(e.target.value as PortfolioBucket)}
                className="w-full h-10 pl-3 pr-9 text-sm glass-input rounded-xl appearance-none focus:outline-none focus:ring-2 focus:ring-[#F97316]"
              >
                {PORTFOLIO_BUCKETS.map((b) => (
                  <option
                    key={b}
                    value={b}
                    className="bg-[#FAF8F5] dark:bg-[#1E1712] text-[#181310] dark:text-[#FAF8F5]"
                  >
                    {b}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-4 h-4 text-[#6B5E53] dark:text-[#A89D93] pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>
          </div>

          <div>
            <label htmlFor="inv-sip" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
              Monthly SIP (₹)
            </label>
            <RupeeInput
              id="inv-sip"
              placeholder="3000"
              value={monthlySipInr}
              onChange={setMonthlySipInr}
              inputClassName="h-10 text-sm rounded-xl"
            />
            {errors.monthlySipInr && (
              <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.monthlySipInr}</p>
            )}
          </div>

          <div>
            <label htmlFor="inv-invested" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
              Invested So Far (₹)
            </label>
            <RupeeInput
              id="inv-invested"
              placeholder="15000"
              value={investedInr}
              onChange={setInvestedInr}
              inputClassName="h-10 text-sm rounded-xl"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[42px] px-4 inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-white bg-gradient-to-r from-[#F97316] to-[#EA580C] hover:brightness-110 rounded-xl active:scale-[0.97] whitespace-nowrap disabled:opacity-60"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{saving ? 'Adding...' : 'Add Holding'}</span>
            </button>
          </div>
          {errors.form && (
            <p className="sm:col-span-2 lg:col-span-6 text-xs text-red-600 dark:text-red-400">
              {errors.form}
            </p>
          )}
        </form>
      </section>

      <section
        aria-label="Investment holdings list"
        className="glass-panel rounded-3xl overflow-hidden"
      >
        <div className="px-5 sm:px-6 py-4 border-b border-[#181310]/10 dark:border-white/10 flex items-center justify-between gap-4">
          <h2 className="text-base font-bold text-[#181310] dark:text-[#FAF8F5]">
            Your Holdings ({investments.length})
          </h2>
          <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6] tabular-nums">
            Remaining invest target:{' '}
            <span className="font-semibold text-[#EA580C] dark:text-[#FB923C]">
              {formatInr(summary.readyToInvestInr)}
            </span>
          </p>
        </div>

        {investments.length === 0 ? (
          <div className="p-10 flex flex-col items-center justify-center text-center gap-3">
            <div className="w-11 h-11 rounded-2xl glass-subpanel flex items-center justify-center text-[#EA580C] dark:text-[#FB923C]">
              <TrendingUp className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#181310] dark:text-[#FAF8F5]">
                No holdings added yet
              </p>
              <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6]">
                Add your first Mutual Fund SIP, Stock ETF, or Fixed Deposit above to track 3-month growth.
              </p>
            </div>
            <button
              type="button"
              onClick={() => document.getElementById('inv-name')?.focus()}
              className="min-h-[38px] px-4 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-xl active:scale-[0.97] transition-all"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add First Holding</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#181310]/8 dark:divide-white/10">
            {investments.map((inv) => {
              const gain = inv.currentValueInr - inv.investedInr;
              const holdingBucket = ASSET_TYPE_TO_BUCKET[inv.assetType];
              const isConfirming = confirmDeleteId === inv.id;
              return (
                <CollapsibleDeleteItem
                  key={inv.id}
                  onDelete={() => onDeleteInvestment(inv.id)}
                >
                  {({ isDeleting, triggerDelete }) => (
                    <div className="px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-white/45 dark:hover:bg-white/[0.04] transition-colors">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <AssetBucketBadge bucket={holdingBucket} />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#181310] dark:text-[#FAF8F5] truncate">
                            {inv.name}
                          </p>
                          <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6] mt-0.5 tabular-nums">
                            {holdingBucket} · SIP {formatInr(inv.monthlySipInr)}/mo · Invested{' '}
                            {formatInr(inv.investedInr)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                        <HoldingSparkline
                          investedInr={inv.investedInr}
                          currentValueInr={inv.currentValueInr}
                          seedId={inv.id}
                        />

                        <div className="text-left sm:text-right tabular-nums">
                          <p className="text-sm font-bold text-[#181310] dark:text-[#FAF8F5]">
                            {formatInr(inv.currentValueInr)}
                          </p>
                          <p
                            className={`text-xs font-medium ${
                              gain >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'
                            }`}
                          >
                            {gain >= 0 ? '+' : ''}
                            {formatInr(gain)}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleTopUp(inv)}
                            className="min-h-[40px] px-3 text-xs font-semibold text-[#EA580C] dark:text-[#FB923C] border border-[#F97316]/35 hover:bg-orange-500/12 rounded-xl active:scale-[0.97] whitespace-nowrap"
                          >
                            Top up ₹2,000
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditHolding(inv)}
                            aria-label={`Edit ${inv.name}`}
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#8A7D72] dark:text-[#B8AFA6] hover:text-[#181310] dark:hover:text-[#FAF8F5] hover:bg-[#181310]/5 dark:hover:bg-white/10 transition-colors"
                          >
                            <Pencil className="w-4 h-4" aria-hidden="true" />
                          </button>
                          {isConfirming ? (
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => {
                                setConfirmDeleteId(null);
                                triggerDelete();
                              }}
                              aria-label={`Confirm delete ${inv.name}`}
                              className="min-h-[44px] px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold active:scale-[0.96] transition-all whitespace-nowrap disabled:opacity-50"
                            >
                              Confirm?
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteId(inv.id)}
                              aria-label={`Delete ${inv.name}`}
                              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#8A7D72] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors disabled:opacity-50"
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
      </section>

      {editingInv && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-holding-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingInv(null);
          }}
          className="animate-backdrop-in fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#120D0A]/65 backdrop-blur-sm p-0 sm:p-4"
        >
          <div className="animate-sheet-up w-full sm:max-w-md bg-[#FFFDF9]/92 dark:bg-[#1E1712]/90 backdrop-blur-xl border border-[#181310]/10 dark:border-white/15 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-4 pb-3.5 border-b border-[#181310]/10 dark:border-white/10">
              <h2 id="edit-holding-title" className="text-lg font-extrabold tracking-[-0.02em] text-[#181310] dark:text-[#FAF8F5]">
                Edit Investment Holding
              </h2>
              <button
                type="button"
                onClick={() => setEditingInv(null)}
                aria-label="Close edit holding modal"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl text-[#6B5E53] dark:text-[#B8AFA6] hover:bg-[#181310]/5 dark:hover:bg-white/10"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveEditHolding} noValidate className="mt-4 space-y-4">
              <div>
                <label htmlFor="edit-inv-name" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
                  Fund or Asset Name
                </label>
                <input
                  id="edit-inv-name"
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-11 px-3.5 text-sm glass-input rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                />
                {editErrors.name && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{editErrors.name}</p>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="edit-inv-bucket" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
                    Category
                  </label>
                  <div className="relative">
                    <select
                      id="edit-inv-bucket"
                      value={editBucket}
                      onChange={(e) => setEditBucket(e.target.value as PortfolioBucket)}
                      className="w-full h-11 pl-3.5 pr-9 text-sm glass-input rounded-2xl appearance-none focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                    >
                      {PORTFOLIO_BUCKETS.map((b) => (
                        <option
                          key={b}
                          value={b}
                          className="bg-[#FAF8F5] dark:bg-[#1E1712] text-[#181310] dark:text-[#FAF8F5]"
                        >
                          {b}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="w-4 h-4 text-[#6B5E53] dark:text-[#A89D93] pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="edit-inv-sip" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
                    Monthly SIP (₹)
                  </label>
                  <RupeeInput
                    id="edit-inv-sip"
                    value={editSip}
                    onChange={setEditSip}
                    inputClassName="h-11 text-sm rounded-2xl"
                  />
                  {editErrors.monthlySipInr && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{editErrors.monthlySipInr}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="edit-inv-invested" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
                    Invested Principal (₹)
                  </label>
                  <RupeeInput
                    id="edit-inv-invested"
                    value={editInvested}
                    onChange={setEditInvested}
                    inputClassName="h-11 text-sm rounded-2xl"
                  />
                  {editErrors.investedInr && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{editErrors.investedInr}</p>}
                </div>

                <div>
                  <label htmlFor="edit-inv-current" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
                    Current Market Value (₹)
                  </label>
                  <RupeeInput
                    id="edit-inv-current"
                    value={editCurrentVal}
                    onChange={setEditCurrentVal}
                    inputClassName="h-11 text-sm rounded-2xl"
                  />
                  {editErrors.currentValueInr && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{editErrors.currentValueInr}</p>}
                </div>
              </div>

              {editErrors.form && <p className="text-xs text-red-600 dark:text-red-400">{editErrors.form}</p>}

              <div className="pt-3 border-t border-[#181310]/10 dark:border-white/10 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditingInv(null)}
                  className="min-h-[44px] px-4 py-2 text-sm font-semibold text-[#52473E] dark:text-[#FAF8F5] hover:bg-[#181310]/5 dark:hover:bg-white/10 rounded-2xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-gradient-to-r from-[#F97316] to-[#EA580C] hover:brightness-110 rounded-2xl shadow-md disabled:opacity-60"
                >
                  {editSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
