import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import {
  BULK_LEAD_ACTION_CHUNK,
  LeadFacetsSchema,
  LeadIdsResponseSchema,
  LeadSchema,
  LeadsPaginatedResponseSchema,
  SavedLeadListSchema,
} from '@lead-finder/shared';
import type {
  BulkLeadActionRequest,
  CreateSavedListRequest,
  Lead,
  LeadFacets,
  LeadIdsResponse,
  LeadQuery,
  LeadsPaginatedResponse,
  RecordConsentRequest,
  SavedLeadList,
  UpdateLeadNotesRequest,
  UpdateLeadStatusRequest,
} from '@lead-finder/shared';
import { apiRequest } from '@/lib/apiClient';

export type LeadFilters = Omit<LeadQuery, 'page' | 'pageSize'>;

function buildLeadFilterParams(query: LeadFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (query.search) params.set('search', query.search);
  if (query.category) params.set('category', query.category);
  if (query.city) params.set('city', query.city);
  if (query.websiteStatus) params.set('websiteStatus', query.websiteStatus);
  if (query.leadStatus) params.set('leadStatus', query.leadStatus);
  if (query.eligibility) params.set('eligibility', query.eligibility);
  if (query.listId) params.set('listId', query.listId);
  if (query.createdFrom) params.set('createdFrom', query.createdFrom);
  if (query.createdTo) params.set('createdTo', query.createdTo);
  return params;
}

export function fetchLeadsApi(
  query: LeadQuery,
  signal?: AbortSignal,
): Promise<LeadsPaginatedResponse> {
  const params = buildLeadFilterParams(query);
  params.set('page', String(query.page));
  params.set('pageSize', String(query.pageSize));
  return apiRequest(`/api/leads?${params.toString()}`, LeadsPaginatedResponseSchema, { signal });
}

export function fetchLeadIdsApi(query: LeadFilters): Promise<LeadIdsResponse> {
  return apiRequest(
    `/api/leads/ids?${buildLeadFilterParams(query).toString()}`,
    LeadIdsResponseSchema,
  );
}

export function fetchLeadFacetsApi(signal?: AbortSignal): Promise<LeadFacets> {
  return apiRequest('/api/leads/facets', LeadFacetsSchema, { signal });
}

/** Fetch every lead matching the filter (paged under the hood), e.g. for CSV export. */
export async function fetchAllLeadsApi(query: LeadFilters, maxItems = 5000): Promise<Lead[]> {
  const pageSize = 100;
  const all: Lead[] = [];
  for (let page = 1; all.length < maxItems; page += 1) {
    const res = await fetchLeadsApi({ ...query, page, pageSize });
    all.push(...res.items);
    if (res.items.length < pageSize || all.length >= res.total) break;
  }
  return all.slice(0, maxItems);
}

export function fetchSavedListsApi(signal?: AbortSignal): Promise<SavedLeadList[]> {
  return apiRequest('/api/leads/lists', z.array(SavedLeadListSchema), { signal });
}

export function createSavedListApi(payload: CreateSavedListRequest): Promise<SavedLeadList> {
  return apiRequest('/api/leads/lists', SavedLeadListSchema, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateLeadStatusApi(
  leadId: string,
  payload: UpdateLeadStatusRequest,
): Promise<Lead> {
  return apiRequest(`/api/leads/${encodeURIComponent(leadId)}/status`, LeadSchema, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function recordLeadConsentApi(leadId: string, payload: RecordConsentRequest): Promise<Lead> {
  return apiRequest(`/api/leads/${encodeURIComponent(leadId)}/consent`, LeadSchema, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateLeadNotesApi(leadId: string, payload: UpdateLeadNotesRequest): Promise<Lead> {
  return apiRequest(`/api/leads/${encodeURIComponent(leadId)}/notes`, LeadSchema, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteLeadApi(leadId: string): Promise<{ deleted: boolean }> {
  return apiRequest(
    `/api/leads/${encodeURIComponent(leadId)}`,
    z.object({ deleted: z.boolean() }),
    {
      method: 'DELETE',
    },
  );
}

/** Split large selections into request-sized chunks (the API accepts at most BULK_LEAD_ACTION_CHUNK IDs). */
function chunkIds(ids: readonly string[]): string[][] {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += BULK_LEAD_ACTION_CHUNK) {
    chunks.push(ids.slice(i, i + BULK_LEAD_ACTION_CHUNK));
  }
  return chunks;
}

export async function bulkDeleteLeadsApi(
  payload: BulkLeadActionRequest,
): Promise<{ deletedCount: number }> {
  let deletedCount = 0;
  for (const leadIds of chunkIds(payload.leadIds)) {
    const res = await apiRequest(
      '/api/leads/bulk/delete',
      z.object({ deletedCount: z.number() }),
      { method: 'POST', body: JSON.stringify({ ...payload, leadIds }) },
    );
    deletedCount += res.deletedCount;
  }
  return { deletedCount };
}

export async function bulkAddToListApi(
  payload: BulkLeadActionRequest,
): Promise<{ modifiedCount: number }> {
  let modifiedCount = 0;
  for (const leadIds of chunkIds(payload.leadIds)) {
    const res = await apiRequest(
      '/api/leads/bulk/list',
      z.object({ modifiedCount: z.number() }),
      { method: 'POST', body: JSON.stringify({ ...payload, leadIds }) },
    );
    modifiedCount += res.modifiedCount;
  }
  return { modifiedCount };
}

export async function bulkUpdateStatusApi(
  payload: BulkLeadActionRequest,
): Promise<{ updatedCount: number; skippedCount: number }> {
  let updatedCount = 0;
  let skippedCount = 0;
  for (const leadIds of chunkIds(payload.leadIds)) {
    const res = await apiRequest(
      '/api/leads/bulk/status',
      z.object({ updatedCount: z.number(), skippedCount: z.number() }),
      { method: 'POST', body: JSON.stringify({ ...payload, leadIds }) },
    );
    updatedCount += res.updatedCount;
    skippedCount += res.skippedCount;
  }
  return { updatedCount, skippedCount };
}

export const leadsQueryKey = (query: LeadQuery) => ['leads', query] as const;

export function useLeadsQuery(query: LeadQuery, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: leadsQueryKey(query),
    queryFn: ({ signal }) => fetchLeadsApi(query, signal),
    // Keep the current page on screen while the next filter/page loads (no skeleton flash).
    placeholderData: keepPreviousData,
    enabled: options?.enabled,
  });
}

export function useLeadFacetsQuery() {
  return useQuery({
    queryKey: ['lead-facets'],
    queryFn: ({ signal }) => fetchLeadFacetsApi(signal),
    staleTime: 5 * 60_000,
  });
}

export function useSavedListsQuery() {
  return useQuery({
    queryKey: ['lead-lists'],
    queryFn: ({ signal }) => fetchSavedListsApi(signal),
  });
}

export function useInvalidateLeads() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ['leads'] });
    void qc.invalidateQueries({ queryKey: ['lead-lists'] });
    void qc.invalidateQueries({ queryKey: ['lead-facets'] });
    void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    // Studio shows a message per lead.
    void qc.invalidateQueries({ queryKey: ['studio-dataset'] });
  };
}

type LeadsPageSnapshot = Array<[readonly unknown[], LeadsPaginatedResponse | undefined]>;

export function useLeadMutations() {
  const qc = useQueryClient();
  const invalidate = useInvalidateLeads();

  const updateStatus = useMutation({
    mutationFn: ({ leadId, payload }: { leadId: string; payload: UpdateLeadStatusRequest }) =>
      updateLeadStatusApi(leadId, payload),
    // Optimistic: reflect the new status immediately, roll back if the server rejects it.
    onMutate: async ({ leadId, payload }): Promise<{ snapshot: LeadsPageSnapshot }> => {
      await qc.cancelQueries({ queryKey: ['leads'] });
      const snapshot = qc.getQueriesData<LeadsPaginatedResponse>({ queryKey: ['leads'] });
      qc.setQueriesData<LeadsPaginatedResponse>({ queryKey: ['leads'] }, (prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((lead) =>
                lead.id === leadId ? { ...lead, leadStatus: payload.leadStatus } : lead,
              ),
            }
          : prev,
      );
      return { snapshot };
    },
    onError: (_err, _vars, context) => {
      context?.snapshot.forEach(([key, data]) => qc.setQueryData(key, data));
    },
    onSettled: invalidate,
  });
  const recordConsent = useMutation({
    mutationFn: ({ leadId, payload }: { leadId: string; payload: RecordConsentRequest }) =>
      recordLeadConsentApi(leadId, payload),
    onSuccess: invalidate,
  });
  const updateNotes = useMutation({
    mutationFn: ({ leadId, payload }: { leadId: string; payload: UpdateLeadNotesRequest }) =>
      updateLeadNotesApi(leadId, payload),
    onSuccess: invalidate,
  });
  const deleteLead = useMutation({
    mutationFn: (leadId: string) => deleteLeadApi(leadId),
    onSuccess: invalidate,
  });
  const bulkDelete = useMutation({
    mutationFn: (payload: BulkLeadActionRequest) => bulkDeleteLeadsApi(payload),
    onSuccess: invalidate,
  });
  const bulkAddList = useMutation({
    mutationFn: (payload: BulkLeadActionRequest) => bulkAddToListApi(payload),
    onSuccess: invalidate,
  });
  const bulkUpdateStatus = useMutation({
    mutationFn: (payload: BulkLeadActionRequest) => bulkUpdateStatusApi(payload),
    onSuccess: invalidate,
  });
  return {
    updateStatus,
    recordConsent,
    updateNotes,
    deleteLead,
    bulkDelete,
    bulkAddList,
    bulkUpdateStatus,
  };
}
