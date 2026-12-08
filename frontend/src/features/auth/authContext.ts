import { createContext, useContext } from 'react';
import type { AuthLoginRequest, AuthUser } from '@lead-finder/shared';

export type AuthStatus = 'checking' | 'authenticated' | 'unauthenticated';

export interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  connectionError: string | null;
  signIn: (payload: AuthLoginRequest) => Promise<AuthUser>;
  signOut: () => Promise<void>;
  retrySessionCheck: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
