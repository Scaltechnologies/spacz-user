import { Config } from '@/constants/config';
import { clearTokens, getRefreshToken, getToken, saveTokens } from '@/utils/storage';

/**
 * Centralized API abstraction. Services that have a real backend route call
 * `request`; services without one yet (meal cards, notifications, documents,
 * feedback) still use `mockDelay` to simulate network latency.
 */
export function mockDelay<T>(data: T, ms: number = Config.mockNetworkDelayMs): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(data), ms));
}

const baseUrl = Config.apiBaseUrl;

export const MOCK_SESSION_TOKEN = 'mock-dev-session';

function isMockToken(token: string | null): boolean {
  return Boolean(Config.mockLogin) && token === MOCK_SESSION_TOKEN;
}

export async function isMockSession(): Promise<boolean> {
  return isMockToken(await getToken());
}

interface ApiErrorBody {
  error?: string;
  message?: string;
  fieldErrors?: { field?: string; message?: string }[];
}

export class ApiError extends Error {
  status: number;
  code: string | null;

  constructor(status: number, body: ApiErrorBody | null) {
    super(body?.fieldErrors?.[0]?.message ?? body?.message ?? `Request failed: ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.code = body?.error ?? null;
  }
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface RequestOptions extends RequestInit {
  /** Set to false for routes that must not send a token or trigger a refresh (login, OTP, refresh). */
  auth?: boolean;
}

let onSessionExpired: (() => void) | null = null;

export function setSessionExpiredHandler(handler: () => void): void {
  onSessionExpired = handler;
}

export function withQuery(path: string, params: Record<string, string | number | undefined>): string {
  const query = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&');
  return query ? `${path}?${query}` : path;
}

async function parseBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function send(path: string, options: RequestOptions, token: string | null): Promise<Response> {
  if (!baseUrl) {
    throw new Error('API base URL is not configured. Set EXPO_PUBLIC_API_BASE_URL in .env.');
  }
  const { auth: _auth, headers, ...init } = options;
  return fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(headers as Record<string, string> | undefined),
    },
  });
}

// Refresh tokens are single use and reusing one revokes every session of the
// account, so concurrent 401s must share one refresh instead of each starting their own.
let refreshInFlight: Promise<string | null> | null = null;

async function performRefresh(): Promise<string | null> {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return null;

  const response = await send(
    '/api/auth/refresh',
    { method: 'POST', body: JSON.stringify({ refreshToken }) },
    null
  );
  if (response.status === 401) {
    await clearTokens();
    onSessionExpired?.();
    return null;
  }
  const body = await parseBody(response);
  if (!response.ok) throw new ApiError(response.status, body as ApiErrorBody | null);

  const tokens = body as AuthTokens;
  await saveTokens(tokens.accessToken, tokens.refreshToken);
  return tokens.accessToken;
}

function refreshAccessToken(): Promise<string | null> {
  if (!refreshInFlight) {
    refreshInFlight = performRefresh().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const useAuth = options.auth !== false;
  const token = useAuth ? await getToken() : null;
  // The backend doesn't know the mock session: public routes still work without
  // a token, and a 401 must not attempt a refresh or it would end the session.
  const isMock = isMockToken(token);
  let response = await send(path, options, isMock ? null : token);

  if (response.status === 401 && useAuth && !isMock) {
    const newToken = await refreshAccessToken();
    if (newToken) response = await send(path, options, newToken);
  }

  const body = await parseBody(response);
  if (!response.ok) throw new ApiError(response.status, body as ApiErrorBody | null);
  return body as T;
}

/** For lookups where a 404 means "doesn't exist" rather than a failure. */
export async function nullIfNotFound<T>(promise: Promise<T>): Promise<T | null> {
  try {
    return await promise;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}
