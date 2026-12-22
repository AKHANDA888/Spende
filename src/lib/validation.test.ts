import test from 'node:test';
import assert from 'node:assert/strict';
import {
  accountCreateSchema,
  authLoginSchema,
  authRegisterSchema,
  authSyncSchema,
  goalMutationSchema,
  investmentMutationSchema,
  accountDeleteSchema,
  adminOverviewQuerySchema,
  presenceHeartbeatSchema,
  profileUpdateSchema,
  transactionMutationSchema,
} from './validation';

test('transactionMutationSchema enforces type/category invariants and bounds', () => {
  // Income category automatically normalizes type to income
  const salaryRes = transactionMutationSchema.safeParse({
    title: 'Payroll Deposit',
    amountInr: 75000,
    type: 'expense',
    category: 'Salary & Income',
    upiHandle: 'payroll@company',
    rail: 'Bank Transfer',
    txDate: '2026-12-17',
  });
  assert.equal(salaryRes.success, true);
  if (salaryRes.success) {
    assert.equal(salaryRes.data.type, 'income');
    assert.equal(salaryRes.data.category, 'Salary & Income');
  }

  // Negative or zero amount is rejected
  const negRes = transactionMutationSchema.safeParse({
    title: 'Negative Test',
    amountInr: -50,
    type: 'expense',
    category: 'Food & Dining',
    upiHandle: 'zomato@upi',
    rail: 'GPay UPI',
    txDate: '2026-12-17',
  });
  assert.equal(negRes.success, false);

  // Malformed date rejected
  const badDateRes = transactionMutationSchema.safeParse({
    title: 'Coffee',
    amountInr: 250,
    type: 'expense',
    category: 'Food & Dining',
    upiHandle: 'cafe@upi',
    rail: 'GPay UPI',
    txDate: '17-12-2026',
  });
  assert.equal(badDateRes.success, false);

  // Impossible calendar date rejected
  const feb31Res = transactionMutationSchema.safeParse({
    title: 'Rent',
    amountInr: 12000,
    type: 'expense',
    category: 'Rent & Bills',
    upiHandle: 'owner@okicici',
    rail: 'NEFT',
    txDate: '2026-02-31',
  });
  assert.equal(feb31Res.success, false);

  // 2 decimals and 12-digit UTR accepted; 3 decimals rejected
  const paiseOk = transactionMutationSchema.safeParse({
    title: 'Chai & Samosa',
    amountInr: 45.5,
    type: 'expense',
    category: 'Food & Dining',
    upiHandle: 'tea@ybl',
    rail: 'PhonePe UPI',
    txDate: '2026-12-17',
    utr: '412345678901',
    status: 'settled',
    transferKind: 'merchant',
  });
  assert.equal(paiseOk.success, true);

  const paise3 = transactionMutationSchema.safeParse({
    title: 'Rounding Check',
    amountInr: 45.555,
    type: 'expense',
    category: 'Food & Dining',
    upiHandle: 'tea@ybl',
    rail: 'PhonePe UPI',
    txDate: '2026-12-17',
  });
  assert.equal(paise3.success, false);
});

test('profileUpdateSchema, accountCreateSchema, goalMutationSchema, and investmentMutationSchema validate inputs strictly', () => {
  assert.equal(
    profileUpdateSchema.safeParse({
      displayName: 'Aarav Mehta',
      upiHandle: 'aarav@okicici',
      bankName: 'HDFC Bank',
      monthlyIncomeInr: 95000,
      monthlyBudgetInr: 35000,
      monthlyInvestGoalInr: 60000,
      onboardingDone: true,
    }).success,
    true
  );

  assert.equal(
    accountCreateSchema.safeParse({
      institutionName: 'ICICI Savings',
      accountType: 'savings',
      upiHandle: 'invalid-upi-without-at',
      maskedNumber: '•••• 1234',
      isPrimary: false,
    }).success,
    false
  );

  assert.equal(
    goalMutationSchema.safeParse({
      name: 'Emergency Fund',
      targetInr: 200000,
      savedInr: 50000,
      targetDate: '2027-06-30',
      category: 'Emergency',
    }).success,
    true
  );

  assert.equal(
    investmentMutationSchema.safeParse({
      name: 'Nifty 50 Index',
      assetType: 'Mutual Fund SIP',
      monthlySipInr: 10000,
      investedInr: 120000,
      currentValueInr: 138000,
    }).success,
    true
  );
});

test('authRegisterSchema and authLoginSchema enforce terms, email, and password length', () => {
  assert.equal(
    authRegisterSchema.safeParse({
      fullName: 'Aarav Mehta',
      email: 'aarav@spendy.app',
      password: 'Password123',
      acceptedTerms: true,
    }).success,
    true
  );

  assert.equal(
    authRegisterSchema.safeParse({
      fullName: 'Aarav Mehta',
      email: 'aarav@spendy.app',
      password: 'Password123',
      acceptedTerms: false,
    }).success,
    false
  );

  assert.equal(
    authRegisterSchema.safeParse({
      fullName: 'Aarav Mehta',
      email: 'aarav@spendy.app',
      password: 'short7!',
      acceptedTerms: true,
    }).success,
    false
  );

  assert.equal(
    authLoginSchema.safeParse({
      email: 'not-an-email',
      password: '123',
    }).success,
    false
  );

  assert.equal(accountDeleteSchema.safeParse({ confirmation: 'delete' }).success, false);
  assert.equal(accountDeleteSchema.safeParse({ confirmation: 'DELETE' }).success, true);
});

test('adminOverviewQuerySchema validates filter, search, limit, and sortBy bounds', () => {
  const defaults = adminOverviewQuerySchema.safeParse({});
  assert.equal(defaults.success, true);
  if (defaults.success) {
    assert.equal(defaults.data.filter, 'real');
    assert.equal(defaults.data.search, '');
    assert.equal(defaults.data.limit, 100);
    assert.equal(defaults.data.sortBy, 'lastActive');
  }

  assert.equal(
    adminOverviewQuerySchema.safeParse({ filter: 'all', limit: '200', sortBy: 'lastLogout' })
      .success,
    true
  );
  assert.equal(adminOverviewQuerySchema.safeParse({ sortBy: 'invalid' }).success, false);
  assert.equal(adminOverviewQuerySchema.safeParse({ filter: 'sample' }).success, true);
  assert.equal(adminOverviewQuerySchema.safeParse({ filter: 'unknown' }).success, false);
  assert.equal(adminOverviewQuerySchema.safeParse({ limit: '201' }).success, false);
  assert.equal(adminOverviewQuerySchema.safeParse({ limit: '0' }).success, false);

  assert.equal(presenceHeartbeatSchema.safeParse({ online: true }).success, true);
  assert.equal(presenceHeartbeatSchema.safeParse({ online: false }).success, true);
  assert.equal(presenceHeartbeatSchema.safeParse({ online: 'yes' }).success, false);
  assert.equal(authSyncSchema.safeParse({ reason: 'refresh' }).success, true);
  assert.equal(authSyncSchema.safeParse({ reason: 'bad' }).success, false);
});

