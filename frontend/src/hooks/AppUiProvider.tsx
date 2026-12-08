import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { platform } from '@/platform';
import { AppUiContext } from './appUiContext';
import type { DevViewState, ThemeMode } from './appUiContext';

const THEME_STORAGE_KEY = 'lp_theme';

export function AppUiProvider({ children }: { children: ReactNode }) {
  const [viewState, setViewState] = useState<DevViewState>('normal');
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = platform.storage.get(THEME_STORAGE_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [awaitingApprovalBadgeCount, setAwaitingApprovalBadgeCount] = useState(0);
  const [isOnline, setIsOnline] = useState(() => platform.network.isOnline());

  useEffect(() => {
    platform.dom.applyTheme(theme);
    platform.storage.set(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    return platform.network.subscribeOnlineStatus(setIsOnline);
  }, []);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  return (
    <AppUiContext.Provider
      value={{
        viewState,
        setViewState,
        theme,
        toggleTheme,
        globalSearchQuery,
        setGlobalSearchQuery,
        awaitingApprovalBadgeCount,
        setAwaitingApprovalBadgeCount,
        isOnline,
      }}
    >
      {children}
    </AppUiContext.Provider>
  );
}
