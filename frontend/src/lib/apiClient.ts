import { z } from 'zod';
import { AuthSessionResponseSchema, createApiResponseSchema } from '@lead-finder/shared';
import type { ApiError } from '@lead-finder/shared';
import { platform } from '@/platform';

export const ACCESS_TOKEN_KEY = 'lp_access_token';
export const REFRESH_TOKEN_KEY = 'lp_refresh_token';

const unauthorizedListeners = new Set<() => void>();

export function subscribeUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function notifyUnauthorized(): void {
  for (const listener of unauthorizedListeners) {
    listener();
  }
}

export class NormalizedApiError extends Error {
  public readonly code: string;
  public readonly details?: string;

  constructor(error: ApiError) {
    super(error.message);
    this.name = 'NormalizedApiError';
    this.code = error.code;
    this.details = error.details;
  }
}

export function buildApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const base = platform.config.getApiBaseUrl();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}

export function persistSessionTokens(accessToken: string, refreshToken: string): void {
  platform.storage.set(ACCESS_TOKEN_KEY, accessToken);
  platform.storage.set(REFRESH_TOKEN_KEY, refreshToken);
}

export function clearSessionTokens(): void {
  platform.storage.remove(ACCESS_TOKEN_KEY);
  platform.storage.remove(REFRESH_TOKEN_KEY);
}

// Several queries can 401 at once; share one refresh so a rotated refresh token
// is not reused by a second concurrent request (which would sign the user out).
let refreshInFlight: Promise<boolean> | null = null;

function tryRefreshTokens(): Promise<boolean> {
  refreshInFlight ??= performTokenRefresh().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

async function performTokenRefresh(): Promise<boolean> {
  const refreshToken = platform.storage.get(REFRESH_TOKEN_KEY);
  if (!refreshToken) return false;

  try {
    const res = await fetch(buildApiUrl('/api/auth/refresh'), {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    const raw: unknown = await res.json();
    const parsed = createApiResponseSchema(AuthSessionResponseSchema).safeParse(raw);
    if (!res.ok || !parsed.success || !parsed.data.success || !parsed.data.data) {
      clearSessionTokens();
      return false;
    }
    persistSessionTokens(parsed.data.data.tokens.accessToken, parsed.data.data.tokens.refreshToken);
    return true;
  } catch {
    return false;
  }
}

export async function apiRequest<T extends z.ZodType>(
  path: string,
  dataSchema: T,
  options?: RequestInit,
  allowRetryOn401 = true,
): Promise<z.infer<T>> {
  const headers = new Headers(options?.headers);
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const accessToken = platform.storage.get(ACCESS_TOKEN_KEY);
  if (accessToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  let response: Response;
  try {
    response = await fetch(buildApiUrl(path), {
      credentials: 'include',
      ...options,
      headers,
    });
  } catch (err) {
    // Let TanStack Query / callers see cancellations as aborts, not failures.
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new NormalizedApiError({
      code: 'NETWORK_ERROR',
      message: platform.network.isOnline()
        ? 'Could not reach the server. Check that the API is running and try again.'
        : 'You appear to be offline. Reconnect and try again.',
      details: err instanceof Error ? err.message : undefined,
    });
  }

  if (
    response.status === 401 &&
    allowRetryOn401 &&
    path !== '/api/auth/me' &&
    path !== '/api/auth/login'
  ) {
    const refreshed = await tryRefreshTokens();
    if (refreshed) {
      return apiRequest(path, dataSchema, options, false);
    }
    notifyUnauthorized();
  }

  let rawJson: unknown;
  try {
    rawJson = await response.json();
  } catch {
    // Proxies and gateways return HTML/plain text on 502/504 etc.
    throw new NormalizedApiError({
      code: `HTTP_${response.status}`,
      message:
        response.status >= 500
          ? 'The server is temporarily unavailable. Please try again shortly.'
          : 'Server returned an unreadable response.',
    });
  }
  const envelopeSchema = createApiResponseSchema(dataSchema);
  const parsed = envelopeSchema.safeParse(rawJson);

  if (!parsed.success) {
    throw new NormalizedApiError({
      code: 'INVALID_RESPONSE_SHAPE',
      message: 'Server returned an unexpected payload.',
      details: parsed.error.message,
    });
  }

  if (!response.ok || !parsed.data.success || parsed.data.data === null) {
    throw new NormalizedApiError(
      parsed.data.error ?? {
        code: `HTTP_${response.status}`,
        message: 'Unexpected server response. Please try again.',
      },
    );
  }

  return parsed.data.data;
}

const NON_RETRYABLE_CODES = new Set([
  'UNAUTHORIZED',
  'SESSION_EXPIRED',
  'FORBIDDEN',
  'VALIDATION_ERROR',
  'INVALID_RESPONSE_SHAPE',
]);

/** Retry only transient failures (network / 5xx), never auth or validation errors. */
export function shouldRetryRequest(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2) return false;
  if (!(error instanceof NormalizedApiError)) return false;
  if (NON_RETRYABLE_CODES.has(error.code)) return false;
  if (error.code === 'NETWORK_ERROR') return true;
  const status = /^HTTP_(\d{3})$/.exec(error.code)?.[1];
  return status !== undefined && Number(status) >= 500;
}

export function simulateMockDelay<T>(data: T, delayMs = 220): Promise<T> {
  return new Promise((resolve) => {
    globalThis.setTimeout(() => resolve(data), delayMs);
  });
}
