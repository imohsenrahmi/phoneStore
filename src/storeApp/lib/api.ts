export class ApiError extends Error {
    constructor(message: string, readonly status: number, readonly code?: string, readonly details?: unknown) { super(message); this.name = 'ApiError'; }
}
let csrf = '';
export function setCsrf(value: string) { csrf = value; }
async function getCsrf(force = false) {
    if (force) csrf = '';
    if (csrf) return csrf;
    const r = await fetch('/api/store-api/auth/csrf', { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' } });
    if (!r.ok) throw new ApiError('دریافت توکن امنیتی ناموفق بود.', r.status);
    const data = await r.json() as { csrfToken?: string };
    if (!data.csrfToken) throw new ApiError('توکن امنیتی از سرور دریافت نشد.', r.status);
    csrf = data.csrfToken;
    return csrf;
}
async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const method = (init.method ?? 'GET').toUpperCase();
    const send = async (retried = false): Promise<T> => {
        const headers = new Headers(init.headers);
        headers.set('Accept', 'application/json');
        if (init.body !== undefined && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');
        if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) headers.set('X-CSRF-Token', await getCsrf());
        const response = await fetch(`/api/store-api${path}`, { ...init, method, headers, credentials: 'same-origin' });
        if (response.status === 204) return undefined as T;
        const payload = await response.json().catch(() => null) as ({ error?: { message?: string; code?: string; details?: unknown } } & Record<string, unknown>) | null;
        if (!response.ok) {
            if (!retried && !['GET', 'HEAD', 'OPTIONS'].includes(method) && response.status === 403 && payload?.error?.code === 'CSRF_INVALID') {
                await getCsrf(true);
                return send(true);
            }
            throw new ApiError(payload?.error?.message ?? 'ارتباط با سرور ناموفق بود.', response.status, payload?.error?.code, payload?.error?.details);
        }
        if (payload && typeof payload.csrfToken === 'string') csrf = payload.csrfToken;
        return payload as T;
    };
    return send();
}
export const api = {
    get: <T>(path: string) => request<T>(path),
    post: <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body: body instanceof FormData ? body : JSON.stringify(body ?? {}) }),
    patch: <T>(path: string, body: unknown) => request<T>(path, { method: 'PATCH', body: JSON.stringify(body) }),
    put: <T>(path: string, body: unknown) => request<T>(path, { method: 'PUT', body: JSON.stringify(body) }),
    delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};
