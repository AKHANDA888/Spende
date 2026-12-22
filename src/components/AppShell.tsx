import {
  ArrowLeftRight,
  BarChart3,
  Check,
  Copy,
  LayoutDashboard,
  Moon,
  PieChart,
  Plus,
  ShieldCheck,
  Sun,
  TrendingUp,
  UserCircle2,
} from 'lucide-react';
import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import type { SpendyAuthUser } from '../lib/session';
import type { SpendyProfile } from '../utils/spendy';
import { PWAInstallButton } from './PWAControls';
import { SpendyLogo } from './SpendyLogo';

export type SpendyView =
  | 'overview'
  | 'activity'
  | 'budgets'
  | 'analytics'
  | 'invest'
  | 'account'
  | 'admin';

interface NavItem {
  id: SpendyView;
  label: string;
  mobileLabel: string;
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', mobileLabel: 'Home', icon: LayoutDashboard },
  { id: 'activity', label: 'UPI Activity', mobileLabel: 'Activity', icon: ArrowLeftRight },
  { id: 'budgets', label: 'Budget vs Invest', mobileLabel: 'Budgets', icon: PieChart },
  { id: 'analytics', label: 'Analytics', mobileLabel: 'Analytics', icon: BarChart3 },
  { id: 'invest', label: 'Investments', mobileLabel: 'Invest', icon: TrendingUp },
  { id: 'account', label: 'Account', mobileLabel: 'Account', icon: UserCircle2 },
];

const VIEW_TITLES: Record<SpendyView, string> = {
  overview: 'My Portfolio & Cash Flow',
  activity: 'UPI & Bank Activity',
  budgets: 'Budget vs Invest',
  analytics: 'Financial Analytics & Reports',
  invest: 'Investment Portfolio',
  account: 'UPI & Account',
  admin: 'Admin User Dashboard',
};

interface AppShellProps {
  activeView: SpendyView;
  onSelectView: (view: SpendyView) => void;
  onOpenQuickAdd: () => void;
  profile: SpendyProfile;
  isDark: boolean;
  onToggleTheme: (e?: MouseEvent<HTMLButtonElement>) => void;
  user: SpendyAuthUser | null;
  isAdmin?: boolean;
  authReady: boolean;
  onOpenAuth: () => void;
  onSignOutGoogle: () => void;
  children: ReactNode;
}

export function AppShell({
  activeView,
  onSelectView,
  onOpenQuickAdd,
  profile,
  isDark,
  onToggleTheme,
  user,
  isAdmin = false,
  authReady,
  onOpenAuth,
  onSignOutGoogle,
  children,
}: AppShellProps) {
  const [upiCopied, setUpiCopied] = useState(false);

  useEffect(() => {
    if (!upiCopied) return;
    const t = window.setTimeout(() => setUpiCopied(false), 1500);
    return () => window.clearTimeout(t);
  }, [upiCopied]);

  const handleCopyUpi = () => {
    try {
      const p = navigator.clipboard?.writeText(profile.upiHandle);
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
    } catch {
      // Ignore clipboard permission errors in restricted contexts
    }
    setUpiCopied(true);
  };

  return (
    <div className="min-h-screen glass-ambient-bg text-[#181310] dark:text-[#FAF8F5] flex flex-col lg:flex-row">
      {/* Desktop Floating Smoked-Glass Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:shrink-0 glass-panel lg:m-4 lg:mr-0 lg:rounded-3xl sticky top-4 h-[calc(100vh-2rem)] overflow-hidden">
        <div className="h-16 px-6 flex items-center border-b border-[#181310]/10 dark:border-white/10">
          <button
            type="button"
            onClick={() => onSelectView('overview')}
            className="flex items-center text-left active:scale-[0.97] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316] rounded-xl"
          >
            <SpendyLogo size="md" />
          </button>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 px-3 py-5 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-all active:scale-[0.97] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316] ${
                  isActive
                    ? 'bg-gradient-to-r from-[#F97316] to-[#EA580C] text-white shadow-lg shadow-orange-950/30 border border-white/25'
                    : 'text-[#52473E] dark:text-[#C6BDB4] hover:text-[#181310] dark:hover:text-[#FAF8F5] hover:bg-white/60 dark:hover:bg-white/10'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-white' : 'text-[#6B5E53] dark:text-[#A89D93]'
                  }`}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </button>
            );
          })}
          {isAdmin && (
            <button
              type="button"
              onClick={() => onSelectView('admin')}
              aria-current={activeView === 'admin' ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-all active:scale-[0.97] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316] ${
                activeView === 'admin'
                  ? 'bg-gradient-to-r from-[#F97316] to-[#EA580C] text-white shadow-lg shadow-orange-950/30 border border-white/25'
                  : 'text-[#52473E] dark:text-[#C6BDB4] hover:text-[#181310] dark:hover:text-[#FAF8F5] hover:bg-white/60 dark:hover:bg-white/10'
              }`}
            >
              <ShieldCheck
                className={`w-4 h-4 shrink-0 ${
                  activeView === 'admin' ? 'text-white' : 'text-[#EA580C] dark:text-[#FB923C]'
                }`}
                aria-hidden="true"
              />
              <span>Admin</span>
            </button>
          )}
        </nav>

        <div className="p-4 border-t border-[#181310]/10 dark:border-white/10 space-y-3">
          <div className="glass-subpanel rounded-2xl p-3 text-xs text-[#52473E] dark:text-[#C6BDB4] space-y-1">
            <p className="font-bold text-[#181310] dark:text-[#FAF8F5] truncate">{profile.displayName}</p>
            <button
              type="button"
              onClick={handleCopyUpi}
              aria-label={`Copy UPI ID ${profile.upiHandle}`}
              className="w-full inline-flex items-center justify-between gap-1.5 font-medium text-[#52473E] dark:text-[#C6BDB4] hover:text-[#EA580C] dark:hover:text-[#FB923C] transition-colors text-left"
            >
              <span className="truncate">{upiCopied ? 'Copied ✓' : profile.upiHandle}</span>
              {upiCopied ? (
                <Check className="w-3.5 h-3.5 text-[#EA580C] dark:text-[#FB923C] shrink-0" aria-hidden="true" />
              ) : (
                <Copy className="w-3 h-3 opacity-60 shrink-0" aria-hidden="true" />
              )}
            </button>
            <p className="text-[#6B5E53] dark:text-[#A89D93] truncate">{profile.bankName}</p>
          </div>
          {authReady && (
            <div className="space-y-2">
              <PWAInstallButton compact />
              {user ? (
                <button
                  type="button"
                  onClick={onSignOutGoogle}
                  className="w-full px-3 py-2 text-xs font-semibold text-[#181310] dark:text-[#FAF8F5] glass-subpanel hover:bg-white/80 dark:hover:bg-white/15 rounded-xl transition-all active:scale-[0.97] whitespace-nowrap"
                >
                  Sign out ({user.email?.split('@')[0] || 'Account'})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="w-full px-3 py-2 text-xs font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-xl transition-all active:scale-[0.97] whitespace-nowrap"
                >
                  Sign In / Sign Up
                </button>
              )}
            </div>
          )}
        </div>
      </aside>

      {/* Main Workspace Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Desktop Floating Glass Header */}
        <div className="hidden lg:block sticky top-0 z-20 px-4 sm:px-6 lg:px-8 pt-4 pb-2 bg-gradient-to-b from-[#FAF8F5] via-[#FAF8F5]/95 to-[#FAF8F5]/0 dark:from-[#120D0A] dark:via-[#120D0A]/95 dark:to-[#120D0A]/0 pointer-events-none">
          <header className="pointer-events-auto max-w-6xl mx-auto h-16 px-6 rounded-2xl bg-[#FFFDF9]/95 dark:bg-[#1C1612]/95 backdrop-blur-xl border border-[#181310]/12 dark:border-white/15 shadow-sm flex items-center justify-between gap-6">
            <h1 className="text-lg font-extrabold tracking-[-0.025em] text-[#181310] dark:text-[#FAF8F5] whitespace-nowrap shrink-0">
              {VIEW_TITLES[activeView]}
            </h1>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-2xl glass-subpanel text-[#52473E] dark:text-[#E7E2DC] hover:bg-white/80 dark:hover:bg-white/15 active:scale-[0.97] transition-all"
              >
                {isDark ? <Sun className="w-4 h-4 text-[#FB923C]" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
              </button>

              <button
                type="button"
                onClick={onOpenQuickAdd}
                className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-sm font-semibold text-white bg-gradient-to-r from-[#F97316] to-[#EA580C] hover:brightness-110 border border-white/25 rounded-2xl shadow-md shadow-orange-950/30 active:scale-[0.97] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FB923C]"
              >
                <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Add Expense</span>
                <kbd className="hidden xl:inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-bold leading-none rounded-md bg-white/20 text-white/95 border border-white/20">
                  N
                </kbd>
              </button>
            </div>
          </header>
        </div>

        {/* Mobile Top Frosted Glass App Bar (52px height) */}
        <header className="lg:hidden sticky top-0 z-30 h-[52px] px-3.5 bg-[#FFFDF9]/95 dark:bg-[#19130F]/95 backdrop-blur-xl border-b border-[#181310]/12 dark:border-white/15 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onSelectView('overview')}
            className="flex items-center min-h-[44px] whitespace-nowrap shrink-0 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316] rounded-xl"
          >
            <SpendyLogo size="sm" className="gap-2" />
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl glass-subpanel text-[#52473E] dark:text-[#E7E2DC] active:scale-[0.97]"
            >
              {isDark ? <Sun className="w-4 h-4 text-[#FB923C]" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
            </button>

            <button
              type="button"
              onClick={onOpenQuickAdd}
              aria-label="Add Expense"
              className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[40px] text-xs font-semibold text-white bg-gradient-to-r from-[#F97316] to-[#EA580C] border border-white/20 rounded-xl shadow-sm active:scale-[0.97] whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add</span>
            </button>
          </div>
        </header>

        {/* Main Content with smooth page transition */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
          <div key={activeView} className="animate-view-enter">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Fixed Frosted Bottom Tab Bar (56px height) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-[#FFFDF9]/95 dark:bg-[#19130F]/95 backdrop-blur-xl border-t border-[#181310]/12 dark:border-white/15 grid grid-cols-6 items-center"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 px-0.5 transition-all active:scale-[0.95] whitespace-nowrap ${
                isActive
                  ? 'text-[#EA580C] dark:text-[#FB923C] font-semibold'
                  : 'text-[#6B5E53] dark:text-[#A89D93] hover:text-[#181310] dark:hover:text-[#FAF8F5]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`absolute top-0 w-6 h-0.5 rounded-full transition-all duration-200 ${
                  isActive ? 'bg-[#F97316] dark:bg-[#FB923C] opacity-100 scale-x-100' : 'opacity-0 scale-x-50'
                }`}
              />
              <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
              <span className="text-[10px] sm:text-[11px] leading-none">{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
