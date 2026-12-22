import type { ApiErrorPayload } from '../types/api';

export const TOKEN_STORAGE_KEY = 'desqoo_auth_token';

export function getStoredToken(): string | null {
  try {
    if (typeof localStorage === 'undefined') {
      return null;
    }
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    }
  } catch {
    // Ignore storage errors (e.g. private browsing restrictions)
  }
}

export function clearStoredToken(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const API_BASE_URL = ((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '').replace(
  /\/+$/,
  '',
);

export function resolveApiUrl(pathOrUrl: string): string {
  if (pathOrUrl.startsWith('//')) {
    throw new ApiError(400, 'INVALID_URL', 'Protocol-relative URLs are not allowed');
  }
  if (pathOrUrl.startsWith('/') && !pathOrUrl.startsWith('//') && API_BASE_URL) {
    return `${API_BASE_URL}${pathOrUrl}`;
  }
  return pathOrUrl;
}

function getAuthHeaders(): Record<string, string> {
  const token = getStoredToken();
  if (!token) {
    return {};
  }
  return {
    Authorization: `Bearer ${token}`,
  };
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const authHeaders = getAuthHeaders();
  const headers = new Headers(options.headers);

  for (const [key, value] of Object.entries(authHeaders)) {
    headers.set(key, value);
  }

  if (options.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${API_BASE_URL}${normalizedPath}`;
  const response = await fetch(url, {
    ...options,
    headers,
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    if (response.status === 401) {
      clearStoredToken();
    }
    const payload = parsed as Partial<ApiErrorPayload> | null;
    const code = payload?.error?.code ?? `HTTP_${response.status}`;
    const message =
      payload?.error?.message ?? (text || `Request failed with status ${response.status}`);
    throw new ApiError(response.status, code, message, payload?.error?.details);
  }

  return parsed as T;
}
