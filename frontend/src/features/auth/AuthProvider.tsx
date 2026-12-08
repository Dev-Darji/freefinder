import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { AuthLoginRequest, AuthUser } from '@lead-finder/shared';
import { NormalizedApiError, subscribeUnauthorized } from '@/lib/apiClient';
import { fetchCurrentUser, loginSession, logoutSession } from './api/authApi';
import { AuthContext } from './authContext';
import type { AuthStatus } from './authContext';

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>('checking');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const checkSession = useCallback(async () => {
    setStatus('checking');
    setConnectionError(null);
    try {
      const me = await fetchCurrentUser();
      setUser(me);
      setStatus('authenticated');
    } catch (err) {
      if (
        err instanceof NormalizedApiError &&
        (err.code === 'UNAUTHORIZED' ||
          err.code === 'SESSION_EXPIRED' ||
          err.code === 'INVALID_TOKEN' ||
          err.code === 'HTTP_401')
      ) {
        setUser(null);
        setStatus('unauthenticated');
      } else {
        setUser(null);
        setStatus('unauthenticated');
        setConnectionError(
          err instanceof Error
            ? err.message
            : 'Unable to reach the backend API server. Verify it is running cleanly.',
        );
      }
    }
  }, []);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  useEffect(() => {
    return subscribeUnauthorized(() => {
      setUser(null);
      setStatus('unauthenticated');
      queryClient.clear();
    });
  }, [queryClient]);

  const signIn = useCallback(
    async (payload: AuthLoginRequest): Promise<AuthUser> => {
      const session = await loginSession(payload);
      setUser(session.user);
      setConnectionError(null);
      setStatus('authenticated');
      await queryClient.invalidateQueries();
      return session.user;
    },
    [queryClient],
  );

  const signOut = useCallback(async () => {
    await logoutSession();
    setUser(null);
    setStatus('unauthenticated');
    queryClient.clear();
  }, [queryClient]);

  return (
    <AuthContext.Provider
      value={{
        status,
        user,
        connectionError,
        signIn,
        signOut,
        retrySessionCheck: checkSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
