import crypto from 'node:crypto';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { checkDbReady, closeDbPool } from './src/db/index.ts';
import {
  AccountLockedError,
  BadRequestError,
  ConflictError,
  EmailAlreadyExistsError,
  InvalidCredentialsError,
  ResourceNotFoundError,
  approveAaConsentSandboxForUser,
  authenticatePasswordUser,
  cleanupExpiredSampleAccounts,
  commitStatementImportForUser,
  computeAnalyticsFromSql,
  contributeGoalForUser,
  createAaConsentForUser,
  createAccountForUser,
  createGoalForUser,
  createHouseholdForUser,
  createInvestmentForUser,
  createRecurringForUser,
  createSampleAccountWithSeed,
  createTransactionForUser,
  deleteAccountForUser,
  deleteGoalForUser,
  deleteInvestmentForUser,
  deleteMerchantRuleForUser,
  deleteRecurringForUser,
  deleteTransactionForUser,
  deleteUserAccountAndData,
  enqueueAaSyncJob,
  exportAllUserData,
  fetchTransactionsBatchForExport,
  findDbUserByUid,
  findExistingTransactionKeysForUser,
  getAdminOverviewStats,
  getFullWorkspace,
  getWeeklyDigestForUser,
  invalidateUserSessions,
  isAdminUser,
  joinHouseholdByCodeForUser,
  listAaConsentEventsForUser,
  listAaConsentsForUser,
  listAccountsForUser,
  listAuditLogsForUser,
  listConsentsForUser,
  listHouseholdsForUser,
  listImportBatchesForUser,
  listMerchantRulesForUser,
  listTransactionsForUser,
  logRecurringForUser,
  markNotificationReadForUser,
  recordAuditLog,
  recordConsentForUser,
  registerPasswordUser,
  removeHouseholdMemberForUser,
  revokeAaConsentForUser,
  revokeConsentForUser,
  rollbackImportBatchForUser,
  saveProfileAndPrimaryAccount,
  topUpInvestmentForUser,
  touchUserPresence,
  updateDigestPreferenceForUser,
  updateGoalForUser,
  updateHouseholdForUser,
  updateHouseholdMemberRoleForUser,
  updateInvestmentForUser,
  updateMonthlyBudgetForUser,
  updateTransactionForUser,
  upsertAuthenticatedUser,
  upsertCategoryBudgetForUser,
  upsertMerchantRuleForUser,
} from './src/db/repository.ts';
import {
  SUPPORTED_FIPS,
  SUPPORTED_FI_TYPES,
  getAaAdapterConfig,
  initiateAaConsentRequest,
} from './src/lib/aa-adapter.ts';
import {
  publishAdminEvent,
  subscribeAdminEvents,
} from './src/lib/admin-events.ts';
import {
  assertSessionSecretConfigured,
  generateReadableSamplePassword,
  hashPassword,
  signSpendySessionToken,
  verifyWebhookHmac,
} from './src/lib/auth-tokens.ts';
import {
  AI_ALLOWED_CATEGORIES,
  isAllowedAiCategory,
  stripFinancialPiiForAi,
} from './src/lib/categorize-privacy.ts';
import {
  StatementFormatError,
  parseBankStatementCsv,
} from './src/lib/statement-import.ts';
import {
  aaConsentCreateSchema,
  accountCreateSchema,
  accountDeleteSchema,
  adminOverviewQuerySchema,
  analyticsQuerySchema,
  authLoginSchema,
  authRegisterSchema,
  authSyncSchema,
  categorizeMerchantsSchema,
  categoryBudgetSchema,
  consentCreateSchema,
  digestPreferencesSchema,
  goalContributeSchema,
  goalMutationSchema,
  householdCreateSchema,
  householdJoinSchema,
  householdMemberRoleSchema,
  householdUpdateSchema,
  importCommitSchema,
  importPreviewSchema,
  investmentMutationSchema,
  investmentTopUpSchema,
  merchantRuleMutationSchema,
  monthlyBudgetSchema,
  presenceHeartbeatSchema,
  profileUpdateSchema,
  recurringLogSchema,
  recurringMutationSchema,
  reportExportQuerySchema,
  transactionMutationSchema,
  transactionsQuerySchema,
} from './src/lib/validation.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { createRateLimiter, getRateLimitBackendMode } from './src/middleware/rateLimit.ts';
import {
  TRANSACTIONS_CSV_HEADER,
  applyMerchantRules,
  formatTransactionCsvRow,
  getIstTodayIso,
  summaryReportToCsv,
} from './src/utils/spendy.ts';

dotenv.config();

const PORT = Number(process.env['PORT']) || 3000;
const IS_PROD = process.env['NODE_ENV'] === 'production';

type RequestWithRaw = Request & { rawBody?: Buffer; requestId?: string };

class UnauthorizedSessionError extends Error {
  constructor(message = 'Session has been invalidated. Please sign in again.') {
    super(message);
    this.name = 'UnauthorizedSessionError';
  }
}

const authIpLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 10,
  keyPrefix: 'auth-ip',
});

const authAccountLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 10,
  keyPrefix: 'auth-acct',
  keyFn: (req) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    return `${req.ip || 'unknown'}:${email || 'anon'}`;
  },
});

const sampleLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 5,
  keyPrefix: 'auth-sample',
});

const apiLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 120,
  keyPrefix: 'api-general',
});

const reportLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 20,
  keyPrefix: 'api-report',
});

const importLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 15,
  keyPrefix: 'api-import',
});

const webhookLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 60,
  keyPrefix: 'webhook-aa',
});

function parseAllowedCorsOrigins(): Set<string> {
  const configured = process.env['CORS_ORIGINS'] ?? '';
  const list = configured
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  return new Set(list);
}

const ALLOWED_CORS_ORIGINS = parseAllowedCorsOrigins();

/**
 * Read-only user lookup for standard authenticated endpoints.
 * Enforces immediate server-side session revocation via token_version & tokens_invalidated_at.
 */
async function resolveDbUser(req: AuthRequest) {
  const tokenUser = req.user!;
  const dbUser = await findDbUserByUid(tokenUser.uid);
  if (!dbUser) {
    throw new UnauthorizedSessionError('Account not provisioned. Please sign in again.');
  }
  if (tokenUser.tokenSource === 'spendy') {
    if (
      typeof tokenUser.tokenVersion === 'number' &&
      tokenUser.tokenVersion !== dbUser.tokenVersion
    ) {
      throw new UnauthorizedSessionError();
    }
  }
  if (
    dbUser.tokensInvalidatedAt &&
    typeof tokenUser.issuedAtMs === 'number' &&
    tokenUser.issuedAtMs > 0 &&
    tokenUser.issuedAtMs <= dbUser.tokensInvalidatedAt.getTime()
  ) {
    throw new UnauthorizedSessionError();
  }
  return dbUser;
}

function handleRouteError(res: Response, error: unknown, fallbackMessage: string): void {
  if (error instanceof UnauthorizedSessionError) {
    res.status(401).json({ error: error.message });
    return;
  }
  if (error instanceof AccountLockedError) {
    res.setHeader('Retry-After', String(error.retryAfterSeconds));
    res.status(423).json({ error: error.message });
    return;
  }
  if (error instanceof BadRequestError || error instanceof StatementFormatError) {
    res.status(400).json({ error: error.message });
    return;
  }
  if (error instanceof ResourceNotFoundError) {
    res.status(404).json({ error: error.message });
    return;
  }
  if (error instanceof EmailAlreadyExistsError || error instanceof ConflictError) {
    res.status(409).json({ error: error.message });
    return;
  }
  if (error instanceof InvalidCredentialsError) {
    res.status(401).json({ error: error.message });
    return;
  }
  console.error(
    JSON.stringify({
      severity: 'ERROR',
      component: 'express_route',
      message: fallbackMessage,
      code: (error as { code?: string })?.code ?? 'INTERNAL',
    })
  );
  res.status(500).json({ error: fallbackMessage });
}

function buildContentSecurityPolicy(): string {
  const scriptSrc = IS_PROD
    ? `'self' https://apis.google.com https://accounts.google.com https://www.gstatic.com`
    : `'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://accounts.google.com https://www.gstatic.com`;
  const connectSrc = [
    `'self'`,
    'https://*.googleapis.com',
    'https://*.firebaseapp.com',
    'https://*.google.com',
    'https://securetoken.googleapis.com',
    'https://identitytoolkit.googleapis.com',
  ].join(' ');
  const frameSrc = `'self' https://*.firebaseapp.com https://accounts.google.com https://*.google.com`;
  const frameAncestors = `'self' https://*.google.com https://*.googleapis.com https://aistudio.google.com https://*.aistudio.google.com https://*.run.app`;

  return [
    `default-src 'self'`,
    `base-uri 'self'`,
    `object-src 'none'`,
    `script-src ${scriptSrc}`,
    `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`,
    `font-src 'self' data: https://fonts.gstatic.com`,
    `img-src 'self' data: blob: https://*.googleusercontent.com https://*.gstatic.com`,
    `connect-src ${connectSrc}`,
    `frame-src ${frameSrc}`,
    `frame-ancestors ${frameAncestors}`,
  ].join('; ');
}

async function startServer() {
  assertSessionSecretConfigured();

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Larger JSON cap exclusively for statement import preview/commit routes
  const jsonParserDefault = express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      (req as RequestWithRaw).rawBody = buf;
    },
  });
  const jsonParserImport = express.json({ limit: '6mb' });

  app.use((req, res, next) => {
    const startMs = Date.now();
    const incomingId = req.headers['x-request-id'];
    const reqId =
      typeof incomingId === 'string' && /^[a-zA-Z0-9_-]{6,64}$/.test(incomingId)
        ? incomingId
        : crypto.randomUUID();
    (req as RequestWithRaw).requestId = reqId;
    res.setHeader('X-Request-Id', reqId);

    // Security headers
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    if (IS_PROD) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    res.setHeader('Content-Security-Policy', buildContentSecurityPolicy());

    // Explicit CORS allowlist for API requests
    const origin = req.headers.origin;
    if (typeof origin === 'string' && req.path.startsWith('/api/')) {
      const hostOrigin = `${req.protocol}://${req.get('host')}`;
      if (origin === hostOrigin || ALLOWED_CORS_ORIGINS.has(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader(
          'Access-Control-Allow-Methods',
          'GET, POST, PUT, PATCH, DELETE, OPTIONS'
        );
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization, Idempotency-Key, X-Request-Id'
        );
      }
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }

    res.on('finish', () => {
      if (req.path.startsWith('/api/')) {
        console.log(
          JSON.stringify({
            severity: res.statusCode >= 500 ? 'ERROR' : res.statusCode >= 400 ? 'WARNING' : 'INFO',
            component: 'http',
            requestId: reqId,
            method: req.method,
            path: req.path, // never log query strings or Authorization headers
            status: res.statusCode,
            latencyMs: Date.now() - startMs,
          })
        );
      }
    });
    next();
  });

  app.use('/api/imports', jsonParserImport);
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/imports')) {
      next();
      return;
    }
    jsonParserDefault(req, res, next);
  });

  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  // Liveness & readiness probes
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, status: 'live' });
  });

  app.get('/api/health/ready', async (_req, res) => {
    const dbReady = await checkDbReady(2500);
    res.status(dbReady ? 200 : 503).json({
      ok: dbReady,
      status: dbReady ? 'ready' : 'unavailable',
      database: dbReady ? 'connected' : 'unreachable',
    });
  });

  // Email/password registration (PostgreSQL + scrypt + HMAC Bearer session token)
  app.post('/api/auth/register', authIpLimiter, authAccountLimiter, async (req, res) => {
    const parsed = authRegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: 'Invalid registration details.', details: parsed.error.flatten() });
      return;
    }
    try {
      const passwordHash = hashPassword(parsed.data.password);
      const created = await registerPasswordUser({
        fullName: parsed.data.fullName,
        email: parsed.data.email,
        passwordHash,
      });
      const token = signSpendySessionToken({
        uid: created.user.uid,
        email: created.user.email,
        name: created.user.displayName,
        provider: 'password',
        emailVerified: created.user.emailVerified,
        tokenVersion: created.user.tokenVersion,
      });
      publishAdminEvent({
        eventType: 'register',
        userId: created.user.id,
        authProvider: 'password',
        isSample: false,
      });
      res.status(201).json({
        token,
        user: {
          uid: created.user.uid,
          email: created.user.email,
          displayName: created.user.displayName,
          emailVerified: created.user.emailVerified,
          provider: 'password',
        },
        workspace: created.workspace,
      });
    } catch (error) {
      handleRouteError(res, error, 'Failed to create account.');
    }
  });

  // Email/password login (PostgreSQL + scrypt verification + exponential lockout)
  app.post('/api/auth/login', authIpLimiter, authAccountLimiter, async (req, res) => {
    const parsed = authLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid email and password.' });
      return;
    }
    try {
      const result = await authenticatePasswordUser({
        email: parsed.data.email,
        password: parsed.data.password,
      });
      const token = signSpendySessionToken({
        uid: result.user.uid,
        email: result.user.email,
        name: result.user.displayName,
        provider: result.user.provider,
        emailVerified: result.user.emailVerified,
        tokenVersion: result.user.tokenVersion,
      });
      publishAdminEvent({
        eventType: 'login',
        userId: result.user.id,
        authProvider: result.user.provider,
        isSample: result.user.provider === 'sample',
      });
      res.json({
        token,
        user: {
          uid: result.user.uid,
          email: result.user.email,
          displayName: result.user.displayName,
          emailVerified: result.user.emailVerified,
          provider: result.user.provider,
        },
        workspace: result.workspace,
      });
    } catch (error) {
      handleRouteError(res, error, 'Failed to sign in.');
    }
  });

  // Provision instant 24h sample sandbox credentials + seeded PostgreSQL ledger
  app.post('/api/auth/sample', sampleLimiter, async (_req, res) => {
    try {
      const suffix = crypto.randomBytes(4).toString('hex');
      const email = `aarav.sample.${suffix}@spendy.app`;
      const password = generateReadableSamplePassword();
      const passwordHash = hashPassword(password);

      const created = await createSampleAccountWithSeed({ email, passwordHash });
      const token = signSpendySessionToken({
        uid: created.user.uid,
        email: created.user.email,
        name: created.user.displayName,
        provider: 'sample',
        emailVerified: true,
        tokenVersion: created.user.tokenVersion,
      });

      publishAdminEvent({
        eventType: 'sample_start',
        userId: created.user.id,
        authProvider: 'sample',
        isSample: true,
      });

      res.status(201).json({
        token,
        credentials: { email, password },
        user: {
          uid: created.user.uid,
          email: created.user.email,
          displayName: created.user.displayName,
          emailVerified: true,
          provider: 'sample',
        },
        workspace: created.workspace,
      });
    } catch (error) {
      handleRouteError(res, error, 'Failed to generate sample credentials.');
    }
  });

  // Explicit logout invalidates issued tokens immediately via token_version + tokens_invalidated_at
  app.post('/api/auth/logout', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await findDbUserByUid(req.user!.uid);
      if (dbUser) {
        const loggedOut = await invalidateUserSessions(dbUser.id);
        if (loggedOut) {
          publishAdminEvent({
            eventType: 'logout',
            userId: dbUser.id,
            authProvider: loggedOut.authProvider,
            isSample: loggedOut.isSample,
            timestamp: loggedOut.loggedOutAt,
          });
        }
      }
      res.json({ ok: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to sign out cleanly.');
    }
  });

  // Lightweight presence heartbeat so Admin "Online Now" stays accurate even on tab close
  app.post('/api/auth/heartbeat', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    const parsed = presenceHeartbeatSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid heartbeat payload.' });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const updated = await touchUserPresence(dbUser.id, parsed.data.online);
      if (updated && updated.changed) {
        publishAdminEvent({
          eventType: updated.isOnline ? 'presence_online' : 'presence_offline',
          userId: dbUser.id,
          authProvider: updated.authProvider,
          isSample: updated.isSample,
        });
      }
      res.json({ ok: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update presence.');
    }
  });

  // Sync user login/signup and bootstrap PostgreSQL workspace (only endpoint that provisions missing rows)
  app.post('/api/auth/sync', requireAuth, authIpLimiter, async (req: AuthRequest, res) => {
    const parsed = authSyncSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid sync request.' });
      return;
    }
    try {
      const tokenUser = req.user!;
      const syncReason = parsed.data.reason ?? 'login';
      const dbUser = await upsertAuthenticatedUser({
        uid: tokenUser.uid,
        email: tokenUser.email ?? `${tokenUser.uid}@users.spendy.local`,
        emailVerified: Boolean(tokenUser.email_verified),
        displayName: typeof tokenUser.name === 'string' ? tokenUser.name : undefined,
        authProvider:
          typeof tokenUser.firebase?.sign_in_provider === 'string'
            ? tokenUser.firebase.sign_in_provider
            : 'firebase',
        acceptedTerms: parsed.data.acceptedTerms,
        reason: syncReason,
      });

      if (syncReason !== 'refresh') {
        publishAdminEvent({
          eventType: dbUser.loginCount <= 1 ? 'register' : 'login',
          userId: dbUser.id,
          authProvider: dbUser.authProvider,
          isSample: dbUser.isSample || dbUser.authProvider === 'sample',
        });
      }

      await recordAuditLog({
        userId: dbUser.id,
        action: 'USER_SESSION_SYNC',
        entityType: 'users',
        entityId: dbUser.id,
      });

      const workspace = await getFullWorkspace(
        dbUser.id,
        dbUser.uid,
        dbUser.email,
        dbUser.emailVerified
      );
      res.json(workspace);
    } catch (error) {
      handleRouteError(res, error, 'Failed to synchronize authenticated workspace.');
    }
  });

  app.get('/api/workspace', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      const workspace = await getFullWorkspace(
        dbUser.id,
        dbUser.uid,
        dbUser.email,
        dbUser.emailVerified
      );
      res.json(workspace);
    } catch (error) {
      handleRouteError(res, error, 'Failed to fetch workspace.');
    }
  });

  app.get('/api/profile', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      const workspace = await getFullWorkspace(
        dbUser.id,
        dbUser.uid,
        dbUser.email,
        dbUser.emailVerified
      );
      res.json({ profile: workspace.profile, user: workspace.user });
    } catch (error) {
      handleRouteError(res, error, 'Failed to fetch profile.');
    }
  });

  app.put('/api/profile', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    const parsed = profileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile payload.', details: parsed.error.flatten() });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const profile = await saveProfileAndPrimaryAccount(dbUser.id, dbUser.uid, parsed.data);
      res.json({ profile });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update profile.');
    }
  });

  // DPDP Act 2023 Full Portability JSON Export
  app.get('/api/account/export', requireAuth, reportLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      const payload = await exportAllUserData(dbUser.id);
      const today = getIstTodayIso();
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="spendy-data-archive-${today}.json"`
      );
      res.send(JSON.stringify(payload, null, 2));
    } catch (error) {
      handleRouteError(res, error, 'Failed to export account data archive.');
    }
  });

  // DPDP Act 2023 Account & Financial Data Erasure
  app.delete('/api/account', requireAuth, authIpLimiter, async (req: AuthRequest, res) => {
    const parsed = accountDeleteSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: 'Type DELETE to permanently erase your account and data.' });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const receipt = await deleteUserAccountAndData(
        dbUser.id,
        dbUser.uid,
        parsed.data.reason ?? 'user_requested_erasure'
      );
      publishAdminEvent({
        eventType: 'account_deleted',
        userId: null,
        authProvider: dbUser.authProvider,
        isSample: dbUser.isSample || dbUser.authProvider === 'sample',
      });
      res.json({
        ok: true,
        receipt,
        requiresClientAuthDelete: dbUser.authProvider !== 'password' && dbUser.authProvider !== 'sample',
      });
    } catch (error) {
      handleRouteError(res, error, 'Failed to delete account.');
    }
  });

  // DPDP & RBI AA Consent Artifacts
  app.get('/api/consents', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      const items = await listConsentsForUser(dbUser.id);
      res.json({ consents: items });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load consent history.');
    }
  });

  app.post('/api/consents', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    const parsed = consentCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid consent payload.', details: parsed.error.flatten() });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const consent = await recordConsentForUser(dbUser.id, parsed.data);
      res.status(201).json({ consent });
    } catch (error) {
      handleRouteError(res, error, 'Failed to record consent.');
    }
  });

  app.post('/api/consents/:id/revoke', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      const consent = await revokeConsentForUser(dbUser.id, String(req.params.id ?? ''));
      res.json({ consent });
    } catch (error) {
      handleRouteError(res, error, 'Failed to revoke consent.');
    }
  });

  // Connected bank / UPI accounts
  app.get('/api/accounts', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      const items = await listAccountsForUser(dbUser.id);
      res.json({ accounts: items });
    } catch (error) {
      handleRouteError(res, error, 'Failed to list connected accounts.');
    }
  });

  app.post('/api/accounts', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    const parsed = accountCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid account payload.', details: parsed.error.flatten() });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const account = await createAccountForUser(dbUser.id, parsed.data);
      res.status(201).json({ account });
    } catch (error) {
      handleRouteError(res, error, 'Failed to create connected account.');
    }
  });

  app.delete('/api/accounts/:id', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      await deleteAccountForUser(dbUser.id, String(req.params.id ?? ''));
      res.json({ ok: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to delete connected account.');
    }
  });

  // Statement Import (CSV preview, commit, history, rollback)
  app.post('/api/imports/preview', requireAuth, importLimiter, async (req: AuthRequest, res) => {
    const parsed = importPreviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: 'Invalid statement upload payload.', details: parsed.error.flatten() });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const userAccounts = await listAccountsForUser(dbUser.id);
      const userRules = await listMerchantRulesForUser(dbUser.id);
      const parsedStatement = parseBankStatementCsv(
        {
          fileName: parsed.data.fileName,
          mimeType: parsed.data.mimeType,
          csvText: parsed.data.csvText,
        },
        {
          upiHandles: userAccounts.map((a) => a.upiHandle),
          bankNames: userAccounts.map((a) => a.institutionName),
        }
      );

      const utrs = parsedStatement.parsedRows
        .map((r) => r.utr)
        .filter((v): v is string => Boolean(v));
      const extIds = parsedStatement.parsedRows.map((r) => r.externalTxnId);
      const { existingUtrs, existingExternalIds } = await findExistingTransactionKeysForUser(
        dbUser.id,
        utrs,
        extIds
      );

      const seenUtrs = new Set<string>();
      const seenExt = new Set<string>();
      const enrichedRows = parsedStatement.parsedRows.map((row) => {
        const matchedRule = applyMerchantRules(
          { title: row.title, upiHandle: row.upiHandle, note: row.note },
          userRules
        );
        let isDuplicate = false;
        let duplicateReason: 'utr' | 'composite' | undefined;
        if (row.utr && (existingUtrs.has(row.utr) || seenUtrs.has(row.utr))) {
          isDuplicate = true;
          duplicateReason = 'utr';
        } else if (existingExternalIds.has(row.externalTxnId) || seenExt.has(row.externalTxnId)) {
          isDuplicate = true;
          duplicateReason = 'composite';
        }
        if (row.utr) seenUtrs.add(row.utr);
        seenExt.add(row.externalTxnId);
        return {
          ...row,
          category: matchedRule ? matchedRule.category : row.category,
          rail: matchedRule?.rail ?? row.rail,
          transferKind:
            matchedRule?.transferKind && row.transferKind !== 'refund'
              ? matchedRule.transferKind
              : row.transferKind,
          matchedByRule: Boolean(matchedRule),
          isDuplicate,
          duplicateReason,
        };
      });

      const duplicateCount = enrichedRows.filter((r) => r.isDuplicate).length;
      const selfTransferCount = enrichedRows.filter((r) => r.transferKind === 'self_transfer').length;
      const refundCount = enrichedRows.filter((r) => r.transferKind === 'refund').length;

      res.json({
        format: parsedStatement.format,
        totalRowsRead: parsedStatement.totalRowsRead,
        skippedRows: parsedStatement.skippedRows,
        duplicateCount,
        newCount: enrichedRows.length - duplicateCount,
        selfTransferCount,
        refundCount,
        warnings: parsedStatement.warnings,
        rows: enrichedRows,
      });
    } catch (error) {
      handleRouteError(res, error, 'Failed to parse bank statement.');
    }
  });

  app.post('/api/imports/commit', requireAuth, importLimiter, async (req: AuthRequest, res) => {
    const parsed = importCommitSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: 'Invalid statement commit payload.', details: parsed.error.flatten() });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const result = await commitStatementImportForUser(dbUser.id, parsed.data);
      res.status(201).json(result);
    } catch (error) {
      handleRouteError(res, error, 'Failed to commit statement import.');
    }
  });

  app.get('/api/imports', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      const batches = await listImportBatchesForUser(dbUser.id);
      res.json({ batches });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load import history.');
    }
  });

  app.delete('/api/imports/:id', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      const result = await rollbackImportBatchForUser(dbUser.id, String(req.params.id ?? ''));
      res.json({ ok: true, ...result });
    } catch (error) {
      handleRouteError(res, error, 'Failed to roll back import batch.');
    }
  });

  // RBI Account Aggregator Webhook Foundation (HMAC-SHA256 + ±5 min replay window)
  app.post('/api/webhooks/aa', webhookLimiter, async (req: Request, res: Response) => {
    const secret = process.env['AA_WEBHOOK_SECRET'];
    if (!secret) {
      res.status(503).json({
        error: 'Account Aggregator webhook integration is not configured on this environment.',
      });
      return;
    }
    const rawBody = (req as RequestWithRaw).rawBody ?? Buffer.alloc(0);
    const sigHeader = req.headers['x-aa-signature'];
    const tsHeader = req.headers['x-aa-timestamp'];
    const valid = verifyWebhookHmac({
      rawBody,
      signatureHeader: typeof sigHeader === 'string' ? sigHeader : undefined,
      timestampHeader: typeof tsHeader === 'string' ? tsHeader : undefined,
      secret,
    });
    if (!valid) {
      res.status(401).json({ error: 'Invalid webhook signature or timestamp skew.' });
      return;
    }
    try {
      const eventId =
        typeof req.body?.eventId === 'string' && req.body.eventId.trim()
          ? req.body.eventId.trim()
          : crypto.createHash('sha256').update(rawBody).digest('hex');
      const consentId =
        typeof req.body?.consentId === 'string' ? req.body.consentId.trim() : null;
      const result = await enqueueAaSyncJob(eventId, consentId);
      res.status(202).json({ accepted: true, ...result });
    } catch (error) {
      handleRouteError(res, error, 'Failed to enqueue Account Aggregator webhook event.');
    }
  });

  // Transactions (Zod-validated filterable + paginated)
  app.get('/api/transactions', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    const parsedQuery = transactionsQuerySchema.safeParse(req.query);
    if (!parsedQuery.success) {
      res
        .status(400)
        .json({ error: 'Invalid transaction query parameters.', details: parsedQuery.error.flatten() });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const result = await listTransactionsForUser(dbUser.id, parsedQuery.data);
      res.json(result);
    } catch (error) {
      handleRouteError(res, error, 'Failed to load transactions.');
    }
  });

  app.post('/api/transactions', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    const parsed = transactionMutationSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: 'Invalid transaction payload.', details: parsed.error.flatten() });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const headerIdem = req.headers['idempotency-key'];
      const idempotencyKey =
        parsed.data.idempotencyKey ??
        (typeof headerIdem === 'string' && /^[a-zA-Z0-9:_-]{8,128}$/.test(headerIdem.trim())
          ? headerIdem.trim()
          : null);
      const { transaction, replayed } = await createTransactionForUser(dbUser.id, {
        ...parsed.data,
        idempotencyKey,
      });
      res.status(replayed ? 200 : 201).json({ transaction, replayed });
    } catch (error) {
      handleRouteError(res, error, 'Failed to create transaction.');
    }
  });

  app.put('/api/transactions/:id', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    const parsed = transactionMutationSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: 'Invalid transaction payload.', details: parsed.error.flatten() });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const transaction = await updateTransactionForUser(
        dbUser.id,
        String(req.params.id ?? ''),
        parsed.data
      );
      res.json({ transaction });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update transaction.');
    }
  });

  app.delete('/api/transactions/:id', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      await deleteTransactionForUser(dbUser.id, String(req.params.id ?? ''));
      res.json({ ok: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to delete transaction.');
    }
  });

  // Budgets
  app.get('/api/budgets', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      const workspace = await getFullWorkspace(
        dbUser.id,
        dbUser.uid,
        dbUser.email,
        dbUser.emailVerified
      );
      res.json({
        monthlyBudgetInr: workspace.profile.monthlyBudgetInr,
        budgets: workspace.budgets,
      });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load budgets.');
    }
  });

  app.put('/api/budgets/monthly', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    const parsed = monthlyBudgetSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid monthly budget.', details: parsed.error.flatten() });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const updated = await updateMonthlyBudgetForUser(dbUser.id, parsed.data.monthlyBudgetInr);
      res.json(updated);
    } catch (error) {
      handleRouteError(res, error, 'Failed to update monthly budget.');
    }
  });

  app.put('/api/budgets/category', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    const parsed = categoryBudgetSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid category budget.', details: parsed.error.flatten() });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const budget = await upsertCategoryBudgetForUser(
        dbUser.id,
        parsed.data.category,
        parsed.data.limitInr
      );
      res.json({ budget });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update category budget.');
    }
  });

  // Savings Goals
  app.get('/api/goals', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      const workspace = await getFullWorkspace(
        dbUser.id,
        dbUser.uid,
        dbUser.email,
        dbUser.emailVerified
      );
      res.json({ goals: workspace.goals });
    } catch (error) {
      handleRouteError(res, error, 'Failed to fetch goals.');
    }
  });

  app.post('/api/goals', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    const parsed = goalMutationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid goal payload.', details: parsed.error.flatten() });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const goal = await createGoalForUser(dbUser.id, parsed.data);
      res.status(201).json({ goal });
    } catch (error) {
      handleRouteError(res, error, 'Failed to create savings goal.');
    }
  });

  app.put('/api/goals/:id', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    const parsed = goalMutationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid goal payload.', details: parsed.error.flatten() });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const goal = await updateGoalForUser(dbUser.id, String(req.params.id ?? ''), parsed.data);
      res.json({ goal });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update savings goal.');
    }
  });

  app.post('/api/goals/:id/contribute', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    const parsed = goalContributeSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: 'Invalid contribution amount.', details: parsed.error.flatten() });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const goal = await contributeGoalForUser(
        dbUser.id,
        String(req.params.id ?? ''),
        parsed.data.addInr
      );
      res.json({ goal });
    } catch (error) {
      handleRouteError(res, error, 'Failed to contribute to savings goal.');
    }
  });

  app.delete('/api/goals/:id', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      await deleteGoalForUser(dbUser.id, String(req.params.id ?? ''));
      res.json({ ok: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to delete savings goal.');
    }
  });

  // Investments
  app.get('/api/investments', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      const workspace = await getFullWorkspace(
        dbUser.id,
        dbUser.uid,
        dbUser.email,
        dbUser.emailVerified
      );
      res.json({ investments: workspace.investments });
    } catch (error) {
      handleRouteError(res, error, 'Failed to fetch investments.');
    }
  });

  app.post('/api/investments', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    const parsed = investmentMutationSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: 'Invalid investment payload.', details: parsed.error.flatten() });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const investment = await createInvestmentForUser(dbUser.id, parsed.data);
      res.status(201).json({ investment });
    } catch (error) {
      handleRouteError(res, error, 'Failed to create investment.');
    }
  });

  app.put('/api/investments/:id', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    const parsed = investmentMutationSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: 'Invalid investment payload.', details: parsed.error.flatten() });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const investment = await updateInvestmentForUser(
        dbUser.id,
        String(req.params.id ?? ''),
        parsed.data
      );
      res.json({ investment });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update investment.');
    }
  });

  app.post('/api/investments/:id/top-up', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    const parsed = investmentTopUpSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid top-up amount.', details: parsed.error.flatten() });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const result = await topUpInvestmentForUser(
        dbUser.id,
        String(req.params.id ?? ''),
        parsed.data.amountInr,
        getIstTodayIso(),
        parsed.data.rail
      );
      res.json(result);
    } catch (error) {
      handleRouteError(res, error, 'Failed to process investment top-up.');
    }
  });

  app.delete('/api/investments/:id', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      await deleteInvestmentForUser(dbUser.id, String(req.params.id ?? ''));
      res.json({ ok: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to delete investment.');
    }
  });

  // Recurring Items
  app.post('/api/recurring', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    const parsed = recurringMutationSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: 'Invalid recurring item payload.', details: parsed.error.flatten() });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const recurringItem = await createRecurringForUser(dbUser.id, {
        ...parsed.data,
        upiHandle: parsed.data.upiHandle || 'upi@bank',
      });
      res.status(201).json({ recurringItem });
    } catch (error) {
      handleRouteError(res, error, 'Failed to create recurring reminder.');
    }
  });

  app.post('/api/recurring/:id/log', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    const parsed = recurringLogSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid recurring log request.', details: parsed.error.flatten() });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const result = await logRecurringForUser(
        dbUser.id,
        String(req.params.id ?? ''),
        parsed.data.monthKey,
        parsed.data.txDate,
        parsed.data.rail
      );
      res.json(result);
    } catch (error) {
      handleRouteError(res, error, 'Failed to log recurring payment.');
    }
  });

  app.delete('/api/recurring/:id', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      await deleteRecurringForUser(dbUser.id, String(req.params.id ?? ''));
      res.json({ ok: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to delete recurring item.');
    }
  });

  // Read-only SQL-aggregated Financial Analytics (no 250-row cap, no write-on-read)
  app.get('/api/analytics', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    const parsedQuery = analyticsQuerySchema.safeParse(req.query);
    if (!parsedQuery.success) {
      res.status(400).json({ error: 'Invalid monthKey parameter.' });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const summary = await computeAnalyticsFromSql(
        dbUser.id,
        dbUser.uid,
        parsedQuery.data.monthKey
      );
      res.json({ summary });
    } catch (error) {
      handleRouteError(res, error, 'Failed to compute analytics summary.');
    }
  });

  // Batched cursor-streamed CSV exports (no 250-row cap, Zod-validated filename)
  app.get('/api/reports/export', requireAuth, reportLimiter, async (req: AuthRequest, res) => {
    const parsedQuery = reportExportQuerySchema.safeParse(req.query);
    if (!parsedQuery.success) {
      res.status(400).json({ error: 'Invalid export query parameters.' });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const { format, monthKey } = parsedQuery.data;

      await recordAuditLog({
        userId: dbUser.id,
        action: 'EXPORT_CSV',
        entityType: format,
        metadata: `period=${monthKey || 'all'}`,
      });

      if (format === 'transactions') {
        const safeSuffix = monthKey ?? 'all';
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="spendy-transactions-${safeSuffix}.csv"`
        );
        res.write(`${TRANSACTIONS_CSV_HEADER}\n`);

        let afterDate: string | null = null;
        let afterId: number | null = null;
        const batchSize = 500;
        while (true) {
          const batch = await fetchTransactionsBatchForExport(
            dbUser.id,
            monthKey,
            afterDate,
            afterId,
            batchSize
          );
          if (batch.length === 0) break;
          const chunk = batch.map((tx) => formatTransactionCsvRow(tx)).join('\n');
          res.write(`${chunk}\n`);
          const last = batch[batch.length - 1];
          afterDate = last.txDate;
          afterId = Number(last.id);
          if (batch.length < batchSize) break;
        }
        res.end();
        return;
      }

      const summary = await computeAnalyticsFromSql(dbUser.id, dbUser.uid, monthKey);
      const csv = summaryReportToCsv(summary);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="spendy-summary-${summary.activeMonthKey}.csv"`
      );
      res.send(csv);
    } catch (error) {
      handleRouteError(res, error, 'Failed to generate CSV report.');
    }
  });

  app.patch('/api/notifications/:id/read', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      await markNotificationReadForUser(dbUser.id, String(req.params.id ?? ''));
      res.json({ ok: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to mark notification read.');
    }
  });

  app.get('/api/audit-logs', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      const logs = await listAuditLogsForUser(dbUser.id);
      res.json({ logs });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load audit logs.');
    }
  });

  // ========================================================================
  // Phase 2: Private Merchant & VPA Auto-Remember Dictionary
  // ========================================================================
  app.get('/api/merchant-rules', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      const rules = await listMerchantRulesForUser(dbUser.id);
      res.json({ rules });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load saved merchant rules.');
    }
  });

  app.post('/api/merchant-rules', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    const parsed = merchantRuleMutationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid merchant rule.', details: parsed.error.flatten() });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const rule = await upsertMerchantRuleForUser(dbUser.id, parsed.data);
      res.status(201).json({ rule });
    } catch (error) {
      handleRouteError(res, error, 'Failed to save merchant rule.');
    }
  });

  app.delete('/api/merchant-rules/:id', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      const ok = await deleteMerchantRuleForUser(dbUser.id, String(req.params.id ?? ''));
      if (!ok) {
        res.status(404).json({ error: 'Merchant rule not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to delete merchant rule.');
    }
  });

  // ========================================================================
  // Phase 3: Optional Opt-In Gemini Categorization on Stripped Merchant Names
  // ========================================================================
  app.post('/api/imports/categorize', requireAuth, importLimiter, async (req: AuthRequest, res) => {
    const parsed = categorizeMerchantsSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: 'Invalid categorization request.', details: parsed.error.flatten() });
      return;
    }

    const apiKey = process.env['GEMINI_API_KEY']?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'Smart categorization is currently unavailable because GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    try {
      await resolveDbUser(req);
      const sanitizedItems = parsed.data.items
        .map((item) => ({
          rowIndex: item.rowIndex,
          merchant: stripFinancialPiiForAi(item.merchantName),
          type: item.type,
        }))
        .filter((item) => item.merchant.length >= 2);

      if (sanitizedItems.length === 0) {
        res.json({ suggestions: [] });
        return;
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'Categorize Indian consumer merchant names strictly into one of the allowed categories. Return JSON array matching the requested schema. Do not invent fields.',
        input: `Allowed categories: ${AI_ALLOWED_CATEGORIES.join(', ')}.\nClassify these stripped merchant names:\n${JSON.stringify(sanitizedItems)}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                rowIndex: { type: 'integer' },
                category: { type: 'string' },
              },
              required: ['rowIndex', 'category'],
            },
          },
        },
      });

      const rawText = interaction.output_text?.trim() || '[]';
      const parsedOut = JSON.parse(rawText) as unknown;
      const validIds = new Set(sanitizedItems.map((i) => i.rowIndex));
      const suggestions = Array.isArray(parsedOut)
        ? parsedOut
            .filter(
              (entry): entry is { rowIndex: number; category: string } =>
                Boolean(entry) &&
                typeof entry === 'object' &&
                typeof (entry as { rowIndex?: unknown }).rowIndex === 'number' &&
                validIds.has((entry as { rowIndex: number }).rowIndex) &&
                isAllowedAiCategory((entry as { category?: unknown }).category)
            )
            .map((entry) => ({
              rowIndex: entry.rowIndex,
              category: entry.category,
            }))
        : [];

      res.json({ suggestions, sanitizedCount: sanitizedItems.length });
    } catch (error) {
      handleRouteError(res, error, 'Could not categorize merchants right now.');
    }
  });

  // ========================================================================
  // Phase 5: RBI Account Aggregator (AA) Consent Lifecycle
  // ========================================================================
  app.get('/api/aa/consents', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      const items = await listAaConsentsForUser(dbUser.id);
      res.json({
        adapter: getAaAdapterConfig(),
        rateLimitBackend: getRateLimitBackendMode(),
        fips: SUPPORTED_FIPS,
        fiTypes: SUPPORTED_FI_TYPES,
        consents: items,
      });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load Account Aggregator consents.');
    }
  });

  app.post('/api/aa/consents', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    const parsed = aaConsentCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: 'Invalid AA consent request.', details: parsed.error.flatten() });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const initiated = await initiateAaConsentRequest({
        userId: dbUser.id,
        ...parsed.data,
      });
      const consent = await createAaConsentForUser(dbUser.id, {
        fipName: parsed.data.fipName,
        fiTypes: parsed.data.fiTypes,
        purpose: parsed.data.purpose,
        consentHandle: initiated.consentHandle,
        provider: initiated.provider,
        status: initiated.status,
        expiresAt: initiated.expiresAt,
        fetchFrequency: parsed.data.fetchFrequency,
      });
      res.status(201).json({ consent, adapter: getAaAdapterConfig() });
    } catch (error) {
      handleRouteError(res, error, 'Failed to create AA consent request.');
    }
  });

  app.post('/api/aa/consents/:id/approve', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      const cfg = getAaAdapterConfig();
      if (cfg.mode !== 'sandbox') {
        res.status(400).json({
          error: 'Live AA consents must be approved inside your RBI-licensed Account Aggregator app.',
        });
        return;
      }
      const consent = await approveAaConsentSandboxForUser(
        dbUser.id,
        String(req.params.id ?? ''),
        cfg.provider
      );
      if (!consent) {
        res.status(404).json({ error: 'Pending AA consent not found.' });
        return;
      }
      res.json({ consent });
    } catch (error) {
      handleRouteError(res, error, 'Failed to approve sandbox AA consent.');
    }
  });

  app.post('/api/aa/consents/:id/revoke', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      const cfg = getAaAdapterConfig();
      const consent = await revokeAaConsentForUser(
        dbUser.id,
        String(req.params.id ?? ''),
        cfg.provider
      );
      if (!consent) {
        res.status(404).json({ error: 'AA consent not found.' });
        return;
      }
      res.json({ consent });
    } catch (error) {
      handleRouteError(res, error, 'Failed to revoke AA consent.');
    }
  });

  app.get('/api/aa/consents/:id/events', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      const events = await listAaConsentEventsForUser(dbUser.id, String(req.params.id ?? ''));
      res.json({ events });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load consent history.');
    }
  });

  // ========================================================================
  // Phase 5: Shared Household Budget Workspaces (Owner / Editor / Viewer RBAC)
  // ========================================================================
  app.get('/api/households', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      const items = await listHouseholdsForUser(dbUser.id);
      res.json({ households: items });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load household workspaces.');
    }
  });

  app.post('/api/households', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    const parsed = householdCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: 'Invalid household details.', details: parsed.error.flatten() });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const household = await createHouseholdForUser(dbUser.id, parsed.data);
      res.status(201).json({ household });
    } catch (error) {
      handleRouteError(res, error, 'Failed to create household workspace.');
    }
  });

  app.post('/api/households/join', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    const parsed = householdJoinSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid household invite code.' });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const household = await joinHouseholdByCodeForUser(dbUser.id, parsed.data.inviteCode);
      if (!household) {
        res.status(404).json({ error: 'No household matched that invite code.' });
        return;
      }
      res.json({ household });
    } catch (error) {
      handleRouteError(res, error, 'Failed to join household workspace.');
    }
  });

  app.patch('/api/households/:id', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    const parsed = householdUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid household update.' });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const result = await updateHouseholdForUser(
        dbUser.id,
        String(req.params.id ?? ''),
        parsed.data
      );
      if (result.status !== 'ok') {
        if (result.status === 'not_found') {
          res.status(404).json({ error: 'Household not found.' });
        } else {
          res.status(403).json({ error: 'Only household owners or editors can update budgets.' });
        }
        return;
      }
      res.json({ household: result.household });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update household workspace.');
    }
  });

  app.patch(
    '/api/households/:id/members/:memberId',
    requireAuth,
    apiLimiter,
    async (req: AuthRequest, res) => {
      const parsed = householdMemberRoleSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid member role.' });
        return;
      }
      try {
        const dbUser = await resolveDbUser(req);
        const status = await updateHouseholdMemberRoleForUser(
          dbUser.id,
          String(req.params.id ?? ''),
          String(req.params.memberId ?? ''),
          parsed.data.role
        );
        if (status === 'not_found') {
          res.status(404).json({ error: 'Member not found.' });
          return;
        }
        if (status === 'forbidden') {
          res.status(403).json({ error: 'Only the household owner can change member roles.' });
          return;
        }
        res.json({ ok: true });
      } catch (error) {
        handleRouteError(res, error, 'Failed to update member role.');
      }
    }
  );

  app.delete(
    '/api/households/:id/members/:memberId',
    requireAuth,
    apiLimiter,
    async (req: AuthRequest, res) => {
      try {
        const dbUser = await resolveDbUser(req);
        const status = await removeHouseholdMemberForUser(
          dbUser.id,
          String(req.params.id ?? ''),
          String(req.params.memberId ?? '')
        );
        if (status === 'not_found') {
          res.status(404).json({ error: 'Member not found.' });
          return;
        }
        if (status === 'forbidden') {
          res.status(403).json({ error: 'You cannot remove this household member.' });
          return;
        }
        res.json({ ok: true });
      } catch (error) {
        handleRouteError(res, error, 'Failed to remove household member.');
      }
    }
  );

  // ========================================================================
  // Phase 5: Weekly Crisp Digest Preview & Opt-In Preference
  // ========================================================================
  app.get('/api/digest/weekly', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      const digest = await getWeeklyDigestForUser(dbUser.id);
      res.json(digest);
    } catch (error) {
      handleRouteError(res, error, 'Failed to load weekly digest.');
    }
  });

  app.patch('/api/digest/preferences', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    const parsed = digestPreferencesSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid digest preference.' });
      return;
    }
    try {
      const dbUser = await resolveDbUser(req);
      const enabled = await updateDigestPreferenceForUser(
        dbUser.id,
        parsed.data.weeklyDigestEnabled
      );
      res.json({ weeklyDigestEnabled: enabled });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update digest preference.');
    }
  });

  app.get('/api/admin/overview', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      if (!isAdminUser(dbUser)) {
        res.status(403).json({ error: 'Admin access required.' });
        return;
      }
      const parsedQuery = adminOverviewQuerySchema.safeParse(req.query);
      if (!parsedQuery.success) {
        res.status(400).json({ error: 'Invalid admin query parameters.' });
        return;
      }
      const overview = await getAdminOverviewStats(parsedQuery.data);
      await recordAuditLog({
        userId: dbUser.id,
        action: 'ADMIN_VIEW_USERS',
        entityType: 'users',
        entityId: 'overview',
        metadata: `filter=${parsedQuery.data.filter};limit=${parsedQuery.data.limit}`,
      });
      res.setHeader('Cache-Control', 'no-store');
      res.json(overview);
    } catch (error) {
      handleRouteError(res, error, 'Failed to load admin user overview.');
    }
  });

  // Real-time Server-Sent Events stream for Admin login/logout/presence updates
  app.get('/api/admin/stream', requireAuth, apiLimiter, async (req: AuthRequest, res) => {
    try {
      const dbUser = await resolveDbUser(req);
      if (!isAdminUser(dbUser)) {
        res.status(403).json({ error: 'Admin access required.' });
        return;
      }

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      const safeWrite = (chunk: string) => {
        if (!res.writableEnded && !res.destroyed) {
          res.write(chunk);
        }
      };

      safeWrite(
        `event: ready\ndata: ${JSON.stringify({ ok: true, connectedAt: new Date().toISOString() })}\n\n`
      );

      const unsubscribe = subscribeAdminEvents((event) => {
        safeWrite(`event: auth_update\ndata: ${JSON.stringify(event)}\n\n`);
      });

      const keepAliveTimer = setInterval(() => {
        safeWrite(`: keepalive ${Date.now()}\n\n`);
      }, 20_000);

      const cleanup = () => {
        clearInterval(keepAliveTimer);
        unsubscribe();
      };

      req.on('close', cleanup);
      res.on('close', cleanup);
    } catch (error) {
      if (!res.headersSent) {
        handleRouteError(res, error, 'Failed to open admin live stream.');
      } else {
        res.end();
      }
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    console.error(
      JSON.stringify({
        severity: 'ERROR',
        component: 'express_global',
        requestId: (req as RequestWithRaw).requestId ?? null,
        message: err instanceof Error ? err.message : 'Unhandled error',
      })
    );
    res.status(500).json({ error: 'Internal server error.' });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const compressibleMime: Record<string, string> = {
      '.js': 'application/javascript; charset=utf-8',
      '.mjs': 'application/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.html': 'text/html; charset=utf-8',
      '.svg': 'image/svg+xml',
      '.json': 'application/json; charset=utf-8',
      '.webmanifest': 'application/manifest+json; charset=utf-8',
    };

    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        next();
        return;
      }
      const ext = path.extname(req.path).toLowerCase();
      const contentType = compressibleMime[ext];
      if (!contentType) {
        next();
        return;
      }
      const acceptEncoding = String(req.headers['accept-encoding'] ?? '');
      const encoding = acceptEncoding.includes('br')
        ? 'br'
        : acceptEncoding.includes('gzip')
          ? 'gzip'
          : null;
      if (!encoding) {
        next();
        return;
      }
      const resolvedPath = path.resolve(distDir, '.' + req.path);
      if (!resolvedPath.startsWith(distDir + path.sep) || !fs.existsSync(resolvedPath)) {
        next();
        return;
      }
      const stat = fs.statSync(resolvedPath);
      if (!stat.isFile() || stat.size < 1024) {
        next();
        return;
      }
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Encoding', encoding);
      res.setHeader('Vary', 'Accept-Encoding');
      if (req.path.startsWith('/assets/')) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else {
        res.setHeader('Cache-Control', 'no-cache');
      }
      const stream = fs.createReadStream(resolvedPath);
      const compressor = encoding === 'br' ? zlib.createBrotliCompress() : zlib.createGzip();
      stream.on('error', next);
      compressor.on('error', next);
      stream.pipe(compressor).pipe(res);
    });

    app.use(
      express.static(distDir, {
        index: false,
        setHeaders(res, filePath) {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Periodic expired 24h sample sandbox cleanup (unref so it never blocks shutdown)
  const cleanupTimer = setInterval(() => {
    void cleanupExpiredSampleAccounts();
  }, 60 * 60 * 1000);
  cleanupTimer.unref();

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(
      JSON.stringify({
        severity: 'INFO',
        component: 'server',
        message: `Spendy server listening on port ${PORT}`,
        env: IS_PROD ? 'production' : 'development',
      })
    );
  });

  const shutdown = (signal: string) => {
    console.log(
      JSON.stringify({
        severity: 'INFO',
        component: 'server',
        message: `Received ${signal}, shutting down gracefully`,
      })
    );
    clearInterval(cleanupTimer);
    server.close(async () => {
      try {
        await closeDbPool();
      } finally {
        process.exit(0);
      }
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error(
    JSON.stringify({
      severity: 'CRITICAL',
      component: 'server_boot',
      message: err instanceof Error ? err.message : 'Fatal boot error',
    })
  );
  process.exit(1);
});
