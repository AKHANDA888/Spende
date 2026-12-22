import type { Response, NextFunction } from 'express';
import type { AuthRequest } from './auth.ts';

interface RateBucket {
  count: number;
  resetAt: number;
}

export interface RateLimitStore {
  name: string;
  consume(key: string, windowMs: number, maxRequests: number): { allowed: boolean; retryAfterSec: number };
}

class MemoryRateLimitStore implements RateLimitStore {
  public readonly name = 'memory';
  private readonly buckets = new Map<string, RateBucket>();
  private lastCleanup = Date.now();
  private readonly maxEntries: number;

  constructor(maxEntries = 5000) {
    this.maxEntries = maxEntries;
  }

  public consume(
    key: string,
    windowMs: number,
    maxRequests: number
  ): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now();
    if (now - this.lastCleanup > windowMs || this.buckets.size >= this.maxEntries) {
      for (const [k, bucket] of this.buckets.entries()) {
        if (bucket.resetAt <= now) {
          this.buckets.delete(k);
        }
      }
      this.lastCleanup = now;
    }

    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      if (this.buckets.size >= this.maxEntries) {
        const oldestKey = this.buckets.keys().next().value;
        if (oldestKey !== undefined) this.buckets.delete(oldestKey);
      }
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      return { allowed: true, retryAfterSec: 0 };
    }

    if (existing.count >= maxRequests) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    }

    existing.count += 1;
    return { allowed: true, retryAfterSec: 0 };
  }
}

export function getRateLimitBackendMode(): 'redis_configured' | 'memory' {
  return process.env['REDIS_URL']?.trim() ? 'redis_configured' : 'memory';
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
  maxEntries?: number;
  store?: RateLimitStore;
  keyFn?: (req: AuthRequest) => string;
}) {
  const store = options.store ?? new MemoryRateLimitStore(options.maxEntries ?? 5000);

  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    const identity = options.keyFn
      ? options.keyFn(req)
      : req.user?.uid || req.ip || 'anonymous';
    const key = `${options.keyPrefix}:${identity}`;
    const result = store.consume(key, options.windowMs, options.maxRequests);

    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSec));
      res.status(429).json({
        error: 'Rate limit exceeded. Please wait before trying again.',
        retryAfterSec: result.retryAfterSec,
      });
      return;
    }

    next();
  };
}
