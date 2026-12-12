export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string, readonly details?: unknown) {
    super(message);
    this.name = 'ApiError';
  }
}

let csrfToken = '';
export function setCsrfToken(value: string): void { csrfToken = value; }

async function refreshCsrf(force = false): Promise<string> {
  if (force) csrfToken = '';
  if (csrfToken) return csrfToken;
  // CSRF responses must never be satisfied from a browser or service-worker cache.
  const response = await fetch('/api/auth/csrf', {
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
  });
  if (!response.ok) throw new ApiError('دریافت توکن امنیتی ناموفق بود.', response.status);
  const data = await response.json() as { csrfToken: string };
  if (!data.csrfToken) throw new ApiError('توکن امنیتی از سرور دریافت نشد.', response.status);
  csrfToken = data.csrfToken;
  return csrfToken;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const mutating = !['GET', 'HEAD', 'OPTIONS'].includes(method);

  const send = async (retriedAfterCsrf = false): Promise<T> => {
    const headers = new Headers(options.headers);
    headers.set('Accept', 'application/json');
    if (!(options.body instanceof FormData) && options.body !== undefined) headers.set('Content-Type', 'application/json');
    if (mutating) headers.set('X-CSRF-Token', await refreshCsrf());

    const response = await fetch(`/api${path}`, { ...options, method, headers, credentials: 'same-origin' });
    if (response.status === 204) return undefined as T;
    const payload = await response.json().catch(() => null) as { error?: { message?: string; code?: string; details?: unknown } } | T | null;
    const error = payload && typeof payload === 'object' && 'error' in payload ? payload.error : undefined;

    // A stale token is rejected before the route handler runs, so one retry with
    // a fresh session-bound token cannot duplicate a registration/order action.
    if (mutating && !retriedAfterCsrf && response.status === 403 && error?.code === 'CSRF_INVALID') {
      await refreshCsrf(true);
      return send(true);
    }
    if (!response.ok) {
      throw new ApiError(error?.message ?? 'ارتباط با سرور ناموفق بود.', response.status, error?.code, error?.details);
    }
    if (payload && typeof payload === 'object' && 'csrfToken' in payload && typeof payload.csrfToken === 'string') setCsrfToken(payload.csrfToken);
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
