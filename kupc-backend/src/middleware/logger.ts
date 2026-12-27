import { randomUUID } from 'crypto';
import { RequestHandler } from 'express';
import morgan from 'morgan';
import { env } from '../config/env';

/** Gives every request an id that also appears in error logs, so reports can be traced. */
export const requestId: RequestHandler = (req, res, next) => {
  req.id = randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
};

/** Logs each HTTP request with method, URL, status code, and response time. */
export const requestLogger =
  env.NODE_ENV === 'production'
    ? morgan((tokens, req, res) =>
        JSON.stringify({
          time: new Date().toISOString(),
          level: 'info',
          message: 'request',
          requestId: res.getHeader('X-Request-Id'),
          method: tokens.method?.(req, res),
          url: tokens.url?.(req, res),
          status: Number(tokens.status?.(req, res)) || null,
          ms: Number(tokens['response-time']?.(req, res)) || null
        })
      )
    : morgan('dev');
