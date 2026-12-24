import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { LayoutGrid, Lock, Pause, Play, Plus, Table as TableIcon, XCircle } from 'lucide-react';
import type { Campaign } from '@lead-finder/shared';
import {
  Button,
  Card,
  CardSkeleton,
  ConfirmDialog,
  DataTable,
  EmptyState,
  ErrorState,
  StatusPill,
  useToast,
} from '@/components/ui';
import type { DataTableColumn } from '@/components/ui';
import { AuthModal } from '@/features/auth/components/AuthModal';
import { PageHeader } from '@/components/shared/PageHeader';
import { NormalizedApiError } from '@/lib/apiClient';
import { cn } from '@/lib/cn';
import { formatRelativeTime } from '@/lib/formatters';
import { useAppUi } from '@/hooks/useAppUi';
import { useCampaignMutations, useCampaigns } from './api/campaignsApi';
import { CampaignWizardModal } from './components/CampaignWizardModal';

export function CampaignsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { pushToast } = useToast();
  const { viewState, setViewState } = useAppUi();
  const { data, isLoading, isError, error: queryError, refetch } = useCampaigns();
  const { transitionCampaign } = useCampaignMutations();

  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [wizardOpen, setWizardOpen] = useState(() => searchParams.get('create') === '1');
  const [cancelTarget, setCancelTarget] = useState<Campaign | null>(null);
  const [authOpen, setAuthOpen] = useState(false);

  const campaigns = data ?? [];

  useEffect(() => {
    if (searchParams.get('create') === '1') {
      setWizardOpen(true);
    }
  }, [searchParams]);

  const closeWizard = () => {
    setWizardOpen(false);
    if (searchParams.get('create')) {
      setSearchParams({});
    }
  };

  const handleAction = (id: string, action: 'pause' | 'resume' | 'cancel') => {
    void transitionCampaign
      .mutateAsync({ id, action })
      .then((updated) => {
        pushToast({ variant: 'success', title: `Campaign marked ${updated.status}` });
      })
      .catch((err: unknown) => {
        if (err instanceof NormalizedApiError && err.code === 'UNAUTHORIZED') {
          setAuthOpen(true);
        }
        pushToast({
          variant: 'error',
          title: `Could not ${action} campaign`,
          description: err instanceof Error ? err.message : 'Unexpected server error.',
        });
      });
  };

  const columns: Array<DataTableColumn<Campaign>> = [
    {
      id: 'name',
      header: 'Campaign',
      accessor: (c) => c.name,
      sortable: true,
      hideable: false,
      cell: (c) => (
        <Link to={`/campaigns/${c.id}`} className="font-medium text-text hover:text-primary">
          {c.name}
        </Link>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      accessor: (c) => c.status,
      sortable: true,
      cell: (c) => <StatusPill kind="campaign" status={c.status} />,
    },
    {
      id: 'progress',
      header: 'Sent / Eligible',
      cell: (c) => (
        <span className="text-xs text-text tabular-nums">
          {c.counts.sent} / {c.counts.eligible}
        </span>
      ),
    },
    {
      id: 'replies',
      header: 'Replies',
      accessor: (c) => c.counts.replies,
      sortable: true,
      cell: (c) => <span className="tabular-nums">{c.counts.replies}</span>,
    },
    {
      id: 'created',
      header: 'Created',
      accessor: (c) => c.createdAt,
      sortable: true,
      cell: (c) => (
        <span className="text-xs text-text-muted">{formatRelativeTime(c.createdAt)}</span>
      ),
    },
    {
      id: 'actions',
      header: 'Actions',
      hideable: false,
      align: 'right',
      cell: (c) => (
        <div className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <Link to={`/campaigns/${c.id}`}>
            <Button variant="secondary" size="sm">
              Open
            </Button>
          </Link>
          {c.status === 'Running' && (
            <Button variant="ghost" size="sm" onClick={() => handleAction(c.id, 'pause')}>
              Pause
            </Button>
          )}
          {c.status === 'Paused' && (
            <Button variant="ghost" size="sm" onClick={() => handleAction(c.id, 'resume')}>
              Resume
            </Button>
          )}
          {c.status !== 'Cancelled' && c.status !== 'Completed' && (
            <Button variant="ghost" size="sm" onClick={() => setCancelTarget(c)}>
              Cancel
            </Button>
          )}
        </div>
      ),
    },
  ];

  const loading = viewState === 'loading' || isLoading;
  const isAuthError =
    queryError instanceof NormalizedApiError &&
    (queryError.code === 'UNAUTHORIZED' || queryError.code === 'SESSION_EXPIRED');
  const error = viewState === 'error' || isError;
  const empty = viewState === 'empty';

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader
        title="Campaigns"
        description="Manage paced WhatsApp outreach campaigns with full consent verification."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            {isAuthError && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Lock className="h-3.5 w-3.5" />}
                onClick={() => setAuthOpen(true)}
              >
                Sign in
              </Button>
            )}
            <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
              <button
                type="button"
                aria-label="Cards view"
                onClick={() => setViewMode('cards')}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium',
                  viewMode === 'cards' ? 'bg-primary-soft text-primary' : 'text-text-muted',
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                Cards
              </button>
              <button
                type="button"
                aria-label="Table view"
                onClick={() => setViewMode('table')}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium',
                  viewMode === 'table' ? 'bg-primary-soft text-primary' : 'text-text-muted',
                )}
              >
                <TableIcon className="h-3.5 w-3.5" aria-hidden="true" />
                Table
              </button>
            </div>
            <Button
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => setWizardOpen(true)}
            >
              Create campaign
            </Button>
          </div>
        }
      />

      {error ? (
        <ErrorState
          title={isAuthError ? 'Sign in to view campaigns' : 'Could not load campaigns'}
          message={
            isAuthError
              ? 'Authenticate with your workspace credentials to manage campaigns.'
              : 'Failed to retrieve campaign records. Retry in a moment.'
          }
          technicalDetail={
            queryError instanceof Error ? queryError.message : 'GET /api/campaigns failed'
          }
          onRetry={() => {
            setViewState('normal');
            if (isAuthError) setAuthOpen(true);
            else void refetch();
          }}
        />
      ) : loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, idx) => (
            <CardSkeleton key={idx} />
          ))}
        </div>
      ) : empty || campaigns.length === 0 ? (
        <EmptyState
          title="No campaigns created yet"
          description="Create your first controlled outreach campaign using approved drafts and eligible leads."
          actionLabel="Create campaign"
          onAction={() => {
            setViewState('normal');
            setWizardOpen(true);
          }}
        />
      ) : viewMode === 'table' ? (
        <DataTable rows={campaigns} columns={columns} getRowId={(c) => c.id} />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {campaigns.map((cmp) => {
            const pct = cmp.counts.eligible
              ? Math.min(100, Math.round((cmp.counts.sent / cmp.counts.eligible) * 100))
              : 0;
            return (
              <Card key={cmp.id} className="flex flex-col justify-between p-5">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        to={`/campaigns/${cmp.id}`}
                        className="block truncate text-base font-semibold text-text hover:text-primary"
                      >
                        {cmp.name}
                      </Link>
                      <p className="mt-0.5 text-xs text-text-muted">{cmp.description}</p>
                    </div>
                    <StatusPill kind="campaign" status={cmp.status} />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs text-text-muted tabular-nums">
                      <span>
                        Sent {cmp.counts.sent} of {cmp.counts.eligible} eligible
                      </span>
                      <span>{pct}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
                      <div
                        className="h-full rounded-full bg-primary transition-all duration-normal"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2 rounded-lg border border-border bg-canvas p-2.5 text-center text-xs tabular-nums">
                    <div>
                      <p className="text-text-muted">Delivered</p>
                      <p className="font-semibold text-text">{cmp.counts.delivered}</p>
                    </div>
                    <div>
                      <p className="text-text-muted">Replies</p>
                      <p className="font-semibold text-text">{cmp.counts.replies}</p>
                    </div>
                    <div>
                      <p className="text-text-muted">Interested</p>
                      <p className="font-semibold text-success">{cmp.counts.interested}</p>
                    </div>
                    <div>
                      <p className="text-text-muted">Excluded</p>
                      <p className="font-semibold text-warning">{cmp.counts.ineligible}</p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <span className="text-xs text-text-muted">
                    Created {formatRelativeTime(cmp.createdAt)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {cmp.status === 'Running' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<Pause className="h-3.5 w-3.5" />}
                        onClick={() => handleAction(cmp.id, 'pause')}
                      >
                        Pause
                      </Button>
                    )}
                    {cmp.status === 'Paused' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<Play className="h-3.5 w-3.5" />}
                        onClick={() => handleAction(cmp.id, 'resume')}
                      >
                        Resume
                      </Button>
                    )}
                    {cmp.status !== 'Cancelled' && cmp.status !== 'Completed' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        leftIcon={<XCircle className="h-3.5 w-3.5 text-danger" />}
                        onClick={() => setCancelTarget(cmp)}
                      >
                        Cancel
                      </Button>
                    )}
                    <Link to={`/campaigns/${cmp.id}`}>
                      <Button variant="primary" size="sm">
                        Open
                      </Button>
                    </Link>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <CampaignWizardModal open={wizardOpen} onClose={closeWizard} />

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={() => {
          if (cancelTarget) {
            handleAction(cancelTarget.id, 'cancel');
            setCancelTarget(null);
          }
        }}
        title="Cancel campaign?"
        description="Cancelling stops any scheduled deliveries immediately. Type the exact campaign name below to confirm."
        confirmLabel="Cancel campaign"
        requireConfirmText={cancelTarget?.name}
      />

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={() => void refetch()}
      />
    </div>
  );
}
