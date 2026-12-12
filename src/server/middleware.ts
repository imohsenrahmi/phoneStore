import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { DomainError } from './domain/rules.js';

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'مسیر یا رکورد موردنظر پیدا نشد.' } });
};

export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, __next_unused) => {
  if (error instanceof ZodError) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'اطلاعات واردشده معتبر نیست.', details: error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })) } });
    return;
  }
  if (error instanceof SyntaxError && 'status' in error && (error as SyntaxError & { status?: number }).status === 400) {
    res.status(400).json({ error: { code: 'INVALID_JSON', message: 'ساختار JSON درخواست معتبر نیست.' } });
    return;
  }
  if (error instanceof Error && 'status' in error && (error as Error & { status?: number }).status === 413) {
    res.status(413).json({ error: { code: 'REQUEST_TOO_LARGE', message: 'حجم اطلاعات ارسالی بیش از حد مجاز است.' } });
    return;
  }
  if (error instanceof DomainError) {
    res.status(error.statusCode).json({ error: { code: error.code, message: error.message } });
    return;
  }
  if (error instanceof Error && error.name === 'MulterError') {
    const uploadCode = (error as Error & { code?: string }).code;
    if (uploadCode === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ error: { code: 'UPLOAD_TOO_LARGE', message: 'حجم تصویر باید حداکثر ۸ مگابایت باشد.' } });
      return;
    }
    res.status(400).json({ error: { code: 'UPLOAD_INVALID', message: 'بارگذاری تصویر معتبر نیست.' } });
    return;
  }
  if (error instanceof Error && error.message.includes('File type')) {
    res.status(415).json({ error: { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'فقط تصویر JPG، PNG یا WEBP مجاز است.' } });
    return;
  }
  console.error('[server-error]', error);
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'خطای داخلی سرور رخ داد.' } });
};
