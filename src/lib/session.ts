export interface SpendyAuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
  provider: 'google' | 'password' | 'sample';
}

export interface SampleCredentialsInfo {
  email: string;
  password: string;
}

// Held strictly in JS memory (never written to localStorage or sessionStorage)
let inMemoryToken: string | null = null;
let inMemoryUser: SpendyAuthUser | null = null;
let inMemorySampleCredentials: SampleCredentialsInfo | null = null;

export function setSpendySession(
  token: string,
  user: SpendyAuthUser,
  sampleCredentials?: SampleCredentialsInfo | null
): void {
  inMemoryToken = token;
  inMemoryUser = user;
  inMemorySampleCredentials = sampleCredentials ?? null;
}

export function clearSpendySession(): void {
  inMemoryToken = null;
  inMemoryUser = null;
  inMemorySampleCredentials = null;
}

export function getSpendySessionToken(): string | null {
  return inMemoryToken;
}

export function getSpendySessionUser(): SpendyAuthUser | null {
  return inMemoryUser;
}

export function getSampleCredentials(): SampleCredentialsInfo | null {
  return inMemorySampleCredentials;
}
