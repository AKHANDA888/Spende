import {
  Suspense,
  lazy,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { flushSync } from 'react-dom';
import { AppShell, type SpendyView } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OverviewView } from './components/OverviewView';
import { OfflineIndicator } from './components/PWAControls';
import { SpendyLogo } from './components/SpendyLogo';
import {
  fetchMerchantRulesApi,
  saveMerchantRuleApi,
  type MerchantRuleItem,
} from './lib/api';
import {
  enqueueOfflineTransaction,
  flushOfflineQueue,
  loadOfflineQueue,
} from './lib/offline-queue';

const loadActivityView = () =>
  import('./components/ActivityView').then((m) => ({ default: m.ActivityView }));
const loadBudgetsView = () =>
  import('./components/BudgetsView').then((m) => ({ default: m.BudgetsView }));
const loadAnalyticsView = () =>
  import('./components/AnalyticsView').then((m) => ({ default: m.AnalyticsView }));
const loadInvestView = () =>
  import('./components/InvestView').then((m) => ({ default: m.InvestView }));
const loadAccountView = () =>
  import('./components/AccountView').then((m) => ({ default: m.AccountView }));
const loadAdminView = () =>
  import('./components/AdminView').then((m) => ({ default: m.AdminView }));
const loadAuthPage = () =>
  import('./components/AuthPage').then((m) => ({ default: m.AuthPage }));
const loadOnboardingWelcome = () =>
  import('./components/OnboardingWelcome').then((m) => ({ default: m.OnboardingWelcome }));
const loadQuickAddModal = () =>
  import('./components/QuickAddExpenseModal').then((m) => ({ default: m.QuickAddExpenseModal }));

const ActivityView = lazy(loadActivityView);
const BudgetsView = lazy(loadBudgetsView);
const AnalyticsView = lazy(loadAnalyticsView);
const InvestView = lazy(loadInvestView);
const AccountView = lazy(loadAccountView);
const AdminView = lazy(loadAdminView);
const AuthPage = lazy(loadAuthPage);
const OnboardingWelcome = lazy(loadOnboardingWelcome);
const QuickAddExpenseModal = lazy(loadQuickAddModal);

function ViewChunkFallback() {
  return (
    <div className="space-y-4 animate-pulse" aria-label="Loading view">
      <div className="h-24 glass-panel rounded-3xl" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="h-64 glass-panel rounded-3xl" />
        <div className="h-64 glass-panel rounded-3xl" />
      </div>
    </div>
  );
}

function hasStoredAuthHint(): boolean {
  try {
    if (getSpendySessionUser()) return true;
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith('firebase:authUser:')) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}
import {
  contributeGoalApi,
  createAccountApi,
  createGoalApi,
  createInvestmentApi,
  createRecurringApi,
  createTransactionApi,
  deleteAccountApi,
  deleteAccountApiByConfirmation,
  deleteGoalApi,
  deleteInvestmentApi,
  deleteRecurringApi,
  deleteTransactionApi,
  downloadReportCsvApi,
  exportAccountArchiveApi,
  fetchAnalyticsApi,
  logRecurringApi,
  logoutApi,
  saveProfileApi,
  sendPresenceHeartbeatApi,
  syncWorkspaceFromApi,
  topUpInvestmentApi,
  updateCategoryBudgetApi,
  updateGoalApi,
  updateInvestmentApi,
  updateMonthlyBudgetApi,
  updateTransactionApi,
  type AuthSessionResponse,
  type SpendyAccount,
} from './lib/api';
import {
  auth,
  deleteCurrentFirebaseUser,
  mapFirebaseAuthError,
  refreshSignedInUser,
  sendVerificationEmailToUser,
  signInWithGoogle,
  signOutSpendy,
  subscribeAuth,
  toSpendyAuthUser,
} from './lib/firebase';
import {
  clearSpendySession,
  getSpendySessionUser,
  type SampleCredentialsInfo,
  type SpendyAuthUser,
} from './lib/session';
import {
  SEED_CATEGORY_BUDGETS,
  SEED_GOALS,
  SEED_INVESTMENTS,
  SEED_PROFILE,
  SEED_STREAK,
  SPENDY_CONSTRAINTS,
  advanceLoggingStreak,
  calculateSpendySummary,
  getFrequentMerchantPresets,
  getLocalMonthKey,
  getLocalTodayIso,
  getMonthCalendarContext,
  getMonthContextForKey,
  shiftDemoRecurringToMonth,
  shiftDemoTransactionsToMonth,
  shiftMonthKey,
  type SpendyCategoryBudget,
  type SpendyGoal,
  type SpendyInvestment,
  type SpendyProfile,
  type SpendyRecurringItem,
  type SpendyTransaction,
  type StreakState,
} from './utils/spendy';

const LOCAL_WORKSPACE_KEY = 'spendy_workspace_v2';
const LOCAL_THEME_KEY = 'spendy_theme_v1';
const LOCAL_GUEST_KEY = 'spendy_guest_v1';

interface LocalWorkspace {
  profile: SpendyProfile;
  transactions: SpendyTransaction[];
  budgets: SpendyCategoryBudget[];
  investments: SpendyInvestment[];
  goals: SpendyGoal[];
  recurringItems: SpendyRecurringItem[];
  streak: StreakState;
}

function readInitialTheme(): boolean {
  try {
    return window.localStorage.getItem(LOCAL_THEME_KEY) !== 'light';
  } catch {
    return true;
  }
}

function readInitialGuestMode(): boolean {
  try {
    return window.localStorage.getItem(LOCAL_GUEST_KEY) === '1';
  } catch {
    return false;
  }
}

function writeGuestMode(enabled: boolean): void {
  try {
    if (enabled) {
      window.localStorage.setItem(LOCAL_GUEST_KEY, '1');
    } else {
      window.localStorage.removeItem(LOCAL_GUEST_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function readLocalWorkspace(): LocalWorkspace {
  const monthKey = getLocalMonthKey();
  const defaultTxs = shiftDemoTransactionsToMonth(monthKey);
  const defaultRecurring = shiftDemoRecurringToMonth(monthKey);
  try {
    const raw = window.localStorage.getItem(LOCAL_WORKSPACE_KEY);
    if (!raw) {
      return {
        profile: SEED_PROFILE,
        transactions: defaultTxs,
        budgets: SEED_CATEGORY_BUDGETS,
        investments: SEED_INVESTMENTS,
        goals: SEED_GOALS,
        recurringItems: defaultRecurring,
        streak: SEED_STREAK,
      };
    }
    const parsed = JSON.parse(raw) as Partial<LocalWorkspace>;
    return {
      profile: parsed.profile ? { ...SEED_PROFILE, ...parsed.profile } : SEED_PROFILE,
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : defaultTxs,
      budgets: Array.isArray(parsed.budgets) ? parsed.budgets : SEED_CATEGORY_BUDGETS,
      investments: Array.isArray(parsed.investments) ? parsed.investments : SEED_INVESTMENTS,
      goals: Array.isArray(parsed.goals) ? parsed.goals : SEED_GOALS,
      recurringItems: Array.isArray(parsed.recurringItems) ? parsed.recurringItems : defaultRecurring,
      streak: parsed.streak ? parsed.streak : SEED_STREAK,
    };
  } catch {
    return {
      profile: SEED_PROFILE,
      transactions: defaultTxs,
      budgets: SEED_CATEGORY_BUDGETS,
      investments: SEED_INVESTMENTS,
      goals: SEED_GOALS,
      recurringItems: defaultRecurring,
      streak: SEED_STREAK,
    };
  }
}

function writeLocalWorkspace(ws: LocalWorkspace): void {
  try {
    window.localStorage.setItem(LOCAL_WORKSPACE_KEY, JSON.stringify(ws));
  } catch {
    // Ignore storage quota errors
  }
}

function makeLocalId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function SpendyWorkspace() {
  const autostart = useMemo(() => {
    try {
      return new URLSearchParams(window.location.search).get('autostart') === '1';
    } catch {
      return false;
    }
  }, []);

  const hasAuthCallbackParams = useMemo(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      return Boolean(p.get('oobCode') && p.get('mode'));
    } catch {
      return false;
    }
  }, []);

  const calendar = useMemo(() => getMonthCalendarContext(), []);
  const [initialLocal] = useState<LocalWorkspace>(() => readLocalWorkspace());

  const [isDark, setIsDark] = useState<boolean>(() => readInitialTheme());
  const activeTransitionRef = useRef<{ finished: Promise<void>; skipTransition?: () => void } | null>(
    null
  );
  const activeWipeAnimationRef = useRef<Animation | null>(null);
  const acceptedTermsRef = useRef(false);

  const [user, setUser] = useState<SpendyAuthUser | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [sampleCredentials, setSampleCredentials] = useState<SampleCredentialsInfo | null>(null);
  const [sampleBannerDismissed, setSampleBannerDismissed] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [guestMode, setGuestMode] = useState<boolean>(() => readInitialGuestMode() || autostart);
  const [authViewOpen, setAuthViewOpen] = useState<boolean>(() => hasAuthCallbackParams);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudError, setCloudError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [verifyBannerNotice, setVerifyBannerNotice] = useState('');

  const [activeView, setActiveView] = useState<SpendyView>('overview');
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [sharedAlertText, setSharedAlertText] = useState('');
  const [merchantRules, setMerchantRules] = useState<MerchantRuleItem[]>([]);
  const [queuedOfflineCount, setQueuedOfflineCount] = useState(0);
  const [syncingOfflineQueue, setSyncingOfflineQueue] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<SpendyTransaction | null>(null);
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(calendar.monthKey);

  const [profile, setProfile] = useState<SpendyProfile>(initialLocal.profile);
  const [accounts, setAccounts] = useState<SpendyAccount[]>([]);
  const [transactions, setTransactions] = useState<SpendyTransaction[]>(initialLocal.transactions);
  const [totalTransactionsCount, setTotalTransactionsCount] = useState<number>(
    initialLocal.transactions.length
  );
  const [transactionsHasMore, setTransactionsHasMore] = useState<boolean>(false);
  const [budgets, setBudgets] = useState<SpendyCategoryBudget[]>(initialLocal.budgets);
  const [investments, setInvestments] = useState<SpendyInvestment[]>(initialLocal.investments);
  const [goals, setGoals] = useState<SpendyGoal[]>(initialLocal.goals);
  const [recurringItems, setRecurringItems] = useState<SpendyRecurringItem[]>(
    initialLocal.recurringItems
  );
  const [streak, setStreak] = useState<StreakState>(initialLocal.streak);

  const [storedAuthHint] = useState<boolean>(() => hasStoredAuthHint());
  const showAuthScreen =
    hasAuthCallbackParams ||
    (!user && (authViewOpen || ((authReady || !storedAuthHint) && !guestMode && !autostart)));

  // Warm lazy chunks quietly when browser is idle so tab switches and Quick Add open instantaneously
  useEffect(() => {
    const prefetch = () => {
      void loadQuickAddModal();
      void loadActivityView();
      void loadBudgetsView();
      void loadAnalyticsView();
      void loadInvestView();
      void loadAccountView();
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(prefetch, { timeout: 2000 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(prefetch, 1200);
    return () => window.clearTimeout(timer);
  }, []);

  // Scroll to top when switching primary views
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeView]);

  // Global keyboard shortcut: press "N" outside inputs to open Quick Add
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (e.key !== 'n' && e.key !== 'N') return;
      const onboardingVisible = !profile.onboardingDone && !autostart && !cloudLoading;
      if (quickAddOpen || onboardingVisible || showAuthScreen || !authReady) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      setEditingTransaction(null);
      setQuickAddOpen(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quickAddOpen, profile.onboardingDone, autostart, cloudLoading, showAuthScreen, authReady]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(LOCAL_THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  const handleToggleTheme = (e?: ReactMouseEvent<HTMLButtonElement>) => {
    const nextDark = !isDark;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const docWithVT = document as Document & {
      startViewTransition?: (cb: () => void) => {
        ready: Promise<void>;
        finished: Promise<void>;
        skipTransition?: () => void;
      };
    };

    if (prefersReduced || typeof docWithVT.startViewTransition !== 'function') {
      const root = document.documentElement;
      if (!prefersReduced) {
        root.classList.add('theme-fade-fallback');
        window.setTimeout(() => root.classList.remove('theme-fade-fallback'), 280);
      }
      setIsDark(nextDark);
      return;
    }

    if (activeWipeAnimationRef.current) {
      activeWipeAnimationRef.current.cancel();
      activeWipeAnimationRef.current = null;
    }
    if (activeTransitionRef.current) {
      activeTransitionRef.current.skipTransition?.();
      activeTransitionRef.current = null;
    }

    let x = window.innerWidth / 2;
    let y = window.innerHeight / 2;
    if (e) {
      if (e.clientX !== 0 || e.clientY !== 0) {
        x = e.clientX;
        y = e.clientY;
      } else if (e.currentTarget) {
        const rect = e.currentTarget.getBoundingClientRect();
        x = rect.left + rect.width / 2;
        y = rect.top + rect.height / 2;
      }
    }

    const maxDist = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );
    const endHalfSize = Math.ceil(maxDist / 0.36);
    const endSize = endHalfSize * 2;

    const transition = docWithVT.startViewTransition(() => {
      flushSync(() => {
        setIsDark(nextDark);
      });
      document.documentElement.classList.toggle('dark', nextDark);
    });
    activeTransitionRef.current = transition;

    transition.ready
      .then(() => {
        if (activeTransitionRef.current !== transition) return;
        activeWipeAnimationRef.current = document.documentElement.animate(
          {
            maskSize: ['0px 0px', `${endSize}px ${endSize}px`],
            maskPosition: [`${x}px ${y}px`, `${x - endHalfSize}px ${y - endHalfSize}px`],
          },
          {
            duration: 800,
            easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
            fill: 'forwards',
            pseudoElement: '::view-transition-new(root)',
          }
        );
      })
      .catch(() => {
        // Fallback already reflected in DOM state
      });

    transition.finished
      .catch(() => {})
      .finally(() => {
        if (activeTransitionRef.current === transition) {
          activeTransitionRef.current = null;
          activeWipeAnimationRef.current = null;
        }
      });
  };

  // Persist local workspace ONLY in signed-out Demo preview mode (never as primary DB for authenticated users)
  useEffect(() => {
    if (!user && authReady) {
      writeLocalWorkspace({
        profile,
        transactions,
        budgets,
        investments,
        goals,
        recurringItems,
        streak,
      });
    }
  }, [user, authReady, profile, transactions, budgets, investments, goals, recurringItems, streak]);

  const applySyncedWorkspace = (workspace: AuthSessionResponse['workspace']) => {
    const adminFlag = Boolean(workspace.user?.isAdmin);
    setIsAdmin(adminFlag);
    if (!adminFlag) {
      setActiveView((prev) => (prev === 'admin' ? 'overview' : prev));
    }
    setProfile(workspace.profile);
    setAccounts(workspace.accounts);
    setTransactions(workspace.transactions);
    setTotalTransactionsCount(workspace.totalTransactionsCount ?? workspace.transactions.length);
    setTransactionsHasMore(Boolean(workspace.transactionsHasMore));
    setBudgets(workspace.budgets);
    setInvestments(workspace.investments);
    setGoals(workspace.goals);
    setRecurringItems(workspace.recurringItems);
  };

  const syncSignedInWorkspace = async (reason: 'login' | 'refresh' = 'login') => {
    setCloudLoading(true);
    setCloudError('');
    try {
      const workspace = await syncWorkspaceFromApi(acceptedTermsRef.current, reason);
      acceptedTermsRef.current = false;
      applySyncedWorkspace(workspace);
    } catch (err) {
      setCloudError(
        err instanceof Error
          ? err.message
          : 'Could not load your PostgreSQL workspace. Check your connection and retry.'
      );
    } finally {
      setCloudLoading(false);
    }
  };

  // Sync Firebase Auth state -> PostgreSQL Backend Session
  useEffect(() => {
    const unsubscribe = subscribeAuth(async (nextUser) => {
      setAuthReady(true);
      setAuthError('');
      setVerifyBannerNotice('');
      if (nextUser) {
        clearSpendySession();
        setSampleCredentials(null);
        setUser(toSpendyAuthUser(nextUser));
        setAuthViewOpen(false);
        await syncSignedInWorkspace();
      } else {
        const customUser = getSpendySessionUser();
        if (customUser) {
          setUser(customUser);
          return;
        }
        setUser(null);
        setIsAdmin(false);
        setSampleCredentials(null);
        setCloudError('');
        setAccounts([]);
        setTransactionsHasMore(false);
        setActiveView((prev) => (prev === 'admin' ? 'overview' : prev));
        const local = readLocalWorkspace();
        setProfile(local.profile);
        setTransactions(local.transactions);
        setTotalTransactionsCount(local.transactions.length);
        setBudgets(local.budgets);
        setInvestments(local.investments);
        setGoals(local.goals);
        setRecurringItems(local.recurringItems);
        setStreak(local.streak);
      }
    });
    return unsubscribe;
  }, []);

  // Keep user online/offline presence accurate in real time for Admin monitoring
  useEffect(() => {
    if (!user) return;
    let active = true;
    const pingOnline = () => {
      if (!active || document.visibilityState !== 'visible') return;
      void sendPresenceHeartbeatApi(true);
    };

    pingOnline();
    const intervalId = window.setInterval(pingOnline, 45_000);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        pingOnline();
      }
    };
    const onPageHide = () => {
      void sendPresenceHeartbeatApi(false);
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [user]);

  // Handle Web Share Target (?share=1&text=...) once ready
  useEffect(() => {
    if (!authReady || showAuthScreen || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('share') !== '1') return;
    const combined = [params.get('title'), params.get('text'), params.get('url')]
      .filter((v): v is string => Boolean(v && v.trim()))
      .join(' ')
      .trim();
    if (combined) {
      setEditingTransaction(null);
      setSharedAlertText(combined);
      setQuickAddOpen(true);
    }
    params.delete('share');
    params.delete('title');
    params.delete('text');
    params.delete('url');
    const nextSearch = params.toString();
    window.history.replaceState(
      {},
      '',
      `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`
    );
  }, [authReady, showAuthScreen]);

  // Persist insights server-side when viewing Analytics while signed in
  useEffect(() => {
    if (!user || activeView !== 'analytics') return;
    void fetchAnalyticsApi(selectedMonthKey).catch(() => {});
  }, [user, activeView, selectedMonthKey]);

  const monthCtx = useMemo(() => getMonthContextForKey(selectedMonthKey), [selectedMonthKey]);

  const summary = useMemo(
    () =>
      calculateSpendySummary(
        profile,
        transactions,
        budgets,
        investments,
        monthCtx.daysLeftInMonth,
        monthCtx.monthKey,
        {
          isCurrentMonth: monthCtx.isCurrentMonth,
          goals,
          recurringItems,
        }
      ),
    [
      profile,
      transactions,
      budgets,
      investments,
      monthCtx.daysLeftInMonth,
      monthCtx.monthKey,
      monthCtx.isCurrentMonth,
      goals,
      recurringItems,
    ]
  );

  const frequentPresets = useMemo(
    () => getFrequentMerchantPresets(transactions, recurringItems),
    [transactions, recurringItems]
  );

  const handleShiftMonth = (delta: number) => {
    setSelectedMonthKey((prev) => {
      const next = shiftMonthKey(prev, delta);
      return next > calendar.monthKey ? calendar.monthKey : next;
    });
  };

  const handleResetToCurrentMonth = () => {
    setSelectedMonthKey(calendar.monthKey);
  };

  const bumpStreakToday = () => {
    const todayIso = getLocalTodayIso();
    setStreak((prev) => advanceLoggingStreak(prev, todayIso));
  };

  const handleSaveProfile = async (updated: SpendyProfile) => {
    if (user) {
      const saved = await saveProfileApi(updated, true);
      setProfile(saved);
      setAccounts((prev) =>
        prev.map((a) =>
          a.isPrimary
            ? { ...a, institutionName: saved.bankName, upiHandle: saved.upiHandle }
            : a
        )
      );
      return;
    }
    setProfile({ ...updated });
  };

  const handleSkipOnboarding = async () => {
    const nextProfile: SpendyProfile = { ...profile, onboardingDone: true };
    if (user) {
      try {
        const saved = await saveProfileApi(nextProfile);
        setProfile(saved);
        return;
      } catch {
        // Allow view entry
      }
    }
    setProfile(nextProfile);
  };

  const handleAddAccount = async (input: {
    institutionName: string;
    accountType: string;
    upiHandle: string;
    maskedNumber: string;
    isPrimary: boolean;
  }) => {
    if (!user) return;
    const created = await createAccountApi(input);
    setAccounts((prev) => [created, ...prev]);
  };

  const handleDeleteAccount = async (id: string) => {
    if (!user) return;
    await deleteAccountApi(id);
    setAccounts((prev) => prev.filter((a) => a.id !== id));
  };

  // Load private merchant rules and replay any queued offline transactions when signed in / online
  useEffect(() => {
    const scope = user?.uid || 'local';
    setQueuedOfflineCount(loadOfflineQueue(scope).length);
    if (!user) {
      setMerchantRules([]);
      return;
    }
    let active = true;
    fetchMerchantRulesApi()
      .then((rules) => {
        if (active) setMerchantRules(rules);
      })
      .catch(() => {
        // Non-blocking
      });

    const replayQueue = async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const pending = loadOfflineQueue(scope);
      if (pending.length === 0) return;
      setSyncingOfflineQueue(true);
      try {
        const res = await flushOfflineQueue(scope, async (item) => {
          const created = await createTransactionApi(item.tx, item.idempotencyKey);
          setTransactions((prev) =>
            prev.some((t) => t.id === created.id) ? prev : [created, ...prev]
          );
          setTotalTransactionsCount((prev) => prev + 1);
        });
        if (active) setQueuedOfflineCount(res.remainingCount);
      } finally {
        if (active) setSyncingOfflineQueue(false);
      }
    };

    void replayQueue();
    window.addEventListener('online', replayQueue);
    return () => {
      active = false;
      window.removeEventListener('online', replayQueue);
    };
  }, [user]);

  const handleAddTransaction = async (
    input: Omit<SpendyTransaction, 'id'>,
    idempotencyKey?: string
  ) => {
    bumpStreakToday();
    if (user) {
      const scope = user.uid;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const key = idempotencyKey || `offline-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const nextQueue = enqueueOfflineTransaction(scope, input, key);
        setQueuedOfflineCount(nextQueue.length);
        setTransactions((prev) => [{ id: `queued-${key}`, ...input }, ...prev]);
        setTotalTransactionsCount((prev) => prev + 1);
        return;
      }
      const created = await createTransactionApi(input, idempotencyKey);
      setTransactions((prev) =>
        prev.some((t) => t.id === created.id) ? prev : [created, ...prev]
      );
      setTotalTransactionsCount((prev) => prev + 1);
      return;
    }
    const created: SpendyTransaction = {
      id: makeLocalId('tx'),
      ...input,
    };
    setTransactions((prev) => [created, ...prev]);
    setTotalTransactionsCount((prev) => prev + 1);
  };

  const handleUpdateTransaction = async (txId: string, input: Omit<SpendyTransaction, 'id'>) => {
    if (user) {
      const updated = await updateTransactionApi(txId, input);
      setTransactions((prev) => prev.map((t) => (t.id === txId ? updated : t)));
      return;
    }
    setTransactions((prev) => prev.map((t) => (t.id === txId ? { id: txId, ...input } : t)));
  };

  const handleDeleteTransaction = async (txId: string) => {
    if (user) {
      await deleteTransactionApi(txId);
    }
    setTransactions((prev) => prev.filter((t) => t.id !== txId));
  };

  const handleUpdateMonthlyBudget = async (monthlyBudgetInr: number) => {
    if (user) {
      const updated = await updateMonthlyBudgetApi(monthlyBudgetInr);
      setProfile((prev) => ({
        ...prev,
        monthlyBudgetInr: updated.monthlyBudgetInr,
        monthlyInvestGoalInr: updated.monthlyInvestGoalInr,
      }));
      return;
    }
    const nextGoal = Math.max(0, profile.monthlyIncomeInr - monthlyBudgetInr);
    setProfile((prev) => ({
      ...prev,
      monthlyBudgetInr,
      monthlyInvestGoalInr: nextGoal,
    }));
  };

  const handleUpdateCategoryBudget = async (budget: SpendyCategoryBudget) => {
    if (user) {
      const saved = await updateCategoryBudgetApi(budget.category, budget.limitInr);
      setBudgets((prev) => prev.map((b) => (b.category === saved.category ? saved : b)));
      return;
    }
    setBudgets((prev) => {
      const exists = prev.some((b) => b.category === budget.category);
      if (exists) {
        return prev.map((b) => (b.category === budget.category ? budget : b));
      }
      return [...prev, budget];
    });
  };

  const handleAddInvestment = async (input: Omit<SpendyInvestment, 'id'>) => {
    bumpStreakToday();
    if (user) {
      const created = await createInvestmentApi(input);
      setInvestments((prev) => [created, ...prev]);
      return;
    }
    const created: SpendyInvestment = {
      id: makeLocalId('inv'),
      ...input,
    };
    setInvestments((prev) => [created, ...prev]);
  };

  const handleInvestDifference = async (investmentId: string, amountInr: number) => {
    const target = investments.find((inv) => inv.id === investmentId);
    if (!target) return;
    const safeAmount = Math.max(100, Math.round(amountInr));
    const todayIso = getLocalTodayIso();
    bumpStreakToday();

    if (user) {
      const res = await topUpInvestmentApi(investmentId, safeAmount);
      setInvestments((prev) =>
        prev.map((inv) => (inv.id === investmentId ? res.investment : inv))
      );
      setTransactions((prev) => [res.transaction, ...prev]);
      return;
    }

    setInvestments((prev) =>
      prev.map((inv) =>
        inv.id === investmentId
          ? {
              ...inv,
              investedInr: inv.investedInr + safeAmount,
              currentValueInr: inv.currentValueInr + safeAmount,
            }
          : inv
      )
    );
    setTransactions((prev) => [
      {
        id: makeLocalId('tx-inv'),
        title: `Invested in ${target.name}`,
        amountInr: safeAmount,
        type: 'expense',
        category: 'Investment Transfer',
        upiHandle: profile.upiHandle,
        rail: 'GPay UPI',
        txDate: todayIso,
      },
      ...prev,
    ]);
  };

  const handleUpdateInvestment = async (
    investmentId: string,
    input: Omit<SpendyInvestment, 'id'>
  ) => {
    if (user) {
      const updated = await updateInvestmentApi(investmentId, input);
      setInvestments((prev) => prev.map((inv) => (inv.id === investmentId ? updated : inv)));
      return;
    }
    setInvestments((prev) =>
      prev.map((inv) => (inv.id === investmentId ? { id: investmentId, ...input } : inv))
    );
  };

  const handleDeleteInvestment = async (investmentId: string) => {
    if (user) {
      await deleteInvestmentApi(investmentId);
    }
    setInvestments((prev) => prev.filter((inv) => inv.id !== investmentId));
  };

  const handleSaveGoal = async (input: Omit<SpendyGoal, 'id'>, existingId?: string) => {
    if (existingId) {
      if (user) {
        const updated = await updateGoalApi(existingId, input);
        setGoals((prev) => prev.map((g) => (g.id === existingId ? updated : g)));
        return;
      }
      setGoals((prev) => prev.map((g) => (g.id === existingId ? { id: existingId, ...input } : g)));
      return;
    }

    if (user) {
      const created = await createGoalApi(input);
      setGoals((prev) => [created, ...prev]);
      return;
    }
    const created: SpendyGoal = {
      id: makeLocalId('goal'),
      ...input,
    };
    setGoals((prev) => [created, ...prev]);
  };

  const handleContributeGoal = async (goalId: string, addInr: number) => {
    const target = goals.find((g) => g.id === goalId);
    if (!target) return;
    if (user) {
      const updated = await contributeGoalApi(goalId, Math.max(1, Math.round(addInr)));
      setGoals((prev) => prev.map((g) => (g.id === goalId ? updated : g)));
      return;
    }
    const nextSaved = Math.min(
      SPENDY_CONSTRAINTS.PORTFOLIO_MAX,
      target.savedInr + Math.max(1, Math.round(addInr))
    );
    setGoals((prev) =>
      prev.map((g) => (g.id === goalId ? { ...g, savedInr: nextSaved } : g))
    );
  };

  const handleDeleteGoal = async (goalId: string) => {
    if (user) {
      await deleteGoalApi(goalId);
    }
    setGoals((prev) => prev.filter((g) => g.id !== goalId));
  };

  const handleAddRecurringItem = async (input: Omit<SpendyRecurringItem, 'id'>) => {
    if (user) {
      const created = await createRecurringApi(input);
      setRecurringItems((prev) => [created, ...prev]);
      return;
    }
    const created: SpendyRecurringItem = {
      id: makeLocalId('rec'),
      ...input,
    };
    setRecurringItems((prev) => [created, ...prev]);
  };

  const handleDeleteRecurringItem = async (itemId: string) => {
    if (user) {
      await deleteRecurringApi(itemId);
    }
    setRecurringItems((prev) => prev.filter((item) => item.id !== itemId));
  };

  const handleLogRecurringNow = async (item: SpendyRecurringItem) => {
    if (item.lastLoggedMonth === monthCtx.monthKey) return;
    const safeDay = String(Math.min(28, Math.max(1, Math.round(item.dueDay)))).padStart(2, '0');
    const txDate = monthCtx.isCurrentMonth
      ? getLocalTodayIso()
      : `${monthCtx.monthKey}-${safeDay}`;

    bumpStreakToday();

    if (user) {
      const res = await logRecurringApi(item.id, monthCtx.monthKey, txDate);
      setTransactions((prev) => [res.transaction, ...prev]);
      setRecurringItems((prev) =>
        prev.map((r) => (r.id === item.id ? res.recurringItem : r))
      );
      return;
    }

    const txInput: Omit<SpendyTransaction, 'id'> = {
      title: item.title,
      amountInr: item.amountInr,
      type: item.type,
      category: item.category,
      upiHandle: item.upiHandle,
      rail: item.rail,
      txDate,
    };
    setTransactions((prev) => [{ id: makeLocalId('tx'), ...txInput }, ...prev]);
    setRecurringItems((prev) =>
      prev.map((r) =>
        r.id === item.id ? { ...r, lastLoggedMonth: monthCtx.monthKey } : r
      )
    );
  };

  const handleAuthenticatedSession = (session: AuthSessionResponse) => {
    writeGuestMode(false);
    setGuestMode(false);
    setAuthViewOpen(false);
    setCloudError('');
    setAuthError('');
    setUser(session.user);
    setSampleCredentials(session.credentials ?? null);
    setSampleBannerDismissed(false);
    applySyncedWorkspace(session.workspace);
  };

  const handleSignInGoogle = async () => {
    setAuthError('');
    setAuthBusy(true);
    try {
      acceptedTermsRef.current = true;
      await signInWithGoogle();
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err).message);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOutGoogle = async () => {
    setAuthError('');
    setAuthBusy(true);
    try {
      await logoutApi().catch(() => {});
      clearSpendySession();
      await signOutSpendy().catch(() => {});
      setUser(null);
      setIsAdmin(false);
      setSampleCredentials(null);
      setAccounts([]);
      setTransactionsHasMore(false);
      writeGuestMode(false);
      setGuestMode(false);
      setAuthViewOpen(false);
      setActiveView('overview');
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err).message);
    } finally {
      setAuthBusy(false);
    }
  };

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadReportCsv = (format: 'summary' | 'transactions', monthKey: string) => {
    void downloadReportCsvApi(format, monthKey)
      .then(({ blob, filename }) => triggerBlobDownload(blob, filename))
      .catch((err) => {
        setCloudError(err instanceof Error ? err.message : 'Could not export CSV report.');
      });
  };

  const handleExportAccountArchive = async () => {
    const { blob, filename } = await exportAccountArchiveApi();
    triggerBlobDownload(blob, filename);
  };

  const handleDeleteAccountPermanently = async (reason?: string) => {
    const res = await deleteAccountApiByConfirmation(reason);
    if (res.requiresClientAuthDelete) {
      try {
        await deleteCurrentFirebaseUser();
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code: unknown }).code)
            : '';
        if (code === 'auth/requires-recent-login') {
          throw new Error(
            'Your Spendy data was erased, but Google requires a fresh sign-in to delete the linked auth record. Please sign in again and repeat deletion if needed.'
          );
        }
      }
    }
    clearSpendySession();
    await signOutSpendy().catch(() => {});
    setUser(null);
    setIsAdmin(false);
    setSampleCredentials(null);
    setAccounts([]);
    setTransactionsHasMore(false);
    writeGuestMode(false);
    setGuestMode(false);
    setAuthViewOpen(false);
    setActiveView('overview');
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    await sendVerificationEmailToUser(auth.currentUser);
    setVerifyBannerNotice(`Verification link sent to ${auth.currentUser.email}.`);
  };

  const handleRefreshVerification = async () => {
    const refreshed = await refreshSignedInUser();
    if (refreshed) {
      setUser(toSpendyAuthUser(refreshed));
      if (refreshed.emailVerified) {
        await syncSignedInWorkspace('refresh');
      }
    }
  };

  const handleEnterDemoMode = () => {
    setProfile((prev) => ({ ...prev, onboardingDone: true }));
    writeGuestMode(true);
    setGuestMode(true);
    setAuthViewOpen(false);
  };

  const handleResetDemoData = () => {
    const resetProfile: SpendyProfile = { ...SEED_PROFILE, onboardingDone: true };
    const shiftedTxs = shiftDemoTransactionsToMonth(calendar.monthKey);
    const shiftedRec = shiftDemoRecurringToMonth(calendar.monthKey);
    setProfile(resetProfile);
    setTransactions(shiftedTxs);
    setBudgets(SEED_CATEGORY_BUDGETS);
    setInvestments(SEED_INVESTMENTS);
    setGoals(SEED_GOALS);
    setRecurringItems(shiftedRec);
    setStreak(SEED_STREAK);
    setSelectedMonthKey(calendar.monthKey);
    setActiveView('overview');
    writeLocalWorkspace({
      profile: resetProfile,
      transactions: shiftedTxs,
      budgets: SEED_CATEGORY_BUDGETS,
      investments: SEED_INVESTMENTS,
      goals: SEED_GOALS,
      recurringItems: shiftedRec,
      streak: SEED_STREAK,
    });
  };

  if (!authReady && storedAuthHint && !guestMode && !autostart && !hasAuthCallbackParams) {
    return (
      <div className="min-h-screen glass-ambient-bg flex flex-col items-center justify-center p-6 gap-4">
        <SpendyLogo size="lg" />
        <p className="text-xs font-medium text-[#6B5E53] dark:text-[#B8AFA6] animate-pulse">
          Loading your workspace...
        </p>
      </div>
    );
  }

  if (showAuthScreen) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen glass-ambient-bg flex flex-col items-center justify-center p-6 gap-4">
            <SpendyLogo size="lg" />
          </div>
        }
      >
        <AuthPage
          isDark={isDark}
          canReturnToDemo={guestMode}
          onToggleTheme={handleToggleTheme}
          onEnterDemoMode={handleEnterDemoMode}
          onAuthenticatedSession={handleAuthenticatedSession}
          onAcceptedTerms={() => {
            acceptedTermsRef.current = true;
          }}
        />
      </Suspense>
    );
  }

  if (!profile.onboardingDone && !autostart && !cloudLoading) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen glass-ambient-bg flex flex-col items-center justify-center p-6 gap-4">
            <SpendyLogo size="lg" />
          </div>
        }
      >
        <OnboardingWelcome
          profile={profile}
          isDark={isDark}
          isSignedIn={Boolean(user)}
          onToggleTheme={handleToggleTheme}
          onCompleteOnboarding={handleSaveProfile}
          onSkipToDemo={handleSkipOnboarding}
        />
      </Suspense>
    );
  }

  return (
    <>
      <AppShell
        activeView={activeView}
        onSelectView={setActiveView}
        onOpenQuickAdd={() => {
          setEditingTransaction(null);
          setQuickAddOpen(true);
        }}
        profile={profile}
        isDark={isDark}
        onToggleTheme={handleToggleTheme}
        user={user}
        isAdmin={isAdmin}
        authReady={authReady}
        onOpenAuth={() => setAuthViewOpen(true)}
        onSignOutGoogle={handleSignOutGoogle}
      >
        {sampleCredentials && !sampleBannerDismissed && (
          <div
            data-testid="sample-credentials-banner"
            role="status"
            className="mb-5 px-4 py-3 rounded-2xl bg-orange-500/12 border border-[#F97316]/35 flex flex-wrap items-center justify-between gap-3 text-xs text-[#181310] dark:text-[#FAF8F5]"
          >
            <div className="space-y-0.5">
              <p className="font-bold">Sample PostgreSQL Account Created &amp; Signed In</p>
              <p className="text-[11px] text-[#52473E] dark:text-[#D6CEC5]">
                Email: <code className="font-mono font-semibold">{sampleCredentials.email}</code> · Password:{' '}
                <code className="font-mono font-semibold">{sampleCredentials.password}</code> (also saved in Account settings)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSampleBannerDismissed(true)}
              className="px-3 py-1.5 rounded-xl glass-subpanel font-semibold"
            >
              Dismiss
            </button>
          </div>
        )}

        {user && !user.emailVerified && user.provider === 'google' && (
          <div
            role="status"
            className="mb-5 px-4 py-3 rounded-2xl bg-orange-500/10 border border-[#F97316]/30 flex flex-wrap items-center justify-between gap-3 text-xs text-[#181310] dark:text-[#FAF8F5]"
          >
            <div>
              <span className="font-semibold">
                Please verify your email ({user.email}) to secure account recovery.
              </span>
              {verifyBannerNotice && (
                <span className="ml-2 font-semibold text-emerald-700 dark:text-emerald-300">
                  {verifyBannerNotice}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResendVerification}
                className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#F97316] to-[#EA580C] text-white font-semibold"
              >
                Resend Email
              </button>
              <button
                type="button"
                onClick={handleRefreshVerification}
                className="px-3 py-1.5 rounded-xl glass-subpanel font-semibold"
              >
                Check Status
              </button>
            </div>
          </div>
        )}

        {cloudError && user && (
          <div
            role="alert"
            className="mb-5 px-4 py-3 rounded-2xl bg-red-50/90 dark:bg-red-950/40 border border-red-200 dark:border-red-500/30 flex flex-wrap items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300"
          >
            <span className="font-semibold">{cloudError}</span>
            <button
              type="button"
              onClick={() => void syncSignedInWorkspace('refresh')}
              className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold"
            >
              Retry Sync
            </button>
          </div>
        )}

        {cloudLoading ? (
          <div className="space-y-4 animate-pulse" aria-label="Loading workspace">
            <div className="h-28 glass-panel rounded-3xl" />
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="h-80 glass-panel rounded-3xl" />
              <div className="h-80 glass-panel rounded-3xl" />
            </div>
          </div>
        ) : (
          <>
            {activeView === 'overview' && (
              <OverviewView
                profile={profile}
                summary={summary}
                transactions={transactions}
                investments={investments}
                goals={goals}
                recurringItems={recurringItems}
                selectedMonthKey={monthCtx.monthKey}
                currentMonthKey={calendar.monthKey}
                isCurrentMonth={monthCtx.isCurrentMonth}
                daysLeftInMonth={monthCtx.daysLeftInMonth}
                currentMonthShort={monthCtx.monthShort}
                isSignedIn={Boolean(user)}
                onShiftMonth={handleShiftMonth}
                onResetToCurrentMonth={handleResetToCurrentMonth}
                onNavigate={setActiveView}
                onOpenQuickAdd={() => {
                  setEditingTransaction(null);
                  setQuickAddOpen(true);
                }}
                onInvestDifference={handleInvestDifference}
                onSaveGoal={handleSaveGoal}
                onContributeGoal={handleContributeGoal}
                onDeleteGoal={handleDeleteGoal}
                onLogRecurringNow={handleLogRecurringNow}
              />
            )}

            <Suspense fallback={<ViewChunkFallback />}>
              {activeView === 'activity' && (
                <ActivityView
                  defaultUpiHandle={profile.upiHandle}
                  transactions={transactions}
                  recurringItems={recurringItems}
                  selectedMonthKey={monthCtx.monthKey}
                  isSignedIn={Boolean(user)}
                  transactionsHasMore={transactionsHasMore}
                  totalTransactionsCount={totalTransactionsCount}
                  onAddTransaction={handleAddTransaction}
                  onEditTransaction={(tx) => {
                    setEditingTransaction(tx);
                    setQuickAddOpen(true);
                  }}
                  onDeleteTransaction={handleDeleteTransaction}
                  onAddRecurringItem={handleAddRecurringItem}
                  onDeleteRecurringItem={handleDeleteRecurringItem}
                  onLogRecurringNow={handleLogRecurringNow}
                  onExportTransactionsCsv={(mk) => handleDownloadReportCsv('transactions', mk)}
                  onImportCommitted={() => syncSignedInWorkspace('refresh')}
                />
              )}

              {activeView === 'budgets' && (
                <BudgetsView
                  profile={profile}
                  budgets={budgets}
                  summary={summary}
                  selectedMonthKey={monthCtx.monthKey}
                  currentMonthKey={calendar.monthKey}
                  onShiftMonth={handleShiftMonth}
                  onResetToCurrentMonth={handleResetToCurrentMonth}
                  onUpdateMonthlyBudget={handleUpdateMonthlyBudget}
                  onUpdateCategoryBudget={handleUpdateCategoryBudget}
                />
              )}

              {activeView === 'analytics' && (
                <AnalyticsView
                  profile={profile}
                  summary={summary}
                  transactions={transactions}
                  budgets={budgets}
                  selectedMonthKey={monthCtx.monthKey}
                  currentMonthKey={calendar.monthKey}
                  isSignedIn={Boolean(user)}
                  onShiftMonth={handleShiftMonth}
                  onResetToCurrentMonth={handleResetToCurrentMonth}
                  onNavigate={setActiveView}
                  onExportSummaryCsv={(mk) => handleDownloadReportCsv('summary', mk)}
                  onExportTransactionsCsv={(mk) => handleDownloadReportCsv('transactions', mk)}
                />
              )}

              {activeView === 'invest' && (
                <InvestView
                  investments={investments}
                  summary={summary}
                  onAddInvestment={handleAddInvestment}
                  onUpdateInvestment={handleUpdateInvestment}
                  onTopUpInvestment={handleInvestDifference}
                  onDeleteInvestment={handleDeleteInvestment}
                />
              )}

              {activeView === 'account' && (
                <AccountView
                  profile={profile}
                  summary={summary}
                  user={user}
                  sampleCredentials={sampleCredentials}
                  accounts={accounts}
                  authReady={authReady}
                  authBusy={authBusy}
                  authError={authError}
                  onSaveProfile={handleSaveProfile}
                  onAddAccount={handleAddAccount}
                  onDeleteAccount={handleDeleteAccount}
                  onResendVerification={handleResendVerification}
                  onRefreshVerification={handleRefreshVerification}
                  onOpenAuth={() => setAuthViewOpen(true)}
                  onSignInGoogle={handleSignInGoogle}
                  onSignOutGoogle={handleSignOutGoogle}
                  onResetDemoData={handleResetDemoData}
                  onExportSummaryCsv={(mk) => handleDownloadReportCsv('summary', mk)}
                  onExportAccountArchive={handleExportAccountArchive}
                  onDeleteUserAccount={handleDeleteAccountPermanently}
                  isAdmin={isAdmin}
                  onOpenAdmin={() => setActiveView('admin')}
                />
              )}

              {activeView === 'admin' && isAdmin && <AdminView />}
            </Suspense>
          </>
        )}
      </AppShell>

      {quickAddOpen && (
        <Suspense fallback={null}>
          <QuickAddExpenseModal
            isOpen={quickAddOpen}
            defaultUpiHandle={profile.upiHandle}
            defaultTxDate={monthCtx.defaultTxDate}
            initialAlertText={sharedAlertText}
            budgetRemainingInr={summary.budgetRemainingInr}
            daysLeftInMonth={monthCtx.daysLeftInMonth}
            frequentPresets={frequentPresets}
            existingTransactions={transactions}
            merchantRules={merchantRules}
            editingTransaction={editingTransaction}
            onClose={() => {
              setQuickAddOpen(false);
              setEditingTransaction(null);
              setSharedAlertText('');
            }}
            onAddTransaction={handleAddTransaction}
            onUpdateTransaction={handleUpdateTransaction}
            onSaveMerchantRule={
              user
                ? async (rule) => {
                    const saved = await saveMerchantRuleApi(rule);
                    setMerchantRules((prev) => [
                      saved,
                      ...prev.filter((r) => r.id !== saved.id),
                    ]);
                  }
                : undefined
            }
          />
        </Suspense>
      )}
      <OfflineIndicator queuedCount={queuedOfflineCount} syncing={syncingOfflineQueue} />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SpendyWorkspace />
    </ErrorBoundary>
  );
}
