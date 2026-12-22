import crypto from 'node:crypto';
import { and, desc, eq, gte, inArray, lt, lte, ne, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  aaConsentEvents,
  accounts,
  auditLogs,
  authEvents,
  budgets,
  categories,
  consents,
  deletionReceipts,
  financialInsights,
  householdMembers,
  households,
  importBatches,
  investments,
  merchantRules,
  notifications,
  recurringTransactions,
  savingsGoals,
  syncJobs,
  transactions,
  userProfiles,
  users,
} from './schema.ts';
import { runDummyPasswordCheck, verifyPassword } from '../lib/auth-tokens.ts';
import {
  ALL_CATEGORIES,
  ESSENTIAL_CATEGORIES,
  EXPENSE_CATEGORIES,
  SEED_CATEGORY_BUDGETS,
  SEED_GOALS,
  SEED_INVESTMENTS,
  SEED_PROFILE,
  calculateSpendySummary,
  fromPaise,
  getIstMonthKey,
  getIstTodayIso,
  getMonthContextForKey,
  getTrailingMonths,
  getHalfYearWindow,
  roundInr,
  shiftDemoRecurringToMonth,
  shiftDemoTransactionsToMonth,
  shiftMonthKey,
  toPaise,
  type ExpenseCategory,
  type PaymentRail,
  type SpendyCategoryBudget,
  type SpendyGoal,
  type SpendyInvestment,
  type SpendyProfile,
  type SpendyRecurringItem,
  type SpendySummary,
  type SpendyTransaction,
  type TransactionCategory,
  type TransactionSource,
  type TransactionStatus,
  type TransferKind,
} from '../utils/spendy.ts';

const MAX_PORTFOLIO_PAISE = 50_000_000 * 100;
const SAMPLE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_FAILED_LOGINS = 5;
const PRIVACY_POLICY_VERSION = '2026-12';
const ADMIN_EMAIL_ALLOWLIST = new Set(['divyaktank07@gmail.com']);

export function isAdminUser(user: {
  email: string;
  role?: string | null;
  emailVerified: boolean;
  authProvider: string;
}): boolean {
  if (!user.emailVerified) return false;
  if (user.authProvider === 'sample') return false;
  if (user.role === 'admin') return true;
  return (
    user.authProvider === 'google.com' &&
    ADMIN_EMAIL_ALLOWLIST.has(user.email.trim().toLowerCase())
  );
}

export class ResourceNotFoundError extends Error {
  constructor(message = 'Requested resource was not found.') {
    super(message);
    this.name = 'ResourceNotFoundError';
  }
}

export class ConflictError extends Error {
  constructor(message = 'Request conflicts with current resource state.') {
    super(message);
    this.name = 'ConflictError';
  }
}

export class BadRequestError extends Error {
  constructor(message = 'Invalid request payload.') {
    super(message);
    this.name = 'BadRequestError';
  }
}

export class AccountLockedError extends Error {
  retryAfterSeconds: number;
  constructor(retryAfterSeconds: number) {
    super(
      `Account temporarily locked after multiple failed sign-in attempts. Try again in ${Math.max(1, Math.ceil(retryAfterSeconds / 60))} minute(s).`
    );
    this.name = 'AccountLockedError';
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class EmailAlreadyExistsError extends Error {
  constructor(message = 'An account with this email already exists. Try signing in instead.') {
    super(message);
    this.name = 'EmailAlreadyExistsError';
  }
}

export class InvalidCredentialsError extends Error {
  constructor(message = 'Incorrect email or password. Double-check your details and try again.') {
    super(message);
    this.name = 'InvalidCredentialsError';
  }
}

export interface SpendyAccountDto {
  id: string;
  institutionName: string;
  accountType: string;
  upiHandle: string;
  maskedNumber: string;
  aaStatus: string;
  isPrimary: boolean;
}

export interface SpendyNotificationDto {
  id: string;
  title: string;
  message: string;
  severity: string;
  isRead: boolean;
  createdAt: string;
}

export interface SpendyAuditLogDto {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: string;
  createdAt: string;
}

export interface SpendyConsentDto {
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

export interface SpendyImportBatchDto {
  id: string;
  source: string;
  fileName: string;
  rowCount: number;
  insertedCount: number;
  skippedDuplicates: number;
  createdAt: string;
}

export interface SpendyWorkspaceDto {
  user: {
    id: number;
    uid: string;
    email: string;
    emailVerified: boolean;
    role: 'admin' | 'user';
    isAdmin: boolean;
  };
  profile: SpendyProfile;
  accounts: SpendyAccountDto[];
  transactions: SpendyTransaction[];
  totalTransactionsCount: number;
  transactionsHasMore: boolean;
  budgets: SpendyCategoryBudget[];
  investments: SpendyInvestment[];
  goals: SpendyGoal[];
  recurringItems: SpendyRecurringItem[];
  notifications: SpendyNotificationDto[];
}

function toExactInr(
  numericVal: string | number | null | undefined,
  paiseVal?: number | string | null
): number {
  const p = Number(paiseVal ?? 0);
  if (Number.isFinite(p) && p > 0) {
    return fromPaise(p);
  }
  const num = Number(numericVal ?? 0);
  return Number.isFinite(num) ? roundInr(num) : 0;
}

function toNumericSql(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toFixed(2);
}

function escapeLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function parseNumericId(rawId: string): number {
  if (!/^\d+$/.test(rawId.trim())) {
    throw new ResourceNotFoundError('Invalid identifier.');
  }
  const n = Number(rawId);
  if (!Number.isSafeInteger(n) || n <= 0) {
    throw new ResourceNotFoundError('Invalid identifier.');
  }
  return n;
}

function getPgErrorCode(error: unknown): { code?: string; constraint?: string } {
  if (typeof error !== 'object' || error === null) return {};
  const direct = error as { code?: unknown; constraint?: unknown; cause?: unknown };
  if (typeof direct.code === 'string') {
    return {
      code: direct.code,
      constraint: typeof direct.constraint === 'string' ? direct.constraint : undefined,
    };
  }
  if (typeof direct.cause === 'object' && direct.cause !== null) {
    const cause = direct.cause as { code?: unknown; constraint?: unknown };
    return {
      code: typeof cause.code === 'string' ? cause.code : undefined,
      constraint: typeof cause.constraint === 'string' ? cause.constraint : undefined,
    };
  }
  return {};
}

function logStructuredError(component: string, context: string, error: unknown): void {
  const pg = getPgErrorCode(error);
  console.error(
    JSON.stringify({
      severity: 'ERROR',
      component,
      context,
      code: pg.code ?? 'UNKNOWN',
      constraint: pg.constraint ?? null,
    })
  );
}

function throwSanitizedDbError(context: string, error: unknown): never {
  if (
    error instanceof ResourceNotFoundError ||
    error instanceof ConflictError ||
    error instanceof BadRequestError ||
    error instanceof AccountLockedError ||
    error instanceof EmailAlreadyExistsError ||
    error instanceof InvalidCredentialsError
  ) {
    throw error;
  }
  logStructuredError('postgres_repository', context, error);
  throw new Error('Database operation failed. Please try again later.', { cause: error });
}

function mapTransactionRow(t: typeof transactions.$inferSelect): SpendyTransaction {
  const amountInr = toExactInr(t.amountInr, t.amountPaise);
  return {
    id: String(t.id),
    accountId: t.accountId ? String(t.accountId) : null,
    title: t.title,
    amountInr,
    amountPaise: t.amountPaise > 0 ? t.amountPaise : toPaise(amountInr),
    type: t.type === 'income' ? 'income' : 'expense',
    category: t.category as TransactionCategory,
    upiHandle: t.upiHandle,
    rail: t.rail as PaymentRail,
    txDate: t.txDate,
    utr: t.utr ?? null,
    idempotencyKey: t.idempotencyKey ?? null,
    status: (t.status as TransactionStatus) || 'settled',
    transferKind: (t.transferKind as TransferKind) || 'merchant',
    source: (t.source as TransactionSource) || 'manual',
    note: t.note ?? '',
  };
}

export async function recordAuditLog(params: {
  userId: number;
  action: string;
  entityType: string;
  entityId?: string | number;
  metadata?: string;
}): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      userId: params.userId,
      action: params.action,
      entityType: params.entityType,
      entityId: String(params.entityId ?? ''),
      metadata: (params.metadata ?? '').slice(0, 160),
    });
  } catch (error) {
    logStructuredError('audit_log', params.action, error);
  }
}

export async function findDbUserByUid(uid: string) {
  try {
    const [row] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return row ?? null;
  } catch (error) {
    throwSanitizedDbError('findDbUserByUid', error);
  }
}

const ONLINE_TTL_MS = 2 * 60 * 1000;

export async function recordAuthEvent(params: {
  userId: number | null;
  eventType: 'login' | 'logout' | 'register' | 'sample_start' | 'account_deleted';
  authProvider: string;
  isSample?: boolean;
}): Promise<{ id: number; createdAt: string }> {
  const [row] = await db
    .insert(authEvents)
    .values({
      userId: params.userId,
      eventType: params.eventType,
      authProvider: params.authProvider,
      isSample: Boolean(params.isSample),
    })
    .returning({ id: authEvents.id, createdAt: authEvents.createdAt });
  return { id: row.id, createdAt: row.createdAt.toISOString() };
}

export async function touchUserPresence(
  userId: number,
  online: boolean
): Promise<{
  changed: boolean;
  isOnline: boolean;
  isSample: boolean;
  authProvider: string;
} | null> {
  try {
    const [existing] = await db
      .select({
        isOnline: users.isOnline,
        lastSeenAt: users.lastSeenAt,
        isSample: users.isSample,
        authProvider: users.authProvider,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!existing) return null;

    const now = new Date();
    const wasEffectivelyOnline =
      existing.isOnline &&
      existing.lastSeenAt !== null &&
      now.getTime() - existing.lastSeenAt.getTime() <= ONLINE_TTL_MS;

    await db
      .update(users)
      .set({
        isOnline: online,
        lastSeenAt: online ? now : existing.lastSeenAt ?? now,
        updatedAt: now,
      })
      .where(eq(users.id, userId));

    return {
      changed: wasEffectivelyOnline !== online,
      isOnline: online,
      isSample: existing.isSample || existing.authProvider === 'sample',
      authProvider: existing.authProvider,
    };
  } catch (error) {
    throwSanitizedDbError('touchUserPresence', error);
  }
}

export async function invalidateUserSessions(userId: number): Promise<{
  isSample: boolean;
  authProvider: string;
  loggedOutAt: string;
} | null> {
  try {
    const now = new Date();
    const [updated] = await db
      .update(users)
      .set({
        isOnline: false,
        lastLogoutAt: now,
        tokenVersion: sql`${users.tokenVersion} + 1`,
        tokensInvalidatedAt: now,
        updatedAt: now,
      })
      .where(eq(users.id, userId))
      .returning({
        isSample: users.isSample,
        authProvider: users.authProvider,
      });

    if (!updated) return null;

    await recordAuthEvent({
      userId,
      eventType: 'logout',
      authProvider: updated.authProvider,
      isSample: updated.isSample || updated.authProvider === 'sample',
    });

    await recordAuditLog({
      userId,
      action: 'SESSION_LOGOUT_ALL',
      entityType: 'users',
      entityId: userId,
    });

    return {
      isSample: updated.isSample || updated.authProvider === 'sample',
      authProvider: updated.authProvider,
      loggedOutAt: now.toISOString(),
    };
  } catch (error) {
    throwSanitizedDbError('invalidateUserSessions', error);
  }
}

export async function upsertAuthenticatedUser(params: {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName?: string;
  authProvider?: string;
  acceptedTerms?: boolean;
  reason?: 'login' | 'refresh';
}) {
  try {
    const cleanEmail = params.email.trim().toLowerCase();

    // Prevent duplicate rows with different UIDs sharing the same lower(email)
    const [emailOwner] = await db
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${cleanEmail}`)
      .limit(1);

    if (emailOwner && emailOwner.uid !== params.uid) {
      throw new ConflictError(
        'An account with this email already exists using another sign-in method. Sign in with your original method.'
      );
    }

    const isAllowlistedGoogleAdmin =
      params.authProvider === 'google.com' &&
      params.emailVerified &&
      ADMIN_EMAIL_ALLOWLIST.has(cleanEmail);

    const isNewUser = !emailOwner;
    const isRefresh = params.reason === 'refresh';
    const now = new Date();
    const resolvedProvider = params.authProvider || 'firebase';

    const [upsertedUser] = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: cleanEmail,
        emailVerified: params.emailVerified,
        authProvider: resolvedProvider,
        role: isAllowlistedGoogleAdmin ? 'admin' : 'user',
        loginCount: 1,
        isOnline: true,
        lastSeenAt: now,
        lastLoginAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: cleanEmail,
          emailVerified: params.emailVerified,
          role: isAllowlistedGoogleAdmin ? 'admin' : sql`${users.role}`,
          isOnline: true,
          lastSeenAt: now,
          ...(isRefresh
            ? {}
            : {
                loginCount: sql`${users.loginCount} + 1`,
                lastLoginAt: now,
              }),
          updatedAt: now,
        },
      })
      .returning();

    if (!isRefresh) {
      await recordAuthEvent({
        userId: upsertedUser.id,
        eventType: isNewUser ? 'register' : 'login',
        authProvider: upsertedUser.authProvider,
        isSample: upsertedUser.isSample || upsertedUser.authProvider === 'sample',
      });
    }

    const emailPrefix = (cleanEmail.split('@')[0] || 'member')
      .replace(/[^a-zA-Z0-9._-]/g, '')
      .slice(0, 40);
    const defaultName = (params.displayName || emailPrefix || 'Spendy Member')
      .trim()
      .slice(0, 80);
    const defaultUpi = `${emailPrefix || 'member'}@upi`;

    await db.transaction(async (tx) => {
      const existingProfile = await tx
        .select()
        .from(userProfiles)
        .where(eq(userProfiles.userId, upsertedUser.id))
        .limit(1);

      if (existingProfile.length === 0) {
        await tx.insert(userProfiles).values({
          userId: upsertedUser.id,
          displayName: defaultName,
          upiHandle: defaultUpi,
          bankName: 'Primary Bank Savings',
          monthlyIncomeInr: '0.00',
          monthlyBudgetInr: '0.00',
          monthlyInvestGoalInr: '0.00',
          onboardingDone: false,
          acceptedTermsAt: params.acceptedTerms ? new Date() : null,
          privacyPolicyVersion: PRIVACY_POLICY_VERSION,
        });
      } else if (params.acceptedTerms && !existingProfile[0].acceptedTermsAt) {
        await tx
          .update(userProfiles)
          .set({
            acceptedTermsAt: new Date(),
            privacyPolicyVersion: PRIVACY_POLICY_VERSION,
            updatedAt: new Date(),
          })
          .where(eq(userProfiles.userId, upsertedUser.id));
      }

      if (params.acceptedTerms) {
        const existingConsent = await tx
          .select({ id: consents.id })
          .from(consents)
          .where(
            and(
              eq(consents.userId, upsertedUser.id),
              eq(consents.consentType, 'privacy_terms'),
              eq(consents.status, 'active')
            )
          )
          .limit(1);
        if (existingConsent.length === 0) {
          await tx.insert(consents).values({
            userId: upsertedUser.id,
            consentType: 'privacy_terms',
            policyVersion: PRIVACY_POLICY_VERSION,
            purpose: 'Personal expense tracking & financial health analytics',
            status: 'active',
          });
        }
      }

      const existingAccounts = await tx
        .select({ id: accounts.id })
        .from(accounts)
        .where(eq(accounts.userId, upsertedUser.id))
        .limit(1);
      if (existingAccounts.length === 0) {
        await tx.insert(accounts).values({
          userId: upsertedUser.id,
          institutionName: existingProfile[0]?.bankName || 'Primary Bank Savings',
          accountType: 'savings',
          upiHandle: existingProfile[0]?.upiHandle || defaultUpi,
          maskedNumber: '•••• 4821',
          aaStatus: 'pending_consent',
          isPrimary: true,
        });
      }

      const existingCategories = await tx
        .select({ name: categories.name })
        .from(categories)
        .where(eq(categories.userId, upsertedUser.id));
      const existingCatSet = new Set(existingCategories.map((c) => c.name));
      const missingCategories = ALL_CATEGORIES.filter((c) => !existingCatSet.has(c));
      if (missingCategories.length > 0) {
        await tx.insert(categories).values(
          missingCategories.map((name) => ({
            userId: upsertedUser.id,
            name,
            kind:
              name === 'Salary & Income'
                ? 'income'
                : name === 'Investment Transfer'
                  ? 'investment'
                  : 'expense',
            isEssential: ESSENTIAL_CATEGORIES.has(name as ExpenseCategory),
          }))
        );
      }

      const existingBudgets = await tx
        .select({ category: budgets.category })
        .from(budgets)
        .where(eq(budgets.userId, upsertedUser.id));
      const existingBudgetSet = new Set(existingBudgets.map((b) => b.category));
      const missingBudgets = EXPENSE_CATEGORIES.filter((c) => !existingBudgetSet.has(c));
      if (missingBudgets.length > 0) {
        const catRows = await tx
          .select()
          .from(categories)
          .where(eq(categories.userId, upsertedUser.id));
        const catIdByName = new Map(catRows.map((c) => [c.name, c.id]));
        await tx.insert(budgets).values(
          missingBudgets.map((category) => ({
            userId: upsertedUser.id,
            categoryId: catIdByName.get(category) ?? null,
            category,
            limitInr: '0.00',
            limitPaise: 0,
          }))
        );
      }
    });

    return upsertedUser;
  } catch (error) {
    throwSanitizedDbError('upsertAuthenticatedUser', error);
  }
}

export async function getFullWorkspace(
  userId: number,
  uid: string,
  email: string,
  emailVerified: boolean
): Promise<SpendyWorkspaceDto> {
  try {
    const [
      userMetaRows,
      profileRows,
      accountRows,
      txRows,
      txCountRows,
      budgetRows,
      invRows,
      goalRows,
      recRows,
      notifRows,
    ] = await Promise.all([
      db
        .select({
          role: users.role,
          authProvider: users.authProvider,
          emailVerified: users.emailVerified,
        })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1),
      db.select().from(userProfiles).where(eq(userProfiles.userId, userId)).limit(1),
      db
        .select()
        .from(accounts)
        .where(eq(accounts.userId, userId))
        .orderBy(desc(accounts.isPrimary), desc(accounts.id)),
      db
        .select()
        .from(transactions)
        .where(eq(transactions.userId, userId))
        .orderBy(desc(transactions.txDate), desc(transactions.id))
        .limit(250),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(transactions)
        .where(eq(transactions.userId, userId)),
      db.select().from(budgets).where(eq(budgets.userId, userId)),
      db.select().from(investments).where(eq(investments.userId, userId)).orderBy(desc(investments.id)),
      db.select().from(savingsGoals).where(eq(savingsGoals.userId, userId)).orderBy(desc(savingsGoals.id)),
      db
        .select()
        .from(recurringTransactions)
        .where(eq(recurringTransactions.userId, userId))
        .orderBy(recurringTransactions.dueDay),
      db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, userId))
        .orderBy(desc(notifications.createdAt))
        .limit(30),
    ]);

    const p = profileRows[0];
    const profile: SpendyProfile = {
      uid,
      displayName: p?.displayName ?? 'Spendy Member',
      upiHandle: p?.upiHandle ?? 'member@upi',
      bankName: p?.bankName ?? 'Primary Bank Savings',
      monthlyIncomeInr: toExactInr(p?.monthlyIncomeInr),
      monthlyBudgetInr: toExactInr(p?.monthlyBudgetInr),
      monthlyInvestGoalInr: toExactInr(p?.monthlyInvestGoalInr),
      onboardingDone: Boolean(p?.onboardingDone),
    };

    const budgetByCategory = new Map(budgetRows.map((b) => [b.category, b]));
    const normalizedBudgets: SpendyCategoryBudget[] = EXPENSE_CATEGORIES.map((category) => {
      const row = budgetByCategory.get(category);
      return {
        id: row ? String(row.id) : `b-${category.toLowerCase().replace(/[^a-z]/g, '')}`,
        category,
        limitInr: toExactInr(row?.limitInr, row?.limitPaise),
      };
    });

    const totalTransactionsCount = txCountRows[0]?.count ?? txRows.length;
    const userMeta = userMetaRows[0];
    const resolvedIsAdmin = isAdminUser({
      email,
      role: userMeta?.role ?? 'user',
      emailVerified: userMeta?.emailVerified ?? emailVerified,
      authProvider: userMeta?.authProvider ?? 'firebase',
    });

    return {
      user: {
        id: userId,
        uid,
        email,
        emailVerified,
        role: resolvedIsAdmin ? 'admin' : 'user',
        isAdmin: resolvedIsAdmin,
      },
      profile,
      accounts: accountRows.map((a) => ({
        id: String(a.id),
        institutionName: a.institutionName,
        accountType: a.accountType,
        upiHandle: a.upiHandle,
        maskedNumber: a.maskedNumber,
        aaStatus: a.aaStatus,
        isPrimary: a.isPrimary,
      })),
      transactions: txRows.map(mapTransactionRow),
      totalTransactionsCount,
      transactionsHasMore: totalTransactionsCount > txRows.length,
      budgets: normalizedBudgets,
      investments: invRows.map((inv) => ({
        id: String(inv.id),
        name: inv.name,
        assetType: inv.assetType as SpendyInvestment['assetType'],
        monthlySipInr: toExactInr(inv.monthlySipInr, inv.monthlySipPaise),
        investedInr: toExactInr(inv.investedInr, inv.investedPaise),
        currentValueInr: toExactInr(inv.currentValueInr, inv.currentValuePaise),
      })),
      goals: goalRows.map((g) => ({
        id: String(g.id),
        name: g.name,
        targetInr: toExactInr(g.targetInr, g.targetPaise),
        savedInr: toExactInr(g.savedInr, g.savedPaise),
        targetDate: g.targetDate,
        category: g.category as SpendyGoal['category'],
      })),
      recurringItems: recRows.map((r) => ({
        id: String(r.id),
        title: r.title,
        amountInr: toExactInr(r.amountInr, r.amountPaise),
        type: r.type === 'income' ? 'income' : 'expense',
        category: r.category as TransactionCategory,
        rail: r.rail as SpendyRecurringItem['rail'],
        upiHandle: r.upiHandle,
        dueDay: r.dueDay,
        lastLoggedMonth: r.lastLoggedMonth,
      })),
      notifications: notifRows.map((n) => ({
        id: String(n.id),
        title: n.title,
        message: n.message,
        severity: n.severity,
        isRead: n.isRead,
        createdAt: n.createdAt.toISOString(),
      })),
    };
  } catch (error) {
    throwSanitizedDbError('getFullWorkspace', error);
  }
}

export async function saveProfileAndPrimaryAccount(
  userId: number,
  uid: string,
  input: {
    displayName: string;
    upiHandle: string;
    bankName: string;
    monthlyIncomeInr: number;
    monthlyBudgetInr: number;
    monthlyInvestGoalInr: number;
    onboardingDone: boolean;
    acceptedTerms?: boolean;
  }
): Promise<SpendyProfile> {
  try {
    await db.transaction(async (tx) => {
      const updateFields: Record<string, unknown> = {
        displayName: input.displayName,
        upiHandle: input.upiHandle,
        bankName: input.bankName,
        monthlyIncomeInr: toNumericSql(input.monthlyIncomeInr),
        monthlyBudgetInr: toNumericSql(input.monthlyBudgetInr),
        monthlyInvestGoalInr: toNumericSql(input.monthlyInvestGoalInr),
        onboardingDone: input.onboardingDone,
        updatedAt: new Date(),
      };
      if (input.acceptedTerms) {
        updateFields.acceptedTermsAt = new Date();
        updateFields.privacyPolicyVersion = PRIVACY_POLICY_VERSION;
      }

      await tx
        .update(userProfiles)
        .set(updateFields)
        .where(eq(userProfiles.userId, userId));

      await tx
        .update(accounts)
        .set({
          institutionName: input.bankName,
          upiHandle: input.upiHandle,
          updatedAt: new Date(),
        })
        .where(and(eq(accounts.userId, userId), eq(accounts.isPrimary, true)));
    });

    await recordAuditLog({
      userId,
      action: 'PROFILE_UPDATE',
      entityType: 'user_profiles',
      entityId: userId,
    });

    return {
      uid,
      displayName: input.displayName,
      upiHandle: input.upiHandle,
      bankName: input.bankName,
      monthlyIncomeInr: roundInr(input.monthlyIncomeInr),
      monthlyBudgetInr: roundInr(input.monthlyBudgetInr),
      monthlyInvestGoalInr: roundInr(input.monthlyInvestGoalInr),
      onboardingDone: input.onboardingDone,
    };
  } catch (error) {
    throwSanitizedDbError('saveProfileAndPrimaryAccount', error);
  }
}

export async function listAccountsForUser(userId: number): Promise<SpendyAccountDto[]> {
  try {
    const rows = await db
      .select()
      .from(accounts)
      .where(eq(accounts.userId, userId))
      .orderBy(desc(accounts.isPrimary), desc(accounts.id));
    return rows.map((a) => ({
      id: String(a.id),
      institutionName: a.institutionName,
      accountType: a.accountType,
      upiHandle: a.upiHandle,
      maskedNumber: a.maskedNumber,
      aaStatus: a.aaStatus,
      isPrimary: a.isPrimary,
    }));
  } catch (error) {
    throwSanitizedDbError('listAccountsForUser', error);
  }
}

export async function createAccountForUser(
  userId: number,
  input: {
    institutionName: string;
    accountType: string;
    upiHandle: string;
    maskedNumber: string;
    isPrimary: boolean;
  }
): Promise<SpendyAccountDto> {
  try {
    const created = await db.transaction(async (tx) => {
      if (input.isPrimary) {
        await tx
          .update(accounts)
          .set({ isPrimary: false, updatedAt: new Date() })
          .where(eq(accounts.userId, userId));
      }
      const [row] = await tx
        .insert(accounts)
        .values({
          userId,
          institutionName: input.institutionName,
          accountType: input.accountType,
          upiHandle: input.upiHandle,
          maskedNumber: input.maskedNumber,
          aaStatus: 'pending_consent',
          isPrimary: input.isPrimary,
        })
        .returning();
      return row;
    });

    await recordAuditLog({
      userId,
      action: 'ACCOUNT_CREATE',
      entityType: 'accounts',
      entityId: created.id,
      metadata: `type=${created.accountType}`,
    });

    return {
      id: String(created.id),
      institutionName: created.institutionName,
      accountType: created.accountType,
      upiHandle: created.upiHandle,
      maskedNumber: created.maskedNumber,
      aaStatus: created.aaStatus,
      isPrimary: created.isPrimary,
    };
  } catch (error) {
    throwSanitizedDbError('createAccountForUser', error);
  }
}

export async function deleteAccountForUser(userId: number, rawId: string): Promise<void> {
  const id = parseNumericId(rawId);
  try {
    const deleted = await db
      .delete(accounts)
      .where(and(eq(accounts.id, id), eq(accounts.userId, userId)))
      .returning({ id: accounts.id });
    if (deleted.length === 0) {
      throw new ResourceNotFoundError('Account not found.');
    }
    await recordAuditLog({
      userId,
      action: 'ACCOUNT_DELETE',
      entityType: 'accounts',
      entityId: id,
    });
  } catch (error) {
    throwSanitizedDbError('deleteAccountForUser', error);
  }
}

export async function listTransactionsForUser(
  userId: number,
  filters: {
    monthKey?: string;
    kind?: string;
    category?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }
): Promise<{ items: SpendyTransaction[]; total: number }> {
  try {
    const conditions = [eq(transactions.userId, userId)];
    if (filters.monthKey && /^\d{4}-\d{2}$/.test(filters.monthKey)) {
      conditions.push(gte(transactions.txDate, `${filters.monthKey}-01`));
      conditions.push(lte(transactions.txDate, `${filters.monthKey}-31`));
    }
    if (filters.kind === 'income') {
      conditions.push(eq(transactions.type, 'income'));
    } else if (filters.kind === 'investment') {
      conditions.push(eq(transactions.category, 'Investment Transfer'));
    } else if (filters.kind === 'expense') {
      conditions.push(
        and(
          eq(transactions.type, 'expense'),
          sql`${transactions.category} <> 'Investment Transfer'`
        )!
      );
    }
    if (filters.category && filters.category !== 'all') {
      conditions.push(eq(transactions.category, filters.category));
    }
    if (filters.search && filters.search.trim()) {
      const escaped = escapeLikePattern(filters.search.trim().slice(0, 80));
      const pattern = `%${escaped}%`;
      conditions.push(
        or(
          sql`${transactions.title} ILIKE ${pattern} ESCAPE '\\'`,
          sql`${transactions.upiHandle} ILIKE ${pattern} ESCAPE '\\'`,
          sql`COALESCE(${transactions.utr}, '') ILIKE ${pattern} ESCAPE '\\'`,
          sql`${transactions.note} ILIKE ${pattern} ESCAPE '\\'`
        )!
      );
    }

    const whereClause = and(...conditions);
    const safeLimit = Math.min(250, Math.max(1, Math.trunc(filters.limit ?? 100)));
    const safeOffset = Math.min(100_000, Math.max(0, Math.trunc(filters.offset ?? 0)));

    const [rows, countRows] = await Promise.all([
      db
        .select()
        .from(transactions)
        .where(whereClause)
        .orderBy(desc(transactions.txDate), desc(transactions.id))
        .limit(safeLimit)
        .offset(safeOffset),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(transactions)
        .where(whereClause),
    ]);

    return {
      items: rows.map(mapTransactionRow),
      total: countRows[0]?.count ?? 0,
    };
  } catch (error) {
    throwSanitizedDbError('listTransactionsForUser', error);
  }
}

export async function fetchTransactionsBatchForExport(
  userId: number,
  monthKey: string | undefined,
  afterTxDate: string | null,
  afterId: number | null,
  batchSize = 500
): Promise<SpendyTransaction[]> {
  try {
    const conditions = [eq(transactions.userId, userId)];
    if (monthKey && /^\d{4}-\d{2}$/.test(monthKey)) {
      conditions.push(gte(transactions.txDate, `${monthKey}-01`));
      conditions.push(lte(transactions.txDate, `${monthKey}-31`));
    }
    if (afterTxDate && afterId !== null) {
      conditions.push(
        or(
          lt(transactions.txDate, afterTxDate),
          and(eq(transactions.txDate, afterTxDate), lt(transactions.id, afterId))!
        )!
      );
    }

    const rows = await db
      .select()
      .from(transactions)
      .where(and(...conditions))
      .orderBy(desc(transactions.txDate), desc(transactions.id))
      .limit(Math.min(1000, Math.max(50, batchSize)));

    return rows.map(mapTransactionRow);
  } catch (error) {
    throwSanitizedDbError('fetchTransactionsBatchForExport', error);
  }
}

export async function createTransactionForUser(
  userId: number,
  input: {
    title: string;
    amountInr: number;
    type: 'expense' | 'income';
    category: TransactionCategory;
    upiHandle: string;
    rail: PaymentRail;
    txDate: string;
    accountId?: number | null;
    utr?: string | null;
    idempotencyKey?: string | null;
    status?: TransactionStatus;
    transferKind?: TransferKind;
    source?: TransactionSource;
    note?: string;
  }
): Promise<{ transaction: SpendyTransaction; replayed: boolean }> {
  try {
    if (input.idempotencyKey) {
      const [existing] = await db
        .select()
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, userId),
            eq(transactions.idempotencyKey, input.idempotencyKey)
          )
        )
        .limit(1);
      if (existing) {
        return { transaction: mapTransactionRow(existing), replayed: true };
      }
    }

    const [catRow] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(and(eq(categories.userId, userId), eq(categories.name, input.category)))
      .limit(1);

    let resolvedAccountId: number | null = null;
    if (input.accountId) {
      const [acct] = await db
        .select({ id: accounts.id })
        .from(accounts)
        .where(and(eq(accounts.id, input.accountId), eq(accounts.userId, userId)))
        .limit(1);
      if (!acct) {
        throw new BadRequestError('Referenced account does not belong to this user.');
      }
      resolvedAccountId = acct.id;
    }

    const amountPaise = toPaise(input.amountInr);
    const [created] = await db
      .insert(transactions)
      .values({
        userId,
        accountId: resolvedAccountId,
        categoryId: catRow?.id ?? null,
        title: input.title,
        amountInr: toNumericSql(input.amountInr),
        amountPaise,
        type: input.type,
        category: input.category,
        upiHandle: input.upiHandle,
        rail: input.rail,
        txDate: input.txDate,
        utr: input.utr || null,
        idempotencyKey: input.idempotencyKey || null,
        status: input.status || 'settled',
        transferKind: input.transferKind || 'merchant',
        source: input.source || 'manual',
        note: (input.note ?? '').slice(0, 240),
      })
      .returning();

    await recordAuditLog({
      userId,
      action: 'TRANSACTION_CREATE',
      entityType: 'transactions',
      entityId: created.id,
      metadata: `kind=${input.type}`,
    });

    return { transaction: mapTransactionRow(created), replayed: false };
  } catch (error) {
    const pg = getPgErrorCode(error);
    if (pg.code === '23505') {
      if (pg.constraint?.includes('idempotency') && input.idempotencyKey) {
        const [existing] = await db
          .select()
          .from(transactions)
          .where(
            and(
              eq(transactions.userId, userId),
              eq(transactions.idempotencyKey, input.idempotencyKey)
            )
          )
          .limit(1);
        if (existing) {
          return { transaction: mapTransactionRow(existing), replayed: true };
        }
      }
      throw new ConflictError('A transaction with this 12-digit UTR / RRN already exists.');
    }
    throwSanitizedDbError('createTransactionForUser', error);
  }
}

export async function updateTransactionForUser(
  userId: number,
  rawId: string,
  input: {
    title: string;
    amountInr: number;
    type: 'expense' | 'income';
    category: TransactionCategory;
    upiHandle: string;
    rail: PaymentRail;
    txDate: string;
    accountId?: number | null;
    utr?: string | null;
    status?: TransactionStatus;
    transferKind?: TransferKind;
    source?: TransactionSource;
    note?: string;
  }
): Promise<SpendyTransaction> {
  const id = parseNumericId(rawId);
  try {
    const [catRow] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(and(eq(categories.userId, userId), eq(categories.name, input.category)))
      .limit(1);

    let resolvedAccountId: number | null | undefined = undefined;
    if (input.accountId !== undefined) {
      if (input.accountId === null) {
        resolvedAccountId = null;
      } else {
        const [acct] = await db
          .select({ id: accounts.id })
          .from(accounts)
          .where(and(eq(accounts.id, input.accountId), eq(accounts.userId, userId)))
          .limit(1);
        if (!acct) {
          throw new BadRequestError('Referenced account does not belong to this user.');
        }
        resolvedAccountId = acct.id;
      }
    }

    const updateValues: Record<string, unknown> = {
      categoryId: catRow?.id ?? null,
      title: input.title,
      amountInr: toNumericSql(input.amountInr),
      amountPaise: toPaise(input.amountInr),
      type: input.type,
      category: input.category,
      upiHandle: input.upiHandle,
      rail: input.rail,
      txDate: input.txDate,
      utr: input.utr !== undefined ? input.utr || null : undefined,
      status: input.status ?? 'settled',
      transferKind: input.transferKind ?? 'merchant',
      note: input.note !== undefined ? input.note.slice(0, 240) : undefined,
      updatedAt: new Date(),
    };
    if (resolvedAccountId !== undefined) {
      updateValues.accountId = resolvedAccountId;
    }

    const [updated] = await db
      .update(transactions)
      .set(updateValues)
      .where(and(eq(transactions.id, id), eq(transactions.userId, userId)))
      .returning();

    if (!updated) {
      throw new ResourceNotFoundError('Transaction not found.');
    }

    await recordAuditLog({
      userId,
      action: 'TRANSACTION_UPDATE',
      entityType: 'transactions',
      entityId: updated.id,
      metadata: `kind=${input.type}`,
    });

    return mapTransactionRow(updated);
  } catch (error) {
    const pg = getPgErrorCode(error);
    if (pg.code === '23505') {
      throw new ConflictError('Another transaction already uses this 12-digit UTR / RRN.');
    }
    throwSanitizedDbError('updateTransactionForUser', error);
  }
}

export async function deleteTransactionForUser(userId: number, rawId: string): Promise<void> {
  const id = parseNumericId(rawId);
  try {
    const deleted = await db
      .delete(transactions)
      .where(and(eq(transactions.id, id), eq(transactions.userId, userId)))
      .returning({ id: transactions.id });
    if (deleted.length === 0) {
      throw new ResourceNotFoundError('Transaction not found.');
    }
    await recordAuditLog({
      userId,
      action: 'TRANSACTION_DELETE',
      entityType: 'transactions',
      entityId: id,
    });
  } catch (error) {
    throwSanitizedDbError('deleteTransactionForUser', error);
  }
}

export async function updateMonthlyBudgetForUser(
  userId: number,
  monthlyBudgetInr: number
): Promise<{ monthlyBudgetInr: number; monthlyInvestGoalInr: number }> {
  try {
    const [profileRow] = await db
      .select({ monthlyIncomeInr: userProfiles.monthlyIncomeInr })
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId))
      .limit(1);
    const incomePaise = toPaise(profileRow?.monthlyIncomeInr);
    const budgetPaise = toPaise(monthlyBudgetInr);
    const nextInvestGoal = fromPaise(Math.max(0, incomePaise - budgetPaise));

    await db
      .update(userProfiles)
      .set({
        monthlyBudgetInr: toNumericSql(monthlyBudgetInr),
        monthlyInvestGoalInr: toNumericSql(nextInvestGoal),
        updatedAt: new Date(),
      })
      .where(eq(userProfiles.userId, userId));

    await recordAuditLog({
      userId,
      action: 'MONTHLY_BUDGET_UPDATE',
      entityType: 'user_profiles',
      entityId: userId,
    });

    return {
      monthlyBudgetInr: roundInr(monthlyBudgetInr),
      monthlyInvestGoalInr: nextInvestGoal,
    };
  } catch (error) {
    throwSanitizedDbError('updateMonthlyBudgetForUser', error);
  }
}

export async function upsertCategoryBudgetForUser(
  userId: number,
  category: ExpenseCategory,
  limitInr: number
): Promise<SpendyCategoryBudget> {
  try {
    const [catRow] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(and(eq(categories.userId, userId), eq(categories.name, category)))
      .limit(1);

    const limitPaise = toPaise(limitInr);
    const [saved] = await db
      .insert(budgets)
      .values({
        userId,
        categoryId: catRow?.id ?? null,
        category,
        limitInr: toNumericSql(limitInr),
        limitPaise,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [budgets.userId, budgets.category],
        set: {
          limitInr: toNumericSql(limitInr),
          limitPaise,
          updatedAt: new Date(),
        },
      })
      .returning();

    return {
      id: String(saved.id),
      category: saved.category as ExpenseCategory,
      limitInr: toExactInr(saved.limitInr, saved.limitPaise),
    };
  } catch (error) {
    throwSanitizedDbError('upsertCategoryBudgetForUser', error);
  }
}

export async function createGoalForUser(
  userId: number,
  input: Omit<SpendyGoal, 'id'>
): Promise<SpendyGoal> {
  try {
    const [created] = await db
      .insert(savingsGoals)
      .values({
        userId,
        name: input.name,
        targetInr: toNumericSql(input.targetInr),
        targetPaise: toPaise(input.targetInr),
        savedInr: toNumericSql(input.savedInr),
        savedPaise: toPaise(input.savedInr),
        targetDate: input.targetDate,
        category: input.category,
      })
      .returning();
    return {
      id: String(created.id),
      name: created.name,
      targetInr: toExactInr(created.targetInr, created.targetPaise),
      savedInr: toExactInr(created.savedInr, created.savedPaise),
      targetDate: created.targetDate,
      category: created.category as SpendyGoal['category'],
    };
  } catch (error) {
    throwSanitizedDbError('createGoalForUser', error);
  }
}

export async function updateGoalForUser(
  userId: number,
  rawId: string,
  input: Omit<SpendyGoal, 'id'>
): Promise<SpendyGoal> {
  const id = parseNumericId(rawId);
  try {
    const [updated] = await db
      .update(savingsGoals)
      .set({
        name: input.name,
        targetInr: toNumericSql(input.targetInr),
        targetPaise: toPaise(input.targetInr),
        savedInr: toNumericSql(input.savedInr),
        savedPaise: toPaise(input.savedInr),
        targetDate: input.targetDate,
        category: input.category,
        updatedAt: new Date(),
      })
      .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, userId)))
      .returning();
    if (!updated) {
      throw new ResourceNotFoundError('Savings goal not found.');
    }
    return {
      id: String(updated.id),
      name: updated.name,
      targetInr: toExactInr(updated.targetInr, updated.targetPaise),
      savedInr: toExactInr(updated.savedInr, updated.savedPaise),
      targetDate: updated.targetDate,
      category: updated.category as SpendyGoal['category'],
    };
  } catch (error) {
    throwSanitizedDbError('updateGoalForUser', error);
  }
}

export async function contributeGoalForUser(
  userId: number,
  rawId: string,
  addInr: number
): Promise<SpendyGoal> {
  const id = parseNumericId(rawId);
  const addPaise = toPaise(addInr);
  try {
    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(savingsGoals)
        .set({
          savedPaise: sql`LEAST(${MAX_PORTFOLIO_PAISE}::bigint, (CASE WHEN ${savingsGoals.savedPaise} > 0 THEN ${savingsGoals.savedPaise} ELSE ROUND(${savingsGoals.savedInr} * 100)::bigint END) + ${addPaise}::bigint)`,
          savedInr: sql`LEAST(50000000.00::numeric, ${savingsGoals.savedInr} + ${toNumericSql(addInr)}::numeric)`,
          updatedAt: new Date(),
        })
        .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, userId)))
        .returning();
      if (!row) {
        throw new ResourceNotFoundError('Savings goal not found.');
      }
      return row;
    });

    return {
      id: String(updated.id),
      name: updated.name,
      targetInr: toExactInr(updated.targetInr, updated.targetPaise),
      savedInr: toExactInr(updated.savedInr, updated.savedPaise),
      targetDate: updated.targetDate,
      category: updated.category as SpendyGoal['category'],
    };
  } catch (error) {
    throwSanitizedDbError('contributeGoalForUser', error);
  }
}

export async function deleteGoalForUser(userId: number, rawId: string): Promise<void> {
  const id = parseNumericId(rawId);
  try {
    const deleted = await db
      .delete(savingsGoals)
      .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, userId)))
      .returning({ id: savingsGoals.id });
    if (deleted.length === 0) {
      throw new ResourceNotFoundError('Savings goal not found.');
    }
  } catch (error) {
    throwSanitizedDbError('deleteGoalForUser', error);
  }
}

export async function createInvestmentForUser(
  userId: number,
  input: Omit<SpendyInvestment, 'id'>
): Promise<SpendyInvestment> {
  try {
    const [created] = await db
      .insert(investments)
      .values({
        userId,
        name: input.name,
        assetType: input.assetType,
        monthlySipInr: toNumericSql(input.monthlySipInr),
        monthlySipPaise: toPaise(input.monthlySipInr),
        investedInr: toNumericSql(input.investedInr),
        investedPaise: toPaise(input.investedInr),
        currentValueInr: toNumericSql(input.currentValueInr),
        currentValuePaise: toPaise(input.currentValueInr),
      })
      .returning();
    return {
      id: String(created.id),
      name: created.name,
      assetType: created.assetType as SpendyInvestment['assetType'],
      monthlySipInr: toExactInr(created.monthlySipInr, created.monthlySipPaise),
      investedInr: toExactInr(created.investedInr, created.investedPaise),
      currentValueInr: toExactInr(created.currentValueInr, created.currentValuePaise),
    };
  } catch (error) {
    throwSanitizedDbError('createInvestmentForUser', error);
  }
}

export async function updateInvestmentForUser(
  userId: number,
  rawId: string,
  input: Omit<SpendyInvestment, 'id'>
): Promise<SpendyInvestment> {
  const id = parseNumericId(rawId);
  try {
    const [updated] = await db
      .update(investments)
      .set({
        name: input.name,
        assetType: input.assetType,
        monthlySipInr: toNumericSql(input.monthlySipInr),
        monthlySipPaise: toPaise(input.monthlySipInr),
        investedInr: toNumericSql(input.investedInr),
        investedPaise: toPaise(input.investedInr),
        currentValueInr: toNumericSql(input.currentValueInr),
        currentValuePaise: toPaise(input.currentValueInr),
        updatedAt: new Date(),
      })
      .where(and(eq(investments.id, id), eq(investments.userId, userId)))
      .returning();
    if (!updated) {
      throw new ResourceNotFoundError('Investment holding not found.');
    }
    return {
      id: String(updated.id),
      name: updated.name,
      assetType: updated.assetType as SpendyInvestment['assetType'],
      monthlySipInr: toExactInr(updated.monthlySipInr, updated.monthlySipPaise),
      investedInr: toExactInr(updated.investedInr, updated.investedPaise),
      currentValueInr: toExactInr(updated.currentValueInr, updated.currentValuePaise),
    };
  } catch (error) {
    throwSanitizedDbError('updateInvestmentForUser', error);
  }
}

export async function topUpInvestmentForUser(
  userId: number,
  rawId: string,
  amountInr: number,
  txDate: string,
  rail: PaymentRail = 'GPay UPI'
): Promise<{ investment: SpendyInvestment; transaction: SpendyTransaction }> {
  const id = parseNumericId(rawId);
  const addPaise = Math.max(100 * 100, toPaise(amountInr));
  const safeAddInr = fromPaise(addPaise);
  try {
    const result = await db.transaction(async (tx) => {
      const [updatedInv] = await tx
        .update(investments)
        .set({
          investedPaise: sql`LEAST(${MAX_PORTFOLIO_PAISE}::bigint, (CASE WHEN ${investments.investedPaise} > 0 THEN ${investments.investedPaise} ELSE ROUND(${investments.investedInr} * 100)::bigint END) + ${addPaise}::bigint)`,
          investedInr: sql`LEAST(50000000.00::numeric, ${investments.investedInr} + ${toNumericSql(safeAddInr)}::numeric)`,
          currentValuePaise: sql`LEAST(${MAX_PORTFOLIO_PAISE}::bigint, (CASE WHEN ${investments.currentValuePaise} > 0 THEN ${investments.currentValuePaise} ELSE ROUND(${investments.currentValueInr} * 100)::bigint END) + ${addPaise}::bigint)`,
          currentValueInr: sql`LEAST(50000000.00::numeric, ${investments.currentValueInr} + ${toNumericSql(safeAddInr)}::numeric)`,
          updatedAt: new Date(),
        })
        .where(and(eq(investments.id, id), eq(investments.userId, userId)))
        .returning();

      if (!updatedInv) {
        throw new ResourceNotFoundError('Investment holding not found.');
      }

      const [profileRow] = await tx
        .select({ upiHandle: userProfiles.upiHandle })
        .from(userProfiles)
        .where(eq(userProfiles.userId, userId))
        .limit(1);

      const [catRow] = await tx
        .select({ id: categories.id })
        .from(categories)
        .where(and(eq(categories.userId, userId), eq(categories.name, 'Investment Transfer')))
        .limit(1);

      const [createdTx] = await tx
        .insert(transactions)
        .values({
          userId,
          categoryId: catRow?.id ?? null,
          title: `Invested in ${updatedInv.name}`.slice(0, 80),
          amountInr: toNumericSql(safeAddInr),
          amountPaise: addPaise,
          type: 'expense',
          category: 'Investment Transfer',
          upiHandle: profileRow?.upiHandle ?? 'member@upi',
          rail,
          txDate,
          status: 'settled',
          transferKind: 'merchant',
          source: 'investment_topup',
        })
        .returning();

      return { updatedInv, createdTx };
    });

    await recordAuditLog({
      userId,
      action: 'INVESTMENT_TOP_UP',
      entityType: 'investments',
      entityId: id,
    });

    return {
      investment: {
        id: String(result.updatedInv.id),
        name: result.updatedInv.name,
        assetType: result.updatedInv.assetType as SpendyInvestment['assetType'],
        monthlySipInr: toExactInr(result.updatedInv.monthlySipInr, result.updatedInv.monthlySipPaise),
        investedInr: toExactInr(result.updatedInv.investedInr, result.updatedInv.investedPaise),
        currentValueInr: toExactInr(
          result.updatedInv.currentValueInr,
          result.updatedInv.currentValuePaise
        ),
      },
      transaction: mapTransactionRow(result.createdTx),
    };
  } catch (error) {
    throwSanitizedDbError('topUpInvestmentForUser', error);
  }
}

export async function deleteInvestmentForUser(userId: number, rawId: string): Promise<void> {
  const id = parseNumericId(rawId);
  try {
    const deleted = await db
      .delete(investments)
      .where(and(eq(investments.id, id), eq(investments.userId, userId)))
      .returning({ id: investments.id });
    if (deleted.length === 0) {
      throw new ResourceNotFoundError('Investment holding not found.');
    }
  } catch (error) {
    throwSanitizedDbError('deleteInvestmentForUser', error);
  }
}

export async function createRecurringForUser(
  userId: number,
  input: Omit<SpendyRecurringItem, 'id'>
): Promise<SpendyRecurringItem> {
  try {
    const [created] = await db
      .insert(recurringTransactions)
      .values({
        userId,
        title: input.title,
        amountInr: toNumericSql(input.amountInr),
        amountPaise: toPaise(input.amountInr),
        type: input.type,
        category: input.category,
        rail: input.rail,
        upiHandle: input.upiHandle,
        dueDay: input.dueDay,
        lastLoggedMonth: input.lastLoggedMonth,
      })
      .returning();
    return {
      id: String(created.id),
      title: created.title,
      amountInr: toExactInr(created.amountInr, created.amountPaise),
      type: created.type === 'income' ? 'income' : 'expense',
      category: created.category as TransactionCategory,
      rail: created.rail as SpendyRecurringItem['rail'],
      upiHandle: created.upiHandle,
      dueDay: created.dueDay,
      lastLoggedMonth: created.lastLoggedMonth,
    };
  } catch (error) {
    throwSanitizedDbError('createRecurringForUser', error);
  }
}

export async function logRecurringForUser(
  userId: number,
  rawId: string,
  monthKey: string,
  txDate: string,
  railOverride?: PaymentRail
): Promise<{ recurringItem: SpendyRecurringItem; transaction: SpendyTransaction }> {
  const id = parseNumericId(rawId);
  try {
    const result = await db.transaction(async (tx) => {
      // Atomic conditional update prevents double-logging race conditions
      const [updatedRec] = await tx
        .update(recurringTransactions)
        .set({ lastLoggedMonth: monthKey, updatedAt: new Date() })
        .where(
          and(
            eq(recurringTransactions.id, id),
            eq(recurringTransactions.userId, userId),
            ne(recurringTransactions.lastLoggedMonth, monthKey)
          )
        )
        .returning();

      if (!updatedRec) {
        const [exists] = await tx
          .select({ id: recurringTransactions.id })
          .from(recurringTransactions)
          .where(and(eq(recurringTransactions.id, id), eq(recurringTransactions.userId, userId)))
          .limit(1);
        if (!exists) {
          throw new ResourceNotFoundError('Recurring item not found.');
        }
        throw new ConflictError('Recurring item already logged for this month.');
      }

      const [catRow] = await tx
        .select({ id: categories.id })
        .from(categories)
        .where(and(eq(categories.userId, userId), eq(categories.name, updatedRec.category)))
        .limit(1);

      const amountPaise =
        updatedRec.amountPaise > 0 ? updatedRec.amountPaise : toPaise(updatedRec.amountInr);

      const [createdTx] = await tx
        .insert(transactions)
        .values({
          userId,
          categoryId: catRow?.id ?? null,
          title: updatedRec.title,
          amountInr: updatedRec.amountInr,
          amountPaise,
          type: updatedRec.type,
          category: updatedRec.category,
          upiHandle: updatedRec.upiHandle,
          rail: railOverride ?? updatedRec.rail,
          txDate,
          status: 'settled',
          transferKind: 'merchant',
          source: 'recurring',
        })
        .returning();

      return { createdTx, updatedRec };
    });

    return {
      recurringItem: {
        id: String(result.updatedRec.id),
        title: result.updatedRec.title,
        amountInr: toExactInr(result.updatedRec.amountInr, result.updatedRec.amountPaise),
        type: result.updatedRec.type === 'income' ? 'income' : 'expense',
        category: result.updatedRec.category as TransactionCategory,
        rail: result.updatedRec.rail as SpendyRecurringItem['rail'],
        upiHandle: result.updatedRec.upiHandle,
        dueDay: result.updatedRec.dueDay,
        lastLoggedMonth: result.updatedRec.lastLoggedMonth,
      },
      transaction: mapTransactionRow(result.createdTx),
    };
  } catch (error) {
    throwSanitizedDbError('logRecurringForUser', error);
  }
}

export async function deleteRecurringForUser(userId: number, rawId: string): Promise<void> {
  const id = parseNumericId(rawId);
  try {
    const deleted = await db
      .delete(recurringTransactions)
      .where(and(eq(recurringTransactions.id, id), eq(recurringTransactions.userId, userId)))
      .returning({ id: recurringTransactions.id });
    if (deleted.length === 0) {
      throw new ResourceNotFoundError('Recurring item not found.');
    }
  } catch (error) {
    throwSanitizedDbError('deleteRecurringForUser', error);
  }
}

/**
 * Pure read-only SQL-aggregated analytics (never truncates at 250 rows, never writes on GET).
 */
export async function computeAnalyticsFromSql(
  userId: number,
  uid: string,
  monthKey?: string
): Promise<SpendySummary> {
  try {
    const ctx = getMonthContextForKey(monthKey ?? '');
    const activeMonthKey = ctx.monthKey;
    const prevMonthKey = shiftMonthKey(activeMonthKey, -1);
    const trailing = getTrailingMonths(activeMonthKey, 3);
    const halfYear = getHalfYearWindow(activeMonthKey);

    const allMonths = Array.from(
      new Set([activeMonthKey, prevMonthKey, ...trailing.map((m) => m.monthKey), ...halfYear.slice(0, 4).map((m) => m.monthKey)])
    ).sort();
    const minDate = `${allMonths[0]}-01`;
    const maxDate = `${allMonths[allMonths.length - 1]}-31`;

    const [profileRows, budgetRows, invRows, goalRows, recRows, aggRows] = await Promise.all([
      db.select().from(userProfiles).where(eq(userProfiles.userId, userId)).limit(1),
      db.select().from(budgets).where(eq(budgets.userId, userId)),
      db.select().from(investments).where(eq(investments.userId, userId)),
      db.select().from(savingsGoals).where(eq(savingsGoals.userId, userId)),
      db.select().from(recurringTransactions).where(eq(recurringTransactions.userId, userId)),
      db
        .select({
          monthKey: sql<string>`substring(${transactions.txDate} from 1 for 7)`,
          type: transactions.type,
          category: transactions.category,
          status: transactions.status,
          transferKind: transactions.transferKind,
          totalPaise: sql<string>`SUM(CASE WHEN ${transactions.amountPaise} > 0 THEN ${transactions.amountPaise} ELSE ROUND(${transactions.amountInr} * 100)::bigint END)::text`,
        })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, userId),
            gte(transactions.txDate, minDate),
            lte(transactions.txDate, maxDate)
          )
        )
        .groupBy(
          sql`substring(${transactions.txDate} from 1 for 7)`,
          transactions.type,
          transactions.category,
          transactions.status,
          transactions.transferKind
        ),
    ]);

    const p = profileRows[0];
    const profile: SpendyProfile = {
      uid,
      displayName: p?.displayName ?? 'Spendy Member',
      upiHandle: p?.upiHandle ?? 'member@upi',
      bankName: p?.bankName ?? 'Primary Bank Savings',
      monthlyIncomeInr: toExactInr(p?.monthlyIncomeInr),
      monthlyBudgetInr: toExactInr(p?.monthlyBudgetInr),
      monthlyInvestGoalInr: toExactInr(p?.monthlyInvestGoalInr),
      onboardingDone: Boolean(p?.onboardingDone),
    };

    const budgetByCategory = new Map(budgetRows.map((b) => [b.category, b]));
    const normalizedBudgets: SpendyCategoryBudget[] = EXPENSE_CATEGORIES.map((category) => {
      const row = budgetByCategory.get(category);
      return {
        id: row ? String(row.id) : `b-${category.toLowerCase().replace(/[^a-z]/g, '')}`,
        category,
        limitInr: toExactInr(row?.limitInr, row?.limitPaise),
      };
    });

    const mappedInvestments: SpendyInvestment[] = invRows.map((inv) => ({
      id: String(inv.id),
      name: inv.name,
      assetType: inv.assetType as SpendyInvestment['assetType'],
      monthlySipInr: toExactInr(inv.monthlySipInr, inv.monthlySipPaise),
      investedInr: toExactInr(inv.investedInr, inv.investedPaise),
      currentValueInr: toExactInr(inv.currentValueInr, inv.currentValuePaise),
    }));

    const mappedGoals: SpendyGoal[] = goalRows.map((g) => ({
      id: String(g.id),
      name: g.name,
      targetInr: toExactInr(g.targetInr, g.targetPaise),
      savedInr: toExactInr(g.savedInr, g.savedPaise),
      targetDate: g.targetDate,
      category: g.category as SpendyGoal['category'],
    }));

    const mappedRecurring: SpendyRecurringItem[] = recRows.map((r) => ({
      id: String(r.id),
      title: r.title,
      amountInr: toExactInr(r.amountInr, r.amountPaise),
      type: r.type === 'income' ? 'income' : 'expense',
      category: r.category as TransactionCategory,
      rail: r.rail as SpendyRecurringItem['rail'],
      upiHandle: r.upiHandle,
      dueDay: r.dueDay,
      lastLoggedMonth: r.lastLoggedMonth,
    }));

    // Expand grouped SQL sums into synthetic ledger rows for exact domain calculation (no 250-row cap)
    const syntheticTxs: SpendyTransaction[] = aggRows.map((row, idx) => {
      const paise = Number(row.totalPaise ?? 0);
      return {
        id: `agg-${idx}`,
        title: 'Aggregate',
        amountInr: fromPaise(paise),
        amountPaise: paise,
        type: row.type === 'income' ? 'income' : 'expense',
        category: row.category as TransactionCategory,
        upiHandle: 'upi@bank',
        rail: 'GPay UPI',
        txDate: `${row.monthKey}-01`,
        status: (row.status as TransactionStatus) || 'settled',
        transferKind: (row.transferKind as TransferKind) || 'merchant',
      };
    });

    return calculateSpendySummary(
      profile,
      syntheticTxs,
      normalizedBudgets,
      mappedInvestments,
      ctx.daysLeftInMonth,
      activeMonthKey,
      {
        isCurrentMonth: ctx.isCurrentMonth,
        goals: mappedGoals,
        recurringItems: mappedRecurring,
      }
    );
  } catch (error) {
    throwSanitizedDbError('computeAnalyticsFromSql', error);
  }
}

export async function markNotificationReadForUser(
  userId: number,
  rawId: string
): Promise<void> {
  const id = parseNumericId(rawId);
  try {
    const [updated] = await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, id), eq(notifications.userId, userId)))
      .returning({ id: notifications.id });
    if (!updated) {
      throw new ResourceNotFoundError('Notification not found.');
    }
  } catch (error) {
    throwSanitizedDbError('markNotificationReadForUser', error);
  }
}

export async function listAuditLogsForUser(userId: number): Promise<SpendyAuditLogDto[]> {
  try {
    const rows = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.userId, userId))
      .orderBy(desc(auditLogs.createdAt))
      .limit(40);
    return rows.map((r) => ({
      id: String(r.id),
      action: r.action,
      entityType: r.entityType,
      entityId: r.entityId,
      metadata: r.metadata,
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (error) {
    throwSanitizedDbError('listAuditLogsForUser', error);
  }
}

// DPDP Act 2023 Consent Management
export async function listConsentsForUser(userId: number): Promise<SpendyConsentDto[]> {
  try {
    const rows = await db
      .select()
      .from(consents)
      .where(eq(consents.userId, userId))
      .orderBy(desc(consents.createdAt))
      .limit(50);
    return rows.map((c) => ({
      id: String(c.id),
      consentType: c.consentType,
      policyVersion: c.policyVersion,
      purpose: c.purpose,
      status: c.status,
      fiTypes: c.fiTypes,
      expiresAt: c.expiresAt ? c.expiresAt.toISOString() : null,
      revokedAt: c.revokedAt ? c.revokedAt.toISOString() : null,
      createdAt: c.createdAt.toISOString(),
    }));
  } catch (error) {
    throwSanitizedDbError('listConsentsForUser', error);
  }
}

export async function recordConsentForUser(
  userId: number,
  input: {
    consentType: 'privacy_terms' | 'aa_fi_data';
    policyVersion: string;
    purpose: string;
    fiTypes: string;
  }
): Promise<SpendyConsentDto> {
  try {
    const [created] = await db
      .insert(consents)
      .values({
        userId,
        consentType: input.consentType,
        policyVersion: input.policyVersion,
        purpose: input.purpose,
        status: input.consentType === 'aa_fi_data' ? 'pending' : 'active',
        fiTypes: input.fiTypes,
      })
      .returning();

    await recordAuditLog({
      userId,
      action: 'CONSENT_RECORD',
      entityType: 'consents',
      entityId: created.id,
      metadata: `type=${created.consentType}`,
    });

    return {
      id: String(created.id),
      consentType: created.consentType,
      policyVersion: created.policyVersion,
      purpose: created.purpose,
      status: created.status,
      fiTypes: created.fiTypes,
      expiresAt: created.expiresAt ? created.expiresAt.toISOString() : null,
      revokedAt: created.revokedAt ? created.revokedAt.toISOString() : null,
      createdAt: created.createdAt.toISOString(),
    };
  } catch (error) {
    throwSanitizedDbError('recordConsentForUser', error);
  }
}

export async function revokeConsentForUser(userId: number, rawId: string): Promise<SpendyConsentDto> {
  const id = parseNumericId(rawId);
  try {
    const [updated] = await db
      .update(consents)
      .set({
        status: 'revoked',
        revokedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(consents.id, id), eq(consents.userId, userId)))
      .returning();
    if (!updated) {
      throw new ResourceNotFoundError('Consent record not found.');
    }
    await recordAuditLog({
      userId,
      action: 'CONSENT_REVOKE',
      entityType: 'consents',
      entityId: updated.id,
      metadata: `type=${updated.consentType}`,
    });
    return {
      id: String(updated.id),
      consentType: updated.consentType,
      policyVersion: updated.policyVersion,
      purpose: updated.purpose,
      status: updated.status,
      fiTypes: updated.fiTypes,
      expiresAt: updated.expiresAt ? updated.expiresAt.toISOString() : null,
      revokedAt: updated.revokedAt ? updated.revokedAt.toISOString() : null,
      createdAt: updated.createdAt.toISOString(),
    };
  } catch (error) {
    throwSanitizedDbError('revokeConsentForUser', error);
  }
}

// DPDP Act 2023 Full Portability Export
export async function exportAllUserData(userId: number) {
  try {
    const [
      [userRow],
      [profileRow],
      accountRows,
      txRows,
      budgetRows,
      goalRows,
      invRows,
      recRows,
      notifRows,
      insightRows,
      auditRows,
      consentRows,
      batchRows,
    ] = await Promise.all([
      db
        .select({
          id: users.id,
          uid: users.uid,
          email: users.email,
          emailVerified: users.emailVerified,
          authProvider: users.authProvider,
          createdAt: users.createdAt,
          lastLoginAt: users.lastLoginAt,
        })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1),
      db.select().from(userProfiles).where(eq(userProfiles.userId, userId)).limit(1),
      db.select().from(accounts).where(eq(accounts.userId, userId)),
      db
        .select()
        .from(transactions)
        .where(eq(transactions.userId, userId))
        .orderBy(desc(transactions.txDate), desc(transactions.id)),
      db.select().from(budgets).where(eq(budgets.userId, userId)),
      db.select().from(savingsGoals).where(eq(savingsGoals.userId, userId)),
      db.select().from(investments).where(eq(investments.userId, userId)),
      db.select().from(recurringTransactions).where(eq(recurringTransactions.userId, userId)),
      db.select().from(notifications).where(eq(notifications.userId, userId)),
      db.select().from(financialInsights).where(eq(financialInsights.userId, userId)),
      db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.userId, userId))
        .orderBy(desc(auditLogs.createdAt)),
      db.select().from(consents).where(eq(consents.userId, userId)),
      db.select().from(importBatches).where(eq(importBatches.userId, userId)),
    ]);

    await recordAuditLog({
      userId,
      action: 'DPDP_EXPORT_JSON',
      entityType: 'users',
      entityId: userId,
    });

    return {
      exportedAt: new Date().toISOString(),
      schemaVersion: '1.0',
      policyVersion: PRIVACY_POLICY_VERSION,
      user: userRow ?? null,
      profile: profileRow ?? null,
      accounts: accountRows,
      transactions: txRows.map(mapTransactionRow),
      budgets: budgetRows.map((b) => ({
        id: String(b.id),
        category: b.category,
        limitInr: toExactInr(b.limitInr, b.limitPaise),
      })),
      savingsGoals: goalRows.map((g) => ({
        id: String(g.id),
        name: g.name,
        targetInr: toExactInr(g.targetInr, g.targetPaise),
        savedInr: toExactInr(g.savedInr, g.savedPaise),
        targetDate: g.targetDate,
        category: g.category,
      })),
      investments: invRows.map((inv) => ({
        id: String(inv.id),
        name: inv.name,
        assetType: inv.assetType,
        monthlySipInr: toExactInr(inv.monthlySipInr, inv.monthlySipPaise),
        investedInr: toExactInr(inv.investedInr, inv.investedPaise),
        currentValueInr: toExactInr(inv.currentValueInr, inv.currentValuePaise),
      })),
      recurringTransactions: recRows.map((r) => ({
        id: String(r.id),
        title: r.title,
        amountInr: toExactInr(r.amountInr, r.amountPaise),
        type: r.type,
        category: r.category,
        rail: r.rail,
        upiHandle: r.upiHandle,
        dueDay: r.dueDay,
        lastLoggedMonth: r.lastLoggedMonth,
      })),
      notifications: notifRows,
      financialInsights: insightRows,
      auditLogs: auditRows,
      consents: consentRows,
      importBatches: batchRows,
    };
  } catch (error) {
    throwSanitizedDbError('exportAllUserData', error);
  }
}

// DPDP Act 2023 Permanent Erasure (cascades all user financial tables + records non-PII receipt)
export async function deleteUserAccountAndData(
  userId: number,
  uid: string,
  reason = 'user_requested_erasure'
): Promise<{ receiptId: number; deletedAt: string }> {
  try {
    const subjectHash = crypto.createHash('sha256').update(uid).digest('hex');
    const receipt = await db.transaction(async (tx) => {
      const [deleted] = await tx
        .delete(users)
        .where(eq(users.id, userId))
        .returning({
          id: users.id,
          authProvider: users.authProvider,
          isSample: users.isSample,
        });
      if (!deleted) {
        throw new ResourceNotFoundError('User account not found.');
      }
      await tx.insert(authEvents).values({
        userId: null,
        eventType: 'account_deleted',
        authProvider: deleted.authProvider,
        isSample: deleted.isSample || deleted.authProvider === 'sample',
      });
      const [rec] = await tx
        .insert(deletionReceipts)
        .values({
          subjectHash,
          reason: reason.slice(0, 120),
          deletedTablesCount: 14,
        })
        .returning();
      return rec;
    });
    return {
      receiptId: receipt.id,
      deletedAt: receipt.deletedAt.toISOString(),
    };
  } catch (error) {
    throwSanitizedDbError('deleteUserAccountAndData', error);
  }
}

// Statement Import & Deduplication
export async function findExistingTransactionKeysForUser(
  userId: number,
  utrs: string[],
  externalIds: string[]
): Promise<{ existingUtrs: Set<string>; existingExternalIds: Set<string> }> {
  try {
    const existingUtrs = new Set<string>();
    const existingExternalIds = new Set<string>();

    if (utrs.length > 0) {
      const rows = await db
        .select({ utr: transactions.utr })
        .from(transactions)
        .where(and(eq(transactions.userId, userId), inArray(transactions.utr, utrs.slice(0, 5000))));
      for (const r of rows) {
        if (r.utr) existingUtrs.add(r.utr);
      }
    }

    if (externalIds.length > 0) {
      const rows = await db
        .select({ externalTxnId: transactions.externalTxnId })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, userId),
            inArray(transactions.externalTxnId, externalIds.slice(0, 5000))
          )
        );
      for (const r of rows) {
        if (r.externalTxnId) existingExternalIds.add(r.externalTxnId);
      }
    }

    return { existingUtrs, existingExternalIds };
  } catch (error) {
    throwSanitizedDbError('findExistingTransactionKeysForUser', error);
  }
}

export async function commitStatementImportForUser(
  userId: number,
  params: {
    fileName: string;
    source: 'csv_import' | 'pdf_import';
    accountId?: number | null;
    rows: {
      txDate: string;
      title: string;
      amountInr: number;
      type: 'expense' | 'income';
      category: TransactionCategory;
      upiHandle: string;
      rail: PaymentRail;
      utr?: string | null;
      status: TransactionStatus;
      transferKind: TransferKind;
      externalTxnId?: string;
      note?: string;
    }[];
  }
): Promise<{ batch: SpendyImportBatchDto; insertedCount: number; skippedDuplicates: number }> {
  try {
    if (params.accountId) {
      const [acct] = await db
        .select({ id: accounts.id })
        .from(accounts)
        .where(and(eq(accounts.id, params.accountId), eq(accounts.userId, userId)))
        .limit(1);
      if (!acct) {
        throw new BadRequestError('Selected account does not belong to this user.');
      }
    }

    const utrs = params.rows.map((r) => r.utr).filter((v): v is string => Boolean(v));
    const extIds = params.rows
      .map((r) => r.externalTxnId)
      .filter((v): v is string => Boolean(v));
    const { existingUtrs, existingExternalIds } = await findExistingTransactionKeysForUser(
      userId,
      utrs,
      extIds
    );

    const seenUtrs = new Set(existingUtrs);
    const seenExt = new Set(existingExternalIds);
    const toInsert: typeof params.rows = [];
    let skippedDuplicates = 0;

    for (const row of params.rows) {
      if (row.utr && seenUtrs.has(row.utr)) {
        skippedDuplicates += 1;
        continue;
      }
      if (row.externalTxnId && seenExt.has(row.externalTxnId)) {
        skippedDuplicates += 1;
        continue;
      }
      if (row.utr) seenUtrs.add(row.utr);
      if (row.externalTxnId) seenExt.add(row.externalTxnId);
      toInsert.push(row);
    }

    const result = await db.transaction(async (tx) => {
      const catRows = await tx
        .select({ id: categories.id, name: categories.name })
        .from(categories)
        .where(eq(categories.userId, userId));
      const catIdMap = new Map(catRows.map((c) => [c.name, c.id]));

      const [batchRow] = await tx
        .insert(importBatches)
        .values({
          userId,
          source: params.source,
          fileName: params.fileName.slice(0, 120),
          rowCount: params.rows.length,
          insertedCount: toInsert.length,
          skippedDuplicates,
        })
        .returning();

      if (toInsert.length > 0) {
        const chunkSize = 250;
        for (let i = 0; i < toInsert.length; i += chunkSize) {
          const slice = toInsert.slice(i, i + chunkSize);
          await tx
            .insert(transactions)
            .values(
              slice.map((row) => ({
                userId,
                accountId: params.accountId ?? null,
                categoryId: catIdMap.get(row.category) ?? null,
                importBatchId: batchRow.id,
                title: row.title.slice(0, 80),
                amountInr: toNumericSql(row.amountInr),
                amountPaise: toPaise(row.amountInr),
                type: row.type,
                category: row.category,
                upiHandle: row.upiHandle || 'upi@bank',
                rail: row.rail,
                txDate: row.txDate,
                utr: row.utr || null,
                externalTxnId: row.externalTxnId || null,
                status: row.status,
                transferKind: row.transferKind,
                source: params.source,
                note: (row.note ?? '').slice(0, 240),
              }))
            )
            .onConflictDoNothing();
        }
      }

      return batchRow;
    });

    await recordAuditLog({
      userId,
      action: 'STATEMENT_IMPORT_COMMIT',
      entityType: 'import_batches',
      entityId: result.id,
      metadata: `rows=${toInsert.length},skipped=${skippedDuplicates}`,
    });

    return {
      batch: {
        id: String(result.id),
        source: result.source,
        fileName: result.fileName,
        rowCount: result.rowCount,
        insertedCount: result.insertedCount,
        skippedDuplicates: result.skippedDuplicates,
        createdAt: result.createdAt.toISOString(),
      },
      insertedCount: toInsert.length,
      skippedDuplicates,
    };
  } catch (error) {
    throwSanitizedDbError('commitStatementImportForUser', error);
  }
}

export async function listImportBatchesForUser(userId: number): Promise<SpendyImportBatchDto[]> {
  try {
    const rows = await db
      .select()
      .from(importBatches)
      .where(eq(importBatches.userId, userId))
      .orderBy(desc(importBatches.createdAt))
      .limit(20);
    return rows.map((b) => ({
      id: String(b.id),
      source: b.source,
      fileName: b.fileName,
      rowCount: b.rowCount,
      insertedCount: b.insertedCount,
      skippedDuplicates: b.skippedDuplicates,
      createdAt: b.createdAt.toISOString(),
    }));
  } catch (error) {
    throwSanitizedDbError('listImportBatchesForUser', error);
  }
}

export async function rollbackImportBatchForUser(
  userId: number,
  rawId: string
): Promise<{ deletedTransactions: number }> {
  const id = parseNumericId(rawId);
  try {
    const deletedCount = await db.transaction(async (tx) => {
      const [batch] = await tx
        .select({ id: importBatches.id })
        .from(importBatches)
        .where(and(eq(importBatches.id, id), eq(importBatches.userId, userId)))
        .limit(1);
      if (!batch) {
        throw new ResourceNotFoundError('Import batch not found.');
      }

      const deletedTxs = await tx
        .delete(transactions)
        .where(and(eq(transactions.userId, userId), eq(transactions.importBatchId, id)))
        .returning({ id: transactions.id });

      await tx
        .delete(importBatches)
        .where(and(eq(importBatches.id, id), eq(importBatches.userId, userId)));

      return deletedTxs.length;
    });

    await recordAuditLog({
      userId,
      action: 'STATEMENT_IMPORT_ROLLBACK',
      entityType: 'import_batches',
      entityId: id,
      metadata: `deleted=${deletedCount}`,
    });

    return { deletedTransactions: deletedCount };
  } catch (error) {
    throwSanitizedDbError('rollbackImportBatchForUser', error);
  }
}

export async function enqueueAaSyncJob(
  eventId: string,
  consentId?: string | null
): Promise<{ queued: boolean; duplicate: boolean }> {
  try {
    const [inserted] = await db
      .insert(syncJobs)
      .values({
        eventId: eventId.slice(0, 128),
        consentId: consentId ? consentId.slice(0, 128) : null,
        status: 'queued',
      })
      .onConflictDoNothing({ target: syncJobs.eventId })
      .returning({ id: syncJobs.id });

    return { queued: Boolean(inserted), duplicate: !inserted };
  } catch (error) {
    throwSanitizedDbError('enqueueAaSyncJob', error);
  }
}

export async function cleanupExpiredSampleAccounts(): Promise<number> {
  try {
    const deleted = await db
      .delete(users)
      .where(and(eq(users.isSample, true), lt(users.expiresAt, new Date())))
      .returning({ id: users.id });
    return deleted.length;
  } catch (error) {
    logStructuredError('sample_cleanup', 'cleanupExpiredSampleAccounts', error);
    return 0;
  }
}

export async function registerPasswordUser(params: {
  fullName: string;
  email: string;
  passwordHash: string;
}): Promise<{
  user: {
    id: number;
    uid: string;
    email: string;
    displayName: string;
    emailVerified: boolean;
    tokenVersion: number;
  };
  workspace: SpendyWorkspaceDto;
}> {
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanName = params.fullName.trim().slice(0, 80);
  const emailPrefix = (cleanEmail.split('@')[0] || 'member')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, 40);
  const defaultUpi = `${emailPrefix || 'member'}@upi`;
  const uid = `local:${crypto.randomUUID()}`;

  try {
    const inserted = await db.transaction(async (tx) => {
      const [userRow] = await tx
        .insert(users)
        .values({
          uid,
          email: cleanEmail,
          passwordHash: params.passwordHash,
          emailVerified: false,
          authProvider: 'password',
          tokenVersion: 1,
          isSample: false,
          isOnline: true,
          lastSeenAt: new Date(),
          lastLoginAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();

      await tx.insert(userProfiles).values({
        userId: userRow.id,
        displayName: cleanName || emailPrefix || 'Spendy Member',
        upiHandle: defaultUpi,
        bankName: 'Primary Bank Savings',
        monthlyIncomeInr: '0.00',
        monthlyBudgetInr: '0.00',
        monthlyInvestGoalInr: '0.00',
        onboardingDone: false,
        acceptedTermsAt: new Date(),
        privacyPolicyVersion: PRIVACY_POLICY_VERSION,
      });

      await tx.insert(consents).values({
        userId: userRow.id,
        consentType: 'privacy_terms',
        policyVersion: PRIVACY_POLICY_VERSION,
        purpose: 'Personal expense tracking & financial health analytics',
        status: 'active',
      });

      await tx.insert(accounts).values({
        userId: userRow.id,
        institutionName: 'Primary Bank Savings',
        accountType: 'savings',
        upiHandle: defaultUpi,
        maskedNumber: '•••• 4821',
        aaStatus: 'pending_consent',
        isPrimary: true,
      });

      const catRows = await tx
        .insert(categories)
        .values(
          ALL_CATEGORIES.map((name) => ({
            userId: userRow.id,
            name,
            kind:
              name === 'Salary & Income'
                ? 'income'
                : name === 'Investment Transfer'
                  ? 'investment'
                  : 'expense',
            isEssential: ESSENTIAL_CATEGORIES.has(name as ExpenseCategory),
          }))
        )
        .returning();
      const catIdMap = new Map(catRows.map((c) => [c.name, c.id]));

      await tx.insert(budgets).values(
        EXPENSE_CATEGORIES.map((category) => ({
          userId: userRow.id,
          categoryId: catIdMap.get(category) ?? null,
          category,
          limitInr: '0.00',
          limitPaise: 0,
        }))
      );

      return userRow;
    });

    await recordAuthEvent({
      userId: inserted.id,
      eventType: 'register',
      authProvider: 'password',
      isSample: false,
    });

    await recordAuditLog({
      userId: inserted.id,
      action: 'USER_REGISTER_PASSWORD',
      entityType: 'users',
      entityId: inserted.id,
    });

    const workspace = await getFullWorkspace(
      inserted.id,
      inserted.uid,
      inserted.email,
      inserted.emailVerified
    );

    return {
      user: {
        id: inserted.id,
        uid: inserted.uid,
        email: inserted.email,
        displayName: workspace.profile.displayName,
        emailVerified: inserted.emailVerified,
        tokenVersion: inserted.tokenVersion,
      },
      workspace,
    };
  } catch (error) {
    const pg = getPgErrorCode(error);
    if (pg.code === '23505') {
      throw new EmailAlreadyExistsError();
    }
    throwSanitizedDbError('registerPasswordUser', error);
  }
}

export async function authenticatePasswordUser(params: {
  email: string;
  password: string;
}): Promise<{
  user: {
    id: number;
    uid: string;
    email: string;
    displayName: string;
    emailVerified: boolean;
    tokenVersion: number;
    provider: 'password' | 'sample';
  };
  workspace: SpendyWorkspaceDto;
}> {
  const cleanEmail = params.email.trim().toLowerCase();
  try {
    const [userRow] = await db
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${cleanEmail}`)
      .orderBy(desc(users.id))
      .limit(1);

    if (!userRow) {
      runDummyPasswordCheck(params.password);
      throw new InvalidCredentialsError();
    }

    if (userRow.lockedUntil && userRow.lockedUntil.getTime() > Date.now()) {
      const retryAfterSeconds = Math.ceil((userRow.lockedUntil.getTime() - Date.now()) / 1000);
      throw new AccountLockedError(retryAfterSeconds);
    }

    if (!verifyPassword(params.password, userRow.passwordHash)) {
      const nextFails = (userRow.failedLoginAttempts ?? 0) + 1;
      const shouldLock = nextFails >= MAX_FAILED_LOGINS;
      const lockMinutes = shouldLock ? Math.min(15, 2 ** Math.min(4, nextFails - MAX_FAILED_LOGINS)) : 0;
      await db
        .update(users)
        .set({
          failedLoginAttempts: nextFails,
          lockedUntil: shouldLock ? new Date(Date.now() + lockMinutes * 60_000) : null,
          updatedAt: new Date(),
        })
        .where(eq(users.id, userRow.id));
      throw new InvalidCredentialsError();
    }

    const now = new Date();
    await db
      .update(users)
      .set({
        failedLoginAttempts: 0,
        lockedUntil: null,
        isOnline: true,
        lastSeenAt: now,
        loginCount: sql`${users.loginCount} + 1`,
        lastLoginAt: now,
        updatedAt: now,
      })
      .where(eq(users.id, userRow.id));

    await recordAuthEvent({
      userId: userRow.id,
      eventType: 'login',
      authProvider: userRow.authProvider,
      isSample: userRow.isSample || userRow.authProvider === 'sample',
    });

    await recordAuditLog({
      userId: userRow.id,
      action: 'USER_LOGIN_PASSWORD',
      entityType: 'users',
      entityId: userRow.id,
    });

    const workspace = await getFullWorkspace(
      userRow.id,
      userRow.uid,
      userRow.email,
      userRow.emailVerified
    );

    return {
      user: {
        id: userRow.id,
        uid: userRow.uid,
        email: userRow.email,
        displayName: workspace.profile.displayName,
        emailVerified: userRow.emailVerified,
        tokenVersion: userRow.tokenVersion,
        provider: userRow.authProvider === 'sample' ? 'sample' : 'password',
      },
      workspace,
    };
  } catch (error) {
    throwSanitizedDbError('authenticatePasswordUser', error);
  }
}

export async function createSampleAccountWithSeed(params: {
  email: string;
  passwordHash: string;
}): Promise<{
  user: {
    id: number;
    uid: string;
    email: string;
    displayName: string;
    emailVerified: boolean;
    tokenVersion: number;
  };
  workspace: SpendyWorkspaceDto;
}> {
  const cleanEmail = params.email.trim().toLowerCase();
  const uid = `sample:${crypto.randomUUID()}`;
  const activeMonth = getIstMonthKey();
  const seedTxs = shiftDemoTransactionsToMonth(activeMonth);
  const seedRecurring = shiftDemoRecurringToMonth(activeMonth);

  try {
    const createdUser = await db.transaction(async (tx) => {
      const [userRow] = await tx
        .insert(users)
        .values({
          uid,
          email: cleanEmail,
          passwordHash: params.passwordHash,
          emailVerified: true,
          authProvider: 'sample',
          tokenVersion: 1,
          isSample: true,
          expiresAt: new Date(Date.now() + SAMPLE_TTL_MS),
          isOnline: true,
          lastSeenAt: new Date(),
          lastLoginAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();

      await tx.insert(userProfiles).values({
        userId: userRow.id,
        displayName: SEED_PROFILE.displayName,
        upiHandle: SEED_PROFILE.upiHandle,
        bankName: SEED_PROFILE.bankName,
        monthlyIncomeInr: toNumericSql(SEED_PROFILE.monthlyIncomeInr),
        monthlyBudgetInr: toNumericSql(SEED_PROFILE.monthlyBudgetInr),
        monthlyInvestGoalInr: toNumericSql(SEED_PROFILE.monthlyInvestGoalInr),
        onboardingDone: true,
        acceptedTermsAt: new Date(),
        privacyPolicyVersion: PRIVACY_POLICY_VERSION,
      });

      const [primaryAcct] = await tx
        .insert(accounts)
        .values([
          {
            userId: userRow.id,
            institutionName: SEED_PROFILE.bankName,
            accountType: 'savings',
            upiHandle: SEED_PROFILE.upiHandle,
            maskedNumber: '•••• 4821',
            aaStatus: 'pending_consent',
            isPrimary: true,
          },
          {
            userId: userRow.id,
            institutionName: 'ICICI Coral UPI',
            accountType: 'upi',
            upiHandle: 'aarav.icici@okicici',
            maskedNumber: '•••• 9104',
            aaStatus: 'pending_consent',
            isPrimary: false,
          },
        ])
        .returning();

      const catRows = await tx
        .insert(categories)
        .values(
          ALL_CATEGORIES.map((name) => ({
            userId: userRow.id,
            name,
            kind:
              name === 'Salary & Income'
                ? 'income'
                : name === 'Investment Transfer'
                  ? 'investment'
                  : 'expense',
            isEssential: ESSENTIAL_CATEGORIES.has(name as ExpenseCategory),
          }))
        )
        .returning();

      const catMap = new Map(catRows.map((c) => [c.name, c.id]));

      await tx.insert(budgets).values(
        SEED_CATEGORY_BUDGETS.map((b) => ({
          userId: userRow.id,
          categoryId: catMap.get(b.category) ?? null,
          category: b.category,
          limitInr: toNumericSql(b.limitInr),
          limitPaise: toPaise(b.limitInr),
        }))
      );

      await tx.insert(transactions).values(
        seedTxs.map((t) => ({
          userId: userRow.id,
          accountId: primaryAcct?.id ?? null,
          categoryId: catMap.get(t.category) ?? null,
          title: t.title,
          amountInr: toNumericSql(t.amountInr),
          amountPaise: toPaise(t.amountInr),
          type: t.type,
          category: t.category,
          upiHandle: t.upiHandle,
          rail: t.rail,
          txDate: t.txDate,
          status: 'settled',
          transferKind: 'merchant',
          source: 'manual',
        }))
      );

      await tx.insert(savingsGoals).values(
        SEED_GOALS.map((g) => ({
          userId: userRow.id,
          name: g.name,
          targetInr: toNumericSql(g.targetInr),
          targetPaise: toPaise(g.targetInr),
          savedInr: toNumericSql(g.savedInr),
          savedPaise: toPaise(g.savedInr),
          targetDate: g.targetDate,
          category: g.category,
        }))
      );

      await tx.insert(investments).values(
        SEED_INVESTMENTS.map((inv) => ({
          userId: userRow.id,
          name: inv.name,
          assetType: inv.assetType,
          monthlySipInr: toNumericSql(inv.monthlySipInr),
          monthlySipPaise: toPaise(inv.monthlySipInr),
          investedInr: toNumericSql(inv.investedInr),
          investedPaise: toPaise(inv.investedInr),
          currentValueInr: toNumericSql(inv.currentValueInr),
          currentValuePaise: toPaise(inv.currentValueInr),
        }))
      );

      await tx.insert(recurringTransactions).values(
        seedRecurring.map((r) => ({
          userId: userRow.id,
          title: r.title,
          amountInr: toNumericSql(r.amountInr),
          amountPaise: toPaise(r.amountInr),
          type: r.type,
          category: r.category,
          rail: r.rail,
          upiHandle: r.upiHandle,
          dueDay: r.dueDay,
          lastLoggedMonth: r.lastLoggedMonth,
        }))
      );

      await tx.insert(notifications).values({
        userId: userRow.id,
        title: 'Sample Workspace Ready (24h Sandbox)',
        message: 'Sample transactions, budgets, SIPs, and goals are active for 24 hours.',
        severity: 'info',
        isRead: false,
      });

      await tx.insert(authEvents).values({
        userId: userRow.id,
        eventType: 'sample_start',
        authProvider: 'sample',
        isSample: true,
      });

      await tx.insert(auditLogs).values({
        userId: userRow.id,
        action: 'SAMPLE_CREDENTIALS_CREATED',
        entityType: 'users',
        entityId: String(userRow.id),
      });

      return userRow;
    });

    const workspace = await getFullWorkspace(
      createdUser.id,
      createdUser.uid,
      createdUser.email,
      createdUser.emailVerified
    );

    return {
      user: {
        id: createdUser.id,
        uid: createdUser.uid,
        email: createdUser.email,
        displayName: workspace.profile.displayName,
        emailVerified: createdUser.emailVerified,
        tokenVersion: createdUser.tokenVersion,
      },
      workspace,
    };
  } catch (error) {
    throwSanitizedDbError('createSampleAccountWithSeed', error);
  }
}

export type AdminUserSortKey =
  | 'lastActive'
  | 'lastLogin'
  | 'lastLogout'
  | 'loginCount'
  | 'createdAt';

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

export interface AdminOverviewDto {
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

export async function getAdminOverviewStats(params: {
  filter: 'real' | 'all' | 'sample';
  search: string;
  limit: number;
  sortBy?: AdminUserSortKey;
}): Promise<AdminOverviewDto> {
  try {
    const todayIst = getIstTodayIso();
    const startOfTodayIst = new Date(`${todayIst}T00:00:00+05:30`);
    const nowMs = Date.now();
    const onlineCutoff = new Date(nowMs - ONLINE_TTL_MS);
    const sevenDaysAgo = new Date(nowMs - 7 * 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(nowMs - 30 * 24 * 60 * 60 * 1000);

    const isSampleSql = sql`(${users.isSample} = true OR ${users.authProvider} = 'sample')`;
    const isRealSql = sql`(${users.isSample} = false AND ${users.authProvider} <> 'sample')`;
    const isOnlineNowSql = sql`(${users.isOnline} = true AND ${users.lastSeenAt} IS NOT NULL AND ${users.lastSeenAt} >= ${onlineCutoff})`;

    const [kpiRow] = await db
      .select({
        totalRealUsers: sql<number>`count(*) filter (where ${isRealSql})::int`,
        totalSampleUsers: sql<number>`count(*) filter (where ${isSampleSql})::int`,
        totalUsersAll: sql<number>`count(*)::int`,
        onlineNowReal: sql<number>`count(*) filter (where ${isRealSql} AND ${isOnlineNowSql})::int`,
        onlineNowSample: sql<number>`count(*) filter (where ${isSampleSql} AND ${isOnlineNowSql})::int`,
        totalLoginEvents: sql<number>`coalesce(sum(${users.loginCount}) filter (where ${isRealSql}), 0)::int`,
        activeTodayIst: sql<number>`count(*) filter (where ${isRealSql} AND (${users.lastLoginAt} >= ${startOfTodayIst} OR (${users.lastSeenAt} IS NOT NULL AND ${users.lastSeenAt} >= ${startOfTodayIst})))::int`,
        activeLast7Days: sql<number>`count(*) filter (where ${isRealSql} AND ${users.lastLoginAt} >= ${sevenDaysAgo})::int`,
        activeLast30Days: sql<number>`count(*) filter (where ${isRealSql} AND ${users.lastLoginAt} >= ${thirtyDaysAgo})::int`,
        newUsersLast7Days: sql<number>`count(*) filter (where ${isRealSql} AND ${users.createdAt} >= ${sevenDaysAgo})::int`,
        googleUsers: sql<number>`count(*) filter (where ${isRealSql} AND ${users.authProvider} = 'google.com')::int`,
        passwordUsers: sql<number>`count(*) filter (where ${isRealSql} AND ${users.authProvider} <> 'google.com')::int`,
      })
      .from(users);

    const [todayEventRow] = await db
      .select({
        loginsTodayIst: sql<number>`count(*) filter (where ${authEvents.isSample} = false AND ${authEvents.eventType} IN ('login', 'register'))::int`,
        logoutsTodayIst: sql<number>`count(*) filter (where ${authEvents.isSample} = false AND ${authEvents.eventType} = 'logout')::int`,
      })
      .from(authEvents)
      .where(gte(authEvents.createdAt, startOfTodayIst));

    // 14-day IST daily active + new user trend (real users only)
    const fourteenDays: string[] = [];
    for (let i = 13; i >= 0; i -= 1) {
      const dt = new Date(startOfTodayIst.getTime() - i * 24 * 60 * 60 * 1000);
      fourteenDays.push(getIstTodayIso(dt));
    }
    const windowStart = new Date(`${fourteenDays[0]}T00:00:00+05:30`);

    const [activeByDayRows, newByDayRows, recentEventRows] = await Promise.all([
      db
        .select({
          day: sql<string>`to_char(${users.lastLoginAt} AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')`,
          count: sql<number>`count(*)::int`,
        })
        .from(users)
        .where(and(sql`${isRealSql}`, gte(users.lastLoginAt, windowStart)))
        .groupBy(sql`1`),
      db
        .select({
          day: sql<string>`to_char(${users.createdAt} AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')`,
          count: sql<number>`count(*)::int`,
        })
        .from(users)
        .where(and(sql`${isRealSql}`, gte(users.createdAt, windowStart)))
        .groupBy(sql`1`),
      db
        .select({
          id: authEvents.id,
          eventType: authEvents.eventType,
          authProvider: authEvents.authProvider,
          isSample: authEvents.isSample,
          createdAt: authEvents.createdAt,
          displayName: userProfiles.displayName,
          email: users.email,
        })
        .from(authEvents)
        .leftJoin(users, eq(users.id, authEvents.userId))
        .leftJoin(userProfiles, eq(userProfiles.userId, authEvents.userId))
        .where(
          params.filter === 'real'
            ? eq(authEvents.isSample, false)
            : params.filter === 'sample'
              ? eq(authEvents.isSample, true)
              : undefined
        )
        .orderBy(desc(authEvents.createdAt), desc(authEvents.id))
        .limit(30),
    ]);

    const activeMap = new Map(activeByDayRows.map((r) => [r.day, r.count]));
    const newMap = new Map(newByDayRows.map((r) => [r.day, r.count]));

    const labelFmt = new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      timeZone: 'Asia/Kolkata',
    });
    const dailyActivity: AdminDailyLoginPoint[] = fourteenDays.map((dateStr) => ({
      date: dateStr,
      label: labelFmt.format(new Date(`${dateStr}T12:00:00+05:30`)),
      activeUsers: activeMap.get(dateStr) ?? 0,
      newUsers: newMap.get(dateStr) ?? 0,
    }));

    // Privacy-minimal user login directory (NO financial data, NO UPI IDs, NO bank names)
    const conditions = [];
    if (params.filter === 'real') conditions.push(sql`${isRealSql}`);
    if (params.filter === 'sample') conditions.push(sql`${isSampleSql}`);
    const cleanSearch = params.search.trim();
    if (cleanSearch) {
      const escaped = cleanSearch.replace(/[%_\\]/g, '\\$&');
      const pattern = `%${escaped}%`;
      conditions.push(
        or(
          sql`lower(${users.email}) LIKE lower(${pattern}) ESCAPE '\\'`,
          sql`lower(coalesce(${userProfiles.displayName}, '')) LIKE lower(${pattern}) ESCAPE '\\'`
        )
      );
    }

    const sortBy = params.sortBy ?? 'lastActive';
    const orderClauses =
      sortBy === 'lastLogin'
        ? [desc(users.lastLoginAt), desc(users.id)]
        : sortBy === 'lastLogout'
          ? [sql`${users.lastLogoutAt} DESC NULLS LAST`, desc(users.lastLoginAt)]
          : sortBy === 'loginCount'
            ? [desc(users.loginCount), desc(users.lastLoginAt)]
            : sortBy === 'createdAt'
              ? [desc(users.createdAt), desc(users.id)]
              : [
                  sql`(${isOnlineNowSql}) DESC`,
                  sql`GREATEST(${users.lastLoginAt}, COALESCE(${users.lastSeenAt}, ${users.lastLoginAt}), COALESCE(${users.lastLogoutAt}, ${users.lastLoginAt})) DESC`,
                  desc(users.id),
                ];

    const dirQuery = db
      .select({
        id: users.id,
        displayName: sql<string>`coalesce(${userProfiles.displayName}, 'Spendy Member')`,
        email: users.email,
        authProvider: users.authProvider,
        role: users.role,
        emailVerified: users.emailVerified,
        isSample: sql<boolean>`${isSampleSql}`,
        isOnline: sql<boolean>`${isOnlineNowSql}`,
        loginCount: users.loginCount,
        lastSeenAt: users.lastSeenAt,
        lastLogoutAt: users.lastLogoutAt,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .leftJoin(userProfiles, eq(userProfiles.userId, users.id));

    const directoryRows = await (conditions.length > 0
      ? dirQuery.where(and(...conditions))
      : dirQuery
    )
      .orderBy(...orderClauses)
      .limit(Math.min(200, Math.max(1, params.limit)));

    return {
      generatedAt: new Date().toISOString(),
      onlineWindowMinutes: Math.round(ONLINE_TTL_MS / 60_000),
      kpis: {
        totalRealUsers: kpiRow?.totalRealUsers ?? 0,
        totalSampleUsers: kpiRow?.totalSampleUsers ?? 0,
        totalUsersAll: kpiRow?.totalUsersAll ?? 0,
        onlineNowReal: kpiRow?.onlineNowReal ?? 0,
        onlineNowSample: kpiRow?.onlineNowSample ?? 0,
        totalLoginEvents: kpiRow?.totalLoginEvents ?? 0,
        loginsTodayIst: todayEventRow?.loginsTodayIst ?? 0,
        logoutsTodayIst: todayEventRow?.logoutsTodayIst ?? 0,
        activeTodayIst: kpiRow?.activeTodayIst ?? 0,
        activeLast7Days: kpiRow?.activeLast7Days ?? 0,
        activeLast30Days: kpiRow?.activeLast30Days ?? 0,
        newUsersLast7Days: kpiRow?.newUsersLast7Days ?? 0,
      },
      providers: {
        google: kpiRow?.googleUsers ?? 0,
        password: kpiRow?.passwordUsers ?? 0,
        sample: kpiRow?.totalSampleUsers ?? 0,
      },
      dailyActivity,
      recentEvents: recentEventRows.map((e) => ({
        id: e.id,
        eventType: e.eventType as AdminAuthEventRow['eventType'],
        displayName:
          e.eventType === 'account_deleted'
            ? 'Deleted Account'
            : e.displayName || 'Spendy Member',
        email: e.eventType === 'account_deleted' ? null : e.email ?? null,
        authProvider: e.authProvider,
        isSample: Boolean(e.isSample),
        createdAt: e.createdAt.toISOString(),
      })),
      users: directoryRows.map((u) => ({
        id: u.id,
        displayName: u.displayName,
        email: u.email,
        authProvider: u.authProvider,
        role: isAdminUser(u) ? 'admin' : 'user',
        emailVerified: u.emailVerified,
        isSample: Boolean(u.isSample),
        isOnline: Boolean(u.isOnline),
        loginCount: u.loginCount,
        lastSeenAt: u.lastSeenAt ? u.lastSeenAt.toISOString() : null,
        lastLogoutAt: u.lastLogoutAt ? u.lastLogoutAt.toISOString() : null,
        lastLoginAt: u.lastLoginAt.toISOString(),
        createdAt: u.createdAt.toISOString(),
      })),
    };
  } catch (error) {
    throwSanitizedDbError('getAdminOverviewStats', error);
  }
}

// ============================================================================
// Phase 2 & 3: Private Merchant & VPA Auto-Categorization Dictionary
// ============================================================================

export interface MerchantRuleDto {
  id: string;
  matchPattern: string;
  matchType: 'vpa' | 'merchant';
  category: TransactionCategory;
  rail: PaymentRail | null;
  transferKind: TransferKind | null;
  createdAt: string;
}

export async function listMerchantRulesForUser(userId: number): Promise<MerchantRuleDto[]> {
  try {
    const rows = await db
      .select()
      .from(merchantRules)
      .where(eq(merchantRules.userId, userId))
      .orderBy(desc(merchantRules.updatedAt))
      .limit(200);
    return rows.map((r) => ({
      id: String(r.id),
      matchPattern: r.matchPattern,
      matchType: r.matchType === 'vpa' ? 'vpa' : 'merchant',
      category: r.category as TransactionCategory,
      rail: (r.rail as PaymentRail) || null,
      transferKind: (r.transferKind as TransferKind) || null,
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (error) {
    throwSanitizedDbError('listMerchantRulesForUser', error);
  }
}

export async function upsertMerchantRuleForUser(
  userId: number,
  input: {
    matchPattern: string;
    matchType: 'vpa' | 'merchant';
    category: TransactionCategory;
    rail?: PaymentRail | null;
    transferKind?: TransferKind | null;
  }
): Promise<MerchantRuleDto> {
  try {
    const pattern = input.matchPattern.trim().toLowerCase();
    const existing = await db
      .select()
      .from(merchantRules)
      .where(
        and(
          eq(merchantRules.userId, userId),
          eq(merchantRules.matchType, input.matchType),
          sql`lower(${merchantRules.matchPattern}) = ${pattern}`
        )
      )
      .limit(1);

    let saved;
    if (existing[0]) {
      const [updated] = await db
        .update(merchantRules)
        .set({
          category: input.category,
          rail: input.rail ?? null,
          transferKind: input.transferKind ?? null,
          updatedAt: new Date(),
        })
        .where(and(eq(merchantRules.id, existing[0].id), eq(merchantRules.userId, userId)))
        .returning();
      saved = updated;
    } else {
      const [inserted] = await db
        .insert(merchantRules)
        .values({
          userId,
          matchPattern: input.matchPattern.trim(),
          matchType: input.matchType,
          category: input.category,
          rail: input.rail ?? null,
          transferKind: input.transferKind ?? null,
        })
        .returning();
      saved = inserted;
    }

    await recordAuditLog({
      userId,
      action: 'merchant_rule.saved',
      entityType: 'merchant_rules',
      entityId: String(saved.id),
      metadata: `${saved.matchType}:${saved.matchPattern} -> ${saved.category}`,
    });

    return {
      id: String(saved.id),
      matchPattern: saved.matchPattern,
      matchType: saved.matchType === 'vpa' ? 'vpa' : 'merchant',
      category: saved.category as TransactionCategory,
      rail: (saved.rail as PaymentRail) || null,
      transferKind: (saved.transferKind as TransferKind) || null,
      createdAt: saved.createdAt.toISOString(),
    };
  } catch (error) {
    throwSanitizedDbError('upsertMerchantRuleForUser', error);
  }
}

export async function deleteMerchantRuleForUser(userId: number, ruleId: string): Promise<boolean> {
  const id = Number(ruleId);
  if (!Number.isInteger(id) || id <= 0) return false;
  try {
    const deleted = await db
      .delete(merchantRules)
      .where(and(eq(merchantRules.id, id), eq(merchantRules.userId, userId)))
      .returning({ id: merchantRules.id });
    return deleted.length > 0;
  } catch (error) {
    throwSanitizedDbError('deleteMerchantRuleForUser', error);
  }
}

// ============================================================================
// Phase 5: RBI Account Aggregator (AA) Consent Lifecycle & Event Ledger
// ============================================================================

export interface AaConsentEventDto {
  id: string;
  eventType: string;
  provider: string;
  detail: string;
  createdAt: string;
}

export interface AaConsentDto {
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

export async function listAaConsentsForUser(userId: number): Promise<AaConsentDto[]> {
  try {
    const rows = await db
      .select()
      .from(consents)
      .where(and(eq(consents.userId, userId), eq(consents.consentType, 'aa_fi_data')))
      .orderBy(desc(consents.createdAt))
      .limit(50);
    return rows.map((r) => ({
      id: String(r.id),
      purpose: r.purpose,
      status: r.status,
      consentHandle: r.consentHandle,
      consentId: r.consentId,
      fiTypes: r.fiTypes,
      expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
      revokedAt: r.revokedAt ? r.revokedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (error) {
    throwSanitizedDbError('listAaConsentsForUser', error);
  }
}

export async function createAaConsentForUser(
  userId: number,
  input: {
    fipName: string;
    fiTypes: string[];
    purpose: string;
    consentHandle: string;
    provider: string;
    status: 'pending' | 'active';
    expiresAt: Date;
    fetchFrequency: string;
  }
): Promise<AaConsentDto> {
  try {
    return await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(consents)
        .values({
          userId,
          consentType: 'aa_fi_data',
          policyVersion: 'AA-2.0',
          purpose: `${input.fipName} (${input.fetchFrequency}) — ${input.purpose}`,
          status: input.status,
          consentHandle: input.consentHandle,
          fiTypes: input.fiTypes.join(', '),
          expiresAt: input.expiresAt,
        })
        .returning();

      await tx.insert(aaConsentEvents).values({
        consentId: inserted.id,
        userId,
        eventType: 'requested',
        provider: input.provider,
        detail: `Requested ${input.fiTypes.join(', ')} from ${input.fipName} (${input.fetchFrequency})`,
      });

      return {
        id: String(inserted.id),
        purpose: inserted.purpose,
        status: inserted.status,
        consentHandle: inserted.consentHandle,
        consentId: inserted.consentId,
        fiTypes: inserted.fiTypes,
        expiresAt: inserted.expiresAt ? inserted.expiresAt.toISOString() : null,
        revokedAt: inserted.revokedAt ? inserted.revokedAt.toISOString() : null,
        createdAt: inserted.createdAt.toISOString(),
      };
    });
  } catch (error) {
    throwSanitizedDbError('createAaConsentForUser', error);
  }
}

export async function approveAaConsentSandboxForUser(
  userId: number,
  consentIdParam: string,
  provider: string
): Promise<AaConsentDto | null> {
  const id = Number(consentIdParam);
  if (!Number.isInteger(id) || id <= 0) return null;
  try {
    return await db.transaction(async (tx) => {
      const generatedArtifactId = `aa-art-${crypto.randomBytes(6).toString('hex')}`;
      const [updated] = await tx
        .update(consents)
        .set({
          status: 'active',
          consentId: generatedArtifactId,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(consents.id, id),
            eq(consents.userId, userId),
            eq(consents.consentType, 'aa_fi_data'),
            eq(consents.status, 'pending')
          )
        )
        .returning();
      if (!updated) return null;

      await tx.insert(aaConsentEvents).values({
        consentId: updated.id,
        userId,
        eventType: 'approved',
        provider,
        detail: `Consent artifact ${generatedArtifactId} approved (${provider} mode)`,
      });

      return {
        id: String(updated.id),
        purpose: updated.purpose,
        status: updated.status,
        consentHandle: updated.consentHandle,
        consentId: updated.consentId,
        fiTypes: updated.fiTypes,
        expiresAt: updated.expiresAt ? updated.expiresAt.toISOString() : null,
        revokedAt: updated.revokedAt ? updated.revokedAt.toISOString() : null,
        createdAt: updated.createdAt.toISOString(),
      };
    });
  } catch (error) {
    throwSanitizedDbError('approveAaConsentSandboxForUser', error);
  }
}

export async function revokeAaConsentForUser(
  userId: number,
  consentIdParam: string,
  provider: string
): Promise<AaConsentDto | null> {
  const id = Number(consentIdParam);
  if (!Number.isInteger(id) || id <= 0) return null;
  try {
    return await db.transaction(async (tx) => {
      const now = new Date();
      const [updated] = await tx
        .update(consents)
        .set({ status: 'revoked', revokedAt: now, updatedAt: now })
        .where(
          and(
            eq(consents.id, id),
            eq(consents.userId, userId),
            eq(consents.consentType, 'aa_fi_data')
          )
        )
        .returning();
      if (!updated) return null;

      await tx.insert(aaConsentEvents).values({
        consentId: updated.id,
        userId,
        eventType: 'revoked',
        provider,
        detail: 'User revoked consent via 1-tap privacy control',
      });

      return {
        id: String(updated.id),
        purpose: updated.purpose,
        status: updated.status,
        consentHandle: updated.consentHandle,
        consentId: updated.consentId,
        fiTypes: updated.fiTypes,
        expiresAt: updated.expiresAt ? updated.expiresAt.toISOString() : null,
        revokedAt: updated.revokedAt ? updated.revokedAt.toISOString() : null,
        createdAt: updated.createdAt.toISOString(),
      };
    });
  } catch (error) {
    throwSanitizedDbError('revokeAaConsentForUser', error);
  }
}

export async function listAaConsentEventsForUser(
  userId: number,
  consentIdParam: string
): Promise<AaConsentEventDto[]> {
  const id = Number(consentIdParam);
  if (!Number.isInteger(id) || id <= 0) return [];
  try {
    const rows = await db
      .select()
      .from(aaConsentEvents)
      .where(and(eq(aaConsentEvents.consentId, id), eq(aaConsentEvents.userId, userId)))
      .orderBy(desc(aaConsentEvents.createdAt))
      .limit(50);
    return rows.map((r) => ({
      id: String(r.id),
      eventType: r.eventType,
      provider: r.provider,
      detail: r.detail,
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (error) {
    throwSanitizedDbError('listAaConsentEventsForUser', error);
  }
}

// ============================================================================
// Phase 5: Shared Household Budget Workspaces (Explicit RBAC)
// ============================================================================

export type HouseholdRole = 'owner' | 'editor' | 'viewer';

export interface HouseholdMemberDto {
  id: string;
  userId: number;
  displayName: string;
  email: string;
  role: HouseholdRole;
  joinedAt: string;
}

export interface HouseholdWorkspaceDto {
  id: string;
  name: string;
  monthlyBudgetInr: number;
  inviteCode: string;
  myRole: HouseholdRole;
  memberCount: number;
  combinedMonthExpenseInr: number;
  combinedMonthIncomeInr: number;
  members: HouseholdMemberDto[];
  createdAt: string;
}

export async function listHouseholdsForUser(userId: number): Promise<HouseholdWorkspaceDto[]> {
  try {
    const myMemberships = await db
      .select({
        householdId: householdMembers.householdId,
        role: householdMembers.role,
      })
      .from(householdMembers)
      .where(eq(householdMembers.userId, userId));

    if (myMemberships.length === 0) return [];
    const hhIds = myMemberships.map((m) => m.householdId);
    const roleByHh = new Map<number, HouseholdRole>(
      myMemberships.map((m) => [m.householdId, (m.role as HouseholdRole) || 'viewer'])
    );

    const hhRows = await db.select().from(households).where(inArray(households.id, hhIds));
    const memberRows = await db
      .select({
        id: householdMembers.id,
        householdId: householdMembers.householdId,
        userId: householdMembers.userId,
        role: householdMembers.role,
        joinedAt: householdMembers.joinedAt,
        displayName: userProfiles.displayName,
        email: users.email,
      })
      .from(householdMembers)
      .innerJoin(users, eq(householdMembers.userId, users.id))
      .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
      .where(inArray(householdMembers.householdId, hhIds));

    const monthStart = `${getIstMonthKey()}-01`;
    const monthEnd = `${getIstMonthKey()}-31`;
    const allUserIds = [...new Set(memberRows.map((m) => m.userId))];

    // Strictly aggregate totals per user without exposing anyone's private transaction details
    const totalsByUser = new Map<number, { expensePaise: number; incomePaise: number }>();
    if (allUserIds.length > 0) {
      const aggRows = await db
        .select({
          userId: transactions.userId,
          type: transactions.type,
          transferKind: transactions.transferKind,
          totalPaise: sql<number>`COALESCE(SUM(${transactions.amountPaise}), 0)`,
        })
        .from(transactions)
        .where(
          and(
            inArray(transactions.userId, allUserIds),
            gte(transactions.txDate, monthStart),
            lte(transactions.txDate, monthEnd),
            ne(transactions.status, 'pending'),
            ne(transactions.status, 'failed'),
            ne(transactions.transferKind, 'self_transfer'),
            ne(transactions.category, 'Investment Transfer')
          )
        )
        .groupBy(transactions.userId, transactions.type, transactions.transferKind);

      for (const row of aggRows) {
        const entry = totalsByUser.get(row.userId) ?? { expensePaise: 0, incomePaise: 0 };
        const p = Number(row.totalPaise ?? 0);
        if (row.transferKind === 'refund') {
          entry.expensePaise -= p;
        } else if (row.type === 'income') {
          entry.incomePaise += p;
        } else {
          entry.expensePaise += p;
        }
        totalsByUser.set(row.userId, entry);
      }
    }

    return hhRows.map((hh) => {
      const members = memberRows.filter((m) => m.householdId === hh.id);
      let expPaise = 0;
      let incPaise = 0;
      for (const m of members) {
        const t = totalsByUser.get(m.userId);
        if (t) {
          expPaise += t.expensePaise;
          incPaise += t.incomePaise;
        }
      }
      return {
        id: String(hh.id),
        name: hh.name,
        monthlyBudgetInr: fromPaise(hh.monthlyBudgetPaise),
        inviteCode: hh.inviteCode,
        myRole: roleByHh.get(hh.id) ?? 'viewer',
        memberCount: members.length,
        combinedMonthExpenseInr: Math.max(0, fromPaise(expPaise)),
        combinedMonthIncomeInr: Math.max(0, fromPaise(incPaise)),
        members: members.map((m) => ({
          id: String(m.id),
          userId: m.userId,
          displayName: m.displayName || 'Spendy Member',
          email: m.email,
          role: (m.role as HouseholdRole) || 'viewer',
          joinedAt: m.joinedAt.toISOString(),
        })),
        createdAt: hh.createdAt.toISOString(),
      };
    });
  } catch (error) {
    throwSanitizedDbError('listHouseholdsForUser', error);
  }
}

export async function createHouseholdForUser(
  userId: number,
  input: { name: string; monthlyBudgetInr: number }
): Promise<HouseholdWorkspaceDto> {
  try {
    const inviteCode = `SPD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const createdId = await db.transaction(async (tx) => {
      const [hh] = await tx
        .insert(households)
        .values({
          name: input.name.trim(),
          ownerUserId: userId,
          monthlyBudgetPaise: toPaise(input.monthlyBudgetInr),
          inviteCode,
        })
        .returning();
      await tx.insert(householdMembers).values({
        householdId: hh.id,
        userId,
        role: 'owner',
      });
      return hh.id;
    });
    const list = await listHouseholdsForUser(userId);
    const found = list.find((h) => h.id === String(createdId));
    if (!found) throw new Error('Could not load created household');
    return found;
  } catch (error) {
    throwSanitizedDbError('createHouseholdForUser', error);
  }
}

export async function joinHouseholdByCodeForUser(
  userId: number,
  inviteCode: string
): Promise<HouseholdWorkspaceDto | null> {
  try {
    const code = inviteCode.trim().toUpperCase();
    const [hh] = await db.select().from(households).where(eq(households.inviteCode, code)).limit(1);
    if (!hh) return null;

    await db
      .insert(householdMembers)
      .values({ householdId: hh.id, userId, role: 'viewer' })
      .onConflictDoNothing();

    const list = await listHouseholdsForUser(userId);
    return list.find((h) => h.id === String(hh.id)) ?? null;
  } catch (error) {
    throwSanitizedDbError('joinHouseholdByCodeForUser', error);
  }
}

export async function updateHouseholdForUser(
  userId: number,
  householdIdParam: string,
  input: { name?: string; monthlyBudgetInr?: number }
): Promise<{ status: 'ok'; household: HouseholdWorkspaceDto } | { status: 'forbidden' | 'not_found' }> {
  const hhId = Number(householdIdParam);
  if (!Number.isInteger(hhId) || hhId <= 0) return { status: 'not_found' };
  try {
    const [membership] = await db
      .select()
      .from(householdMembers)
      .where(and(eq(householdMembers.householdId, hhId), eq(householdMembers.userId, userId)))
      .limit(1);
    if (!membership) return { status: 'not_found' };
    if (membership.role !== 'owner' && membership.role !== 'editor') {
      return { status: 'forbidden' };
    }

    const patch: Partial<typeof households.$inferInsert> = { updatedAt: new Date() };
    if (typeof input.name === 'string') patch.name = input.name.trim();
    if (typeof input.monthlyBudgetInr === 'number') {
      patch.monthlyBudgetPaise = toPaise(input.monthlyBudgetInr);
    }
    await db.update(households).set(patch).where(eq(households.id, hhId));
    const list = await listHouseholdsForUser(userId);
    const updated = list.find((h) => h.id === String(hhId));
    return updated ? { status: 'ok', household: updated } : { status: 'not_found' };
  } catch (error) {
    throwSanitizedDbError('updateHouseholdForUser', error);
  }
}

export async function updateHouseholdMemberRoleForUser(
  actorUserId: number,
  householdIdParam: string,
  memberIdParam: string,
  role: 'editor' | 'viewer'
): Promise<'ok' | 'forbidden' | 'not_found'> {
  const hhId = Number(householdIdParam);
  const memberId = Number(memberIdParam);
  if (!Number.isInteger(hhId) || !Number.isInteger(memberId) || hhId <= 0 || memberId <= 0) {
    return 'not_found';
  }
  try {
    const [actor] = await db
      .select()
      .from(householdMembers)
      .where(and(eq(householdMembers.householdId, hhId), eq(householdMembers.userId, actorUserId)))
      .limit(1);
    if (!actor) return 'not_found';
    if (actor.role !== 'owner') return 'forbidden';

    const updated = await db
      .update(householdMembers)
      .set({ role })
      .where(
        and(
          eq(householdMembers.id, memberId),
          eq(householdMembers.householdId, hhId),
          ne(householdMembers.role, 'owner')
        )
      )
      .returning({ id: householdMembers.id });
    return updated.length > 0 ? 'ok' : 'not_found';
  } catch (error) {
    throwSanitizedDbError('updateHouseholdMemberRoleForUser', error);
  }
}

export async function removeHouseholdMemberForUser(
  actorUserId: number,
  householdIdParam: string,
  memberIdParam: string
): Promise<'ok' | 'forbidden' | 'not_found'> {
  const hhId = Number(householdIdParam);
  const memberId = Number(memberIdParam);
  if (!Number.isInteger(hhId) || !Number.isInteger(memberId) || hhId <= 0 || memberId <= 0) {
    return 'not_found';
  }
  try {
    const [actor] = await db
      .select()
      .from(householdMembers)
      .where(and(eq(householdMembers.householdId, hhId), eq(householdMembers.userId, actorUserId)))
      .limit(1);
    if (!actor) return 'not_found';

    const [target] = await db
      .select()
      .from(householdMembers)
      .where(and(eq(householdMembers.id, memberId), eq(householdMembers.householdId, hhId)))
      .limit(1);
    if (!target) return 'not_found';
    if (target.role === 'owner') return 'forbidden';
    if (actor.role !== 'owner' && target.userId !== actorUserId) return 'forbidden';

    await db.delete(householdMembers).where(eq(householdMembers.id, memberId));
    return 'ok';
  } catch (error) {
    throwSanitizedDbError('removeHouseholdMemberForUser', error);
  }
}

// ============================================================================
// Phase 5: Weekly Crisp Digest Preview & Preferences (IST)
// ============================================================================

export interface WeeklyDigestDto {
  enabled: boolean;
  periodStart: string;
  periodEnd: string;
  thisWeekSpendInr: number;
  lastWeekSpendInr: number;
  deltaSavedInr: number; // positive = spent less than last week
  topCategories: Array<{ category: string; amountInr: number }>;
  activeLoggingDays: number;
  headline: string;
}

export async function getWeeklyDigestForUser(userId: number): Promise<WeeklyDigestDto> {
  try {
    const todayIso = getIstTodayIso();
    const todayDate = new Date(`${todayIso}T00:00:00Z`);
    const daysBack = (n: number) => {
      const dt = new Date(todayDate);
      dt.setUTCDate(dt.getUTCDate() - n);
      return getIstTodayIso(dt);
    };

    const thisStart = daysBack(6);
    const prevStart = daysBack(13);
    const prevEnd = daysBack(7);

    const [profileRow] = await db
      .select({ weeklyDigestEnabled: userProfiles.weeklyDigestEnabled })
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId))
      .limit(1);

    const rows = await db
      .select({
        txDate: transactions.txDate,
        category: transactions.category,
        amountPaise: transactions.amountPaise,
        transferKind: transactions.transferKind,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          gte(transactions.txDate, prevStart),
          lte(transactions.txDate, todayIso),
          eq(transactions.type, 'expense'),
          ne(transactions.status, 'pending'),
          ne(transactions.status, 'failed'),
          ne(transactions.transferKind, 'self_transfer'),
          ne(transactions.category, 'Investment Transfer')
        )
      );

    let thisPaise = 0;
    let prevPaise = 0;
    const catMap = new Map<string, number>();
    const activeDays = new Set<string>();

    for (const r of rows) {
      const signed = r.transferKind === 'refund' ? -Number(r.amountPaise ?? 0) : Number(r.amountPaise ?? 0);
      if (r.txDate >= thisStart) {
        thisPaise += signed;
        activeDays.add(r.txDate);
        catMap.set(r.category, (catMap.get(r.category) ?? 0) + signed);
      } else if (r.txDate <= prevEnd) {
        prevPaise += signed;
      }
    }

    const thisSpend = Math.max(0, fromPaise(thisPaise));
    const prevSpend = Math.max(0, fromPaise(prevPaise));
    const deltaSaved = roundInr(prevSpend - thisSpend);
    const topCategories = [...catMap.entries()]
      .filter(([, p]) => p > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([category, p]) => ({ category, amountInr: fromPaise(p) }));

    const headline =
      thisSpend === 0 && prevSpend === 0
        ? 'Log your first UPI expense this week to unlock your personalized summary.'
        : deltaSaved > 0
          ? `You spent ₹${Math.round(deltaSaved).toLocaleString('en-IN')} less than last week — steady momentum.`
          : deltaSaved < 0
            ? `Spending was ₹${Math.round(Math.abs(deltaSaved)).toLocaleString('en-IN')} higher than last week — no guilt, just a fresh week ahead.`
            : 'Spending matched last week almost to the rupee.';

    return {
      enabled: profileRow?.weeklyDigestEnabled ?? true,
      periodStart: thisStart,
      periodEnd: todayIso,
      thisWeekSpendInr: thisSpend,
      lastWeekSpendInr: prevSpend,
      deltaSavedInr: deltaSaved,
      topCategories,
      activeLoggingDays: activeDays.size,
      headline,
    };
  } catch (error) {
    throwSanitizedDbError('getWeeklyDigestForUser', error);
  }
}

export async function updateDigestPreferenceForUser(
  userId: number,
  enabled: boolean
): Promise<boolean> {
  try {
    await db
      .update(userProfiles)
      .set({ weeklyDigestEnabled: enabled, updatedAt: new Date() })
      .where(eq(userProfiles.userId, userId));
    return enabled;
  } catch (error) {
    throwSanitizedDbError('updateDigestPreferenceForUser', error);
  }
}

