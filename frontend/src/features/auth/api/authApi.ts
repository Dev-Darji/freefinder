import { z } from 'zod';
import { AuthSessionResponseSchema, AuthUserSchema } from '@lead-finder/shared';
import type { AuthLoginRequest, AuthSessionResponse, AuthUser } from '@lead-finder/shared';
import {
  NormalizedApiError,
  apiRequest,
  clearSessionTokens,
  persistSessionTokens,
} from '@/lib/apiClient';
import { blockLoginOnThisBrowser } from '../loginAccess';

export function fetchCurrentUser(): Promise<AuthUser> {
  return apiRequest('/api/auth/me', AuthUserSchema);
}

export async function loginSession(payload: AuthLoginRequest): Promise<AuthSessionResponse> {
  const session = await apiRequest('/api/auth/login', AuthSessionResponseSchema, {
    method: 'POST',
    body: JSON.stringify(payload),
  }).catch((err: unknown) => {
    if (err instanceof NormalizedApiError && err.code === 'LOGIN_BLOCKED')
      blockLoginOnThisBrowser();
    throw err;
  });
  persistSessionTokens(session.tokens.accessToken, session.tokens.refreshToken);
  return session;
}

export async function logoutSession(): Promise<{ loggedOut: boolean }> {
  try {
    return await apiRequest('/api/auth/logout', z.object({ loggedOut: z.boolean() }), {
      method: 'POST',
    });
  } finally {
    clearSessionTokens();
  }
}
