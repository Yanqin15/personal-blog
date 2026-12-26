import type { ApiError } from './types';

export class ClientApiError extends Error {
  statusCode: number;
  code: string;
  details: unknown;
  constructor(err: ApiError) {
    super(err.message);
    this.statusCode = err.statusCode;
    this.code = err.code;
    this.details = err.details;
  }
}

export async function apiClient<T>(path: string, init: RequestInit = {}): Promise<T> {
  const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;
  const res = await fetch(`/api/v1${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(isFormData ? {} : { 'content-type': 'application/json' }),
      ...(init.headers || {}),
    },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (
      res.status === 401 &&
      !path.startsWith('/auth/login') &&
      typeof window !== 'undefined' &&
      window.location.pathname.startsWith('/admin') &&
      window.location.pathname !== '/admin/login'
    ) {
      const target = encodeURIComponent(`${window.location.pathname}${window.location.search}`);
      window.location.replace(`/admin/login?redirect=${target}`);
    }
    throw new ClientApiError(
      data || { statusCode: res.status, code: 'INTERNAL_ERROR', message: '请求失败', details: null },
    );
  }
  return data as T;
}
