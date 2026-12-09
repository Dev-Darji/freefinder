import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  Compass,
  Globe,
  ListChecks,
  Lock,
  Megaphone,
  MessageSquareQuote,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  Skeleton,
  StatCard,
  StatusPill,
} from '@/components/ui';
import { AuthModal } from '@/features/auth/components/AuthModal';
import { PageHeader } from '@/components/shared/PageHeader';
import { NormalizedApiError } from '@/lib/apiClient';
import { formatRelativeTime } from '@/lib/formatters';
import { LEAD_STATUS_MAP } from '@/lib/statusMap';
import { useAppUi } from '@/hooks/useAppUi';
import { useChartPalette } from '@/hooks/useChartPalette';
import { useDashboardSummary } from './api/dashboardApi';

export function DashboardPage() {
  const navigate = useNavigate();
  const { viewState, setViewState, setAwaitingApprovalBadgeCount } = useAppUi();
  const palette = useChartPalette();
  const { data, isLoading, isError, error: queryError, refetch } = useDashboardSummary();
  const [authOpen, setAuthOpen] = useState(false);

  useEffect(() => {
    if (data) {
      setAwaitingApprovalBadgeCount(data.awaitingApprovalCount);
    }
  }, [data, setAwaitingApprovalBadgeCount]);

  const loading = viewState === 'loading' || isLoading;
  const isAuthError =
    queryError instanceof NormalizedApiError &&
    (queryError.code === 'UNAUTHORIZED' || queryError.code === 'SESSION_EXPIRED');
  const error = viewState === 'error' || isError;
  const empty =
    viewState === 'empty' ||
    (!loading && !error && data !== undefined && data.stats.discovered === 0);

  if (error) {
    return (
      <div>
        <PageHeader
          title="Dashboard"
          description="Overview of discovered local businesses, lead pipeline, and outreach results."
          actions={
            isAuthError ? (
              <Button
                variant="primary"
                leftIcon={<Lock className="h-4 w-4" />}
                onClick={() => setAuthOpen(true)}
              >
                Sign in
              </Button>
            ) : undefined
          }
        />
        <ErrorState
          title={
            isAuthError ? 'Sign in to view your workspace' : 'Unable to load dashboard metrics'
          }
          message={
            isAuthError
              ? 'Authenticate with your workspace credentials to load real database metrics.'
              : 'Could not fetch summary aggregates from the server. Ensure MongoDB and the backend API are running.'
          }
          technicalDetail={
            queryError instanceof Error ? queryError.message : 'GET /api/dashboard/summary failed'
          }
          onRetry={() => {
            setViewState('normal');
            if (isAuthError) {
              setAuthOpen(true);
            } else {
              void refetch();
            }
          }}
        />
        <AuthModal
          open={authOpen}
          onClose={() => setAuthOpen(false)}
          onAuthenticated={() => void refetch()}
        />
      </div>
    );
  }

  if (empty) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Dashboard"
          description="Welcome to FreeFinder. Follow these three steps to launch your first compliant outreach."
          actions={
            <>
              <Button
                variant="secondary"
                leftIcon={<Megaphone className="h-4 w-4" />}
                onClick={() => navigate('/campaigns?create=1')}
              >
                Create campaign
              </Button>
              <Button
                variant="primary"
                leftIcon={<Compass className="h-4 w-4" />}
                onClick={() => navigate('/discover')}
              >
                Find businesses
              </Button>
            </>
          }
        />

        <Card className="p-6">
          <CardTitle className="text-lg">Get started in 3 steps</CardTitle>
          <CardDescription className="mt-1">
            Everything stays under your review — messages are never sent automatically.
          </CardDescription>

          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="flex flex-col justify-between rounded-xl border border-border bg-canvas p-5">
              <div>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary">
                  1
                </span>
                <h3 className="mt-3 text-base font-semibold text-text">Connect APIs in Settings</h3>
                <p className="mt-1.5 text-sm text-text-muted">
                  Verify your Google Places, Gemini, and official WhatsApp Cloud API credentials.
                </p>
              </div>
              <Link to="/settings" className="mt-4">
                <Button variant="secondary" size="sm">
                  Open Settings
                </Button>
              </Link>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-border bg-canvas p-5">
              <div>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary">
                  2
                </span>
                <h3 className="mt-3 text-base font-semibold text-text">Run your first search</h3>
                <p className="mt-1.5 text-sm text-text-muted">
                  Pick a city and business category to identify local businesses without an official
                  website.
                </p>
              </div>
              <Link to="/discover" className="mt-4">
                <Button variant="primary" size="sm">
                  Find businesses
                </Button>
              </Link>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-border bg-canvas p-5">
              <div>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary">
                  3
                </span>
                <h3 className="mt-3 text-base font-semibold text-text">
                  Review your first messages
                </h3>
                <p className="mt-1.5 text-sm text-text-muted">
                  Edit proposals in English, Hindi, or Gujarati and approve them before any send.
                </p>
              </div>
              <Link to="/studio" className="mt-4">
                <Button variant="secondary" size="sm">
                  Open Message Studio
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  const stats = data?.stats;

  const primaryStats = [
    {
      label: 'Discovered',
      value: stats?.discovered,
      icon: <Compass className="h-4 w-4" />,
      helper: 'Saved businesses',
    },
    {
      label: 'Without websites',
      value: stats?.withoutWebsites,
      icon: <Globe className="h-4 w-4 opacity-70" />,
      helper: 'Primary outreach targets',
    },
    {
      label: 'Messages sent',
      value: stats?.messagesSent,
      icon: <Send className="h-4 w-4" />,
      helper: 'Approved WhatsApp sends',
    },
    {
      label: 'Interested',
      value: stats?.interested,
      icon: <Star className="h-4 w-4" />,
      helper: 'Positive lead responses',
    },
  ];

  const pipelineMetrics = [
    {
      label: 'Verified',
      value: stats?.verified,
      icon: <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />,
      to: '/leads',
    },
    {
      label: 'With website',
      value: stats?.withWebsites,
      icon: <Globe className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />,
      to: '/leads',
    },
    {
      label: 'Selected',
      value: stats?.selected,
      icon: <ListChecks className="h-3.5 w-3.5 text-primary" aria-hidden="true" />,
      to: '/leads',
    },
    {
      label: 'Drafts created',
      value: stats?.messagesGenerated,
      icon: <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />,
      to: '/studio',
    },
    {
      label: 'Converted',
      value: stats?.converted,
      icon: <Award className="h-3.5 w-3.5 text-success" aria-hidden="true" />,
      to: '/analytics',
    },
  ];

  const totalStatusCount = (data?.statusSummary ?? []).reduce((sum, s) => sum + s.count, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Real-time pipeline across discovery, verification, approvals, and WhatsApp replies."
        actions={
          <>
            <Button
              variant="secondary"
              leftIcon={<Megaphone className="h-4 w-4" />}
              onClick={() => navigate('/campaigns?create=1')}
            >
              Create campaign
            </Button>
            <Button
              variant="primary"
              leftIcon={<Compass className="h-4 w-4" />}
              onClick={() => navigate('/discover')}
            >
              Find businesses
            </Button>
          </>
        }
      />

      {/* Primary KPI Strip: clean 4-column symmetrical grid */}
      <section
        aria-label="Primary metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        {primaryStats.map((item) => (
          <StatCard
            key={item.label}
            label={item.label}
            value={loading ? undefined : item.value}
            loading={loading}
            icon={item.icon}
            helperText={item.helper}
          />
        ))}
      </section>

      {/* Secondary Pipeline Strip: unified 5-segment horizontal summary */}
      <Card aria-label="Secondary pipeline metrics" className="overflow-hidden">
        <div className="grid grid-cols-2 divide-y divide-border sm:grid-cols-5 sm:divide-x sm:divide-y-0">
          {pipelineMetrics.map((metric, idx) => (
            <Link
              key={metric.label}
              to={metric.to}
              className={`group flex flex-col justify-between gap-1.5 px-4 py-3.5 transition-colors duration-fast hover:bg-surface-subtle/70 ${
                idx === pipelineMetrics.length - 1 ? 'col-span-2 sm:col-span-1' : ''
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted group-hover:text-text">
                {metric.icon}
                {metric.label}
              </span>
              {loading ? (
                <Skeleton className="h-6 w-12" />
              ) : (
                <span className="text-lg font-semibold tracking-tight text-text tabular-nums">
                  {(metric.value ?? 0).toLocaleString()}
                </span>
              )}
            </Link>
          ))}
        </div>
      </Card>

      {/* Middle Row: Lead Funnel + Lead Status Summary Donut */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Lead funnel</CardTitle>
              <CardDescription>
                Progression from New discovery through Converted clients.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-64 w-full" />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data?.funnel ?? []}
                    margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={palette.border} vertical={false} />
                    <XAxis dataKey="stage" tick={{ fill: palette.textMuted, fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fill: palette.textMuted, fontSize: 12 }} />
                    <RechartsTooltip
                      contentStyle={{
                        backgroundColor: palette.surface,
                        borderColor: palette.border,
                        borderRadius: '10px',
                        color: palette.text,
                        fontSize: '12px',
                      }}
                    />
                    <Bar
                      dataKey="count"
                      name="Leads"
                      fill={palette.primary}
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Lead status summary</CardTitle>
              <CardDescription>Distribution across all saved leads.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-64 w-full" />
            ) : (
              <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data?.statusSummary ?? []}
                        dataKey="count"
                        nameKey="status"
                        innerRadius={52}
                        outerRadius={82}
                        paddingAngle={2}
                      >
                        {(data?.statusSummary ?? []).map((entry) => (
                          <Cell
                            key={entry.status}
                            fill={palette.getVar(LEAD_STATUS_MAP[entry.status].chartCssVar)}
                          />
                        ))}
                      </Pie>
                      <RechartsTooltip
                        contentStyle={{
                          backgroundColor: palette.surface,
                          borderColor: palette.border,
                          borderRadius: '10px',
                          color: palette.text,
                          fontSize: '12px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <ul className="space-y-1.5 text-xs max-h-56 overflow-y-auto pr-1">
                  {(data?.statusSummary ?? []).map((item) => {
                    const pct = totalStatusCount
                      ? Math.round((item.count / totalStatusCount) * 100)
                      : 0;
                    return (
                      <li key={item.status} className="flex items-center justify-between gap-2">
                        <StatusPill kind="lead" status={item.status} />
                        <span className="font-medium text-text tabular-nums">
                          {item.count} <span className="text-text-muted">({pct}%)</span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Bottom Row: Recent Searches + Campaign Activity */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Recent searches</CardTitle>
              <CardDescription>Re-run previous city and category scans anytime.</CardDescription>
            </div>
            <Link to="/discover" className="text-xs font-medium text-primary hover:underline">
              New search
            </Link>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-3">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : (data?.recentSearches ?? []).length === 0 ? (
              <p className="py-6 text-center text-xs text-text-muted">
                No searches recorded yet. Start by searching a city and category.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {(data?.recentSearches ?? []).map((sr) => (
                  <li
                    key={sr.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-text">
                        {sr.city} • {sr.category}
                      </p>
                      <p className="mt-0.5 text-xs text-text-muted tabular-nums">
                        {sr.resultCount} found ({sr.withoutWebsiteCount} without website) •{' '}
                        {sr.radiusKm} km • {formatRelativeTime(sr.searchedAt)}
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                      onClick={() =>
                        navigate(
                          `/discover?city=${encodeURIComponent(sr.city)}&category=${encodeURIComponent(sr.category)}&radius=${sr.radiusKm}`,
                        )
                      }
                    >
                      Run again
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Campaign activity</CardTitle>
              <CardDescription>Latest outreach deliveries, replies, and approvals.</CardDescription>
            </div>
            <Link to="/campaigns" className="text-xs font-medium text-primary hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-3">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : (data?.campaignActivity ?? []).length === 0 ? (
              <p className="py-6 text-center text-xs text-text-muted">
                No campaign events yet. Launch a campaign after approving drafts.
              </p>
            ) : (
              <ul className="space-y-3.5">
                {(data?.campaignActivity ?? []).map((act) => (
                  <li key={act.id} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                      {act.type === 'success' ? (
                        <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
                      ) : (
                        <MessageSquareQuote className="h-4 w-4" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          to={`/campaigns/${act.campaignId}`}
                          className="truncate text-sm font-medium text-text hover:text-primary"
                        >
                          {act.campaignName} — {act.action}
                        </Link>
                        <span className="shrink-0 text-xs text-text-muted">
                          {formatRelativeTime(act.timestamp)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-text-muted">{act.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
