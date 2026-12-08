import { createContext, useContext } from 'react';

export type DevViewState = 'normal' | 'loading' | 'empty' | 'error' | 'quota_exceeded';
export type ThemeMode = 'light' | 'dark';

export interface AppUiContextValue {
  viewState: DevViewState;
  setViewState: (state: DevViewState) => void;
  theme: ThemeMode;
  toggleTheme: () => void;
  globalSearchQuery: string;
  setGlobalSearchQuery: (q: string) => void;
  awaitingApprovalBadgeCount: number;
  setAwaitingApprovalBadgeCount: (count: number) => void;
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
