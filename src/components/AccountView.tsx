import {
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  History,
  KeyRound,
  Link2,
  MailWarning,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  fetchAuditLogsApi,
  fetchConsentsApi,
  revokeConsentApi,
  type SpendyAccount,
  type SpendyAuditLog,
  type SpendyConsent,
} from '../lib/api';
import { PhaseFivePanels } from './PhaseFivePanels';
import type { SampleCredentialsInfo, SpendyAuthUser } from '../lib/session';
import {
  formatInr,
  summaryReportToCsv,
  validateProfileInput,
  type SpendyProfile,
  type SpendySummary,
} from '../utils/spendy';
import { RupeeInput } from './RupeeInput';

interface AccountViewProps {
  profile: SpendyProfile;
  summary: SpendySummary;
  user: SpendyAuthUser | null;
  sampleCredentials?: SampleCredentialsInfo | null;
  accounts?: SpendyAccount[];
  authReady: boolean;
  authBusy?: boolean;
  authError?: string;
  onSaveProfile: (updated: SpendyProfile) => Promise<void> | void;
  onAddAccount?: (input: {
    institutionName: string;
    accountType: string;
    upiHandle: string;
    maskedNumber: string;
    isPrimary: boolean;
  }) => Promise<void>;
  onDeleteAccount?: (id: string) => Promise<void>;
  onResendVerification?: () => Promise<void>;
  onRefreshVerification?: () => Promise<void>;
  onOpenAuth: () => void;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onResetDemoData: () => void;
  onExportSummaryCsv?: (monthKey: string) => void;
  onExportAccountArchive?: () => Promise<void>;
  onDeleteUserAccount?: (reason?: string) => Promise<void>;
  isAdmin?: boolean;
  onOpenAdmin?: () => void;
}

export function AccountView({
  profile,
  summary,
  user,
  sampleCredentials = null,
  accounts = [],
  authReady,
  authBusy = false,
  authError = '',
  onSaveProfile,
  onAddAccount,
  onDeleteAccount,
  onResendVerification,
  onRefreshVerification,
  onOpenAuth,
  onSignInGoogle,
  onSignOutGoogle,
  onResetDemoData,
  onExportSummaryCsv,
  onExportAccountArchive,
  onDeleteUserAccount,
  isAdmin = false,
  onOpenAdmin,
}: AccountViewProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [upiHandle, setUpiHandle] = useState(profile.upiHandle);
  const [bankName, setBankName] = useState(profile.bankName);
  const [monthlyIncomeInr, setMonthlyIncomeInr] = useState(String(profile.monthlyIncomeInr));
  const [monthlyBudgetInr, setMonthlyBudgetInr] = useState(String(profile.monthlyBudgetInr));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [savedNotice, setSavedNotice] = useState('');
  const [saving, setSaving] = useState(false);

  // Connected bank account add form (signed-in PostgreSQL)
  const [addAccountOpen, setAddAccountOpen] = useState(false);
  const [newBankName, setNewBankName] = useState('');
  const [newAccountType, setNewAccountType] = useState('savings');
  const [newAccountUpi, setNewAccountUpi] = useState('');
  const [newAccountMask, setNewAccountMask] = useState('•••• 8210');
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountError, setAccountError] = useState('');

  // Email verification status
  const [verifyNotice, setVerifyNotice] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);

  // Security Audit Trail
  const [auditOpen, setAuditOpen] = useState(false);
  const [auditLogs, setAuditLogs] = useState<SpendyAuditLog[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  // DPDP Privacy, Consent & Erasure
  const [consentsOpen, setConsentsOpen] = useState(false);
  const [consents, setConsents] = useState<SpendyConsent[]>([]);
  const [consentsLoading, setConsentsLoading] = useState(false);
  const [privacyNotice, setPrivacyNotice] = useState('');
  const [privacyError, setPrivacyError] = useState('');
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [copiedField, setCopiedField] = useState<'email' | 'password' | null>(null);

  const copyCredentialField = (field: 'email' | 'password', value: string) => {
    try {
      void navigator.clipboard?.writeText(value);
    } catch {
      // Ignore clipboard failures
    }
    setCopiedField(field);
    window.setTimeout(() => setCopiedField(null), 1600);
  };

  useEffect(() => {
    setDisplayName(profile.displayName);
    setUpiHandle(profile.upiHandle);
    setBankName(profile.bankName);
    setMonthlyIncomeInr(String(profile.monthlyIncomeInr));
    setMonthlyBudgetInr(String(profile.monthlyBudgetInr));
  }, [profile]);

  useEffect(() => {
    if (!savedNotice) return;
    const t = window.setTimeout(() => setSavedNotice(''), 3000);
    return () => window.clearTimeout(t);
  }, [savedNotice]);

  useEffect(() => {
    if (!auditOpen || !user) return;
    let active = true;
    setAuditLoading(true);
    fetchAuditLogsApi()
      .then((logs) => {
        if (active) setAuditLogs(logs);
      })
      .catch(() => {
        if (active) setAuditLogs([]);
      })
      .finally(() => {
        if (active) setAuditLoading(false);
      });
    return () => {
      active = false;
    };
  }, [auditOpen, user]);

  useEffect(() => {
    if (!consentsOpen || !user) return;
    let active = true;
    setConsentsLoading(true);
    fetchConsentsApi()
      .then((items) => {
        if (active) setConsents(items);
      })
      .catch(() => {
        if (active) setConsents([]);
      })
      .finally(() => {
        if (active) setConsentsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [consentsOpen, user]);

  const incomeNum = Math.max(0, Math.round(Number(monthlyIncomeInr) || 0));
  const budgetNum = Math.max(0, Math.round(Number(monthlyBudgetInr) || 0));
  const autoInvestGoal = Math.max(0, incomeNum - budgetNum);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSavedNotice('');
    const result = validateProfileInput({
      displayName,
      upiHandle,
      bankName,
      monthlyIncomeInr: monthlyIncomeInr.trim() === '' ? Number.NaN : Number(monthlyIncomeInr),
      monthlyBudgetInr: monthlyBudgetInr.trim() === '' ? Number.NaN : Number(monthlyBudgetInr),
      monthlyInvestGoalInr: autoInvestGoal,
      onboardingDone: true,
    });

    if (!result.valid) {
      setErrors(result.errors);
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      await onSaveProfile(result.sanitized);
      setSavedNotice('UPI link and monthly income plan saved.');
    } catch {
      setErrors({ form: 'Could not save account settings. Please try again.' });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateAccount = async (e: FormEvent) => {
    e.preventDefault();
    if (!onAddAccount) return;
    setAccountError('');
    if (newBankName.trim().length < 2) {
      setAccountError('Enter a bank or institution name (at least 2 characters).');
      return;
    }
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{1,62}@[a-zA-Z]{2,}[a-zA-Z0-9.-]*$/.test(newAccountUpi.trim())) {
      setAccountError('Enter a valid UPI ID (e.g. name@okicici).');
      return;
    }
    setAccountBusy(true);
    try {
      await onAddAccount({
        institutionName: newBankName.trim(),
        accountType: newAccountType,
        upiHandle: newAccountUpi.trim(),
        maskedNumber: newAccountMask.trim() || '•••• 0000',
        isPrimary: false,
      });
      setNewBankName('');
      setNewAccountUpi('');
      setAddAccountOpen(false);
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : 'Could not link account.');
    } finally {
      setAccountBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {user && isAdmin && onOpenAdmin && (
        <section
          aria-label="Admin dashboard access"
          className="glass-panel rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-[#F97316]/30"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#F97316] to-[#EA580C] text-white flex items-center justify-center shrink-0 shadow-sm">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#181310] dark:text-[#FAF8F5]">
                Admin Access Enabled
              </h2>
              <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6]">
                View total registered users, daily logins, and sign-in trends.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenAdmin}
            className="min-h-[42px] px-4 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white bg-gradient-to-r from-[#F97316] to-[#EA580C] hover:brightness-110 rounded-2xl shadow-md shadow-orange-950/25 active:scale-[0.97] whitespace-nowrap shrink-0"
          >
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>Open Admin Dashboard</span>
          </button>
        </section>
      )}
      {/* Row 1: Primary profile form (2/3) + Cloud Sync card (1/3) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        <section
          aria-label="UPI and monthly income settings"
          className="lg:col-span-2 glass-panel rounded-3xl p-5 sm:p-6 flex flex-col"
        >
          <div className="pb-4 border-b border-[#181310]/10 dark:border-white/10">
            <h2 className="text-lg font-extrabold tracking-[-0.025em] text-[#181310] dark:text-[#FAF8F5]">
              Linked UPI &amp; Monthly Plan
            </h2>
            <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6] mt-0.5">
              Update your primary UPI ID, bank account, and monthly take-home income
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-5 flex-1 flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="acc-name"
                  className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1"
                >
                  Full Name
                </label>
                <input
                  id="acc-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full h-11 px-3.5 text-sm glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                />
                {errors.displayName && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.displayName}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="acc-upi"
                  className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1"
                >
                  Primary UPI ID
                </label>
                <input
                  id="acc-upi"
                  type="text"
                  value={upiHandle}
                  onChange={(e) => setUpiHandle(e.target.value)}
                  className="w-full h-11 px-3.5 text-sm font-medium glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                />
                {errors.upiHandle && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.upiHandle}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="acc-bank"
                  className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1"
                >
                  Linked Bank Account
                </label>
                <input
                  id="acc-bank"
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="w-full h-11 px-3.5 text-sm glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                />
                {errors.bankName && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.bankName}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="acc-income"
                  className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1"
                >
                  Monthly Income (₹)
                </label>
                <RupeeInput
                  id="acc-income"
                  value={monthlyIncomeInr}
                  onChange={setMonthlyIncomeInr}
                  inputClassName="h-11 text-sm rounded-xl"
                />
                {errors.monthlyIncomeInr && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-1">
                    {errors.monthlyIncomeInr}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="acc-budget"
                  className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1"
                >
                  Monthly Budget (₹)
                </label>
                <RupeeInput
                  id="acc-budget"
                  value={monthlyBudgetInr}
                  onChange={setMonthlyBudgetInr}
                  inputClassName="h-11 text-sm rounded-xl"
                />
                {errors.monthlyBudgetInr && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-1">
                    {errors.monthlyBudgetInr}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-auto pt-4 border-t border-[#181310]/10 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs text-[#52473E] dark:text-[#D6CEC5]">
                  Planned investment surplus:{' '}
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {formatInr(autoInvestGoal)}
                  </span>
                </p>
                {savedNotice && (
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 mt-1">
                    {savedNotice}
                  </p>
                )}
                {errors.form && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.form}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-white bg-gradient-to-r from-[#F97316] to-[#EA580C] hover:brightness-110 border border-white/20 shadow-md shadow-orange-950/25 rounded-2xl active:scale-[0.97] whitespace-nowrap disabled:opacity-60"
              >
                <Check className="w-4 h-4 text-white" aria-hidden="true" />
                <span>{saving ? 'Saving...' : 'Save Account'}</span>
              </button>
            </div>
          </form>
        </section>

        <section
          aria-label="Cloud sync"
          className="glass-panel rounded-3xl p-5 sm:p-6 flex flex-col"
        >
          <div className="flex items-start justify-between gap-2 pb-4 border-b border-[#181310]/10 dark:border-white/10">
            <div>
              <h2 className="text-lg font-extrabold tracking-[-0.025em] text-[#181310] dark:text-[#FAF8F5]">
                PostgreSQL Cloud Sync
              </h2>
              <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6] mt-0.5">
                Cloud database &amp; session backup
              </p>
            </div>
            {user && (
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap ${
                  user.emailVerified
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-orange-500/15 text-[#EA580C] dark:text-[#FDBA74]'
                }`}
              >
                {user.emailVerified ? (
                  <>
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                    <span>Verified</span>
                  </>
                ) : (
                  <>
                    <MailWarning className="w-3 h-3" aria-hidden="true" />
                    <span>Unverified</span>
                  </>
                )}
              </span>
            )}
          </div>

          <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6] mt-4 leading-relaxed">
            {user
              ? `Signed in as ${user.email || user.displayName}. Every entry, budget, and holding is stored securely in PostgreSQL.`
              : 'Sign in or create a Spendy account to sync your budgets, UPI logs, and investment portfolio in PostgreSQL.'}
          </p>

          {user && !user.emailVerified && onResendVerification && (
            <div className="mt-3 rounded-2xl border border-[#F97316]/30 bg-orange-500/10 p-3 space-y-2">
              <p className="text-[11px] text-[#52473E] dark:text-[#D6CEC5]">
                Verify your email address to protect account recovery.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={verifyBusy}
                  onClick={async () => {
                    setVerifyBusy(true);
                    try {
                      await onResendVerification();
                      setVerifyNotice('Verification email sent. Check your inbox.');
                    } catch {
                      setVerifyNotice('Could not resend verification email right now.');
                    } finally {
                      setVerifyBusy(false);
                    }
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-[#F97316] to-[#EA580C] text-[11px] font-semibold text-white disabled:opacity-60"
                >
                  {verifyBusy ? 'Sending...' : 'Resend Link'}
                </button>
                {onRefreshVerification && (
                  <button
                    type="button"
                    disabled={verifyBusy}
                    onClick={async () => {
                      setVerifyBusy(true);
                      try {
                        await onRefreshVerification();
                      } finally {
                        setVerifyBusy(false);
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-xl glass-subpanel text-[11px] font-semibold text-[#181310] dark:text-[#FAF8F5] inline-flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" aria-hidden="true" />
                    <span>Refresh</span>
                  </button>
                )}
              </div>
              {verifyNotice && (
                <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  {verifyNotice}
                </p>
              )}
            </div>
          )}

          {authError && (
            <p
              role="alert"
              className="mt-3 text-xs font-medium text-red-700 dark:text-red-300 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2"
            >
              {authError}
            </p>
          )}

          {sampleCredentials && (
            <div
              data-testid="account-sample-credentials"
              className="mt-4 rounded-2xl border border-[#F97316]/35 bg-orange-500/10 p-3.5 space-y-2.5 text-xs"
            >
              <div className="flex items-center gap-1.5 font-bold text-[#181310] dark:text-[#FAF8F5]">
                <KeyRound className="w-3.5 h-3.5 text-[#F97316]" aria-hidden="true" />
                <span>Your Sample Credentials</span>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 glass-subpanel rounded-xl px-2.5 py-1.5">
                  <span className="truncate font-mono text-[11px] text-[#181310] dark:text-[#FAF8F5]">
                    {sampleCredentials.email}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyCredentialField('email', sampleCredentials.email)}
                    className="shrink-0 text-[11px] font-semibold text-[#EA580C] dark:text-[#FB923C] inline-flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" aria-hidden="true" />
                    <span>{copiedField === 'email' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 glass-subpanel rounded-xl px-2.5 py-1.5">
                  <span className="truncate font-mono text-[11px] text-[#181310] dark:text-[#FAF8F5]">
                    {sampleCredentials.password}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyCredentialField('password', sampleCredentials.password)}
                    className="shrink-0 text-[11px] font-semibold text-[#EA580C] dark:text-[#FB923C] inline-flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" aria-hidden="true" />
                    <span>{copiedField === 'password' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-[#6B5E53] dark:text-[#B8AFA6] leading-relaxed">
                Copy these credentials if you want to sign out and log back into this seeded PostgreSQL ledger later.
              </p>
            </div>
          )}

          {!user && authReady && (
            <div className="mt-4 space-y-2 text-xs">
              <div className="glass-subpanel rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5 text-[#52473E] dark:text-[#D6CEC5]">
                <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                <span>Private per-user PostgreSQL isolation</span>
              </div>
              <div className="glass-subpanel rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5 text-[#52473E] dark:text-[#D6CEC5]">
                <CheckCircle2 className="w-4 h-4 text-[#EA580C] dark:text-[#FB923C] shrink-0" aria-hidden="true" />
                <span>Cross-device sync for budgets &amp; SIPs</span>
              </div>
            </div>
          )}

          <div className="mt-auto pt-4 border-t border-[#181310]/10 dark:border-white/10 space-y-2.5">
            {!authReady ? (
              <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6]">Checking session...</p>
            ) : user ? (
              <button
                type="button"
                disabled={authBusy}
                onClick={onSignOutGoogle}
                className="w-full min-h-[44px] px-4 text-sm font-semibold text-[#181310] dark:text-[#FAF8F5] glass-subpanel hover:bg-[#FAF8F5]/85 dark:hover:bg-white/12 rounded-2xl active:scale-[0.97] whitespace-nowrap disabled:opacity-60"
              >
                {authBusy ? 'Signing out...' : 'Sign out'}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={onOpenAuth}
                  className="w-full min-h-[44px] px-4 text-sm font-semibold text-white bg-gradient-to-r from-[#F97316] to-[#EA580C] hover:brightness-110 border border-white/20 shadow-md shadow-orange-950/25 rounded-2xl active:scale-[0.97] whitespace-nowrap disabled:opacity-60"
                >
                  Sign In / Sign Up
                </button>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={onSignInGoogle}
                  className="w-full min-h-[42px] px-4 text-xs font-semibold text-[#52473E] dark:text-[#FAF8F5] glass-subpanel hover:bg-[#FAF8F5]/85 dark:hover:bg-white/12 rounded-2xl active:scale-[0.97] whitespace-nowrap disabled:opacity-60"
                >
                  {authBusy ? 'Connecting...' : 'Continue with Google'}
                </button>
              </>
            )}
          </div>
        </section>
      </div>

      {/* Row 2: Connected Accounts (+ Reset Demo Data side-by-side in Demo mode) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        <section
          aria-label="Connected accounts and Account Aggregator readiness"
          data-testid="connected-accounts-card"
          className={`${user ? 'lg:col-span-3' : 'lg:col-span-2'} glass-panel rounded-3xl p-5 sm:p-6 flex flex-col gap-4`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#181310] dark:text-[#FAF8F5]">
                Connected Accounts
              </h2>
              <p className="text-[11px] text-[#6B5E53] dark:text-[#B8AFA6] mt-0.5">
                UPI rails &amp; RBI Account Aggregator readiness
              </p>
            </div>
            <Link2 className="w-4 h-4 text-[#EA580C] dark:text-[#FB923C] shrink-0 mt-0.5" aria-hidden="true" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="glass-subpanel rounded-2xl px-3.5 py-3 flex flex-col gap-1 min-w-0">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-[#6B5E53] dark:text-[#B8AFA6]">
                <Building2 className="w-3.5 h-3.5 text-[#EA580C] dark:text-[#FB923C] shrink-0" aria-hidden="true" />
                <span>Primary Bank</span>
              </span>
              <strong className="text-xs font-bold text-[#181310] dark:text-[#FAF8F5] truncate">
                {profile.bankName}
              </strong>
            </div>

            <div className="glass-subpanel rounded-2xl px-3.5 py-3 flex flex-col gap-1 min-w-0">
              <span className="text-[11px] text-[#6B5E53] dark:text-[#B8AFA6]">Primary UPI Rail</span>
              <strong className="text-xs font-bold text-[#181310] dark:text-[#FAF8F5] truncate">
                {profile.upiHandle}
              </strong>
            </div>

            <div className="glass-subpanel rounded-2xl px-3.5 py-3 flex flex-col gap-1 min-w-0">
              <span className="text-[11px] text-[#6B5E53] dark:text-[#B8AFA6]">Ledger Sync</span>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 truncate">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{user ? 'Cloud SQL PostgreSQL' : 'Local Demo Preview'}</span>
              </span>
            </div>
          </div>

          {user && accounts.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {accounts.map((acct) => (
                <div
                  key={acct.id}
                  className="glass-subpanel rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#181310] dark:text-[#FAF8F5] truncate">
                      {acct.institutionName} ({acct.maskedNumber})
                    </p>
                    <p className="text-[11px] text-[#6B5E53] dark:text-[#B8AFA6] truncate">
                      {acct.upiHandle} · {acct.accountType}
                    </p>
                  </div>
                  {!acct.isPrimary && onDeleteAccount ? (
                    <button
                      type="button"
                      onClick={() => onDeleteAccount(acct.id)}
                      aria-label={`Remove ${acct.institutionName}`}
                      className="p-1.5 rounded-lg text-[#6B5E53] hover:text-red-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  ) : (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0">
                      Primary
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          {user && onAddAccount && (
            <div>
              {!addAccountOpen ? (
                <button
                  type="button"
                  onClick={() => setAddAccountOpen(true)}
                  className="min-h-[38px] px-4 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#EA580C] dark:text-[#FB923C] glass-subpanel hover:bg-white/80 dark:hover:bg-white/12 rounded-2xl"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add Linked Bank / UPI Account</span>
                </button>
              ) : (
                <form onSubmit={handleCreateAccount} className="glass-subpanel rounded-2xl p-3.5 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      placeholder="Bank name (e.g. ICICI Savings)"
                      value={newBankName}
                      onChange={(e) => setNewBankName(e.target.value)}
                      className="w-full h-9 px-3 text-xs glass-input rounded-xl"
                    />
                    <input
                      type="text"
                      placeholder="UPI handle (e.g. name@okicici)"
                      value={newAccountUpi}
                      onChange={(e) => setNewAccountUpi(e.target.value)}
                      className="w-full h-9 px-3 text-xs glass-input rounded-xl"
                    />
                    <select
                      value={newAccountType}
                      onChange={(e) => setNewAccountType(e.target.value)}
                      className="h-9 px-2.5 text-xs glass-input rounded-xl"
                    >
                      <option value="savings">Savings</option>
                      <option value="upi">UPI Wallet</option>
                      <option value="credit_card">Credit Card</option>
                      <option value="investment">Brokerage</option>
                    </select>
                    <input
                      type="text"
                      placeholder="•••• 8210"
                      value={newAccountMask}
                      onChange={(e) => setNewAccountMask(e.target.value)}
                      className="h-9 px-2.5 text-xs glass-input rounded-xl"
                    />
                  </div>
                  {accountError && (
                    <p className="text-[11px] text-red-600 dark:text-red-400">{accountError}</p>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={accountBusy}
                      className="h-9 px-4 rounded-xl bg-gradient-to-r from-[#F97316] to-[#EA580C] text-xs font-semibold text-white disabled:opacity-60"
                    >
                      {accountBusy ? 'Saving...' : 'Save Account'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddAccountOpen(false)}
                      className="h-9 px-3 rounded-xl glass-subpanel text-xs font-semibold text-[#6B5E53] dark:text-[#D6CEC5]"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          <div className="mt-auto rounded-2xl border border-[#F97316]/30 bg-orange-500/8 p-3.5 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#181310] dark:text-[#FAF8F5]">
                RBI Account Aggregator (AA)
              </span>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-orange-500/15 text-[#EA580C] dark:text-[#FDBA74] whitespace-nowrap">
                Pending Consent
              </span>
            </div>
            <p className="text-[11px] text-[#6B5E53] dark:text-[#B8AFA6] leading-relaxed">
              Integration preview only. Live automatic FIP bank feeds require an RBI-licensed AA consent flow; use SMS/UPI alert paste or manual logs in the meantime.
            </p>
          </div>

          <div className="pt-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-[#181310]/10 dark:border-white/10">
            <p className="text-[11px] text-[#6B5E53] dark:text-[#B8AFA6]">
              Export your {summary.activeMonthKey} income, expense, and budget summary.
            </p>
            <button
              type="button"
              onClick={() => {
                if (user && onExportSummaryCsv) {
                  onExportSummaryCsv(summary.activeMonthKey);
                  return;
                }
                const csv = summaryReportToCsv(summary);
                const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = `spendy-summary-${summary.activeMonthKey}.csv`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                window.setTimeout(() => URL.revokeObjectURL(url), 1000);
              }}
              className="min-h-[42px] px-4 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#181310] dark:text-[#FAF8F5] glass-subpanel hover:bg-[#FAF8F5]/85 dark:hover:bg-white/12 rounded-2xl active:scale-[0.97] whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-[#EA580C] dark:text-[#FB923C]" aria-hidden="true" />
              <span>Export Monthly Summary CSV</span>
            </button>
          </div>
        </section>

        {!user && (
          <section
            aria-label="Reset demo data"
            className="glass-panel rounded-3xl p-5 sm:p-6 flex flex-col"
          >
            <div className="flex items-start justify-between gap-2 pb-4 border-b border-[#181310]/10 dark:border-white/10">
              <div>
                <h2 className="text-base font-bold text-[#181310] dark:text-[#FAF8F5]">
                  Reset Demo Data
                </h2>
                <p className="text-[11px] text-[#6B5E53] dark:text-[#B8AFA6] mt-0.5">
                  Local preview workspace
                </p>
              </div>
              <RotateCcw className="w-4 h-4 text-[#EA580C] dark:text-[#FB923C] shrink-0 mt-0.5" aria-hidden="true" />
            </div>

            <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6] mt-4 leading-relaxed">
              Restore the default Indian UPI expenses, monthly budgets, and SIP holdings. Any unsaved local edits in demo mode will be replaced with the starter ledger.
            </p>

            <div className="mt-auto pt-5">
              <button
                type="button"
                onClick={onResetDemoData}
                className="w-full min-h-[44px] px-4 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#52473E] dark:text-[#FAF8F5] glass-subpanel hover:bg-[#FAF8F5]/85 dark:hover:bg-white/12 rounded-2xl active:scale-[0.97] whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset Demo Data</span>
              </button>
            </div>
          </section>
        )}
      </div>

      {/* Row 3 (Signed-in only): DPDP Privacy, Consent History & Account Erasure */}
      {user && (
        <section
          aria-label="Privacy and data controls"
          className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#181310]/10 dark:border-white/10">
            <div>
              <h2 className="text-base font-bold text-[#181310] dark:text-[#FAF8F5]">
                Privacy &amp; Data Controls (DPDP Act 2023)
              </h2>
              <p className="text-[11px] text-[#6B5E53] dark:text-[#B8AFA6] mt-0.5">
                Download your full data archive, manage recorded consents, or permanently erase your account.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onExportAccountArchive && (
                <button
                  type="button"
                  disabled={archiveBusy}
                  onClick={async () => {
                    setPrivacyError('');
                    setPrivacyNotice('');
                    setArchiveBusy(true);
                    try {
                      await onExportAccountArchive();
                      setPrivacyNotice('Full JSON archive downloaded.');
                    } catch (err) {
                      setPrivacyError(
                        err instanceof Error ? err.message : 'Could not export account archive.'
                      );
                    } finally {
                      setArchiveBusy(false);
                    }
                  }}
                  className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#181310] dark:text-[#FAF8F5] glass-subpanel hover:bg-white/80 dark:hover:bg-white/12 rounded-xl disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5 text-[#EA580C] dark:text-[#FB923C]" aria-hidden="true" />
                  <span>{archiveBusy ? 'Preparing...' : 'Download Data Archive (JSON)'}</span>
                </button>
              )}
              <button
                type="button"
                aria-expanded={consentsOpen}
                onClick={() => setConsentsOpen((prev) => !prev)}
                className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] glass-subpanel hover:bg-white/80 dark:hover:bg-white/12 rounded-xl"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#EA580C] dark:text-[#FB923C]" aria-hidden="true" />
                <span>{consentsOpen ? 'Hide Consents' : 'Consent History'}</span>
              </button>
            </div>
          </div>

          {privacyNotice && (
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              {privacyNotice}
            </p>
          )}
          {privacyError && (
            <p className="text-xs font-semibold text-red-600 dark:text-red-400">
              {privacyError}
            </p>
          )}

          {consentsOpen && (
            <div className="space-y-2">
              {consentsLoading ? (
                <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6]">Loading consent artifacts...</p>
              ) : consents.length === 0 ? (
                <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6]">No recorded consent artifacts yet.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {consents.map((item) => (
                    <div
                      key={item.id}
                      className="glass-subpanel rounded-2xl p-3.5 flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-semibold text-[#181310] dark:text-[#FAF8F5] truncate">
                          {item.consentType === 'aa_fi_data'
                            ? 'Account Aggregator Data'
                            : 'Privacy & Terms'}
                          <span className="ml-1.5 text-[10px] font-medium text-[#6B5E53] dark:text-[#A89D93]">
                            v{item.policyVersion}
                          </span>
                        </p>
                        <p className="text-[11px] text-[#6B5E53] dark:text-[#B8AFA6] line-clamp-2">
                          {item.purpose}
                        </p>
                        <p className="text-[10px] text-[#6B5E53] dark:text-[#A89D93] tabular-nums">
                          Status: {item.status} · {new Date(item.createdAt).toLocaleDateString('en-IN')}
                        </p>
                      </div>
                      {item.status === 'active' && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const updated = await revokeConsentApi(item.id);
                              setConsents((prev) =>
                                prev.map((c) => (c.id === item.id ? updated : c))
                              );
                            } catch (err) {
                              setPrivacyError(
                                err instanceof Error ? err.message : 'Could not revoke consent.'
                              );
                            }
                          }}
                          className="shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {onDeleteUserAccount && (
            <div className="rounded-2xl border border-red-500/25 bg-red-500/5 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-red-700 dark:text-red-300">
                    Delete Account &amp; Erase Financial Data
                  </p>
                  <p className="text-[11px] text-[#6B5E53] dark:text-[#B8AFA6]">
                    Permanently deletes your profile, transactions, budgets, goals, investments, and logs.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDeleteOpen((v) => !v);
                    setDeleteConfirmText('');
                    setPrivacyError('');
                  }}
                  className="min-h-[36px] px-3 inline-flex items-center gap-1.5 rounded-xl border border-red-500/35 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{deleteOpen ? 'Cancel' : 'Delete Account'}</span>
                </button>
              </div>
              {deleteOpen && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (deleteConfirmText.trim() !== 'DELETE') {
                      setPrivacyError('Type DELETE in uppercase to confirm permanent erasure.');
                      return;
                    }
                    setPrivacyError('');
                    setDeleteBusy(true);
                    try {
                      await onDeleteUserAccount('user_requested_erasure');
                    } catch (err) {
                      setPrivacyError(
                        err instanceof Error ? err.message : 'Could not delete account.'
                      );
                      setDeleteBusy(false);
                    }
                  }}
                  className="flex flex-col sm:flex-row sm:items-center gap-2"
                >
                  <input
                    type="text"
                    aria-label="Type DELETE to confirm account deletion"
                    placeholder="Type DELETE to confirm"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    className="h-10 px-3 text-xs glass-input rounded-xl sm:w-56 focus:outline-none focus:ring-2 focus:ring-red-500"
                  />
                  <button
                    type="submit"
                    disabled={deleteBusy || deleteConfirmText.trim() !== 'DELETE'}
                    className="h-10 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    {deleteBusy ? 'Deleting...' : 'Permanently Delete'}
                  </button>
                </form>
              )}
            </div>
          )}
        </section>
      )}

      {/* Phase 2 & 5: Merchant Dictionary, AA Consents, Household Workspaces & Weekly Digest */}
      {user && <PhaseFivePanels />}

      {/* Row 4 (Signed-in only): Full-width collapsible Security & Audit Activity */}
      {user && (
        <section
          aria-label="Account audit activity"
          className="glass-panel rounded-3xl p-5 sm:p-6"
        >
          <button
            type="button"
            onClick={() => setAuditOpen((prev) => !prev)}
            className="w-full flex items-center justify-between gap-3 text-left"
            aria-expanded={auditOpen}
          >
            <div className="flex items-center gap-2.5">
              <History className="w-4 h-4 text-[#EA580C] dark:text-[#FB923C] shrink-0" aria-hidden="true" />
              <div>
                <h2 className="text-base font-bold text-[#181310] dark:text-[#FAF8F5]">
                  Security &amp; Audit Activity
                </h2>
                <p className="text-[11px] text-[#6B5E53] dark:text-[#B8AFA6]">
                  Server-recorded PostgreSQL session, mutation, and CSV export logs
                </p>
              </div>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-[#6B5E53] dark:text-[#B8AFA6] shrink-0 transition-transform ${
                auditOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {auditOpen && (
            <div className="mt-4 pt-4 border-t border-[#181310]/10 dark:border-white/10 space-y-2">
              {auditLoading ? (
                <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6]">Loading audit trail...</p>
              ) : auditLogs.length === 0 ? (
                <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6]">No recent audit logs.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                  {auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="glass-subpanel rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#181310] dark:text-[#FAF8F5] truncate">
                          {log.action}
                        </p>
                        <p className="text-[11px] text-[#6B5E53] dark:text-[#B8AFA6] truncate">
                          {log.entityType}
                          {log.metadata ? ` · ${log.metadata}` : ''}
                        </p>
                      </div>
                      <span className="text-[10px] text-[#6B5E53] dark:text-[#A89D93] tabular-nums whitespace-nowrap shrink-0">
                        {new Date(log.createdAt).toLocaleString('en-IN', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
