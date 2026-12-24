import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Ban,
  CheckCheck,
  CheckCircle2,
  Clock,
  Pause,
  Play,
  Send,
  Star,
  Users,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CampaignRecipient } from '@lead-finder/shared';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  DataTable,
  EmptyState,
  ErrorState,
  Skeleton,
  StatCard,
  StatusPill,
  useToast,
} from '@/components/ui';
import type { DataTableColumn } from '@/components/ui';
import { PageHeader } from '@/components/shared/PageHeader';
import { formatRelativeTime } from '@/lib/formatters';
import { useAppUi } from '@/hooks/useAppUi';
import { useChartPalette } from '@/hooks/useChartPalette';
import { useCampaignDetail, useCampaignMutations } from './api/campaignsApi';

export function CampaignDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const { viewState, setViewState } = useAppUi();
  const palette = useChartPalette();
  const { data: campaign, isLoading, isError, error: queryError, refetch } = useCampaignDetail(id);
  const { transitionCampaign, dispatchCampaign } = useCampaignMutations();

  const [cancelOpen, setCancelOpen] = useState(false);

  const loading = viewState === 'loading' || isLoading;
  const error = viewState === 'error' || isError;

  if (error) {
    return (
      <ErrorState
        title="Could not load campaign details"
        message="Retry loading this campaign."
        technicalDetail={
          queryError instanceof Error ? queryError.message : 'GET /api/campaigns/:id failed'
        }
        onRetry={() => {
          setViewState('normal');
          void refetch();
        }}
      />
    );
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-72" />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (!campaign) {
    return (
      <EmptyState
        title="Campaign not found"
        description="This campaign may have been removed or the URL is invalid."
        actionLabel="Back to Campaigns"
        onAction={() => void navigate('/campaigns')}
      />
    );
  }

  const eligibleRecipients = campaign.recipients.filter((r) => r.eligibility === 'ELIGIBLE');
  const ineligibleRecipients = campaign.recipients.filter((r) => r.eligibility !== 'ELIGIBLE');

  const handleTransition = (action: 'pause' | 'resume' | 'cancel') => {
    void transitionCampaign
      .mutateAsync({ id: campaign.id, action })
      .then((updated) => {
        pushToast({ variant: 'info', title: `Campaign ${updated.status}` });
      })
      .catch((err: unknown) => {
        pushToast({
          variant: 'error',
          title: `Failed to ${action} campaign`,
          description: err instanceof Error ? err.message : 'Unexpected server error.',
        });
      });
  };

  const recipientColumns: Array<DataTableColumn<CampaignRecipient>> = [
    {
      id: 'business',
      header: 'Recipient',
      accessor: (r) => r.businessName,
      sortable: true,
      hideable: false,
      cell: (r) => (
        <div>
          <p className="font-medium text-text">{r.businessName}</p>
          <p className="text-xs text-text-muted">
            {r.city} • {r.phone ?? 'No phone'}
          </p>
        </div>
      ),
    },
    {
      id: 'eligibility',
      header: 'Eligibility',
      cell: (r) => <StatusPill kind="eligibility" status={r.eligibility} />,
    },
    {
      id: 'delivery',
      header: 'Delivery status',
      cell: (r) => <StatusPill kind="delivery" status={r.deliveryStatus} />,
    },
    {
      id: 'reason',
      header: 'Error / Note',
      cell: (r) =>
        r.errorReason ? (
          <span className="text-xs text-danger">{r.errorReason}</span>
        ) : (
          <span className="text-xs text-text-muted">
            {r.deliveredAt
              ? `Delivered ${formatRelativeTime(r.deliveredAt)}`
              : r.sentAt
                ? `Sent ${formatRelativeTime(r.sentAt)}`
                : 'Queued'}
          </span>
        ),
    },
  ];

  const kpiItems = [
    { label: 'Selected', value: campaign.counts.selected, icon: <Users className="h-4 w-4" /> },
    {
      label: 'Eligible',
      value: campaign.counts.eligible,
      icon: <CheckCircle2 className="h-4 w-4" />,
    },
    {
      label: 'Pending approval',
      value: campaign.counts.pendingApproval,
      icon: <Clock className="h-4 w-4" />,
    },
    { label: 'Scheduled', value: campaign.counts.scheduled, icon: <Clock className="h-4 w-4" /> },
    { label: 'Sent', value: campaign.counts.sent, icon: <Send className="h-4 w-4" /> },
    {
      label: 'Delivered',
      value: campaign.counts.delivered,
      icon: <CheckCheck className="h-4 w-4" />,
    },
    { label: 'Failed', value: campaign.counts.failed, icon: <AlertTriangle className="h-4 w-4" /> },
    { label: 'Replies', value: campaign.counts.replies, icon: <Send className="h-4 w-4" /> },
    { label: 'Interested', value: campaign.counts.interested, icon: <Star className="h-4 w-4" /> },
    { label: 'Opt-outs', value: campaign.counts.optOuts, icon: <Ban className="h-4 w-4" /> },
  ];

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader
        title={campaign.name}
        description={campaign.description}
        breadcrumbs={[{ label: 'Campaigns', to: '/campaigns' }, { label: campaign.name }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill kind="campaign" status={campaign.status} />
            {campaign.status === 'Running' && (
              <>
                <Button
                  variant="primary"
                  size="sm"
                  loading={dispatchCampaign.isPending}
                  leftIcon={<Send className="h-3.5 w-3.5" />}
                  onClick={() => {
                    void dispatchCampaign
                      .mutateAsync(campaign.id)
                      .then((res) =>
                        pushToast({
                          variant: 'info',
                          title: res.skippedReason
                            ? `Dispatch skipped: ${res.skippedReason}`
                            : `Dispatched ${res.sentCount} (${res.failedCount} failed)`,
                        }),
                      )
                      .catch((err: unknown) =>
                        pushToast({
                          variant: 'error',
                          title: 'Dispatch failed',
                          description: err instanceof Error ? err.message : 'Unexpected error',
                        }),
                      );
                  }}
                >
                  Dispatch batch
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Pause className="h-3.5 w-3.5" />}
                  onClick={() => handleTransition('pause')}
                >
                  Pause
                </Button>
              </>
            )}
            {campaign.status === 'Paused' && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Play className="h-3.5 w-3.5" />}
                onClick={() => handleTransition('resume')}
              >
                Resume
              </Button>
            )}
            {campaign.status !== 'Cancelled' && campaign.status !== 'Completed' && (
              <Button
                variant="danger"
                size="sm"
                leftIcon={<XCircle className="h-3.5 w-3.5" />}
                onClick={() => setCancelOpen(true)}
              >
                Cancel
              </Button>
            )}
          </div>
        }
      />

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {kpiItems.map((item) => (
          <StatCard key={item.label} label={item.label} value={item.value} icon={item.icon} />
        ))}
      </section>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Delivery over time</CardTitle>
            <CardDescription>
              Daily limit: {campaign.dailyLimit}/day • Window {campaign.sendingWindowStart}–
              {campaign.sendingWindowEnd} ({campaign.timezone})
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {campaign.deliveryOverTime.length === 0 ? (
            <p className="py-8 text-center text-sm text-text-muted">
              No messages dispatched yet. Delivery metrics will appear once the sending window
              opens.
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={campaign.deliveryOverTime}>
                  <CartesianGrid strokeDasharray="3 3" stroke={palette.border} vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: palette.textMuted, fontSize: 12 }} />
                  <YAxis tick={{ fill: palette.textMuted, fontSize: 12 }} />
                  <RechartsTooltip
                    contentStyle={{
                      backgroundColor: palette.surface,
                      borderColor: palette.border,
                      borderRadius: '10px',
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
                  <Bar dataKey="failed" name="Failed" fill={palette.danger} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {ineligibleRecipients.length > 0 && (
        <Card className="border-status-amber-border">
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-warning" aria-hidden="true" />
                Ineligible Leads Excluded ({ineligibleRecipients.length})
              </CardTitle>
              <CardDescription>
                Ineligible leads are never silently skipped — each exclusion is logged with its
                policy reason.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border text-sm">
              {ineligibleRecipients.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="font-medium text-text">{r.businessName}</p>
                    <p className="text-xs text-text-muted">{r.ineligibleReason ?? r.errorReason}</p>
                  </div>
                  <StatusPill kind="eligibility" status={r.eligibility} />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-3">
          <h2 className="text-base font-semibold text-text">
            Eligible Recipients ({eligibleRecipients.length})
          </h2>
          <DataTable
            rows={eligibleRecipients}
            columns={recipientColumns}
            getRowId={(r) => r.id}
            emptyState={
              <EmptyState
                title="No eligible recipients loaded"
                description="Eligible recipients for this campaign will appear here."
              />
            }
          />
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Activity Log</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {campaign.activityLog.map((act) => (
                <li key={act.id} className="rounded-lg border border-border bg-canvas p-3 text-xs">
                  <div className="flex items-center justify-between gap-2 font-medium text-text">
                    <span>{act.action}</span>
                    <span className="text-text-muted">{formatRelativeTime(act.timestamp)}</span>
                  </div>
                  <p className="mt-1 text-text-muted">{act.detail}</p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={() => {
          handleTransition('cancel');
          setCancelOpen(false);
        }}
        title="Cancel campaign?"
        description="Cancelling stops all pending deliveries permanently. Type the campaign name to confirm."
        confirmLabel="Cancel campaign"
        requireConfirmText={campaign.name}
      />
    </div>
  );
}
