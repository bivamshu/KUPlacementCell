import { RequestHandler } from 'express';
import multer from 'multer';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';
import { uploadRateLimiter } from './rateLimiter';

const DEFAULT_MAX_BYTES = 10_485_760;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.COMPANY_DOCUMENT_MAX_BYTES ?? DEFAULT_MAX_BYTES, files: 1 }
}).single('file');

export const companyDocumentRateLimiter = uploadRateLimiter('company-document', 20);

export const companyDocumentUpload: RequestHandler = (req, res, next) => {
  upload(req, res, (error: unknown) => {
    const code = (error as { code?: string } | undefined)?.code;
    if (code === 'LIMIT_FILE_SIZE') {
      next(new AppError('Document exceeds the maximum size of 10 MB', 400, 'FILE_TOO_LARGE'));
    } else if (code === 'LIMIT_UNEXPECTED_FILE') {
      next(new AppError('Document upload must use field name "file"', 400, 'VALIDATION_ERROR'));
    } else {
      next(error);
    }
  });
};

/** The type comes from the file's leading bytes; the client's claim is ignored. */
export function detectDocumentType(buffer: Buffer): { mimeType: string; extension: string } {
  const startsWith = (...bytes: number[]) => bytes.every((byte, index) => buffer[index] === byte);

  if (startsWith(0x25, 0x50, 0x44, 0x46, 0x2d)) return { mimeType: 'application/pdf', extension: 'pdf' };
  if (startsWith(0xff, 0xd8, 0xff)) return { mimeType: 'image/jpeg', extension: 'jpg' };
  if (startsWith(0x89, 0x50, 0x4e, 0x47)) return { mimeType: 'image/png', extension: 'png' };

  throw new AppError('Only PDF, JPEG or PNG documents are allowed', 400, 'INVALID_DOCUMENT_TYPE');
}
