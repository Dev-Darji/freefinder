import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { IntegrationConnectionStatusEnum, SettingsSchema } from '@lead-finder/shared';
import type { AppSettings, UpdateSettingsRequest } from '@lead-finder/shared';
import { apiRequest } from '@/lib/apiClient';

export function fetchAppSettingsApi(): Promise<AppSettings> {
  return apiRequest('/api/settings', SettingsSchema);
}

export function useAppSettings() {
  return useQuery({
    queryKey: ['app-settings'],
    queryFn: fetchAppSettingsApi,
    retry: false,
  });
}

export function useSettingsMutations() {
  const qc = useQueryClient();
  const invalidate = () => void qc.invalidateQueries({ queryKey: ['app-settings'] });

  const updateSettings = useMutation({
    mutationFn: (payload: UpdateSettingsRequest): Promise<AppSettings> =>
      apiRequest('/api/settings', SettingsSchema, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    onSuccess: invalidate,
  });

  const testConnection = useMutation({
    mutationFn: (provider: 'gemini' | 'places' | 'whatsapp') =>
      apiRequest(
        `/api/settings/test-connection/${provider}`,
        z.object({
          provider: z.string(),
          status: IntegrationConnectionStatusEnum,
          message: z.string(),
        }),
        { method: 'POST' },
      ),
    onSuccess: invalidate,
  });

  return { updateSettings, testConnection };
}
