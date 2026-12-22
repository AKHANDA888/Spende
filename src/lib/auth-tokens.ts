import crypto from 'node:crypto';

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const TOKEN_PREFIX = 'spendy.';
const MIN_PRODUCTION_SECRET_BYTES = 32;

let ephemeralSecret: Buffer | null = null;
let warnedMissingSecret = false;
let cachedDummyHash: string | null = null;

function getSessionSecret(): Buffer {
  const configured = process.env['SESSION_SECRET']?.trim();
  if (configured && Buffer.byteLength(configured, 'utf8') >= MIN_PRODUCTION_SECRET_BYTES) {
    return Buffer.from(configured, 'utf8');
  }

  const isProd = process.env['NODE_ENV'] === 'production';
  const strictRequired = process.env['REQUIRE_SESSION_SECRET'] === 'true';

  if (isProd && strictRequired) {
    throw new Error(
      'SESSION_SECRET must be set to at least 32 bytes when REQUIRE_SESSION_SECRET=true.'
    );
  }

  if (!isProd && configured && configured.length >= 16) {
    return Buffer.from(configured, 'utf8');
  }

  if (!ephemeralSecret) {
    ephemeralSecret = crypto.randomBytes(32);
  }

  if (isProd && !warnedMissingSecret) {
    warnedMissingSecret = true;
    console.warn(
      JSON.stringify({
        severity: 'WARNING',
        component: 'auth_tokens',
        message: configured
          ? 'SESSION_SECRET is shorter than 32 bytes; using an ephemeral 256-bit CSPRNG key for this container instance. Set a 32+ byte SESSION_SECRET in Secret Manager so email/password sessions persist across restarts.'
          : 'SESSION_SECRET is not set; using an ephemeral 256-bit CSPRNG key for this container instance. Set a 32+ byte SESSION_SECRET in Secret Manager so email/password sessions persist across restarts.',
      })
    );
  }

  return ephemeralSecret;
}

/**
 * Call once at server boot to validate SESSION_SECRET (or initialize an ephemeral
 * 256-bit CSPRNG secret when deployed without Secret Manager configured yet).
 */
export function assertSessionSecretConfigured(): void {
  getSessionSecret();
}

export interface SpendyTokenPayload {
  uid: string;
  email: string;
  name: string;
  provider: 'password' | 'sample';
  emailVerified: boolean;
  tv: number;
  jti: string;
  iat: number;
  exp: number;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derived.length) return false;
    return crypto.timingSafeEqual(keyBuf, derived);
  } catch {
    return false;
  }
}

/**
 * Equalizes scrypt verification time when an account email does not exist.
 */
export function runDummyPasswordCheck(password: string): false {
  if (!cachedDummyHash) {
    cachedDummyHash = hashPassword(crypto.randomBytes(24).toString('hex'));
  }
  verifyPassword(password, cachedDummyHash);
  return false;
}

export function generateReadableSamplePassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(12);
  let raw = '';
  for (let i = 0; i < 12; i += 1) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  return `Sp-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

export function signSpendySessionToken(params: {
  uid: string;
  email: string;
  name: string;
  provider: 'password' | 'sample';
  emailVerified: boolean;
  tokenVersion?: number;
  ttlMs?: number;
}): string {
  const now = Date.now();
  const payload: SpendyTokenPayload = {
    uid: params.uid,
    email: params.email,
    name: params.name,
    provider: params.provider,
    emailVerified: params.emailVerified,
    tv: Math.max(1, Math.round(params.tokenVersion ?? 1)),
    jti: crypto.randomUUID(),
    iat: now,
    exp: now + (params.ttlMs ?? SESSION_TTL_MS),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');
  return `${TOKEN_PREFIX}${payloadB64}.${sigB64}`;
}

export function isSpendySessionToken(token: string): boolean {
  return token.startsWith(TOKEN_PREFIX);
}

export function verifySpendySessionToken(token: string): SpendyTokenPayload | null {
  if (!isSpendySessionToken(token)) return null;
  const rest = token.slice(TOKEN_PREFIX.length);
  const dotIdx = rest.indexOf('.');
  if (dotIdx <= 0) return null;

  const payloadB64 = rest.slice(0, dotIdx);
  const sigB64 = rest.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest();

  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(sigB64, 'base64url');
  } catch {
    return null;
  }

  if (providedSig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(providedSig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as Partial<SpendyTokenPayload>;
    if (
      typeof parsed.uid !== 'string' ||
      typeof parsed.email !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    return {
      uid: parsed.uid,
      email: parsed.email,
      name: typeof parsed.name === 'string' ? parsed.name : 'Spendy Member',
      provider: parsed.provider === 'sample' ? 'sample' : 'password',
      emailVerified: Boolean(parsed.emailVerified),
      tv: typeof parsed.tv === 'number' && parsed.tv >= 1 ? parsed.tv : 1,
      jti: typeof parsed.jti === 'string' ? parsed.jti : '',
      iat: typeof parsed.iat === 'number' ? parsed.iat : 0,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

/**
 * Verifies an HMAC-SHA256 webhook signature over raw body bytes with a ±5 min replay window.
 */
export function verifyWebhookHmac(params: {
  rawBody: Buffer;
  signatureHeader: string | undefined;
  timestampHeader: string | undefined;
  secret: string | undefined;
  maxSkewMs?: number;
}): boolean {
  const { rawBody, signatureHeader, timestampHeader, secret, maxSkewMs = 5 * 60 * 1000 } = params;
  if (!secret || secret.length < 16 || !signatureHeader || !timestampHeader) return false;
  const ts = Number(timestampHeader);
  if (!Number.isFinite(ts)) return false;
  const tsMs = ts < 1e12 ? ts * 1000 : ts;
  if (Math.abs(Date.now() - tsMs) > maxSkewMs) return false;

  const cleanSig = signatureHeader.replace(/^sha256=/i, '').trim();
  const signedPayload = Buffer.concat([
    Buffer.from(`${timestampHeader}.`, 'utf8'),
    rawBody,
  ]);
  const expected = crypto.createHmac('sha256', secret).update(signedPayload).digest();
  let provided: Buffer;
  try {
    provided = Buffer.from(cleanSig, 'hex');
  } catch {
    return false;
  }
  if (provided.length !== expected.length) return false;
  return crypto.timingSafeEqual(provided, expected);
}
