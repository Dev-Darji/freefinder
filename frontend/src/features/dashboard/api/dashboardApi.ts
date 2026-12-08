import { useQuery } from '@tanstack/react-query';
import { DashboardSummarySchema } from '@lead-finder/shared';
import type { DashboardSummary } from '@lead-finder/shared';
import { apiRequest } from '@/lib/apiClient';

export function fetchDashboardSummary(): Promise<DashboardSummary> {
  return apiRequest('/api/dashboard/summary', DashboardSummarySchema);
}

export function useDashboardSummary() {
  return useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: fetchDashboardSummary,
    retry: false,
  });
}
