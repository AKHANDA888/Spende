import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  MailCheck,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { useEffect, useState, type FormEvent, type MouseEvent } from 'react';
import {
  applyEmailActionCode,
  confirmResetCodeAndPassword,
  mapFirebaseAuthError,
  sendSpendyPasswordReset,
  signInWithGoogle,
} from '../lib/firebase';
import {
  createSampleAccountApi,
  loginWithPasswordApi,
  registerWithPasswordApi,
  type AuthSessionResponse,
} from '../lib/api';
import { SpendyLogo } from './SpendyLogo';

type AuthMode = 'signin' | 'signup' | 'reset' | 'confirm-reset' | 'verify-callback';

interface AuthPageProps {
  isDark: boolean;
  canReturnToDemo?: boolean;
  onToggleTheme: (e?: MouseEvent<HTMLButtonElement>) => void;
  onEnterDemoMode: () => void;
  onAuthenticatedSession: (session: AuthSessionResponse) => void;
  onAcceptedTerms?: () => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AuthPage({
  isDark,
  canReturnToDemo = false,
  onToggleTheme,
  onEnterDemoMode,
  onAuthenticatedSession,
  onAcceptedTerms,
}: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [oobCode, setOobCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberSession, setRememberSession] = useState(true);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [authError, setAuthError] = useState('');
  const [providerDisabledNote, setProviderDisabledNote] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [sampleBusy, setSampleBusy] = useState(false);

  // Handle Firebase Authentication action callbacks (?mode=verifyEmail|resetPassword&oobCode=...)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const urlMode = params.get('mode');
      const code = params.get('oobCode');
      if (!code) return;

      if (urlMode === 'resetPassword') {
        setOobCode(code);
        setMode('confirm-reset');
      } else if (urlMode === 'verifyEmail') {
        setOobCode(code);
        setMode('verify-callback');
        setSubmitting(true);
        applyEmailActionCode(code)
          .then(() => {
            setStatusMessage('Email verified successfully. Sign in to open your Spendy workspace.');
            window.history.replaceState({}, '', window.location.pathname);
          })
          .catch((err) => {
            setAuthError(mapFirebaseAuthError(err).message);
          })
          .finally(() => {
            setSubmitting(false);
          });
      }
    } catch {
      // Ignore URL parse errors
    }
  }, []);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setFieldErrors({});
    setAuthError('');
    setProviderDisabledNote(false);
    setStatusMessage('');
  };

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setProviderDisabledNote(false);
    setStatusMessage('');
    setGoogleBusy(true);
    try {
      onAcceptedTerms?.();
      await signInWithGoogle();
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      setAuthError(mapped.message);
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleGenerateSampleAccount = async () => {
    setAuthError('');
    setProviderDisabledNote(false);
    setStatusMessage('');
    setSampleBusy(true);
    try {
      onAcceptedTerms?.();
      const session = await createSampleAccountApi();
      onAuthenticatedSession(session);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Could not create sample credentials right now.'
      );
    } finally {
      setSampleBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setProviderDisabledNote(false);
    setStatusMessage('');

    const errs: Record<string, string> = {};
    const cleanEmail = email.trim();
    const cleanName = fullName.trim();

    if (mode === 'confirm-reset') {
      if (password.length < 8) {
        errs.password = 'New password must be at least 8 characters.';
      }
      if (confirmPassword !== password) {
        errs.confirmPassword = 'Passwords do not match.';
      }
      if (Object.keys(errs).length > 0) {
        setFieldErrors(errs);
        return;
      }
      setFieldErrors({});
      setSubmitting(true);
      try {
        await confirmResetCodeAndPassword(oobCode, password);
        setPassword('');
        setConfirmPassword('');
        setStatusMessage('Password updated successfully. You can now sign in with your new password.');
        setMode('signin');
        window.history.replaceState({}, '', window.location.pathname);
      } catch (err) {
        setAuthError(mapFirebaseAuthError(err).message);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'signup') {
      if (cleanName.length < 2) {
        errs.fullName = 'Enter your full name (at least 2 characters).';
      }
      if (!acceptedTerms) {
        errs.terms = 'Please accept the Terms of Service & Privacy Policy to continue.';
      }
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      errs.email = 'Enter a valid email address.';
    }
    if (mode !== 'reset') {
      const minLen = mode === 'signup' ? 8 : 6;
      if (password.length < minLen) {
        errs.password = `Password must be at least ${minLen} characters.`;
      }
      if (mode === 'signup' && confirmPassword !== password) {
        errs.confirmPassword = 'Passwords do not match.';
      }
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      if (mode === 'signin') {
        const session = await loginWithPasswordApi({ email: cleanEmail, password });
        onAuthenticatedSession(session);
      } else if (mode === 'signup') {
        onAcceptedTerms?.();
        const session = await registerWithPasswordApi({
          fullName: cleanName,
          email: cleanEmail,
          password,
          acceptedTerms: true,
        });
        onAuthenticatedSession(session);
      } else {
        await sendSpendyPasswordReset(cleanEmail);
        setStatusMessage(
          `If ${cleanEmail} is linked to a Google/Firebase account, a password reset link has been sent.`
        );
      }
    } catch (err) {
      if (mode === 'reset') {
        const mapped = mapFirebaseAuthError(err);
        setAuthError(
          mapped.isProviderDisabled
            ? 'Password reset emails are not enabled yet. Try Continue with Google or create a quick sample account below.'
            : mapped.message
        );
      } else {
        setAuthError(
          err instanceof Error ? err.message : 'Authentication failed. Please try again.'
        );
      }
    } finally {
      setSubmitting(false);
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
            {isDark ? (
              <Sun className="w-4 h-4 text-[#FB923C]" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onEnterDemoMode}
            className="min-h-[44px] px-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#52473E] dark:text-[#FAF8F5] hover:text-[#181310] dark:hover:text-white rounded-2xl glass-subpanel hover:bg-white/80 dark:hover:bg-white/15 active:scale-[0.97] transition-all whitespace-nowrap"
          >
            {canReturnToDemo && <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{canReturnToDemo ? 'Back to Demo' : 'Explore Demo'}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-6 sm:py-10">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <section className="order-2 lg:order-1 lg:col-span-5 glass-vault-card text-[#FAF8F5] rounded-3xl p-7 flex flex-col justify-between relative overflow-hidden">
            <svg
              aria-hidden="true"
              viewBox="0 0 220 220"
              className="pointer-events-none absolute -right-12 -bottom-12 w-56 h-56 opacity-25"
            >
              <circle cx="110" cy="110" r="95" fill="none" stroke="#FB923C" strokeWidth="1.2" />
              <circle
                cx="110"
                cy="110"
                r="65"
                fill="none"
                stroke="#F97316"
                strokeWidth="1.2"
                strokeDasharray="5 5"
              />
            </svg>

            <div className="relative z-10">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-xs font-semibold text-[#FDBA74]">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Private &amp; Synced</span>
              </span>

              <h1 className="text-2xl sm:text-[30px] font-extrabold tracking-[-0.03em] mt-4 leading-[1.16]">
                Every rupee planned, synced, and invested.
              </h1>
              <p className="text-xs sm:text-sm text-[#D6CEC5] mt-3 leading-relaxed">
                Log daily UPI spends in seconds, see your safe-to-spend room instantly, and check your financial health every week.
              </p>
            </div>

            <div className="relative z-10 mt-8 space-y-3">
              <div className="rounded-2xl bg-white/[0.07] border border-white/12 p-3.5">
                <p className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Private to You</span>
                </p>
                <p className="text-[11px] text-[#D6CEC5] mt-1 leading-relaxed">
                  Your transactions, budgets, and goals stay locked strictly to your personal account — never shared or sold.
                </p>
              </div>

              <div className="rounded-2xl bg-white/[0.07] border border-white/12 p-3.5">
                <p className="text-xs font-bold text-[#FDBA74] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Laptop &amp; Mobile Sync</span>
                </p>
                <p className="text-[11px] text-[#D6CEC5] mt-1 leading-relaxed">
                  Log tea on your phone and review your monthly wealth health score on your laptop — always up to date.
                </p>
              </div>
            </div>
          </section>

          <section
            aria-label="Account sign in and registration"
            className="order-1 lg:order-2 lg:col-span-7 glass-panel rounded-3xl p-6 sm:p-8 flex flex-col justify-center"
          >
            {(mode === 'signin' || mode === 'signup') && (
              <div className="grid grid-cols-2 gap-1.5 p-1 glass-subpanel rounded-2xl mb-6">
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className={`py-2.5 text-xs font-bold rounded-xl transition-all active:scale-[0.98] ${
                    mode === 'signin'
                      ? 'bg-white dark:bg-white/16 text-[#181310] dark:text-[#FAF8F5] shadow-xs'
                      : 'text-[#6B5E53] dark:text-[#D6CEC5] hover:text-[#181310] dark:hover:text-[#FAF8F5]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className={`py-2.5 text-xs font-bold rounded-xl transition-all active:scale-[0.98] ${
                    mode === 'signup'
                      ? 'bg-white dark:bg-white/16 text-[#181310] dark:text-[#FAF8F5] shadow-xs'
                      : 'text-[#6B5E53] dark:text-[#D6CEC5] hover:text-[#181310] dark:hover:text-[#FAF8F5]'
                  }`}
                >
                  Create Account
                </button>
              </div>
            )}

            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-[-0.025em] text-[#181310] dark:text-[#FAF8F5]">
                {mode === 'signin'
                  ? 'Welcome back to Spendy'
                  : mode === 'signup'
                    ? 'Create your Spendy account'
                    : mode === 'reset'
                      ? 'Forgot your password?'
                      : mode === 'confirm-reset'
                        ? 'Choose a new password'
                        : 'Email verification'}
              </h2>
              <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6] mt-1">
                {mode === 'signin'
                  ? 'Sign in with Google or email to pick up right where you left off.'
                  : mode === 'signup'
                    ? 'Create your private account to back up and sync every ₹ across devices.'
                    : mode === 'reset'
                      ? 'Enter your email address and we will send a secure reset link.'
                      : mode === 'confirm-reset'
                        ? 'Enter and confirm your new password to restore account access.'
                        : 'Confirming your email verification code...'}
              </p>
            </div>

            {mode === 'verify-callback' ? (
              <div className="mt-6 space-y-4">
                <div className="glass-subpanel rounded-2xl p-5 flex items-start gap-3">
                  <MailCheck className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="text-xs space-y-1">
                    <p className="font-bold text-[#181310] dark:text-[#FAF8F5]">
                      {submitting ? 'Verifying email link...' : authError ? 'Verification failed' : 'Verification complete'}
                    </p>
                    <p className="text-[#6B5E53] dark:text-[#B8AFA6]">
                      {statusMessage || authError || 'Processing verification link...'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="w-full min-h-[46px] px-5 text-sm font-semibold text-white bg-gradient-to-r from-[#F97316] to-[#EA580C] hover:brightness-110 border border-white/20 rounded-2xl shadow-md shadow-orange-950/25"
                >
                  Continue to Sign In
                </button>
              </div>
            ) : (
              <>
                {(mode === 'signin' || mode === 'signup') && (
                  <>
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      disabled={googleBusy || submitting || sampleBusy}
                      className="mt-5 w-full min-h-[46px] px-4 inline-flex items-center justify-center gap-2.5 text-sm font-semibold text-[#181310] dark:text-[#FAF8F5] bg-white dark:bg-white/12 border border-[#181310]/12 dark:border-white/20 shadow-sm hover:bg-[#FAF8F5] dark:hover:bg-white/18 rounded-2xl active:scale-[0.98] transition-all disabled:opacity-60"
                    >
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                        />
                      </svg>
                      <span>{googleBusy ? 'Connecting to Google...' : 'Continue with Google'}</span>
                    </button>

                    <div className="my-4 flex items-center gap-3">
                      <div className="h-px flex-1 bg-[#181310]/10 dark:bg-white/12" />
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B5E53] dark:text-[#A89D93]">
                        or email &amp; password
                      </span>
                      <div className="h-px flex-1 bg-[#181310]/10 dark:bg-white/12" />
                    </div>
                  </>
                )}

                <form
                  onSubmit={handleSubmit}
                  noValidate
                  className={mode === 'reset' || mode === 'confirm-reset' ? 'mt-5 space-y-4' : 'space-y-4'}
                >
                  {mode === 'signup' && (
                    <div>
                      <label
                        htmlFor="auth-fullname"
                        className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1"
                      >
                        Full Name
                      </label>
                      <div className="relative">
                        <UserIcon
                          className="w-4 h-4 text-[#6B5E53] dark:text-[#A89D93] absolute left-3.5 top-1/2 -translate-y-1/2 z-10 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          id="auth-fullname"
                          type="text"
                          autoComplete="name"
                          placeholder="e.g. Aarav Mehta"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          className="w-full h-11 pl-10 pr-3.5 text-sm glass-input rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                        />
                      </div>
                      {fieldErrors.fullName && (
                        <p className="text-xs text-red-600 dark:text-red-400 mt-1">
                          {fieldErrors.fullName}
                        </p>
                      )}
                    </div>
                  )}

                  {mode !== 'confirm-reset' && (
                    <div>
                      <label
                        htmlFor="auth-email"
                        className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1"
                      >
                        Email Address
                      </label>
                      <div className="relative">
                        <Mail
                          className="w-4 h-4 text-[#6B5E53] dark:text-[#A89D93] absolute left-3.5 top-1/2 -translate-y-1/2 z-10 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          id="auth-email"
                          type="email"
                          autoComplete="email"
                          placeholder="you@example.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="w-full h-11 pl-10 pr-3.5 text-sm glass-input rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                        />
                      </div>
                      {fieldErrors.email && (
                        <p className="text-xs text-red-600 dark:text-red-400 mt-1">
                          {fieldErrors.email}
                        </p>
                      )}
                    </div>
                  )}

                  {mode !== 'reset' && (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label
                          htmlFor="auth-password"
                          className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5]"
                        >
                          {mode === 'confirm-reset' ? 'New Password' : 'Password'}
                        </label>
                        {mode === 'signin' && (
                          <button
                            type="button"
                            onClick={() => switchMode('reset')}
                            className="text-[11px] font-semibold text-[#EA580C] dark:text-[#FB923C] hover:underline"
                          >
                            Forgot password?
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        {mode === 'confirm-reset' ? (
                          <KeyRound
                            className="w-4 h-4 text-[#6B5E53] dark:text-[#A89D93] absolute left-3.5 top-1/2 -translate-y-1/2 z-10 pointer-events-none"
                            aria-hidden="true"
                          />
                        ) : (
                          <Lock
                            className="w-4 h-4 text-[#6B5E53] dark:text-[#A89D93] absolute left-3.5 top-1/2 -translate-y-1/2 z-10 pointer-events-none"
                            aria-hidden="true"
                          />
                        )}
                        <input
                          id="auth-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete={
                            mode === 'signup' || mode === 'confirm-reset'
                              ? 'new-password'
                              : 'current-password'
                          }
                          placeholder={
                            mode === 'signup' || mode === 'confirm-reset'
                              ? 'At least 8 characters'
                              : 'Enter your password'
                          }
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full h-11 pl-10 pr-11 text-sm glass-input rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 z-10 w-8 h-8 flex items-center justify-center rounded-xl text-[#6B5E53] dark:text-[#A89D93] hover:text-[#181310] dark:hover:text-[#FAF8F5]"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <Eye className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      {fieldErrors.password && (
                        <p className="text-xs text-red-600 dark:text-red-400 mt-1">
                          {fieldErrors.password}
                        </p>
                      )}
                    </div>
                  )}

                  {(mode === 'signup' || mode === 'confirm-reset') && (
                    <div>
                      <label
                        htmlFor="auth-confirm-password"
                        className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1"
                      >
                        Confirm Password
                      </label>
                      <div className="relative">
                        <Lock
                          className="w-4 h-4 text-[#6B5E53] dark:text-[#A89D93] absolute left-3.5 top-1/2 -translate-y-1/2 z-10 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          id="auth-confirm-password"
                          type={showConfirmPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          placeholder="Re-enter password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="w-full h-11 pl-10 pr-11 text-sm glass-input rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((prev) => !prev)}
                          aria-label={
                            showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                          }
                          className="absolute right-2 top-1/2 -translate-y-1/2 z-10 w-8 h-8 flex items-center justify-center rounded-xl text-[#6B5E53] dark:text-[#A89D93] hover:text-[#181310] dark:hover:text-[#FAF8F5]"
                        >
                          {showConfirmPassword ? (
                            <EyeOff className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <Eye className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      {fieldErrors.confirmPassword && (
                        <p className="text-xs text-red-600 dark:text-red-400 mt-1">
                          {fieldErrors.confirmPassword}
                        </p>
                      )}
                    </div>
                  )}

                  {mode === 'signin' && (
                    <label className="flex items-center gap-2 text-xs text-[#52473E] dark:text-[#D6CEC5] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rememberSession}
                        onChange={(e) => setRememberSession(e.target.checked)}
                        className="w-4 h-4 rounded accent-[#F97316]"
                      />
                      <span>Keep me signed in on this device</span>
                    </label>
                  )}

                  {mode === 'signup' && (
                    <div>
                      <label className="flex items-start gap-2.5 text-xs text-[#52473E] dark:text-[#D6CEC5] cursor-pointer select-none">
                        <input
                          id="auth-terms"
                          type="checkbox"
                          checked={acceptedTerms}
                          onChange={(e) => setAcceptedTerms(e.target.checked)}
                          className="mt-0.5 w-4 h-4 rounded accent-[#F97316] shrink-0"
                        />
                        <span>
                          I accept Spendy&apos;s Terms of Service and Privacy Policy for private financial data storage.
                        </span>
                      </label>
                      {fieldErrors.terms && (
                        <p className="text-xs text-red-600 dark:text-red-400 mt-1">
                          {fieldErrors.terms}
                        </p>
                      )}
                    </div>
                  )}

                  {authError && (
                    <div
                      role="alert"
                      className="px-3.5 py-2.5 rounded-2xl bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300 leading-relaxed space-y-1"
                    >
                      <p className="font-semibold">{authError}</p>
                      {providerDisabledNote && (
                        <p className="opacity-90">
                          Tip: Open Firebase Console → Authentication → Sign-in method → Enable Email/Password, or use Continue with Google above.
                        </p>
                      )}
                    </div>
                  )}

                  {statusMessage && (
                    <div
                      role="status"
                      className="px-3.5 py-2.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                    >
                      {statusMessage}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || googleBusy || sampleBusy}
                    className="w-full min-h-[46px] px-5 text-sm font-semibold text-white bg-gradient-to-r from-[#F97316] to-[#EA580C] hover:brightness-110 border border-white/20 rounded-2xl shadow-md shadow-orange-950/25 active:scale-[0.98] transition-all disabled:opacity-60"
                  >
                    {submitting
                      ? mode === 'signup'
                        ? 'Creating account...'
                        : mode === 'reset'
                          ? 'Sending reset link...'
                          : mode === 'confirm-reset'
                            ? 'Updating password...'
                            : 'Signing in...'
                      : mode === 'signup'
                        ? 'Create Account'
                        : mode === 'reset'
                          ? 'Send Reset Link'
                          : mode === 'confirm-reset'
                            ? 'Save New Password'
                            : 'Sign In'}
                  </button>

                  {(mode === 'reset' || mode === 'confirm-reset') && (
                    <button
                      type="button"
                      onClick={() => switchMode('signin')}
                      className="w-full min-h-[40px] text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] hover:text-[#181310] dark:hover:text-[#FAF8F5]"
                    >
                      Back to Sign In
                    </button>
                  )}
                </form>
              </>
            )}

            <div className="mt-6 pt-4 border-t border-[#181310]/10 dark:border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3">
              <span className="text-xs text-[#6B5E53] dark:text-[#B8AFA6]">
                Just testing Spendy?
              </span>
              <button
                id="btn-generate-sample-creds"
                type="button"
                onClick={handleGenerateSampleAccount}
                disabled={sampleBusy || submitting || googleBusy}
                className="min-h-[38px] px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#EA580C] dark:text-[#FB923C] hover:underline disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{sampleBusy ? 'Creating sample account...' : 'Try with a sample account'}</span>
              </button>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
