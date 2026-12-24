import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Lock } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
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
  EmptyState,
  ErrorState,
  Input,
  Skeleton,
  StatusPill,
  Switch,
  useToast,
} from '@/components/ui';
import { AuthModal } from '@/features/auth/components/AuthModal';
import { PageHeader } from '@/components/shared/PageHeader';
import { NormalizedApiError } from '@/lib/apiClient';
import { cn } from '@/lib/cn';
import { exportRowsToCsv } from '@/lib/formatters';
import { WEBSITE_STATUS_MAP } from '@/lib/statusMap';
import { useAppUi } from '@/hooks/useAppUi';
import { useChartPalette } from '@/hooks/useChartPalette';
import { useAnalyticsOverview } from './api/analyticsApi';

type DatePreset = '7d' | '30d' | '90d' | 'custom';

export function AnalyticsPage() {
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const { viewState, setViewState } = useAppUi();
  const palette = useChartPalette();

  const [dateRange, setDateRange] = useState<DatePreset>('30d');
  const [customFrom, setCustomFrom] = useState('2026-11-08');
  const [customTo, setCustomTo] = useState('2026-12-08');
  const [comparePrevious, setComparePrevious] = useState(true);
  const [authOpen, setAuthOpen] = useState(false);

  const {
    data,
    isLoading,
    isError,
    error: queryError,
    refetch,
  } = useAnalyticsOverview({
    range: dateRange,
    from: customFrom,
    to: customTo,
  });

  const scaledData = data ?? null;

  const loading = viewState === 'loading' || isLoading;
  const isAuthError =
    queryError instanceof NormalizedApiError &&
    (queryError.code === 'UNAUTHORIZED' || queryError.code === 'SESSION_EXPIRED');
  const error = viewState === 'error' || isError;
  const empty =
    viewState === 'empty' ||
    (!loading &&
      !error &&
      scaledData !== null &&
      scaledData.byCity.length === 0 &&
      (scaledData.conversionFunnel[0]?.count ?? 0) === 0);

  const exportCsv = (
    filename: string,
    headers: readonly string[],
    rows: ReadonlyArray<ReadonlyArray<string | number>>,
  ) => {
    exportRowsToCsv(filename, headers, rows);
    pushToast({ variant: 'success', title: `Downloaded ${filename}` });
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader
        title="Analytics"
        description="Discovery breakdown, website status split, and WhatsApp outreach conversion metrics."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Date range"
              className="inline-flex rounded-lg border border-border bg-surface p-0.5"
            >
              {(
                [
                  { value: '7d', label: '7D' },
                  { value: '30d', label: '30D' },
                  { value: '90d', label: '90D' },
                  { value: 'custom', label: 'Custom' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => setDateRange(preset.value)}
                  className={cn(
                    'rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors duration-fast',
                    dateRange === preset.value
                      ? 'bg-primary-soft text-primary font-semibold'
                      : 'text-text-muted hover:text-text',
                  )}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <Switch
              checked={comparePrevious}
              onChange={setComparePrevious}
              label="Compare previous"
            />
          </div>
        }
      />

      {dateRange === 'custom' && (
        <Card className="p-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 max-w-lg">
            <Input
              label="From date"
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
            />
            <Input
              label="To date"
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
            />
          </div>
        </Card>
      )}

      {error ? (
        <div className="space-y-4">
          {isAuthError && (
            <div className="flex justify-end">
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Lock className="h-3.5 w-3.5" />}
                onClick={() => setAuthOpen(true)}
              >
                Sign in
              </Button>
            </div>
          )}
          <ErrorState
            title={isAuthError ? 'Sign in to view analytics' : 'Could not load analytics'}
            message={
              isAuthError
                ? 'Authenticate with your workspace account to inspect live outreach analytics.'
                : 'Aggregate queries failed to respond. Retry in a moment.'
            }
            technicalDetail={
              queryError instanceof Error
                ? queryError.message
                : 'GET /api/analytics/overview failed'
            }
            onRetry={() => {
              setViewState('normal');
              if (isAuthError) setAuthOpen(true);
              else void refetch();
            }}
          />
          <AuthModal
            open={authOpen}
            onClose={() => setAuthOpen(false)}
            onAuthenticated={() => void refetch()}
          />
        </div>
      ) : empty ? (
        <EmptyState
          title="Not enough outreach data yet"
          description="Run your first discovery search and launch a campaign to populate performance charts."
          actionLabel="Find businesses"
          onAction={() => {
            setViewState('normal');
            void navigate('/discover');
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* 1. Businesses by City */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Businesses by city</CardTitle>
                <CardDescription>
                  Total discovered vs. businesses without an official website.
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                disabled={!scaledData || loading}
                onClick={() =>
                  scaledData &&
                  exportCsv(
                    'businesses-by-city.csv',
                    ['City', 'Total Discovered', 'Without Website'],
                    scaledData.byCity.map((c) => [c.city, c.total, c.withoutWebsite]),
                  )
                }
              >
                Export CSV
              </Button>
            </CardHeader>
            <CardContent>
              {loading ? (
                <Skeleton className="h-64 w-full" />
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={scaledData?.byCity ?? []}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke={palette.border}
                        vertical={false}
                      />
                      <XAxis dataKey="city" tick={{ fill: palette.textMuted, fontSize: 12 }} />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: palette.textMuted, fontSize: 12 }}
                      />
                      <RechartsTooltip
                        contentStyle={{
                          backgroundColor: palette.surface,
                          borderColor: palette.border,
                          borderRadius: '10px',
                          color: palette.text,
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar dataKey="total" name="Total" fill={palette.info} radius={[4, 4, 0, 0]} />
                      <Bar
                        dataKey="withoutWebsite"
                        name="No Website"
                        fill={palette.success}
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          {/* 2. Businesses by Category */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Businesses by category</CardTitle>
                <CardDescription>
                  High-opportunity categories with missing official websites.
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                disabled={!scaledData || loading}
                onClick={() =>
                  scaledData &&
                  exportCsv(
                    'businesses-by-category.csv',
                    ['Category', 'Total Discovered', 'Without Website'],
                    scaledData.byCategory.map((c) => [c.category, c.total, c.withoutWebsite]),
                  )
                }
              >
                Export CSV
              </Button>
            </CardHeader>
            <CardContent>
              {loading ? (
                <Skeleton className="h-64 w-full" />
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={scaledData?.byCategory ?? []}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke={palette.border}
                        vertical={false}
                      />
                      <XAxis dataKey="category" tick={{ fill: palette.textMuted, fontSize: 11 }} />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: palette.textMuted, fontSize: 12 }}
                      />
                      <RechartsTooltip
                        contentStyle={{
                          backgroundColor: palette.surface,
                          borderColor: palette.border,
                          borderRadius: '10px',
                          color: palette.text,
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar dataKey="total" name="Total" fill={palette.info} radius={[4, 4, 0, 0]} />
                      <Bar
                        dataKey="withoutWebsite"
                        name="No Website"
                        fill={palette.success}
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          {/* 3. Website Status Split (Donut) */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Website status split</CardTitle>
                <CardDescription>
                  Verification breakdown across all checked listings.
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                disabled={!scaledData || loading}
                onClick={() =>
                  scaledData &&
                  exportCsv(
                    'website-status-split.csv',
                    ['Status', 'Count'],
                    scaledData.websiteStatusSplit.map((w) => [
                      WEBSITE_STATUS_MAP[w.status].label,
                      w.count,
                    ]),
                  )
                }
              >
                Export CSV
              </Button>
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
                          data={scaledData?.websiteStatusSplit ?? []}
                          dataKey="count"
                          nameKey="status"
                          innerRadius={52}
                          outerRadius={82}
                          paddingAngle={2}
                        >
                          {(scaledData?.websiteStatusSplit ?? []).map((item) => (
                            <Cell
                              key={item.status}
                              fill={palette.getVar(WEBSITE_STATUS_MAP[item.status].chartCssVar)}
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
                  <ul className="space-y-2 text-xs">
                    {(scaledData?.websiteStatusSplit ?? []).map((item) => (
                      <li key={item.status} className="flex items-center justify-between gap-2">
                        <StatusPill kind="website" status={item.status} />
                        <span className="font-semibold text-text tabular-nums">{item.count}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>

          {/* 4. Campaign Performance (Grouped Bar) */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Campaign performance</CardTitle>
                <CardDescription>
                  Sent, delivered, replied, and interested counts per campaign.
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                disabled={!scaledData || loading}
                onClick={() =>
                  scaledData &&
                  exportCsv(
                    'campaign-performance.csv',
                    ['Campaign', 'Sent', 'Delivered', 'Replied', 'Interested'],
                    scaledData.campaignPerformance.map((p) => [
                      p.campaignName,
                      p.sent,
                      p.delivered,
                      p.replied,
                      p.interested,
                    ]),
                  )
                }
              >
                Export CSV
              </Button>
            </CardHeader>
            <CardContent>
              {loading ? (
                <Skeleton className="h-64 w-full" />
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={scaledData?.campaignPerformance ?? []}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke={palette.border}
                        vertical={false}
                      />
                      <XAxis
                        dataKey="campaignName"
                        tick={{ fill: palette.textMuted, fontSize: 11 }}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: palette.textMuted, fontSize: 12 }}
                      />
                      <RechartsTooltip
                        contentStyle={{
                          backgroundColor: palette.surface,
                          borderColor: palette.border,
                          borderRadius: '10px',
                          color: palette.text,
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar dataKey="sent" name="Sent" fill={palette.info} radius={[4, 4, 0, 0]} />
                      <Bar
                        dataKey="delivered"
                        name="Delivered"
                        fill={palette.success}
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="replied"
                        name="Replied"
                        fill={palette.primary}
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="interested"
                        name="Interested"
                        fill={palette.warning}
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          {/* 5. Delivery & Response Rate Over Time (Line) */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Delivery & response rate (%)</CardTitle>
                <CardDescription>
                  Weekly WhatsApp delivery reliability and prospect reply rate
                  {comparePrevious ? ' vs previous period.' : '.'}
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                disabled={!scaledData || loading}
                onClick={() =>
                  scaledData &&
                  exportCsv(
                    'delivery-response-rates.csv',
                    ['Date', 'Delivery Rate %', 'Response Rate %'],
                    scaledData.ratesOverTime.map((r) => [r.date, r.deliveryRate, r.responseRate]),
                  )
                }
              >
                Export CSV
              </Button>
            </CardHeader>
            <CardContent>
              {loading ? (
                <Skeleton className="h-64 w-full" />
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={scaledData?.ratesOverTime ?? []}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke={palette.border}
                        vertical={false}
                      />
                      <XAxis dataKey="date" tick={{ fill: palette.textMuted, fontSize: 12 }} />
                      <YAxis domain={[0, 100]} tick={{ fill: palette.textMuted, fontSize: 12 }} />
                      <RechartsTooltip
                        contentStyle={{
                          backgroundColor: palette.surface,
                          borderColor: palette.border,
                          borderRadius: '10px',
                          color: palette.text,
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Line
                        type="monotone"
                        dataKey="deliveryRate"
                        name="Delivery %"
                        stroke={palette.success}
                        strokeWidth={2.5}
                      />
                      <Line
                        type="monotone"
                        dataKey="responseRate"
                        name="Response %"
                        stroke={palette.primary}
                        strokeWidth={2.5}
                      />
                      {comparePrevious && (
                        <Line
                          type="monotone"
                          dataKey="prevResponseRate"
                          name="Prev Response %"
                          stroke={palette.textMuted}
                          strokeDasharray="4 4"
                          strokeWidth={1.75}
                        />
                      )}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          {/* 6. Funnel to Converted */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Funnel to converted</CardTitle>
                <CardDescription>
                  End-to-end conversion from discovery to signed website clients.
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                disabled={!scaledData || loading}
                onClick={() =>
                  scaledData &&
                  exportCsv(
                    'conversion-funnel.csv',
                    ['Stage', 'Count'],
                    scaledData.conversionFunnel.map((f) => [f.stage, f.count]),
                  )
                }
              >
                Export CSV
              </Button>
            </CardHeader>
            <CardContent>
              {loading ? (
                <Skeleton className="h-64 w-full" />
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      layout="vertical"
                      data={scaledData?.conversionFunnel ?? []}
                      margin={{ top: 4, right: 20, left: 16, bottom: 4 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke={palette.border}
                        horizontal={false}
                      />
                      <XAxis
                        type="number"
                        allowDecimals={false}
                        tick={{ fill: palette.textMuted, fontSize: 12 }}
                      />
                      <YAxis
                        type="category"
                        dataKey="stage"
                        width={85}
                        tick={{ fill: palette.textMuted, fontSize: 12 }}
                      />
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
                        radius={[0, 6, 6, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
