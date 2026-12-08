import { z } from 'zod';
import { AuthSessionResponseSchema, AuthUserSchema } from '@lead-finder/shared';
import type { AuthLoginRequest, AuthSessionResponse, AuthUser } from '@lead-finder/shared';
import { apiRequest, clearSessionTokens, persistSessionTokens } from '@/lib/apiClient';

export function fetchCurrentUser(): Promise<AuthUser> {
  return apiRequest('/api/auth/me', AuthUserSchema);
}

export async function loginSession(payload: AuthLoginRequest): Promise<AuthSessionResponse> {
  const session = await apiRequest('/api/auth/login', AuthSessionResponseSchema, {
    method: 'POST',
    body: JSON.stringify(payload),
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
