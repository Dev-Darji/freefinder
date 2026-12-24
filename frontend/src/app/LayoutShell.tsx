import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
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
  Rocket,
  Search,
  Settings,
  Sun,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { BrandLogo, BrandMark } from '@/components/shared/BrandMark';
import { Tooltip, useToast } from '@/components/ui';
import { useAuth } from '@/features/auth/authContext';
import { AutopilotModal } from '@/features/autopilot/AutopilotModal';
import { useAutopilotRun } from '@/features/autopilot/autopilotApi';
import { useDashboardSummary } from '@/features/dashboard/api/dashboardApi';
import { useAppSettings } from '@/features/settings/api/settingsApi';
import { useAppUi } from '@/hooks/useAppUi';
import { useOverlay } from '@/hooks/useOverlay';
import { cn } from '@/lib/cn';
import { platform } from '@/platform';
import { ApiUsageMeter } from './ApiUsageMeter';
import { preloadRoute } from './routeModules';

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  badgeCount?: number;
}

const SIDEBAR_COLLAPSED_KEY = 'lp_sidebar_collapsed';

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

const ICON_CLASS = 'h-[18px] w-[18px]';

function getInitials(name: string | undefined): string {
  if (!name) return 'FF';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0]?.slice(0, 2).toUpperCase() ?? 'FF';
  return `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`.toUpperCase() || 'FF';
}

/** Hover / focus / touch handlers that start downloading a route's chunk before the click. */
function prefetchHandlers(path: string) {
  const preload = () => preloadRoute(path);
  return { onPointerEnter: preload, onFocus: preload, onTouchStart: preload };
}

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}

export function LayoutShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const { user, signOut } = useAuth();
  const settingsQuery = useAppSettings();
  const summaryQuery = useDashboardSummary();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement | null>(null);
  const notifContainerRef = useRef<HTMLDivElement | null>(null);
  const profileContainerRef = useRef<HTMLDivElement | null>(null);
  const mobileNavRef = useRef<HTMLElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);

  const { theme, toggleTheme, awaitingApprovalBadgeCount, isOnline } = useAppUi();
  // Studio pushes a live count while open; otherwise fall back to the cached dashboard summary.
  const approvalBadge = awaitingApprovalBadgeCount ?? summaryQuery.data?.awaitingApprovalCount ?? 0;

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    const width = platform.dom.getViewportWidth();
    if (width >= 768 && width < 1024) return true;
    return platform.storage.get(SIDEBAR_COLLAPSED_KEY) === '1';
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [autopilotOpen, setAutopilotOpen] = useState(false);
  // Lives in the shell so a run survives closing the dialog and changing pages.
  const autopilotRun = useAutopilotRun();
  const [searchQuery, setSearchQuery] = useState('');

  useOverlay({ open: mobileOpen, onClose: () => setMobileOpen(false), containerRef: mobileNavRef });

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      platform.storage.set(SIDEBAR_COLLAPSED_KEY, prev ? '0' : '1');
      return !prev;
    });
  };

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

  // Keyboard shortcuts: '/' focuses global search, 'Esc' closes top-bar menus
  useEffect(() => {
    return platform.dom.subscribeKeydown((e) => {
      if (e.key === '/' && !isTypingTarget(e.target) && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        const desktopInput = searchInputRef.current;
        if (desktopInput && desktopInput.getClientRects().length > 0) {
          platform.dom.focusElement(desktopInput);
        } else {
          setMobileSearchOpen(true);
        }
      } else if (e.key === 'Escape') {
        setNotifOpen(false);
        setProfileOpen(false);
        setMobileSearchOpen(false);
      }
    });
  }, []);

  useEffect(() => {
    if (mobileSearchOpen) platform.dom.focusElement(mobileSearchInputRef.current);
  }, [mobileSearchOpen]);

  const pageTitle = useMemo(() => {
    if (location.pathname.startsWith('/campaigns/')) {
      return 'Campaign Detail';
    }
    return ROUTE_TITLES[location.pathname] ?? 'FreeFinder';
  }, [location.pathname]);

  // Route change: close menus, reset scroll, update the tab title.
  useEffect(() => {
    setMobileOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
    setMobileSearchOpen(false);
    platform.dom.scrollToTop();
  }, [location.pathname]);

  useEffect(() => {
    platform.dom.setDocumentTitle(`${pageTitle} · FreeFinder`);
  }, [pageTitle]);

  const pipelineNavItems: NavItem[] = useMemo(
    () => [
      {
        to: '/',
        label: 'Dashboard',
        icon: <LayoutDashboard className={ICON_CLASS} aria-hidden="true" />,
      },
      {
        to: '/discover',
        label: 'Find Businesses',
        icon: <Compass className={ICON_CLASS} aria-hidden="true" />,
      },
      {
        to: '/leads',
        label: 'My Leads',
        icon: <Users className={ICON_CLASS} aria-hidden="true" />,
      },
      {
        to: '/studio',
        label: 'Message Studio',
        icon: <MessageSquareQuote className={ICON_CLASS} aria-hidden="true" />,
        badgeCount: approvalBadge,
      },
      {
        to: '/campaigns',
        label: 'Campaigns',
        icon: <Megaphone className={ICON_CLASS} aria-hidden="true" />,
      },
    ],
    [approvalBadge],
  );

  const systemNavItems: NavItem[] = useMemo(
    () => [
      {
        to: '/analytics',
        label: 'Analytics',
        icon: <BarChart3 className={ICON_CLASS} aria-hidden="true" />,
      },
      {
        to: '/settings',
        label: 'Settings',
        icon: <Settings className={ICON_CLASS} aria-hidden="true" />,
      },
    ],
    [],
  );

  const bottomTabs: NavItem[] = useMemo(
    () => [
      { to: '/', label: 'Home', icon: <LayoutDashboard className="h-5 w-5" aria-hidden="true" /> },
      { to: '/discover', label: 'Find', icon: <Compass className="h-5 w-5" aria-hidden="true" /> },
      { to: '/leads', label: 'Leads', icon: <Users className="h-5 w-5" aria-hidden="true" /> },
      {
        to: '/studio',
        label: 'Studio',
        icon: <MessageSquareQuote className="h-5 w-5" aria-hidden="true" />,
        badgeCount: approvalBadge,
      },
    ],
    [approvalBadge],
  );

  const alerts = useMemo(() => {
    const items: Array<{ id: string; title: string; detail: string; to: string }> = [];
    if (approvalBadge > 0) {
      items.push({
        id: 'pending-approvals',
        title: `${approvalBadge} draft${approvalBadge === 1 ? '' : 's'} awaiting approval`,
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
  }, [approvalBadge, settingsQuery.data]);

  const handleGlobalSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    void navigate(q ? `/leads?q=${encodeURIComponent(q)}` : '/leads');
    setMobileSearchOpen(false);
    setSearchQuery('');
  };

  const handleSignOut = async () => {
    setProfileOpen(false);
    await signOut();
    pushToast({ variant: 'info', title: 'Signed out of workspace' });
  };

  const renderNavGroup = (items: readonly NavItem[], isCollapsed: boolean, groupLabel?: string) => (
    <div className="space-y-0.5">
      {!isCollapsed && groupLabel && (
        <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
          {groupLabel}
        </p>
      )}
      {items.map((item) => {
        const hasBadge = item.badgeCount !== undefined && item.badgeCount > 0;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            {...prefetchHandlers(item.to)}
            className={({ isActive }) =>
              cn(
                'group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-fast ease-smooth',
                'min-h-[42px]',
                isActive
                  ? 'bg-primary-soft font-semibold text-primary shadow-card ring-1 ring-status-indigo-border before:absolute before:-left-2.5 before:top-2 before:bottom-2 before:w-[3px] before:rounded-r-full before:bg-brand-gradient'
                  : 'text-text-muted hover:translate-x-0.5 hover:bg-surface-subtle hover:text-text',
                isCollapsed && 'justify-center px-2 hover:translate-x-0',
              )
            }
            title={isCollapsed ? item.label : undefined}
            aria-label={
              hasBadge ? `${item.label}, ${item.badgeCount} awaiting approval` : undefined
            }
          >
            <span className="relative shrink-0">
              {item.icon}
              {isCollapsed && hasBadge && (
                <span
                  aria-hidden="true"
                  className="absolute -right-1.5 -top-1.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-warning"
                />
              )}
            </span>
            {!isCollapsed && (
              <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
                <span className="truncate">{item.label}</span>
                {hasBadge && (
                  <span
                    aria-hidden="true"
                    className="shrink-0 rounded-full bg-status-amber-bg px-2 py-0.5 text-[11px] font-semibold text-status-amber-fg tabular-nums"
                  >
                    {item.badgeCount}
                  </span>
                )}
              </span>
            )}
          </NavLink>
        );
      })}
    </div>
  );

  const userInitials = getInitials(user?.name);
  const displayName = user?.name ?? 'Workspace Owner';
  const displayEmail = user?.email ?? '';

  const iconButtonClass =
    'inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface text-text-muted shadow-card transition-all duration-fast hover:-translate-y-px hover:border-border-strong hover:text-text';

  return (
    <div className="flex min-h-[100dvh] bg-canvas text-text">
      <a
        href="#main-content"
        onClick={(e) => {
          e.preventDefault();
          platform.dom.focusElement(mainRef.current);
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
      >
        Skip to content
      </a>

      {/* Desktop / Tablet Fixed Sidebar */}
      <aside
        className={cn(
          'hidden md:flex md:flex-col md:fixed md:inset-y-0 md:left-0 z-30 border-r border-border bg-surface/85 backdrop-blur-xl transition-[width] duration-slow ease-smooth pt-safe pb-safe',
          collapsed ? 'w-[76px]' : 'w-[252px]',
        )}
      >
        <div
          className={cn(
            'flex h-16 items-center px-4',
            collapsed ? 'justify-center' : 'justify-between',
          )}
        >
          <Link
            to="/"
            className="flex min-w-0 items-center rounded-xl transition-opacity hover:opacity-90"
            aria-label="FreeFinder home"
          >
            <BrandLogo
              compact={collapsed}
              tagline="Prospecting workspace"
              markClassName="h-9 w-9"
            />
          </Link>
        </div>

        <nav aria-label="Main navigation" className="flex-1 space-y-4 overflow-y-auto px-3 py-3">
          {renderNavGroup(pipelineNavItems, collapsed, 'Pipeline')}
          {renderNavGroup(systemNavItems, collapsed, 'Workspace')}
        </nav>

        <ApiUsageMeter collapsed={collapsed} />

        <div className="space-y-1 border-t border-border p-3">
          <Link
            to="/settings"
            title={collapsed ? displayName : undefined}
            className={cn(
              'mb-1 flex items-center gap-2.5 rounded-xl p-2 transition-colors duration-fast hover:bg-surface-subtle',
              collapsed && 'justify-center',
            )}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-xs font-bold text-primary-foreground shadow-glow">
              {userInitials}
            </span>
            {!collapsed && (
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold text-text">
                  {displayName}
                </span>
                {displayEmail && (
                  <span className="block truncate text-[11px] text-text-muted">{displayEmail}</span>
                )}
              </span>
            )}
          </Link>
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
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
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
            className="fixed inset-0 bg-[rgb(9_10_20/0.45)] backdrop-blur-sm animate-fade-in"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside
            ref={mobileNavRef}
            tabIndex={-1}
            className="relative z-10 flex h-[100dvh] w-[280px] max-w-[85vw] flex-col rounded-r-2xl border-r border-border bg-surface shadow-popover pt-safe pb-safe animate-slide-in-left focus:outline-none"
          >
            <div className="flex h-16 items-center justify-between border-b border-border px-4">
              <Link to="/" className="flex items-center">
                <BrandLogo tagline="Prospecting workspace" markClassName="h-9 w-9" />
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
              aria-label="Mobile navigation"
              className="flex-1 space-y-3 overflow-y-auto px-2.5 py-3"
            >
              {renderNavGroup(pipelineNavItems, false, 'Pipeline')}
              {renderNavGroup(systemNavItems, false, 'Workspace')}
            </nav>
            <ApiUsageMeter collapsed={false} />
            <div className="space-y-1 border-t border-border p-3">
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
          'flex min-w-0 flex-1 flex-col transition-[padding] duration-slow ease-smooth',
          collapsed ? 'md:pl-[76px]' : 'md:pl-[252px]',
        )}
      >
        {/* Top Bar */}
        <header className="sticky top-0 z-20 border-b border-border/80 bg-canvas/75 pt-safe backdrop-blur-xl backdrop-saturate-150">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={mobileOpen}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-border text-text hover:bg-surface-subtle md:hidden"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>
              <Link
                to="/"
                className="hidden shrink-0 sm:inline-flex md:hidden"
                aria-label="FreeFinder home"
              >
                <BrandMark className="h-8 w-8" />
              </Link>
              <span className="truncate font-display text-base font-bold tracking-tight text-text">
                {pageTitle}
              </span>
            </div>

            <form
              role="search"
              onSubmit={handleGlobalSearchSubmit}
              className="hidden max-w-md flex-1 lg:block"
            >
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  inputMode="search"
                  enterKeyHint="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => preloadRoute('/leads')}
                  placeholder="Search leads by name, city, or phone..."
                  aria-label="Search leads"
                  aria-keyshortcuts="/"
                  className="h-10 w-full rounded-xl border border-border bg-surface pl-9 pr-10 text-sm text-text shadow-card placeholder:text-text-muted transition-all duration-fast hover:border-border-strong focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/15"
                />
                <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-border bg-surface px-1.5 py-0.5 text-[11px] font-medium text-text-muted">
                  /
                </kbd>
              </div>
            </form>

            <div className="flex items-center gap-2">
              <Tooltip
                content={
                  autopilotRun.isPending
                    ? 'Finding businesses...'
                    : 'Find businesses and prepare messages'
                }
              >
                <button
                  type="button"
                  onClick={() => setAutopilotOpen(true)}
                  aria-label={
                    autopilotRun.isPending
                      ? 'Auto is running'
                      : 'Auto: find businesses and prepare messages'
                  }
                  aria-haspopup="dialog"
                  className="group inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-brand-gradient px-3 text-sm font-semibold text-primary-foreground shadow-glow transition-all duration-fast hover:-translate-y-px hover:shadow-glow-lg"
                >
                  <Rocket
                    className={cn(
                      'hidden h-[18px] w-[18px] transition-transform duration-fast sm:block group-hover:-translate-y-0.5 group-hover:translate-x-0.5',
                      autopilotRun.isPending && 'animate-pulse',
                    )}
                    aria-hidden="true"
                  />
                  <span className={cn(autopilotRun.isPending && 'animate-pulse sm:animate-none')}>
                    {autopilotRun.isPending ? 'Running' : 'Auto'}
                  </span>
                </button>
              </Tooltip>

              <button
                type="button"
                onClick={() => setMobileSearchOpen((p) => !p)}
                aria-label="Search leads"
                aria-expanded={mobileSearchOpen}
                className={cn(iconButtonClass, 'lg:hidden')}
              >
                <Search className="h-4 w-4" aria-hidden="true" />
              </button>

              <Tooltip
                content={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
              >
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
                  className={iconButtonClass}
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
                  aria-label={
                    alerts.length > 0
                      ? `Workspace alerts, ${alerts.length} active`
                      : 'Workspace alerts'
                  }
                  aria-expanded={notifOpen}
                  aria-haspopup="true"
                  className={cn(iconButtonClass, 'relative')}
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
                  <div className="absolute right-0 z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-surface p-3 shadow-popover animate-scale-in origin-top-right">
                    <div className="flex items-center justify-between border-b border-border pb-2">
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
                  aria-haspopup="true"
                  className="flex h-10 items-center gap-2 rounded-xl border border-border bg-surface px-2 text-sm shadow-card transition-all duration-fast hover:-translate-y-px hover:border-border-strong"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-gradient text-[11px] font-bold text-primary-foreground">
                    {userInitials}
                  </span>
                  <span className="hidden max-w-[140px] truncate text-xs font-medium text-text sm:inline">
                    {displayName}
                  </span>
                </button>
                {profileOpen && (
                  <div className="absolute right-0 z-40 mt-2 w-60 rounded-xl border border-border bg-surface p-1.5 shadow-popover animate-scale-in origin-top-right">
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
          </div>

          {/* Compact search row for phones / tablets */}
          {mobileSearchOpen && (
            <form
              role="search"
              onSubmit={handleGlobalSearchSubmit}
              className="border-t border-border px-4 py-2.5 animate-fade-in sm:px-6 lg:hidden"
            >
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                />
                <input
                  ref={mobileSearchInputRef}
                  type="search"
                  inputMode="search"
                  enterKeyHint="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search leads by name, city, or phone..."
                  aria-label="Search leads"
                  className="h-11 w-full rounded-lg border border-border bg-canvas pl-9 pr-3 text-base text-text placeholder:text-text-muted focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary/25 sm:text-sm"
                />
              </div>
            </form>
          )}
        </header>

        {/* Offline Status Banner */}
        {!isOnline && (
          <div
            role="status"
            className="flex items-center justify-center gap-2 border-b border-status-amber-border bg-status-amber-bg px-4 py-2 text-xs font-medium text-status-amber-fg"
          >
            <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              You are offline. Cached views remain readable; changes will work again once you
              reconnect.
            </span>
          </div>
        )}

        {/* Page Main Body (extra bottom padding on mobile for bottom tab bar) */}
        <main
          id="main-content"
          ref={mainRef}
          tabIndex={-1}
          className="mx-auto w-full max-w-[1440px] flex-1 p-4 pb-[calc(6rem+env(safe-area-inset-bottom))] focus:outline-none sm:p-6 md:pb-8 lg:px-8"
        >
          {/* Keyed on the route so each page fades in as it arrives. */}
          <div key={location.pathname} className="animate-page-enter">
            {children}
          </div>
        </main>

        {/* Mobile Bottom Tab Bar (<768px) */}
        <nav
          aria-label="Quick navigation"
          className="fixed inset-x-0 bottom-0 z-30 flex items-stretch justify-around border-t border-border bg-surface/85 pb-safe shadow-[0_-8px_24px_-16px_rgb(var(--color-shadow)/0.25)] backdrop-blur-xl md:hidden"
        >
          {bottomTabs.map((tab) => {
            const hasBadge = tab.badgeCount !== undefined && tab.badgeCount > 0;
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.to === '/'}
                {...prefetchHandlers(tab.to)}
                aria-label={
                  hasBadge ? `${tab.label}, ${tab.badgeCount} awaiting approval` : undefined
                }
                className={({ isActive }) =>
                  cn(
                    'relative flex min-h-[58px] flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium transition-colors duration-fast',
                    isActive
                      ? 'font-semibold text-primary before:absolute before:top-0 before:h-[3px] before:w-9 before:rounded-b-full before:bg-brand-gradient'
                      : 'text-text-muted active:text-text',
                  )
                }
              >
                <span className="relative">
                  {tab.icon}
                  {hasBadge && (
                    <span
                      aria-hidden="true"
                      className="absolute -right-2.5 -top-1.5 min-w-[18px] rounded-full bg-status-amber-fg px-1 text-center text-[10px] font-bold leading-[18px] text-surface tabular-nums"
                    >
                      {(tab.badgeCount ?? 0) > 99 ? '99+' : tab.badgeCount}
                    </span>
                  )}
                </span>
                <span>{tab.label}</span>
              </NavLink>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-expanded={mobileOpen}
            className="flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium text-text-muted"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
            <span>More</span>
          </button>
        </nav>
      </div>

      <AutopilotModal
        open={autopilotOpen}
        onClose={() => setAutopilotOpen(false)}
        run={autopilotRun}
      />
    </div>
  );
}
