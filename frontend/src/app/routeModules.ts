import { lazy } from 'react';
import type { ComponentType } from 'react';

/**
 * Lazy route modules with a matching `preload` so navigation links can start
 * downloading a page's chunk on hover / focus / touch, before the click.
 */
function lazyRoute<TKey extends string, TModule extends Record<TKey, ComponentType>>(
  loader: () => Promise<TModule>,
  exportName: TKey,
) {
  let pending: Promise<TModule> | null = null;
  const load = () => {
    pending ??= loader().catch((err: unknown) => {
      // Allow a retry after a failed chunk download (e.g. flaky mobile network).
      pending = null;
      throw err;
    });
    return pending;
  };
  const Component = lazy(async () => {
    const mod = await load();
    return { default: mod[exportName] };
  });
  return { Component, preload: load };
}

export const routeModules = {
  dashboard: lazyRoute(() => import('@/features/dashboard/DashboardPage'), 'DashboardPage'),
  discover: lazyRoute(() => import('@/features/discovery/FindBusinessesPage'), 'FindBusinessesPage'),
  leads: lazyRoute(() => import('@/features/leads/MyLeadsPage'), 'MyLeadsPage'),
  studio: lazyRoute(() => import('@/features/studio/MessageStudioPage'), 'MessageStudioPage'),
  campaigns: lazyRoute(() => import('@/features/campaigns/CampaignsPage'), 'CampaignsPage'),
  campaignDetail: lazyRoute(
    () => import('@/features/campaigns/CampaignDetailPage'),
    'CampaignDetailPage',
  ),
  analytics: lazyRoute(() => import('@/features/analytics/AnalyticsPage'), 'AnalyticsPage'),
  settings: lazyRoute(() => import('@/features/settings/SettingsPage'), 'SettingsPage'),
  demoSite: lazyRoute(() => import('@/features/demo/DemoSitePage'), 'DemoSitePage'),
  componentsPreview: lazyRoute(
    () => import('@/features/components-preview/ComponentsPreviewPage'),
    'ComponentsPreviewPage',
  ),
};

const PATH_TO_MODULE: Record<string, keyof typeof routeModules> = {
  '/': 'dashboard',
  '/discover': 'discover',
  '/leads': 'leads',
  '/studio': 'studio',
  '/campaigns': 'campaigns',
  '/analytics': 'analytics',
  '/settings': 'settings',
  '/components-preview': 'componentsPreview',
};

/** Start downloading the chunk for a nav path. Safe to call repeatedly. */
export function preloadRoute(path: string): void {
  const key = PATH_TO_MODULE[path];
  if (key) void routeModules[key].preload().catch(() => undefined);
}
