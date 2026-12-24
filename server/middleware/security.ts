import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { IS_PROD, getPublicAppUrl, isPreviewAuthEnabled } from '../env';

export { IS_PROD };

export interface RequestWithContext extends Request {
  requestId?: string;
}

export function requestContextMiddleware(
  req: RequestWithContext,
  res: Response,
  next: NextFunction,
) {
  const incomingId =
    typeof req.headers['x-request-id'] === 'string' &&
    /^[a-zA-Z0-9_-]{8,64}$/.test(req.headers['x-request-id'])
      ? req.headers['x-request-id']
      : `req_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

  req.requestId = incomingId;
  res.setHeader('X-Request-Id', incomingId);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  const start = Date.now();
  res.on('finish', () => {
    if (req.path.startsWith('/api')) {
      const durationMs = Date.now() - start;
      // Log safe structural metadata without secrets or authorization headers
      console.log(
        JSON.stringify({
          level: 'info',
          requestId: incomingId,
          method: req.method,
          path: req.path,
          status: res.statusCode,
          durationMs,
        }),
      );
    }
  });

  next();
}

export function corsPolicyMiddleware(req: Request, res: Response, next: NextFunction) {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  const allowedOrigins = new Set<string>();

  for (const candidate of [getPublicAppUrl()]) {
    if (!candidate) continue;
    try {
      allowedOrigins.add(new URL(candidate).origin);
    } catch {
      // Ignore malformed URL values
    }
  }
  // Always allow same-host requests (the Worker's own hostname, a workers.dev
  // preview hostname, or the custom domain).
  if (origin) {
    try {
      if (new URL(origin).host === req.get('host')) {
        allowedOrigins.add(origin);
      }
    } catch {
      // Ignore malformed Origin headers
    }
  }
  if (!IS_PROD) {
    allowedOrigins.add('http://localhost:3000');
    allowedOrigins.add('http://127.0.0.1:3000');
    allowedOrigins.add('http://0.0.0.0:3000');
  }

  if (origin && allowedOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Request-Id, Idempotency-Key, X-OppSift-Organization-Id',
    );
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();
const MAX_RATE_BUCKETS = 10_000;
let lastRatePruneAt = 0;

// Remove expired buckets and cap memory use so the map cannot grow without bound.
function pruneRateBuckets(now: number) {
  if (now - lastRatePruneAt < 60_000 && rateBuckets.size < MAX_RATE_BUCKETS) return;
  lastRatePruneAt = now;
  for (const [bucketKey, bucketValue] of rateBuckets) {
    if (now > bucketValue.resetAt) rateBuckets.delete(bucketKey);
  }
  // Map iteration order is insertion order, so this drops the oldest entries first.
  while (rateBuckets.size >= MAX_RATE_BUCKETS) {
    const oldest = rateBuckets.keys().next().value;
    if (oldest === undefined) break;
    rateBuckets.delete(oldest);
  }
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
}) {
  return (req: RequestWithContext, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${options.keyPrefix}:${ip}`;
    const now = Date.now();
    pruneRateBuckets(now);
    const bucket = rateBuckets.get(key);

    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    if (bucket.count >= options.maxRequests) {
      res.status(429).json({
        ok: false,
        requestId: req.requestId,
        error: {
          code: 'rate_limit_exceeded',
          message: 'Too many requests. Please wait briefly before retrying.',
        },
      });
      return;
    }

    bucket.count += 1;
    next();
  };
}

export function requireNonProductionPreview(
  req: RequestWithContext,
  res: Response,
  next: NextFunction,
) {
  if (!isPreviewAuthEnabled()) {
    res.status(404).json({
      ok: false,
      requestId: req.requestId,
      error: {
        code: 'not_found',
        message: 'Preview endpoints are disabled in this environment.',
      },
    });
    return;
  }
  next();
}

export function apiErrorHandler(
  err: unknown,
  req: RequestWithContext,
  res: Response,
  _next: NextFunction,
) {
  const message =
    err instanceof Error && !IS_PROD
      ? err.message
      : 'An unexpected server error occurred.';
  res.status(500).json({
    ok: false,
    requestId: req.requestId,
    error: {
      code: 'internal_error',
      message,
    },
  });
}
