import { Suspense, useEffect } from 'react';
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Skeleton } from '@/components/ui';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { AuthGate } from '@/features/auth/components/AuthGate';
import { dismissSplash } from '@/lib/splash';
import { platform } from '@/platform';
import { LayoutShell } from './LayoutShell';
import { preloadRoute, routeModules } from './routeModules';

const {
  dashboard: { Component: DashboardPage },
  discover: { Component: FindBusinessesPage },
  leads: { Component: MyLeadsPage },
  studio: { Component: MessageStudioPage },
  campaigns: { Component: CampaignsPage },
  campaignDetail: { Component: CampaignDetailPage },
  analytics: { Component: AnalyticsPage },
  settings: { Component: SettingsPage },
  componentsPreview: { Component: ComponentsPreviewPage },
  demoSite: { Component: DemoSitePage },
} = routeModules;

/** Paths most likely visited next; their chunks are fetched once the browser is idle. */
const IDLE_PREFETCH_PATHS = ['/discover', '/leads', '/studio', '/campaigns'];

/** For pages outside the sign-in gate, which normally drops the splash. */
function SplashDismisser() {
  useEffect(() => dismissSplash(), []);
  return null;
}

/** Inside the sign-in gate, so visitors to public pages do not download the app. */
function IdlePrefetch() {
  useEffect(() => {
    // Warm up the core workflow pages without competing with the first render.
    return platform.dom.runWhenIdle(() => {
      IDLE_PREFETCH_PATHS.forEach(preloadRoute);
    });
  }, []);

  return null;
}

function RouteLoadingFallback() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading page">
      <div
        aria-hidden="true"
        className="fixed inset-x-0 top-0 z-[80] h-0.5 overflow-hidden bg-primary/10"
      >
        <div className="h-full w-full origin-left bg-brand-gradient animate-progress-indeterminate" />
      </div>
      <Skeleton className="h-10 w-64" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
      <Skeleton className="h-72 w-full" />
    </div>
  );
}

export function AppRouter() {
  const routerMode = platform.config.getRouterMode();
  const RouterComponent = routerMode === 'hash' ? HashRouter : BrowserRouter;

  return (
    <RouterComponent>
      <Routes>
        {/* Public: opened by businesses from the link in their message. */}
        <Route
          path="/demo/:type"
          element={
            <Suspense fallback={null}>
              <SplashDismisser />
              <DemoSitePage />
            </Suspense>
          }
        />
        <Route
          path="*"
          element={
            <AuthProvider>
              <AuthGate>
                <IdlePrefetch />
                <Routes>
                  <Route
                    path="/components-preview"
                    element={
                      <Suspense fallback={<RouteLoadingFallback />}>
                        <div className="min-h-[100dvh] bg-canvas p-4 sm:p-8 text-text">
                          <div className="mx-auto max-w-[1440px]">
                            <ComponentsPreviewPage />
                          </div>
                        </div>
                      </Suspense>
                    }
                  />
                  <Route
                    path="*"
                    element={
                      <LayoutShell>
                        <Suspense fallback={<RouteLoadingFallback />}>
                          <Routes>
                            <Route path="/" element={<DashboardPage />} />
                            <Route path="/discover" element={<FindBusinessesPage />} />
                            <Route path="/leads" element={<MyLeadsPage />} />
                            <Route path="/studio" element={<MessageStudioPage />} />
                            <Route path="/campaigns" element={<CampaignsPage />} />
                            <Route path="/campaigns/:id" element={<CampaignDetailPage />} />
                            <Route path="/analytics" element={<AnalyticsPage />} />
                            <Route path="/settings" element={<SettingsPage />} />
                            <Route path="*" element={<Navigate to="/" replace />} />
                          </Routes>
                        </Suspense>
                      </LayoutShell>
                    }
                  />
                </Routes>
              </AuthGate>
            </AuthProvider>
          }
        />
      </Routes>
    </RouterComponent>
  );
}
