import { relations, sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    passwordHash: text('password_hash'),
    emailVerified: boolean('email_verified').notNull().default(false),
    authProvider: text('auth_provider').notNull().default('firebase'),
    role: text('role').notNull().default('user'), // 'user' | 'admin'
    loginCount: integer('login_count').notNull().default(1),
    tokenVersion: integer('token_version').notNull().default(1),
    tokensInvalidatedAt: timestamp('tokens_invalidated_at', { withTimezone: true }),
    isSample: boolean('is_sample').notNull().default(false),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    failedLoginAttempts: integer('failed_login_attempts').notNull().default(0),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    isOnline: boolean('is_online').notNull().default(false),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
    lastLogoutAt: timestamp('last_logout_at', { withTimezone: true }),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('users_email_lower_uq').on(sql`lower(${table.email})`),
    index('users_expires_idx').on(table.expiresAt),
    index('users_last_login_idx').on(table.lastLoginAt),
    index('users_online_idx').on(table.isOnline, table.lastSeenAt),
  ]
);

export const userProfiles = pgTable('user_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  displayName: text('display_name').notNull(),
  upiHandle: text('upi_handle').notNull(),
  bankName: text('bank_name').notNull(),
  monthlyIncomeInr: numeric('monthly_income_inr', { precision: 14, scale: 2 })
    .notNull()
    .default('0.00'),
  monthlyBudgetInr: numeric('monthly_budget_inr', { precision: 14, scale: 2 })
    .notNull()
    .default('0.00'),
  monthlyInvestGoalInr: numeric('monthly_invest_goal_inr', { precision: 14, scale: 2 })
    .notNull()
    .default('0.00'),
  onboardingDone: boolean('onboarding_done').notNull().default(false),
  weeklyDigestEnabled: boolean('weekly_digest_enabled').notNull().default(true),
  acceptedTermsAt: timestamp('accepted_terms_at', { withTimezone: true }),
  privacyPolicyVersion: text('privacy_policy_version').notNull().default('2026-12'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const accounts = pgTable(
  'accounts',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    institutionName: text('institution_name').notNull(),
    accountType: text('account_type').notNull().default('savings'),
    upiHandle: text('upi_handle').notNull(),
    maskedNumber: text('masked_number').notNull().default('•••• 0000'),
    aaStatus: text('aa_status').notNull().default('pending_consent'),
    isPrimary: boolean('is_primary').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('accounts_user_idx').on(table.userId),
    index('accounts_user_primary_idx').on(table.userId, table.isPrimary),
  ]
);

export const categories = pgTable(
  'categories',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    kind: text('kind').notNull(), // 'expense' | 'income' | 'investment'
    isEssential: boolean('is_essential').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('categories_user_name_uq').on(table.userId, table.name)]
);

export const importBatches = pgTable(
  'import_batches',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    source: text('source').notNull().default('csv_import'),
    fileName: text('file_name').notNull().default('statement.csv'),
    rowCount: integer('row_count').notNull().default(0),
    insertedCount: integer('inserted_count').notNull().default(0),
    skippedDuplicates: integer('skipped_duplicates').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('import_batches_user_created_idx').on(table.userId, table.createdAt)]
);

export const transactions = pgTable(
  'transactions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accountId: integer('account_id').references(() => accounts.id, { onDelete: 'set null' }),
    categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
    importBatchId: integer('import_batch_id').references(() => importBatches.id, {
      onDelete: 'set null',
    }),
    title: text('title').notNull(),
    amountInr: numeric('amount_inr', { precision: 14, scale: 2 }).notNull(),
    amountPaise: bigint('amount_paise', { mode: 'number' }).notNull().default(0),
    type: text('type').notNull(), // 'expense' | 'income'
    category: text('category').notNull(),
    upiHandle: text('upi_handle').notNull(),
    rail: text('rail').notNull(),
    txDate: text('tx_date').notNull(), // YYYY-MM-DD (IST)
    occurredAt: timestamp('occurred_at', { withTimezone: true }),
    utr: text('utr'),
    idempotencyKey: text('idempotency_key'),
    externalTxnId: text('external_txn_id'),
    status: text('status').notNull().default('settled'), // 'settled' | 'pending' | 'failed' | 'reversed'
    transferKind: text('transfer_kind').notNull().default('merchant'), // 'merchant' | 'p2p' | 'self_transfer' | 'refund'
    source: text('source').notNull().default('manual'), // 'manual' | 'sms_paste' | 'csv_import' | 'pdf_import' | 'share_target' | 'aa_feed' | 'recurring' | 'investment_topup'
    note: text('note').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('transactions_user_date_idx').on(table.userId, table.txDate),
    index('transactions_user_date_id_idx').on(table.userId, table.txDate, table.id),
    index('transactions_user_type_idx').on(table.userId, table.type),
    index('transactions_import_batch_idx').on(table.importBatchId),
    uniqueIndex('transactions_user_idempotency_uq')
      .on(table.userId, table.idempotencyKey)
      .where(sql`${table.idempotencyKey} IS NOT NULL AND ${table.idempotencyKey} <> ''`),
    uniqueIndex('transactions_user_utr_uq')
      .on(table.userId, table.utr)
      .where(sql`${table.utr} IS NOT NULL AND ${table.utr} <> ''`),
    uniqueIndex('transactions_account_external_uq')
      .on(table.accountId, table.externalTxnId)
      .where(sql`${table.externalTxnId} IS NOT NULL AND ${table.externalTxnId} <> ''`),
  ]
);

export const budgets = pgTable(
  'budgets',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
    category: text('category').notNull(),
    limitInr: numeric('limit_inr', { precision: 14, scale: 2 }).notNull().default('0.00'),
    limitPaise: bigint('limit_paise', { mode: 'number' }).notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('budgets_user_category_uq').on(table.userId, table.category)]
);

export const savingsGoals = pgTable(
  'savings_goals',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    targetInr: numeric('target_inr', { precision: 14, scale: 2 }).notNull(),
    targetPaise: bigint('target_paise', { mode: 'number' }).notNull().default(0),
    savedInr: numeric('saved_inr', { precision: 14, scale: 2 }).notNull().default('0.00'),
    savedPaise: bigint('saved_paise', { mode: 'number' }).notNull().default(0),
    targetDate: text('target_date').notNull(),
    category: text('category').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('savings_goals_user_idx').on(table.userId)]
);

export const investments = pgTable(
  'investments',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    assetType: text('asset_type').notNull(),
    monthlySipInr: numeric('monthly_sip_inr', { precision: 14, scale: 2 })
      .notNull()
      .default('0.00'),
    monthlySipPaise: bigint('monthly_sip_paise', { mode: 'number' }).notNull().default(0),
    investedInr: numeric('invested_inr', { precision: 14, scale: 2 }).notNull().default('0.00'),
    investedPaise: bigint('invested_paise', { mode: 'number' }).notNull().default(0),
    currentValueInr: numeric('current_value_inr', { precision: 14, scale: 2 })
      .notNull()
      .default('0.00'),
    currentValuePaise: bigint('current_value_paise', { mode: 'number' }).notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('investments_user_idx').on(table.userId)]
);

export const recurringTransactions = pgTable(
  'recurring_transactions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    amountInr: numeric('amount_inr', { precision: 14, scale: 2 }).notNull(),
    amountPaise: bigint('amount_paise', { mode: 'number' }).notNull().default(0),
    type: text('type').notNull(),
    category: text('category').notNull(),
    rail: text('rail').notNull(),
    upiHandle: text('upi_handle').notNull(),
    dueDay: integer('due_day').notNull(),
    lastLoggedMonth: text('last_logged_month').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('recurring_tx_user_idx').on(table.userId)]
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    message: text('message').notNull(),
    severity: text('severity').notNull().default('info'),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('notifications_user_read_idx').on(table.userId, table.isRead)]
);

export const financialInsights = pgTable(
  'financial_insights',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    monthKey: text('month_key').notNull(),
    insightKey: text('insight_key').notNull(),
    severity: text('severity').notNull(),
    title: text('title').notNull(),
    detail: text('detail').notNull(),
    metricLabel: text('metric_label').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('financial_insights_user_month_key_uq').on(
      table.userId,
      table.monthKey,
      table.insightKey
    ),
  ]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull().default(''),
    metadata: text('metadata').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('audit_logs_user_created_idx').on(table.userId, table.createdAt)]
);

// DPDP Act 2023 & RBI Account Aggregator consent artifacts
export const consents = pgTable(
  'consents',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    consentType: text('consent_type').notNull(), // 'privacy_terms' | 'aa_fi_data'
    policyVersion: text('policy_version').notNull().default('2026-12'),
    purpose: text('purpose').notNull(),
    status: text('status').notNull().default('active'), // 'active' | 'pending' | 'revoked' | 'expired'
    consentHandle: text('consent_handle'),
    consentId: text('consent_id'),
    fiTypes: text('fi_types').notNull().default(''),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('consents_user_idx').on(table.userId, table.status)]
);

// RBI Account Aggregator async sync job & webhook event deduplication table
export const syncJobs = pgTable(
  'sync_jobs',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    accountId: integer('account_id').references(() => accounts.id, { onDelete: 'set null' }),
    consentId: text('consent_id'),
    eventId: text('event_id').notNull().unique(),
    status: text('status').notNull().default('queued'), // 'queued' | 'processing' | 'completed' | 'failed'
    errorCode: text('error_code'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (table) => [index('sync_jobs_user_status_idx').on(table.userId, table.status)]
);

// Non-PII deletion receipt ledger (no FK to users so proof survives DPDP erasure)
export const deletionReceipts = pgTable('deletion_receipts', {
  id: serial('id').primaryKey(),
  subjectHash: text('subject_hash').notNull(),
  reason: text('reason').notNull().default('user_requested_erasure'),
  deletedTablesCount: integer('deleted_tables_count').notNull().default(0),
  deletedAt: timestamp('deleted_at', { withTimezone: true }).defaultNow().notNull(),
});

// Privacy-minimal auth session lifecycle events for real-time Admin monitoring
// (no passwords, tokens, IPs, or financial data; user-linked rows cascade on DPDP erasure)
export const authEvents = pgTable(
  'auth_events',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    eventType: text('event_type').notNull(), // 'login' | 'logout' | 'register' | 'sample_start' | 'account_deleted'
    authProvider: text('auth_provider').notNull().default('firebase'),
    isSample: boolean('is_sample').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('auth_events_created_idx').on(table.createdAt),
    index('auth_events_user_idx').on(table.userId, table.createdAt),
  ]
);

// Private per-user merchant & VPA auto-categorization dictionary (Phase 2 & 3)
export const merchantRules = pgTable(
  'merchant_rules',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    matchPattern: text('match_pattern').notNull(),
    matchType: text('match_type').notNull().default('merchant'), // 'vpa' | 'merchant'
    category: text('category').notNull(),
    rail: text('rail'),
    transferKind: text('transfer_kind'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('merchant_rules_user_pattern_uq').on(
      table.userId,
      table.matchType,
      sql`lower(${table.matchPattern})`
    ),
    index('merchant_rules_user_idx').on(table.userId),
  ]
);

// Immutable append-only audit trail for RBI Account Aggregator consent lifecycle (Phase 5)
export const aaConsentEvents = pgTable(
  'aa_consent_events',
  {
    id: serial('id').primaryKey(),
    consentId: integer('consent_id')
      .notNull()
      .references(() => consents.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    eventType: text('event_type').notNull(), // 'requested' | 'approved' | 'revoked' | 'expired' | 'sync_triggered'
    provider: text('provider').notNull().default('sandbox'),
    detail: text('detail').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('aa_consent_events_consent_idx').on(table.consentId, table.createdAt)]
);

// Shared family/couple household budget workspaces with explicit RBAC (Phase 5)
export const households = pgTable(
  'households',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    ownerUserId: integer('owner_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    monthlyBudgetPaise: bigint('monthly_budget_paise', { mode: 'number' }).notNull().default(0),
    inviteCode: text('invite_code').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('households_owner_idx').on(table.ownerUserId)]
);

export const householdMembers = pgTable(
  'household_members',
  {
    id: serial('id').primaryKey(),
    householdId: integer('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').notNull().default('viewer'), // 'owner' | 'editor' | 'viewer'
    joinedAt: timestamp('joined_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('household_members_uq').on(table.householdId, table.userId),
    index('household_members_user_idx').on(table.userId),
  ]
);

export const usersRelations = relations(users, ({ one, many }) => ({
  profile: one(userProfiles, {
    fields: [users.id],
    references: [userProfiles.userId],
  }),
  accounts: many(accounts),
  categories: many(categories),
  transactions: many(transactions),
  importBatches: many(importBatches),
  budgets: many(budgets),
  savingsGoals: many(savingsGoals),
  investments: many(investments),
  recurringTransactions: many(recurringTransactions),
  notifications: many(notifications),
  financialInsights: many(financialInsights),
  auditLogs: many(auditLogs),
  consents: many(consents),
  syncJobs: many(syncJobs),
  authEvents: many(authEvents),
  merchantRules: many(merchantRules),
  aaConsentEvents: many(aaConsentEvents),
  householdMemberships: many(householdMembers),
}));

export const userProfilesRelations = relations(userProfiles, ({ one }) => ({
  user: one(users, {
    fields: [userProfiles.userId],
    references: [users.id],
  }),
}));

export const accountsRelations = relations(accounts, ({ one, many }) => ({
  user: one(users, {
    fields: [accounts.userId],
    references: [users.id],
  }),
  transactions: many(transactions),
}));

export const categoriesRelations = relations(categories, ({ one, many }) => ({
  user: one(users, {
    fields: [categories.userId],
    references: [users.id],
  }),
  transactions: many(transactions),
  budgets: many(budgets),
}));

export const importBatchesRelations = relations(importBatches, ({ one, many }) => ({
  user: one(users, {
    fields: [importBatches.userId],
    references: [users.id],
  }),
  transactions: many(transactions),
}));

export const transactionsRelations = relations(transactions, ({ one }) => ({
  user: one(users, {
    fields: [transactions.userId],
    references: [users.id],
  }),
  account: one(accounts, {
    fields: [transactions.accountId],
    references: [accounts.id],
  }),
  categoryRef: one(categories, {
    fields: [transactions.categoryId],
    references: [categories.id],
  }),
  importBatch: one(importBatches, {
    fields: [transactions.importBatchId],
    references: [importBatches.id],
  }),
}));

export const budgetsRelations = relations(budgets, ({ one }) => ({
  user: one(users, {
    fields: [budgets.userId],
    references: [users.id],
  }),
  categoryRef: one(categories, {
    fields: [budgets.categoryId],
    references: [categories.id],
  }),
}));

export const savingsGoalsRelations = relations(savingsGoals, ({ one }) => ({
  user: one(users, {
    fields: [savingsGoals.userId],
    references: [users.id],
  }),
}));

export const investmentsRelations = relations(investments, ({ one }) => ({
  user: one(users, {
    fields: [investments.userId],
    references: [users.id],
  }),
}));

export const recurringTransactionsRelations = relations(recurringTransactions, ({ one }) => ({
  user: one(users, {
    fields: [recurringTransactions.userId],
    references: [users.id],
  }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, {
    fields: [notifications.userId],
    references: [users.id],
  }),
}));

export const financialInsightsRelations = relations(financialInsights, ({ one }) => ({
  user: one(users, {
    fields: [financialInsights.userId],
    references: [users.id],
  }),
}));

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  user: one(users, {
    fields: [auditLogs.userId],
    references: [users.id],
  }),
}));

export const consentsRelations = relations(consents, ({ one }) => ({
  user: one(users, {
    fields: [consents.userId],
    references: [users.id],
  }),
}));

export const syncJobsRelations = relations(syncJobs, ({ one }) => ({
  user: one(users, {
    fields: [syncJobs.userId],
    references: [users.id],
  }),
  account: one(accounts, {
    fields: [syncJobs.accountId],
    references: [accounts.id],
  }),
}));

export const authEventsRelations = relations(authEvents, ({ one }) => ({
  user: one(users, {
    fields: [authEvents.userId],
    references: [users.id],
  }),
}));

export const merchantRulesRelations = relations(merchantRules, ({ one }) => ({
  user: one(users, {
    fields: [merchantRules.userId],
    references: [users.id],
  }),
}));

export const aaConsentEventsRelations = relations(aaConsentEvents, ({ one }) => ({
  consent: one(consents, {
    fields: [aaConsentEvents.consentId],
    references: [consents.id],
  }),
  user: one(users, {
    fields: [aaConsentEvents.userId],
    references: [users.id],
  }),
}));

export const householdsRelations = relations(households, ({ one, many }) => ({
  owner: one(users, {
    fields: [households.ownerUserId],
    references: [users.id],
  }),
  members: many(householdMembers),
}));

export const householdMembersRelations = relations(householdMembers, ({ one }) => ({
  household: one(households, {
    fields: [householdMembers.householdId],
    references: [households.id],
  }),
  user: one(users, {
    fields: [householdMembers.userId],
    references: [users.id],
  }),
}));

