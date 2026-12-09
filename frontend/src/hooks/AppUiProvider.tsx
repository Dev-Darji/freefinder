import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { platform } from '@/platform';
import { AppUiContext } from './appUiContext';
import type { AppUiContextValue, DevViewState, ThemeMode } from './appUiContext';

const THEME_STORAGE_KEY = 'lp_theme';

function resolveInitialTheme(): ThemeMode {
  const saved = platform.storage.get(THEME_STORAGE_KEY);
  if (saved === 'dark' || saved === 'light') return saved;
  return platform.dom.prefersDarkColorScheme() ? 'dark' : 'light';
}

export function AppUiProvider({ children }: { children: ReactNode }) {
  const [viewState, setViewState] = useState<DevViewState>('normal');
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const initial = resolveInitialTheme();
    // Apply before first paint so CSS variables match what children read during render.
    platform.dom.applyTheme(initial);
    return initial;
  });
  const [awaitingApprovalBadgeCount, setAwaitingApprovalBadgeCount] = useState<number | null>(
    null,
  );
  const [isOnline, setIsOnline] = useState(() => platform.network.isOnline());

  useEffect(() => {
    platform.storage.set(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    return platform.network.subscribeOnlineStatus(setIsOnline);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      // Apply synchronously: chart palettes read CSS variables during the next render.
      platform.dom.applyTheme(next);
      return next;
    });
  }, []);

  // Memoized so consumers do not all re-render whenever the provider's parent renders.
  const value = useMemo<AppUiContextValue>(
    () => ({
      viewState,
      setViewState,
      theme,
      toggleTheme,
      awaitingApprovalBadgeCount,
      setAwaitingApprovalBadgeCount,
      isOnline,
    }),
    [viewState, theme, toggleTheme, awaitingApprovalBadgeCount, isOnline],
  );

  return <AppUiContext.Provider value={value}>{children}</AppUiContext.Provider>;
}
