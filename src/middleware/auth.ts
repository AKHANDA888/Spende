import type { Request, Response, NextFunction } from 'express';
import { isSpendySessionToken, verifySpendySessionToken } from '../lib/auth-tokens.ts';
import { adminAuth } from '../lib/firebase-admin.ts';

export interface AuthenticatedPrincipal {
  uid: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  tokenVersion?: number;
  issuedAtMs?: number;
  tokenSource: 'spendy' | 'firebase';
  firebase?: {
    sign_in_provider?: string;
  };
}

export interface AuthRequest extends Request {
  user?: AuthenticatedPrincipal;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length > 8192) {
    res.status(401).json({ error: 'Unauthorized: Invalid authentication token.' });
    return;
  }

  if (isSpendySessionToken(token)) {
    const verified = verifySpendySessionToken(token);
    if (!verified) {
      res.status(401).json({ error: 'Unauthorized: Session expired or invalid token.' });
      return;
    }
    req.user = {
      uid: verified.uid,
      email: verified.email,
      email_verified: verified.emailVerified,
      name: verified.name,
      tokenVersion: verified.tv,
      issuedAtMs: verified.iat,
      tokenSource: 'spendy',
      firebase: {
        sign_in_provider: verified.provider,
      },
    };
    next();
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = {
      uid: decoded.uid,
      email: decoded.email,
      email_verified: decoded.email_verified,
      name: typeof decoded.name === 'string' ? decoded.name : undefined,
      issuedAtMs: typeof decoded.iat === 'number' ? decoded.iat * 1000 : undefined,
      tokenSource: 'firebase',
      firebase: decoded.firebase,
    };
    next();
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : 'unknown';
    console.error(
      JSON.stringify({
        severity: 'WARNING',
        component: 'auth_middleware',
        code,
        message: 'Firebase ID token verification rejected',
      })
    );
    res.status(401).json({ error: 'Unauthorized: Session expired or invalid token.' });
  }
};
