import { z } from 'zod';
import { isValidCalendarDate, roundInr } from '../utils/spendy.ts';

export const EXPENSE_CATEGORIES_ZOD = z.enum([
  'Groceries',
  'Food & Dining',
  'Commute & Fuel',
  'Entertainment',
  'Shopping',
  'Rent & Bills',
]);

export const ALL_CATEGORIES_ZOD = z.enum([
  'Groceries',
  'Food & Dining',
  'Commute & Fuel',
  'Entertainment',
  'Shopping',
  'Rent & Bills',
  'Salary & Income',
  'Investment Transfer',
]);

export const PAYMENT_RAILS_ZOD = z.enum([
  'GPay UPI',
  'PhonePe UPI',
  'Paytm UPI',
  'BHIM UPI',
  'Amazon Pay UPI',
  'CRED UPI',
  'UPI Lite',
  'IMPS',
  'NEFT',
  'RTGS',
  'Credit Card',
  'Debit Card',
  'Net Banking',
  'Bank Transfer',
]);

export const TRANSACTION_STATUS_ZOD = z.enum(['settled', 'pending', 'failed', 'reversed']);
export const TRANSFER_KIND_ZOD = z.enum(['merchant', 'p2p', 'self_transfer', 'refund']);
export const TRANSACTION_SOURCE_ZOD = z.enum([
  'manual',
  'sms_paste',
  'csv_import',
  'pdf_import',
  'share_target',
  'aa_feed',
  'recurring',
  'investment_topup',
]);

export const ASSET_TYPES_ZOD = z.enum([
  'Mutual Fund SIP',
  'Index ETF',
  'PPF / Debt',
  'Digital Gold',
]);

export const GOAL_CATEGORIES_ZOD = z.enum([
  'Emergency',
  'Travel',
  'Tech',
  'Home',
  'Education',
  'Custom',
]);

const UPI_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,63}@[a-zA-Z0-9][a-zA-Z0-9.-]{1,31}$/;
const UTR_REGEX = /^\d{12}$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_REGEX = /^\d{4}-\d{2}$/;
const IDEMPOTENCY_REGEX = /^[a-zA-Z0-9:_-]{8,128}$/;

const calendarDateSchema = z
  .string()
  .trim()
  .regex(DATE_REGEX, 'Date must be YYYY-MM-DD')
  .refine(isValidCalendarDate, 'Date is not a valid calendar date');

const hasAtMostTwoDecimals = (val: number) => Math.abs(val * 100 - Math.round(val * 100)) < 1e-6;

export const positiveInrSchema = z
  .number()
  .finite()
  .min(0.01, 'Amount must be at least ₹0.01')
  .max(10_000_000, 'Amount exceeds ₹1,00,00,000 limit')
  .refine(hasAtMostTwoDecimals, 'Amount supports at most 2 decimal places (paise)')
  .transform(roundInr);

export const nonNegativeInrSchema = z
  .number()
  .finite()
  .min(0, 'Amount cannot be negative')
  .max(10_000_000, 'Amount exceeds ₹1,00,00,000 limit')
  .refine(hasAtMostTwoDecimals, 'Amount supports at most 2 decimal places (paise)')
  .transform(roundInr);

export const portfolioInrSchema = z
  .number()
  .finite()
  .min(0, 'Amount cannot be negative')
  .max(50_000_000, 'Amount exceeds ₹5,00,00,000 limit')
  .refine(hasAtMostTwoDecimals, 'Amount supports at most 2 decimal places (paise)')
  .transform(roundInr);

export const profileUpdateSchema = z.object({
  displayName: z.string().trim().min(1).max(80),
  upiHandle: z.string().trim().min(3).max(80).regex(UPI_REGEX, 'Invalid UPI handle format'),
  bankName: z.string().trim().min(2).max(60),
  monthlyIncomeInr: nonNegativeInrSchema,
  monthlyBudgetInr: nonNegativeInrSchema,
  monthlyInvestGoalInr: nonNegativeInrSchema,
  onboardingDone: z.boolean().default(true),
  acceptedTerms: z.boolean().optional(),
});

export const accountCreateSchema = z.object({
  institutionName: z.string().trim().min(2).max(60),
  accountType: z.enum(['savings', 'upi', 'credit_card', 'investment']).default('savings'),
  upiHandle: z.string().trim().min(3).max(80).regex(UPI_REGEX, 'Invalid UPI handle format'),
  maskedNumber: z.string().trim().min(4).max(20).default('•••• 0000'),
  isPrimary: z.boolean().default(false),
});

export const transactionMutationSchema = z
  .object({
    title: z.string().trim().min(2).max(80),
    amountInr: positiveInrSchema,
    type: z.enum(['expense', 'income']),
    category: ALL_CATEGORIES_ZOD,
    upiHandle: z
      .string()
      .trim()
      .max(80)
      .refine((v) => v === '' || UPI_REGEX.test(v), 'Invalid UPI handle format'),
    rail: PAYMENT_RAILS_ZOD,
    txDate: calendarDateSchema,
    accountId: z.number().int().positive().nullable().optional(),
    utr: z
      .string()
      .trim()
      .nullable()
      .optional()
      .refine((v) => !v || UTR_REGEX.test(v), 'UTR / RRN must be 12 digits'),
    idempotencyKey: z
      .string()
      .trim()
      .nullable()
      .optional()
      .refine((v) => !v || IDEMPOTENCY_REGEX.test(v), 'Invalid idempotency key'),
    status: TRANSACTION_STATUS_ZOD.default('settled'),
    transferKind: TRANSFER_KIND_ZOD.default('merchant'),
    source: TRANSACTION_SOURCE_ZOD.default('manual'),
    note: z.string().trim().max(240).default(''),
  })
  .transform((val) => {
    const isRefund = val.transferKind === 'refund' || val.status === 'reversed';
    const resolvedType: 'expense' | 'income' = isRefund
      ? val.type
      : val.category === 'Salary & Income'
        ? 'income'
        : val.category === 'Investment Transfer'
          ? 'expense'
          : val.type;
    const resolvedCategory: z.infer<typeof ALL_CATEGORIES_ZOD> = isRefund
      ? val.category
      : resolvedType === 'income'
        ? 'Salary & Income'
        : val.category === 'Salary & Income'
          ? 'Food & Dining'
          : val.category;
    return {
      ...val,
      type: resolvedType,
      category: resolvedCategory,
      upiHandle: val.upiHandle || 'upi@bank',
      utr: val.utr ? val.utr : null,
      idempotencyKey: val.idempotencyKey ? val.idempotencyKey : null,
      accountId: val.accountId ?? null,
    };
  });

export const monthlyBudgetSchema = z.object({
  monthlyBudgetInr: nonNegativeInrSchema,
});

export const categoryBudgetSchema = z.object({
  category: EXPENSE_CATEGORIES_ZOD,
  limitInr: nonNegativeInrSchema,
});

export const goalMutationSchema = z.object({
  name: z.string().trim().min(2).max(80),
  targetInr: z
    .number()
    .finite()
    .min(1)
    .max(50_000_000)
    .refine(hasAtMostTwoDecimals, 'Amount supports at most 2 decimal places (paise)')
    .transform(roundInr),
  savedInr: portfolioInrSchema,
  targetDate: calendarDateSchema,
  category: GOAL_CATEGORIES_ZOD,
});

export const goalContributeSchema = z.object({
  addInr: z
    .number()
    .finite()
    .min(1)
    .max(50_000_000)
    .refine(hasAtMostTwoDecimals, 'Amount supports at most 2 decimal places (paise)')
    .transform(roundInr),
});

export const investmentMutationSchema = z.object({
  name: z.string().trim().min(2).max(80),
  assetType: ASSET_TYPES_ZOD,
  monthlySipInr: nonNegativeInrSchema,
  investedInr: portfolioInrSchema,
  currentValueInr: portfolioInrSchema,
});

export const investmentTopUpSchema = z.object({
  amountInr: z
    .number()
    .finite()
    .min(100)
    .max(10_000_000)
    .refine(hasAtMostTwoDecimals, 'Amount supports at most 2 decimal places (paise)')
    .transform(roundInr),
  rail: PAYMENT_RAILS_ZOD.optional(),
});

export const recurringMutationSchema = z.object({
  title: z.string().trim().min(2).max(80),
  amountInr: positiveInrSchema,
  type: z.enum(['expense', 'income']),
  category: ALL_CATEGORIES_ZOD,
  rail: PAYMENT_RAILS_ZOD,
  upiHandle: z
    .string()
    .trim()
    .max(80)
    .refine((v) => v === '' || UPI_REGEX.test(v), 'Invalid UPI handle format'),
  dueDay: z.number().finite().int().min(1).max(31),
  lastLoggedMonth: z
    .string()
    .trim()
    .refine((v) => v === '' || MONTH_REGEX.test(v), 'Invalid month format')
    .default(''),
});

export const recurringLogSchema = z.object({
  monthKey: z.string().trim().regex(MONTH_REGEX, 'Month must be YYYY-MM'),
  txDate: calendarDateSchema,
  rail: PAYMENT_RAILS_ZOD.optional(),
});

export const transactionsQuerySchema = z.object({
  monthKey: z.string().trim().regex(MONTH_REGEX).optional(),
  kind: z.enum(['all', 'expense', 'income', 'investment']).optional(),
  category: z.union([z.literal('all'), ALL_CATEGORIES_ZOD]).optional(),
  search: z.string().trim().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(250).default(100),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
});

export const analyticsQuerySchema = z.object({
  monthKey: z.string().trim().regex(MONTH_REGEX).optional(),
});

export const reportExportQuerySchema = z.object({
  format: z.enum(['summary', 'transactions']).default('summary'),
  monthKey: z.string().trim().regex(MONTH_REGEX).optional(),
});

export const authSyncSchema = z.object({
  acceptedTerms: z.boolean().optional(),
  reason: z.enum(['login', 'refresh']).optional(),
});

export const presenceHeartbeatSchema = z.object({
  online: z.boolean().default(true),
});

export const authRegisterSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name').max(80),
  email: z.string().trim().email('Enter a valid email address').max(160),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password is too long'),
  acceptedTerms: z.literal(true, {
    error: 'Please accept the Terms of Service and Privacy Policy.',
  }),
});

export const authLoginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(160),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
});

export const accountDeleteSchema = z.object({
  confirmation: z.literal('DELETE', {
    error: 'Type DELETE to permanently erase your account.',
  }),
  reason: z.string().trim().max(120).optional(),
});

export const consentCreateSchema = z.object({
  consentType: z.enum(['privacy_terms', 'aa_fi_data']),
  policyVersion: z.string().trim().min(1).max(24).default('2026-12'),
  purpose: z.string().trim().min(4).max(160),
  fiTypes: z.string().trim().max(120).default(''),
});

export const importPreviewSchema = z.object({
  fileName: z.string().trim().min(1).max(120).default('statement.csv'),
  mimeType: z.string().trim().max(80).default('text/csv'),
  csvText: z.string().min(1).max(5 * 1024 * 1024),
  accountId: z.number().int().positive().nullable().optional(),
});

export const importRowSchema = z.object({
  txDate: calendarDateSchema,
  title: z.string().trim().min(1).max(80),
  amountInr: positiveInrSchema,
  type: z.enum(['expense', 'income']),
  category: ALL_CATEGORIES_ZOD,
  upiHandle: z.string().trim().max(80).default('upi@bank'),
  rail: PAYMENT_RAILS_ZOD.default('Bank Transfer'),
  utr: z
    .string()
    .trim()
    .nullable()
    .optional()
    .refine((v) => !v || UTR_REGEX.test(v), 'UTR / RRN must be 12 digits'),
  status: TRANSACTION_STATUS_ZOD.default('settled'),
  transferKind: TRANSFER_KIND_ZOD.default('merchant'),
  externalTxnId: z.string().trim().max(128).optional(),
  note: z.string().trim().max(240).default(''),
});

export const importCommitSchema = z.object({
  fileName: z.string().trim().min(1).max(120).default('statement.csv'),
  source: z.enum(['csv_import', 'pdf_import']).default('csv_import'),
  accountId: z.number().int().positive().nullable().optional(),
  rows: z.array(importRowSchema).min(1).max(5000),
});

export const adminOverviewQuerySchema = z.object({
  filter: z.enum(['real', 'all', 'sample']).default('real'),
  search: z.string().trim().max(80).default(''),
  limit: z.coerce.number().int().min(1).max(200).default(100),
  sortBy: z
    .enum(['lastActive', 'lastLogin', 'lastLogout', 'loginCount', 'createdAt'])
    .default('lastActive'),
});

export const merchantRuleMutationSchema = z.object({
  matchPattern: z.string().trim().min(2).max(80),
  matchType: z.enum(['vpa', 'merchant']).default('merchant'),
  category: ALL_CATEGORIES_ZOD,
  rail: PAYMENT_RAILS_ZOD.nullable().optional(),
  transferKind: TRANSFER_KIND_ZOD.nullable().optional(),
});

export const categorizeMerchantsSchema = z.object({
  consentGiven: z.literal(true, {
    error: 'Explicit consent is required before sending stripped merchant names for categorization.',
  }),
  items: z
    .array(
      z.object({
        rowIndex: z.number().int().min(1).max(10000),
        merchantName: z.string().trim().min(1).max(120),
        type: z.enum(['expense', 'income']).default('expense'),
      })
    )
    .min(1)
    .max(50),
});

export const aaConsentCreateSchema = z.object({
  fipId: z.string().trim().min(2).max(40),
  fipName: z.string().trim().min(2).max(80),
  fiTypes: z.array(z.string().trim().min(2).max(32)).min(1).max(5),
  durationMonths: z.number().int().min(1).max(24).default(6),
  fetchFrequency: z.enum(['daily', 'weekly', 'on_demand']).default('daily'),
  purpose: z
    .string()
    .trim()
    .min(4)
    .max(160)
    .default('Personal expense tracking and financial health insights'),
});

export const householdCreateSchema = z.object({
  name: z.string().trim().min(2).max(60),
  monthlyBudgetInr: nonNegativeInrSchema.default(0),
});

export const householdJoinSchema = z.object({
  inviteCode: z.string().trim().min(6).max(24),
});

export const householdUpdateSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  monthlyBudgetInr: nonNegativeInrSchema.optional(),
});

export const householdMemberRoleSchema = z.object({
  role: z.enum(['editor', 'viewer']),
});

export const digestPreferencesSchema = z.object({
  weeklyDigestEnabled: z.boolean(),
});
