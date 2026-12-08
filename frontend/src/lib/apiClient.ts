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

async function tryRefreshTokens(): Promise<boolean> {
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

export async function apiRequest<T extends z.ZodTypeAny>(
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

  const response = await fetch(buildApiUrl(path), {
    credentials: 'include',
    ...options,
    headers,
  });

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

  const rawJson: unknown = await response.json();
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

export function simulateMockDelay<T>(data: T, delayMs = 220): Promise<T> {
  return new Promise((resolve) => {
    globalThis.setTimeout(() => resolve(data), delayMs);
  });
}
