import { useMutation, useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import {
  DiscoveryQuotaSchema,
  DiscoverySearchResponseSchema,
  RecentSearchSchema,
  SaveDiscoveredLeadsResponseSchema,
  VerifyWebsiteResponseSchema,
} from '@lead-finder/shared';
import type {
  DiscoveryQuota,
  DiscoverySearchRequest,
  DiscoverySearchResponse,
  RecentSearch,
  SaveDiscoveredLeadsRequest,
  SaveDiscoveredLeadsResponse,
  VerifyWebsiteRequest,
  VerifyWebsiteResponse,
} from '@lead-finder/shared';
import { apiRequest } from '@/lib/apiClient';

export function searchBusinessesApi(
  payload: DiscoverySearchRequest,
): Promise<DiscoverySearchResponse> {
  return apiRequest('/api/discovery/search', DiscoverySearchResponseSchema, {
    method: 'POST',
    body: JSON.stringify(payload),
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
    retry: false,
  });
}

export function useDiscoverySearchMutation() {
  return useMutation({
    mutationFn: searchBusinessesApi,
  });
}

export function useSaveDiscoveredLeadsMutation() {
  return useMutation({
    mutationFn: saveDiscoveredLeadsApi,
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
