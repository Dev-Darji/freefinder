import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Ban,
  Download,
  FolderPlus,
  Lock,
  MoreHorizontal,
  Phone,
  PhoneOff,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  BUSINESS_CATEGORIES,
  EligibilityEnum,
  EligibilityValues,
  LeadStatusEnum,
  LeadStatusValues,
  WebsiteStatusEnum,
  WebsiteStatusValues,
} from '@lead-finder/shared';
import type {
  ConsentBasis,
  Eligibility,
  Lead,
  LeadStatus,
  WebsiteStatus,
} from '@lead-finder/shared';
import {
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Dropdown,
  EmptyState,
  ErrorState,
  FilterBar,
  Input,
  Modal,
  Select,
  StatusPill,
  useToast,
} from '@/components/ui';
import type { ActiveFilterChip, DataTableColumn } from '@/components/ui';
import { AuthModal } from '@/features/auth/components/AuthModal';
import { PageHeader } from '@/components/shared/PageHeader';
import { NormalizedApiError } from '@/lib/apiClient';
import { cn } from '@/lib/cn';
import { exportRowsToCsv, formatRelativeTime } from '@/lib/formatters';
import { ELIGIBILITY_STATUS_MAP, WEBSITE_STATUS_MAP } from '@/lib/statusMap';
import { useAppUi } from '@/hooks/useAppUi';
import {
  createSavedListApi,
  useInvalidateLeads,
  useLeadMutations,
  useLeadsQuery,
  useSavedListsQuery,
} from './api/leadsApi';
import { LeadDetailDrawer } from './components/LeadDetailDrawer';

export function MyLeadsPage() {
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const { viewState, setViewState, globalSearchQuery } = useAppUi();
  const invalidateLeads = useInvalidateLeads();

  const [activeListId, setActiveListId] = useState<string>('ALL');
  const [searchText, setSearchText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [cityFilter, setCityFilter] = useState('ALL');
  const [websiteFilter, setWebsiteFilter] = useState<'ALL' | WebsiteStatus>('ALL');
  const [leadStatusFilter, setLeadStatusFilter] = useState<'ALL' | LeadStatus>('ALL');
  const [eligibilityFilter, setEligibilityFilter] = useState<'ALL' | Eligibility>('ALL');
  const [page, setPage] = useState(1);

  const leadsQuery = useLeadsQuery({
    search: searchText || undefined,
    category: categoryFilter,
    city: cityFilter,
    websiteStatus: websiteFilter,
    leadStatus: leadStatusFilter,
    eligibility: eligibilityFilter,
    listId: activeListId,
    page,
    pageSize: 10,
  });
  const savedListsQuery = useSavedListsQuery();
  const mutations = useLeadMutations();

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [allMatchingSelected, setAllMatchingSelected] = useState(false);
  const [drawerLeadId, setDrawerLeadId] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);

  const [confirmRemoveIds, setConfirmRemoveIds] = useState<string[] | null>(null);
  const [confirmOptOutLead, setConfirmOptOutLead] = useState<Lead | null>(null);
  const [bulkStatusModalOpen, setBulkStatusModalOpen] = useState(false);
  const [bulkStatusTarget, setBulkStatusTarget] = useState<LeadStatus>('Selected');
  const [bulkListModalOpen, setBulkListModalOpen] = useState(false);
  const [bulkListTarget, setBulkListTarget] = useState('');
  const [newListModalOpen, setNewListModalOpen] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [newListDesc, setNewListDesc] = useState('');

  useEffect(() => {
    if (globalSearchQuery) {
      setSearchText(globalSearchQuery);
    }
  }, [globalSearchQuery]);

  const leads = useMemo(() => leadsQuery.data?.items ?? [], [leadsQuery.data?.items]);
  const totalLeads = leadsQuery.data?.total ?? 0;
  const savedLists = savedListsQuery.data ?? [];

  const uniqueCities = useMemo(() => Array.from(new Set(leads.map((l) => l.city))).sort(), [leads]);

  const activeLead = useMemo(
    () => leads.find((l) => l.id === drawerLeadId) ?? null,
    [leads, drawerLeadId],
  );

  const handleApiError = (err: unknown, fallbackTitle: string) => {
    if (err instanceof NormalizedApiError && err.code === 'UNAUTHORIZED') {
      setAuthOpen(true);
    }
    pushToast({
      variant: 'error',
      title: fallbackTitle,
      description: err instanceof Error ? err.message : 'Unexpected server error.',
    });
  };

  const updateLeadStatus = (leadId: string, nextStatus: LeadStatus) => {
    void mutations.updateStatus
      .mutateAsync({ leadId, payload: { leadStatus: nextStatus } })
      .then(() => {
        pushToast({ variant: 'success', title: `Updated status to ${nextStatus}` });
      })
      .catch((err: unknown) => handleApiError(err, 'Status update rejected'));
  };

  const recordConsent = (leadId: string, basis: ConsentBasis, note: string) => {
    if (basis === 'none') return;
    void mutations.recordConsent
      .mutateAsync({ leadId, payload: { basis, note } })
      .catch((err: unknown) => handleApiError(err, 'Could not record consent'));
  };

  const updateNotes = (leadId: string, notes: string) => {
    void mutations.updateNotes
      .mutateAsync({ leadId, payload: { notes } })
      .catch((err: unknown) => handleApiError(err, 'Could not save notes'));
  };

  const handleRemoveConfirmed = (idsToRemove: readonly string[]) => {
    void mutations.bulkDelete
      .mutateAsync({ leadIds: [...idsToRemove] })
      .then((res) => {
        setSelectedIds(new Set());
        setAllMatchingSelected(false);
        setConfirmRemoveIds(null);
        if (drawerLeadId && idsToRemove.includes(drawerLeadId)) {
          setDrawerLeadId(null);
        }
        pushToast({
          variant: 'info',
          title: `Deleted ${res.deletedCount} lead${res.deletedCount === 1 ? '' : 's'}`,
        });
      })
      .catch((err: unknown) => handleApiError(err, 'Could not remove leads'));
  };

  const handleCreateList = () => {
    if (newListName.trim().length < 2) return;
    void createSavedListApi({ name: newListName.trim(), description: newListDesc.trim() })
      .then(() => {
        setNewListModalOpen(false);
        setNewListName('');
        setNewListDesc('');
        invalidateLeads();
        pushToast({ variant: 'success', title: 'Saved list created' });
      })
      .catch((err: unknown) => handleApiError(err, 'Could not create list'));
  };

  const handleExportCsv = () => {
    exportRowsToCsv(
      'leads-export.csv',
      [
        'Business',
        'Category',
        'City',
        'Phone',
        'Website Status',
        'Eligibility',
        'Lead Status',
        'Last Contacted',
      ],
      leads.map((l) => [
        l.name,
        l.category,
        l.city,
        l.phone ?? '',
        WEBSITE_STATUS_MAP[l.websiteStatus].label,
        ELIGIBILITY_STATUS_MAP[l.eligibility].label,
        l.leadStatus,
        l.lastContactedAt ?? 'Never',
      ]),
    );
    pushToast({
      variant: 'success',
      title: `Exported ${leads.length} leads to CSV`,
    });
  };

  const filterChips: ActiveFilterChip[] = [];
  if (activeListId !== 'ALL') {
    const listName = savedLists.find((l) => l.id === activeListId)?.name ?? activeListId;
    filterChips.push({
      id: 'list',
      label: 'List',
      value: listName,
      onRemove: () => setActiveListId('ALL'),
    });
  }
  if (categoryFilter !== 'ALL') {
    filterChips.push({
      id: 'category',
      label: 'Category',
      value: categoryFilter,
      onRemove: () => setCategoryFilter('ALL'),
    });
  }
  if (cityFilter !== 'ALL') {
    filterChips.push({
      id: 'city',
      label: 'City',
      value: cityFilter,
      onRemove: () => setCityFilter('ALL'),
    });
  }
  if (websiteFilter !== 'ALL') {
    filterChips.push({
      id: 'website',
      label: 'Website',
      value: WEBSITE_STATUS_MAP[websiteFilter].label,
      onRemove: () => setWebsiteFilter('ALL'),
    });
  }
  if (leadStatusFilter !== 'ALL') {
    filterChips.push({
      id: 'status',
      label: 'Status',
      value: leadStatusFilter,
      onRemove: () => setLeadStatusFilter('ALL'),
    });
  }
  if (eligibilityFilter !== 'ALL') {
    filterChips.push({
      id: 'eligibility',
      label: 'Eligibility',
      value: ELIGIBILITY_STATUS_MAP[eligibilityFilter].label,
      onRemove: () => setEligibilityFilter('ALL'),
    });
  }

  const clearAllFilters = () => {
    setActiveListId('ALL');
    setSearchText('');
    setCategoryFilter('ALL');
    setCityFilter('ALL');
    setWebsiteFilter('ALL');
    setLeadStatusFilter('ALL');
    setEligibilityFilter('ALL');
    setPage(1);
  };

  const columns: Array<DataTableColumn<Lead>> = [
    {
      id: 'business',
      header: 'Business',
      accessor: (l) => l.name,
      sortable: true,
      hideable: false,
      minWidthClass: 'min-w-[165px]',
      cell: (l) => (
        <div>
          <p className="font-medium text-text">{l.name}</p>
          <p className="text-xs text-text-muted">{l.category}</p>
        </div>
      ),
    },
    {
      id: 'location',
      header: 'Location',
      accessor: (l) => l.city,
      sortable: true,
      cell: (l) => <span className="text-sm text-text">{l.city}</span>,
    },
    {
      id: 'phone',
      header: 'Phone',
      cell: (l) =>
        l.phone ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-text tabular-nums whitespace-nowrap">
            <Phone className="h-3.5 w-3.5 text-success shrink-0" aria-hidden="true" />
            {l.phone}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs text-text-muted">
            <PhoneOff className="h-3.5 w-3.5" aria-hidden="true" />
            Missing
          </span>
        ),
    },
    {
      id: 'websiteStatus',
      header: 'Website status',
      accessor: (l) => l.websiteStatus,
      sortable: true,
      cell: (l) => <StatusPill kind="website" status={l.websiteStatus} />,
    },
    {
      id: 'eligibility',
      header: 'Eligibility',
      accessor: (l) => l.eligibility,
      sortable: true,
      cell: (l) => <StatusPill kind="eligibility" status={l.eligibility} />,
    },
    {
      id: 'leadStatus',
      header: 'Lead status',
      accessor: (l) => l.leadStatus,
      sortable: true,
      cell: (l) => (
        <div onClick={(e) => e.stopPropagation()}>
          <select
            aria-label={`Change lead status for ${l.name}`}
            value={l.leadStatus}
            disabled={l.leadStatus === 'Opted Out'}
            onChange={(e) => {
              const parsed = LeadStatusEnum.safeParse(e.target.value);
              if (parsed.success && parsed.data !== l.leadStatus) {
                updateLeadStatus(l.id, parsed.data);
              }
            }}
            className="min-h-[34px] max-w-[160px] rounded-lg border border-border bg-surface px-2 text-xs font-medium text-text focus:border-primary focus:outline-none disabled:opacity-60"
          >
            {LeadStatusValues.map((statusOption) => (
              <option key={statusOption} value={statusOption}>
                {statusOption}
              </option>
            ))}
          </select>
        </div>
      ),
    },
    {
      id: 'lastContacted',
      header: 'Last contacted',
      accessor: (l) => l.lastContactedAt ?? '',
      sortable: true,
      defaultHidden: true,
      cell: (l) => (
        <span className="text-xs text-text-muted">
          {l.lastContactedAt ? formatRelativeTime(l.lastContactedAt) : 'Never'}
        </span>
      ),
    },
    {
      id: 'actions',
      header: '',
      hideable: false,
      align: 'right',
      cell: (l) => (
        <Dropdown
          trigger={
            <button
              type="button"
              aria-label={`Actions for ${l.name}`}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-text-muted hover:bg-surface-subtle hover:text-text sm:h-8 sm:w-8"
            >
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            </button>
          }
          items={[
            {
              id: 'open',
              label: 'Open lead drawer',
              onSelect: () => setDrawerLeadId(l.id),
            },
            {
              id: 'generate',
              label: 'Draft message in Studio',
              icon: <Sparkles className="h-3.5 w-3.5" />,
              onSelect: () => navigate(`/studio?leadId=${l.id}`),
            },
            {
              id: 'optout',
              label: 'Mark Opted Out',
              icon: <Ban className="h-3.5 w-3.5" />,
              danger: true,
              disabled: l.leadStatus === 'Opted Out',
              onSelect: () => setConfirmOptOutLead(l),
            },
            {
              id: 'remove',
              label: 'Remove lead',
              icon: <Trash2 className="h-3.5 w-3.5" />,
              danger: true,
              onSelect: () => setConfirmRemoveIds([l.id]),
            },
          ]}
        />
      ),
    },
  ];

  const loading = viewState === 'loading' || leadsQuery.isLoading;
  const isAuthError =
    leadsQuery.error instanceof NormalizedApiError &&
    (leadsQuery.error.code === 'UNAUTHORIZED' || leadsQuery.error.code === 'SESSION_EXPIRED');
  const error = viewState === 'error' || leadsQuery.isError;
  const empty = viewState === 'empty';

  return (
    <div className="space-y-6 pb-20">
      <PageHeader
        title="My Leads"
        description="Manage saved businesses, verify outreach consent, track statuses, and organize lists."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isAuthError && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Lock className="h-3.5 w-3.5" />}
                onClick={() => setAuthOpen(true)}
              >
                Sign in
              </Button>
            )}
            <Button
              variant="secondary"
              leftIcon={<Download className="h-4 w-4" />}
              onClick={handleExportCsv}
              disabled={leads.length === 0 || loading || empty}
            >
              Export CSV
            </Button>
          </div>
        }
      />

      {error ? (
        <ErrorState
          title={isAuthError ? 'Sign in to access My Leads' : 'Could not load your leads'}
          message={
            isAuthError
              ? 'Authenticate with your workspace account to manage saved leads.'
              : 'There was a problem loading saved leads from MongoDB.'
          }
          technicalDetail={
            leadsQuery.error instanceof Error ? leadsQuery.error.message : 'GET /api/leads failed'
          }
          onRetry={() => {
            setViewState('normal');
            if (isAuthError) setAuthOpen(true);
            else void leadsQuery.refetch();
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <aside className="lg:col-span-3 xl:col-span-2">
            <Card className="p-3 space-y-2">
              <div className="flex items-center justify-between px-2.5 pt-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                  Saved Lists
                </p>
                <button
                  type="button"
                  aria-label="New saved list"
                  onClick={() => setNewListModalOpen(true)}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-primary hover:bg-primary-soft"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <nav aria-label="Saved lead lists" className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setActiveListId('ALL');
                    setPage(1);
                  }}
                  className={cn(
                    'flex min-h-[40px] w-full items-center justify-between rounded-lg px-2.5 py-2 text-sm font-medium transition-colors duration-fast',
                    activeListId === 'ALL'
                      ? 'bg-primary-soft text-primary'
                      : 'text-text hover:bg-surface-subtle',
                  )}
                >
                  <span>All leads</span>
                  <span className="text-xs tabular-nums">{totalLeads}</span>
                </button>
                {savedLists.map((list) => (
                  <button
                    key={list.id}
                    type="button"
                    onClick={() => {
                      setActiveListId(list.id);
                      setPage(1);
                    }}
                    className={cn(
                      'flex min-h-[40px] w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm font-medium transition-colors duration-fast',
                      activeListId === list.id
                        ? 'bg-primary-soft text-primary'
                        : 'text-text hover:bg-surface-subtle',
                    )}
                  >
                    <span className="truncate">{list.name}</span>
                    <span className="ml-2 text-xs tabular-nums">{list.leadCount}</span>
                  </button>
                ))}
              </nav>
            </Card>
          </aside>

          <div className="lg:col-span-9 xl:col-span-10 space-y-4">
            <Card className="p-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="sm:col-span-2 lg:col-span-1">
                  <Input
                    aria-label="Search leads"
                    inputMode="search"
                    placeholder="Search business, city, or phone..."
                    leftIcon={<Search className="h-4 w-4" />}
                    value={searchText}
                    onChange={(e) => {
                      setSearchText(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>
                <Select
                  aria-label="Filter by category"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  options={[
                    { value: 'ALL', label: 'All categories' },
                    ...BUSINESS_CATEGORIES.map((c) => ({ value: c.label, label: c.label })),
                  ]}
                />
                <Select
                  aria-label="Filter by city"
                  value={cityFilter}
                  onChange={(e) => setCityFilter(e.target.value)}
                  options={[
                    { value: 'ALL', label: 'All cities' },
                    ...uniqueCities.map((c) => ({ value: c, label: c })),
                  ]}
                />
                <Select
                  aria-label="Filter by website status"
                  value={websiteFilter}
                  onChange={(e) => {
                    if (e.target.value === 'ALL') {
                      setWebsiteFilter('ALL');
                      return;
                    }
                    const parsed = WebsiteStatusEnum.safeParse(e.target.value);
                    if (parsed.success) setWebsiteFilter(parsed.data);
                  }}
                  options={[
                    { value: 'ALL', label: 'All websites' },
                    ...WebsiteStatusValues.map((w) => ({
                      value: w,
                      label: WEBSITE_STATUS_MAP[w].label,
                    })),
                  ]}
                />
                <Select
                  aria-label="Filter by eligibility"
                  value={eligibilityFilter}
                  onChange={(e) => {
                    if (e.target.value === 'ALL') {
                      setEligibilityFilter('ALL');
                      return;
                    }
                    const parsed = EligibilityEnum.safeParse(e.target.value);
                    if (parsed.success) setEligibilityFilter(parsed.data);
                  }}
                  options={[
                    { value: 'ALL', label: 'All eligibility' },
                    ...EligibilityValues.map((el) => ({
                      value: el,
                      label: ELIGIBILITY_STATUS_MAP[el].label,
                    })),
                  ]}
                />
                <Select
                  aria-label="Filter by lead status"
                  value={leadStatusFilter}
                  onChange={(e) => {
                    if (e.target.value === 'ALL') {
                      setLeadStatusFilter('ALL');
                      return;
                    }
                    const parsed = LeadStatusEnum.safeParse(e.target.value);
                    if (parsed.success) setLeadStatusFilter(parsed.data);
                  }}
                  options={[
                    { value: 'ALL', label: 'All lead statuses' },
                    ...LeadStatusValues.map((s) => ({ value: s, label: s })),
                  ]}
                />
              </div>

              <div className="flex items-center justify-end">
                <span className="text-xs text-text-muted tabular-nums">
                  {totalLeads} lead{totalLeads === 1 ? '' : 's'} total
                </span>
              </div>

              <FilterBar filters={filterChips} onClearAll={clearAllFilters} />
            </Card>

            <DataTable
              rows={empty ? [] : leads}
              columns={columns}
              getRowId={(l) => l.id}
              loading={loading}
              selectable
              selectedIds={selectedIds}
              onSelectionChange={(next) => {
                setSelectedIds(next);
                setAllMatchingSelected(false);
              }}
              totalMatchingCount={totalLeads}
              allMatchingSelected={allMatchingSelected}
              onSelectAllMatching={() => {
                setSelectedIds(new Set(leads.map((l) => l.id)));
                setAllMatchingSelected(true);
              }}
              onRowClick={(lead) => setDrawerLeadId(lead.id)}
              page={page}
              pageSize={10}
              onPageChange={setPage}
              emptyState={
                <EmptyState
                  title="No leads saved yet"
                  description="Discover businesses without an official website or adjust your active filters."
                  actionLabel="Find businesses"
                  onAction={() => {
                    setViewState('normal');
                    navigate('/discover');
                  }}
                />
              }
            />
          </div>
        </div>
      )}

      {selectedIds.size > 0 && (
        <div className="fixed bottom-16 md:bottom-4 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 flex-wrap items-center justify-between gap-3 rounded-xl border border-border-strong bg-surface px-4 py-3 shadow-popover">
          <span className="text-sm font-medium text-text tabular-nums">
            <strong className="text-primary">{selectedIds.size}</strong> selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Sparkles className="h-3.5 w-3.5" />}
              onClick={() =>
                navigate(`/studio?leadIds=${encodeURIComponent(Array.from(selectedIds).join(','))}`)
              }
            >
              Generate messages
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<FolderPlus className="h-3.5 w-3.5" />}
              onClick={() => {
                setBulkListTarget(savedLists[0]?.id ?? '');
                setBulkListModalOpen(true);
              }}
            >
              Add to list
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setBulkStatusModalOpen(true)}>
              Change status
            </Button>
            <Button
              variant="danger"
              size="sm"
              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
              onClick={() => setConfirmRemoveIds(Array.from(selectedIds))}
            >
              Remove
            </Button>
          </div>
        </div>
      )}

      <LeadDetailDrawer
        lead={activeLead}
        onClose={() => setDrawerLeadId(null)}
        onUpdateStatus={updateLeadStatus}
        onRecordConsent={recordConsent}
        onUpdateNotes={updateNotes}
        onGenerateMessage={(lead) => navigate(`/studio?leadId=${lead.id}`)}
      />

      <ConfirmDialog
        open={Boolean(confirmRemoveIds)}
        onClose={() => setConfirmRemoveIds(null)}
        onConfirm={() => confirmRemoveIds && handleRemoveConfirmed(confirmRemoveIds)}
        title="Delete selected leads?"
        description={`This permanently removes ${confirmRemoveIds?.length ?? 0} lead(s) from MongoDB.`}
        confirmLabel="Delete"
      />

      <ConfirmDialog
        open={Boolean(confirmOptOutLead)}
        onClose={() => setConfirmOptOutLead(null)}
        onConfirm={() => {
          if (confirmOptOutLead) {
            updateLeadStatus(confirmOptOutLead.id, 'Opted Out');
            setConfirmOptOutLead(null);
          }
        }}
        title="Mark lead as Opted Out?"
        description={`${confirmOptOutLead?.name ?? 'This lead'} will be permanently blocked from future WhatsApp campaigns.`}
        confirmLabel="Mark Opted Out"
      />

      <Modal
        open={bulkStatusModalOpen}
        onClose={() => setBulkStatusModalOpen(false)}
        title="Change status for selected leads"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setBulkStatusModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={mutations.bulkUpdateStatus.isPending}
              onClick={() => {
                void mutations.bulkUpdateStatus
                  .mutateAsync({
                    leadIds: Array.from(selectedIds),
                    leadStatus: bulkStatusTarget,
                  })
                  .then((res) => {
                    setBulkStatusModalOpen(false);
                    setSelectedIds(new Set());
                    pushToast({
                      variant: 'success',
                      title: `Updated ${res.updatedCount} lead${res.updatedCount === 1 ? '' : 's'}`,
                      description:
                        res.skippedCount > 0
                          ? `${res.skippedCount} skipped due to workflow transition rules.`
                          : undefined,
                    });
                  })
                  .catch((err: unknown) => handleApiError(err, 'Bulk status update failed'));
              }}
            >
              Apply status
            </Button>
          </>
        }
      >
        <Select
          label="New status"
          value={bulkStatusTarget}
          onChange={(e) => {
            const parsed = LeadStatusEnum.safeParse(e.target.value);
            if (parsed.success) setBulkStatusTarget(parsed.data);
          }}
          options={LeadStatusValues.map((s) => ({ value: s, label: s }))}
        />
      </Modal>

      <Modal
        open={bulkListModalOpen}
        onClose={() => setBulkListModalOpen(false)}
        title="Add selected leads to saved list"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setBulkListModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!bulkListTarget}
              onClick={() => {
                void mutations.bulkAddList
                  .mutateAsync({ leadIds: Array.from(selectedIds), listId: bulkListTarget })
                  .then(() => {
                    setBulkListModalOpen(false);
                    setSelectedIds(new Set());
                    pushToast({ variant: 'success', title: 'Leads added to list' });
                  })
                  .catch((err: unknown) => handleApiError(err, 'Could not add to list'));
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <Select
          label="Saved list"
          value={bulkListTarget}
          placeholder={savedLists.length === 0 ? 'Create a list first' : 'Select list'}
          onChange={(e) => setBulkListTarget(e.target.value)}
          options={savedLists.map((l) => ({ value: l.id, label: l.name }))}
        />
      </Modal>

      <Modal
        open={newListModalOpen}
        onClose={() => setNewListModalOpen(false)}
        title="Create saved list"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setNewListModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleCreateList}>
              Create list
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="List name"
            value={newListName}
            onChange={(e) => setNewListName(e.target.value)}
            placeholder="e.g. Surat Restaurants Priority"
          />
          <Input
            label="Description"
            value={newListDesc}
            onChange={(e) => setNewListDesc(e.target.value)}
            placeholder="Optional notes for this segment"
          />
        </div>
      </Modal>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={() => void leadsQuery.refetch()}
      />
    </div>
  );
}
