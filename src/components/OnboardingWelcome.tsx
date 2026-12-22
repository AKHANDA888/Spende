import { CheckCircle2, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useState, type FormEvent, type MouseEvent } from 'react';
import { formatInr, validateProfileInput, type SpendyProfile } from '../utils/spendy';
import { RupeeInput } from './RupeeInput';
import { SpendyLogo } from './SpendyLogo';

interface OnboardingWelcomeProps {
  profile: SpendyProfile;
  isDark: boolean;
  isSignedIn?: boolean;
  onToggleTheme: (e?: MouseEvent<HTMLButtonElement>) => void;
  onCompleteOnboarding: (updated: SpendyProfile) => Promise<void> | void;
  onSkipToDemo: () => void;
}

export function OnboardingWelcome({
  profile,
  isDark,
  isSignedIn = false,
  onToggleTheme,
  onCompleteOnboarding,
  onSkipToDemo,
}: OnboardingWelcomeProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [upiHandle, setUpiHandle] = useState(profile.upiHandle || 'example@upi');
  const [bankName, setBankName] = useState(profile.bankName);
  const [monthlyIncomeInr, setMonthlyIncomeInr] = useState(
    profile.monthlyIncomeInr > 0 ? String(profile.monthlyIncomeInr) : ''
  );
  const [monthlyBudgetInr, setMonthlyBudgetInr] = useState(
    profile.monthlyBudgetInr > 0 ? String(profile.monthlyBudgetInr) : ''
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const incomeNum = Math.max(0, Math.round(Number(monthlyIncomeInr) || 0));
  const budgetNum = Math.max(0, Math.round(Number(monthlyBudgetInr) || 0));
  const investDifference = Math.max(0, incomeNum - budgetNum);

  const isUpiValidFormat = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/.test(upiHandle.trim());

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const result = validateProfileInput({
      displayName,
      upiHandle,
      bankName,
      monthlyIncomeInr: monthlyIncomeInr.trim() === '' ? Number.NaN : Number(monthlyIncomeInr),
      monthlyBudgetInr: monthlyBudgetInr.trim() === '' ? Number.NaN : Number(monthlyBudgetInr),
      monthlyInvestGoalInr: investDifference,
      onboardingDone: true,
    });

    if (!result.valid) {
      setErrors(result.errors);
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      await onCompleteOnboarding(result.sanitized);
    } catch {
      setErrors({ form: 'Could not save setup. Please try again.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen glass-ambient-bg text-[#181310] dark:text-[#FAF8F5] flex flex-col">
      <header className="h-16 px-4 sm:px-8 flex items-center justify-between max-w-5xl w-full mx-auto">
        <SpendyLogo size="lg" />

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl glass-subpanel text-[#52473E] dark:text-[#FAF8F5] hover:bg-white/80 dark:hover:bg-white/15 active:scale-[0.97] transition-all"
          >
            {isDark ? <Sun className="w-4 h-4 text-[#FB923C]" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
          </button>
          <button
            type="button"
            onClick={onSkipToDemo}
            className="min-h-[44px] px-4 text-xs font-semibold text-[#52473E] dark:text-[#FAF8F5] hover:text-[#181310] dark:hover:text-white rounded-2xl glass-subpanel hover:bg-white/80 dark:hover:bg-white/15 active:scale-[0.97] transition-all whitespace-nowrap"
          >
            {isSignedIn ? 'Skip Setup' : 'Skip to Demo'}
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <section className="lg:col-span-5 glass-vault-card text-[#FAF8F5] rounded-3xl p-7 flex flex-col justify-between relative overflow-hidden">
            <div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-xs font-semibold text-[#FDBA74]">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>UPI-First Finance</span>
              </span>
              <h1 className="text-2xl sm:text-[32px] font-extrabold tracking-[-0.03em] mt-4 leading-[1.14]">
                Spend with a plan, invest the rest.
              </h1>
            </div>

            <div className="my-6 flex items-center justify-center">
              {(() => {
                const total = Math.max(1, incomeNum);
                const budgetShare = Math.min(1, budgetNum / total);
                const investShare = Math.max(0, 1 - budgetShare);
                const r = 46;
                const c = 2 * Math.PI * r;
                const investDash = investShare * c;
                const budgetDash = budgetShare * c;
                return (
                  <div className="relative w-36 h-36 flex items-center justify-center">
                    <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90" aria-hidden="true">
                      <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="14" />
                      <circle
                        cx="60"
                        cy="60"
                        r={r}
                        fill="none"
                        stroke="#10B981"
                        strokeWidth="14"
                        strokeDasharray={`${investDash} ${c}`}
                        strokeDashoffset={0}
                        style={{ transition: 'stroke-dasharray 300ms ease-out' }}
                      />
                      <circle
                        cx="60"
                        cy="60"
                        r={r}
                        fill="none"
                        stroke="#F97316"
                        strokeWidth="14"
                        strokeDasharray={`${budgetDash} ${c}`}
                        strokeDashoffset={-investDash}
                        style={{ transition: 'stroke-dasharray 300ms ease-out, stroke-dashoffset 300ms ease-out' }}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="text-[10px] text-[#D6CEC5]">Monthly Surplus</span>
                      <span className="text-sm font-bold text-emerald-400 tabular-nums">
                        {formatInr(investDifference)}
                      </span>
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="pt-4 border-t border-white/10 grid grid-cols-2 gap-3 text-xs tabular-nums">
              <div>
                <span className="text-[#B8AFA6] block">Take-Home</span>
                <span className="font-semibold text-[#FAF8F5]">{formatInr(incomeNum)}</span>
              </div>
              <div className="text-right">
                <span className="text-[#B8AFA6] block">Monthly Budget</span>
                <span className="font-semibold text-[#FB923C]">{formatInr(budgetNum)}</span>
              </div>
            </div>
          </section>

          <section className="lg:col-span-7 glass-panel rounded-3xl p-6 sm:p-8">
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-[-0.025em] text-[#181310] dark:text-[#FAF8F5]">
              Welcome to Spendy
            </h2>
            <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6] mt-1">
              Verify your UPI ID and set your monthly budget in seconds.
            </p>

            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="welcome-upi"
                  className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1.5"
                >
                  Link UPI ID
                </label>
                <div className="relative">
                  <input
                    id="welcome-upi"
                    type="text"
                    placeholder="example@upi"
                    value={upiHandle}
                    onChange={(e) => setUpiHandle(e.target.value)}
                    className="w-full h-12 pl-4 pr-11 text-sm font-medium glass-input rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                  />
                  {isUpiValidFormat && (
                    <CheckCircle2
                      className="w-5 h-5 text-emerald-600 dark:text-emerald-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                  )}
                </div>
                {errors.upiHandle && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.upiHandle}</p>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {(['@upi', '@okicici', '@okhdfcbank', '@ybl'] as const).map((suffix) => {
                    const localPart = (upiHandle.split('@')[0] || 'aarav').trim() || 'aarav';
                    return (
                      <button
                        key={suffix}
                        type="button"
                        onClick={() => setUpiHandle(`${localPart}${suffix}`)}
                        className="px-2.5 py-1 text-[11px] font-semibold rounded-lg glass-subpanel text-[#52473E] dark:text-[#FAF8F5] hover:text-[#EA580C] dark:hover:text-[#FB923C] active:scale-[0.96] transition-all"
                      >
                        {suffix}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="welcome-name"
                    className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1.5"
                  >
                    Your Name
                  </label>
                  <input
                    id="welcome-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full h-11 px-3.5 text-sm glass-input rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                  />
                  {errors.displayName && (
                    <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.displayName}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="welcome-bank"
                    className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1.5"
                  >
                    Linked Bank
                  </label>
                  <input
                    id="welcome-bank"
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full h-11 px-3.5 text-sm glass-input rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                  />
                  {errors.bankName && (
                    <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.bankName}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="welcome-income"
                    className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1.5"
                  >
                    Monthly Income (₹)
                  </label>
                  <RupeeInput
                    id="welcome-income"
                    placeholder="85000"
                    value={monthlyIncomeInr}
                    onChange={setMonthlyIncomeInr}
                    inputClassName="h-11 text-sm rounded-2xl"
                  />
                  {errors.monthlyIncomeInr && (
                    <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.monthlyIncomeInr}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="welcome-budget"
                    className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1.5"
                  >
                    Monthly Budget (₹)
                  </label>
                  <RupeeInput
                    id="welcome-budget"
                    placeholder="35000"
                    value={monthlyBudgetInr}
                    onChange={setMonthlyBudgetInr}
                    inputClassName="h-11 text-sm rounded-2xl"
                  />
                  {errors.monthlyBudgetInr && (
                    <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.monthlyBudgetInr}</p>
                  )}
                </div>
              </div>

              {errors.form && (
                <p className="text-xs text-red-600 dark:text-red-400">{errors.form}</p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full h-12 mt-2 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-gradient-to-r from-[#F97316] to-[#EA580C] hover:brightness-110 border border-white/20 rounded-2xl shadow-md shadow-orange-950/25 active:scale-[0.97] transition-all disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>{saving ? 'Verifying UPI...' : 'Verify & Link UPI'}</span>
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
