import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  CheckSquare,
  LayoutGrid,
  ListChecks,
  Lock,
  MapPin,
  Phone,
  PhoneOff,
  Search,
  SlidersHorizontal,
  Star,
  Table as TableIcon,
  Trash2,
  X,
} from 'lucide-react';
import { BUSINESS_CATEGORIES } from '@lead-finder/shared';
import type { BusinessDiscoveryItem, DiscoverySearchResponse, WebsiteStatus } from '@lead-finder/shared';
import {
  Badge,
  Button,
  RefreshButton,
  CardSkeleton,
  Checkbox,
  DataTable,
  Drawer,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Select,
  Slider,
  StatusPill,
  useToast,
} from '@/components/ui';
import type { DataTableColumn } from '@/components/ui';
import { AuthModal } from '@/features/auth/components/AuthModal';
import { CategoryIcon } from '@/components/shared/CategoryIcon';
import { DiscoveryResultCard } from './components/DiscoveryResultCard';
import { SearchScanningPanel } from './components/SearchScanningPanel';
import { PageHeader } from '@/components/shared/PageHeader';
import { NormalizedApiError } from '@/lib/apiClient';
import { SUGGESTED_CITIES } from '@/lib/cities';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/formatters';
import { useAppUi } from '@/hooks/useAppUi';
import { useSavedListsQuery } from '@/features/leads/api/leadsApi';
import { platform } from '@/platform';
import {
  fetchSearchPageApi,
  rejectBusinessesApi,
  undoRejectApi,
  useDiscoveryQuota,
  useDiscoverySearchMutation,
  useSaveDiscoveredLeadsMutation,
  useVerifyWebsiteMutation,
} from './api/discoveryApi';

type WebsiteFilterValue = 'ALL' | WebsiteStatus;
type MaxResultsValue = 10 | 25 | 50 | 100;

const PAGE_SIZE = 12;

const WEBSITE_FILTER_LABELS: Record<WebsiteFilterValue, string> = {
  ALL: 'Any website status',
  NO_WEBSITE_DETECTED: 'No website',
  WEBSITE_AVAILABLE: 'Has website',
  POSSIBLY_BROKEN: 'Broken website',
  INCONCLUSIVE: 'Not sure',
};

/** Last search, kept in the query cache so results survive navigating away and back (cleared on sign-out). */
const SESSION_KEY = ['discovery-session'] as const;
interface DiscoverySession {
  city: string;
  category: string;
  radiusKm: number;
  websiteFilter: WebsiteFilterValue;
  maxResults: MaxResultsValue;
  searchId: string | null;
  items: BusinessDiscoveryItem[];
  totalFound: number;
  currentPage: number;
  hasMore: boolean;
  deduplicatedCount: number;
  savedPlaceIds: string[];
}

export function FindBusinessesPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const { viewState, setViewState } = useAppUi();
  const queryClient = useQueryClient();
  // Restore the previous session unless the URL asks for a specific search ("Run again").
  const [session] = useState<DiscoverySession | undefined>(() =>
    searchParams.has('city') ? undefined : queryClient.getQueryData<DiscoverySession>(SESSION_KEY),
  );
  const cityListboxId = useId();

  const quotaQuery = useDiscoveryQuota();
  const savedListsQuery = useSavedListsQuery();
  const savedLists = savedListsQuery.data ?? [];
  const searchMutation = useDiscoverySearchMutation();
  const saveLeadsMutation = useSaveDiscoveredLeadsMutation();
  const verifyMutation = useVerifyWebsiteMutation();

  const [city, setCity] = useState(() => searchParams.get('city') ?? session?.city ?? 'Surat');
  const [citySuggestionsOpen, setCitySuggestionsOpen] = useState(false);
  const [activeCityIdx, setActiveCityIdx] = useState(-1);
  const [category, setCategory] = useState<string>(
    () => searchParams.get('category') ?? session?.category ?? 'Restaurants',
  );
  const [radiusKm, setRadiusKm] = useState<number>(() => {
    const r = Number(searchParams.get('radius'));
    if (Number.isFinite(r) && r >= 1 && r <= 25) return r;
    return session?.radiusKm ?? 10;
  });
  const [websiteFilter, setWebsiteFilter] = useState<WebsiteFilterValue>(
    session?.websiteFilter ?? 'ALL',
  );
  const [maxResults, setMaxResults] = useState<MaxResultsValue>(session?.maxResults ?? 25);

  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [searchId, setSearchId] = useState<string | null>(session?.searchId ?? null);
  const [items, setItems] = useState<BusinessDiscoveryItem[]>(session?.items ?? []);
  const [totalFound, setTotalFound] = useState(session?.totalFound ?? 0);
  const [currentPage, setCurrentPage] = useState(session?.currentPage ?? 1);
  const [hasMore, setHasMore] = useState(session?.hasMore ?? false);
  const [deduplicatedCount, setDeduplicatedCount] = useState(session?.deduplicatedCount ?? 0);
  const [hasSearched, setHasSearched] = useState(Boolean(session?.searchId));
  const [loadingMore, setLoadingMore] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [apiError, setApiError] = useState<{
    code: string;
    message: string;
    details?: string;
  } | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [savedPlaceIds, setSavedPlaceIds] = useState<Set<string>>(
    () => new Set(session?.savedPlaceIds ?? []),
  );
  const [evidenceItem, setEvidenceItem] = useState<BusinessDiscoveryItem | null>(null);
  const [addToListModalOpen, setAddToListModalOpen] = useState(false);
  const [targetListId, setTargetListId] = useState('');

  const searchAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      searchAbortRef.current?.abort();
    };
  }, []);

  // Persist the latest results so returning to this page does not lose them.
  useEffect(() => {
    if (!searchId) return;
    queryClient.setQueryData<DiscoverySession>(SESSION_KEY, {
      city,
      category,
      radiusKm,
      websiteFilter,
      maxResults,
      searchId,
      items,
      totalFound,
      currentPage,
      hasMore,
      deduplicatedCount,
      savedPlaceIds: Array.from(savedPlaceIds),
    });
    // Filters are saved alongside results, but only a new result set should trigger a save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryClient, searchId, items, totalFound, currentPage, hasMore, deduplicatedCount, savedPlaceIds]);

  const runSearch = async () => {
    // One search at a time: ignore repeat submits (Enter, double click) while one is running.
    if (searchAbortRef.current !== null) return;
    if (!city.trim()) {
      pushToast({ variant: 'error', title: 'Please enter or select a city' });
      return;
    }

    setMobileFiltersOpen(false);
    setCitySuggestionsOpen(false);
    setApiError(null);
    setSelectedIds(new Set());

    const controller = new AbortController();
    searchAbortRef.current = controller;

    try {
      const response: DiscoverySearchResponse = await searchMutation.mutateAsync({
        request: {
          city: city.trim(),
          category,
          radiusKm,
          websiteStatus: websiteFilter,
          maxResults,
          page: 1,
          pageSize: PAGE_SIZE,
        },
        signal: controller.signal,
      });

      setSearchId(response.searchId);
      setItems(response.items);
      setTotalFound(response.totalFound);
      setCurrentPage(response.page);
      setHasMore(response.hasMore);
      setDeduplicatedCount(response.deduplicatedCount);
      setHasSearched(true);

      pushToast({
        variant: 'success',
        title: `Found ${response.totalFound} businesses in ${city.trim()}`,
        description:
          response.deduplicatedCount > 0
            ? `${response.deduplicatedCount} duplicate(s) removed automatically.`
            : undefined,
      });
    } catch (err) {
      if (controller.signal.aborted) {
        pushToast({ variant: 'info', title: 'Search cancelled' });
        return;
      }
      if (err instanceof NormalizedApiError) {
        if (err.code === 'UNAUTHORIZED' || err.code === 'SESSION_EXPIRED') {
          setAuthModalOpen(true);
        }
        setApiError({
          code: err.code,
          message: err.message,
          details: err.details,
        });
      } else {
        setApiError({
          code: 'NETWORK_ERROR',
          message: 'Could not reach the discovery service. Check your connection and try again.',
          details: err instanceof Error ? err.message : undefined,
        });
      }
    } finally {
      if (searchAbortRef.current === controller) searchAbortRef.current = null;
    }
  };

  const cancelSearch = () => {
    searchAbortRef.current?.abort();
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runSearch();
  };

  const handleLoadMore = async () => {
    if (!searchId || !hasMore || loadingMore) return;
    setLoadingMore(true);
    try {
      const nextPage = currentPage + 1;
      const response = await fetchSearchPageApi(searchId, nextPage, PAGE_SIZE);
      setItems((prev) => [...prev, ...response.items]);
      setCurrentPage(response.page);
      setHasMore(response.hasMore);
    } catch (err) {
      const msg = err instanceof NormalizedApiError ? err.message : 'Unable to load the next page.';
      pushToast({ variant: 'error', title: 'Pagination error', description: msg });
    } finally {
      setLoadingMore(false);
    }
  };

  const estimatedRequests = Math.max(1, Math.ceil(maxResults / 20));

  const citySuggestions = useMemo(() => {
    const query = city.trim().toLowerCase();
    if (!query) return SUGGESTED_CITIES;
    return SUGGESTED_CITIES.filter((c) => c.toLowerCase().includes(query));
  }, [city]);

  const enrichedResults = useMemo(
    () =>
      items.map((item) => ({
        ...item,
        alreadyInLeads: item.alreadyInLeads || savedPlaceIds.has(item.placeId),
      })),
    [items, savedPlaceIds],
  );

  const resultCounts = useMemo(
    () => ({
      noWebsite: enrichedResults.filter((item) => item.websiteStatus === 'NO_WEBSITE_DETECTED')
        .length,
      withPhone: enrichedResults.filter((item) => Boolean(item.phone)).length,
    }),
    [enrichedResults],
  );

  const selectableResults = enrichedResults.filter((item) => !item.alreadyInLeads);
  const allSelectableSelected =
    selectableResults.length > 0 && selectableResults.every((item) => selectedIds.has(item.id));

  const toggleSelectAllNew = () => {
    setSelectedIds(
      allSelectableSelected ? new Set() : new Set(selectableResults.map((item) => item.id)),
    );
  };

  const chooseCity = (value: string) => {
    setCity(value);
    setCitySuggestionsOpen(false);
    setActiveCityIdx(-1);
  };

  const handleCityKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setCitySuggestionsOpen(true);
      setActiveCityIdx((prev) => Math.min(prev + 1, citySuggestions.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveCityIdx((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter' && citySuggestionsOpen && activeCityIdx >= 0) {
      const picked = citySuggestions[activeCityIdx];
      if (picked) {
        // Pick the highlighted city instead of submitting the search.
        e.preventDefault();
        chooseCity(picked);
      }
    } else if (e.key === 'Escape' && citySuggestionsOpen) {
      e.preventDefault();
      e.stopPropagation();
      setCitySuggestionsOpen(false);
    }
  };

  const toggleSelect = (item: BusinessDiscoveryItem, checked: boolean) => {
    if (item.alreadyInLeads) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(item.id);
      else next.delete(item.id);
      return next;
    });
  };

  const handleAddSelectedToLeads = async (listId?: string, listName?: string) => {
    const selectedItems = enrichedResults.filter((item) => selectedIds.has(item.id));
    if (selectedItems.length === 0) return;

    try {
      const res = await saveLeadsMutation.mutateAsync({
        items: selectedItems,
        listId,
      });

      setSavedPlaceIds((prev) => {
        const next = new Set(prev);
        selectedItems.forEach((item) => next.add(item.placeId));
        return next;
      });
      setSelectedIds(new Set());
      setAddToListModalOpen(false);

      pushToast({
        variant: 'success',
        title: `Saved ${res.savedCount} lead${res.savedCount === 1 ? '' : 's'} to My Leads`,
        description: [
          res.skippedDuplicates > 0 ? `${res.skippedDuplicates} duplicate(s) skipped.` : '',
          listName ? `List: "${listName}".` : '',
        ]
          .filter(Boolean)
          .join(' '),
        actionLabel: 'Open My Leads',
        onAction: () => void navigate(listId ? `/leads?list=${encodeURIComponent(listId)}` : '/leads'),
      });
    } catch (err) {
      if (err instanceof NormalizedApiError && err.code === 'UNAUTHORIZED') setAuthModalOpen(true);
      pushToast({
        variant: 'error',
        title: 'Could not save leads',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    }
  };

  const handleReject = async (targets: readonly BusinessDiscoveryItem[]) => {
    if (targets.length === 0 || rejecting) return;
    const placeIds = targets.map((t) => t.placeId);
    const fail = (err: unknown, title: string) => {
      if (err instanceof NormalizedApiError && err.code === 'UNAUTHORIZED') setAuthModalOpen(true);
      pushToast({
        variant: 'error',
        title,
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    };
    setRejecting(true);
    try {
      await rejectBusinessesApi([...targets]);
      setItems((prev) => prev.filter((row) => !placeIds.includes(row.placeId)));
      setTotalFound((prev) => Math.max(0, prev - targets.length));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        targets.forEach((t) => next.delete(t.id));
        return next;
      });
      pushToast({
        variant: 'info',
        title:
          targets.length === 1
            ? `Removed ${targets[0]?.name ?? 'business'}`
            : `Removed ${targets.length} businesses`,
        description: 'It will not come up in searches or Auto again.',
        actionLabel: 'Undo',
        onAction: () => {
          void undoRejectApi(placeIds)
            .then(() => {
              setItems((prev) => [...targets, ...prev]);
              setTotalFound((prev) => prev + targets.length);
            })
            .catch((err: unknown) => fail(err, 'Could not undo'));
        },
      });
    } catch (err) {
      fail(err, 'Could not remove');
    } finally {
      setRejecting(false);
    }
  };

  const loading = viewState === 'loading' || searchMutation.isPending;
  const error = viewState === 'error' || apiError !== null;
  const empty = viewState === 'empty';

  const tableColumns: Array<DataTableColumn<BusinessDiscoveryItem>> = [
    {
      id: 'select',
      header: 'Save',
      hideable: false,
      cell: (item) =>
        item.alreadyInLeads ? (
          <Badge tone="indigo">In your leads</Badge>
        ) : (
          <Checkbox
            checked={selectedIds.has(item.id)}
            onChange={(checked) => toggleSelect(item, checked)}
            ariaLabel={`Save ${item.name} to leads`}
          />
        ),
    },
    {
      id: 'business',
      header: 'Business',
      accessor: (r) => r.name,
      sortable: true,
      cell: (r) => (
        <div>
          <p className="font-medium text-text">{r.name}</p>
          <p className="text-xs text-text-muted">{r.category}</p>
        </div>
      ),
    },
    {
      id: 'location',
      header: 'Address',
      cell: (r) => (
        <div className="max-w-xs">
          <p className="truncate text-xs text-text">{r.address}</p>
          <p className="text-xs text-text-muted">{r.city}</p>
        </div>
      ),
    },
    {
      id: 'phone',
      header: 'Phone',
      cell: (r) =>
        r.phone ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-text tabular-nums whitespace-nowrap">
            <Phone className="h-3.5 w-3.5 text-success shrink-0" aria-hidden="true" />
            {r.phone}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs text-text-muted">
            <PhoneOff className="h-3.5 w-3.5" aria-hidden="true" />
            Missing
          </span>
        ),
    },
    {
      id: 'rating',
      header: 'Rating',
      accessor: (r) => r.rating ?? 0,
      sortable: true,
      cell: (r) =>
        r.rating !== null ? (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-text tabular-nums">
            <Star className="h-3.5 w-3.5 text-warning fill-warning" aria-hidden="true" />
            {r.rating.toFixed(1)}
          </span>
        ) : (
          '—'
        ),
    },
    {
      id: 'websiteStatus',
      header: 'Website status',
      cell: (r) => (
        <div className="flex items-center gap-2">
          <StatusPill kind="website" status={r.websiteStatus} />
          <button
            type="button"
            onClick={() => setEvidenceItem(r)}
            className="text-xs font-medium text-primary hover:underline"
          >
            Evidence
          </button>
        </div>
      ),
    },
    {
      id: 'remove',
      header: '',
      hideable: false,
      align: 'right',
      interactive: true,
      cell: (r) =>
        r.alreadyInLeads ? null : (
          <button
            type="button"
            onClick={() => void handleReject([r])}
            title="Remove this business"
            aria-label={`Remove ${r.name}`}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-text-muted transition-colors duration-fast hover:bg-danger/10 hover:text-danger"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        ),
    },
  ];

  const showCitySuggestions = citySuggestionsOpen && citySuggestions.length > 0;
  const renderFilterPanel = (showSubmit: boolean) => (
    <form className="space-y-5" onSubmit={handleSearchSubmit} aria-label="Discovery filters">
      <div className="relative">
        <Input
          label="City / Location"
          placeholder="Search city (e.g. Surat)..."
          leftIcon={<MapPin className="h-4 w-4" />}
          value={city}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showCitySuggestions}
          aria-controls={cityListboxId}
          aria-activedescendant={
            showCitySuggestions && activeCityIdx >= 0 ? `${cityListboxId}-${activeCityIdx}` : undefined
          }
          autoComplete="off"
          enterKeyHint="search"
          onFocus={() => setCitySuggestionsOpen(true)}
          onBlur={() => globalThis.setTimeout(() => setCitySuggestionsOpen(false), 150)}
          onKeyDown={handleCityKeyDown}
          onChange={(e) => {
            setCity(e.target.value);
            setCitySuggestionsOpen(true);
            setActiveCityIdx(-1);
          }}
        />
        {showCitySuggestions && (
          <ul
            id={cityListboxId}
            role="listbox"
            aria-label="Suggested cities"
            className="absolute z-30 mt-1 max-h-52 w-full overflow-auto rounded-xl border border-border bg-surface p-1 shadow-popover animate-fade-in"
          >
            {citySuggestions.map((item, idx) => (
              <li
                key={item}
                id={`${cityListboxId}-${idx}`}
                role="option"
                aria-selected={idx === activeCityIdx}
                onMouseDown={(e) => {
                  e.preventDefault();
                  chooseCity(item);
                }}
                onMouseEnter={() => setActiveCityIdx(idx)}
                className={cn(
                  'flex min-h-[40px] cursor-pointer items-center rounded-lg px-3 text-sm text-text sm:min-h-[34px]',
                  idx === activeCityIdx ? 'bg-primary-soft text-primary' : 'hover:bg-surface-subtle',
                )}
              >
                {item}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <span className="mb-2 block text-sm font-medium text-text" id="category-label">
          Category
        </span>
        <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby="category-label">
          <button
            type="button"
            aria-pressed={category === 'All'}
            onClick={() => setCategory('All')}
            className={cn(
              'inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all duration-fast active:scale-95 sm:min-h-[30px] sm:px-2.5',
              category === 'All'
                ? 'border-primary/40 bg-primary-soft text-primary shadow-[0_0_0_3px_rgb(var(--color-primary)/0.08)]'
                : 'border-border bg-surface text-text-muted hover:border-border-strong hover:text-text',
            )}
          >
            All categories
          </button>
          {BUSINESS_CATEGORIES.map((cat) => {
            const active = category === cat.label;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(cat.label)}
                className={cn(
                  'inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all duration-fast active:scale-95 sm:min-h-[30px] sm:px-2.5',
                  active
                    ? 'border-primary/40 bg-primary-soft text-primary shadow-[0_0_0_3px_rgb(var(--color-primary)/0.08)]'
                    : 'border-border bg-surface text-text-muted hover:border-border-strong hover:text-text',
                )}
              >
                <CategoryIcon iconName={cat.iconName} className="h-3.5 w-3.5" />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <Slider
        label="Search radius"
        min={1}
        max={25}
        unit="km"
        value={radiusKm}
        onChange={setRadiusKm}
      />

      <div>
        <span className="mb-2 block text-sm font-medium text-text" id="website-filter-label">
          Website status
        </span>
        <div
          className="grid grid-cols-2 gap-1.5 rounded-xl border border-border bg-canvas p-1"
          role="group"
          aria-labelledby="website-filter-label"
        >
          {(
            [
              { value: 'ALL', label: 'All' },
              { value: 'NO_WEBSITE_DETECTED', label: 'No website' },
              { value: 'WEBSITE_AVAILABLE', label: 'Has website' },
              { value: 'POSSIBLY_BROKEN', label: 'Broken' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              aria-pressed={websiteFilter === opt.value}
              onClick={() => setWebsiteFilter(opt.value)}
              className={cn(
                'min-h-[40px] rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors duration-fast sm:min-h-[32px]',
                websiteFilter === opt.value
                  ? 'bg-surface text-primary shadow-card'
                  : 'text-text-muted hover:text-text',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <Select
        label="Max results"
        value={String(maxResults)}
        onChange={(e) => {
          const val = Number(e.target.value);
          if (val === 10 || val === 25 || val === 50 || val === 100) {
            setMaxResults(val);
          }
        }}
        options={[
          { value: '10', label: '10 businesses' },
          { value: '25', label: '25 businesses' },
          { value: '50', label: '50 businesses' },
          { value: '100', label: '100 businesses' },
        ]}
      />

      <div className="space-y-2.5 pt-1">
        <p className="text-xs text-text-muted">
          Estimated API usage:{' '}
          <strong className="font-medium text-text">{estimatedRequests} requests</strong>
        </p>
        {quotaQuery.data && (
          <p className="text-xs text-text-muted tabular-nums">
            Daily quota: {quotaQuery.data.usedToday} / {quotaQuery.data.dailyLimit} used
            {!quotaQuery.data.configured && ' (Places key missing)'}
          </p>
        )}
        {quotaQuery.data?.provider === 'openstreetmap' && (
          <p className="text-xs text-text-muted">
            Free search via{' '}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              © OpenStreetMap contributors
            </a>
            . Fewer listings have phone numbers than Google; add a Places key for fuller results.
          </p>
        )}
        {showSubmit && (
          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="w-full"
            leftIcon={<Search className="h-4 w-4" />}
            loading={searchMutation.isPending}
          >
            {searchMutation.isPending ? 'Searching…' : 'Search businesses'}
          </Button>
        )}
      </div>
    </form>
  );

  return (
    <div className={cn('space-y-4 sm:space-y-6', selectedIds.size > 0 ? 'pb-40 md:pb-24' : 'pb-4')}>
      <PageHeader
        title="Find Businesses"
        description="Search any city for local businesses, spot the ones without a website, and save them as leads."
        actions={
          <div className="flex items-center gap-2">
            {quotaQuery.error instanceof NormalizedApiError &&
              quotaQuery.error.code === 'UNAUTHORIZED' && (
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Lock className="h-3.5 w-3.5" />}
                  onClick={() => setAuthModalOpen(true)}
                >
                  Sign in for API
                </Button>
              )}
            <div className="hidden rounded-xl border border-border bg-surface p-1 shadow-card sm:inline-flex">
              <button
                type="button"
                aria-label="Card view"
                aria-pressed={viewMode === 'cards'}
                onClick={() => setViewMode('cards')}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors duration-fast',
                  viewMode === 'cards' ? 'bg-primary-soft text-primary' : 'text-text-muted hover:text-text',
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                Cards
              </button>
              <button
                type="button"
                aria-label="Table view"
                aria-pressed={viewMode === 'table'}
                onClick={() => setViewMode('table')}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors duration-fast',
                  viewMode === 'table' ? 'bg-primary-soft text-primary' : 'text-text-muted hover:text-text',
                )}
              >
                <TableIcon className="h-3.5 w-3.5" aria-hidden="true" />
                Table
              </button>
            </div>
          </div>
        }
      />

      {/* Phones: the current search at a glance, with Search one tap away */}
      <div className="rounded-2xl border border-border bg-surface p-3 shadow-card lg:hidden">
        <button
          type="button"
          onClick={() => setMobileFiltersOpen(true)}
          className="flex w-full items-center gap-3 rounded-xl text-left"
          aria-label="Change search criteria"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <MapPin className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-text">
              {city.trim() || 'Choose a city'}
            </span>
            <span className="block truncate text-xs text-text-muted">
              {category === 'All' ? 'All categories' : category} · {radiusKm} km ·{' '}
              {WEBSITE_FILTER_LABELS[websiteFilter]}
            </span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-primary">
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            Edit
          </span>
        </button>
        <Button
          variant="primary"
          className="mt-3 w-full"
          leftIcon={<Search className="h-4 w-4" />}
          loading={searchMutation.isPending}
          onClick={() => void runSearch()}
        >
          {searchMutation.isPending ? 'Searching…' : 'Search businesses'}
        </Button>
      </div>

      {searchMutation.isPending && (
        <SearchScanningPanel
          city={city.trim()}
          category={category}
          radiusKm={radiusKm}
          onCancel={cancelSearch}
        />
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <aside className="hidden lg:block lg:col-span-4 xl:col-span-3">
          <div className="gradient-ring sticky top-20 rounded-2xl bg-surface p-5 shadow-card">
            <div className="mb-5 flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary bg-brand-gradient text-white shadow-glow">
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="font-display text-sm font-bold text-text">Search criteria</p>
                <p className="text-xs text-text-muted">Where and what to look for</p>
              </div>
            </div>
            {renderFilterPanel(true)}
          </div>
        </aside>

        <div className="lg:col-span-8 xl:col-span-9 space-y-4">
          {error ? (
            <ErrorState
              title="Search could not complete"
              message={
                apiError?.message ??
                'We could not reach the business discovery provider. Check your API quota or retry.'
              }
              technicalDetail={
                apiError
                  ? `${apiError.code}${apiError.details ? `: ${apiError.details}` : ''}`
                  : 'Simulated error state'
              }
              onRetry={() => {
                setViewState('normal');
                setApiError(null);
                if (apiError?.code === 'UNAUTHORIZED' || apiError?.code === 'SESSION_EXPIRED') {
                  setAuthModalOpen(true);
                } else {
                  void runSearch();
                }
              }}
            />
          ) : loading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {Array.from({ length: 4 }).map((_, idx) => (
                <CardSkeleton key={idx} />
              ))}
            </div>
          ) : empty || (hasSearched && enrichedResults.length === 0 && !hasMore) ? (
            <EmptyState
              title="No businesses matched"
              description="No businesses matched. Try a larger radius or a different category."
              actionLabel="Reset filters"
              onAction={() => {
                setViewState('normal');
                setCategory('All');
                setWebsiteFilter('ALL');
              }}
            />
          ) : !hasSearched ? (
            <EmptyState
              icon={<Search className="h-6 w-6" />}
              title="Ready to discover local businesses"
              description="Pick a city, category and radius, then press Search. We list local businesses and check which ones have no website."
              actionLabel="Search now"
              onAction={() => void runSearch()}
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 animate-fade-in">
                {[
                  {
                    label: 'Found',
                    value: totalFound,
                    className: 'border-primary/20 bg-primary-soft text-primary',
                  },
                  {
                    label: 'No website',
                    value: resultCounts.noWebsite,
                    className:
                      'border-status-emerald-border bg-status-emerald-bg text-status-emerald-fg',
                  },
                  {
                    label: 'With phone',
                    value: resultCounts.withPhone,
                    className: 'border-status-sky-border bg-status-sky-bg text-status-sky-fg',
                  },
                ].map((chip) => (
                  <span
                    key={chip.label}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium',
                      chip.className,
                    )}
                  >
                    <strong className="font-display text-sm font-bold tabular-nums">
                      {chip.value}
                    </strong>
                    {chip.label}
                  </span>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
                <span>
                  Showing{' '}
                  <strong className="font-medium text-text">{enrichedResults.length}</strong> of{' '}
                  <strong className="font-medium text-text">{totalFound}</strong> businesses
                  {deduplicatedCount > 0 && ` (${deduplicatedCount} duplicate(s) filtered)`}
                  {enrichedResults.length < totalFound && ' · counts above cover loaded results'}
                </span>
                {selectableResults.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={<CheckSquare className="h-3.5 w-3.5" />}
                    onClick={toggleSelectAllNew}
                  >
                    {allSelectableSelected
                      ? 'Clear selection'
                      : `Select all new (${selectableResults.length})`}
                  </Button>
                )}
              </div>

              {viewMode === 'table' ? (
                <DataTable
                  rows={enrichedResults}
                  columns={tableColumns}
                  getRowId={(r) => r.id}
                  getRowLabel={(r) => r.name}
                />
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
                  {enrichedResults.map((item, idx) => (
                    <DiscoveryResultCard
                      key={item.id}
                      item={item}
                      selected={selectedIds.has(item.id)}
                      onToggle={(checked) => toggleSelect(item, checked)}
                      onShowEvidence={() => setEvidenceItem(item)}
                      onReject={() => void handleReject([item])}
                      onOpenMap={() => platform.links.openExternalUrl(item.mapLink)}
                      // Stagger only within the newest page so "Load more" animates too.
                      style={{ animationDelay: `${Math.min(idx % PAGE_SIZE, 8) * 40}ms` }}
                    />
                  ))}
                </div>
              )}

              {hasMore && (
                <div className="flex justify-center pt-2">
                  <Button
                    variant="secondary"
                    loading={loadingMore}
                    onClick={() => void handleLoadMore()}
                  >
                    Load more (Showing {enrichedResults.length} of {totalFound})
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {selectedIds.size > 0 && (
        <div
          role="region"
          aria-label="Selected businesses"
          className="fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-40 mx-auto flex w-[calc(100%-1.5rem)] max-w-2xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-surface/95 px-3 py-2.5 shadow-popover backdrop-blur-xl animate-slide-up sm:px-4 sm:py-3 md:bottom-4"
        >
          <span className="text-sm font-medium text-text tabular-nums">
            <strong className="text-primary">{selectedIds.size}</strong> business
            {selectedIds.size === 1 ? '' : 'es'} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              loading={saveLeadsMutation.isPending}
              leftIcon={<ListChecks className="h-4 w-4" />}
              onClick={() => void handleAddSelectedToLeads()}
            >
              Add {selectedIds.size} to leads
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setAddToListModalOpen(true)}>
              Add to list
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={rejecting}
              leftIcon={<Trash2 className="h-4 w-4" />}
              onClick={() =>
                void handleReject(enrichedResults.filter((item) => selectedIds.has(item.id)))
              }
            >
              Remove
            </Button>
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<X className="h-4 w-4" />}
              onClick={() => setSelectedIds(new Set())}
            >
              Clear
            </Button>
          </div>
        </div>
      )}

      <Drawer
        open={mobileFiltersOpen}
        onClose={() => setMobileFiltersOpen(false)}
        title="Search criteria"
        subtitle="City, type of business and website status"
        mobileVariant="bottom"
        footer={
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            leftIcon={<Search className="h-4 w-4" />}
            loading={searchMutation.isPending}
            onClick={() => void runSearch()}
          >
            {searchMutation.isPending ? 'Searching…' : 'Search businesses'}
          </Button>
        }
      >
        {renderFilterPanel(false)}
      </Drawer>

      <Modal
        open={Boolean(evidenceItem)}
        onClose={() => setEvidenceItem(null)}
        title={
          evidenceItem ? `Verification Evidence — ${evidenceItem.name}` : 'Verification Evidence'
        }
        size="md"
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            {evidenceItem && (
              <RefreshButton
                refreshing={verifyMutation.isPending}
                onClick={() => {
                  const target = evidenceItem;
                  void verifyMutation
                    .mutateAsync({
                      url: target.evidence.checkedUrl ?? target.officialWebsite,
                    })
                    .then((res) => {
                      const updated: BusinessDiscoveryItem = {
                        ...target,
                        websiteStatus: res.websiteStatus,
                        officialWebsite: res.officialWebsite,
                        evidence: res.evidence,
                      };
                      setEvidenceItem(updated);
                      setItems((prev) => prev.map((row) => (row.id === target.id ? updated : row)));
                      pushToast({
                        variant: 'success',
                        title: 'Website verification refreshed',
                      });
                    })
                    .catch((err: unknown) => {
                      if (err instanceof NormalizedApiError && err.code === 'UNAUTHORIZED') {
                        setAuthModalOpen(true);
                      }
                      pushToast({
                        variant: 'error',
                        title: 'Re-check failed',
                        description:
                          err instanceof Error ? err.message : 'Unable to reach verifier API.',
                      });
                    });
                }}
              >
                Re-check website
              </RefreshButton>
            )}
            <Button variant="primary" onClick={() => setEvidenceItem(null)}>
              Close
            </Button>
          </div>
        }
      >
        {evidenceItem && (
          <div className="space-y-4 text-sm">
            <div className="flex items-center justify-between">
              <StatusPill kind="website" status={evidenceItem.websiteStatus} />
              <span className="text-xs text-text-muted">
                Checked {formatDateTime(evidenceItem.evidence.checkedAt)}
              </span>
            </div>
            <div className="rounded-xl border border-border bg-canvas p-4 space-y-2 text-xs">
              <p>
                <strong className="text-text">Result reason: </strong>
                <span className="text-text-muted">{evidenceItem.evidence.reason}</span>
              </p>
              <p>
                <strong className="text-text">Checked URL: </strong>
                <span className="text-text-muted">
                  {evidenceItem.evidence.checkedUrl ?? 'None returned by provider'}
                </span>
              </p>
              <p>
                <strong className="text-text">Directory denylist matched: </strong>
                <span className="text-text-muted">
                  {evidenceItem.evidence.denylistMatched
                    ? 'Yes (social/directory URL rejected)'
                    : 'No'}
                </span>
              </p>
              <p>
                <strong className="text-text">HTTP status: </strong>
                <span className="text-text-muted">
                  {evidenceItem.evidence.httpStatus ?? 'Not probed yet'}
                </span>
              </p>
              <p>
                <strong className="text-text">Sources checked: </strong>
                <span className="text-text-muted">
                  {evidenceItem.evidence.sourcesChecked.join(', ')}
                </span>
              </p>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={addToListModalOpen}
        onClose={() => setAddToListModalOpen(false)}
        title="Save leads to list"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddToListModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={saveLeadsMutation.isPending}
              disabled={savedLists.length === 0 || !targetListId}
              onClick={() => {
                const list = savedLists.find((l) => l.id === targetListId);
                void handleAddSelectedToLeads(targetListId, list?.name);
              }}
            >
              Save to list
            </Button>
          </>
        }
      >
        <Select
          label="Choose saved list"
          value={targetListId}
          placeholder={
            savedLists.length === 0 ? 'Create a list in My Leads first' : 'Select a list'
          }
          onChange={(e) => setTargetListId(e.target.value)}
          options={savedLists.map((l) => ({
            value: l.id,
            label: `${l.name} (${l.leadCount} leads)`,
          }))}
        />
      </Modal>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={() => {
          setApiError(null);
          void quotaQuery.refetch();
        }}
      />
    </div>
  );
}
