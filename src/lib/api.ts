import { authFetch } from './firebase';
import {
  setSpendySession,
  type SampleCredentialsInfo,
  type SpendyAuthUser,
} from './session';
import type {
  ExpenseCategory,
  SpendyCategoryBudget,
  SpendyGoal,
  SpendyInvestment,
  SpendyProfile,
  SpendyRecurringItem,
  SpendySummary,
  SpendyTransaction,
} from '../utils/spendy';

export interface SpendyAccount {
  id: string;
  institutionName: string;
  accountType: string;
  upiHandle: string;
  maskedNumber: string;
  aaStatus: string;
  isPrimary: boolean;
}

export interface SpendyNotification {
  id: string;
  title: string;
  message: string;
  severity: string;
  isRead: boolean;
  createdAt: string;
}

export interface SpendyAuditLog {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: string;
  createdAt: string;
}

export interface SpendyConsent {
  id: string;
  consentType: string;
  policyVersion: string;
  purpose: string;
  status: string;
  fiTypes: string;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface SpendyImportBatch {
  id: string;
  source: string;
  fileName: string;
  rowCount: number;
  insertedCount: number;
  skippedDuplicates: number;
  createdAt: string;
}

export interface ImportPreviewRow {
  rowIndex: number;
  txDate: string;
  title: string;
  amountInr: number;
  amountPaise: number;
  type: 'expense' | 'income';
  category: SpendyTransaction['category'];
  upiHandle: string;
  rail: SpendyTransaction['rail'];
  utr: string | null;
  status: NonNullable<SpendyTransaction['status']>;
  transferKind: NonNullable<SpendyTransaction['transferKind']>;
  externalTxnId: string;
  note: string;
  isDuplicate: boolean;
  duplicateReason?: 'utr' | 'composite';
  matchedByRule?: boolean;
}

export interface ImportPreviewResponse {
  format: string;
  totalRowsRead: number;
  skippedRows: number;
  duplicateCount: number;
  newCount: number;
  selfTransferCount: number;
  refundCount: number;
  warnings: string[];
  rows: ImportPreviewRow[];
}

export interface SyncedWorkspaceResponse {
  user: {
    id: number;
    uid: string;
    email: string;
    emailVerified: boolean;
    role?: 'admin' | 'user';
    isAdmin?: boolean;
  };
  profile: SpendyProfile;
  accounts: SpendyAccount[];
  transactions: SpendyTransaction[];
  totalTransactionsCount?: number;
  transactionsHasMore?: boolean;
  budgets: SpendyCategoryBudget[];
  investments: SpendyInvestment[];
  goals: SpendyGoal[];
  recurringItems: SpendyRecurringItem[];
  notifications: SpendyNotification[];
}

async function apiJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await authFetch(url, init);
  if (!res.ok) {
    let errMsg = `Request failed (${res.status})`;
    try {
      const payload = (await res.json()) as { error?: string };
      if (payload.error) errMsg = payload.error;
    } catch {
      // Ignore parse error
    }
    throw new Error(errMsg);
  }
  return (await res.json()) as T;
}

export interface AuthSessionResponse {
  token: string;
  credentials?: SampleCredentialsInfo;
  user: SpendyAuthUser;
  workspace: SyncedWorkspaceResponse;
}

async function publicAuthJson<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    let errMsg = `Authentication failed (${res.status})`;
    try {
      const payload = (await res.json()) as { error?: string };
      if (payload.error) errMsg = payload.error;
    } catch {
      // Ignore parse error
    }
    throw new Error(errMsg);
  }
  return (await res.json()) as T;
}

export async function registerWithPasswordApi(input: {
  fullName: string;
  email: string;
  password: string;
  acceptedTerms: boolean;
}): Promise<AuthSessionResponse> {
  const data = await publicAuthJson<AuthSessionResponse>('/api/auth/register', input);
  setSpendySession(data.token, data.user, null);
  return data;
}

export async function loginWithPasswordApi(input: {
  email: string;
  password: string;
}): Promise<AuthSessionResponse> {
  const data = await publicAuthJson<AuthSessionResponse>('/api/auth/login', input);
  setSpendySession(data.token, data.user, null);
  return data;
}

export async function createSampleAccountApi(): Promise<AuthSessionResponse> {
  const data = await publicAuthJson<AuthSessionResponse>('/api/auth/sample');
  setSpendySession(data.token, data.user, data.credentials ?? null);
  return data;
}

export function syncWorkspaceFromApi(
  acceptedTerms = false,
  reason: 'login' | 'refresh' = 'login'
): Promise<SyncedWorkspaceResponse> {
  return apiJson<SyncedWorkspaceResponse>('/api/auth/sync', {
    method: 'POST',
    body: JSON.stringify({ acceptedTerms, reason }),
  });
}

export async function sendPresenceHeartbeatApi(online = true): Promise<void> {
  try {
    await authFetch('/api/auth/heartbeat', {
      method: 'POST',
      body: JSON.stringify({ online }),
      keepalive: !online,
    });
  } catch {
    // Heartbeats are best-effort and never disrupt user flows
  }
}

export async function saveProfileApi(
  profile: SpendyProfile,
  acceptedTerms?: boolean
): Promise<SpendyProfile> {
  const res = await apiJson<{ profile: SpendyProfile }>('/api/profile', {
    method: 'PUT',
    body: JSON.stringify({
      displayName: profile.displayName,
      upiHandle: profile.upiHandle,
      bankName: profile.bankName,
      monthlyIncomeInr: profile.monthlyIncomeInr,
      monthlyBudgetInr: profile.monthlyBudgetInr,
      monthlyInvestGoalInr: profile.monthlyInvestGoalInr,
      onboardingDone: profile.onboardingDone,
      acceptedTerms,
    }),
  });
  return res.profile;
}

export async function createAccountApi(input: {
  institutionName: string;
  accountType: string;
  upiHandle: string;
  maskedNumber: string;
  isPrimary: boolean;
}): Promise<SpendyAccount> {
  const res = await apiJson<{ account: SpendyAccount }>('/api/accounts', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.account;
}

export async function deleteAccountApi(id: string): Promise<void> {
  await apiJson<{ ok: boolean }>(`/api/accounts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function createTransactionApi(
  input: Omit<SpendyTransaction, 'id'>,
  idempotencyKey?: string
): Promise<SpendyTransaction> {
  const headers: Record<string, string> = {};
  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }
  const res = await apiJson<{ transaction: SpendyTransaction }>('/api/transactions', {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  return res.transaction;
}

export async function updateTransactionApi(
  id: string,
  input: Omit<SpendyTransaction, 'id'>
): Promise<SpendyTransaction> {
  const res = await apiJson<{ transaction: SpendyTransaction }>(
    `/api/transactions/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(input),
    }
  );
  return res.transaction;
}

export async function deleteTransactionApi(id: string): Promise<void> {
  await apiJson<{ ok: boolean }>(`/api/transactions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function updateMonthlyBudgetApi(
  monthlyBudgetInr: number
): Promise<{ monthlyBudgetInr: number; monthlyInvestGoalInr: number }> {
  return apiJson<{ monthlyBudgetInr: number; monthlyInvestGoalInr: number }>(
    '/api/budgets/monthly',
    {
      method: 'PUT',
      body: JSON.stringify({ monthlyBudgetInr }),
    }
  );
}

export async function updateCategoryBudgetApi(
  category: ExpenseCategory,
  limitInr: number
): Promise<SpendyCategoryBudget> {
  const res = await apiJson<{ budget: SpendyCategoryBudget }>('/api/budgets/category', {
    method: 'PUT',
    body: JSON.stringify({ category, limitInr }),
  });
  return res.budget;
}

export async function createGoalApi(input: Omit<SpendyGoal, 'id'>): Promise<SpendyGoal> {
  const res = await apiJson<{ goal: SpendyGoal }>('/api/goals', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.goal;
}

export async function updateGoalApi(
  id: string,
  input: Omit<SpendyGoal, 'id'>
): Promise<SpendyGoal> {
  const res = await apiJson<{ goal: SpendyGoal }>(`/api/goals/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
  return res.goal;
}

export async function contributeGoalApi(id: string, addInr: number): Promise<SpendyGoal> {
  const res = await apiJson<{ goal: SpendyGoal }>(
    `/api/goals/${encodeURIComponent(id)}/contribute`,
    {
      method: 'POST',
      body: JSON.stringify({ addInr }),
    }
  );
  return res.goal;
}

export async function deleteGoalApi(id: string): Promise<void> {
  await apiJson<{ ok: boolean }>(`/api/goals/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function createInvestmentApi(
  input: Omit<SpendyInvestment, 'id'>
): Promise<SpendyInvestment> {
  const res = await apiJson<{ investment: SpendyInvestment }>('/api/investments', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.investment;
}

export async function updateInvestmentApi(
  id: string,
  input: Omit<SpendyInvestment, 'id'>
): Promise<SpendyInvestment> {
  const res = await apiJson<{ investment: SpendyInvestment }>(
    `/api/investments/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(input),
    }
  );
  return res.investment;
}

export async function topUpInvestmentApi(
  id: string,
  amountInr: number
): Promise<{ investment: SpendyInvestment; transaction: SpendyTransaction }> {
  return apiJson<{ investment: SpendyInvestment; transaction: SpendyTransaction }>(
    `/api/investments/${encodeURIComponent(id)}/top-up`,
    {
      method: 'POST',
      body: JSON.stringify({ amountInr }),
    }
  );
}

export async function deleteInvestmentApi(id: string): Promise<void> {
  await apiJson<{ ok: boolean }>(`/api/investments/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function createRecurringApi(
  input: Omit<SpendyRecurringItem, 'id'>
): Promise<SpendyRecurringItem> {
  const res = await apiJson<{ recurringItem: SpendyRecurringItem }>('/api/recurring', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.recurringItem;
}

export async function logRecurringApi(
  id: string,
  monthKey: string,
  txDate: string
): Promise<{ recurringItem: SpendyRecurringItem; transaction: SpendyTransaction }> {
  return apiJson<{ recurringItem: SpendyRecurringItem; transaction: SpendyTransaction }>(
    `/api/recurring/${encodeURIComponent(id)}/log`,
    {
      method: 'POST',
      body: JSON.stringify({ monthKey, txDate }),
    }
  );
}

export async function deleteRecurringApi(id: string): Promise<void> {
  await apiJson<{ ok: boolean }>(`/api/recurring/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function fetchAnalyticsApi(monthKey: string): Promise<SpendySummary> {
  const res = await apiJson<{ summary: SpendySummary }>(
    `/api/analytics?monthKey=${encodeURIComponent(monthKey)}`
  );
  return res.summary;
}

export async function markNotificationReadApi(id: string): Promise<void> {
  await apiJson<{ ok: boolean }>(`/api/notifications/${encodeURIComponent(id)}/read`, {
    method: 'PATCH',
  });
}

export async function fetchAuditLogsApi(): Promise<SpendyAuditLog[]> {
  const res = await apiJson<{ logs: SpendyAuditLog[] }>('/api/audit-logs');
  return res.logs;
}

export async function logoutApi(): Promise<void> {
  await apiJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
}

export async function exportAccountArchiveApi(): Promise<{ blob: Blob; filename: string }> {
  const res = await authFetch('/api/account/export');
  if (!res.ok) {
    let errMsg = `Export failed (${res.status})`;
    try {
      const payload = (await res.json()) as { error?: string };
      if (payload.error) errMsg = payload.error;
    } catch {
      // Ignore parse error
    }
    throw new Error(errMsg);
  }
  const disposition = res.headers.get('Content-Disposition') ?? '';
  const match = disposition.match(/filename="([^"]+)"/);
  const filename = match?.[1] ?? 'spendy-data-archive.json';
  return { blob: await res.blob(), filename };
}

export async function downloadReportCsvApi(
  format: 'summary' | 'transactions',
  monthKey?: string
): Promise<{ blob: Blob; filename: string }> {
  const params = new URLSearchParams({ format });
  if (monthKey) params.set('monthKey', monthKey);
  const res = await authFetch(`/api/reports/export?${params.toString()}`);
  if (!res.ok) {
    let errMsg = `CSV export failed (${res.status})`;
    try {
      const payload = (await res.json()) as { error?: string };
      if (payload.error) errMsg = payload.error;
    } catch {
      // Ignore parse error
    }
    throw new Error(errMsg);
  }
  const disposition = res.headers.get('Content-Disposition') ?? '';
  const match = disposition.match(/filename="([^"]+)"/);
  const filename = match?.[1] ?? `spendy-${format}-${monthKey ?? 'all'}.csv`;
  return { blob: await res.blob(), filename };
}

export async function deleteAccountApiByConfirmation(reason?: string): Promise<{
  ok: boolean;
  receipt: { receiptId: number; deletedAt: string };
  requiresClientAuthDelete: boolean;
}> {
  return apiJson<{
    ok: boolean;
    receipt: { receiptId: number; deletedAt: string };
    requiresClientAuthDelete: boolean;
  }>('/api/account', {
    method: 'DELETE',
    body: JSON.stringify({ confirmation: 'DELETE', reason }),
  });
}

export async function fetchConsentsApi(): Promise<SpendyConsent[]> {
  const res = await apiJson<{ consents: SpendyConsent[] }>('/api/consents');
  return res.consents;
}

export async function createConsentApi(input: {
  consentType: 'privacy_terms' | 'aa_fi_data';
  policyVersion?: string;
  purpose: string;
  fiTypes?: string;
}): Promise<SpendyConsent> {
  const res = await apiJson<{ consent: SpendyConsent }>('/api/consents', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.consent;
}

export async function revokeConsentApi(id: string): Promise<SpendyConsent> {
  const res = await apiJson<{ consent: SpendyConsent }>(
    `/api/consents/${encodeURIComponent(id)}/revoke`,
    { method: 'POST' }
  );
  return res.consent;
}

export async function previewStatementImportApi(input: {
  fileName: string;
  mimeType: string;
  csvText: string;
  accountId?: number | null;
}): Promise<ImportPreviewResponse> {
  return apiJson<ImportPreviewResponse>('/api/imports/preview', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function commitStatementImportApi(input: {
  fileName: string;
  source?: 'csv_import' | 'pdf_import';
  accountId?: number | null;
  rows: Array<{
    txDate: string;
    title: string;
    amountInr: number;
    type: 'expense' | 'income';
    category: SpendyTransaction['category'];
    upiHandle: string;
    rail: SpendyTransaction['rail'];
    utr?: string | null;
    status?: NonNullable<SpendyTransaction['status']>;
    transferKind?: NonNullable<SpendyTransaction['transferKind']>;
    externalTxnId?: string;
    note?: string;
  }>;
}): Promise<{
  batch: SpendyImportBatch;
  insertedCount: number;
  skippedDuplicates: number;
}> {
  return apiJson('/api/imports/commit', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function fetchImportBatchesApi(): Promise<SpendyImportBatch[]> {
  const res = await apiJson<{ batches: SpendyImportBatch[] }>('/api/imports');
  return res.batches;
}

export async function rollbackImportBatchApi(id: string): Promise<{
  ok: boolean;
  deletedTransactions: number;
}> {
  return apiJson(`/api/imports/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export type AdminUserSortKey =
  | 'lastActive'
  | 'lastLogin'
  | 'lastLogout'
  | 'loginCount'
  | 'createdAt';

export type AdminRealtimeEventType =
  | 'login'
  | 'logout'
  | 'register'
  | 'sample_start'
  | 'account_deleted'
  | 'presence_online'
  | 'presence_offline';

export interface AdminRealtimeEvent {
  id: string;
  eventType: AdminRealtimeEventType;
  userId: number | null;
  authProvider: string;
  isSample: boolean;
  timestamp: string;
}

export interface AdminUserDirectoryRow {
  id: number;
  displayName: string;
  email: string;
  authProvider: string;
  role: 'admin' | 'user';
  emailVerified: boolean;
  isSample: boolean;
  isOnline: boolean;
  loginCount: number;
  lastSeenAt: string | null;
  lastLogoutAt: string | null;
  lastLoginAt: string;
  createdAt: string;
}

export interface AdminAuthEventRow {
  id: number;
  eventType: 'login' | 'logout' | 'register' | 'sample_start' | 'account_deleted';
  displayName: string;
  email: string | null;
  authProvider: string;
  isSample: boolean;
  createdAt: string;
}

export interface AdminDailyLoginPoint {
  date: string;
  label: string;
  activeUsers: number;
  newUsers: number;
}

export interface AdminOverviewResponse {
  generatedAt: string;
  onlineWindowMinutes: number;
  kpis: {
    totalRealUsers: number;
    totalSampleUsers: number;
    totalUsersAll: number;
    onlineNowReal: number;
    onlineNowSample: number;
    totalLoginEvents: number;
    loginsTodayIst: number;
    logoutsTodayIst: number;
    activeTodayIst: number;
    activeLast7Days: number;
    activeLast30Days: number;
    newUsersLast7Days: number;
  };
  providers: {
    google: number;
    password: number;
    sample: number;
  };
  dailyActivity: AdminDailyLoginPoint[];
  recentEvents: AdminAuthEventRow[];
  users: AdminUserDirectoryRow[];
}

export async function fetchAdminOverviewApi(params: {
  filter?: 'real' | 'all' | 'sample';
  search?: string;
  limit?: number;
  sortBy?: AdminUserSortKey;
} = {}): Promise<AdminOverviewResponse> {
  const qs = new URLSearchParams();
  if (params.filter) qs.set('filter', params.filter);
  if (params.search && params.search.trim()) qs.set('search', params.search.trim());
  if (typeof params.limit === 'number') qs.set('limit', String(params.limit));
  if (params.sortBy) qs.set('sortBy', params.sortBy);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiJson<AdminOverviewResponse>(`/api/admin/overview${suffix}`);
}

export async function connectAdminStreamApi(options: {
  signal: AbortSignal;
  onStatus: (status: 'connected' | 'reconnecting' | 'error') => void;
  onEvent: (event: AdminRealtimeEvent) => void;
}): Promise<void> {
  let attempt = 0;

  while (!options.signal.aborted) {
    try {
      const res = await authFetch('/api/admin/stream', {
        method: 'GET',
        headers: { Accept: 'text/event-stream' },
        signal: options.signal,
      });

      if (res.status === 401 || res.status === 403) {
        options.onStatus('error');
        return;
      }

      if (!res.ok || !res.body) {
        throw new Error(`Stream unavailable (${res.status})`);
      }

      attempt = 0;
      options.onStatus('connected');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (!options.signal.aborted) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        // SSE events are separated by blank lines (\n\n)
        let boundaryIdx = buffer.indexOf('\n\n');
        while (boundaryIdx !== -1) {
          const rawBlock = buffer.slice(0, boundaryIdx);
          buffer = buffer.slice(boundaryIdx + 2);
          boundaryIdx = buffer.indexOf('\n\n');

          let eventName = 'message';
          const dataLines: string[] = [];
          for (const line of rawBlock.split('\n')) {
            if (!line || line.startsWith(':')) continue;
            if (line.startsWith('event:')) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataLines.push(line.slice(5).trim());
            }
          }

          if (eventName === 'auth_update' && dataLines.length > 0) {
            try {
              const parsed = JSON.parse(dataLines.join('\n')) as AdminRealtimeEvent;
              options.onEvent(parsed);
            } catch {
              // Ignore malformed SSE frame
            }
          }
        }
      }
    } catch {
      if (options.signal.aborted) return;
    }

    if (options.signal.aborted) return;
    options.onStatus('reconnecting');
    attempt += 1;
    const delayMs = Math.min(10_000, 1000 * 2 ** Math.min(4, attempt - 1));
    await new Promise<void>((resolve) => {
      const t = window.setTimeout(resolve, delayMs);
      options.signal.addEventListener(
        'abort',
        () => {
          window.clearTimeout(t);
          resolve();
        },
        { once: true }
      );
    });
  }
}

// ============================================================================
// Phase 2: Private Merchant & VPA Auto-Remember Dictionary
// ============================================================================

export interface MerchantRuleItem {
  id: string;
  matchPattern: string;
  matchType: 'vpa' | 'merchant';
  category: SpendyTransaction['category'];
  rail: SpendyTransaction['rail'] | null;
  transferKind: SpendyTransaction['transferKind'] | null;
  createdAt: string;
}

export async function fetchMerchantRulesApi(): Promise<MerchantRuleItem[]> {
  const res = await apiJson<{ rules: MerchantRuleItem[] }>('/api/merchant-rules');
  return res.rules;
}

export async function saveMerchantRuleApi(input: {
  matchPattern: string;
  matchType: 'vpa' | 'merchant';
  category: SpendyTransaction['category'];
  rail?: SpendyTransaction['rail'] | null;
  transferKind?: SpendyTransaction['transferKind'] | null;
}): Promise<MerchantRuleItem> {
  const res = await apiJson<{ rule: MerchantRuleItem }>('/api/merchant-rules', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.rule;
}

export async function deleteMerchantRuleApi(id: string): Promise<void> {
  await apiJson(`/api/merchant-rules/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// ============================================================================
// Phase 3: Optional Opt-In Gemini Categorization Fallback
// ============================================================================

export async function categorizeMerchantsApi(input: {
  consentGiven: true;
  items: Array<{ rowIndex: number; merchantName: string; type: 'expense' | 'income' }>;
}): Promise<{
  suggestions: Array<{ rowIndex: number; category: SpendyTransaction['category'] }>;
  sanitizedCount: number;
}> {
  return apiJson('/api/imports/categorize', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

// ============================================================================
// Phase 5: RBI Account Aggregator (AA) Consent Lifecycle
// ============================================================================

export interface AaConsentItem {
  id: string;
  purpose: string;
  status: string;
  consentHandle: string | null;
  consentId: string | null;
  fiTypes: string;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface AaConsentEventItem {
  id: string;
  eventType: string;
  provider: string;
  detail: string;
  createdAt: string;
}

export interface AaOverviewResponse {
  adapter: { provider: string; mode: 'sandbox' | 'live'; configured: boolean };
  rateLimitBackend: 'redis_configured' | 'memory';
  fips: Array<{ id: string; name: string }>;
  fiTypes: Array<{ id: string; label: string }>;
  consents: AaConsentItem[];
}

export async function fetchAaOverviewApi(): Promise<AaOverviewResponse> {
  return apiJson<AaOverviewResponse>('/api/aa/consents');
}

export async function createAaConsentApi(input: {
  fipId: string;
  fipName: string;
  fiTypes: string[];
  durationMonths: number;
  fetchFrequency: 'daily' | 'weekly' | 'on_demand';
  purpose?: string;
}): Promise<{ consent: AaConsentItem; adapter: AaOverviewResponse['adapter'] }> {
  return apiJson('/api/aa/consents', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function approveAaConsentSandboxApi(id: string): Promise<AaConsentItem> {
  const res = await apiJson<{ consent: AaConsentItem }>(
    `/api/aa/consents/${encodeURIComponent(id)}/approve`,
    { method: 'POST' }
  );
  return res.consent;
}

export async function revokeAaConsentApi(id: string): Promise<AaConsentItem> {
  const res = await apiJson<{ consent: AaConsentItem }>(
    `/api/aa/consents/${encodeURIComponent(id)}/revoke`,
    { method: 'POST' }
  );
  return res.consent;
}

export async function fetchAaConsentEventsApi(id: string): Promise<AaConsentEventItem[]> {
  const res = await apiJson<{ events: AaConsentEventItem[] }>(
    `/api/aa/consents/${encodeURIComponent(id)}/events`
  );
  return res.events;
}

// ============================================================================
// Phase 5: Shared Household Budget Workspaces
// ============================================================================

export interface HouseholdMemberItem {
  id: string;
  userId: number;
  displayName: string;
  email: string;
  role: 'owner' | 'editor' | 'viewer';
  joinedAt: string;
}

export interface HouseholdWorkspaceItem {
  id: string;
  name: string;
  monthlyBudgetInr: number;
  inviteCode: string;
  myRole: 'owner' | 'editor' | 'viewer';
  memberCount: number;
  combinedMonthExpenseInr: number;
  combinedMonthIncomeInr: number;
  members: HouseholdMemberItem[];
  createdAt: string;
}

export async function fetchHouseholdsApi(): Promise<HouseholdWorkspaceItem[]> {
  const res = await apiJson<{ households: HouseholdWorkspaceItem[] }>('/api/households');
  return res.households;
}

export async function createHouseholdApi(input: {
  name: string;
  monthlyBudgetInr: number;
}): Promise<HouseholdWorkspaceItem> {
  const res = await apiJson<{ household: HouseholdWorkspaceItem }>('/api/households', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.household;
}

export async function joinHouseholdApi(inviteCode: string): Promise<HouseholdWorkspaceItem> {
  const res = await apiJson<{ household: HouseholdWorkspaceItem }>('/api/households/join', {
    method: 'POST',
    body: JSON.stringify({ inviteCode }),
  });
  return res.household;
}

export async function updateHouseholdApi(
  id: string,
  input: { name?: string; monthlyBudgetInr?: number }
): Promise<HouseholdWorkspaceItem> {
  const res = await apiJson<{ household: HouseholdWorkspaceItem }>(
    `/api/households/${encodeURIComponent(id)}`,
    { method: 'PATCH', body: JSON.stringify(input) }
  );
  return res.household;
}

export async function updateHouseholdMemberRoleApi(
  householdId: string,
  memberId: string,
  role: 'editor' | 'viewer'
): Promise<void> {
  await apiJson(
    `/api/households/${encodeURIComponent(householdId)}/members/${encodeURIComponent(memberId)}`,
    { method: 'PATCH', body: JSON.stringify({ role }) }
  );
}

export async function removeHouseholdMemberApi(
  householdId: string,
  memberId: string
): Promise<void> {
  await apiJson(
    `/api/households/${encodeURIComponent(householdId)}/members/${encodeURIComponent(memberId)}`,
    { method: 'DELETE' }
  );
}

// ============================================================================
// Phase 5: Weekly Crisp Digest Preview & Preferences
// ============================================================================

export interface WeeklyDigestResponse {
  enabled: boolean;
  periodStart: string;
  periodEnd: string;
  thisWeekSpendInr: number;
  lastWeekSpendInr: number;
  deltaSavedInr: number;
  topCategories: Array<{ category: string; amountInr: number }>;
  activeLoggingDays: number;
  headline: string;
}

export async function fetchWeeklyDigestApi(): Promise<WeeklyDigestResponse> {
  return apiJson<WeeklyDigestResponse>('/api/digest/weekly');
}

export async function updateDigestPreferenceApi(weeklyDigestEnabled: boolean): Promise<boolean> {
  const res = await apiJson<{ weeklyDigestEnabled: boolean }>('/api/digest/preferences', {
    method: 'PATCH',
    body: JSON.stringify({ weeklyDigestEnabled }),
  });
  return res.weeklyDigestEnabled;
}


