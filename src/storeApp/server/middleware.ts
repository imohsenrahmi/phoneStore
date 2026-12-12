import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
export const notFound: RequestHandler = (_req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'مسیر یا رکورد پیدا نشد.' } });
export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, __next_unused) => {
    if (error instanceof ZodError) {
        res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'اطلاعات واردشده معتبر نیست.', details: error.issues.map(i => ({ path: i.path.join('.'), message: i.message })) } });
        return;
    }
    if (error instanceof Error && error.name === 'MulterError') {
        const code = (error as Error & {
            code?: string;
        }).code;
        if (code === 'LIMIT_FILE_SIZE') {
            res.status(413).json({ error: { code: 'UPLOAD_TOO_LARGE', message: 'حجم تصویر باید حداکثر ۵ مگابایت باشد.' } });
            return;
        }
        res.status(400).json({ error: { code: 'UPLOAD_INVALID', message: 'بارگذاری تصویر معتبر نیست.' } });
        return;
    }
    if (error instanceof Error && error.message === 'File type not allowed') {
        res.status(415).json({ error: { code: 'UPLOAD_TYPE_INVALID', message: 'فقط تصویر JPG، PNG یا WEBP مجاز است.' } });
        return;
    }
    if (error instanceof SyntaxError && 'status' in error && (error as SyntaxError & {
        status?: number;
    }).status === 400) {
        res.status(400).json({ error: { code: 'INVALID_JSON', message: 'ساختار اطلاعات ارسالی معتبر نیست.' } });
        return;
    }
    console.error('[store-server-error]', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'خطای داخلی سرور رخ داد.' } });
};

