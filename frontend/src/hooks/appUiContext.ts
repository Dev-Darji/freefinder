import { createContext, useContext } from 'react';

export type DevViewState = 'normal' | 'loading' | 'empty' | 'error' | 'quota_exceeded';
export type ThemeMode = 'light' | 'dark';

export interface AppUiContextValue {
  viewState: DevViewState;
  setViewState: (state: DevViewState) => void;
  theme: ThemeMode;
  toggleTheme: () => void;
  /** Live count pushed by Message Studio; `null` until Studio has loaded (shell falls back to the dashboard summary). */
  awaitingApprovalBadgeCount: number | null;
  setAwaitingApprovalBadgeCount: (count: number | null) => void;
  isOnline: boolean;
}

export const AppUiContext = createContext<AppUiContextValue | null>(null);

export function useAppUi(): AppUiContextValue {
  const ctx = useContext(AppUiContext);
  if (!ctx) {
    throw new Error('useAppUi must be used within AppUiProvider');
  }
  return ctx;
}
