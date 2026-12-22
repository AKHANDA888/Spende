import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEED_CATEGORY_BUDGETS,
  SEED_GOALS,
  SEED_INVESTMENTS,
  SEED_PROFILE,
  SEED_RECURRING,
  SEED_STREAK,
  SEED_TRANSACTIONS,
  advanceLoggingStreak,
  buildCubicSplineSegments,
  calculateSpendySummary,
  filterActivityTransactions,
  formatDisplayDate,
  formatInr,
  formatMonthLabel,
  formatScorePoints,
  fromPaise,
  getCategoriesForActivityFilter,
  getFrequentMerchantPresets,
  getHalfYearWindow,
  getIstTodayIso,
  getMonthCalendarContext,
  getMonthContextForKey,
  getNiceAxisTicks,
  isValidCalendarDate,
  toPaise,
  getRecurringDueStatus,
  getTrailingMonths,
  getTransactionKind,
  parseUpiAlertText,
  shiftDemoTransactionsToMonth,
  shiftMonthKey,
  summaryReportToCsv,
  transactionsToCsv,
  validateGoalInput,
  validateInvestmentInput,
  validateProfileInput,
  validateRecurringInput,
  validateTransactionInput,
} from './spendy';

test('formatInr formats Indian Rupees with en-IN lakh/crore grouping', () => {
  assert.equal(formatInr(85000), '₹85,000');
  assert.equal(formatInr(125000), '₹1,25,000');
  assert.equal(formatInr(-1200), '-₹1,200');
});

test('calculateSpendySummary computes balance, safe daily limit, portfolio buckets, and 3-month trajectory', () => {
  const summary = calculateSpendySummary(
    SEED_PROFILE,
    SEED_TRANSACTIONS,
    SEED_CATEGORY_BUDGETS,
    SEED_INVESTMENTS,
    15,
    '2026-12'
  );

  // Living expenses: 2450 + 480 + 600 + 390 + 1990 + 1140 + 1450 + 3800 = 12300
  assert.equal(summary.totalSpentInr, 12300);
  // Total savings (unconsumed surplus): 95000 - 12300 = 82700
  assert.equal(summary.totalSavingsInr, 82700);
  // Liquid cash balance after expenses AND 25000 investments: 95000 - 12300 - 25000 = 57700
  assert.equal(summary.totalBalanceInr, 57700);
  assert.equal(summary.netCashFlowInr, 57700);
  // Investment transfers this month: 15000 + 10000 = 25000
  assert.equal(summary.investedThisMonthInr, 25000);
  assert.equal(summary.budgetRemainingInr, 35000 - 12300);
  assert.equal(summary.isOverBudget, false);
  assert.equal(summary.safeDailySpendInr, Math.floor((35000 - 12300) / 15));
  // Portfolio total: 45000 + 12500 + 20000 = 77500
  assert.equal(summary.totalPortfolioValueInr, 77500);
  assert.equal(summary.portfolioBuckets.length, 3);
  assert.equal(summary.monthlyComparison.length, 3);
  assert.equal(summary.threeMonthPerformance.length, 3);
  assert.equal(summary.threeMonthPerformance[2].valueInr, 77500);
  assert.equal(summary.threeMonthRangeLabel, 'Oct – Dec 2026');
});

test('calculateSpendySummary excludes prior-month transactions from active month spend and keeps empty portfolio at zero', () => {
  const withNovExpense = [
    ...SEED_TRANSACTIONS,
    {
      id: 'tx-nov',
      title: 'November Train Pass',
      amountInr: 4000,
      type: 'expense' as const,
      category: 'Commute & Fuel' as const,
      upiHandle: 'irctc@upi',
      rail: 'GPay UPI' as const,
      txDate: '2026-11-18',
    },
  ];
  const summary = calculateSpendySummary(
    SEED_PROFILE,
    withNovExpense,
    SEED_CATEGORY_BUDGETS,
    [],
    15,
    '2026-12'
  );

  assert.equal(summary.totalSpentInr, 12300);
  assert.equal(summary.monthlyComparison[1].month, 'Nov');
  assert.equal(summary.monthlyComparison[1].spentInr, 4000);
  assert.equal(summary.monthlyComparison[0].budgetInr, 0);
  assert.deepEqual(
    summary.threeMonthPerformance.map((p) => p.valueInr),
    [0, 0, 0]
  );
});

test('calculateSpendySummary shrinks readyToInvest when living expenses exceed budget cap', () => {
  const extraExpense = [
    ...SEED_TRANSACTIONS,
    {
      id: 'tx-extra',
      title: 'Emergency Laptop Repair',
      amountInr: 32700,
      type: 'expense' as const,
      category: 'Shopping' as const,
      upiHandle: 'repair@okicici',
      rail: 'GPay UPI' as const,
      txDate: '2026-12-15',
    },
  ];
  // Total spent = 12300 + 32700 = 45000 (10000 over 35000 cap)
  const summary = calculateSpendySummary(
    SEED_PROFILE,
    extraExpense,
    SEED_CATEGORY_BUDGETS,
    SEED_INVESTMENTS,
    15,
    '2026-12'
  );
  assert.equal(summary.isOverBudget, true);
  assert.equal(summary.budgetRemainingInr, -10000);
  assert.equal(summary.safeDailySpendInr, 0);
  // 95000 - 45000 - 25000 = 25000
  assert.equal(summary.readyToInvestInr, 25000);
});

test('calendar helpers compute month rollover and days left accurately', () => {
  const rolled = getTrailingMonths('2026-01', 3);
  assert.deepEqual(
    rolled.map((m) => `${m.monthLabel} ${m.year}`),
    ['Nov 2025', 'Dec 2025', 'Jan 2026']
  );
  const ctx = getMonthCalendarContext(new Date(2026, 11, 17));
  assert.equal(ctx.monthKey, '2026-12');
  assert.equal(ctx.monthShort, 'Dec');
  assert.equal(ctx.daysLeftInMonth, 15);
  assert.equal(ctx.todayIso, '2026-12-17');

  assert.equal(shiftMonthKey('2026-01', -1), '2025-12');
  assert.equal(shiftMonthKey('2026-12', 1), '2027-01');
  assert.equal(formatMonthLabel('2026-11'), 'Nov 2026');

  const pastMonthCtx = getMonthContextForKey('2026-11', new Date(2026, 11, 17));
  assert.equal(pastMonthCtx.isCurrentMonth, false);
  assert.equal(pastMonthCtx.isPastMonth, true);
  assert.equal(pastMonthCtx.defaultTxDate, '2026-11-30');
});

test('advanceLoggingStreak increments on consecutive days and stays idempotent same day', () => {
  const sameDay = advanceLoggingStreak(SEED_STREAK, '2026-12-15');
  assert.equal(sameDay.days, 5);

  const nextDay = advanceLoggingStreak(SEED_STREAK, '2026-12-16');
  assert.equal(nextDay.days, 6);
  assert.equal(nextDay.lastLoggedDate, '2026-12-16');

  const gapDay = advanceLoggingStreak(SEED_STREAK, '2026-12-19');
  assert.equal(gapDay.days, 1);
});

test('validators enforce Indian UPI, amount, date, holding, goal, and recurring bounds', () => {
  const badTx = validateTransactionInput({
    title: 'A',
    amountInr: -5,
    upiHandle: 'not-a-upi',
    txDate: 'today',
  });
  assert.equal(badTx.valid, false);
  assert.ok(badTx.errors.title);
  assert.ok(badTx.errors.amountInr);
  assert.ok(badTx.errors.upiHandle);
  assert.ok(badTx.errors.txDate);

  const blankUpiTx = validateTransactionInput({
    title: 'Metro Card',
    amountInr: 200,
    upiHandle: '',
    txDate: '2026-12-17',
  });
  assert.equal(blankUpiTx.valid, true);
  assert.equal(blankUpiTx.sanitized.upiHandle, 'upi@bank');

  const goodProfile = validateProfileInput({
    displayName: 'Riya',
    upiHandle: 'riya@upi',
    bankName: 'ICICI Savings',
    monthlyIncomeInr: 75000,
    monthlyBudgetInr: 30000,
    monthlyInvestGoalInr: 99999999,
  });
  assert.equal(goodProfile.valid, true);
  assert.equal(goodProfile.sanitized.monthlyInvestGoalInr, 10000000);

  const goodInv = validateInvestmentInput({
    name: 'Nifty Next 50',
    assetType: 'Index ETF',
    monthlySipInr: 5000,
    investedInr: 15000,
    currentValueInr: 16200,
  });
  assert.equal(goodInv.valid, true);

  const badGoal = validateGoalInput({
    name: 'A',
    targetInr: 0,
    savedInr: -10,
    targetDate: 'next year',
  });
  assert.equal(badGoal.valid, false);
  assert.ok(badGoal.errors.name);
  assert.ok(badGoal.errors.targetInr);
  assert.ok(badGoal.errors.savedInr);
  assert.ok(badGoal.errors.targetDate);

  const goodGoal = validateGoalInput({
    name: 'Japan Trip',
    targetInr: 180000,
    savedInr: 45000,
    targetDate: '2027-10-01',
    category: 'Travel',
  });
  assert.equal(goodGoal.valid, true);

  const goodRec = validateRecurringInput({
    title: 'BESCOM Electricity',
    amountInr: 1850,
    type: 'expense',
    category: 'Rent & Bills',
    rail: 'PhonePe UPI',
    upiHandle: 'bescom@ybl',
    dueDay: 14,
  });
  assert.equal(goodRec.valid, true);
});

test('getRecurringDueStatus accurately distinguishes logged, due today, overdue, and upcoming', () => {
  const now = new Date(2026, 11, 17); // Dec 17
  assert.equal(
    getRecurringDueStatus(SEED_RECURRING[1], '2026-12', now).status,
    'logged'
  );
  assert.equal(
    getRecurringDueStatus({ ...SEED_RECURRING[0], dueDay: 17 }, '2026-12', now).status,
    'due_today'
  );
  assert.equal(
    getRecurringDueStatus({ ...SEED_RECURRING[0], dueDay: 5 }, '2026-12', now).status,
    'overdue'
  );
  assert.equal(
    getRecurringDueStatus({ ...SEED_RECURRING[0], dueDay: 22 }, '2026-12', now).status,
    'upcoming'
  );
  assert.equal(
    getRecurringDueStatus({ ...SEED_RECURRING[0], dueDay: 22 }, '2026-11', now).label,
    'Due 22nd'
  );
  assert.equal(
    getRecurringDueStatus({ ...SEED_RECURRING[0], dueDay: 1 }, '2026-12', now).label,
    'Due 1st'
  );
  assert.equal(
    getRecurringDueStatus({ ...SEED_RECURRING[0], dueDay: 3 }, '2026-12', now).label,
    'Due 3rd'
  );
  assert.equal(
    getRecurringDueStatus({ ...SEED_RECURRING[0], dueDay: 11 }, '2026-12', now).label,
    'Due 11th'
  );
});

test('parseUpiAlertText parses GPay/PhonePe debit SMS, bank credits, and UPI VPAs', () => {
  const zomatoSms = parseUpiAlertText(
    'Paid Rs. 480.00 to Zomato via GPay UPI (zomato@hdfcbank). Ref 432198.'
  );
  assert.equal(zomatoSms.matched, true);
  assert.equal(zomatoSms.amountInr, 480);
  assert.equal(zomatoSms.type, 'expense');
  assert.equal(zomatoSms.category, 'Food & Dining');
  assert.equal(zomatoSms.rail, 'GPay UPI');
  assert.equal(zomatoSms.upiHandle, 'zomato@hdfcbank');
  assert.equal(zomatoSms.title, 'Zomato');

  const salarySms = parseUpiAlertText(
    'INR 95,000 credited to your A/c from TechCorp Payroll via NEFT.'
  );
  assert.equal(salarySms.matched, true);
  assert.equal(salarySms.type, 'income');
  assert.equal(salarySms.amountInr, 95000);
  assert.equal(salarySms.category, 'Salary & Income');
  assert.equal(salarySms.rail, 'NEFT');

  const emptySms = parseUpiAlertText('   ');
  assert.equal(emptySms.matched, false);
});

test('getFrequentMerchantPresets ranks frequent logged merchants and transactionsToCsv neutralizes formula injection', () => {
  const presets = getFrequentMerchantPresets(SEED_TRANSACTIONS, SEED_RECURRING, 5);
  assert.equal(presets.length, 5);
  assert.ok(presets.some((p) => p.title === 'Zepto Daily Groceries'));

  const csv = transactionsToCsv([
    {
      id: 'evil-1',
      title: '=SUM(A1:A2), "Cafe"',
      amountInr: 320,
      type: 'expense',
      category: 'Food & Dining',
      upiHandle: '+cmd@upi',
      rail: 'GPay UPI',
      txDate: '2026-12-17',
    },
  ]);
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[1].includes('"\'=SUM(A1:A2), ""Cafe"""'));
  assert.ok(lines[1].includes("'+cmd@upi"));
});

test('half-year spline produces 4 actual months and 2 projected months with smooth C1 segments', () => {
  const window6 = getHalfYearWindow('2026-12');
  assert.equal(window6.length, 6);
  assert.deepEqual(
    window6.map((w) => w.monthLabel),
    ['Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb']
  );
  assert.deepEqual(
    window6.map((w) => w.isProjected),
    [false, false, false, false, true, true]
  );

  const summary = calculateSpendySummary(
    SEED_PROFILE,
    SEED_TRANSACTIONS,
    SEED_CATEGORY_BUDGETS,
    SEED_INVESTMENTS,
    15,
    '2026-12'
  );
  assert.equal(summary.halfYearSpline.length, 6);
  assert.equal(summary.halfYearSpline[3].month, 'Dec');
  assert.equal(summary.halfYearSpline[3].earningsInr, 95000);
  assert.equal(summary.halfYearSpline[3].expensesInr, 12300);
  assert.equal(summary.halfYearSpline[3].isProjected, false);
  assert.equal(summary.halfYearSpline[4].isProjected, true);
  assert.equal(summary.halfYearSpline[5].isProjected, true);

  const zeroSummary = calculateSpendySummary(
    { ...SEED_PROFILE, monthlyIncomeInr: 0, monthlyBudgetInr: 0, monthlyInvestGoalInr: 0 },
    [],
    [],
    [],
    15,
    '2026-12'
  );
  assert.deepEqual(
    zeroSummary.halfYearSpline.map((p) => p.earningsInr),
    [0, 0, 0, 0, 0, 0]
  );

  const segs = buildCubicSplineSegments([
    { x: 0, y: 100 },
    { x: 50, y: 60 },
    { x: 100, y: 80 },
    { x: 150, y: 40 },
  ]);
  assert.equal(segs.length, 3);
  assert.equal(segs[1].endX, segs[2].startX);
  assert.equal(segs[1].endY, segs[2].startY);
});

test('activity filtering strictly isolates income, expense, and investment tabs and enforces category invariants', () => {
  const incomeValidated = validateTransactionInput({
    title: 'Google Salary',
    amountInr: 40000,
    type: 'income',
    category: 'Food & Dining', // Attempted mismatch must normalize to Salary & Income
    upiHandle: 'user@upi',
    rail: 'GPay UPI',
    txDate: '2026-12-18',
  });
  assert.equal(incomeValidated.valid, true);
  assert.equal(incomeValidated.sanitized.type, 'income');
  assert.equal(incomeValidated.sanitized.category, 'Salary & Income');

  const expenseValidated = validateTransactionInput({
    title: 'Dinner',
    amountInr: 100,
    type: 'expense',
    category: 'Salary & Income', // Attempted mismatch must normalize to Food & Dining
    upiHandle: 'user@upi',
    rail: 'GPay UPI',
    txDate: '2026-12-18',
  });
  assert.equal(expenseValidated.valid, true);
  assert.equal(expenseValidated.sanitized.type, 'expense');
  assert.equal(expenseValidated.sanitized.category, 'Food & Dining');

  const sampleList = [
    { id: '1', ...incomeValidated.sanitized },
    { id: '2', ...expenseValidated.sanitized },
    {
      id: '3',
      title: 'Nifty 50 SIP',
      amountInr: 15000,
      type: 'expense' as const,
      category: 'Investment Transfer' as const,
      upiHandle: 'groww@axis',
      rail: 'GPay UPI' as const,
      txDate: '2026-12-18',
    },
  ];

  assert.equal(getTransactionKind(sampleList[0]), 'income');
  assert.equal(getTransactionKind(sampleList[1]), 'expense');
  assert.equal(getTransactionKind(sampleList[2]), 'investment');

  const onlyIncome = filterActivityTransactions(sampleList, {
    filterType: 'income',
    filterCategory: 'all',
    searchQuery: '',
  });
  assert.deepEqual(
    onlyIncome.map((t) => t.title),
    ['Google Salary']
  );

  const onlyExpense = filterActivityTransactions(sampleList, {
    filterType: 'expense',
    filterCategory: 'all',
    searchQuery: '',
  });
  assert.deepEqual(
    onlyExpense.map((t) => t.title),
    ['Dinner']
  );

  const onlyInvestment = filterActivityTransactions(sampleList, {
    filterType: 'investment',
    filterCategory: 'all',
    searchQuery: '',
  });
  assert.deepEqual(
    onlyInvestment.map((t) => t.title),
    ['Nifty 50 SIP']
  );

  assert.deepEqual(getCategoriesForActivityFilter('income'), ['Salary & Income']);
  assert.deepEqual(getCategoriesForActivityFilter('investment'), ['Investment Transfer']);
  assert.ok(!getCategoriesForActivityFilter('expense').includes('Salary & Income'));
  assert.ok(!getCategoriesForActivityFilter('expense').includes('Investment Transfer'));
});

test('financial ratios, MoM comparisons, health score, and insights compute accurately without fabricated baseline data', () => {
  const demoTxs = shiftDemoTransactionsToMonth('2026-12');
  const summary = calculateSpendySummary(
    SEED_PROFILE,
    demoTxs,
    SEED_CATEGORY_BUDGETS,
    SEED_INVESTMENTS,
    15,
    '2026-12',
    { isCurrentMonth: true, goals: SEED_GOALS, recurringItems: SEED_RECURRING }
  );

  // Current (Dec): income 95000, spent 12300, invested 25000, savings 82700, cash 57700
  // Previous (Nov): income 95000, spent 14300, invested 15000, savings 80700
  assert.equal(summary.ratios.savingsRatePct, 87.1);
  assert.equal(summary.ratios.budgetUtilizationPct, 35.1);
  assert.equal(summary.ratios.incomeGrowthPct, 0);
  assert.equal(summary.ratios.expenseGrowthPct, -14);
  assert.equal(summary.ratios.savingsGrowthPct, 2.5);

  // Essential (Groceries 3900 + Rent 3800 + Commute 600 = 8300) vs Discretionary (4000)
  assert.equal(summary.ratios.essentialSpendingInr, 8300);
  assert.equal(summary.ratios.discretionarySpendingInr, 4000);
  assert.equal(summary.ratios.essentialRatioPct, 67.5);
  assert.equal(summary.ratios.discretionaryRatioPct, 32.5);

  // Investment Allocation = 77500 / (57700 + 77500) = 57.3%
  assert.equal(summary.ratios.investmentAllocationPct, 57.3);

  // Empty historical spline months (Sep, Oct) must NOT fabricate numbers
  assert.equal(summary.halfYearSpline[0].hasRecordedData, false);
  assert.equal(summary.halfYearSpline[0].earningsInr, 0);
  assert.equal(summary.halfYearSpline[2].month, 'Nov');
  assert.equal(summary.halfYearSpline[2].hasRecordedData, true);
  assert.equal(summary.halfYearSpline[2].expensesInr, 14300);

  // Transparent health score out of 100
  assert.equal(summary.healthScore.available, true);
  assert.ok(summary.healthScore.score !== null && summary.healthScore.score >= 80);
  assert.ok(summary.healthScore.previousScore !== null);
  assert.equal(
    summary.healthScore.components.reduce((s, c) => s + c.maxScore, 0),
    100
  );

  // Smart insights reflect actual records & CSV report exports cleanly
  assert.ok(summary.insights.some((i) => i.id === 'insight-mom-expense'));
  const reportCsv = summaryReportToCsv(summary);
  assert.ok(reportCsv.includes('Savings Rate,87.1%'));
  assert.ok(reportCsv.includes('Budget Utilization,35.1%'));
});

test('edge cases: zero denominators, negative cash flow, and missing historical month return honest null/deficit states', () => {
  const zeroSummary = calculateSpendySummary(
    { ...SEED_PROFILE, monthlyIncomeInr: 0, monthlyBudgetInr: 0, monthlyInvestGoalInr: 0 },
    [],
    [],
    [],
    15,
    '2026-12',
    { isCurrentMonth: true }
  );

  assert.equal(zeroSummary.ratios.savingsRatePct, null);
  assert.equal(zeroSummary.ratios.budgetUtilizationPct, null);
  assert.equal(zeroSummary.ratios.incomeGrowthPct, null);
  assert.equal(zeroSummary.ratios.expenseGrowthPct, null);
  assert.equal(zeroSummary.ratios.savingsGrowthPct, null);
  assert.equal(zeroSummary.ratios.essentialRatioPct, null);
  assert.equal(zeroSummary.ratios.discretionaryRatioPct, null);
  assert.equal(zeroSummary.ratios.investmentAllocationPct, null);
  assert.equal(zeroSummary.healthScore.available, false);
  assert.equal(zeroSummary.healthScore.score, null);
  assert.equal(zeroSummary.healthScore.band, 'Insufficient Data');

  // Negative cash flow & over-budget edge case
  const deficitSummary = calculateSpendySummary(
    { ...SEED_PROFILE, monthlyIncomeInr: 20000, monthlyBudgetInr: 15000 },
    [
      {
        id: 'tx-big-spend',
        title: 'Medical Emergency',
        amountInr: 26000,
        type: 'expense',
        category: 'Rent & Bills',
        upiHandle: 'hosp@upi',
        rail: 'GPay UPI',
        txDate: '2026-12-10',
      },
    ],
    SEED_CATEGORY_BUDGETS,
    [],
    15,
    '2026-12'
  );
  assert.equal(deficitSummary.isNegativeCashFlow, true);
  assert.equal(deficitSummary.netCashFlowInr, -6000);
  assert.equal(deficitSummary.totalBalanceInr, -6000);
  assert.equal(deficitSummary.isOverBudget, true);
  assert.ok((deficitSummary.ratios.budgetUtilizationPct ?? 0) > 170);
  assert.ok(deficitSummary.insights.some((i) => i.id === 'insight-negative-cashflow'));

  // Historical empty month must NOT inject profile monthlyIncomeInr
  const emptyPastMonth = calculateSpendySummary(
    SEED_PROFILE,
    shiftDemoTransactionsToMonth('2026-12'),
    SEED_CATEGORY_BUDGETS,
    SEED_INVESTMENTS,
    1,
    '2026-10',
    { isCurrentMonth: false }
  );
  assert.equal(emptyPastMonth.monthlyIncomeInr, 0);
  assert.equal(emptyPastMonth.totalSpentInr, 0);
  assert.equal(emptyPastMonth.healthScore.available, false);
});

test('UX helpers format en-IN dates, singular/plural score deltas, clean axis ticks, and targeted health recommendations', () => {
  assert.equal(formatDisplayDate('2026-12-21'), '21 Dec');
  assert.equal(formatDisplayDate('2026-12-05', true), '5 Dec 2026');
  assert.equal(formatDisplayDate('invalid-date'), 'invalid-date');

  assert.equal(formatScorePoints(1), '+1 pt');
  assert.equal(formatScorePoints(-1), '-1 pt');
  assert.equal(formatScorePoints(0), '+0 pts');
  assert.equal(formatScorePoints(4), '+4 pts');
  assert.equal(formatScorePoints(-3), '-3 pts');

  const zeroTicks = getNiceAxisTicks(0, 0);
  assert.deepEqual(zeroTicks, { min: 0, mid: 500, max: 1000 });

  const portfolioTicks = getNiceAxisTicks(61200, 77500);
  assert.ok(portfolioTicks.min <= 61200);
  assert.ok(portfolioTicks.max >= 77500);
  assert.equal(portfolioTicks.mid, (portfolioTicks.min + portfolioTicks.max) / 2);

  // Demo seed data has strong savings/budget/momentum but slightly elevated discretionary share (32.5%)
  const demoTxs = shiftDemoTransactionsToMonth('2026-12');
  const demoSummary = calculateSpendySummary(
    SEED_PROFILE,
    demoTxs,
    SEED_CATEGORY_BUDGETS,
    SEED_INVESTMENTS,
    15,
    '2026-12',
    { isCurrentMonth: true, goals: SEED_GOALS, recurringItems: SEED_RECURRING }
  );
  assert.equal(demoSummary.healthScore.available, true);
  assert.ok(
    demoSummary.healthScore.recommendations[0]?.toLowerCase().includes('discretionary'),
    `Expected recommendation to target discretionary share, got: ${demoSummary.healthScore.recommendations[0]}`
  );
});
test('paise precision, IST midnight rollover, real calendar date checks, and UTR/refund status handling', () => {
  assert.equal(toPaise(125.75), 12575);
  assert.equal(fromPaise(12575), 125.75);
  assert.equal(formatInr(125.75), '₹125.75');
  assert.equal(formatInr(125), '₹125');

  // 2026-12-20T20:00:00Z is 2026-12-21T01:30:00+05:30 in IST
  assert.equal(getIstTodayIso(new Date('2026-12-20T20:00:00Z')), '2026-12-21');
  assert.equal(isValidCalendarDate('2026-02-28'), true);
  assert.equal(isValidCalendarDate('2026-02-31'), false);
  assert.equal(isValidCalendarDate('2024-02-29'), true);
  assert.equal(isValidCalendarDate('2025-02-29'), false);

  // Pending, failed, and self_transfer excluded; refund netted in integer paise
  const summary = calculateSpendySummary(
    { ...SEED_PROFILE, monthlyIncomeInr: 50000, monthlyBudgetInr: 20000 },
    [
      {
        id: 'p1',
        title: 'Coffee',
        amountInr: 120.5,
        type: 'expense',
        category: 'Food & Dining',
        upiHandle: 'cafe@ybl',
        rail: 'PhonePe UPI',
        txDate: '2026-12-10',
        status: 'settled',
        transferKind: 'merchant',
      },
      {
        id: 'p2',
        title: 'Lunch',
        amountInr: 200.25,
        type: 'expense',
        category: 'Food & Dining',
        upiHandle: 'lunch@ybl',
        rail: 'GPay UPI',
        txDate: '2026-12-10',
        status: 'settled',
        transferKind: 'merchant',
      },
      {
        id: 'p3',
        title: 'Failed Ticket',
        amountInr: 1500,
        type: 'expense',
        category: 'Commute & Fuel',
        upiHandle: 'irctc@upi',
        rail: 'GPay UPI',
        txDate: '2026-12-10',
        status: 'failed',
        transferKind: 'merchant',
      },
      {
        id: 'p4',
        title: 'Self Transfer',
        amountInr: 10000,
        type: 'expense',
        category: 'Rent & Bills',
        upiHandle: 'me@okicici',
        rail: 'IMPS',
        txDate: '2026-12-10',
        status: 'settled',
        transferKind: 'self_transfer',
      },
      {
        id: 'p5',
        title: 'Coffee Refund',
        amountInr: 20.5,
        type: 'income',
        category: 'Food & Dining',
        upiHandle: 'cafe@ybl',
        rail: 'PhonePe UPI',
        txDate: '2026-12-11',
        status: 'settled',
        transferKind: 'refund',
      },
    ],
    SEED_CATEGORY_BUDGETS,
    [],
    15,
    '2026-12'
  );
  // 120.50 + 200.25 - 20.50 = 300.25
  assert.equal(summary.totalSpentInr, 300.25);

  const parsedRefund = parseUpiAlertText(
    'Refund of Rs 349.50 credited via PhonePe UPI on 12/12/2026 UTR 412345678901'
  );
  assert.equal(parsedRefund.matched, true);
  assert.equal(parsedRefund.amountInr, 349.5);
  assert.equal(parsedRefund.utr, '412345678901');
  assert.equal(parsedRefund.txDate, '2026-12-12');
  assert.equal(parsedRefund.transferKind, 'refund');
  assert.equal(parsedRefund.rail, 'PhonePe UPI');
});
