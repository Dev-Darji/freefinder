import { lazy, Suspense } from 'react';
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Skeleton } from '@/components/ui';
import { AuthGate } from '@/features/auth/components/AuthGate';
import { platform } from '@/platform';
import { LayoutShell } from './LayoutShell';

const DashboardPage = lazy(() =>
  import('@/features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const FindBusinessesPage = lazy(() =>
  import('@/features/discovery/FindBusinessesPage').then((m) => ({
    default: m.FindBusinessesPage,
  })),
);
const MyLeadsPage = lazy(() =>
  import('@/features/leads/MyLeadsPage').then((m) => ({ default: m.MyLeadsPage })),
);
const MessageStudioPage = lazy(() =>
  import('@/features/studio/MessageStudioPage').then((m) => ({
    default: m.MessageStudioPage,
  })),
);
const CampaignsPage = lazy(() =>
  import('@/features/campaigns/CampaignsPage').then((m) => ({ default: m.CampaignsPage })),
);
const CampaignDetailPage = lazy(() =>
  import('@/features/campaigns/CampaignDetailPage').then((m) => ({
    default: m.CampaignDetailPage,
  })),
);
const AnalyticsPage = lazy(() =>
  import('@/features/analytics/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })),
);
const SettingsPage = lazy(() =>
  import('@/features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const ComponentsPreviewPage = lazy(() =>
  import('@/features/components-preview/ComponentsPreviewPage').then((m) => ({
    default: m.ComponentsPreviewPage,
  })),
);

function RouteLoadingFallback() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-10 w-64" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
    </div>
  );
}

export function AppRouter() {
  const routerMode = platform.config.getRouterMode();
  const RouterComponent = routerMode === 'hash' ? HashRouter : BrowserRouter;

  return (
    <RouterComponent>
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
            <AuthGate>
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
            </AuthGate>
          }
        />
      </Routes>
    </RouterComponent>
  );
}
