import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMerchantRules,
  computeSplitBill,
  findPotentialDuplicates,
  parseUpiAlertText,
  type MerchantRule,
  type SpendyTransaction,
} from '../utils/spendy';
import {
  AI_ALLOWED_CATEGORIES,
  isAllowedAiCategory,
  stripFinancialPiiForAi,
} from './categorize-privacy';

test('computeSplitBill calculates equal and custom shares with exact paise rounding', () => {
  const equal = computeSplitBill({ totalPaidInr: 2400, peopleCount: 4 });
  assert.equal(equal.totalPaidInr, 2400);
  assert.equal(equal.peopleCount, 4);
  assert.equal(equal.myShareInr, 600);
  assert.equal(equal.friendsOweInr, 1800);
  assert.equal(
    equal.noteLine,
    'Split bill: paid ₹2,400 · my share ₹600 · 3 friends owe ₹1,800'
  );

  const uneven = computeSplitBill({ totalPaidInr: 100, peopleCount: 3 });
  assert.equal(uneven.myShareInr, 33.33);
  assert.equal(uneven.friendsOweInr, 66.67);

  const custom = computeSplitBill({
    totalPaidInr: 2400,
    peopleCount: 4,
    customMyShareInr: 800,
  });
  assert.equal(custom.myShareInr, 800);
  assert.equal(custom.friendsOweInr, 1600);

  // Clamp custom share above totalPaidInr
  const clamped = computeSplitBill({
    totalPaidInr: 500,
    peopleCount: 2,
    customMyShareInr: 999,
  });
  assert.equal(clamped.myShareInr, 500);
  assert.equal(clamped.friendsOweInr, 0);
});

test('findPotentialDuplicates flags UTR matches, exact date+amount matches, similar merchants, and ignores unrelated rows', () => {
  const existing: SpendyTransaction[] = [
    {
      id: 'tx-1',
      title: 'Ramesh Tea Stall',
      amountInr: 120,
      type: 'expense',
      category: 'Food & Dining',
      upiHandle: 'ramesh.tea@ybl',
      rail: 'PhonePe UPI',
      txDate: '2026-12-20',
      utr: '435678901234',
      status: 'settled',
      transferKind: 'merchant',
    },
    {
      id: 'tx-2',
      title: 'Metro Card',
      amountInr: 500,
      type: 'expense',
      category: 'Commute & Fuel',
      upiHandle: 'dmrc@upi',
      rail: 'GPay UPI',
      txDate: '2026-12-10',
      status: 'settled',
      transferKind: 'merchant',
    },
  ];

  // Exact UTR match even on a different date
  const utrMatch = findPotentialDuplicates(
    {
      title: 'Tea',
      amountInr: 120,
      type: 'expense',
      txDate: '2026-12-21',
      utr: '435678901234',
    },
    existing
  );
  assert.equal(utrMatch.length, 1);
  assert.equal(utrMatch[0].reason, 'utr');
  assert.equal(utrMatch[0].transaction.id, 'tx-1');

  // Same date + amount match
  const dateAmountMatch = findPotentialDuplicates(
    {
      title: 'Snacks & Chai',
      amountInr: 120,
      type: 'expense',
      txDate: '2026-12-20',
    },
    existing
  );
  assert.equal(dateAmountMatch.length, 1);
  assert.equal(dateAmountMatch[0].reason, 'same_amount_and_day');

  // Adjacent day + same amount + similar merchant name
  const similarMatch = findPotentialDuplicates(
    {
      title: 'Ramesh Tea',
      amountInr: 120,
      type: 'expense',
      txDate: '2026-12-21',
    },
    existing
  );
  assert.equal(similarMatch.length, 1);
  assert.equal(similarMatch[0].reason, 'similar_merchant');

  // Different amount should return no warning
  const noMatch = findPotentialDuplicates(
    {
      title: 'Lunch',
      amountInr: 350,
      type: 'expense',
      txDate: '2026-12-20',
    },
    existing
  );
  assert.equal(noMatch.length, 0);
});

test('applyMerchantRules prioritizes VPA rules and matches merchant keywords deterministically', () => {
  const rules: MerchantRule[] = [
    {
      id: 'r1',
      matchType: 'vpa',
      matchPattern: 'ramesh.tea@ybl',
      category: 'Food & Dining',
      rail: 'PhonePe UPI',
    },
    {
      id: 'r2',
      matchType: 'merchant',
      matchPattern: 'uber',
      category: 'Commute & Fuel',
    },
  ];

  const byVpa = applyMerchantRules(
    { upiHandle: 'RAMESH.TEA@YBL', title: 'UPI-1234' },
    rules
  );
  assert.equal(byVpa?.category, 'Food & Dining');
  assert.equal(byVpa?.rail, 'PhonePe UPI');

  const byKeyword = applyMerchantRules(
    { title: 'Paid to Uber India Systems' },
    rules
  );
  assert.equal(byKeyword?.category, 'Commute & Fuel');

  const missed = applyMerchantRules(
    { title: 'Apollo Pharmacy', upiHandle: 'apollo@okaxis' },
    rules
  );
  assert.equal(missed, null);
});

test('parseUpiAlertText parses multi-bank SMS templates, reversal/pending status, and applies merchant rules', () => {
  const rules: MerchantRule[] = [
    {
      id: 'r1',
      matchType: 'vpa',
      matchPattern: 'ramesh.tea@ybl',
      category: 'Food & Dining',
      rail: 'PhonePe UPI',
    },
  ];

  const sbiSms = parseUpiAlertText(
    'Dear UPI user A/C X1234 debited by 45.50 on date 18/12/2026 trf to ramesh.tea@ybl Refno 512345678901.',
    rules
  );
  assert.equal(sbiSms.matched, true);
  assert.equal(sbiSms.amountInr, 45.5);
  assert.equal(sbiSms.utr, '512345678901');
  assert.equal(sbiSms.upiHandle, 'ramesh.tea@ybl');
  assert.equal(sbiSms.category, 'Food & Dining');
  assert.equal(sbiSms.rail, 'PhonePe UPI');

  const cardSms = parseUpiAlertText(
    'Spent INR 1,299.00 on Credit Card XX4421 at Swiggy Instamart on 19/12/2026'
  );
  assert.equal(cardSms.matched, true);
  assert.equal(cardSms.amountInr, 1299);
  assert.equal(cardSms.rail, 'Credit Card');
  assert.equal(cardSms.type, 'expense');

  const pendingSms = parseUpiAlertText(
    'Rs. 500.00 debited via PhonePe UPI to merchant@ybl is pending confirmation. UTR 612345678901'
  );
  assert.equal(pendingSms.matched, true);
  assert.equal(pendingSms.status, 'pending');

  const reversedSms = parseUpiAlertText(
    'Rs. 250.00 reversed to your bank A/c for failed UPI txn. Ref 712345678901'
  );
  assert.equal(reversedSms.matched, true);
  assert.equal(reversedSms.status, 'reversed');
  assert.equal(reversedSms.transferKind, 'refund');
});

test('stripFinancialPiiForAi removes VPAs, UTRs, account numbers, phones, amounts, and rail prefixes', () => {
  const raw = 'UPI/435678901234/Swiggy India/swiggy@okhdfcbank/A/C XX1234 Rs. 480.50 +91 9876543210';
  const cleaned = stripFinancialPiiForAi(raw);
  assert.ok(!cleaned.includes('435678901234'));
  assert.ok(!cleaned.includes('swiggy@okhdfcbank'));
  assert.ok(!cleaned.includes('9876543210'));
  assert.ok(!cleaned.includes('480.50'));
  assert.ok(!cleaned.includes('XX1234'));
  assert.ok(cleaned.toLowerCase().includes('swiggy'));

  assert.equal(stripFinancialPiiForAi('DMart Ready Groceries 1299.00'), 'DMart Ready Groceries');
  assert.equal(isAllowedAiCategory('Food & Dining'), true);
  assert.equal(isAllowedAiCategory('Not A Real Category'), false);
  assert.ok(AI_ALLOWED_CATEGORIES.includes('Shopping'));
});
