import {
  Activity,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  LogIn,
  LogOut,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  connectAdminStreamApi,
  fetchAdminOverviewApi,
  type AdminAuthEventRow,
  type AdminDailyLoginPoint,
  type AdminOverviewResponse,
  type AdminUserSortKey,
} from '../lib/api';

type DirectoryFilter = 'real' | 'all' | 'sample';
type StreamStatus = 'connected' | 'reconnecting' | 'paused' | 'error';

function formatIstDateTime(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatIstTimeWithSeconds(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatRelativeTime(iso: string, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 1000));
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

function formatProviderLabel(provider: string, isSample: boolean): string {
  if (isSample || provider === 'sample') return 'Sample';
  if (provider === 'google.com') return 'Google';
  if (provider === 'password') return 'Email';
  return provider;
}

function getEventPresentation(eventType: AdminAuthEventRow['eventType']) {
  switch (eventType) {
    case 'register':
      return {
        label: 'Registered',
        tone: 'text-emerald-700 dark:text-emerald-400',
        dotBg: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
        Icon: UserPlus,
      };
    case 'login':
      return {
        label: 'Signed in',
        tone: 'text-[#EA580C] dark:text-[#FB923C]',
        dotBg: 'bg-[#F97316]/15 text-[#EA580C] dark:text-[#FB923C]',
        Icon: LogIn,
      };
    case 'logout':
      return {
        label: 'Signed out',
        tone: 'text-[#52473E] dark:text-[#D6CEC5]',
        dotBg: 'bg-[#181310]/10 dark:bg-white/10 text-[#52473E] dark:text-[#D6CEC5]',
        Icon: LogOut,
      };
    case 'sample_start':
      return {
        label: 'Sample started',
        tone: 'text-amber-700 dark:text-amber-300',
        dotBg: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
        Icon: Activity,
      };
    case 'account_deleted':
      return {
        label: 'Account erased',
        tone: 'text-red-700 dark:text-red-400',
        dotBg: 'bg-red-500/15 text-red-700 dark:text-red-300',
        Icon: Trash2,
      };
  }
}

export function AdminView() {
  const [filter, setFilter] = useState<DirectoryFilter>('real');
  const [sortBy, setSortBy] = useState<AdminUserSortKey>('lastActive');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [liveEnabled, setLiveEnabled] = useState(true);
  const [streamStatus, setStreamStatus] = useState<StreamStatus>('reconnecting');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [highlightedEventIds, setHighlightedEventIds] = useState<Set<number>>(new Set());
  const [hoveredDay, setHoveredDay] = useState<AdminDailyLoginPoint | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const seenEventIdsRef = useRef<Set<number> | null>(null);
  const pendingRefetchTimerRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);
  const queuedRefetchRef = useRef(false);

  const handleCopyText = useCallback((key: string, value: string) => {
    try {
      const p = navigator.clipboard?.writeText(value);
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      // Ignore clipboard permission errors in restricted contexts
    }
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1500);
  }, []);

  const visibleEmails = useMemo(() => {
    if (!data?.users?.length) return [];
    return data.users.map((u) => u.email).filter(Boolean);
  }, [data]);

  // Tick relative timestamps every 15s so "just now" / "2m ago" stays fresh
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearchQuery(searchInput.trim());
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadOverview = useCallback(
    async (mode: 'initial' | 'manual' | 'live' = 'initial') => {
      if (inFlightRef.current) {
        queuedRefetchRef.current = true;
        return;
      }
      inFlightRef.current = true;
      if (mode === 'initial') setLoading(true);
      if (mode === 'manual') setRefreshing(true);
      if (mode !== 'live') setError('');

      try {
        const res = await fetchAdminOverviewApi({
          filter,
          search: searchQuery,
          sortBy,
          limit: 100,
        });

        // Highlight newly arrived login/logout events briefly
        const incomingIds = new Set(res.recentEvents.map((e) => e.id));
        if (seenEventIdsRef.current !== null) {
          const fresh: number[] = [];
          for (const id of incomingIds) {
            if (!seenEventIdsRef.current.has(id)) fresh.push(id);
          }
          if (fresh.length > 0) {
            setHighlightedEventIds((prev) => {
              const next = new Set(prev);
              for (const id of fresh) next.add(id);
              return next;
            });
            window.setTimeout(() => {
              setHighlightedEventIds((prev) => {
                const next = new Set(prev);
                for (const id of fresh) next.delete(id);
                return next;
              });
            }, 3500);
          }
        }
        seenEventIdsRef.current = incomingIds;

        setData(res);
        setNowMs(Date.now());
        if (mode === 'live') setError('');
      } catch (err) {
        if (mode !== 'live') {
          setError(
            err instanceof Error
              ? err.message
              : 'Could not load admin user stats. Verify your admin session.'
          );
        }
      } finally {
        inFlightRef.current = false;
        setLoading(false);
        setRefreshing(false);
        if (queuedRefetchRef.current) {
          queuedRefetchRef.current = false;
          void loadOverview('live');
        }
      }
    },
    [filter, searchQuery, sortBy]
  );

  // Reset highlight baseline when filter changes so switching tabs doesn't flash old events
  useEffect(() => {
    seenEventIdsRef.current = null;
    setHighlightedEventIds(new Set());
    void loadOverview('initial');
  }, [loadOverview]);

  // Coalesced silent refetch triggered by SSE events
  const scheduleLiveRefetch = useCallback(() => {
    if (pendingRefetchTimerRef.current !== null) return;
    pendingRefetchTimerRef.current = window.setTimeout(() => {
      pendingRefetchTimerRef.current = null;
      void loadOverview('live');
    }, 150);
  }, [loadOverview]);

  useEffect(() => {
    return () => {
      if (pendingRefetchTimerRef.current !== null) {
        window.clearTimeout(pendingRefetchTimerRef.current);
      }
    };
  }, []);

  // Real-time Server-Sent Events subscription
  useEffect(() => {
    if (!liveEnabled) {
      setStreamStatus('paused');
      return;
    }

    const controller = new AbortController();
    setStreamStatus('reconnecting');

    void connectAdminStreamApi({
      signal: controller.signal,
      onStatus: (status) => {
        if (!controller.signal.aborted) {
          setStreamStatus(status);
          if (status === 'connected') {
            scheduleLiveRefetch();
          }
        }
      },
      onEvent: () => {
        if (!controller.signal.aborted) {
          scheduleLiveRefetch();
        }
      },
    });

    return () => {
      controller.abort();
    };
  }, [liveEnabled, scheduleLiveRefetch]);

  // Lightweight DB reconciliation poll (handles multi-instance Cloud Run + expired 2-min TTL offline flips)
  useEffect(() => {
    if (!liveEnabled) return;
    const pollMs = streamStatus === 'connected' ? 10_000 : 5_000;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadOverview('live');
      }
    }, pollMs);
    return () => window.clearInterval(id);
  }, [liveEnabled, streamStatus, loadOverview]);

  const maxDailyCount = useMemo(() => {
    if (!data?.dailyActivity?.length) return 2;
    const peak = Math.max(
      1,
      ...data.dailyActivity.map((d) => Math.max(d.activeUsers, d.newUsers))
    );
    return peak % 2 === 0 ? peak : peak + 1;
  }, [data]);

  const totalProviderReal = useMemo(() => {
    if (!data) return 1;
    return Math.max(1, data.providers.google + data.providers.password);
  }, [data]);

  const activePoint = hoveredDay ?? data?.dailyActivity?.[data.dailyActivity.length - 1] ?? null;

  const statusMeta = useMemo(() => {
    if (!liveEnabled || streamStatus === 'paused') {
      return { dot: 'bg-[#A89D93]', text: 'Live updates paused' };
    }
    if (streamStatus === 'connected') {
      return { dot: 'bg-emerald-500 animate-pulse', text: 'Live · Real-time connected' };
    }
    if (streamStatus === 'error') {
      return { dot: 'bg-red-500', text: 'Stream unauthorized' };
    }
    return { dot: 'bg-amber-500 animate-pulse', text: 'Connecting live stream…' };
  }, [liveEnabled, streamStatus]);

  return (
    <div className="space-y-6">
      {/* Command Bar */}
      <section className="glass-panel rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#F97316] to-[#EA580C] text-white flex items-center justify-center shrink-0 shadow-md shadow-orange-950/25">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold tracking-[-0.025em] text-[#181310] dark:text-[#FAF8F5] leading-tight">
              Admin User Dashboard
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#6B5E53] dark:text-[#B8AFA6]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#181310] dark:text-[#FAF8F5]">
                <span className={`w-2 h-2 rounded-full ${statusMeta.dot}`} aria-hidden="true" />
                {statusMeta.text}
              </span>
              {data && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    Updated {formatIstTimeWithSeconds(data.generatedAt)} IST
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setLiveEnabled((v) => !v)}
            aria-pressed={liveEnabled}
            className="min-h-[40px] px-4 inline-flex items-center justify-center gap-2 text-xs font-semibold text-[#181310] dark:text-[#FAF8F5] glass-subpanel hover:bg-white/80 dark:hover:bg-white/15 rounded-2xl active:scale-[0.97] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316]"
          >
            {liveEnabled ? (
              <>
                <Pause className="w-3.5 h-3.5 text-[#EA580C] dark:text-[#FB923C]" aria-hidden="true" />
                <span>Pause Live</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>Resume Live</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void loadOverview('manual')}
            disabled={loading || refreshing}
            className="min-h-[40px] px-4 inline-flex items-center justify-center gap-2 text-xs font-semibold text-white bg-gradient-to-r from-[#F97316] to-[#EA580C] hover:brightness-110 border border-white/20 rounded-2xl shadow-sm active:scale-[0.97] transition-all disabled:opacity-60 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FB923C]"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{refreshing ? 'Syncing…' : 'Refresh'}</span>
          </button>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="px-4 py-3 rounded-2xl bg-red-500/10 border border-red-500/30 text-xs font-semibold text-red-700 dark:text-red-300 flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadOverview('manual')}
            className="px-3 py-1.5 rounded-xl bg-red-600 text-white font-semibold shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Row 1: 4 Equal-Height Aligned KPI Cards */}
      <section
        aria-label="User presence and login metrics"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4 items-stretch"
      >
        <div className="glass-panel rounded-3xl p-5 flex flex-col justify-between min-h-[144px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#6B5E53] dark:text-[#B8AFA6]">
              Total Users
            </span>
            <Users className="w-4 h-4 text-[#EA580C] dark:text-[#FB923C] shrink-0" aria-hidden="true" />
          </div>
          <p className="mt-3 text-3xl sm:text-[34px] font-extrabold leading-none tracking-tight text-[#181310] dark:text-[#FAF8F5] tabular-nums">
            {loading && !data ? '—' : data?.kpis.totalRealUsers.toLocaleString('en-IN') ?? '0'}
          </p>
          <p className="mt-4 pt-2.5 border-t border-[#181310]/8 dark:border-white/8 text-[11px] text-[#6B5E53] dark:text-[#A89D93] tabular-nums truncate">
            {data ? `+ ${data.kpis.totalSampleUsers} sample sandbox` : 'Real accounts'}
          </p>
        </div>

        <div className="glass-panel-featured rounded-3xl p-5 flex flex-col justify-between min-h-[144px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#6B5E53] dark:text-[#B8AFA6]">
              Online Now
            </span>
            <Radio className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <p className="text-3xl sm:text-[34px] font-extrabold leading-none tracking-tight text-[#181310] dark:text-[#FAF8F5] tabular-nums">
              {loading && !data ? '—' : data?.kpis.onlineNowReal.toLocaleString('en-IN') ?? '0'}
            </p>
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                (data?.kpis.onlineNowReal ?? 0) > 0
                  ? 'bg-emerald-500 animate-pulse'
                  : 'bg-[#A89D93]/60'
              }`}
              aria-hidden="true"
            />
          </div>
          <p className="mt-4 pt-2.5 border-t border-[#181310]/8 dark:border-white/8 text-[11px] text-[#6B5E53] dark:text-[#A89D93] tabular-nums truncate">
            Active in last {data?.onlineWindowMinutes ?? 2} min
          </p>
        </div>

        <div className="glass-panel rounded-3xl p-5 flex flex-col justify-between min-h-[144px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#6B5E53] dark:text-[#B8AFA6]">
              Logins Today
            </span>
            <LogIn className="w-4 h-4 text-[#EA580C] dark:text-[#FB923C] shrink-0" aria-hidden="true" />
          </div>
          <p className="mt-3 text-3xl sm:text-[34px] font-extrabold leading-none tracking-tight text-[#181310] dark:text-[#FAF8F5] tabular-nums">
            {loading && !data ? '—' : data?.kpis.loginsTodayIst.toLocaleString('en-IN') ?? '0'}
          </p>
          <p className="mt-4 pt-2.5 border-t border-[#181310]/8 dark:border-white/8 text-[11px] text-[#6B5E53] dark:text-[#A89D93] tabular-nums truncate">
            {data ? `${data.kpis.activeTodayIst} unique active (IST)` : 'Since 12:00 AM IST'}
          </p>
        </div>

        <div className="glass-panel rounded-3xl p-5 flex flex-col justify-between min-h-[144px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#6B5E53] dark:text-[#B8AFA6]">
              Logouts Today
            </span>
            <LogOut className="w-4 h-4 text-[#6B5E53] dark:text-[#C6BDB4] shrink-0" aria-hidden="true" />
          </div>
          <p className="mt-3 text-3xl sm:text-[34px] font-extrabold leading-none tracking-tight text-[#181310] dark:text-[#FAF8F5] tabular-nums">
            {loading && !data ? '—' : data?.kpis.logoutsTodayIst.toLocaleString('en-IN') ?? '0'}
          </p>
          <p className="mt-4 pt-2.5 border-t border-[#181310]/8 dark:border-white/8 text-[11px] text-[#6B5E53] dark:text-[#A89D93] truncate">
            Explicit sign-outs (IST)
          </p>
        </div>
      </section>

      {/* Row 2: Balanced 12-Column Analytics + Live Event Stream */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* 14-Day Activity Chart */}
        <section
          aria-label="14-day daily login trend"
          className="lg:col-span-7 glass-panel rounded-3xl p-5 sm:p-6 flex flex-col"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#181310]/10 dark:border-white/10">
            <div>
              <h3 className="text-base font-bold text-[#181310] dark:text-[#FAF8F5]">
                14-Day Login Activity
              </h3>
              <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6] mt-0.5">
                Daily active real users and new sign-ups (IST)
              </p>
            </div>
            {activePoint && (
              <div className="flex items-center gap-2 text-xs tabular-nums pt-0.5">
                <span className="font-bold text-[#181310] dark:text-[#FAF8F5]">
                  {activePoint.label}
                </span>
                <span aria-hidden="true" className="text-[#6B5E53] dark:text-[#A89D93]">
                  ·
                </span>
                <span className="font-semibold text-[#EA580C] dark:text-[#FB923C]">
                  {activePoint.activeUsers} active
                </span>
                <span aria-hidden="true" className="text-[#6B5E53] dark:text-[#A89D93]">
                  ·
                </span>
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                  {activePoint.newUsers} new
                </span>
              </div>
            )}
          </div>

          <div
            className="flex-1 flex flex-col justify-end pt-6 pb-2"
            onMouseLeave={() => setHoveredDay(null)}
          >
            <div className="relative h-56 flex items-end gap-2">
              {/* Y-Axis Scale Ticks */}
              <div
                aria-hidden="true"
                className="w-6 h-full flex flex-col justify-between items-end pb-6 text-[10px] font-medium text-[#6B5E53] dark:text-[#A89D93] tabular-nums shrink-0"
              >
                <span>{maxDailyCount}</span>
                <span>{Math.round(maxDailyCount / 2)}</span>
                <span>0</span>
              </div>

              {/* Plot Area with Gridlines */}
              <div className="relative flex-1 h-full flex flex-col">
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 top-1 bottom-6 flex flex-col justify-between pointer-events-none"
                >
                  <div className="border-t border-dashed border-[#181310]/10 dark:border-white/10" />
                  <div className="border-t border-dashed border-[#181310]/10 dark:border-white/10" />
                  <div className="border-t border-[#181310]/20 dark:border-white/20" />
                </div>

                <div className="relative z-10 flex-1 flex items-end gap-1 sm:gap-1.5">
                  {(data?.dailyActivity ?? []).map((day) => {
                    const activePct = Math.round((day.activeUsers / maxDailyCount) * 100);
                    const newPct = Math.round((day.newUsers / maxDailyCount) * 100);
                    const isSelected = activePoint?.date === day.date;
                    return (
                      <button
                        key={day.date}
                        type="button"
                        onMouseEnter={() => setHoveredDay(day)}
                        onFocus={() => setHoveredDay(day)}
                        onClick={() => setHoveredDay(day)}
                        aria-label={`${day.label}: ${day.activeUsers} active users, ${day.newUsers} new sign-ups`}
                        className={`flex-1 h-full flex flex-col justify-end items-center rounded-xl px-0.5 pt-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316] ${
                          isSelected ? 'bg-[#F97316]/8' : 'hover:bg-white/40 dark:hover:bg-white/5'
                        }`}
                      >
                        <div className="w-full flex-1 flex items-end justify-center gap-0.5 sm:gap-1">
                          <span
                            style={{
                              height: `${day.activeUsers > 0 ? Math.max(8, activePct) : 2}%`,
                            }}
                            className={`w-2 sm:w-2.5 rounded-t-md transition-all ${
                              day.activeUsers > 0
                                ? 'bg-gradient-to-t from-[#EA580C] to-[#FB923C]'
                                : 'bg-[#181310]/10 dark:bg-white/10'
                            }`}
                          />
                          <span
                            style={{
                              height: `${day.newUsers > 0 ? Math.max(8, newPct) : 2}%`,
                            }}
                            className={`w-1.5 sm:w-2 rounded-t-md transition-all ${
                              day.newUsers > 0
                                ? 'bg-emerald-500 dark:bg-emerald-400'
                                : 'bg-[#181310]/8 dark:bg-white/8'
                            }`}
                          />
                        </div>
                        <span className="h-6 flex items-center text-[10px] font-medium text-[#6B5E53] dark:text-[#A89D93] tabular-nums whitespace-nowrap">
                          {day.label.split(' ')[0]}
                        </span>
                      </button>
                    );
                  })}
                  {!data && (
                    <div className="w-full h-full flex items-center justify-center text-xs text-[#6B5E53] dark:text-[#B8AFA6]">
                      {loading ? 'Loading login trend…' : 'No activity yet'}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-auto pt-3 border-t border-[#181310]/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#6B5E53] dark:text-[#B8AFA6]">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#F97316]" aria-hidden="true" />
                Active Users
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" aria-hidden="true" />
                New Sign-Ups
              </span>
            </div>
            <span className="tabular-nums">
              {data ? `${data.kpis.totalLoginEvents.toLocaleString('en-IN')} cumulative logins` : ''}
            </span>
          </div>
        </section>

        {/* Live Login & Logout Feed */}
        <section
          aria-label="Live login and logout activity feed"
          className="lg:col-span-5 glass-panel rounded-3xl p-5 sm:p-6 flex flex-col"
        >
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#181310]/10 dark:border-white/10">
            <div>
              <h3 className="text-base font-bold text-[#181310] dark:text-[#FAF8F5]">
                Live Session Feed
              </h3>
              <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6] mt-0.5">
                Instant log-ins, sign-outs, and new accounts
              </p>
            </div>
            <span className="text-[11px] font-semibold text-[#6B5E53] dark:text-[#A89D93] tabular-nums shrink-0 pt-0.5">
              {data?.recentEvents.length ?? 0} recent
            </span>
          </div>

          <div className="mt-3 flex-1 max-h-[268px] overflow-y-auto pr-1 divide-y divide-[#181310]/8 dark:divide-white/8">
            {(data?.recentEvents ?? []).map((ev) => {
              const meta = getEventPresentation(ev.eventType);
              const Icon = meta.Icon;
              const isFresh = highlightedEventIds.has(ev.id);
              return (
                <div
                  key={ev.id}
                  className={`py-2.5 px-2 -mx-2 rounded-xl flex items-center gap-3 transition-colors duration-500 ${
                    isFresh ? 'bg-[#F97316]/12 dark:bg-[#FB923C]/15' : ''
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${meta.dotBg}`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p className="text-xs font-semibold text-[#181310] dark:text-[#FAF8F5] truncate">
                        {ev.displayName}
                      </p>
                      <span className={`text-[11px] font-semibold shrink-0 ${meta.tone}`}>
                        · {meta.label}
                      </span>
                    </div>
                    {ev.email ? (
                      <p className="text-[11px] font-medium text-[#52473E] dark:text-[#D6CEC5] break-all select-all leading-snug">
                        {ev.email}
                      </p>
                    ) : (
                      <p className="text-[11px] text-[#6B5E53] dark:text-[#A89D93]">
                        {formatProviderLabel(ev.authProvider, ev.isSample)}
                      </p>
                    )}
                    {ev.email && (
                      <p className="text-[10px] text-[#6B5E53] dark:text-[#A89D93]">
                        {formatProviderLabel(ev.authProvider, ev.isSample)}
                      </p>
                    )}
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <p className="text-[11px] font-semibold text-[#181310] dark:text-[#FAF8F5]">
                      {formatRelativeTime(ev.createdAt, nowMs)}
                    </p>
                    <p className="text-[10px] text-[#6B5E53] dark:text-[#A89D93]">
                      {formatIstTimeWithSeconds(ev.createdAt)}
                    </p>
                  </div>
                </div>
              );
            })}
            {!loading && data && data.recentEvents.length === 0 && (
              <p className="py-12 text-center text-xs text-[#6B5E53] dark:text-[#B8AFA6]">
                No login or logout events recorded for this filter yet.
              </p>
            )}
            {loading && !data && (
              <p className="py-12 text-center text-xs text-[#6B5E53] dark:text-[#B8AFA6]">
                Loading live session events…
              </p>
            )}
          </div>

          <div className="mt-auto pt-3 border-t border-[#181310]/10 dark:border-white/10 text-[11px] text-[#6B5E53] dark:text-[#A89D93]">
            Shows real-time events matching your active filter below.
          </div>
        </section>
      </div>

      {/* Row 3: 4-Column Retention & Provider Breakdown Strip */}
      <section
        aria-label="Retention and sign-in breakdown"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch"
      >
        <div className="glass-panel rounded-3xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#6B5E53] dark:text-[#B8AFA6]">
              Active (7 Days)
            </span>
            <Clock className="w-4 h-4 text-[#EA580C] dark:text-[#FB923C]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#181310] dark:text-[#FAF8F5] tabular-nums">
            {data?.kpis.activeLast7Days.toLocaleString('en-IN') ?? '—'}
          </p>
          <p className="mt-2 text-[11px] text-[#6B5E53] dark:text-[#A89D93] tabular-nums">
            {data ? `${data.kpis.newUsersLast7Days} new sign-ups` : 'Rolling 7-day window'}
          </p>
        </div>

        <div className="glass-panel rounded-3xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#6B5E53] dark:text-[#B8AFA6]">
              Active (30 Days)
            </span>
            <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#181310] dark:text-[#FAF8F5] tabular-nums">
            {data?.kpis.activeLast30Days.toLocaleString('en-IN') ?? '—'}
          </p>
          <p className="mt-2 text-[11px] text-[#6B5E53] dark:text-[#A89D93]">
            Rolling 30-day window
          </p>
        </div>

        <div className="glass-panel rounded-3xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#6B5E53] dark:text-[#B8AFA6]">
              Google Sign-In
            </span>
            <span className="text-xs font-bold tabular-nums text-[#EA580C] dark:text-[#FB923C]">
              {data ? `${Math.round((data.providers.google / totalProviderReal) * 100)}%` : '—'}
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#181310] dark:text-[#FAF8F5] tabular-nums">
            {data?.providers.google.toLocaleString('en-IN') ?? '—'}
          </p>
          <div className="mt-3 h-1.5 rounded-full bg-[#181310]/10 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#F97316] to-[#EA580C] transition-all duration-300"
              style={{
                width: `${data ? Math.round((data.providers.google / totalProviderReal) * 100) : 0}%`,
              }}
            />
          </div>
        </div>

        <div className="glass-panel rounded-3xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#6B5E53] dark:text-[#B8AFA6]">
              Email / Password
            </span>
            <span className="text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              {data ? `${Math.round((data.providers.password / totalProviderReal) * 100)}%` : '—'}
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#181310] dark:text-[#FAF8F5] tabular-nums">
            {data?.providers.password.toLocaleString('en-IN') ?? '—'}
          </p>
          <div className="mt-3 h-1.5 rounded-full bg-[#181310]/10 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{
                width: `${data ? Math.round((data.providers.password / totalProviderReal) * 100) : 0}%`,
              }}
            />
          </div>
        </div>
      </section>

      {/* Row 4: Full-Width Aligned User Directory */}
      <section aria-label="User login directory" className="glass-panel rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-4 border-b border-[#181310]/10 dark:border-white/10">
          <div>
            <h3 className="text-base font-bold text-[#181310] dark:text-[#FAF8F5]">
              User Directory
            </h3>
            <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6] mt-0.5 tabular-nums">
              {data?.users.length ?? 0} account{data?.users.length === 1 ? '' : 's'} shown
              {data ? ` · ${data.kpis.onlineNowReal} real online now` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              className="inline-flex h-9 items-center rounded-xl p-1 glass-subpanel self-start sm:self-auto"
              role="tablist"
              aria-label="Filter users"
            >
              {(
                [
                  { id: 'real', label: 'Customers' },
                  { id: 'all', label: 'All' },
                  { id: 'sample', label: 'Sample' },
                ] as Array<{ id: DirectoryFilter; label: string }>
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(tab.id)}
                    className={`h-7 px-3 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                      active
                        ? 'bg-gradient-to-r from-[#F97316] to-[#EA580C] text-white shadow-sm'
                        : 'text-[#52473E] dark:text-[#C6BDB4] hover:text-[#181310] dark:hover:text-[#FAF8F5]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as AdminUserSortKey)}
              aria-label="Sort users"
              className="h-9 px-3 text-xs font-semibold glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
            >
              <option value="lastActive">Sort: Online / Active</option>
              <option value="lastLogin">Sort: Last Login</option>
              <option value="lastLogout">Sort: Last Logout</option>
              <option value="loginCount">Sort: Most Logins</option>
              <option value="createdAt">Sort: Newest Joined</option>
            </select>

            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-[#6B5E53] dark:text-[#A89D93] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search name or email..."
                aria-label="Search users by name or email"
                className="w-full sm:w-52 h-9 pl-8 pr-3 text-xs glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
              />
            </div>

            <button
              type="button"
              disabled={visibleEmails.length === 0}
              onClick={() => handleCopyText('all-emails', visibleEmails.join('\n'))}
              className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#181310] dark:text-[#FAF8F5] glass-subpanel hover:bg-white/80 dark:hover:bg-white/15 rounded-xl active:scale-[0.97] transition-all whitespace-nowrap disabled:opacity-50"
            >
              {copiedKey === 'all-emails' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span>Copied {visibleEmails.length}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#EA580C] dark:text-[#FB923C]" aria-hidden="true" />
                  <span>Copy Emails</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#181310]/10 dark:border-white/10 text-[11px] font-semibold uppercase tracking-wide text-[#6B5E53] dark:text-[#B8AFA6]">
                <th className="py-2.5 pr-4">Customer</th>
                <th className="py-2.5 px-3">Email ID</th>
                <th className="py-2.5 px-3">Presence</th>
                <th className="py-2.5 px-3">Method</th>
                <th className="py-2.5 px-3 text-right">Logins</th>
                <th className="py-2.5 px-3 text-right">Last Login (IST)</th>
                <th className="py-2.5 px-3 text-right">Last Logout (IST)</th>
                <th className="py-2.5 pl-3 text-right">Joined (IST)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#181310]/8 dark:divide-white/8">
              {(data?.users ?? []).map((row) => (
                <tr
                  key={row.id}
                  className="hover:bg-white/40 dark:hover:bg-white/5 transition-colors"
                >
                  <td className="py-3.5 pr-4 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-[#181310] dark:text-[#FAF8F5]">
                        {row.displayName}
                      </span>
                      {row.role === 'admin' && (
                        <span className="text-[11px] font-semibold text-[#EA580C] dark:text-[#FB923C] shrink-0">
                          · Admin
                        </span>
                      )}
                      {row.isSample && (
                        <span className="text-[11px] font-semibold text-[#6B5E53] dark:text-[#A89D93] shrink-0">
                          · Sample
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3.5 px-3 whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <span className="font-semibold text-[#181310] dark:text-[#FAF8F5] select-all">
                        {row.email}
                      </span>
                      {row.emailVerified && (
                        <CheckCircle2
                          className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                          aria-label="Email verified"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopyText(`row-${row.id}`, row.email)}
                        aria-label={`Copy email ${row.email}`}
                        className="p-1 rounded-md text-[#6B5E53] dark:text-[#A89D93] hover:text-[#EA580C] dark:hover:text-[#FB923C] hover:bg-white/60 dark:hover:bg-white/10 transition-colors"
                      >
                        {copiedKey === `row-${row.id}` ? (
                          <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3 h-3" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </td>
                  <td className="py-3.5 px-3 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          row.isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-[#A89D93]/70'
                        }`}
                        aria-hidden="true"
                      />
                      <span
                        className={
                          row.isOnline
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-[#6B5E53] dark:text-[#A89D93]'
                        }
                      >
                        {row.isOnline ? 'Online' : 'Offline'}
                      </span>
                    </span>
                  </td>
                  <td className="py-3.5 px-3 whitespace-nowrap text-[#52473E] dark:text-[#D6CEC5] font-medium">
                    {formatProviderLabel(row.authProvider, row.isSample)}
                  </td>
                  <td className="py-3.5 px-3 text-right font-bold tabular-nums text-[#181310] dark:text-[#FAF8F5]">
                    {row.loginCount.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3.5 px-3 text-right tabular-nums text-[#52473E] dark:text-[#D6CEC5] whitespace-nowrap">
                    {formatIstDateTime(row.lastLoginAt)}
                  </td>
                  <td className="py-3.5 px-3 text-right tabular-nums text-[#6B5E53] dark:text-[#A89D93] whitespace-nowrap">
                    {formatIstDateTime(row.lastLogoutAt)}
                  </td>
                  <td className="py-3.5 pl-3 text-right tabular-nums text-[#6B5E53] dark:text-[#A89D93] whitespace-nowrap">
                    {formatIstDateTime(row.createdAt)}
                  </td>
                </tr>
              ))}
              {!loading && data && data.users.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="py-10 text-center text-xs text-[#6B5E53] dark:text-[#B8AFA6]"
                  >
                    No users match this filter or search query.
                  </td>
                </tr>
              )}
              {loading && !data && (
                <tr>
                  <td
                    colSpan={8}
                    className="py-10 text-center text-xs text-[#6B5E53] dark:text-[#B8AFA6]"
                  >
                    Loading user directory…
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden space-y-3">
          {(data?.users ?? []).map((row) => (
            <div key={row.id} className="glass-subpanel rounded-2xl p-4 space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        row.isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-[#A89D93]/70'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="font-bold text-[#181310] dark:text-[#FAF8F5] truncate">
                      {row.displayName}
                    </span>
                    {row.role === 'admin' && (
                      <span className="text-[11px] font-semibold text-[#EA580C] dark:text-[#FB923C] shrink-0">
                        · Admin
                      </span>
                    )}
                    {row.isSample && (
                      <span className="text-[11px] font-semibold text-[#6B5E53] dark:text-[#A89D93] shrink-0">
                        · Sample
                      </span>
                    )}
                  </div>
                  <div className="mt-1 pl-3.5 flex items-center gap-1.5 min-w-0">
                    <span className="text-[11px] font-semibold text-[#181310] dark:text-[#FAF8F5] break-all select-all">
                      {row.email}
                    </span>
                    {row.emailVerified && (
                      <CheckCircle2
                        className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0"
                        aria-label="Email verified"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopyText(`mob-${row.id}`, row.email)}
                      aria-label={`Copy email ${row.email}`}
                      className="p-1 rounded-md text-[#6B5E53] dark:text-[#A89D93] hover:text-[#EA580C] dark:hover:text-[#FB923C] shrink-0"
                    >
                      {copiedKey === `mob-${row.id}` ? (
                        <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3 h-3" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
                <span className="font-extrabold tabular-nums text-[#EA580C] dark:text-[#FB923C] shrink-0">
                  {row.loginCount}x
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-[#181310]/8 dark:border-white/8 text-[11px] text-[#6B5E53] dark:text-[#B8AFA6] tabular-nums">
                <div>
                  <span className="block text-[10px] uppercase tracking-wide opacity-75">
                    Last Login
                  </span>
                  <span className="font-medium text-[#181310] dark:text-[#FAF8F5]">
                    {formatIstDateTime(row.lastLoginAt)}
                  </span>
                </div>
                <div className="text-right">
                  <span className="block text-[10px] uppercase tracking-wide opacity-75">
                    Last Logout
                  </span>
                  <span className="font-medium text-[#181310] dark:text-[#FAF8F5]">
                    {formatIstDateTime(row.lastLogoutAt)}
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#6B5E53] dark:text-[#A89D93]">
                <span>
                  {row.isOnline ? 'Online' : 'Offline'} ·{' '}
                  {formatProviderLabel(row.authProvider, row.isSample)}
                </span>
                <span className="tabular-nums">Joined {formatIstDateTime(row.createdAt)}</span>
              </div>
            </div>
          ))}
          {!loading && data && data.users.length === 0 && (
            <p className="py-8 text-center text-xs text-[#6B5E53] dark:text-[#B8AFA6]">
              No users match this filter or search query.
            </p>
          )}
        </div>

        <p className="pt-3 border-t border-[#181310]/10 dark:border-white/10 text-[11px] text-[#6B5E53] dark:text-[#A89D93]">
          Privacy minimized under DPDP principles: only account presence and login metadata are visible. User transactions, balances, bank names, and UPI IDs remain private.
        </p>
      </section>
    </div>
  );
}
