export type TransactionType = 'expense' | 'income';

export type ActivityKind = 'expense' | 'income' | 'investment';

export type ActivityFilterType = 'all' | ActivityKind;

export type ExpenseCategory =
  | 'Groceries'
  | 'Food & Dining'
  | 'Commute & Fuel'
  | 'Entertainment'
  | 'Shopping'
  | 'Rent & Bills';

export type TransactionCategory = ExpenseCategory | 'Salary & Income' | 'Investment Transfer';

export type PaymentRail =
  | 'GPay UPI'
  | 'PhonePe UPI'
  | 'Paytm UPI'
  | 'BHIM UPI'
  | 'Amazon Pay UPI'
  | 'CRED UPI'
  | 'UPI Lite'
  | 'IMPS'
  | 'NEFT'
  | 'RTGS'
  | 'Credit Card'
  | 'Debit Card'
  | 'Net Banking'
  | 'Bank Transfer';

export type TransactionStatus = 'settled' | 'pending' | 'failed' | 'reversed';

export type TransferKind = 'merchant' | 'p2p' | 'self_transfer' | 'refund';

export type TransactionSource =
  | 'manual'
  | 'sms_paste'
  | 'csv_import'
  | 'pdf_import'
  | 'share_target'
  | 'aa_feed'
  | 'recurring'
  | 'investment_topup';

export type AssetType = 'Mutual Fund SIP' | 'Index ETF' | 'PPF / Debt' | 'Digital Gold';

export type PortfolioBucket = 'Mutual Funds' | 'Stocks' | 'Fixed Deposits';

export interface SpendyProfile {
  uid?: string;
  displayName: string;
  upiHandle: string;
  bankName: string;
  monthlyIncomeInr: number;
  monthlyBudgetInr: number;
  monthlyInvestGoalInr: number;
  onboardingDone: boolean;
}

export interface SpendyTransaction {
  id: string;
  accountId?: string | null;
  title: string;
  amountInr: number;
  amountPaise?: number;
  type: TransactionType;
  category: TransactionCategory;
  upiHandle: string;
  rail: PaymentRail;
  txDate: string; // YYYY-MM-DD (IST)
  utr?: string | null;
  idempotencyKey?: string | null;
  status?: TransactionStatus;
  transferKind?: TransferKind;
  source?: TransactionSource;
  note?: string;
}

export interface SpendyCategoryBudget {
  id: string;
  category: ExpenseCategory;
  limitInr: number;
}

export interface SpendyInvestment {
  id: string;
  name: string;
  assetType: AssetType;
  monthlySipInr: number;
  investedInr: number;
  currentValueInr: number;
}

export type GoalCategory = 'Emergency' | 'Travel' | 'Tech' | 'Home' | 'Education' | 'Custom';

export interface SpendyGoal {
  id: string;
  name: string;
  targetInr: number;
  savedInr: number;
  targetDate: string; // YYYY-MM-DD
  category: GoalCategory;
}

export interface SpendyRecurringItem {
  id: string;
  title: string;
  amountInr: number;
  type: TransactionType;
  category: TransactionCategory;
  rail: PaymentRail;
  upiHandle: string;
  dueDay: number; // 1..31
  lastLoggedMonth: string; // '' or YYYY-MM
}

export interface StreakState {
  days: number;
  lastLoggedDate: string;
}

// Primary 5 expense categories featured in the Expense Tracking flow
export const PRIMARY_EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Groceries',
  'Food & Dining',
  'Commute & Fuel',
  'Entertainment',
  'Shopping',
];

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  ...PRIMARY_EXPENSE_CATEGORIES,
  'Rent & Bills',
];

export const ALL_CATEGORIES: TransactionCategory[] = [
  ...EXPENSE_CATEGORIES,
  'Salary & Income',
  'Investment Transfer',
];

export const CATEGORY_LABELS: Record<TransactionCategory, string> = {
  Groceries: 'Groceries',
  'Food & Dining': 'Food & Dining',
  'Commute & Fuel': 'Commute',
  Entertainment: 'Entertainment',
  Shopping: 'Shopping',
  'Rent & Bills': 'Rent & Bills',
  'Salary & Income': 'Salary & Income',
  'Investment Transfer': 'Investment Transfer',
};

export const ASSET_TYPE_TO_BUCKET: Record<AssetType, PortfolioBucket> = {
  'Mutual Fund SIP': 'Mutual Funds',
  'Index ETF': 'Stocks',
  'PPF / Debt': 'Fixed Deposits',
  'Digital Gold': 'Fixed Deposits',
};

export const BUCKET_TO_ASSET_TYPE: Record<PortfolioBucket, AssetType> = {
  'Mutual Funds': 'Mutual Fund SIP',
  Stocks: 'Index ETF',
  'Fixed Deposits': 'PPF / Debt',
};

export const PORTFOLIO_BUCKETS: PortfolioBucket[] = [
  'Mutual Funds',
  'Stocks',
  'Fixed Deposits',
];

export const PAYMENT_RAILS: PaymentRail[] = [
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
];

export const TRANSACTION_STATUSES: TransactionStatus[] = [
  'settled',
  'pending',
  'failed',
  'reversed',
];

export const TRANSFER_KINDS: TransferKind[] = [
  'merchant',
  'p2p',
  'self_transfer',
  'refund',
];

export const TRANSACTION_SOURCES: TransactionSource[] = [
  'manual',
  'sms_paste',
  'csv_import',
  'pdf_import',
  'share_target',
  'aa_feed',
  'recurring',
  'investment_topup',
];

export const ASSET_TYPES: AssetType[] = [
  'Mutual Fund SIP',
  'Index ETF',
  'PPF / Debt',
  'Digital Gold',
];

export const GOAL_CATEGORIES: GoalCategory[] = [
  'Emergency',
  'Travel',
  'Tech',
  'Home',
  'Education',
  'Custom',
];

// Synchronized with server Zod validation
export const SPENDY_CONSTRAINTS = {
  NAME_MIN: 1,
  NAME_MAX: 80,
  TITLE_MIN: 2,
  TITLE_MAX: 80,
  UPI_MIN: 3,
  UPI_MAX: 80,
  UPI_PATTERN: /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,63}@[a-zA-Z0-9][a-zA-Z0-9.-]{1,31}$/,
  UTR_PATTERN: /^\d{12}$/,
  BANK_MIN: 2,
  BANK_MAX: 60,
  DATE_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
  AMOUNT_MIN: 0.01,
  AMOUNT_MAX: 10_000_000,
  PORTFOLIO_MAX: 50_000_000,
};

export function toPaise(amountInr: number | string | null | undefined): number {
  const num = Number(amountInr ?? 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function fromPaise(paise: number | string | null | undefined): number {
  const num = Number(paise ?? 0);
  if (!Number.isFinite(num)) return 0;
  return Number((Math.round(num) / 100).toFixed(2));
}

export function roundInr(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Number(value.toFixed(2));
}

export function isValidCalendarDate(isoDate: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export const SEED_PROFILE: SpendyProfile = {
  displayName: 'Aarav Mehta',
  upiHandle: 'aarav@upi',
  bankName: 'HDFC Bank Savings',
  monthlyIncomeInr: 95000,
  monthlyBudgetInr: 35000,
  monthlyInvestGoalInr: 30000,
  onboardingDone: false,
};

export const SEED_STREAK: StreakState = {
  days: 5,
  lastLoggedDate: '2026-12-15',
};

export const SEED_CATEGORY_BUDGETS: SpendyCategoryBudget[] = [
  { id: 'b-groceries', category: 'Groceries', limitInr: 7000 },
  { id: 'b-food', category: 'Food & Dining', limitInr: 6500 },
  { id: 'b-commute', category: 'Commute & Fuel', limitInr: 3500 },
  { id: 'b-entertainment', category: 'Entertainment', limitInr: 3000 },
  { id: 'b-shopping', category: 'Shopping', limitInr: 5000 },
  { id: 'b-rent', category: 'Rent & Bills', limitInr: 10000 },
];

export const SEED_TRANSACTIONS: SpendyTransaction[] = [
  {
    id: 'tx-salary-1',
    title: 'Monthly Salary Credit',
    amountInr: 95000,
    type: 'income',
    category: 'Salary & Income',
    upiHandle: 'payroll@techcorp.in',
    rail: 'Bank Transfer',
    txDate: '2026-12-01',
  },
  {
    id: 'tx-sip-1',
    title: 'Nifty 50 Index SIP',
    amountInr: 15000,
    type: 'expense',
    category: 'Investment Transfer',
    upiHandle: 'groww.sip@axisbank',
    rail: 'GPay UPI',
    txDate: '2026-12-05',
  },
  {
    id: 'tx-sip-2',
    title: 'Parag Parikh Flexi Cap SIP',
    amountInr: 10000,
    type: 'expense',
    category: 'Investment Transfer',
    upiHandle: 'coin.zerodha@hdfcbank',
    rail: 'PhonePe UPI',
    txDate: '2026-12-07',
  },
  {
    id: 'tx-groceries-1',
    title: 'Zepto Daily Groceries',
    amountInr: 2450,
    type: 'expense',
    category: 'Groceries',
    upiHandle: 'zepto@icici',
    rail: 'PhonePe UPI',
    txDate: '2026-12-11',
  },
  {
    id: 'tx-zomato-1',
    title: 'Zomato Dinner Bowl',
    amountInr: 480,
    type: 'expense',
    category: 'Food & Dining',
    upiHandle: 'zomato@hdfcbank',
    rail: 'GPay UPI',
    txDate: '2026-12-12',
  },
  {
    id: 'tx-metro-1',
    title: 'Namma Metro Recharge',
    amountInr: 600,
    type: 'expense',
    category: 'Commute & Fuel',
    upiHandle: 'metro.blr@sbi',
    rail: 'BHIM UPI',
    txDate: '2026-12-13',
  },
  {
    id: 'tx-coffee-1',
    title: 'Third Wave Cold Brew',
    amountInr: 390,
    type: 'expense',
    category: 'Food & Dining',
    upiHandle: 'thirdwave@paytm',
    rail: 'GPay UPI',
    txDate: '2026-12-13',
  },
  {
    id: 'tx-uniqlo-1',
    title: 'Uniqlo Oversized Tee',
    amountInr: 1990,
    type: 'expense',
    category: 'Shopping',
    upiHandle: 'uniqlo.in@hdfcbank',
    rail: 'GPay UPI',
    txDate: '2026-12-14',
  },
  {
    id: 'tx-bms-1',
    title: 'BookMyShow IMAX Pass',
    amountInr: 1140,
    type: 'expense',
    category: 'Entertainment',
    upiHandle: 'bms@axisbank',
    rail: 'Paytm UPI',
    txDate: '2026-12-14',
  },
  {
    id: 'tx-instamart-1',
    title: 'Swiggy Instamart Basket',
    amountInr: 1450,
    type: 'expense',
    category: 'Groceries',
    upiHandle: 'swiggy@icici',
    rail: 'PhonePe UPI',
    txDate: '2026-12-15',
  },
  {
    id: 'tx-wifi-1',
    title: 'ACT Fibernet & Power Bill',
    amountInr: 3800,
    type: 'expense',
    category: 'Rent & Bills',
    upiHandle: 'actcorp@okaxis',
    rail: 'GPay UPI',
    txDate: '2026-12-15',
  },
];

export const SEED_INVESTMENTS: SpendyInvestment[] = [
  {
    id: 'inv-nifty',
    name: 'UTI Nifty 50 Index Fund',
    assetType: 'Mutual Fund SIP',
    monthlySipInr: 15000,
    investedInr: 38000,
    currentValueInr: 45000,
  },
  {
    id: 'inv-stocks',
    name: 'Tata Motors & HDFC Equity',
    assetType: 'Index ETF',
    monthlySipInr: 3500,
    investedInr: 10800,
    currentValueInr: 12500,
  },
  {
    id: 'inv-fd',
    name: 'SBI 1-Year Fixed Deposit',
    assetType: 'PPF / Debt',
    monthlySipInr: 2000,
    investedInr: 18500,
    currentValueInr: 20000,
  },
];

export const SEED_GOALS: SpendyGoal[] = [
  {
    id: 'goal-travel',
    name: 'Travel Abroad',
    targetInr: 120000,
    savedInr: 72000,
    targetDate: '2027-08-15',
    category: 'Travel',
  },
  {
    id: 'goal-tech',
    name: 'MacBook Upgrade',
    targetInr: 90000,
    savedInr: 80100,
    targetDate: '2027-03-31',
    category: 'Tech',
  },
  {
    id: 'goal-emergency',
    name: 'Emergency Reserve',
    targetInr: 150000,
    savedInr: 96000,
    targetDate: '2027-06-30',
    category: 'Emergency',
  },
];

export const SEED_RECURRING: SpendyRecurringItem[] = [
  {
    id: 'rec-rent',
    title: 'House Rent & Maintenance',
    amountInr: 10000,
    type: 'expense',
    category: 'Rent & Bills',
    rail: 'GPay UPI',
    upiHandle: 'society@okicici',
    dueDay: 5,
    lastLoggedMonth: '',
  },
  {
    id: 'rec-sip-nifty',
    title: 'Nifty 50 Auto-SIP',
    amountInr: 15000,
    type: 'expense',
    category: 'Investment Transfer',
    rail: 'GPay UPI',
    upiHandle: 'groww.sip@axisbank',
    dueDay: 10,
    lastLoggedMonth: '2026-12',
  },
  {
    id: 'rec-fibernet',
    title: 'ACT Fibernet Fiber Plan',
    amountInr: 1179,
    type: 'expense',
    category: 'Rent & Bills',
    rail: 'PhonePe UPI',
    upiHandle: 'actcorp@okaxis',
    dueDay: 22,
    lastLoggedMonth: '',
  },
];

const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const istDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function getIstTodayIso(date = new Date()): string {
  return istDateFormatter.format(date);
}

export function getIstMonthKey(date = new Date()): string {
  return getIstTodayIso(date).slice(0, 7);
}

export function getIstMonthCalendarContext(date = new Date()): {
  monthKey: string;
  monthShort: string;
  daysLeftInMonth: number;
  todayIso: string;
} {
  const todayIso = getIstTodayIso(date);
  const year = Number(todayIso.slice(0, 4));
  const monthIdx = Number(todayIso.slice(5, 7)) - 1;
  const day = Number(todayIso.slice(8, 10));
  const totalDays = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
  return {
    monthKey: todayIso.slice(0, 7),
    monthShort: MONTH_SHORT_NAMES[monthIdx] ?? 'Jan',
    daysLeftInMonth: Math.max(1, totalDays - day + 1),
    todayIso,
  };
}

export function getLocalTodayIso(date = new Date()): string {
  return getIstTodayIso(date);
}

export function getLocalMonthKey(date = new Date()): string {
  return getIstMonthKey(date);
}

export function getMonthCalendarContext(date = new Date()): {
  monthKey: string;
  monthShort: string;
  daysLeftInMonth: number;
  todayIso: string;
} {
  return getIstMonthCalendarContext(date);
}

export function getTrailingMonths(
  referenceMonthKey: string,
  count = 3
): { monthKey: string; monthLabel: string; year: number }[] {
  const match = /^(\d{4})-(\d{2})$/.exec(referenceMonthKey.trim());
  const baseYear = match ? Number(match[1]) : new Date().getFullYear();
  const baseMonthIdx = match ? Math.max(0, Math.min(11, Number(match[2]) - 1)) : new Date().getMonth();

  const months: { monthKey: string; monthLabel: string; year: number }[] = [];
  for (let offset = count - 1; offset >= 0; offset--) {
    const d = new Date(baseYear, baseMonthIdx - offset, 1);
    const y = d.getFullYear();
    const mIdx = d.getMonth();
    months.push({
      monthKey: `${y}-${String(mIdx + 1).padStart(2, '0')}`,
      monthLabel: MONTH_SHORT_NAMES[mIdx] ?? 'Jan',
      year: y,
    });
  }
  return months;
}

export function getHalfYearWindow(
  referenceMonthKey: string
): { monthKey: string; monthLabel: string; year: number; isProjected: boolean }[] {
  const match = /^(\d{4})-(\d{2})$/.exec(referenceMonthKey.trim());
  const baseYear = match ? Number(match[1]) : new Date().getFullYear();
  const baseMonthIdx = match ? Math.max(0, Math.min(11, Number(match[2]) - 1)) : new Date().getMonth();

  // 4 actual months (-3, -2, -1, 0) + 2 projected months (+1, +2)
  const offsets = [-3, -2, -1, 0, 1, 2];
  return offsets.map((offset) => {
    const d = new Date(baseYear, baseMonthIdx + offset, 1);
    const y = d.getFullYear();
    const mIdx = d.getMonth();
    return {
      monthKey: `${y}-${String(mIdx + 1).padStart(2, '0')}`,
      monthLabel: MONTH_SHORT_NAMES[mIdx] ?? 'Jan',
      year: y,
      isProjected: offset > 0,
    };
  });
}

export function buildCubicSplineSegments(
  points: { x: number; y: number }[],
  tension = 0.22
): { startX: number; startY: number; cp1x: number; cp1y: number; cp2x: number; cp2y: number; endX: number; endY: number }[] {
  if (points.length < 2) return [];
  const segments: {
    startX: number;
    startY: number;
    cp1x: number;
    cp1y: number;
    cp2x: number;
    cp2y: number;
    endX: number;
    endY: number;
  }[] = [];

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = p1.y + (p2.y - p0.y) * tension;
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = p2.y - (p3.y - p1.y) * tension;

    segments.push({
      startX: p1.x,
      startY: p1.y,
      cp1x,
      cp1y,
      cp2x,
      cp2y,
      endX: p2.x,
      endY: p2.y,
    });
  }
  return segments;
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey.trim());
  const baseYear = match ? Number(match[1]) : new Date().getFullYear();
  const baseMonthIdx = match ? Math.max(0, Math.min(11, Number(match[2]) - 1)) : new Date().getMonth();
  const shifted = new Date(baseYear, baseMonthIdx + deltaMonths, 1);
  return `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey.trim());
  if (!match) return monthKey;
  const year = Number(match[1]);
  const monthIdx = Math.max(0, Math.min(11, Number(match[2]) - 1));
  return `${MONTH_SHORT_NAMES[monthIdx] ?? 'Jan'} ${year}`;
}

export function getMonthContextForKey(
  selectedMonthKey: string,
  now = new Date()
): {
  monthKey: string;
  monthShort: string;
  monthLabel: string;
  isCurrentMonth: boolean;
  isPastMonth: boolean;
  daysLeftInMonth: number;
  defaultTxDate: string;
} {
  const currentCtx = getMonthCalendarContext(now);
  const safeKey = /^\d{4}-\d{2}$/.test(selectedMonthKey) ? selectedMonthKey : currentCtx.monthKey;
  const match = /^(\d{4})-(\d{2})$/.exec(safeKey)!;
  const year = Number(match[1]);
  const monthIdx = Math.max(0, Math.min(11, Number(match[2]) - 1));
  const totalDays = new Date(year, monthIdx + 1, 0).getDate();
  const isCurrentMonth = safeKey === currentCtx.monthKey;
  const isPastMonth = safeKey < currentCtx.monthKey;

  return {
    monthKey: safeKey,
    monthShort: MONTH_SHORT_NAMES[monthIdx] ?? 'Jan',
    monthLabel: `${MONTH_SHORT_NAMES[monthIdx] ?? 'Jan'} ${year}`,
    isCurrentMonth,
    isPastMonth,
    daysLeftInMonth: isCurrentMonth ? currentCtx.daysLeftInMonth : isPastMonth ? 1 : totalDays,
    defaultTxDate: isCurrentMonth
      ? currentCtx.todayIso
      : `${safeKey}-${String(totalDays).padStart(2, '0')}`,
  };
}

export function shiftDemoTransactionsToMonth(targetMonthKey: string): SpendyTransaction[] {
  if (!/^\d{4}-\d{2}$/.test(targetMonthKey)) return SEED_TRANSACTIONS;
  const prevMonthKey = shiftMonthKey(targetMonthKey, -1);
  const currentMonthTxs = SEED_TRANSACTIONS.map((tx) => ({
    ...tx,
    txDate: `${targetMonthKey}-${tx.txDate.slice(8, 10)}`,
  }));
  const prevMonthTxs: SpendyTransaction[] = [
    {
      id: 'tx-prev-salary',
      title: 'Monthly Salary Credit',
      amountInr: 95000,
      type: 'income',
      category: 'Salary & Income',
      upiHandle: 'payroll@techcorp.in',
      rail: 'Bank Transfer',
      txDate: `${prevMonthKey}-01`,
    },
    {
      id: 'tx-prev-sip',
      title: 'Nifty 50 Index SIP',
      amountInr: 15000,
      type: 'expense',
      category: 'Investment Transfer',
      upiHandle: 'groww.sip@axisbank',
      rail: 'GPay UPI',
      txDate: `${prevMonthKey}-05`,
    },
    {
      id: 'tx-prev-rent',
      title: 'Apartment Rent & Utilities',
      amountInr: 10200,
      type: 'expense',
      category: 'Rent & Bills',
      upiHandle: 'society@okicici',
      rail: 'GPay UPI',
      txDate: `${prevMonthKey}-06`,
    },
    {
      id: 'tx-prev-groceries',
      title: 'BigBasket Monthly Basket',
      amountInr: 4100,
      type: 'expense',
      category: 'Groceries',
      upiHandle: 'bigbasket@icici',
      rail: 'PhonePe UPI',
      txDate: `${prevMonthKey}-14`,
    },
  ];
  return [...currentMonthTxs, ...prevMonthTxs];
}

export function shiftDemoRecurringToMonth(targetMonthKey: string): SpendyRecurringItem[] {
  if (!/^\d{4}-\d{2}$/.test(targetMonthKey)) return SEED_RECURRING;
  return SEED_RECURRING.map((item) => ({
    ...item,
    lastLoggedMonth: item.lastLoggedMonth ? targetMonthKey : '',
  }));
}

export function formatInr(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const paise = Math.round(safe * 100);
  const absPaise = Math.abs(paise);
  const hasPaise = absPaise % 100 !== 0;
  const absFormatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: hasPaise ? 2 : 0,
  }).format(absPaise / 100);
  return paise < 0 ? `-₹${absFormatted}` : `₹${absFormatted}`;
}

export function formatDisplayDate(isoDate: string, includeYear = false): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  const year = Number(match[1]);
  const monthIdx = Math.max(0, Math.min(11, Number(match[2]) - 1));
  const day = Number(match[3]);
  const monthName = MONTH_SHORT_NAMES[monthIdx] ?? 'Jan';
  return includeYear ? `${day} ${monthName} ${year}` : `${day} ${monthName}`;
}

export function formatScorePoints(delta: number): string {
  const sign = delta >= 0 ? '+' : '';
  const unit = Math.abs(delta) === 1 ? 'pt' : 'pts';
  return `${sign}${delta} ${unit}`;
}

export function getNiceAxisTicks(
  rawMin: number,
  rawMax: number
): { min: number; mid: number; max: number } {
  const safeMin = Math.max(0, Number.isFinite(rawMin) ? rawMin : 0);
  const safeMax = Number.isFinite(rawMax) ? rawMax : 0;
  if (safeMax <= 0) {
    return { min: 0, mid: 500, max: 1000 };
  }
  const span = Math.max(1, safeMax - safeMin);
  const roughStep = span / 2;
  const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const residual = roughStep / magnitude;
  const niceFactor = residual <= 1 ? 1 : residual <= 2 ? 2 : residual <= 2.5 ? 2.5 : residual <= 5 ? 5 : 10;
  const step = niceFactor * magnitude;
  const min = Math.max(0, Math.floor(safeMin / step) * step);
  const max = Math.max(min + step * 2, Math.ceil(safeMax / step) * step);
  const mid = (min + max) / 2;
  return { min, mid, max };
}

export function advanceLoggingStreak(current: StreakState, todayIso: string): StreakState {
  if (!SPENDY_CONSTRAINTS.DATE_PATTERN.test(todayIso)) {
    return current;
  }
  if (!current.lastLoggedDate) {
    return { days: Math.max(1, current.days), lastLoggedDate: todayIso };
  }
  if (current.lastLoggedDate === todayIso) {
    return current;
  }
  const prevMs = Date.parse(`${current.lastLoggedDate}T00:00:00Z`);
  const nextMs = Date.parse(`${todayIso}T00:00:00Z`);
  const diffDays = Math.round((nextMs - prevMs) / 86_400_000);
  if (diffDays === 1) {
    return { days: current.days + 1, lastLoggedDate: todayIso };
  }
  if (diffDays > 1) {
    return { days: 1, lastLoggedDate: todayIso };
  }
  return current;
}

export interface CategorySummary {
  category: ExpenseCategory;
  label: string;
  spentInr: number;
  limitInr: number;
  remainingInr: number;
  percentUsed: number;
}

export interface PortfolioBucketSummary {
  bucket: PortfolioBucket;
  assetType: AssetType;
  investedInr: number;
  currentValueInr: number;
  monthlySipInr: number;
  gainInr: number;
  holdingsCount: number;
}

export interface PerformancePoint {
  month: string;
  valueInr: number;
  investedInr: number;
  growthPercent: number;
}

export interface MonthlyComparisonPoint {
  month: string;
  budgetInr: number;
  investedInr: number;
  spentInr: number;
}

export interface HalfYearSplinePoint {
  monthKey: string;
  month: string;
  earningsInr: number;
  expensesInr: number;
  isProjected: boolean;
  hasRecordedData: boolean;
}

export interface FinancialRatios {
  savingsRatePct: number | null;
  savingsRatePrevPct: number | null;
  budgetUtilizationPct: number | null;
  incomeGrowthPct: number | null;
  expenseGrowthPct: number | null;
  savingsGrowthPct: number | null;
  essentialSpendingInr: number;
  discretionarySpendingInr: number;
  essentialRatioPct: number | null;
  discretionaryRatioPct: number | null;
  investmentAllocationPct: number | null;
  totalFinancialAssetsInr: number;
}

export interface PeriodSnapshot {
  monthKey: string;
  hasData: boolean;
  incomeInr: number;
  expensesInr: number;
  investedInr: number;
  savingsInr: number;
  cashFlowInr: number;
}

export interface HealthScoreComponent {
  id: 'savings' | 'budget' | 'spending_mix' | 'momentum';
  label: string;
  score: number;
  maxScore: number;
  detail: string;
}

export type HealthBand = 'Excellent' | 'Good' | 'Needs Attention' | 'At Risk' | 'Insufficient Data';

export interface FinancialHealthScore {
  available: boolean;
  score: number | null;
  previousScore: number | null;
  delta: number | null;
  band: HealthBand;
  reason?: string;
  components: HealthScoreComponent[];
  recommendations: string[];
}

export interface SmartInsight {
  id: string;
  severity: 'positive' | 'warning' | 'risk' | 'info';
  title: string;
  detail: string;
  metricLabel: string;
}

export interface CategoryDeltaSummary extends CategorySummary {
  prevSpentInr: number;
  momDeltaInr: number;
  momChangePct: number | null;
  isEssential: boolean;
}

export interface SpendySummary {
  activeMonthKey: string;
  previousMonthKey: string;
  threeMonthRangeLabel: string;
  halfYearRangeLabel: string;
  monthlyIncomeInr: number;
  totalSpentInr: number;
  totalSavingsInr: number;
  netCashFlowInr: number;
  isNegativeCashFlow: boolean;
  totalBalanceInr: number;
  budgetLimitInr: number;
  budgetRemainingInr: number;
  budgetUsedPercent: number;
  isOverBudget: boolean;
  safeDailySpendInr: number;
  plannedInvestDifferenceInr: number;
  investedThisMonthInr: number;
  readyToInvestInr: number;
  monthlyInvestGoalInr: number;
  investGoalPercent: number;
  totalPortfolioInvestedInr: number;
  totalPortfolioValueInr: number;
  portfolioGainInr: number;
  portfolioGainPercent: number;
  monthlySipTotalInr: number;
  previousPeriod: PeriodSnapshot;
  ratios: FinancialRatios;
  healthScore: FinancialHealthScore;
  insights: SmartInsight[];
  categorySummaries: CategoryDeltaSummary[];
  portfolioBuckets: PortfolioBucketSummary[];
  monthlyComparison: MonthlyComparisonPoint[];
  threeMonthPerformance: PerformancePoint[];
  halfYearSpline: HalfYearSplinePoint[];
}

export interface CalculateSummaryOptions {
  isCurrentMonth?: boolean;
  goals?: SpendyGoal[];
  recurringItems?: SpendyRecurringItem[];
}

export const ESSENTIAL_CATEGORIES: ReadonlySet<ExpenseCategory> = new Set([
  'Groceries',
  'Rent & Bills',
  'Commute & Fuel',
]);

export const DISCRETIONARY_CATEGORIES: ReadonlySet<ExpenseCategory> = new Set([
  'Food & Dining',
  'Entertainment',
  'Shopping',
]);

function roundPct(val: number): number {
  return Number(val.toFixed(1));
}

export function isCountableLedgerTx(tx: Pick<SpendyTransaction, 'status' | 'transferKind'>): boolean {
  if (tx.status === 'pending' || tx.status === 'failed') return false;
  if (tx.transferKind === 'self_transfer') return false;
  return true;
}

export function isRefundLedgerTx(tx: Pick<SpendyTransaction, 'status' | 'transferKind'>): boolean {
  return tx.transferKind === 'refund' || tx.status === 'reversed';
}

function sumTransactionsPaise(txs: SpendyTransaction[]): {
  incomePaise: number;
  expensePaise: number;
  investmentPaise: number;
  byCategoryPaise: Map<ExpenseCategory, number>;
} {
  let incomePaise = 0;
  let expensePaise = 0;
  let investmentPaise = 0;
  const byCategoryPaise = new Map<ExpenseCategory, number>();

  for (const tx of txs) {
    if (!isCountableLedgerTx(tx)) continue;
    const p = Math.abs(tx.amountPaise ?? toPaise(tx.amountInr));
    if (isRefundLedgerTx(tx)) {
      if (tx.category === 'Investment Transfer') {
        investmentPaise -= p;
      } else if (tx.category !== 'Salary & Income') {
        expensePaise -= p;
        const cat = tx.category as ExpenseCategory;
        byCategoryPaise.set(cat, (byCategoryPaise.get(cat) ?? 0) - p);
      }
      continue;
    }
    const kind = getTransactionKind(tx);
    if (kind === 'income') {
      incomePaise += p;
    } else if (kind === 'investment') {
      investmentPaise += p;
    } else {
      expensePaise += p;
      const cat = tx.category as ExpenseCategory;
      byCategoryPaise.set(cat, (byCategoryPaise.get(cat) ?? 0) + p);
    }
  }

  return {
    incomePaise: Math.max(0, incomePaise),
    expensePaise: Math.max(0, expensePaise),
    investmentPaise: Math.max(0, investmentPaise),
    byCategoryPaise,
  };
}

function computePeriodSnapshot(
  transactions: SpendyTransaction[],
  monthKey: string
): PeriodSnapshot {
  const monthTxs = transactions.filter((t) => t.txDate.startsWith(monthKey));
  const totals = sumTransactionsPaise(monthTxs);
  const incomeInr = fromPaise(totals.incomePaise);
  const expensesInr = fromPaise(totals.expensePaise);
  const investedInr = fromPaise(totals.investmentPaise);
  const savingsInr = fromPaise(totals.incomePaise - totals.expensePaise);
  const cashFlowInr = fromPaise(totals.incomePaise - totals.expensePaise - totals.investmentPaise);
  return {
    monthKey,
    hasData: monthTxs.some((t) => isCountableLedgerTx(t)),
    incomeInr,
    expensesInr,
    investedInr,
    savingsInr,
    cashFlowInr,
  };
}

function evaluateHealthScore(params: {
  incomeInr: number;
  spentInr: number;
  budgetLimitInr: number;
  investedThisMonthInr: number;
  essentialInr: number;
  discretionaryInr: number;
  investmentAllocationPct: number | null;
  goals: SpendyGoal[];
  previousIncomeInr: number;
  previousSpentInr: number;
  previousEssentialInr: number;
  previousDiscretionaryInr: number;
  previousInvestedInr: number;
  hasPreviousData: boolean;
}): FinancialHealthScore {
  const {
    incomeInr,
    spentInr,
    budgetLimitInr,
    investedThisMonthInr,
    discretionaryInr,
    investmentAllocationPct,
    goals,
    previousIncomeInr,
    previousSpentInr,
    previousDiscretionaryInr,
    previousInvestedInr,
    hasPreviousData,
  } = params;

  const hasSufficientData = incomeInr > 0 && (budgetLimitInr > 0 || spentInr > 0);
  if (!hasSufficientData) {
    return {
      available: false,
      score: null,
      previousScore: null,
      delta: null,
      band: 'Insufficient Data',
      reason:
        incomeInr <= 0
          ? 'Log monthly income or set your income plan to calculate your Financial Health Score.'
          : 'Set a monthly budget or log expenses to generate your Financial Health Score.',
      components: [],
      recommendations: [
        'Add your monthly take-home income and monthly budget target to unlock health scoring.',
      ],
    };
  }

  const scoreSingleMonth = (
    mIncome: number,
    mSpent: number,
    mBudget: number,
    mInvested: number,
    mDiscretionary: number,
    allocPct: number | null,
    activeGoals: SpendyGoal[]
  ): { total: number; components: HealthScoreComponent[] } => {
    const savingsRate = ((mIncome - mSpent) / mIncome) * 100;
    const savingsScore = Math.min(35, Math.max(0, Math.round((savingsRate / 30) * 35)));

    let budgetScore = 0;
    let budgetDetail = 'No monthly budget configured';
    if (mBudget > 0) {
      const usedPct = (mSpent / mBudget) * 100;
      if (usedPct <= 85) {
        budgetScore = 30;
      } else if (usedPct <= 100) {
        budgetScore = Math.round(30 - ((usedPct - 85) / 15) * 8);
      } else {
        budgetScore = Math.max(0, Math.round(22 - ((usedPct - 100) / 50) * 22));
      }
      budgetDetail = `${usedPct.toFixed(1)}% of ${formatInr(mBudget)} budget used`;
    }

    let mixScore = 15;
    let mixDetail = 'No expenses recorded this month';
    if (mSpent > 0) {
      const discRatio = (mDiscretionary / mSpent) * 100;
      if (discRatio <= 30) {
        mixScore = 20;
      } else {
        mixScore = Math.max(0, Math.round(20 - ((discRatio - 30) / 40) * 20));
      }
      mixDetail = `${discRatio.toFixed(1)}% discretionary vs ${(100 - discRatio).toFixed(1)}% essential`;
    }

    const investSignal =
      allocPct !== null
        ? Math.min(10, Math.round((allocPct / 30) * 10))
        : mInvested > 0
          ? 7
          : 0;
    const hasGoalProgress = activeGoals.some((g) => g.savedInr > 0) ? 5 : mIncome > mSpent ? 3 : 0;
    const momentumScore = Math.min(15, investSignal + hasGoalProgress);
    const momentumDetail =
      allocPct !== null
        ? `${allocPct.toFixed(1)}% of financial assets invested`
        : mInvested > 0
          ? `${formatInr(mInvested)} invested this month`
          : 'No investments logged yet';

    const components: HealthScoreComponent[] = [
      {
        id: 'savings',
        label: 'Savings Rate (35%)',
        score: savingsScore,
        maxScore: 35,
        detail: `${savingsRate.toFixed(1)}% savings rate (30%+ benchmark)`,
      },
      {
        id: 'budget',
        label: 'Budget Discipline (30%)',
        score: budgetScore,
        maxScore: 30,
        detail: budgetDetail,
      },
      {
        id: 'spending_mix',
        label: 'Essential vs Discretionary (20%)',
        score: mixScore,
        maxScore: 20,
        detail: mixDetail,
      },
      {
        id: 'momentum',
        label: 'Investment & Reserve Momentum (15%)',
        score: momentumScore,
        maxScore: 15,
        detail: momentumDetail,
      },
    ];

    return {
      total: components.reduce((s, c) => s + c.score, 0),
      components,
    };
  };

  const current = scoreSingleMonth(
    incomeInr,
    spentInr,
    budgetLimitInr,
    investedThisMonthInr,
    discretionaryInr,
    investmentAllocationPct,
    goals
  );

  let previousScore: number | null = null;
  let delta: number | null = null;
  if (hasPreviousData && previousIncomeInr > 0) {
    const prev = scoreSingleMonth(
      previousIncomeInr,
      previousSpentInr,
      budgetLimitInr,
      previousInvestedInr,
      previousDiscretionaryInr,
      investmentAllocationPct,
      goals
    );
    previousScore = prev.total;
    delta = current.total - prev.total;
  }

  const band: HealthBand =
    current.total >= 80
      ? 'Excellent'
      : current.total >= 60
        ? 'Good'
        : current.total >= 40
          ? 'Needs Attention'
          : 'At Risk';

  const recommendations: string[] = [];
  const savingsComp = current.components[0];
  const budgetComp = current.components[1];
  const mixComp = current.components[2];
  const momentumComp = current.components[3];

  if (budgetLimitInr <= 0) {
    recommendations.push('Set a monthly budget target in Budgets to score spending discipline.');
  } else if (budgetComp.score < 22) {
    recommendations.push(
      `Living spend exceeded ${formatInr(budgetLimitInr)} — freeze non-essential categories to restore budget discipline.`
    );
  }
  if (savingsComp.score < 25) {
    recommendations.push(
      'Aim to retain at least 20–30% of monthly income before discretionary transfers.'
    );
  }
  if (mixComp.score < 14 && spentInr > 0) {
    recommendations.push(
      'Discretionary spending exceeds 40% of total outflows — trim Food & Dining or Shopping by 15–20%.'
    );
  }
  if (momentumComp.score < 10) {
    recommendations.push(
      'Allocate monthly surplus into an index SIP or emergency goal to lift long-term resilience.'
    );
  }
  if (recommendations.length === 0) {
    if (mixComp.score < mixComp.maxScore && spentInr > 0) {
      recommendations.push(
        `Overall finances look strong — trim discretionary spends slightly under 30% of outflows to reach full points.`
      );
    } else if (budgetComp.score < budgetComp.maxScore && budgetLimitInr > 0) {
      recommendations.push(
        `Strong momentum overall — keeping spend under 85% of ${formatInr(budgetLimitInr)} will unlock full budget discipline points.`
      );
    } else if (savingsComp.score < savingsComp.maxScore) {
      recommendations.push(
        'Great discipline — nudging your savings rate toward 30% will max out your Health Score.'
      );
    } else if (momentumComp.score < momentumComp.maxScore) {
      recommendations.push(
        'Strong balance across savings and spending — channel surplus cash into SIPs to lift investment momentum.'
      );
    } else {
      recommendations.push(
        'Every financial health pillar is at full score — keep up the steady savings and investing cadence.'
      );
    }
  }

  return {
    available: true,
    score: current.total,
    previousScore,
    delta,
    band,
    components: current.components,
    recommendations,
  };
}

export function calculateSpendySummary(
  profile: SpendyProfile,
  transactions: SpendyTransaction[],
  budgets: SpendyCategoryBudget[],
  investments: SpendyInvestment[],
  daysLeftInMonth = 15,
  referenceMonthKey?: string,
  options: CalculateSummaryOptions = {}
): SpendySummary {
  const safeDays = Math.max(1, Math.min(31, Math.round(daysLeftInMonth)));
  const activeMonthKey =
    referenceMonthKey && /^\d{4}-\d{2}$/.test(referenceMonthKey)
      ? referenceMonthKey
      : getLocalMonthKey();
  const previousMonthKey = shiftMonthKey(activeMonthKey, -1);
  const isCurrentMonth = options.isCurrentMonth ?? true;
  const goals = options.goals ?? [];
  const recurringItems = options.recurringItems ?? [];

  const activeMonthTxs = transactions.filter((t) => t.txDate.startsWith(activeMonthKey));
  const prevMonthTxs = transactions.filter((t) => t.txDate.startsWith(previousMonthKey));

  const activeTotals = sumTransactionsPaise(activeMonthTxs);
  const prevTotals = sumTransactionsPaise(prevMonthTxs);

  const recordedIncome = fromPaise(activeTotals.incomePaise);
  const monthlyIncomeInr = isCurrentMonth
    ? Math.max(roundInr(profile.monthlyIncomeInr), recordedIncome)
    : recordedIncome;

  const totalSpentInr = fromPaise(activeTotals.expensePaise);
  const investedThisMonthInr = fromPaise(activeTotals.investmentPaise);

  // Consistent cash accounting in integer paise:
  // - totalSavingsInr = unconsumed surplus (Income - Living Expenses)
  // - netCashFlowInr / totalBalanceInr = remaining liquid cash after BOTH living expenses and investments
  const incomePaise = toPaise(monthlyIncomeInr);
  const totalSavingsInr = fromPaise(incomePaise - activeTotals.expensePaise);
  const netCashFlowInr = fromPaise(
    incomePaise - activeTotals.expensePaise - activeTotals.investmentPaise
  );
  const isNegativeCashFlow = netCashFlowInr < 0;
  const totalBalanceInr = netCashFlowInr;

  const budgetLimitInr = Math.max(0, roundInr(profile.monthlyBudgetInr));
  const budgetRemainingInr = fromPaise(toPaise(budgetLimitInr) - activeTotals.expensePaise);
  const budgetUsedPercent =
    budgetLimitInr > 0 ? Math.min(999, Math.round((totalSpentInr / budgetLimitInr) * 100)) : 0;
  const isOverBudget = budgetLimitInr > 0 && totalSpentInr > budgetLimitInr;

  const safeDailySpendInr =
    budgetRemainingInr > 0 ? Math.floor(budgetRemainingInr / safeDays) : 0;

  const plannedInvestDifferenceInr = Math.max(0, fromPaise(incomePaise - toPaise(budgetLimitInr)));
  const committedOutflowPaise = Math.max(toPaise(budgetLimitInr), activeTotals.expensePaise);
  const readyToInvestInr = Math.max(
    0,
    fromPaise(incomePaise - committedOutflowPaise - activeTotals.investmentPaise)
  );

  const monthlyInvestGoalInr = Math.max(0, roundInr(profile.monthlyInvestGoalInr));
  const investGoalPercent =
    monthlyInvestGoalInr > 0
      ? Math.min(999, Math.round((investedThisMonthInr / monthlyInvestGoalInr) * 100))
      : 0;

  const totalPortfolioInvestedInr = fromPaise(
    investments.reduce((sum, inv) => sum + toPaise(inv.investedInr), 0)
  );
  const totalPortfolioValueInr = fromPaise(
    investments.reduce((sum, inv) => sum + toPaise(inv.currentValueInr), 0)
  );
  const portfolioGainInr = fromPaise(
    toPaise(totalPortfolioValueInr) - toPaise(totalPortfolioInvestedInr)
  );
  const portfolioGainPercent =
    totalPortfolioInvestedInr > 0
      ? Number(((portfolioGainInr / totalPortfolioInvestedInr) * 100).toFixed(1))
      : 0;
  const monthlySipTotalInr = fromPaise(
    investments.reduce((sum, inv) => sum + toPaise(inv.monthlySipInr), 0)
  );

  const categorySummaries: CategoryDeltaSummary[] = EXPENSE_CATEGORIES.map((category) => {
    const spentPaise = Math.max(0, activeTotals.byCategoryPaise.get(category) ?? 0);
    const prevSpentPaise = Math.max(0, prevTotals.byCategoryPaise.get(category) ?? 0);
    const spentInr = fromPaise(spentPaise);
    const prevSpentInr = fromPaise(prevSpentPaise);
    const limitInr = roundInr(budgets.find((b) => b.category === category)?.limitInr ?? 0);
    const remainingInr = fromPaise(toPaise(limitInr) - spentPaise);
    const percentUsed =
      limitInr > 0 ? Math.min(999, Math.round((spentInr / limitInr) * 100)) : spentInr > 0 ? 100 : 0;
    const momDeltaInr = fromPaise(spentPaise - prevSpentPaise);
    const momChangePct =
      prevSpentInr > 0 ? roundPct(((spentInr - prevSpentInr) / prevSpentInr) * 100) : null;

    return {
      category,
      label: CATEGORY_LABELS[category],
      spentInr,
      limitInr,
      remainingInr,
      percentUsed,
      prevSpentInr,
      momDeltaInr,
      momChangePct,
      isEssential: ESSENTIAL_CATEGORIES.has(category),
    };
  });

  const previousPeriod = computePeriodSnapshot(transactions, previousMonthKey);

  let essentialPaise = 0;
  let discretionaryPaise = 0;
  let prevEssentialPaise = 0;
  let prevDiscretionaryPaise = 0;
  for (const cat of EXPENSE_CATEGORIES) {
    const curVal = Math.max(0, activeTotals.byCategoryPaise.get(cat) ?? 0);
    const prevVal = Math.max(0, prevTotals.byCategoryPaise.get(cat) ?? 0);
    if (ESSENTIAL_CATEGORIES.has(cat)) {
      essentialPaise += curVal;
      prevEssentialPaise += prevVal;
    } else {
      discretionaryPaise += curVal;
      prevDiscretionaryPaise += prevVal;
    }
  }
  const essentialSpendingInr = fromPaise(essentialPaise);
  const discretionarySpendingInr = fromPaise(discretionaryPaise);
  const prevEssentialInr = fromPaise(prevEssentialPaise);
  const prevDiscretionaryInr = fromPaise(prevDiscretionaryPaise);

  const savingsRatePct =
    monthlyIncomeInr > 0 ? roundPct((totalSavingsInr / monthlyIncomeInr) * 100) : null;
  const savingsRatePrevPct =
    previousPeriod.hasData && previousPeriod.incomeInr > 0
      ? roundPct((previousPeriod.savingsInr / previousPeriod.incomeInr) * 100)
      : null;
  const budgetUtilizationPct =
    budgetLimitInr > 0 ? roundPct((totalSpentInr / budgetLimitInr) * 100) : null;
  const incomeGrowthPct =
    previousPeriod.hasData && previousPeriod.incomeInr > 0
      ? roundPct(((monthlyIncomeInr - previousPeriod.incomeInr) / previousPeriod.incomeInr) * 100)
      : null;
  const expenseGrowthPct =
    previousPeriod.hasData && previousPeriod.expensesInr > 0
      ? roundPct(((totalSpentInr - previousPeriod.expensesInr) / previousPeriod.expensesInr) * 100)
      : null;
  const savingsGrowthPct =
    previousPeriod.hasData && previousPeriod.savingsInr > 0
      ? roundPct(((totalSavingsInr - previousPeriod.savingsInr) / previousPeriod.savingsInr) * 100)
      : null;
  const essentialRatioPct =
    totalSpentInr > 0 ? roundPct((essentialSpendingInr / totalSpentInr) * 100) : null;
  const discretionaryRatioPct =
    totalSpentInr > 0 ? roundPct((discretionarySpendingInr / totalSpentInr) * 100) : null;

  const liquidCashForAssets = Math.max(0, netCashFlowInr);
  const totalFinancialAssetsInr = liquidCashForAssets + totalPortfolioValueInr;
  const investmentAllocationPct =
    totalFinancialAssetsInr > 0
      ? roundPct((totalPortfolioValueInr / totalFinancialAssetsInr) * 100)
      : null;

  const ratios: FinancialRatios = {
    savingsRatePct,
    savingsRatePrevPct,
    budgetUtilizationPct,
    incomeGrowthPct,
    expenseGrowthPct,
    savingsGrowthPct,
    essentialSpendingInr,
    discretionarySpendingInr,
    essentialRatioPct,
    discretionaryRatioPct,
    investmentAllocationPct,
    totalFinancialAssetsInr,
  };

  const healthScore = evaluateHealthScore({
    incomeInr: monthlyIncomeInr,
    spentInr: totalSpentInr,
    budgetLimitInr,
    investedThisMonthInr,
    essentialInr: essentialSpendingInr,
    discretionaryInr: discretionarySpendingInr,
    investmentAllocationPct,
    goals,
    previousIncomeInr: previousPeriod.incomeInr,
    previousSpentInr: previousPeriod.expensesInr,
    previousEssentialInr: prevEssentialInr,
    previousDiscretionaryInr: prevDiscretionaryInr,
    previousInvestedInr: previousPeriod.investedInr,
    hasPreviousData: previousPeriod.hasData,
  });

  // Generate strictly data-backed insights from real calculations (zero generic static tips)
  const insights: SmartInsight[] = [];

  if (isNegativeCashFlow) {
    insights.push({
      id: 'insight-negative-cashflow',
      severity: 'risk',
      title: 'Monthly Cash Flow Deficit',
      detail: `Living expenses (${formatInr(totalSpentInr)}) and investments (${formatInr(investedThisMonthInr)}) exceed ${formatMonthLabel(activeMonthKey)} income (${formatInr(monthlyIncomeInr)}) by ${formatInr(Math.abs(netCashFlowInr))}.`,
      metricLabel: formatInr(netCashFlowInr),
    });
  }

  if (budgetUtilizationPct !== null) {
    if (budgetUtilizationPct > 100) {
      insights.push({
        id: 'insight-budget-over',
        severity: 'risk',
        title: 'Monthly Budget Exceeded',
        detail: `You have spent ${formatInr(totalSpentInr)} against a ${formatInr(budgetLimitInr)} budget (${budgetUtilizationPct.toFixed(1)}% used) with ₹0 safe-to-spend buffer left.`,
        metricLabel: `${budgetUtilizationPct.toFixed(1)}% used`,
      });
    } else if (budgetUtilizationPct >= 80) {
      insights.push({
        id: 'insight-budget-near',
        severity: 'warning',
        title: 'Approaching Monthly Budget Ceiling',
        detail: `${budgetUtilizationPct.toFixed(1)}% of your ${formatInr(budgetLimitInr)} budget is already utilized. Keep daily spend under ${formatInr(safeDailySpendInr)}/day.`,
        metricLabel: `${budgetUtilizationPct.toFixed(1)}% used`,
      });
    } else if (totalSpentInr > 0) {
      insights.push({
        id: 'insight-budget-healthy',
        severity: 'positive',
        title: 'Budget Pacing Within Safe Zone',
        detail: `You have used ${budgetUtilizationPct.toFixed(1)}% of your ${formatInr(budgetLimitInr)} budget, leaving ${formatInr(safeDailySpendInr)}/day safe-to-spend.`,
        metricLabel: `${formatInr(budgetRemainingInr)} left`,
      });
    }
  }

  if (expenseGrowthPct !== null) {
    const absPct = Math.abs(expenseGrowthPct).toFixed(1);
    const prevLabel = formatMonthLabel(previousMonthKey);
    insights.push({
      id: 'insight-mom-expense',
      severity: expenseGrowthPct > 10 ? 'warning' : 'positive',
      title:
        expenseGrowthPct > 0
          ? `Spending Up ${absPct}% vs ${prevLabel}`
          : `Spending Down ${absPct}% vs ${prevLabel}`,
      detail: `${formatMonthLabel(activeMonthKey)} expenses total ${formatInr(totalSpentInr)} compared to ${formatInr(previousPeriod.expensesInr)} in ${prevLabel}.`,
      metricLabel: `${expenseGrowthPct > 0 ? '+' : ''}${expenseGrowthPct.toFixed(1)}%`,
    });
  }

  if (savingsRatePct !== null) {
    const ppDelta =
      savingsRatePrevPct !== null ? roundPct(savingsRatePct - savingsRatePrevPct) : null;
    insights.push({
      id: 'insight-savings-rate',
      severity: savingsRatePct >= 25 ? 'positive' : savingsRatePct >= 10 ? 'info' : 'warning',
      title: `Savings Rate at ${savingsRatePct.toFixed(1)}%`,
      detail:
        ppDelta !== null
          ? `Retained ${formatInr(totalSavingsInr)} of ${formatInr(monthlyIncomeInr)} income (${ppDelta >= 0 ? '+' : ''}${ppDelta.toFixed(1)} pp vs ${formatMonthLabel(previousMonthKey)}).`
          : `Retained ${formatInr(totalSavingsInr)} of ${formatInr(monthlyIncomeInr)} income before investments.`,
      metricLabel: `${savingsRatePct.toFixed(1)}%`,
    });
  }

  const topDiscretionary = [...categorySummaries]
    .filter((c) => !c.isEssential && c.spentInr > 0)
    .sort((a, b) => b.spentInr - a.spentInr)[0];
  if (topDiscretionary && discretionarySpendingInr > 0) {
    const save20 = Math.round(discretionarySpendingInr * 0.2);
    insights.push({
      id: 'insight-discretionary',
      severity: (discretionaryRatioPct ?? 0) > 40 ? 'warning' : 'info',
      title: `Discretionary Focus: ${topDiscretionary.label}`,
      detail: `Non-essential spend is ${formatInr(discretionarySpendingInr)} (${(discretionaryRatioPct ?? 0).toFixed(1)}% of spend), led by ${topDiscretionary.label} (${formatInr(topDiscretionary.spentInr)}). A 20% trim frees ${formatInr(save20)}/mo.`,
      metricLabel: `+${formatInr(save20)}/mo`,
    });
  }

  const pendingRec = recurringItems.filter((r) => r.lastLoggedMonth !== activeMonthKey);
  if (pendingRec.length > 0) {
    const pendingSum = pendingRec.reduce((s, r) => s + r.amountInr, 0);
    insights.push({
      id: 'insight-recurring-pending',
      severity: 'info',
      title: `${pendingRec.length} Scheduled Bill${pendingRec.length > 1 ? 's' : ''} Pending`,
      detail: `${formatInr(pendingSum)} in recurring commitments (${pendingRec.map((r) => r.title).slice(0, 2).join(', ')}) have not been logged for ${formatMonthLabel(activeMonthKey)}.`,
      metricLabel: formatInr(pendingSum),
    });
  }

  if (insights.length === 0) {
    insights.push({
      id: 'insight-empty',
      severity: 'info',
      title: 'Awaiting Monthly Activity',
      detail: `Log income, UPI expenses, or set a budget in ${formatMonthLabel(activeMonthKey)} to unlock real-time financial insights.`,
      metricLabel: 'No data',
    });
  }

  const portfolioBuckets: PortfolioBucketSummary[] = PORTFOLIO_BUCKETS.map((bucket) => {
    const matching = investments.filter((inv) => ASSET_TYPE_TO_BUCKET[inv.assetType] === bucket);
    const investedInr = matching.reduce((s, inv) => s + inv.investedInr, 0);
    const currentValueInr = matching.reduce((s, inv) => s + inv.currentValueInr, 0);
    const monthlySipInr = matching.reduce((s, inv) => s + inv.monthlySipInr, 0);
    return {
      bucket,
      assetType: BUCKET_TO_ASSET_TYPE[bucket],
      investedInr,
      currentValueInr,
      monthlySipInr,
      gainInr: currentValueInr - investedInr,
      holdingsCount: matching.length,
    };
  });

  const trailingMonths = getTrailingMonths(activeMonthKey, 3);
  const firstMonth = trailingMonths[0];
  const lastMonth = trailingMonths[trailingMonths.length - 1];
  const threeMonthRangeLabel =
    firstMonth.year === lastMonth.year
      ? `${firstMonth.monthLabel} – ${lastMonth.monthLabel} ${lastMonth.year}`
      : `${firstMonth.monthLabel} ${firstMonth.year} – ${lastMonth.monthLabel} ${lastMonth.year}`;

  // Aggregate real transaction data per trailing month (never fabricate fake bars)
  const monthlyComparison: MonthlyComparisonPoint[] = trailingMonths.map((m) => {
    const monthTxs = transactions.filter((t) => t.txDate.startsWith(m.monthKey));
    const totals = sumTransactionsPaise(monthTxs);
    const mInvested = fromPaise(totals.investmentPaise);
    const mSpent = fromPaise(totals.expensePaise);
    const isCurrent = m.monthKey === activeMonthKey;
    const hasActivity = mSpent > 0 || mInvested > 0;
    return {
      month: m.monthLabel,
      budgetInr: (isCurrent && budgetLimitInr > 0) || hasActivity ? budgetLimitInr : 0,
      investedInr: mInvested,
      spentInr: mSpent,
    };
  });

  const calcGrowth = (val: number, inv: number) =>
    inv > 0 ? Number((((val - inv) / inv) * 100).toFixed(1)) : 0;

  let threeMonthPerformance: PerformancePoint[];
  if (totalPortfolioValueInr === 0 && totalPortfolioInvestedInr === 0) {
    threeMonthPerformance = trailingMonths.map((m) => ({
      month: m.monthLabel,
      valueInr: 0,
      investedInr: 0,
      growthPercent: 0,
    }));
  } else {
    const curVal = totalPortfolioValueInr;
    const curInv = totalPortfolioInvestedInr;
    const curStep = investedThisMonthInr > 0 ? investedThisMonthInr : monthlySipTotalInr;
    const prevMonthInvTx = monthlyComparison[1]?.investedInr ?? 0;
    const prevStep = prevMonthInvTx > 0 ? prevMonthInvTx : Math.min(curInv, monthlySipTotalInr);

    const prevInv = Math.max(0, roundInr(curInv - curStep));
    const prevRatio = curInv > 0 ? curVal / curInv : 1;
    const prevVal = Math.max(0, Math.round(prevInv * Math.max(1, 1 + (prevRatio - 1) * 0.72)));

    const oldestInv = Math.max(0, roundInr(prevInv - prevStep));
    const oldestVal = Math.max(0, Math.round(oldestInv * Math.max(1, 1 + (prevRatio - 1) * 0.45)));

    threeMonthPerformance = [
      {
        month: trailingMonths[0].monthLabel,
        valueInr: oldestVal,
        investedInr: oldestInv,
        growthPercent: calcGrowth(oldestVal, oldestInv),
      },
      {
        month: trailingMonths[1].monthLabel,
        valueInr: prevVal,
        investedInr: prevInv,
        growthPercent: calcGrowth(prevVal, prevInv),
      },
      {
        month: trailingMonths[2].monthLabel,
        valueInr: curVal,
        investedInr: curInv,
        growthPercent: calcGrowth(curVal, curInv),
      },
    ];
  }

  // Half-year (4 actual months strictly from recorded data + 2 explicit projected months)
  const halfYearWindow = getHalfYearWindow(activeMonthKey);
  const firstHalf = halfYearWindow[0];
  const lastHalf = halfYearWindow[halfYearWindow.length - 1];
  const halfYearRangeLabel =
    firstHalf.year === lastHalf.year
      ? `${firstHalf.monthLabel} – ${lastHalf.monthLabel} ${lastHalf.year}`
      : `${firstHalf.monthLabel} ${firstHalf.year} – ${lastHalf.monthLabel} ${lastHalf.year}`;

  const actualPoints: HalfYearSplinePoint[] = halfYearWindow.slice(0, 4).map((m) => {
    if (m.monthKey === activeMonthKey) {
      return {
        monthKey: m.monthKey,
        month: m.monthLabel,
        earningsInr: monthlyIncomeInr,
        expensesInr: totalSpentInr,
        isProjected: false,
        hasRecordedData: monthlyIncomeInr > 0 || totalSpentInr > 0,
      };
    }

    const mTxs = transactions.filter((t) => t.txDate.startsWith(m.monthKey));
    const totals = sumTransactionsPaise(mTxs);

    return {
      monthKey: m.monthKey,
      month: m.monthLabel,
      earningsInr: fromPaise(totals.incomePaise),
      expensesInr: fromPaise(totals.expensePaise),
      isProjected: false,
      hasRecordedData: mTxs.some((t) => isCountableLedgerTx(t)),
    };
  });

  const recordedActualPoints = actualPoints.filter((p) => p.hasRecordedData);
  const hasForecastBase =
    recordedActualPoints.length > 0 && (monthlyIncomeInr > 0 || totalSpentInr > 0);
  const avgActualEarnings =
    recordedActualPoints.length > 0
      ? Math.round(
          recordedActualPoints.reduce((s, p) => s + p.earningsInr, 0) / recordedActualPoints.length
        )
      : 0;
  const avgActualExpenses =
    recordedActualPoints.length > 0
      ? Math.round(
          recordedActualPoints.reduce((s, p) => s + p.expensesInr, 0) / recordedActualPoints.length
        )
      : 0;

  const projectedPoints: HalfYearSplinePoint[] = halfYearWindow.slice(4).map((m, idx) => {
    if (!hasForecastBase) {
      return {
        monthKey: m.monthKey,
        month: m.monthLabel,
        earningsInr: 0,
        expensesInr: 0,
        isProjected: true,
        hasRecordedData: false,
      };
    }
    const earnMult = idx === 0 ? 1.02 : 1.04;
    const expAnchor =
      budgetLimitInr > 0 ? Math.round((avgActualExpenses + budgetLimitInr * 0.5) / 1.5) : avgActualExpenses;
    const expMult = idx === 0 ? 0.98 : 0.95;
    return {
      monthKey: m.monthKey,
      month: m.monthLabel,
      earningsInr: Math.round(Math.max(monthlyIncomeInr, avgActualEarnings) * earnMult),
      expensesInr: Math.round(expAnchor * expMult),
      isProjected: true,
      hasRecordedData: false,
    };
  });

  const halfYearSpline: HalfYearSplinePoint[] = [...actualPoints, ...projectedPoints];

  return {
    activeMonthKey,
    previousMonthKey,
    threeMonthRangeLabel,
    halfYearRangeLabel,
    monthlyIncomeInr,
    totalSpentInr,
    totalSavingsInr,
    netCashFlowInr,
    isNegativeCashFlow,
    totalBalanceInr,
    budgetLimitInr,
    budgetRemainingInr,
    budgetUsedPercent,
    isOverBudget,
    safeDailySpendInr,
    plannedInvestDifferenceInr,
    investedThisMonthInr,
    readyToInvestInr,
    monthlyInvestGoalInr,
    investGoalPercent,
    totalPortfolioInvestedInr,
    totalPortfolioValueInr,
    portfolioGainInr,
    portfolioGainPercent,
    monthlySipTotalInr,
    previousPeriod,
    ratios,
    healthScore,
    insights,
    categorySummaries,
    portfolioBuckets,
    monthlyComparison,
    threeMonthPerformance,
    halfYearSpline,
  };
}

export function validateTransactionInput(input: {
  title?: string;
  amountInr?: number | string;
  type?: TransactionType;
  category?: TransactionCategory;
  upiHandle?: string;
  rail?: PaymentRail;
  txDate?: string;
  utr?: string | null;
  status?: TransactionStatus;
  transferKind?: TransferKind;
  source?: TransactionSource;
  note?: string;
}): {
  valid: boolean;
  errors: Record<string, string>;
  sanitized: Omit<SpendyTransaction, 'id'>;
} {
  const title = String(input.title ?? '').trim().slice(0, SPENDY_CONSTRAINTS.TITLE_MAX);
  const rawAmount = Number(input.amountInr ?? 0);
  const amountNum = Number.isFinite(rawAmount) ? roundInr(rawAmount) : NaN;
  const rawType: TransactionType = input.type === 'income' ? 'income' : 'expense';
  const rawCategory: TransactionCategory = ALL_CATEGORIES.includes(
    input.category as TransactionCategory
  )
    ? (input.category as TransactionCategory)
    : rawType === 'income'
      ? 'Salary & Income'
      : 'Food & Dining';
  const transferKind: TransferKind = TRANSFER_KINDS.includes(input.transferKind as TransferKind)
    ? (input.transferKind as TransferKind)
    : 'merchant';
  const status: TransactionStatus = TRANSACTION_STATUSES.includes(input.status as TransactionStatus)
    ? (input.status as TransactionStatus)
    : 'settled';
  const source: TransactionSource = TRANSACTION_SOURCES.includes(input.source as TransactionSource)
    ? (input.source as TransactionSource)
    : 'manual';

  // Enforce strict invariant: refunds keep expense category for netting; standard income maps to Salary & Income
  const type: TransactionType = rawType;
  const category: TransactionCategory =
    transferKind === 'refund' || status === 'reversed'
      ? rawCategory
      : type === 'income'
        ? 'Salary & Income'
        : rawCategory === 'Salary & Income'
          ? 'Food & Dining'
          : rawCategory;
  const upiHandle = String(input.upiHandle ?? '').trim().slice(0, SPENDY_CONSTRAINTS.UPI_MAX);
  const rail: PaymentRail = PAYMENT_RAILS.includes(input.rail as PaymentRail)
    ? (input.rail as PaymentRail)
    : 'GPay UPI';
  const txDate = String(input.txDate ?? '').trim();
  const utrRaw = String(input.utr ?? '').trim();
  const note = String(input.note ?? '').trim().slice(0, 240);

  const errors: Record<string, string> = {};
  if (title.length < SPENDY_CONSTRAINTS.TITLE_MIN) {
    errors.title = 'Enter a merchant or payment title (at least 2 characters).';
  }
  if (
    !Number.isFinite(amountNum) ||
    amountNum < SPENDY_CONSTRAINTS.AMOUNT_MIN ||
    amountNum > SPENDY_CONSTRAINTS.AMOUNT_MAX
  ) {
    errors.amountInr = 'Enter a valid amount in ₹ (between ₹0.01 and ₹1,00,00,000).';
  }
  if (
    upiHandle.length > 0 &&
    (upiHandle.length < SPENDY_CONSTRAINTS.UPI_MIN || !SPENDY_CONSTRAINTS.UPI_PATTERN.test(upiHandle))
  ) {
    errors.upiHandle = 'Enter a valid UPI ID (for example, merchant@okicici) or leave blank.';
  }
  if (utrRaw.length > 0 && !SPENDY_CONSTRAINTS.UTR_PATTERN.test(utrRaw)) {
    errors.utr = 'UTR / RRN must be exactly 12 digits.';
  }
  if (!isValidCalendarDate(txDate)) {
    errors.txDate = 'Select a valid calendar date (YYYY-MM-DD).';
  }

  const safeAmount = Number.isFinite(amountNum) ? Math.max(0.01, amountNum) : 1;

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    sanitized: {
      title,
      amountInr: safeAmount,
      amountPaise: toPaise(safeAmount),
      type,
      category,
      upiHandle: upiHandle || 'upi@bank',
      rail,
      txDate,
      utr: utrRaw || null,
      status,
      transferKind,
      source,
      note,
    },
  };
}

export function validateInvestmentInput(input: {
  name?: string;
  assetType?: AssetType;
  monthlySipInr?: number | string;
  investedInr?: number | string;
  currentValueInr?: number | string;
}): {
  valid: boolean;
  errors: Record<string, string>;
  sanitized: Omit<SpendyInvestment, 'id'>;
} {
  const name = String(input.name ?? '').trim().slice(0, SPENDY_CONSTRAINTS.TITLE_MAX);
  const assetType: AssetType = ASSET_TYPES.includes(input.assetType as AssetType)
    ? (input.assetType as AssetType)
    : 'Mutual Fund SIP';
  const monthlySipInr = Math.round(Number(input.monthlySipInr ?? 0));
  const investedInr = Math.round(Number(input.investedInr ?? 0));
  const currentValueInr = Math.round(Number(input.currentValueInr ?? investedInr));

  const errors: Record<string, string> = {};
  if (name.length < SPENDY_CONSTRAINTS.TITLE_MIN) {
    errors.name = 'Enter a fund or asset name.';
  }
  if (!Number.isFinite(monthlySipInr) || monthlySipInr < 0 || monthlySipInr > SPENDY_CONSTRAINTS.AMOUNT_MAX) {
    errors.monthlySipInr = 'Enter a valid monthly SIP in ₹.';
  }
  if (!Number.isFinite(investedInr) || investedInr < 0 || investedInr > SPENDY_CONSTRAINTS.PORTFOLIO_MAX) {
    errors.investedInr = 'Enter a valid invested amount in ₹.';
  }
  if (!Number.isFinite(currentValueInr) || currentValueInr < 0 || currentValueInr > SPENDY_CONSTRAINTS.PORTFOLIO_MAX) {
    errors.currentValueInr = 'Enter a valid current value in ₹.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    sanitized: {
      name,
      assetType,
      monthlySipInr: Math.max(0, Number.isFinite(monthlySipInr) ? monthlySipInr : 0),
      investedInr: Math.max(0, Number.isFinite(investedInr) ? investedInr : 0),
      currentValueInr: Math.max(0, Number.isFinite(currentValueInr) ? currentValueInr : 0),
    },
  };
}

export function validateProfileInput(input: Partial<SpendyProfile>): {
  valid: boolean;
  errors: Record<string, string>;
  sanitized: SpendyProfile;
} {
  const displayName = String(input.displayName ?? '').trim().slice(0, SPENDY_CONSTRAINTS.NAME_MAX);
  const upiHandle = String(input.upiHandle ?? '').trim().slice(0, SPENDY_CONSTRAINTS.UPI_MAX);
  const bankName = String(input.bankName ?? '').trim().slice(0, SPENDY_CONSTRAINTS.BANK_MAX);
  const monthlyIncomeInr = Math.round(Number(input.monthlyIncomeInr ?? 0));
  const monthlyBudgetInr = Math.round(Number(input.monthlyBudgetInr ?? 0));
  const monthlyInvestGoalInr = Math.round(Number(input.monthlyInvestGoalInr ?? 0));

  const errors: Record<string, string> = {};
  if (displayName.length < SPENDY_CONSTRAINTS.NAME_MIN) {
    errors.displayName = 'Enter your name.';
  }
  if (!SPENDY_CONSTRAINTS.UPI_PATTERN.test(upiHandle)) {
    errors.upiHandle = 'Enter a valid UPI ID (for example, example@upi).';
  }
  if (bankName.length < SPENDY_CONSTRAINTS.BANK_MIN) {
    errors.bankName = 'Enter your linked bank name.';
  }
  if (!Number.isFinite(monthlyIncomeInr) || monthlyIncomeInr < 0 || monthlyIncomeInr > SPENDY_CONSTRAINTS.AMOUNT_MAX) {
    errors.monthlyIncomeInr = 'Enter a valid monthly income in ₹.';
  }
  if (!Number.isFinite(monthlyBudgetInr) || monthlyBudgetInr < 0 || monthlyBudgetInr > SPENDY_CONSTRAINTS.AMOUNT_MAX) {
    errors.monthlyBudgetInr = 'Enter a valid monthly budget in ₹.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    sanitized: {
      displayName: displayName || 'Spendy Member',
      upiHandle,
      bankName,
      monthlyIncomeInr: Math.max(0, Number.isFinite(monthlyIncomeInr) ? monthlyIncomeInr : 0),
      monthlyBudgetInr: Math.max(0, Number.isFinite(monthlyBudgetInr) ? monthlyBudgetInr : 0),
      monthlyInvestGoalInr: Math.max(
        0,
        Math.min(
          SPENDY_CONSTRAINTS.AMOUNT_MAX,
          Number.isFinite(monthlyInvestGoalInr) ? monthlyInvestGoalInr : 0
        )
      ),
      onboardingDone: Boolean(input.onboardingDone),
    },
  };
}

export function validateGoalInput(input: {
  name?: string;
  targetInr?: number | string;
  savedInr?: number | string;
  targetDate?: string;
  category?: GoalCategory;
}): {
  valid: boolean;
  errors: Record<string, string>;
  sanitized: Omit<SpendyGoal, 'id'>;
} {
  const name = String(input.name ?? '').trim().slice(0, SPENDY_CONSTRAINTS.TITLE_MAX);
  const targetInr = Math.round(Number(input.targetInr ?? 0));
  const savedInr = Math.round(Number(input.savedInr ?? 0));
  const targetDate = String(input.targetDate ?? '').trim();
  const category: GoalCategory = GOAL_CATEGORIES.includes(input.category as GoalCategory)
    ? (input.category as GoalCategory)
    : 'Custom';

  const errors: Record<string, string> = {};
  if (name.length < SPENDY_CONSTRAINTS.TITLE_MIN) {
    errors.name = 'Enter a goal name (at least 2 characters).';
  }
  if (
    !Number.isFinite(targetInr) ||
    targetInr < SPENDY_CONSTRAINTS.AMOUNT_MIN ||
    targetInr > SPENDY_CONSTRAINTS.PORTFOLIO_MAX
  ) {
    errors.targetInr = 'Enter a target amount between ₹1 and ₹5,00,00,000.';
  }
  if (
    !Number.isFinite(savedInr) ||
    savedInr < 0 ||
    savedInr > SPENDY_CONSTRAINTS.PORTFOLIO_MAX
  ) {
    errors.savedInr = 'Enter a valid saved amount in ₹.';
  }
  if (!SPENDY_CONSTRAINTS.DATE_PATTERN.test(targetDate)) {
    errors.targetDate = 'Select a valid target date (YYYY-MM-DD).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    sanitized: {
      name,
      targetInr: Number.isFinite(targetInr) ? Math.max(1, targetInr) : 1,
      savedInr: Number.isFinite(savedInr) ? Math.max(0, savedInr) : 0,
      targetDate,
      category,
    },
  };
}

export function validateRecurringInput(input: {
  title?: string;
  amountInr?: number | string;
  type?: TransactionType;
  category?: TransactionCategory;
  rail?: PaymentRail;
  upiHandle?: string;
  dueDay?: number | string;
  lastLoggedMonth?: string;
}): {
  valid: boolean;
  errors: Record<string, string>;
  sanitized: Omit<SpendyRecurringItem, 'id'>;
} {
  const title = String(input.title ?? '').trim().slice(0, SPENDY_CONSTRAINTS.TITLE_MAX);
  const amountInr = Math.round(Number(input.amountInr ?? 0));
  const type: TransactionType = input.type === 'income' ? 'income' : 'expense';
  const category: TransactionCategory = ALL_CATEGORIES.includes(input.category as TransactionCategory)
    ? (input.category as TransactionCategory)
    : type === 'income'
      ? 'Salary & Income'
      : 'Rent & Bills';
  const rail: PaymentRail = PAYMENT_RAILS.includes(input.rail as PaymentRail)
    ? (input.rail as PaymentRail)
    : 'GPay UPI';
  const upiHandle = String(input.upiHandle ?? '').trim().slice(0, SPENDY_CONSTRAINTS.UPI_MAX);
  const dueDay = Math.round(Number(input.dueDay ?? 1));
  const lastLoggedMonth = String(input.lastLoggedMonth ?? '').trim();

  const errors: Record<string, string> = {};
  if (title.length < SPENDY_CONSTRAINTS.TITLE_MIN) {
    errors.title = 'Enter a bill or SIP title (at least 2 characters).';
  }
  if (
    !Number.isFinite(amountInr) ||
    amountInr < SPENDY_CONSTRAINTS.AMOUNT_MIN ||
    amountInr > SPENDY_CONSTRAINTS.AMOUNT_MAX
  ) {
    errors.amountInr = 'Enter a valid amount between ₹1 and ₹1,00,00,000.';
  }
  if (
    upiHandle.length > 0 &&
    (upiHandle.length < SPENDY_CONSTRAINTS.UPI_MIN || !SPENDY_CONSTRAINTS.UPI_PATTERN.test(upiHandle))
  ) {
    errors.upiHandle = 'Enter a valid UPI ID or leave blank.';
  }
  if (!Number.isFinite(dueDay) || dueDay < 1 || dueDay > 31) {
    errors.dueDay = 'Enter a day of month between 1 and 31.';
  }
  if (lastLoggedMonth !== '' && !/^\d{4}-\d{2}$/.test(lastLoggedMonth)) {
    errors.lastLoggedMonth = 'Invalid month key.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    sanitized: {
      title,
      amountInr: Number.isFinite(amountInr) ? Math.max(1, amountInr) : 1,
      type,
      category,
      rail,
      upiHandle: upiHandle || 'upi@bank',
      dueDay: Number.isFinite(dueDay) ? Math.max(1, Math.min(31, dueDay)) : 1,
      lastLoggedMonth,
    },
  };
}

function formatOrdinalDay(day: number): string {
  const safeDay = Math.max(1, Math.min(31, Math.round(day)));
  const mod100 = safeDay % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${safeDay}th`;
  switch (safeDay % 10) {
    case 1:
      return `${safeDay}st`;
    case 2:
      return `${safeDay}nd`;
    case 3:
      return `${safeDay}rd`;
    default:
      return `${safeDay}th`;
  }
}

export function getRecurringDueStatus(
  item: SpendyRecurringItem,
  activeMonthKey: string,
  now = new Date()
): {
  status: 'logged' | 'due_today' | 'overdue' | 'upcoming';
  label: string;
} {
  if (item.lastLoggedMonth === activeMonthKey) {
    return { status: 'logged', label: 'Logged this month' };
  }
  const currentMonthKey = getLocalMonthKey(now);
  if (activeMonthKey < currentMonthKey) {
    return { status: 'overdue', label: `Due ${formatOrdinalDay(item.dueDay)}` };
  }
  if (activeMonthKey > currentMonthKey) {
    return { status: 'upcoming', label: `Due ${formatOrdinalDay(item.dueDay)}` };
  }
  const todayDay = now.getDate();
  if (item.dueDay === todayDay) {
    return { status: 'due_today', label: 'Due today' };
  }
  if (item.dueDay < todayDay) {
    return { status: 'overdue', label: `Due ${formatOrdinalDay(item.dueDay)}` };
  }
  const diff = item.dueDay - todayDay;
  return {
    status: 'upcoming',
    label: diff === 1 ? 'Due tomorrow' : `In ${diff} days`,
  };
}

export interface ParsedUpiAlert {
  matched: boolean;
  title: string;
  amountInr: number | null;
  type: TransactionType;
  category: TransactionCategory;
  upiHandle: string;
  rail: PaymentRail;
  utr: string;
  txDate: string;
  status: TransactionStatus;
  transferKind: TransferKind;
}

export function inferCategoryFromText(lowerText: string, type: TransactionType): TransactionCategory {
  if (type === 'income') return 'Salary & Income';
  if (/\b(sip|groww|zerodha|coin|kite|kuvera|mutual|nifty|ppf|etf|indmoney|nps)\b/.test(lowerText)) {
    return 'Investment Transfer';
  }
  if (/\b(zepto|blinkit|bigbasket|instamart|dmart|grocer|supermarket|milk|veg|fruit|jiomart|bbdaily|reliance\s*fresh)\b/.test(lowerText)) {
    return 'Groceries';
  }
  if (/\b(zomato|swiggy|cafe|coffee|third\s*wave|starbucks|restaurant|dining|biryani|pizza|burger|chai|bakery|food|tea|snacks|domino|mcdonald|kfc)\b/.test(lowerText)) {
    return 'Food & Dining';
  }
  if (/\b(uber|ola|rapido|metro|fuel|petrol|diesel|shell|hpcl|bpcl|ioc|irctc|fastag|cab|auto|train|namma|redbus|indigo)\b/.test(lowerText)) {
    return 'Commute & Fuel';
  }
  if (/\b(bookmyshow|bms|netflix|spotify|prime|hotstar|inox|pvr|cinema|movie|concert|game|steam|youtube)\b/.test(lowerText)) {
    return 'Entertainment';
  }
  if (/\b(bescom|airtel|jio|vi|vodafone|act|fibernet|rent|electricity|power|broadband|wifi|gas|water|bill|maintenance|society|tata\s*power|adani\s*elec)\b/.test(lowerText)) {
    return 'Rent & Bills';
  }
  if (/\b(amazon|flipkart|myntra|uniqlo|nykaa|ajio|zara|mall|store|shop|meesho|croma|decathlon)\b/.test(lowerText)) {
    return 'Shopping';
  }
  return 'Food & Dining';
}

export function inferRailFromText(lowerText: string, upiHandle: string): PaymentRail {
  const handleLower = upiHandle.toLowerCase();
  if (/\b(upi\s*lite)\b/.test(lowerText)) return 'UPI Lite';
  if (/\b(amazon\s*pay|apay)\b/.test(lowerText) || /@(apl|yapl|rapl)/.test(handleLower)) {
    return 'Amazon Pay UPI';
  }
  if (/\bcred\b/.test(lowerText) || /@(cred|axisb)/.test(handleLower)) {
    if (/\bcred\b/.test(lowerText) || /@cred/.test(handleLower)) return 'CRED UPI';
  }
  if (/\b(gpay|google\s*pay)\b/.test(lowerText)) return 'GPay UPI';
  if (/\b(phonepe|phone\s*pe)\b/.test(lowerText)) return 'PhonePe UPI';
  if (/\bpaytm\b/.test(lowerText)) return 'Paytm UPI';
  if (/\bbhim\b/.test(lowerText)) return 'BHIM UPI';
  if (/\bimps\b/.test(lowerText)) return 'IMPS';
  if (/\bneft\b/.test(lowerText)) return 'NEFT';
  if (/\brtgs\b/.test(lowerText)) return 'RTGS';
  if (/\bcredit\s*card\b|\bcc\s*ending\b/.test(lowerText)) return 'Credit Card';
  if (/\bdebit\s*card\b|\bdc\s*ending\b|\bpos\b/.test(lowerText)) return 'Debit Card';
  if (/\bnet\s*banking\b|\binb\b/.test(lowerText)) return 'Net Banking';
  if (/\b(salary|payroll|bank\s*transfer)\b/.test(lowerText)) return 'Bank Transfer';

  if (/@(okicici|okhdfcbank|oksbi|okaxis)/.test(handleLower)) return 'GPay UPI';
  if (/@(ybl|ibl|axl)/.test(handleLower)) return 'PhonePe UPI';
  if (/@(paytm|ptyes|ptaxis|pthdfc|ptsbi)/.test(handleLower)) return 'Paytm UPI';
  return 'GPay UPI';
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

export function parseFlexibleIndianDate(raw: string): string {
  const s = raw.trim();
  if (!s) return '';

  const iso = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/.exec(s);
  if (iso) {
    const candidate = `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
    if (isValidCalendarDate(candidate)) return candidate;
  }

  const dmy = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/.exec(s);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const month = dmy[2].padStart(2, '0');
    const yrRaw = dmy[3];
    const year = yrRaw.length === 2 ? `20${yrRaw}` : yrRaw;
    const candidate = `${year}-${month}-${day}`;
    if (isValidCalendarDate(candidate)) return candidate;
  }

  const dMonY = /\b(\d{1,2})[\s-]+([A-Za-z]{3,9})[\s,-]+(\d{2,4})\b/.exec(s);
  if (dMonY) {
    const monNum = MONTH_NAME_MAP[dMonY[2].slice(0, 4).toLowerCase()] ?? MONTH_NAME_MAP[dMonY[2].slice(0, 3).toLowerCase()];
    if (monNum) {
      const year = dMonY[3].length === 2 ? `20${dMonY[3]}` : dMonY[3];
      const candidate = `${year}-${String(monNum).padStart(2, '0')}-${dMonY[1].padStart(2, '0')}`;
      if (isValidCalendarDate(candidate)) return candidate;
    }
  }

  return '';
}

export function extractUtr12(rawText: string): string {
  const explicit =
    /(?:utr|rrn|upi\s*ref(?:\s*no\.?)?|ref(?:\s*no\.?|\s*id)?|txn\s*id)[:\s#-]*(\d{12})\b/i.exec(
      rawText
    );
  if (explicit) return explicit[1];
  const standalone = /\b([3-9]\d{11}|[1-2]\d{11})\b/.exec(rawText);
  return standalone ? standalone[1] : '';
}

function toTitleCase(raw: string): string {
  return raw
    .trim()
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ')
    .slice(0, SPENDY_CONSTRAINTS.TITLE_MAX);
}

export interface MerchantRule {
  id?: string;
  matchPattern: string;
  matchType: 'vpa' | 'merchant';
  category: TransactionCategory;
  rail?: PaymentRail | null;
  transferKind?: TransferKind | null;
}

export function applyMerchantRules(
  candidate: { title?: string; upiHandle?: string; note?: string },
  rules: MerchantRule[] = []
): MerchantRule | null {
  if (rules.length === 0) return null;
  const vpa = (candidate.upiHandle ?? '').trim().toLowerCase();
  const text = `${candidate.title ?? ''} ${candidate.note ?? ''}`.trim().toLowerCase();

  // Exact VPA rules take highest priority
  for (const rule of rules) {
    const pattern = rule.matchPattern.trim().toLowerCase();
    if (!pattern) continue;
    if (rule.matchType === 'vpa' && vpa && (vpa === pattern || vpa.includes(pattern))) {
      return rule;
    }
  }
  // Then merchant keyword/substring rules
  for (const rule of rules) {
    const pattern = rule.matchPattern.trim().toLowerCase();
    if (!pattern) continue;
    if (rule.matchType === 'merchant' && (text.includes(pattern) || vpa.includes(pattern))) {
      return rule;
    }
  }
  return null;
}

export interface SplitBillSummary {
  totalPaidInr: number;
  myShareInr: number;
  friendsOweInr: number;
  peopleCount: number;
  noteLine: string;
}

export function computeSplitBill(params: {
  totalPaidInr: number;
  peopleCount: number;
  customMyShareInr?: number | null;
}): SplitBillSummary {
  const total = Math.max(0, roundInr(params.totalPaidInr));
  const people = Math.max(2, Math.min(20, Math.round(params.peopleCount || 2)));
  const rawShare =
    typeof params.customMyShareInr === 'number' &&
    Number.isFinite(params.customMyShareInr) &&
    params.customMyShareInr > 0
      ? Math.min(total, roundInr(params.customMyShareInr))
      : roundInr(total / people);
  const friendsOwe = roundInr(Math.max(0, total - rawShare));
  const friendsCount = people - 1;
  return {
    totalPaidInr: total,
    myShareInr: rawShare,
    friendsOweInr: friendsOwe,
    peopleCount: people,
    noteLine: `Split bill: paid ${formatInr(total)} · my share ${formatInr(rawShare)} · ${friendsCount} ${friendsCount === 1 ? 'friend owes' : 'friends owe'} ${formatInr(friendsOwe)}`,
  };
}

export interface DuplicateMatchResult {
  transaction: SpendyTransaction;
  reason: 'utr' | 'same_amount_and_day' | 'similar_merchant';
}

export function findPotentialDuplicates(
  candidate: {
    title: string;
    amountInr: number;
    txDate: string;
    utr?: string | null;
    type?: TransactionType;
    excludeId?: string;
  },
  existingTransactions: SpendyTransaction[]
): DuplicateMatchResult[] {
  const matches: DuplicateMatchResult[] = [];
  const candidateUtr = (candidate.utr ?? '').trim();
  const candidatePaise = toPaise(candidate.amountInr);
  const candidateTitleNorm = candidate.title.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  const candidateMs = isValidCalendarDate(candidate.txDate)
    ? Date.parse(`${candidate.txDate}T00:00:00Z`)
    : NaN;

  for (const tx of existingTransactions) {
    if (candidate.excludeId && tx.id === candidate.excludeId) continue;
    if (candidateUtr && tx.utr && tx.utr.trim() === candidateUtr) {
      matches.push({ transaction: tx, reason: 'utr' });
      continue;
    }
    if (candidatePaise <= 0 || toPaise(tx.amountInr) !== candidatePaise) continue;
    if (candidate.type && tx.type !== candidate.type) continue;

    if (tx.txDate === candidate.txDate) {
      matches.push({ transaction: tx, reason: 'same_amount_and_day' });
      continue;
    }

    if (Number.isFinite(candidateMs) && isValidCalendarDate(tx.txDate)) {
      const diffDays = Math.abs(candidateMs - Date.parse(`${tx.txDate}T00:00:00Z`)) / 86_400_000;
      const txTitleNorm = tx.title.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      if (
        diffDays <= 1 &&
        candidateTitleNorm.length >= 3 &&
        txTitleNorm.length >= 3 &&
        (txTitleNorm.includes(candidateTitleNorm) || candidateTitleNorm.includes(txTitleNorm))
      ) {
        matches.push({ transaction: tx, reason: 'similar_merchant' });
      }
    }
  }
  return matches.slice(0, 3);
}

export function parseUpiAlertText(
  rawText: string,
  merchantRules: MerchantRule[] = []
): ParsedUpiAlert {
  const cleaned = rawText.trim();
  if (!cleaned) {
    return {
      matched: false,
      title: '',
      amountInr: null,
      type: 'expense',
      category: 'Groceries',
      upiHandle: '',
      rail: 'GPay UPI',
      utr: '',
      txDate: '',
      status: 'settled',
      transferKind: 'merchant',
    };
  }

  const lower = cleaned.toLowerCase();
  const isRefund = /\b(refund|refunded|reversal|reversed|chargeback|credited\s+back|amount\s+reversed)\b/.test(lower);
  const isFailed = /\b(failed|declined|unsuccessful|not\s+processed)\b/.test(lower) && !isRefund;
  const isPending = /\b(pending|processing|initiated|in\s+progress)\b/.test(lower) && !isFailed && !isRefund;
  const isSelfTransfer = /\b(self\s*transfer|own\s*account|to\s+self|sweep\s*in|sweep\s*out|linked\s+account)\b/.test(lower);

  const status: TransactionStatus = isRefund
    ? 'reversed'
    : isFailed
      ? 'failed'
      : isPending
        ? 'pending'
        : 'settled';

  const transferKind: TransferKind = isRefund
    ? 'refund'
    : isSelfTransfer
      ? 'self_transfer'
      : 'merchant';

  const isCredit =
    isRefund ||
    (/\b(credited|received|deposited|cashback)\b/.test(lower) &&
      !/\b(debited|paid|sent|spent|withdrawn)\b/.test(lower));
  const type: TransactionType = isCredit && !isRefund ? 'income' : 'expense';

  const amountMatch =
    /(?:₹|rs\.?|inr)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i.exec(cleaned) ??
    /\b([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(?:₹|rs\.?|inr)\b/i.exec(cleaned) ??
    /\b(?:paid|debited|credited|sent|spent|received|refund(?:ed)?|charged)\s+(?:by\s+|for\s+|of\s+)?([0-9][0-9,]*(?:\.[0-9]{1,2})?)\b/i.exec(
      cleaned
    );

  const rawNum = amountMatch ? Number(amountMatch[1].replace(/,/g, '')) : NaN;
  const amountInr =
    Number.isFinite(rawNum) && rawNum >= SPENDY_CONSTRAINTS.AMOUNT_MIN
      ? Math.min(SPENDY_CONSTRAINTS.AMOUNT_MAX, roundInr(rawNum))
      : null;

  const vpaMatch = /([a-zA-Z0-9][a-zA-Z0-9._-]{1,63}@[a-zA-Z0-9][a-zA-Z0-9.-]{1,31})/.exec(cleaned);
  const upiHandle = vpaMatch ? vpaMatch[1].slice(0, SPENDY_CONSTRAINTS.UPI_MAX) : '';

  let rail = inferRailFromText(lower, upiHandle);
  const utr = extractUtr12(cleaned);
  const txDate = parseFlexibleIndianDate(cleaned);

  let title = '';
  const bankInfoMatch =
    /(?:info[:\s]+(?:upi|imps|neft|rtgs)\/[^/]+\/)([A-Za-z0-9 &.'-]{2,40})/i.exec(cleaned) ??
    /(?:\b(?:spent|charged)\s+(?:on\s+.*?\s+)?at\s+)([A-Za-z0-9 &.'-]{2,40}?)(?=\s+(?:on|using|via|avl|bal|ref|rrn|utr)|[.,;\n]|$)/i.exec(
      cleaned
    );
  const merchantMatch =
    bankInfoMatch ??
    /(?:\b(?:to|at|towards|from)\s+(?:vpa\s+)?)([A-Za-z0-9][A-Za-z0-9 &.'-]{1,42}?)(?=\s+(?:via|on|using|for|ref|rrn|utr|upi|a\/c|avl|bal|\(|@)|[.,;\n]|$)/i.exec(
      cleaned
    );
  if (merchantMatch && !/@/.test(merchantMatch[1])) {
    const candidate = merchantMatch[1].trim();
    if (!/^(upi|bank|account|a\/c|vpa|rs|inr|self|your|card|credit|debit)$/i.test(candidate)) {
      title = toTitleCase(candidate);
    }
  }
  if (!title && upiHandle) {
    const handlePrefix = upiHandle.split('@')[0] ?? '';
    if (handlePrefix.length >= 2) {
      title = toTitleCase(handlePrefix);
    }
  }

  // Deterministic user dictionary rules override heuristic keyword defaults
  const matchedRule = applyMerchantRules({ title, upiHandle, note: cleaned }, merchantRules);
  const category = matchedRule
    ? matchedRule.category
    : inferCategoryFromText(`${lower} ${title.toLowerCase()}`, isRefund ? 'expense' : type);
  if (matchedRule?.rail) {
    rail = matchedRule.rail;
  }
  const resolvedTransferKind: TransferKind =
    matchedRule?.transferKind && !isRefund ? matchedRule.transferKind : transferKind;

  return {
    matched: amountInr !== null || Boolean(upiHandle) || Boolean(title) || Boolean(utr),
    title,
    amountInr,
    type,
    category,
    upiHandle,
    rail,
    utr,
    txDate,
    status,
    transferKind: resolvedTransferKind,
  };
}

export interface MerchantPreset {
  label: string;
  title: string;
  amountInr: number;
  type: TransactionType;
  category: TransactionCategory;
  rail: PaymentRail;
  upiHandle: string;
}

const DEFAULT_MERCHANT_PRESETS: MerchantPreset[] = [
  {
    label: 'Zomato',
    title: 'Zomato Order',
    amountInr: 450,
    type: 'expense',
    category: 'Food & Dining',
    rail: 'GPay UPI',
    upiHandle: 'zomato@hdfcbank',
  },
  {
    label: 'Zepto',
    title: 'Zepto Groceries',
    amountInr: 650,
    type: 'expense',
    category: 'Groceries',
    rail: 'PhonePe UPI',
    upiHandle: 'zepto@icici',
  },
  {
    label: 'Metro',
    title: 'Metro Recharge',
    amountInr: 300,
    type: 'expense',
    category: 'Commute & Fuel',
    rail: 'BHIM UPI',
    upiHandle: 'metro@sbi',
  },
  {
    label: 'Coffee',
    title: 'Third Wave Coffee',
    amountInr: 280,
    type: 'expense',
    category: 'Food & Dining',
    rail: 'GPay UPI',
    upiHandle: 'thirdwave@paytm',
  },
];

export function getTransactionKind(
  tx: Pick<SpendyTransaction, 'type' | 'category'>
): ActivityKind {
  if (tx.category === 'Investment Transfer') return 'investment';
  if (tx.type === 'income' || tx.category === 'Salary & Income') return 'income';
  return 'expense';
}

export function getCategoriesForActivityFilter(
  filterType: ActivityFilterType
): TransactionCategory[] {
  if (filterType === 'expense') return [...EXPENSE_CATEGORIES];
  if (filterType === 'income') return ['Salary & Income'];
  if (filterType === 'investment') return ['Investment Transfer'];
  return [...ALL_CATEGORIES];
}

export function filterActivityTransactions(
  transactions: SpendyTransaction[],
  options: {
    filterType: ActivityFilterType;
    filterCategory: string;
    searchQuery: string;
  }
): SpendyTransaction[] {
  const q = options.searchQuery.trim().toLowerCase();
  return [...transactions]
    .sort((a, b) => b.txDate.localeCompare(a.txDate))
    .filter((tx) => {
      const kind = getTransactionKind(tx);
      if (options.filterType !== 'all' && kind !== options.filterType) {
        return false;
      }
      if (options.filterCategory !== 'all' && tx.category !== options.filterCategory) {
        return false;
      }
      if (q) {
        const matches =
          tx.title.toLowerCase().includes(q) ||
          tx.upiHandle.toLowerCase().includes(q) ||
          CATEGORY_LABELS[tx.category].toLowerCase().includes(q) ||
          tx.rail.toLowerCase().includes(q) ||
          (tx.utr ?? '').toLowerCase().includes(q) ||
          (tx.note ?? '').toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
}

export function getFrequentMerchantPresets(
  transactions: SpendyTransaction[],
  recurringItems: SpendyRecurringItem[] = [],
  maxCount = 5
): MerchantPreset[] {
  const counts = new Map<string, { count: number; preset: MerchantPreset }>();

  for (const tx of transactions) {
    if (getTransactionKind(tx) !== 'expense') continue;
    const key = tx.title.trim().toLowerCase();
    if (!key) continue;
    const existing = counts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      const shortLabel = tx.title.trim().split(/\s+/).slice(0, 2).join(' ');
      counts.set(key, {
        count: 1,
        preset: {
          label: shortLabel,
          title: tx.title,
          amountInr: tx.amountInr,
          type: tx.type,
          category: tx.category,
          rail: tx.rail,
          upiHandle: tx.upiHandle,
        },
      });
    }
  }

  for (const rec of recurringItems) {
    if (rec.type !== 'expense' || rec.category === 'Investment Transfer') continue;
    const key = rec.title.trim().toLowerCase();
    if (!counts.has(key)) {
      const shortLabel = rec.title.trim().split(/\s+/).slice(0, 2).join(' ');
      counts.set(key, {
        count: 1,
        preset: {
          label: shortLabel,
          title: rec.title,
          amountInr: rec.amountInr,
          type: rec.type,
          category: rec.category,
          rail: rec.rail,
          upiHandle: rec.upiHandle,
        },
      });
    }
  }

  const ranked = Array.from(counts.values())
    .sort((a, b) => b.count - a.count)
    .map((entry) => entry.preset);

  const merged = [...ranked];
  for (const fallback of DEFAULT_MERCHANT_PRESETS) {
    if (merged.length >= maxCount) break;
    if (!merged.some((m) => m.title.toLowerCase() === fallback.title.toLowerCase())) {
      merged.push(fallback);
    }
  }

  return merged.slice(0, maxCount);
}

function escapeCsvCell(value: string | number): string {
  const raw = String(value ?? '');
  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function formatCsvAmount(amountInr: number): string {
  const paise = toPaise(amountInr);
  return paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);
}

export function formatTransactionCsvRow(tx: SpendyTransaction): string {
  const kind = getTransactionKind(tx);
  const direction =
    tx.transferKind === 'refund'
      ? 'Refund'
      : tx.transferKind === 'self_transfer'
        ? 'Self Transfer'
        : kind === 'income'
          ? 'Income'
          : kind === 'investment'
            ? 'Investment'
            : 'Expense';
  return [
    escapeCsvCell(tx.txDate),
    escapeCsvCell(tx.title),
    escapeCsvCell(direction),
    escapeCsvCell(tx.category),
    escapeCsvCell(tx.rail),
    escapeCsvCell(tx.upiHandle),
    escapeCsvCell(tx.status ?? 'settled'),
    escapeCsvCell(tx.transferKind ?? 'merchant'),
    escapeCsvCell(tx.utr ?? ''),
    escapeCsvCell(tx.source ?? 'manual'),
    escapeCsvCell(formatCsvAmount(tx.amountInr)),
  ].join(',');
}

export const TRANSACTIONS_CSV_HEADER = [
  'Date',
  'Merchant / Description',
  'Direction',
  'Category',
  'Payment Rail',
  'UPI Handle',
  'Status',
  'Transfer Kind',
  'UTR / RRN',
  'Source',
  'Amount (INR)',
].join(',');

export function transactionsToCsv(transactions: SpendyTransaction[]): string {
  const rows = transactions.map((tx) => formatTransactionCsvRow(tx));
  return [TRANSACTIONS_CSV_HEADER, ...rows].join('\n');
}

export function summaryReportToCsv(summary: SpendySummary): string {
  const fmtPct = (v: number | null) => (v === null ? 'N/A' : `${v.toFixed(1)}%`);
  const rows: [string, string][] = [
    ['Report Period', formatMonthLabel(summary.activeMonthKey)],
    ['Comparison Baseline', formatMonthLabel(summary.previousMonthKey)],
    ['Monthly Income (INR)', String(summary.monthlyIncomeInr)],
    ['Living Expenses (INR)', String(summary.totalSpentInr)],
    ['Invested This Month (INR)', String(summary.investedThisMonthInr)],
    ['Total Savings (Income - Expenses)', String(summary.totalSavingsInr)],
    ['Liquid Cash Flow / Balance (INR)', String(summary.netCashFlowInr)],
    ['Monthly Budget Target (INR)', String(summary.budgetLimitInr)],
    ['Portfolio Market Value (INR)', String(summary.totalPortfolioValueInr)],
    ['Savings Rate', fmtPct(summary.ratios.savingsRatePct)],
    ['Budget Utilization', fmtPct(summary.ratios.budgetUtilizationPct)],
    ['Income Growth (MoM)', fmtPct(summary.ratios.incomeGrowthPct)],
    ['Expense Growth (MoM)', fmtPct(summary.ratios.expenseGrowthPct)],
    ['Savings Growth (MoM)', fmtPct(summary.ratios.savingsGrowthPct)],
    ['Essential Spending Ratio', fmtPct(summary.ratios.essentialRatioPct)],
    ['Discretionary Spending Ratio', fmtPct(summary.ratios.discretionaryRatioPct)],
    ['Investment Allocation', fmtPct(summary.ratios.investmentAllocationPct)],
    [
      'Financial Health Score',
      summary.healthScore.available && summary.healthScore.score !== null
        ? `${summary.healthScore.score}/100 (${summary.healthScore.band})`
        : 'Insufficient Data',
    ],
  ];

  const categoryRows: [string, string][] = summary.categorySummaries.map((cat) => [
    `Category: ${cat.label}`,
    `Spent ${cat.spentInr} / Limit ${cat.limitInr} (${cat.percentUsed}% used)`,
  ]);

  const header = 'Metric,Value';
  const body = [...rows, ...categoryRows].map(([k, v]) => `${escapeCsvCell(k)},${escapeCsvCell(v)}`);
  return [header, ...body].join('\n');
}
