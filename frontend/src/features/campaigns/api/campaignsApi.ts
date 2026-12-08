import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { CampaignSchema } from '@lead-finder/shared';
import type { Campaign, CreateCampaignRequest } from '@lead-finder/shared';
import { apiRequest } from '@/lib/apiClient';

export function fetchCampaignsApi(): Promise<Campaign[]> {
  return apiRequest('/api/campaigns', z.array(CampaignSchema));
}

export function fetchCampaignByIdApi(id: string): Promise<Campaign> {
  return apiRequest(`/api/campaigns/${encodeURIComponent(id)}`, CampaignSchema);
}

export function useCampaigns() {
  return useQuery({
    queryKey: ['campaigns-list'],
    queryFn: fetchCampaignsApi,
    retry: false,
  });
}

export function useCampaignDetail(id: string | undefined) {
  return useQuery({
    queryKey: ['campaign-detail', id],
    queryFn: () => fetchCampaignByIdApi(id ?? ''),
    enabled: Boolean(id),
    retry: false,
  });
}

export function useCampaignMutations() {
  const qc = useQueryClient();
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['campaigns-list'] });
    void qc.invalidateQueries({ queryKey: ['campaign-detail'] });
  };

  const createCampaign = useMutation({
    mutationFn: (payload: CreateCampaignRequest): Promise<Campaign> =>
      apiRequest('/api/campaigns', CampaignSchema, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: invalidate,
  });

  const transitionCampaign = useMutation({
    mutationFn: ({
      id,
      action,
    }: {
      id: string;
      action: 'pause' | 'resume' | 'cancel';
    }): Promise<Campaign> =>
      apiRequest(`/api/campaigns/${encodeURIComponent(id)}/${action}`, CampaignSchema, {
        method: 'POST',
      }),
    onSuccess: invalidate,
  });

  const dispatchCampaign = useMutation({
    mutationFn: (id: string) =>
      apiRequest(
        `/api/campaigns/${encodeURIComponent(id)}/dispatch`,
        z.object({
          sentCount: z.number(),
          failedCount: z.number(),
          skippedReason: z.string().nullable(),
        }),
        { method: 'POST' },
      ),
    onSuccess: invalidate,
  });

  return { createCampaign, transitionCampaign, dispatchCampaign };
}
