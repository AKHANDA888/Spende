import crypto from 'node:crypto';

export type AaProviderName = 'sandbox' | 'setu' | 'finvu' | 'onemoney';

export interface AaConsentRequestInput {
  userId: number;
  fipId: string;
  fipName: string;
  fiTypes: string[];
  durationMonths: number;
  fetchFrequency: 'daily' | 'weekly' | 'on_demand';
  purpose: string;
}

export interface AaConsentCreateResult {
  provider: AaProviderName;
  mode: 'sandbox' | 'live';
  consentHandle: string;
  redirectUrl: string | null;
  status: 'pending' | 'active';
  expiresAt: Date;
}

export const SUPPORTED_FIPS = [
  { id: 'HDFC-FIP', name: 'HDFC Bank' },
  { id: 'ICICI-FIP', name: 'ICICI Bank' },
  { id: 'SBI-FIP', name: 'State Bank of India (SBI)' },
  { id: 'AXIS-FIP', name: 'Axis Bank' },
  { id: 'KOTAK-FIP', name: 'Kotak Mahindra Bank' },
  { id: 'IDFC-FIP', name: 'IDFC FIRST Bank' },
] as const;

export const SUPPORTED_FI_TYPES = [
  { id: 'DEPOSIT', label: 'Savings & Deposit Accounts' },
  { id: 'TERM_DEPOSIT', label: 'Fixed Deposits (FD/RD)' },
  { id: 'MUTUAL_FUNDS', label: 'Mutual Funds' },
  { id: 'ETF', label: 'ETFs & Equities' },
  { id: 'NPS', label: 'NPS Retirement' },
] as const;

export function getAaAdapterConfig(): {
  provider: AaProviderName;
  mode: 'sandbox' | 'live';
  configured: boolean;
} {
  const rawProvider = (process.env['AA_PROVIDER'] ?? 'sandbox').toLowerCase();
  const provider: AaProviderName =
    rawProvider === 'setu' || rawProvider === 'finvu' || rawProvider === 'onemoney'
      ? rawProvider
      : 'sandbox';

  const hasLiveCreds = Boolean(
    process.env['AA_TSP_BASE_URL']?.trim() &&
      process.env['AA_TSP_CLIENT_ID']?.trim() &&
      process.env['AA_TSP_CLIENT_SECRET']?.trim()
  );

  return {
    provider,
    mode: provider !== 'sandbox' && hasLiveCreds ? 'live' : 'sandbox',
    configured: hasLiveCreds,
  };
}

/**
 * Initiates an Account Aggregator consent request.
 * In Sandbox mode (default when live TSP credentials are absent), creates a
 * verifiable local handle so the full consent lifecycle (approve/revoke/audit)
 * can be exercised safely without calling external bank rails.
 */
export async function initiateAaConsentRequest(
  input: AaConsentRequestInput
): Promise<AaConsentCreateResult> {
  const cfg = getAaAdapterConfig();
  const expiresAt = new Date();
  expiresAt.setMonth(expiresAt.getMonth() + Math.max(1, Math.min(24, input.durationMonths)));

  const nonce = crypto.randomBytes(6).toString('hex');
  const consentHandle = `${cfg.provider}-${input.fipId.toLowerCase()}-${nonce}`;

  // When live TSP credentials are provided, replace this stub with the vendor's
  // signed server-to-server consent creation request using process.env secrets.
  return {
    provider: cfg.provider,
    mode: cfg.mode,
    consentHandle,
    redirectUrl: null,
    status: 'pending',
    expiresAt,
  };
}
