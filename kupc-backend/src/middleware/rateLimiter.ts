import type { Request } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import Redis from 'ioredis';
import { RedisStore } from 'rate-limit-redis';
import { env } from '../config/env';
import { errorResponse } from '../utils/apiResponse';
import { logger } from '../utils/logger';
import { verifyAccessToken } from '../utils/jwt';

const MINUTE = 60 * 1000;

let redis: Redis | null = null;

/** Shared counters across API instances; per-process memory when Redis is not configured. */
function createStore(name: string): RedisStore | undefined {
  if (!env.REDIS_URL) return undefined;
  if (!redis) {
    redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 1 });
    redis.on('error', (error) => logger.warn('Rate limit Redis unavailable', { error: error.message }));
  }
  const client = redis;
  return new RedisStore({
    prefix: `kupc:rl:${name}:`,
    sendCommand: (command: string, ...args: string[]) => client.call(command, ...args) as Promise<never>
  });
}

export async function closeRateLimiterRedis(): Promise<void> {
  await redis?.quit();
  redis = null;
}

function clientIp(req: Request): string {
  return ipKeyGenerator(req.ip ?? 'unknown');
}

function userOrIp(req: Request): string {
  if (req.user) return `user:${req.user.id}`;
  const token = req.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (token) {
    try {
      return `user:${verifyAccessToken(token).sub}`;
    } catch {
      // Fall through: an invalid token must not buy a fresh bucket.
    }
  }
  return clientIp(req);
}

function createLimiter(options: {
  name: string;
  windowMs: number;
  limit: number;
  key: (req: Request) => string;
  message: string;
}) {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: options.key,
    store: createStore(options.name),
    // A Redis outage should not take logins down with it.
    passOnStoreError: true,
    handler: (_req, res) => {
      res.status(429).json(
        errorResponse(options.message, {
          code: 'RATE_LIMITED',
          statusCode: 429,
          retryAfterSeconds: Math.ceil(options.windowMs / 1000)
        })
      );
    }
  });
}

/**
 * Public auth endpoints get two limits: a tight one per IP + email, and a loose one
 * per IP. A whole campus can share one IP, so the per-IP limit alone must stay high.
 */
export const authRateLimiter = createLimiter({
  name: 'auth-account',
  windowMs: 15 * MINUTE,
  limit: 10,
  key: (req) => {
    const email = (req.body as { email?: unknown } | undefined)?.email;
    return `${clientIp(req)}|${typeof email === 'string' ? email.trim().toLowerCase().slice(0, 254) : ''}`;
  },
  message: 'Too many authentication attempts. Please try again later.'
});

export const authIpRateLimiter = createLimiter({
  name: 'auth-ip',
  windowMs: 15 * MINUTE,
  limit: 300,
  key: clientIp,
  message: 'Too many authentication attempts. Please try again later.'
});

/** Password checks by a signed-in user (change password, delete account). */
export const sensitiveActionRateLimiter = createLimiter({
  name: 'sensitive',
  windowMs: 15 * MINUTE,
  limit: 10,
  key: userOrIp,
  message: 'Too many attempts. Please try again later.'
});

export const apiRateLimiter = createLimiter({
  name: 'api',
  windowMs: MINUTE,
  limit: 300,
  key: userOrIp,
  message: 'Too many requests. Please slow down.'
});

export const messageRateLimiter = createLimiter({
  name: 'messages',
  windowMs: MINUTE,
  limit: 40,
  key: userOrIp,
  message: 'You are sending messages too quickly.'
});

export const reportRateLimiter = createLimiter({
  name: 'reports',
  windowMs: 60 * MINUTE,
  limit: 10,
  key: userOrIp,
  message: 'Too many reports. Please try again later.'
});

export const uploadRateLimiter = (name: string, limit: number) =>
  createLimiter({
    name: `upload-${name}`,
    windowMs: 15 * MINUTE,
    limit,
    key: userOrIp,
    message: 'Too many uploads. Please try again later.'
  });
