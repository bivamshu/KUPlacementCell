import { ErrorRequestHandler } from 'express';
import { config } from '../config/config';
import { AppError } from '../utils/AppError';
import { errorResponse } from '../utils/apiResponse';
import { logger } from '../utils/logger';

/** Errors raised by express.json() before any of our code runs. */
function mapBodyParserError(err: unknown): AppError | null {
  const type = (err as { type?: string } | null)?.type;
  if (type === 'entity.parse.failed') return new AppError('Malformed JSON body', 400, 'INVALID_JSON');
  if (type === 'entity.too.large') return new AppError('Request body is too large', 413, 'BODY_TOO_LARGE');
  return null;
}

export const errorHandler: ErrorRequestHandler = (rawError, req, res, next) => {
  if (res.headersSent) {
    next(rawError);
    return;
  }

  const err = mapBodyParserError(rawError) ?? rawError;
  const isKnownError = err instanceof AppError;
  const statusCode = isKnownError ? err.statusCode : 500;
  const message = isKnownError ? err.message : 'Internal server error';

  if (statusCode >= 500 && statusCode !== 501) {
    logger.error('Request failed', err, {
      requestId: req.id,
      method: req.method,
      path: req.path,
      userId: req.user?.id
    });
  }

  res.status(statusCode).json(
    errorResponse(message, {
      code: isKnownError ? err.code : 'INTERNAL_SERVER_ERROR',
      statusCode,
      isOperational: isKnownError ? err.isOperational : false,
      stack: config.env === 'development' ? err?.stack : undefined
    })
  );
};
