import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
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
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  BUSINESS_CATEGORIES,
  EligibilityEnum,
  EligibilityValues,
  LEAD_SELECT_ALL_LIMIT,
  LEAD_STATUS_TRANSITIONS,
  LeadStatusEnum,
  LeadStatusValues,
  WebsiteStatusEnum,
  WebsiteStatusValues,
} from '@lead-finder/shared';
import type { ConsentBasis, Eligibility, Lead, LeadStatus, WebsiteStatus } from '@lead-finder/shared';
import {
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Drawer,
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
import { DateFilter } from '@/components/shared/DateFilter';
import { PageHeader } from '@/components/shared/PageHeader';
import { NormalizedApiError } from '@/lib/apiClient';
import { cn } from '@/lib/cn';
import { DATE_PRESETS, dateFilterRange, parseDateFilter } from '@/lib/dateFilter';
import type { DateFilterValue } from '@/lib/dateFilter';
import { exportRowsToCsv, formatDate, formatRelativeTime } from '@/lib/formatters';
import { ELIGIBILITY_STATUS_MAP, WEBSITE_STATUS_MAP } from '@/lib/statusMap';
import { useAppUi } from '@/hooks/useAppUi';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import {
  createSavedListApi,
  fetchAllLeadsApi,
  fetchLeadIdsApi,
  useInvalidateLeads,
  useLeadFacetsQuery,
  useLeadMutations,
  useLeadsQuery,
  useSavedListsQuery,
} from './api/leadsApi';
import type { LeadFilters } from './api/leadsApi';
import { LeadDetailDrawer } from './components/LeadDetailDrawer';

const PAGE_SIZE = 10;
/** Message Studio generates at most this many drafts per batch. */
const STUDIO_BATCH_LIMIT = 25;

interface LeadPageFilters {
  q: string;
  listId: string;
  category: string;
  city: string;
  website: 'ALL' | WebsiteStatus;
  status: 'ALL' | LeadStatus;
  eligibility: 'ALL' | Eligibility;
  date: DateFilterValue;
  page: number;
}

type FilterParamKey =
  | 'q'
  | 'list'
  | 'category'
  | 'city'
  | 'website'
  | 'status'
  | 'eligibility'
  | 'date';

/** Filters live in the URL so they survive reloads, back/forward, and can be deep-linked. */
function parseFilters(params: URLSearchParams): LeadPageFilters {
  const website = WebsiteStatusEnum.safeParse(params.get('website'));
  const status = LeadStatusEnum.safeParse(params.get('status'));
  const eligibility = EligibilityEnum.safeParse(params.get('eligibility'));
  const page = Number(params.get('page'));
  return {
    q: params.get('q') ?? '',
    listId: params.get('list') ?? 'ALL',
    category: params.get('category') ?? 'ALL',
    city: params.get('city') ?? 'ALL',
    website: website.success ? website.data : 'ALL',
    status: status.success ? status.data : 'ALL',
    eligibility: eligibility.success ? eligibility.data : 'ALL',
    date: parseDateFilter(params.get('date')),
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}

export function MyLeadsPage() {
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const { viewState, setViewState } = useAppUi();
  const invalidateLeads = useInvalidateLeads();
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = useMemo(() => parseFilters(searchParams), [searchParams]);

  const updateParams = useCallback(
    (patch: Partial<Record<FilterParamKey | 'page', string | null>>) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [key, value] of Object.entries(patch)) {
            if (value === null || value === '' || value === 'ALL') next.delete(key);
            else next.set(key, value);
          }
          // Any filter change returns to the first page.
          if (!('page' in patch)) next.delete('page');
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  // Search input is local for instant typing; the URL / query updates after a short pause.
  const [searchInput, setSearchInput] = useState(filters.q);
  const debouncedSearch = useDebouncedValue(searchInput.trim(), 300);
  const lastPushedSearchRef = useRef(filters.q);
  useEffect(() => {
    if (debouncedSearch !== filters.q) {
      lastPushedSearchRef.current = debouncedSearch;
      updateParams({ q: debouncedSearch });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the debounced value
  }, [debouncedSearch]);
  useEffect(() => {
    // Sync external URL changes (global search, back button) into the input.
    if (filters.q !== lastPushedSearchRef.current) {
      lastPushedSearchRef.current = filters.q;
      setSearchInput(filters.q);
    }
  }, [filters.q]);

  const leadFilters: LeadFilters = useMemo(
    () => ({
      search: filters.q || undefined,
      category: filters.category,
      city: filters.city,
      websiteStatus: filters.website,
      leadStatus: filters.status,
      eligibility: filters.eligibility,
      listId: filters.listId,
      ...dateFilterRange(filters.date),
    }),
    [filters],
  );
  const filtersKey = JSON.stringify(leadFilters);

  const leadsQuery = useLeadsQuery({ ...leadFilters, page: filters.page, pageSize: PAGE_SIZE });
  const savedListsQuery = useSavedListsQuery();
  const facetsQuery = useLeadFacetsQuery();
  const mutations = useLeadMutations();

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [allMatchingSelected, setAllMatchingSelected] = useState(false);
  const [selectAllTruncated, setSelectAllTruncated] = useState(false);
  const [selectingAll, setSelectingAll] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [drawerLead, setDrawerLead] = useState<Lead | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [confirmRemoveIds, setConfirmRemoveIds] = useState<string[] | null>(null);
  const [confirmOptOutLead, setConfirmOptOutLead] = useState<Lead | null>(null);
  const [bulkStatusModalOpen, setBulkStatusModalOpen] = useState(false);
  const [bulkStatusTarget, setBulkStatusTarget] = useState<LeadStatus>('Selected');
  const [bulkListModalOpen, setBulkListModalOpen] = useState(false);
  const [bulkListTarget, setBulkListTarget] = useState('');
  const [newListModalOpen, setNewListModalOpen] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [newListDesc, setNewListDesc] = useState('');

  const leads = useMemo(() => leadsQuery.data?.items ?? [], [leadsQuery.data?.items]);
  const totalLeads = leadsQuery.data?.total ?? 0;
  const savedLists = savedListsQuery.data ?? [];

  // "All matching" no longer holds once the filter changes.
  useEffect(() => {
    setAllMatchingSelected(false);
    setSelectAllTruncated(false);
  }, [filtersKey]);

  // Keep the open drawer in sync with refetched data without closing it when the lead leaves the page.
  useEffect(() => {
    setDrawerLead((prev) => (prev ? (leads.find((l) => l.id === prev.id) ?? prev) : prev));
  }, [leads]);

  const cityOptions = useMemo(() => {
    const cities = new Set(facetsQuery.data?.cities ?? []);
    if (filters.city !== 'ALL') cities.add(filters.city);
    return Array.from(cities).sort((a, b) => a.localeCompare(b));
  }, [facetsQuery.data?.cities, filters.city]);

  const categoryOptions = useMemo(() => {
    const categories = new Set<string>(BUSINESS_CATEGORIES.map((c) => c.label));
    for (const c of facetsQuery.data?.categories ?? []) categories.add(c);
    return Array.from(categories);
  }, [facetsQuery.data?.categories]);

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

  const clearSelection = () => {
    setSelectedIds(new Set());
    setAllMatchingSelected(false);
    setSelectAllTruncated(false);
  };

  const updateLeadStatus = (leadId: string, nextStatus: LeadStatus) => {
    void mutations.updateStatus
      .mutateAsync({ leadId, payload: { leadStatus: nextStatus } })
      .then(() => {
        pushToast({ variant: 'success', title: `Status changed to ${nextStatus}` });
      })
      .catch((err: unknown) => handleApiError(err, 'Status change was not allowed'));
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
        clearSelection();
        setConfirmRemoveIds(null);
        if (drawerLead && idsToRemove.includes(drawerLead.id)) {
          setDrawerLead(null);
        }
        // If the current page is now empty, step back a page.
        if (filters.page > 1 && res.deletedCount >= leads.length) {
          updateParams({ page: String(filters.page - 1) });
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

  const handleSelectAllMatching = () => {
    setSelectingAll(true);
    void fetchLeadIdsApi(leadFilters)
      .then((res) => {
        setSelectedIds(new Set(res.ids));
        setAllMatchingSelected(true);
        setSelectAllTruncated(res.truncated);
        if (res.truncated) {
          pushToast({
            variant: 'info',
            title: `Selected the first ${res.ids.length} of ${res.total} leads`,
            description: `Bulk actions are limited to ${LEAD_SELECT_ALL_LIMIT} leads at a time.`,
          });
        }
      })
      .catch((err: unknown) => handleApiError(err, 'Could not select all matching leads'))
      .finally(() => setSelectingAll(false));
  };

  const handleExportCsv = () => {
    setExporting(true);
    void fetchAllLeadsApi(leadFilters)
      .then((allLeads) => {
        exportRowsToCsv(
          `leads-${new Date().toISOString().slice(0, 10)}.csv`,
          [
            'Business',
            'Category',
            'City',
            'Address',
            'Phone',
            'Website Status',
            'Eligibility',
            'Lead Status',
            'Found On',
            'Last Contacted',
          ],
          allLeads.map((l) => [
            l.name,
            l.category,
            l.city,
            l.address,
            l.phone ?? '',
            WEBSITE_STATUS_MAP[l.websiteStatus].label,
            ELIGIBILITY_STATUS_MAP[l.eligibility].label,
            l.leadStatus,
            formatDate(l.createdAt),
            l.lastContactedAt ?? 'Never',
          ]),
        );
        pushToast({
          variant: 'success',
          title: `Exported ${allLeads.length} lead${allLeads.length === 1 ? '' : 's'} to CSV`,
        });
      })
      .catch((err: unknown) => handleApiError(err, 'Export failed'))
      .finally(() => setExporting(false));
  };

  const handleGenerateMessages = () => {
    const ids = Array.from(selectedIds);
    const batch = ids.slice(0, STUDIO_BATCH_LIMIT);
    if (ids.length > STUDIO_BATCH_LIMIT) {
      pushToast({
        variant: 'info',
        title: `Generating for the first ${STUDIO_BATCH_LIMIT} leads`,
        description: `Message Studio drafts up to ${STUDIO_BATCH_LIMIT} at a time so you can review each one.`,
      });
    }
    void navigate(`/studio?leadIds=${encodeURIComponent(batch.join(','))}`);
  };

  const filterChips: ActiveFilterChip[] = [];
  if (filters.q) {
    filterChips.push({
      id: 'q',
      label: 'Search',
      value: `“${filters.q}”`,
      onRemove: () => {
        setSearchInput('');
        updateParams({ q: null });
      },
    });
  }
  if (filters.listId !== 'ALL') {
    const listName = savedLists.find((l) => l.id === filters.listId)?.name ?? 'Saved list';
    filterChips.push({
      id: 'list',
      label: 'List',
      value: listName,
      onRemove: () => updateParams({ list: null }),
    });
  }
  if (filters.category !== 'ALL') {
    filterChips.push({
      id: 'category',
      label: 'Category',
      value: filters.category,
      onRemove: () => updateParams({ category: null }),
    });
  }
  if (filters.city !== 'ALL') {
    filterChips.push({
      id: 'city',
      label: 'Location',
      value: filters.city,
      onRemove: () => updateParams({ city: null }),
    });
  }
  if (filters.website !== 'ALL') {
    filterChips.push({
      id: 'website',
      label: 'Website',
      value: WEBSITE_STATUS_MAP[filters.website].label,
      onRemove: () => updateParams({ website: null }),
    });
  }
  if (filters.status !== 'ALL') {
    filterChips.push({
      id: 'status',
      label: 'Status',
      value: filters.status,
      onRemove: () => updateParams({ status: null }),
    });
  }
  if (filters.eligibility !== 'ALL') {
    filterChips.push({
      id: 'eligibility',
      label: 'Eligibility',
      value: ELIGIBILITY_STATUS_MAP[filters.eligibility].label,
      onRemove: () => updateParams({ eligibility: null }),
    });
  }
  if (filters.date !== 'ALL') {
    filterChips.push({
      id: 'date',
      label: 'Found',
      value:
        DATE_PRESETS.find((p) => p.value === filters.date)?.label ??
        formatDate(`${filters.date}T00:00:00`),
      onRemove: () => updateParams({ date: null }),
    });
  }
  const hasActiveFilters = filterChips.length > 0;
  // Count of dropdown filters (search and list have their own controls).
  const dropdownFilterCount = filterChips.filter((c) => c.id !== 'q' && c.id !== 'list').length;

  const clearAllFilters = () => {
    setSearchInput('');
    setSearchParams(new URLSearchParams(), { replace: true });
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
        <div className="min-w-0">
          <p className="truncate font-medium text-text">{l.name}</p>
          <p className="text-xs text-text-muted">{l.category}</p>
        </div>
      ),
    },
    {
      id: 'delete',
      header: '',
      hideable: false,
      interactive: true,
      cell: (l) => (
        <button
          type="button"
          onClick={() => setConfirmRemoveIds([l.id])}
          title="Delete lead"
          aria-label={`Delete ${l.name}`}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-text-muted transition-colors duration-fast hover:bg-danger/10 hover:text-danger sm:h-8 sm:w-8"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      ),
    },
    {
      id: 'location',
      header: 'City',
      accessor: (l) => l.city,
      sortable: true,
      cell: (l) => <span className="text-sm text-text">{l.city}</span>,
    },
    {
      id: 'foundOn',
      header: 'Found on',
      accessor: (l) => l.createdAt,
      sortable: true,
      cell: (l) => (
        <span className="whitespace-nowrap text-xs text-text-muted">{formatDate(l.createdAt)}</span>
      ),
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
      interactive: true,
      cell: (l) => {
        // Only offer moves the workflow allows, so the server never has to reject them.
        const allowed = LEAD_STATUS_TRANSITIONS[l.leadStatus];
        return (
          <select
            aria-label={`Change lead status for ${l.name}`}
            value={l.leadStatus}
            disabled={allowed.length === 0}
            title={allowed.length === 0 ? 'Opted-out leads cannot change status' : undefined}
            onChange={(e) => {
              const parsed = LeadStatusEnum.safeParse(e.target.value);
              if (!parsed.success || parsed.data === l.leadStatus) return;
              if (parsed.data === 'Opted Out') setConfirmOptOutLead(l);
              else updateLeadStatus(l.id, parsed.data);
            }}
            className="min-h-[40px] max-w-[170px] rounded-lg border border-border bg-surface px-2 text-xs font-medium text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[34px]"
          >
            <option value={l.leadStatus}>{l.leadStatus}</option>
            {allowed.map((statusOption) => (
              <option key={statusOption} value={statusOption}>
                → {statusOption}
              </option>
            ))}
          </select>
        );
      },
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
      interactive: true,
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
              label: 'Open details',
              onSelect: () => setDrawerLead(l),
            },
            {
              id: 'generate',
              label: 'Draft message in Studio',
              icon: <Sparkles className="h-3.5 w-3.5" />,
              onSelect: () => void navigate(`/studio?leadId=${l.id}`),
            },
            {
              id: 'optout',
              label: 'Mark Opted Out',
              icon: <Ban className="h-3.5 w-3.5" />,
              danger: true,
              disabled: l.leadStatus === 'Opted Out',
              onSelect: () => setConfirmOptOutLead(l),
            },
          ]}
        />
      ),
    },
  ];

  // Only show skeletons on the very first load; later fetches keep the previous page visible.
  const loading = viewState === 'loading' || leadsQuery.isPending;
  const refreshing = leadsQuery.isFetching && !leadsQuery.isPending;
  const isAuthError =
    leadsQuery.error instanceof NormalizedApiError &&
    (leadsQuery.error.code === 'UNAUTHORIZED' || leadsQuery.error.code === 'SESSION_EXPIRED');
  const error = viewState === 'error' || (leadsQuery.isError && !leadsQuery.data);
  const empty = viewState === 'empty';

  const selectControl = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    options: Array<{ value: string; label: string }>,
  ) => (
    <Select
      aria-label={label}
      label={mobileFiltersOpen ? label : undefined}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      options={options}
    />
  );

  const filterControls = (
    <>
      {selectControl(
        'Category',
        filters.category,
        (v) => updateParams({ category: v }),
        [
          { value: 'ALL', label: 'All categories' },
          ...categoryOptions.map((c) => ({ value: c, label: c })),
        ],
      )}
      {selectControl(
        'Location',
        filters.city,
        (v) => updateParams({ city: v }),
        [{ value: 'ALL', label: 'All locations' }, ...cityOptions.map((c) => ({ value: c, label: c }))],
      )}
      {selectControl(
        'Website status',
        filters.website,
        (v) => updateParams({ website: v }),
        [
          { value: 'ALL', label: 'All websites' },
          ...WebsiteStatusValues.map((w) => ({ value: w, label: WEBSITE_STATUS_MAP[w].label })),
        ],
      )}
      {selectControl(
        'Eligibility',
        filters.eligibility,
        (v) => updateParams({ eligibility: v }),
        [
          { value: 'ALL', label: 'All eligibility' },
          ...EligibilityValues.map((el) => ({
            value: el,
            label: ELIGIBILITY_STATUS_MAP[el].label,
          })),
        ],
      )}
      {selectControl(
        'Lead status',
        filters.status,
        (v) => updateParams({ status: v }),
        [
          { value: 'ALL', label: 'All lead statuses' },
          ...LeadStatusValues.map((s) => ({ value: s, label: s })),
        ],
      )}
      <DateFilter
        label={mobileFiltersOpen ? 'Date found' : undefined}
        value={filters.date}
        onChange={(date) => updateParams({ date })}
      />
    </>
  );

  const listButtonClass = (active: boolean) =>
    cn(
      'flex min-h-[40px] items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm font-medium transition-colors duration-fast',
      active ? 'bg-primary-soft text-primary' : 'text-text hover:bg-surface-subtle',
    );

  const listChipClass = (active: boolean) =>
    cn(
      'shrink-0 rounded-full border px-3.5 py-2 text-xs font-medium',
      active
        ? 'border-primary bg-primary-soft text-primary'
        : 'border-border bg-surface text-text-muted',
    );

  const selectedCount = selectedIds.size;

  return (
    <div className={cn('space-y-6', selectedCount > 0 ? 'pb-40 md:pb-24' : 'pb-4')}>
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
              loading={exporting}
              disabled={totalLeads === 0 || loading || empty}
              disabledReason={totalLeads === 0 ? 'No leads match the current filters' : undefined}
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
              : 'There was a problem loading your saved leads. Check your connection and try again.'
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
          {/* Saved lists: vertical nav on desktop, horizontal chip strip on smaller screens */}
          <aside className="hidden lg:col-span-3 lg:block xl:col-span-2">
            <Card className="sticky top-20 space-y-2 p-3">
              <div className="flex items-center justify-between px-2.5 pt-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                  Saved Lists
                </p>
                <button
                  type="button"
                  aria-label="New saved list"
                  onClick={() => setNewListModalOpen(true)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-primary hover:bg-primary-soft"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <nav aria-label="Saved lead lists" className="flex flex-col gap-1">
                <button
                  type="button"
                  aria-current={filters.listId === 'ALL' ? 'true' : undefined}
                  onClick={() => updateParams({ list: null })}
                  className={listButtonClass(filters.listId === 'ALL')}
                >
                  <span>All leads</span>
                  {filters.listId === 'ALL' && !hasActiveFilters && leadsQuery.data && (
                    <span className="text-xs tabular-nums">{totalLeads}</span>
                  )}
                </button>
                {savedLists.map((list) => (
                  <button
                    key={list.id}
                    type="button"
                    aria-current={filters.listId === list.id ? 'true' : undefined}
                    onClick={() => updateParams({ list: list.id })}
                    className={listButtonClass(filters.listId === list.id)}
                  >
                    <span className="truncate">{list.name}</span>
                    <span className="text-xs tabular-nums">{list.leadCount}</span>
                  </button>
                ))}
              </nav>
            </Card>
          </aside>

          <div className="min-w-0 space-y-4 lg:col-span-9 xl:col-span-10">
            <nav
              aria-label="Saved lead lists"
              className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6 lg:hidden"
            >
              <button
                type="button"
                aria-current={filters.listId === 'ALL' ? 'true' : undefined}
                onClick={() => updateParams({ list: null })}
                className={listChipClass(filters.listId === 'ALL')}
              >
                All leads
              </button>
              {savedLists.map((list) => (
                <button
                  key={list.id}
                  type="button"
                  aria-current={filters.listId === list.id ? 'true' : undefined}
                  onClick={() => updateParams({ list: list.id })}
                  className={listChipClass(filters.listId === list.id)}
                >
                  {list.name} <span className="tabular-nums opacity-70">{list.leadCount}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => setNewListModalOpen(true)}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-dashed border-border-strong px-3.5 py-2 text-xs font-medium text-primary"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                New list
              </button>
            </nav>

            <Card className="space-y-3 p-4">
              <div className="flex gap-2">
                <div className="min-w-0 flex-1">
                  <Input
                    aria-label="Search leads"
                    type="search"
                    inputMode="search"
                    enterKeyHint="search"
                    placeholder="Search business, city, or phone..."
                    leftIcon={<Search className="h-4 w-4" />}
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                  />
                </div>
                <Button
                  variant="secondary"
                  className="sm:hidden"
                  leftIcon={<SlidersHorizontal className="h-4 w-4" />}
                  onClick={() => setMobileFiltersOpen(true)}
                  aria-label={`Filters${dropdownFilterCount ? ` (${dropdownFilterCount} active)` : ''}`}
                >
                  {dropdownFilterCount > 0 ? dropdownFilterCount : null}
                </Button>
              </div>

              <div className="hidden gap-3 sm:grid sm:grid-cols-3">
                {!mobileFiltersOpen && filterControls}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <FilterBar filters={filterChips} onClearAll={clearAllFilters} />
                <span className="ml-auto text-xs text-text-muted tabular-nums" aria-live="polite">
                  {leadsQuery.data
                    ? `${totalLeads} lead${totalLeads === 1 ? '' : 's'}${hasActiveFilters ? ' match' : ' total'}`
                    : '—'}
                </span>
              </div>
            </Card>

            {allMatchingSelected && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-status-indigo-border bg-primary-soft px-4 py-2 text-xs text-text">
                <span>
                  All <strong>{selectedCount}</strong> matching leads are selected
                  {selectAllTruncated && ` (limit ${LEAD_SELECT_ALL_LIMIT})`}.
                </span>
                <button
                  type="button"
                  onClick={clearSelection}
                  className="min-h-[36px] font-semibold text-primary hover:underline"
                >
                  Clear selection
                </button>
              </div>
            )}

            <DataTable
              rows={empty ? [] : leads}
              columns={columns}
              getRowId={(l) => l.id}
              getRowLabel={(l) => l.name}
              loading={loading}
              refreshing={refreshing}
              selectable
              selectedIds={selectedIds}
              onSelectionChange={(next) => {
                setSelectedIds(next);
                setAllMatchingSelected(false);
              }}
              totalMatchingCount={totalLeads}
              allMatchingSelected={allMatchingSelected || selectingAll}
              onSelectAllMatching={handleSelectAllMatching}
              onRowClick={(lead) => setDrawerLead(lead)}
              page={filters.page}
              pageSize={PAGE_SIZE}
              manualPagination
              totalItems={totalLeads}
              onPageChange={(p) => updateParams({ page: String(p) })}
              emptyState={
                hasActiveFilters ? (
                  <EmptyState
                    icon={<Search className="h-6 w-6" aria-hidden="true" />}
                    title="No leads match these filters"
                    description="Try removing a filter or searching for a different name, city, or phone."
                    actionLabel="Clear filters"
                    onAction={clearAllFilters}
                  />
                ) : (
                  <EmptyState
                    title="No leads saved yet"
                    description="Discover businesses without an official website, then save them here to review and contact."
                    actionLabel="Find businesses"
                    onAction={() => {
                      setViewState('normal');
                      void navigate('/discover');
                    }}
                  />
                )
              }
            />
          </div>
        </div>
      )}

      {selectedCount > 0 && (
        <div
          role="region"
          aria-label="Bulk actions"
          className="fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-40 mx-auto flex w-[calc(100%-1.5rem)] max-w-3xl flex-wrap items-center justify-between gap-2 rounded-xl border border-border-strong bg-surface px-3 py-2.5 shadow-popover animate-slide-up sm:px-4 sm:py-3 md:bottom-4"
        >
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-text tabular-nums">
              <strong className="text-primary">{selectedCount}</strong> selected
            </span>
            <button
              type="button"
              onClick={clearSelection}
              aria-label="Clear selection"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-text-muted hover:bg-surface-subtle hover:text-text"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Sparkles className="h-3.5 w-3.5" />}
              onClick={handleGenerateMessages}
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

      <Drawer
        open={mobileFiltersOpen}
        onClose={() => setMobileFiltersOpen(false)}
        title="Filter leads"
        mobileVariant="bottom"
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={clearAllFilters}>
              Clear all
            </Button>
            <Button variant="primary" className="flex-1" onClick={() => setMobileFiltersOpen(false)}>
              Show {totalLeads} lead{totalLeads === 1 ? '' : 's'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">{filterControls}</div>
      </Drawer>

      <LeadDetailDrawer
        lead={drawerLead}
        onClose={() => setDrawerLead(null)}
        onUpdateStatus={updateLeadStatus}
        onRecordConsent={recordConsent}
        onUpdateNotes={updateNotes}
        onDelete={(lead) => setConfirmRemoveIds([lead.id])}
        onGenerateMessage={(lead) => void navigate(`/studio?leadId=${lead.id}`)}
      />

      <ConfirmDialog
        open={Boolean(confirmRemoveIds)}
        onClose={() => setConfirmRemoveIds(null)}
        onConfirm={() => confirmRemoveIds && handleRemoveConfirmed(confirmRemoveIds)}
        loading={mutations.bulkDelete.isPending}
        title={`Delete ${confirmRemoveIds?.length ?? 0} lead${confirmRemoveIds?.length === 1 ? '' : 's'}?`}
        description="This permanently removes them with their history and messages. Searches and Auto will not bring them back. This cannot be undone."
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
        description={`${confirmOptOutLead?.name ?? 'This lead'} will be permanently blocked from future WhatsApp campaigns. This cannot be reversed.`}
        confirmLabel="Mark Opted Out"
      />

      <Modal
        open={bulkStatusModalOpen}
        onClose={() => setBulkStatusModalOpen(false)}
        title={`Change status for ${selectedCount} lead${selectedCount === 1 ? '' : 's'}`}
        description="Leads that cannot move to this status under the workflow rules are skipped and reported."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setBulkStatusModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant={bulkStatusTarget === 'Opted Out' ? 'danger' : 'primary'}
              loading={mutations.bulkUpdateStatus.isPending}
              onClick={() => {
                void mutations.bulkUpdateStatus
                  .mutateAsync({
                    leadIds: Array.from(selectedIds),
                    leadStatus: bulkStatusTarget,
                  })
                  .then((res) => {
                    setBulkStatusModalOpen(false);
                    clearSelection();
                    pushToast({
                      variant: res.updatedCount > 0 ? 'success' : 'info',
                      title: `Updated ${res.updatedCount} lead${res.updatedCount === 1 ? '' : 's'}`,
                      description:
                        res.skippedCount > 0
                          ? `${res.skippedCount} skipped: already in that status or the move is not allowed.`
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
        {bulkStatusTarget === 'Opted Out' && (
          <p className="mt-3 rounded-lg border border-status-rose-border bg-status-rose-bg px-3 py-2 text-xs text-status-rose-fg">
            Opted-out leads are permanently blocked from WhatsApp campaigns.
          </p>
        )}
      </Modal>

      <Modal
        open={bulkListModalOpen}
        onClose={() => setBulkListModalOpen(false)}
        title={`Add ${selectedCount} lead${selectedCount === 1 ? '' : 's'} to a saved list`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setBulkListModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!bulkListTarget}
              loading={mutations.bulkAddList.isPending}
              onClick={() => {
                void mutations.bulkAddList
                  .mutateAsync({ leadIds: Array.from(selectedIds), listId: bulkListTarget })
                  .then(() => {
                    setBulkListModalOpen(false);
                    clearSelection();
                    const target = bulkListTarget;
                    const listName = savedLists.find((l) => l.id === target)?.name;
                    pushToast({
                      variant: 'success',
                      title: listName ? `Added to “${listName}”` : 'Leads added to list',
                      actionLabel: 'View list',
                      onAction: () => updateParams({ list: target }),
                    });
                  })
                  .catch((err: unknown) => handleApiError(err, 'Could not add to list'));
              }}
            >
              Save
            </Button>
          </>
        }
      >
        {savedLists.length === 0 ? (
          <EmptyState
            className="py-6"
            icon={<FolderPlus className="h-6 w-6" aria-hidden="true" />}
            title="No saved lists yet"
            description="Create a list to group leads for a campaign."
            actionLabel="Create list"
            onAction={() => {
              setBulkListModalOpen(false);
              setNewListModalOpen(true);
            }}
          />
        ) : (
          <Select
            label="Saved list"
            value={bulkListTarget}
            placeholder="Select list"
            onChange={(e) => setBulkListTarget(e.target.value)}
            options={savedLists.map((l) => ({ value: l.id, label: `${l.name} (${l.leadCount})` }))}
          />
        )}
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
            <Button
              variant="primary"
              type="submit"
              form="new-list-form"
              disabled={newListName.trim().length < 2}
              disabledReason="List name needs at least 2 characters"
            >
              Create list
            </Button>
          </>
        }
      >
        <form
          id="new-list-form"
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            handleCreateList();
          }}
        >
          <Input
            label="List name"
            value={newListName}
            onChange={(e) => setNewListName(e.target.value)}
            placeholder="e.g. Surat Restaurants Priority"
            autoFocus
            maxLength={80}
          />
          <Input
            label="Description"
            value={newListDesc}
            onChange={(e) => setNewListDesc(e.target.value)}
            placeholder="Optional notes for this segment"
            maxLength={300}
          />
        </form>
      </Modal>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={() => void leadsQuery.refetch()}
      />
    </div>
  );
}
