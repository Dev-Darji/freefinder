import { useQuery } from '@tanstack/react-query';
import { AnalyticsOverviewSchema } from '@lead-finder/shared';
import type { AnalyticsOverview } from '@lead-finder/shared';
import { apiRequest } from '@/lib/apiClient';

export function fetchAnalyticsOverviewApi(params: {
  range: '7d' | '30d' | '90d' | 'custom';
  from?: string;
  to?: string;
}): Promise<AnalyticsOverview> {
  const qs = new URLSearchParams({ range: params.range });
  if (params.range === 'custom' && params.from && params.to) {
    qs.set('from', params.from);
    qs.set('to', params.to);
  }
  return apiRequest(`/api/analytics/overview?${qs.toString()}`, AnalyticsOverviewSchema);
}

export function useAnalyticsOverview(params: {
  range: '7d' | '30d' | '90d' | 'custom';
  from?: string;
  to?: string;
}) {
  return useQuery({
    queryKey: ['analytics-overview', params],
    queryFn: () => fetchAnalyticsOverviewApi(params),
    retry: false,
  });
}
