import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AutopilotPlanResponseSchema, AutopilotResponseSchema } from '@lead-finder/shared';
import type {
  AutopilotPlanResponse,
  AutopilotRequest,
  AutopilotResponse,
  SaveAutopilotPlanRequest,
} from '@lead-finder/shared';
import { apiRequest } from '@/lib/apiClient';

export function useAutopilotRun() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: AutopilotRequest): Promise<AutopilotResponse> =>
      apiRequest('/api/autopilot/run', AutopilotResponseSchema, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSettled: () => {
      for (const key of [
        'studio-dataset',
        'leads',
        'lead-lists',
        'lead-facets',
        'dashboard-summary',
        'discovery-quota',
        'ai-quota',
      ]) {
        void qc.invalidateQueries({ queryKey: [key] });
      }
    },
  });
}

const PLAN_KEY = ['autopilot-plan'];

export function useAutopilotPlan() {
  return useQuery({
    queryKey: PLAN_KEY,
    queryFn: () => apiRequest('/api/autopilot/plan', AutopilotPlanResponseSchema),
  });
}

export function useSaveAutopilotPlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: SaveAutopilotPlanRequest): Promise<AutopilotPlanResponse> =>
      apiRequest('/api/autopilot/plan', AutopilotPlanResponseSchema, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    onSuccess: (saved) => qc.setQueryData(PLAN_KEY, saved),
  });
}

export type AutopilotRun = ReturnType<typeof useAutopilotRun>;
