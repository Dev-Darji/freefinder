import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { LeadSchema, LeadsPaginatedResponseSchema, SavedLeadListSchema } from '@lead-finder/shared';
import type {
  BulkLeadActionRequest,
  CreateSavedListRequest,
  Lead,
  LeadQuery,
  LeadsPaginatedResponse,
  RecordConsentRequest,
  SavedLeadList,
  UpdateLeadNotesRequest,
  UpdateLeadStatusRequest,
} from '@lead-finder/shared';
import { apiRequest } from '@/lib/apiClient';

export function fetchLeadsApi(query: LeadQuery): Promise<LeadsPaginatedResponse> {
  const params = new URLSearchParams();
  if (query.search) params.set('search', query.search);
  if (query.category) params.set('category', query.category);
  if (query.city) params.set('city', query.city);
  if (query.websiteStatus) params.set('websiteStatus', query.websiteStatus);
  if (query.leadStatus) params.set('leadStatus', query.leadStatus);
  if (query.eligibility) params.set('eligibility', query.eligibility);
  if (query.listId) params.set('listId', query.listId);
  params.set('page', String(query.page));
  params.set('pageSize', String(query.pageSize));
  return apiRequest(`/api/leads?${params.toString()}`, LeadsPaginatedResponseSchema);
}

export function fetchSavedListsApi(): Promise<SavedLeadList[]> {
  return apiRequest('/api/leads/lists', z.array(SavedLeadListSchema));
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

export function bulkDeleteLeadsApi(
  payload: BulkLeadActionRequest,
): Promise<{ deletedCount: number }> {
  return apiRequest('/api/leads/bulk/delete', z.object({ deletedCount: z.number() }), {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function bulkAddToListApi(
  payload: BulkLeadActionRequest,
): Promise<{ modifiedCount: number }> {
  return apiRequest('/api/leads/bulk/list', z.object({ modifiedCount: z.number() }), {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function bulkUpdateStatusApi(
  payload: BulkLeadActionRequest,
): Promise<{ updatedCount: number; skippedCount: number }> {
  return apiRequest(
    '/api/leads/bulk/status',
    z.object({ updatedCount: z.number(), skippedCount: z.number() }),
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export function useLeadsQuery(query: LeadQuery) {
  return useQuery({
    queryKey: ['leads', query],
    queryFn: () => fetchLeadsApi(query),
    retry: false,
  });
}

export function useSavedListsQuery() {
  return useQuery({
    queryKey: ['lead-lists'],
    queryFn: fetchSavedListsApi,
    retry: false,
  });
}

export function useInvalidateLeads() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ['leads'] });
    void qc.invalidateQueries({ queryKey: ['lead-lists'] });
  };
}

export function useLeadMutations() {
  const invalidate = useInvalidateLeads();
  const updateStatus = useMutation({
    mutationFn: ({ leadId, payload }: { leadId: string; payload: UpdateLeadStatusRequest }) =>
      updateLeadStatusApi(leadId, payload),
    onSuccess: invalidate,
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
