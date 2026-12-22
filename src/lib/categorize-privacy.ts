import type { TransactionCategory } from '../utils/spendy.ts';

/**
 * Strips sensitive Indian financial identifiers before sending a merchant label
 * to an optional opt-in categorization model.
 * Never sends VPAs, 12-digit UTRs, card/account numbers, phone numbers, or rupee amounts.
 */
export function stripFinancialPiiForAi(rawLabel: string): string {
  return rawLabel
    // Remove UPI VPAs (e.g. merchant@okicici, 9876543210@ybl)
    .replace(/\b[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\b/g, ' ')
    // Remove common payment rail prefixes
    .replace(/\b(UPI|IMPS|NEFT|RTGS|POS|ATM|ACH|ECS|NACH|RRN|UTR|REF|TXN|ORDER|ID)\b/gi, ' ')
    // Remove rupee/INR amounts and standalone decimal amounts (e.g. 1,299.00)
    .replace(/(?:₹|rs\.?|inr)\s*\d[\d,]*(?:\.\d{1,2})?/gi, ' ')
    .replace(/\b\d[\d,]*\.\d{1,2}\b/g, ' ')
    // Remove long numeric tokens (UTRs, account numbers, phone numbers, dates, card fragments)
    .replace(/\b\d{4,}\b/g, ' ')
    // Remove masked account/card patterns like XXXX1234 or ****4567
    .replace(/[xX*]{2,}\d*/g, ' ')
    // Remove separators and collapse whitespace
    .replace(/[/\\|:;_#@]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 64);
}

export const AI_ALLOWED_CATEGORIES: readonly TransactionCategory[] = [
  'Groceries',
  'Food & Dining',
  'Commute & Fuel',
  'Entertainment',
  'Shopping',
  'Rent & Bills',
  'Salary & Income',
  'Investment Transfer',
] as const;

export function isAllowedAiCategory(value: unknown): value is TransactionCategory {
  return (
    typeof value === 'string' &&
    (AI_ALLOWED_CATEGORIES as readonly string[]).includes(value)
  );
}
