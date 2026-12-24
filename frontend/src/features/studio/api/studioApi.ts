import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import {
  AiQuotaSchema,
  BatchGenerateItemResultSchema,
  MarkDraftSentResponseSchema,
  MessageDraftSchema,
  MessageTemplateSchema,
  StudioDatasetResponseSchema,
  UpdateCommonMessageResponseSchema,
} from '@lead-finder/shared';
import type {
  AiQuota,
  BatchGenerateItemResult,
  BatchGenerateRequest,
  CreateTemplateRequest,
  GenerateMessageRequest,
  MarkDraftSentResponse,
  MessageDraft,
  MessageTemplate,
  StudioDatasetResponse,
  UpdateCommonMessageRequest,
  UpdateCommonMessageResponse,
  UpdateMessageDraftRequest,
} from '@lead-finder/shared';
import { apiRequest } from '@/lib/apiClient';

export function fetchStudioDatasetApi(): Promise<StudioDatasetResponse> {
  return apiRequest('/api/studio/dataset', StudioDatasetResponseSchema);
}

export function useStudioDataset() {
  return useQuery({
    queryKey: ['studio-dataset'],
    queryFn: fetchStudioDatasetApi,
  });
}

export function useAiQuota() {
  return useQuery({
    queryKey: ['ai-quota'],
    queryFn: (): Promise<AiQuota> => apiRequest('/api/studio/quota', AiQuotaSchema),
  });
}

export function useStudioMutations() {
  const qc = useQueryClient();
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['studio-dataset'] });
    void qc.invalidateQueries({ queryKey: ['ai-quota'] });
    // Drafting / approving changes lead statuses and the shell's approval badge.
    void qc.invalidateQueries({ queryKey: ['leads'] });
    void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
  };

  const generateOne = useMutation({
    mutationFn: (payload: GenerateMessageRequest): Promise<MessageDraft> =>
      apiRequest('/api/studio/generate', MessageDraftSchema, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: invalidate,
  });

  const generateBatch = useMutation({
    mutationFn: (payload: BatchGenerateRequest): Promise<BatchGenerateItemResult[]> =>
      apiRequest('/api/studio/generate-batch', z.array(BatchGenerateItemResultSchema), {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: invalidate,
  });

  const updateDraft = useMutation({
    mutationFn: ({
      draftId,
      payload,
    }: {
      draftId: string;
      payload: UpdateMessageDraftRequest;
    }): Promise<MessageDraft> =>
      apiRequest(`/api/studio/drafts/${encodeURIComponent(draftId)}`, MessageDraftSchema, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: invalidate,
  });

  const approveDraft = useMutation({
    mutationFn: (draftId: string): Promise<MessageDraft> =>
      apiRequest(`/api/studio/drafts/${encodeURIComponent(draftId)}/approve`, MessageDraftSchema, {
        method: 'POST',
      }),
    onSuccess: invalidate,
  });

  const unapproveDraft = useMutation({
    mutationFn: (draftId: string): Promise<MessageDraft> =>
      apiRequest(
        `/api/studio/drafts/${encodeURIComponent(draftId)}/unapprove`,
        MessageDraftSchema,
        { method: 'POST' },
      ),
    onSuccess: invalidate,
  });

  const markSent = useMutation({
    mutationFn: (input: { draftId: string; body: string }): Promise<MarkDraftSentResponse> =>
      apiRequest(
        `/api/studio/drafts/${encodeURIComponent(input.draftId)}/mark-sent`,
        MarkDraftSentResponseSchema,
        { method: 'POST', body: JSON.stringify({ body: input.body }) },
      ),
    onSuccess: invalidate,
  });

  const updateCommon = useMutation({
    mutationFn: (payload: UpdateCommonMessageRequest): Promise<UpdateCommonMessageResponse> =>
      apiRequest('/api/studio/common-message', UpdateCommonMessageResponseSchema, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: invalidate,
  });

  const createTemplate = useMutation({
    mutationFn: (payload: CreateTemplateRequest): Promise<MessageTemplate> =>
      apiRequest('/api/studio/templates', MessageTemplateSchema, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: invalidate,
  });

  const deleteTemplate = useMutation({
    mutationFn: (templateId: string): Promise<{ deleted: boolean }> =>
      apiRequest(
        `/api/studio/templates/${encodeURIComponent(templateId)}`,
        z.object({ deleted: z.boolean() }),
        { method: 'DELETE' },
      ),
    onSuccess: invalidate,
  });

  return {
    generateOne,
    generateBatch,
    updateDraft,
    approveDraft,
    unapproveDraft,
    markSent,
    updateCommon,
    createTemplate,
    deleteTemplate,
  };
}
