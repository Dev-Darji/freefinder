import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import {
  DiscoveryQuotaSchema,
  DiscoverySearchResponseSchema,
  RecentSearchSchema,
  RejectCountSchema,
  SaveDiscoveredLeadsResponseSchema,
  VerifyWebsiteResponseSchema,
} from '@lead-finder/shared';
import type {
  DiscoveryQuota,
  DiscoverySearchRequest,
  DiscoverySearchResponse,
  RecentSearch,
  RejectBusinessesRequest,
  RejectCount,
  SaveDiscoveredLeadsRequest,
  SaveDiscoveredLeadsResponse,
  VerifyWebsiteRequest,
  VerifyWebsiteResponse,
} from '@lead-finder/shared';
import { apiRequest } from '@/lib/apiClient';

export function searchBusinessesApi(
  payload: DiscoverySearchRequest,
  signal?: AbortSignal,
): Promise<DiscoverySearchResponse> {
  return apiRequest('/api/discovery/search', DiscoverySearchResponseSchema, {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export function fetchSearchPageApi(
  searchId: string,
  page: number,
  pageSize: number,
): Promise<DiscoverySearchResponse> {
  return apiRequest(
    `/api/discovery/searches/${encodeURIComponent(searchId)}?page=${page}&pageSize=${pageSize}`,
    DiscoverySearchResponseSchema,
  );
}

export function saveDiscoveredLeadsApi(
  payload: SaveDiscoveredLeadsRequest,
): Promise<SaveDiscoveredLeadsResponse> {
  return apiRequest('/api/discovery/save-leads', SaveDiscoveredLeadsResponseSchema, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function rejectBusinessesApi(items: RejectBusinessesRequest['items']): Promise<RejectCount> {
  return apiRequest('/api/discovery/reject', RejectCountSchema, {
    method: 'POST',
    body: JSON.stringify({
      items: items.map(({ placeId, name, phone }) => ({ placeId, name, phone })),
    }),
  });
}

export function undoRejectApi(placeIds: string[]): Promise<RejectCount> {
  return apiRequest('/api/discovery/reject/undo', RejectCountSchema, {
    method: 'POST',
    body: JSON.stringify({ placeIds }),
  });
}

export function fetchRecentSearchesApi(): Promise<RecentSearch[]> {
  return apiRequest('/api/discovery/recent', z.array(RecentSearchSchema));
}

export function fetchDiscoveryQuotaApi(): Promise<DiscoveryQuota> {
  return apiRequest('/api/discovery/quota', DiscoveryQuotaSchema);
}

export function useDiscoveryQuota() {
  return useQuery({
    queryKey: ['discovery-quota'],
    queryFn: fetchDiscoveryQuotaApi,
  });
}

export function useDiscoverySearchMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ request, signal }: { request: DiscoverySearchRequest; signal?: AbortSignal }) =>
      searchBusinessesApi(request, signal),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['discovery-quota'] });
      // Recent searches appear on the dashboard.
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
  });
}

export function useSaveDiscoveredLeadsMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: saveDiscoveredLeadsApi,
    onSuccess: () => {
      // Without this, My Leads / Studio keep showing the pre-save list until staleTime expires.
      for (const key of ['leads', 'lead-lists', 'lead-facets', 'dashboard-summary', 'studio-dataset']) {
        void qc.invalidateQueries({ queryKey: [key] });
      }
    },
  });
}

export function verifyWebsiteApi(payload: VerifyWebsiteRequest): Promise<VerifyWebsiteResponse> {
  return apiRequest('/api/discovery/verify-website', VerifyWebsiteResponseSchema, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function useVerifyWebsiteMutation() {
  return useMutation({
    mutationFn: verifyWebsiteApi,
  });
}
