import type { Request, Response, NextFunction } from 'express';
import { RATE_LIMITS } from '../config/ai-models.ts';

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

export function rateLimitMiddleware(req: Request, res: Response, next: NextFunction): void {
  const key = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || 'local';
  const now = Date.now();
  const windowMs = 60_000;
  let bucket = buckets.get(key);

  if (!bucket || now >= bucket.resetAt) {
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }

  bucket.count += 1;
  res.setHeader('X-RateLimit-Limit', String(RATE_LIMITS.maxRequestsPerMinute));
  res.setHeader('X-RateLimit-Remaining', String(Math.max(0, RATE_LIMITS.maxRequestsPerMinute - bucket.count)));

  if (bucket.count > RATE_LIMITS.maxRequestsPerMinute) {
    res.status(429).json({
      error: 'Too many requests. Please wait a minute and try again.',
    });
    return;
  }

  next();
}
