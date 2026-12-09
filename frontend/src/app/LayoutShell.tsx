import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  Compass,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageSquareQuote,
  Moon,
  Palette,
  Search,
  Settings,
  Sun,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { BrandMark } from '@/components/shared/BrandMark';
import { Tooltip, useToast } from '@/components/ui';
import { useAuth } from '@/features/auth/authContext';
import { useAppSettings } from '@/features/settings/api/settingsApi';
import { useAppUi } from '@/hooks/useAppUi';
import { cn } from '@/lib/cn';
import { platform } from '@/platform';

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  badgeCount?: number;
}

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/discover': 'Find Businesses',
  '/leads': 'My Leads',
  '/studio': 'Message Studio',
  '/campaigns': 'Campaigns',
  '/analytics': 'Analytics',
  '/settings': 'Settings',
  '/components-preview': 'Component Library',
};

function getInitials(name: string | undefined): string {
  if (!name) return 'FF';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0]?.slice(0, 2).toUpperCase() ?? 'FF';
  return `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`.toUpperCase() || 'FF';
}

export function LayoutShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const { user, signOut } = useAuth();
  const settingsQuery = useAppSettings();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const notifContainerRef = useRef<HTMLDivElement | null>(null);
  const profileContainerRef = useRef<HTMLDivElement | null>(null);

  const {
    theme,
    toggleTheme,
    globalSearchQuery,
    setGlobalSearchQuery,
    awaitingApprovalBadgeCount,
    isOnline,
  } = useAppUi();

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    const width = platform.dom.getViewportWidth();
    return width >= 768 && width < 1024;
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  // Tablet breakpoint defaults sidebar collapsed to icons
  useEffect(() => {
    return platform.dom.subscribeResize((width) => {
      if (width >= 768 && width < 1024) {
        setCollapsed(true);
      }
      if (width >= 768) {
        setMobileOpen(false);
      }
    });
  }, []);

  // Android back-button handler stub (closes open drawer on mobile)
  useEffect(() => {
    return platform.backButton.subscribe(() => {
      if (mobileOpen) {
        setMobileOpen(false);
        return true;
      }
      return false;
    });
  }, [mobileOpen]);

  // Click-outside closes top bar menus cleanly
  useEffect(() => {
    if (!notifOpen && !profileOpen) return;
    return platform.dom.subscribePointerDown((target) => {
      if (!(target instanceof Node)) return;
      if (notifOpen && notifContainerRef.current && !notifContainerRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (
        profileOpen &&
        profileContainerRef.current &&
        !profileContainerRef.current.contains(target)
      ) {
        setProfileOpen(false);
      }
    });
  }, [notifOpen, profileOpen]);

  // Keyboard shortcuts: '/' focuses global search, 'Esc' closes menus & mobile drawer
  useEffect(() => {
    return platform.dom.subscribeKeydown((e) => {
      const target = e.target;
      const isInput =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLElement && target.isContentEditable);

      if (e.key === '/' && !isInput && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        platform.dom.focusElement(searchInputRef.current);
      } else if (e.key === 'Escape') {
        setMobileOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
      }
    });
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
  }, [location.pathname]);

  const pipelineNavItems: NavItem[] = useMemo(
    () => [
      {
        to: '/',
        label: 'Dashboard',
        icon: <LayoutDashboard className="h-[18px] w-[18px]" aria-hidden="true" />,
      },
      {
        to: '/discover',
        label: 'Find Businesses',
        icon: <Compass className="h-[18px] w-[18px]" aria-hidden="true" />,
      },
      {
        to: '/leads',
        label: 'My Leads',
        icon: <Users className="h-[18px] w-[18px]" aria-hidden="true" />,
      },
      {
        to: '/studio',
        label: 'Message Studio',
        icon: <MessageSquareQuote className="h-[18px] w-[18px]" aria-hidden="true" />,
        badgeCount: awaitingApprovalBadgeCount,
      },
      {
        to: '/campaigns',
        label: 'Campaigns',
        icon: <Megaphone className="h-[18px] w-[18px]" aria-hidden="true" />,
      },
    ],
    [awaitingApprovalBadgeCount],
  );

  const systemNavItems: NavItem[] = useMemo(
    () => [
      {
        to: '/analytics',
        label: 'Analytics',
        icon: <BarChart3 className="h-[18px] w-[18px]" aria-hidden="true" />,
      },
      {
        to: '/settings',
        label: 'Settings',
        icon: <Settings className="h-[18px] w-[18px]" aria-hidden="true" />,
      },
    ],
    [],
  );

  const alerts = useMemo(() => {
    const items: Array<{ id: string; title: string; detail: string; to: string }> = [];
    if (awaitingApprovalBadgeCount > 0) {
      items.push({
        id: 'pending-approvals',
        title: `${awaitingApprovalBadgeCount} draft${awaitingApprovalBadgeCount === 1 ? '' : 's'} awaiting approval`,
        detail: 'Review and approve inside Message Studio before campaigns can send.',
        to: '/studio',
      });
    }
    const missingProviders = (settingsQuery.data?.integrations ?? [])
      .filter((i) => i.status === 'not_connected')
      .map((i) => i.label);
    if (missingProviders.length > 0) {
      items.push({
        id: 'missing-apis',
        title: `${missingProviders.length} integration${missingProviders.length === 1 ? '' : 's'} not connected`,
        detail: missingProviders.join(', '),
        to: '/settings',
      });
    }
    return items;
  }, [awaitingApprovalBadgeCount, settingsQuery.data]);

  const pageTitle = useMemo(() => {
    if (location.pathname.startsWith('/campaigns/')) {
      return 'Campaign Detail';
    }
    return ROUTE_TITLES[location.pathname] ?? 'FreeFinder';
  }, [location.pathname]);

  const handleGlobalSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (globalSearchQuery.trim()) {
      navigate('/leads');
    }
  };

  const handleSignOut = async () => {
    setProfileOpen(false);
    await signOut();
    pushToast({ variant: 'info', title: 'Signed out of workspace' });
  };

  const renderNavGroup = (items: readonly NavItem[], isCollapsed: boolean, groupLabel?: string) => (
    <div className="space-y-0.5">
      {!isCollapsed && groupLabel && (
        <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-text-muted/80">
          {groupLabel}
        </p>
      )}
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/'}
          className={({ isActive }) =>
            cn(
              'group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-fast',
              'min-h-[42px]',
              isActive
                ? 'bg-primary-soft text-primary font-semibold before:absolute before:left-0 before:top-2 before:bottom-2 before:w-[3px] before:rounded-r-full before:bg-primary'
                : 'text-text-muted hover:bg-surface-subtle hover:text-text',
              isCollapsed && 'justify-center px-2',
            )
          }
          title={isCollapsed ? item.label : undefined}
        >
          <span className="shrink-0">{item.icon}</span>
          {!isCollapsed && (
            <span className="flex flex-1 items-center justify-between gap-2 min-w-0">
              <span className="truncate">{item.label}</span>
              {item.badgeCount !== undefined && item.badgeCount > 0 && (
                <span className="shrink-0 rounded-full bg-status-amber-bg px-2 py-0.5 text-[11px] font-semibold text-status-amber-fg tabular-nums">
                  {item.badgeCount}
                </span>
              )}
            </span>
          )}
        </NavLink>
      ))}
    </div>
  );

  const userInitials = getInitials(user?.name);
  const displayName = user?.name ?? 'Workspace Owner';
  const displayEmail = user?.email ?? '';

  return (
    <div className="flex min-h-[100dvh] bg-canvas text-text">
      {/* Desktop / Tablet Fixed Sidebar */}
      <aside
        className={cn(
          'hidden md:flex md:flex-col md:fixed md:inset-y-0 md:left-0 z-30 border-r border-border bg-surface transition-[width] duration-normal pt-safe pb-safe',
          collapsed ? 'w-[72px]' : 'w-[244px]',
        )}
      >
        <div
          className={cn(
            'flex h-16 items-center border-b border-border px-4',
            collapsed ? 'justify-center' : 'justify-between',
          )}
        >
          <Link to="/" className="flex items-center gap-2.5 min-w-0">
            <BrandMark />
            {!collapsed && (
              <div className="min-w-0">
                <span className="block truncate text-sm font-semibold tracking-tight text-text">
                  FreeFinder
                </span>
                <span className="block truncate text-[11px] text-text-muted">Outreach Console</span>
              </div>
            )}
          </Link>
        </div>

        <nav aria-label="Main navigation" className="flex-1 space-y-3 overflow-y-auto px-2.5 py-3">
          {renderNavGroup(pipelineNavItems, collapsed, 'Pipeline')}
          {renderNavGroup(systemNavItems, collapsed, 'Workspace')}
        </nav>

        <div className="border-t border-border p-2.5 space-y-1">
          <NavLink
            to="/components-preview"
            className={({ isActive }) =>
              cn(
                'flex min-h-[40px] items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium transition-colors duration-fast',
                isActive
                  ? 'bg-primary-soft text-primary'
                  : 'text-text-muted hover:bg-surface-subtle hover:text-text',
                collapsed && 'justify-center px-2',
              )
            }
            title="UI Components Preview"
          >
            <Palette className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!collapsed && <span>UI Library</span>}
          </NavLink>

          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={cn(
              'flex min-h-[40px] w-full items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium text-text-muted transition-colors duration-fast hover:bg-surface-subtle hover:text-text',
              collapsed && 'justify-center px-2',
            )}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            ) : (
              <>
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span>Collapse sidebar</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-text/40 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-[100dvh] w-[272px] max-w-[85vw] flex-col border-r border-border bg-surface shadow-popover pt-safe pb-safe">
            <div className="flex h-16 items-center justify-between border-b border-border px-4">
              <Link to="/" className="flex items-center gap-2.5">
                <BrandMark />
                <div>
                  <span className="block text-sm font-semibold text-text">FreeFinder</span>
                  <span className="block text-[11px] text-text-muted">Outreach Console</span>
                </div>
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-text-muted hover:bg-surface-subtle hover:text-text"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <nav
              aria-label="Mobile navigation drawer"
              className="flex-1 space-y-3 overflow-y-auto px-2.5 py-3"
            >
              {renderNavGroup(pipelineNavItems, false, 'Pipeline')}
              {renderNavGroup(systemNavItems, false, 'Workspace')}
            </nav>
            <div className="border-t border-border p-3 space-y-1">
              <NavLink
                to="/components-preview"
                className={({ isActive }) =>
                  cn(
                    'flex min-h-[44px] items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium',
                    isActive
                      ? 'bg-primary-soft text-primary'
                      : 'text-text-muted hover:bg-surface-subtle',
                  )
                }
              >
                <Palette className="h-4 w-4" aria-hidden="true" />
                <span>UI Library</span>
              </NavLink>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-danger hover:bg-danger-soft/60"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div
        className={cn(
          'flex min-w-0 flex-1 flex-col transition-[padding] duration-normal',
          collapsed ? 'md:pl-[72px]' : 'md:pl-[244px]',
        )}
      >
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-border bg-surface/95 px-4 backdrop-blur pt-safe sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-border text-text hover:bg-surface-subtle md:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <span className="truncate text-base font-semibold tracking-tight text-text">
              {pageTitle}
            </span>
          </div>

          <form onSubmit={handleGlobalSearchSubmit} className="hidden flex-1 max-w-md lg:block">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                inputMode="search"
                value={globalSearchQuery}
                onChange={(e) => setGlobalSearchQuery(e.target.value)}
                placeholder="Search leads by name, city, or phone..."
                aria-label="Global search"
                className="h-9 w-full rounded-lg border border-border bg-canvas pl-9 pr-10 text-sm text-text placeholder:text-text-muted transition-colors duration-fast focus:border-primary focus:bg-surface focus:outline-none"
              />
              <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-border bg-surface px-1.5 py-0.5 text-[11px] font-medium text-text-muted">
                /
              </kbd>
            </div>
          </form>

          <div className="flex items-center gap-2">
            <Tooltip content={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface text-text-muted transition-colors duration-fast hover:bg-surface-subtle hover:text-text"
              >
                {theme === 'light' ? (
                  <Moon className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Sun className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </Tooltip>

            <div className="relative" ref={notifContainerRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((p) => !p);
                  setProfileOpen(false);
                }}
                aria-label="Workspace alerts"
                aria-expanded={notifOpen}
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface text-text-muted transition-colors duration-fast hover:bg-surface-subtle hover:text-text"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {alerts.length > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute right-2 top-2 h-2 w-2 rounded-full bg-primary"
                  />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-surface p-3 shadow-popover">
                  <div className="flex items-center justify-between pb-2 border-b border-border">
                    <span className="text-xs font-semibold text-text">Workspace Alerts</span>
                    {alerts.length > 0 && (
                      <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-medium text-primary tabular-nums">
                        {alerts.length} active
                      </span>
                    )}
                  </div>
                  {alerts.length === 0 ? (
                    <p className="py-4 text-center text-xs text-text-muted">
                      All integrations configured and approvals up to date.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-1.5 text-xs">
                      {alerts.map((alert) => (
                        <li key={alert.id}>
                          <Link
                            to={alert.to}
                            onClick={() => setNotifOpen(false)}
                            className="block rounded-lg p-2.5 transition-colors duration-fast hover:bg-surface-subtle"
                          >
                            <p className="font-medium text-text">{alert.title}</p>
                            <p className="mt-0.5 text-text-muted">{alert.detail}</p>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div className="relative" ref={profileContainerRef}>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((p) => !p);
                  setNotifOpen(false);
                }}
                aria-label="Profile menu"
                aria-expanded={profileOpen}
                className="flex h-10 items-center gap-2 rounded-lg border border-border bg-surface px-2.5 text-sm transition-colors duration-fast hover:bg-surface-subtle"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary">
                  {userInitials}
                </span>
                <span className="hidden text-xs font-medium text-text sm:inline">
                  {displayName}
                </span>
              </button>
              {profileOpen && (
                <div className="absolute right-0 z-40 mt-2 w-60 rounded-xl border border-border bg-surface p-1.5 shadow-popover">
                  <div className="border-b border-border px-3 py-2">
                    <p className="truncate text-sm font-semibold text-text">{displayName}</p>
                    {displayEmail && (
                      <p className="truncate text-xs text-text-muted">{displayEmail}</p>
                    )}
                  </div>
                  <Link
                    to="/settings"
                    onClick={() => setProfileOpen(false)}
                    className="mt-1 flex min-h-[40px] items-center rounded-lg px-3 py-2 text-sm text-text hover:bg-surface-subtle"
                  >
                    Workspace & API Settings
                  </Link>
                  <Link
                    to="/components-preview"
                    onClick={() => setProfileOpen(false)}
                    className="flex min-h-[40px] items-center rounded-lg px-3 py-2 text-sm text-text hover:bg-surface-subtle"
                  >
                    UI Component Library
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="mt-1 flex min-h-[40px] w-full items-center gap-2 border-t border-border px-3 py-2 text-left text-sm font-medium text-danger hover:bg-danger-soft/50"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Offline Status Banner */}
        {!isOnline && (
          <div
            role="status"
            className="flex items-center justify-center gap-2 border-b border-status-amber-border bg-status-amber-bg px-4 py-2 text-xs font-medium text-status-amber-fg"
          >
            <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              You are offline. Cached views remain readable; API requests will resume when back
              online.
            </span>
          </div>
        )}

        {/* Page Main Body (extra bottom padding on mobile for bottom tab bar) */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 pb-24 sm:p-6 md:pb-6">
          {children}
        </main>

        {/* Mobile Bottom Tab Bar (<768px) */}
        <nav
          aria-label="Mobile quick navigation"
          className="fixed bottom-0 inset-x-0 z-30 flex items-stretch justify-around border-t border-border bg-surface/95 backdrop-blur pb-safe md:hidden"
        >
          {[
            {
              to: '/',
              label: 'Home',
              icon: <LayoutDashboard className="h-5 w-5" aria-hidden="true" />,
            },
            {
              to: '/discover',
              label: 'Find',
              icon: <Compass className="h-5 w-5" aria-hidden="true" />,
            },
            {
              to: '/leads',
              label: 'Leads',
              icon: <Users className="h-5 w-5" aria-hidden="true" />,
            },
            {
              to: '/studio',
              label: 'Studio',
              icon: <MessageSquareQuote className="h-5 w-5" aria-hidden="true" />,
            },
          ].map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.to === '/'}
              className={({ isActive }) =>
                cn(
                  'relative flex min-h-[54px] flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium transition-colors duration-fast',
                  isActive
                    ? 'text-primary font-semibold before:absolute before:top-0 before:h-0.5 before:w-8 before:rounded-b-full before:bg-primary'
                    : 'text-text-muted',
                )
              }
            >
              {tab.icon}
              <span>{tab.label}</span>
            </NavLink>
          ))}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex min-h-[54px] flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium text-text-muted"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
            <span>More</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
