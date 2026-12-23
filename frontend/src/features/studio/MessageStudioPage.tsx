import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Copy,
  FileText,
  Lock,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  BUSINESS_CATEGORIES,
  CATEGORY_FEATURES_MAP,
  MessageLanguageEnum,
  MessageToneEnum,
  TEMPLATE_VARIABLES,
} from '@lead-finder/shared';
import type {
  MessageDraft,
  MessageLanguage,
  MessageTemplate,
  MessageTone,
} from '@lead-finder/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Select,
  Skeleton,
  StatusPill,
  Tabs,
  Textarea,
  WhatsAppPreview,
  useToast,
} from '@/components/ui';
import { AuthModal } from '@/features/auth/components/AuthModal';
import { useLeadsQuery } from '@/features/leads/api/leadsApi';
import { PageHeader } from '@/components/shared/PageHeader';
import { NormalizedApiError } from '@/lib/apiClient';
import { cn } from '@/lib/cn';
import { formatRelativeTime } from '@/lib/formatters';
import { toWhatsAppNumber } from '@/lib/whatsapp';
import { platform } from '@/platform';
import { useAppUi } from '@/hooks/useAppUi';
import { useStudioDataset, useStudioMutations } from './api/studioApi';

type QueueFilter = 'ALL' | 'pending_generation' | 'awaiting_approval' | 'approved';

export function MessageStudioPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const { viewState, setViewState, setAwaitingApprovalBadgeCount } = useAppUi();
  const { data, isLoading, isError, error: queryError, refetch } = useStudioDataset();
  const leadsQuery = useLeadsQuery({ page: 1, pageSize: 100 });
  const mutations = useStudioMutations();

  const [mainTab, setMainTab] = useState('queue');
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('ALL');
  const [activeDraftId, setActiveDraftId] = useState<string>('');
  const [localBodyEdits, setLocalBodyEdits] = useState<Record<string, string>>({});
  const [selectedQueueIds, setSelectedQueueIds] = useState<Set<string>>(() => new Set());
  const [batchFailedReasons, setBatchFailedReasons] = useState<Record<string, string>>({});
  const [authOpen, setAuthOpen] = useState(false);

  // Add-leads-to-studio modal state
  const [addLeadsOpen, setAddLeadsOpen] = useState(false);
  const [selectedNewLeadIds, setSelectedNewLeadIds] = useState<Set<string>>(() => new Set());
  const [pickerLanguage, setPickerLanguage] = useState<MessageLanguage>('English');
  const [pickerTone, setPickerTone] = useState<MessageTone>('Friendly');
  const handledUrlKeyRef = useRef<string | null>(null);

  // Template manager modal state
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplCategory, setTplCategory] = useState<string>(
    BUSINESS_CATEGORIES[0]?.label ?? 'Restaurants',
  );
  const [tplLanguage, setTplLanguage] = useState<MessageLanguage>('English');
  const [tplTone, setTplTone] = useState<MessageTone>('Friendly');
  const [tplBody, setTplBody] = useState('');
  const [deleteTemplateTarget, setDeleteTemplateTarget] = useState<MessageTemplate | null>(null);

  const drafts = useMemo(() => data?.drafts ?? [], [data?.drafts]);
  const templates = useMemo(() => data?.templates ?? [], [data?.templates]);
  const undraftedLeads = useMemo(() => {
    const draftedIds = new Set(drafts.map((d) => d.leadId));
    return (leadsQuery.data?.items ?? []).filter((l) => !draftedIds.has(l.id));
  }, [drafts, leadsQuery.data?.items]);

  useEffect(() => {
    const requestedLeadId = searchParams.get('leadId');
    const requestedLeadIdsRaw = searchParams.get('leadIds');
    const urlKey = requestedLeadIdsRaw ?? requestedLeadId ?? '';

    if (urlKey && handledUrlKeyRef.current !== urlKey && data) {
      handledUrlKeyRef.current = urlKey;
      const requestedIds = requestedLeadIdsRaw
        ? requestedLeadIdsRaw
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean)
        : requestedLeadId
          ? [requestedLeadId]
          : [];

      const existingMatch = drafts.find((d) => requestedIds.includes(d.leadId));
      const missingIds = requestedIds.filter((id) => !drafts.some((d) => d.leadId === id));

      if (missingIds.length === 1 && missingIds[0]) {
        void mutations.generateOne
          .mutateAsync({
            leadId: missingIds[0],
            language: 'English',
            tone: 'Friendly',
          })
          .then((created) => setActiveDraftId(created.id))
          .catch(() => undefined);
      } else if (missingIds.length > 1) {
        void mutations.generateBatch
          .mutateAsync({
            leadIds: missingIds.slice(0, 25),
            language: 'English',
            tone: 'Friendly',
          })
          .then((results) => {
            const firstOk = results.find((r) => r.success && r.draft);
            if (firstOk?.draft) {
              setActiveDraftId(firstOk.draft.id);
            }
          })
          .catch(() => undefined);
      } else if (existingMatch) {
        setActiveDraftId(existingMatch.id);
      }
    } else if (!activeDraftId && drafts[0]) {
      setActiveDraftId(drafts[0].id);
    }
  }, [data, drafts, activeDraftId, searchParams, mutations.generateOne, mutations.generateBatch]);

  useEffect(() => {
    if (!data) return;
    const awaiting = drafts.filter((d) => d.approvalStatus === 'awaiting_approval').length;
    setAwaitingApprovalBadgeCount(awaiting);
  }, [data, drafts, setAwaitingApprovalBadgeCount]);

  // Hand the badge back to the dashboard summary once Studio is closed.
  useEffect(() => () => setAwaitingApprovalBadgeCount(null), [setAwaitingApprovalBadgeCount]);

  const aiUnavailable =
    viewState === 'quota_exceeded' ||
    Boolean(data && (!data.aiConfigured || data.aiQuotaExhausted));

  const filteredQueue = useMemo(() => {
    if (queueFilter === 'ALL') return drafts;
    return drafts.filter((d) => d.approvalStatus === queueFilter);
  }, [drafts, queueFilter]);

  const activeDraft = useMemo(
    () => drafts.find((d) => d.id === activeDraftId) ?? filteredQueue[0] ?? null,
    [drafts, activeDraftId, filteredQueue],
  );

  const currentEditorBody = activeDraft ? (localBodyEdits[activeDraft.id] ?? activeDraft.body) : '';

  const resolvedPreviewText = useMemo(() => {
    if (!activeDraft) return '';
    const features = activeDraft.suggestedFeatures.slice(0, 3).join(', ');
    return currentEditorBody
      .replace(/\{\{business_name\}\}/g, activeDraft.businessName)
      .replace(/\{\{city\}\}/g, activeDraft.city)
      .replace(/\{\{features\}\}/g, features);
  }, [activeDraft, currentEditorBody]);

  const activeDraftPhone = toWhatsAppNumber(activeDraft?.phone);
  const activeLeadOptedOut = Boolean(
    activeDraft &&
    leadsQuery.data?.items.some((l) => l.id === activeDraft.leadId && l.leadStatus === 'Opted Out'),
  );

  const handleSendOnWhatsApp = (draft: MessageDraft) => {
    const text = resolvedPreviewText.trim();
    // Open WhatsApp first, inside the click, or the browser blocks it as a popup.
    if (!draft.phone || !text || !platform.links.openWhatsAppLink(draft.phone, text)) {
      pushToast({
        variant: 'error',
        title: 'Could not open WhatsApp',
        description: 'This business has no usable phone number.',
      });
      return;
    }
    void mutations.markSent
      .mutateAsync({ draftId: draft.id, body: text })
      .then(() =>
        pushToast({
          variant: 'success',
          title: 'Opened in WhatsApp',
          description: `Press Send in WhatsApp. ${draft.businessName} is marked as contacted.`,
        }),
      )
      .catch((err: unknown) => handleApiError(err, 'Could not record the message'));
  };

  const handleApiError = (err: unknown, title: string) => {
    if (err instanceof NormalizedApiError && err.code === 'UNAUTHORIZED') {
      setAuthOpen(true);
    }
    pushToast({
      variant: 'error',
      title,
      description: err instanceof Error ? err.message : 'Unexpected server error.',
    });
  };

  const handleRegenerate = (draft: MessageDraft, forceTemplate = false) => {
    void mutations.generateOne
      .mutateAsync({
        leadId: draft.leadId,
        language: draft.language,
        tone: draft.tone,
        forceTemplate: forceTemplate || aiUnavailable,
        forceRegenerate: true,
      })
      .then((updated) => {
        setLocalBodyEdits((prev) =>
          Object.fromEntries(Object.entries(prev).filter(([key]) => key !== draft.id)),
        );
        if (updated.source === 'template' && updated.errorReason && !forceTemplate) {
          // Asked for AI but got a template: say why, or it looks like nothing happened.
          pushToast({
            variant: 'error',
            title: 'AI could not write this one, used a template instead',
            description: updated.errorReason,
          });
          return;
        }
        pushToast({
          variant: 'success',
          title: updated.source === 'template' ? 'Template applied' : 'New message written by AI',
        });
      })
      .catch((err: unknown) => handleApiError(err, 'Generation failed'));
  };

  const handleBatchGenerate = () => {
    const selectedDrafts = drafts.filter((d) => selectedQueueIds.has(d.id));
    if (selectedDrafts.length === 0) return;

    void mutations.generateBatch
      .mutateAsync({
        leadIds: selectedDrafts.map((d) => d.leadId),
        language: selectedDrafts[0]?.language ?? 'English',
        tone: selectedDrafts[0]?.tone ?? 'Friendly',
        forceTemplate: aiUnavailable,
      })
      .then((results) => {
        const failedMap: Record<string, string> = {};
        let okCount = 0;
        for (const r of results) {
          if (r.success) okCount += 1;
          else if (r.errorReason) failedMap[r.leadId] = r.errorReason;
        }
        setBatchFailedReasons(failedMap);
        pushToast({
          variant: 'info',
          title: `Batch complete: ${okCount}/${results.length} succeeded`,
          description: 'Review and approve drafts manually before sending.',
        });
      })
      .catch((err: unknown) => handleApiError(err, 'Batch generation failed'));
  };

  const insertVariableChip = (variable: string) => {
    if (!activeDraft || activeDraft.approvalStatus === 'approved') return;
    const separator = currentEditorBody.endsWith(' ') || currentEditorBody === '' ? '' : ' ';
    setLocalBodyEdits((prev) => ({
      ...prev,
      [activeDraft.id]: `${currentEditorBody}${separator}${variable}`,
    }));
  };

  const openCreateTemplate = () => {
    setTplName('');
    setTplCategory(BUSINESS_CATEGORIES[0]?.label ?? 'Restaurants');
    setTplLanguage('English');
    setTplTone('Friendly');
    setTplBody(
      "Hi *{{business_name}}*! I noticed you don't have a website yet. I build simple, mobile-friendly sites with {{features}}, so new customers can find you and message you on WhatsApp.\n\nShall I make a free sample for you?\n\nReply STOP to opt out.",
    );
    setTemplateModalOpen(true);
  };

  const saveTemplate = () => {
    if (!tplName.trim() || !tplBody.trim()) {
      pushToast({ variant: 'error', title: 'Template name and body are required' });
      return;
    }
    void mutations.createTemplate
      .mutateAsync({
        name: tplName.trim(),
        category: tplCategory,
        language: tplLanguage,
        tone: tplTone,
        body: tplBody,
      })
      .then(() => {
        setTemplateModalOpen(false);
        pushToast({ variant: 'success', title: 'Template created' });
      })
      .catch((err: unknown) => handleApiError(err, 'Could not save template'));
  };

  const loading = viewState === 'loading' || isLoading;
  const isAuthError =
    queryError instanceof NormalizedApiError &&
    (queryError.code === 'UNAUTHORIZED' || queryError.code === 'SESSION_EXPIRED');
  const error = viewState === 'error' || isError;
  const empty = viewState === 'empty';
  const isLocked = activeDraft?.approvalStatus === 'approved';

  return (
    <div className="space-y-5">
      <PageHeader
        title="Message Studio"
        description="Draft, personalize, and manually approve website proposals before WhatsApp outreach."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isAuthError && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Lock className="h-3.5 w-3.5" />}
                onClick={() => setAuthOpen(true)}
              >
                Sign in
              </Button>
            )}
            <div className="flex items-center gap-2 rounded-lg border border-status-amber-border bg-status-amber-bg px-3 py-1.5 text-xs font-medium text-status-amber-fg">
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Messages are never sent automatically.</span>
            </div>
          </div>
        }
      />

      {aiUnavailable && !error && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-status-amber-border bg-status-amber-bg px-4 py-3 text-sm text-status-amber-fg"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Gemini AI unavailable or quota exhausted</p>
              <p className="text-xs opacity-90">
                Pre-approved fallback templates are active automatically so you can continue
                preparing proposals.
              </p>
            </div>
          </div>
          {activeDraft && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleRegenerate(activeDraft, true)}
            >
              Apply template to current draft
            </Button>
          )}
        </div>
      )}

      <Tabs
        activeId={mainTab}
        onChange={setMainTab}
        items={[
          { id: 'queue', label: 'Message Queue', count: drafts.length },
          { id: 'templates', label: 'Template Manager', count: templates.length },
        ]}
      />

      {error ? (
        <ErrorState
          title={isAuthError ? 'Sign in to access Message Studio' : 'Could not load Message Studio'}
          message={
            isAuthError
              ? 'Authenticate with your workspace credentials to draft and approve messages.'
              : 'Drafts and templates failed to load. Retry or check backend connection.'
          }
          technicalDetail={
            queryError instanceof Error ? queryError.message : 'GET /api/studio/dataset failed'
          }
          onRetry={() => {
            setViewState('normal');
            if (isAuthError) setAuthOpen(true);
            else void refetch();
          }}
        />
      ) : mainTab === 'templates' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-text-muted">
              Reusable templates work offline and act as instant fallback when Gemini quota is
              reached.
            </p>
            <Button
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={openCreateTemplate}
            >
              New template
            </Button>
          </div>

          {templates.length === 0 ? (
            <EmptyState
              title="No saved templates yet"
              description="Create a reusable template in English, Hindi, or Gujarati for offline and fallback outreach."
              actionLabel="New template"
              onAction={openCreateTemplate}
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {templates.map((tpl) => (
                <Card key={tpl.id} className="flex flex-col justify-between p-5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-semibold text-text">{tpl.name}</h3>
                        <p className="mt-0.5 text-xs text-text-muted">
                          {tpl.category} • {tpl.language} • {tpl.tone}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {tpl.isDefault && <Badge tone="indigo">Default</Badge>}
                        {tpl.whatsappTemplateApproved ? (
                          <Badge tone="emerald">Meta Approved</Badge>
                        ) : (
                          <Badge tone="amber">Local Draft</Badge>
                        )}
                      </div>
                    </div>
                    <p className="mt-3 whitespace-pre-wrap rounded-lg border border-border bg-canvas p-3 text-xs text-text">
                      {tpl.body}
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-end gap-1.5 border-t border-border pt-3">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Duplicate ${tpl.name}`}
                      onClick={() => {
                        void mutations.createTemplate
                          .mutateAsync({
                            name: `${tpl.name} (Copy)`,
                            category: tpl.category,
                            language: tpl.language,
                            tone: tpl.tone,
                            body: tpl.body,
                          })
                          .then(() =>
                            pushToast({ variant: 'success', title: 'Template duplicated' }),
                          )
                          .catch((err: unknown) => handleApiError(err, 'Duplicate failed'));
                      }}
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete ${tpl.name}`}
                      onClick={() => setDeleteTemplateTarget(tpl)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-danger" aria-hidden="true" />
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Skeleton className="h-[460px] lg:col-span-3" />
          <Skeleton className="h-[460px] lg:col-span-5" />
          <Skeleton className="h-[460px] lg:col-span-4" />
        </div>
      ) : empty || drafts.length === 0 ? (
        <EmptyState
          title="No messages in your studio queue"
          description={
            undraftedLeads.length > 0
              ? `You have ${undraftedLeads.length} saved lead${undraftedLeads.length === 1 ? '' : 's'} ready for tailored Gemini AI or template proposals.`
              : 'Find and save businesses first, then draft tailored proposals here.'
          }
          actionLabel={undraftedLeads.length > 0 ? 'Pick leads to draft' : 'View My Leads'}
          onAction={() => {
            setViewState('normal');
            if (undraftedLeads.length > 0) {
              setSelectedNewLeadIds(new Set(undraftedLeads.slice(0, 5).map((l) => l.id)));
              setAddLeadsOpen(true);
            } else {
              void navigate('/leads');
            }
          }}
          secondaryAction={
            undraftedLeads.length > 0 ? (
              <Button variant="secondary" onClick={() => void navigate('/leads')}>
                Open My Leads
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-center justify-between gap-3 p-3.5">
            <Checkbox
              checked={
                filteredQueue.length > 0 && filteredQueue.every((d) => selectedQueueIds.has(d.id))
              }
              onChange={(checked) => {
                if (checked) {
                  setSelectedQueueIds(new Set(filteredQueue.map((d) => d.id)));
                } else {
                  setSelectedQueueIds(new Set());
                }
              }}
              label="Select all in queue"
            />
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Sparkles className="h-4 w-4" />}
              disabled={selectedQueueIds.size === 0 || mutations.generateBatch.isPending}
              disabledReason="Select one or more leads in the left queue first"
              loading={mutations.generateBatch.isPending}
              onClick={handleBatchGenerate}
            >
              Generate for {selectedQueueIds.size} selected
            </Button>
          </Card>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-3 flex flex-col max-h-[660px]">
              <div className="border-b border-border p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                    Lead Queue ({filteredQueue.length})
                  </p>
                  {undraftedLeads.length > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      leftIcon={<Plus className="h-3.5 w-3.5" />}
                      onClick={() => {
                        setSelectedNewLeadIds(new Set());
                        setAddLeadsOpen(true);
                      }}
                    >
                      Add ({undraftedLeads.length})
                    </Button>
                  )}
                </div>
                <Select
                  aria-label="Filter queue by approval status"
                  value={queueFilter}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (
                      v === 'ALL' ||
                      v === 'pending_generation' ||
                      v === 'awaiting_approval' ||
                      v === 'approved'
                    ) {
                      setQueueFilter(v);
                    }
                  }}
                  options={[
                    { value: 'ALL', label: 'All queue items' },
                    { value: 'pending_generation', label: 'To generate' },
                    { value: 'awaiting_approval', label: 'Awaiting approval' },
                    { value: 'approved', label: 'Approved' },
                  ]}
                />
              </div>

              <div className="flex-1 divide-y divide-border overflow-y-auto">
                {filteredQueue.map((item) => {
                  const isActive = activeDraft?.id === item.id;
                  const failReason = batchFailedReasons[item.leadId] ?? item.errorReason;
                  return (
                    <div
                      key={item.id}
                      onClick={() => setActiveDraftId(item.id)}
                      className={cn(
                        'flex items-start gap-2.5 p-3 cursor-pointer transition-colors duration-fast',
                        isActive ? 'bg-primary-soft/60' : 'hover:bg-surface-subtle/60',
                      )}
                    >
                      <div onClick={(e) => e.stopPropagation()} className="pt-0.5">
                        <Checkbox
                          checked={selectedQueueIds.has(item.id)}
                          onChange={(checked) => {
                            setSelectedQueueIds((prev) => {
                              const next = new Set(prev);
                              if (checked) next.add(item.id);
                              else next.delete(item.id);
                              return next;
                            });
                          }}
                          ariaLabel={`Select ${item.businessName}`}
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <p className="truncate text-sm font-medium text-text">
                          {item.businessName}
                        </p>
                        <p className="truncate text-xs text-text-muted">
                          {item.city} • {item.language}
                        </p>
                        <StatusPill kind="approval" status={item.approvalStatus} />
                        {failReason && <p className="text-[11px] text-danger">{failReason}</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            <Card className="lg:col-span-5">
              {activeDraft && (
                <>
                  <CardHeader className="border-b border-border pb-4">
                    <div className="min-w-0">
                      <CardTitle className="truncate">{activeDraft.businessName}</CardTitle>
                      <p className="mt-0.5 text-xs text-text-muted">
                        {activeDraft.category} • {activeDraft.city}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge tone={activeDraft.source === 'ai' ? 'violet' : 'teal'}>
                        {activeDraft.source === 'ai' ? (
                          <span className="inline-flex items-center gap-1">
                            <Bot className="h-3 w-3" aria-hidden="true" /> AI
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <FileText className="h-3 w-3" aria-hidden="true" /> Template
                          </span>
                        )}
                      </Badge>
                      <span className="text-xs text-text-muted">
                        {formatRelativeTime(activeDraft.generatedAt)}
                      </span>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4 pt-4">
                    {isLocked && (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-status-emerald-border bg-status-emerald-bg px-3 py-2 text-xs text-status-emerald-fg">
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          Approved and locked for campaign use
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            void mutations.unapproveDraft
                              .mutateAsync(activeDraft.id)
                              .catch((err: unknown) => handleApiError(err, 'Could not unapprove'));
                          }}
                          className="inline-flex items-center gap-1 font-semibold underline"
                        >
                          <Unlock className="h-3 w-3" aria-hidden="true" />
                          Unapprove
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Select
                        label="Language"
                        disabled={isLocked}
                        value={activeDraft.language}
                        onChange={(e) => {
                          const parsed = MessageLanguageEnum.safeParse(e.target.value);
                          if (parsed.success) {
                            void mutations.updateDraft
                              .mutateAsync({
                                draftId: activeDraft.id,
                                payload: { language: parsed.data },
                              })
                              .catch((err: unknown) =>
                                handleApiError(err, 'Language update failed'),
                              );
                          }
                        }}
                        options={[
                          { value: 'English', label: 'English' },
                          { value: 'Hindi', label: 'Hindi' },
                          { value: 'Gujarati', label: 'Gujarati' },
                        ]}
                      />
                      <Select
                        label="Tone"
                        disabled={isLocked}
                        value={activeDraft.tone}
                        onChange={(e) => {
                          const parsed = MessageToneEnum.safeParse(e.target.value);
                          if (parsed.success) {
                            void mutations.updateDraft
                              .mutateAsync({
                                draftId: activeDraft.id,
                                payload: { tone: parsed.data },
                              })
                              .catch((err: unknown) => handleApiError(err, 'Tone update failed'));
                          }
                        }}
                        options={[
                          { value: 'Friendly', label: 'Friendly' },
                          { value: 'Professional', label: 'Professional' },
                        ]}
                      />
                    </div>

                    <div>
                      <span className="mb-1.5 block text-xs font-medium text-text-muted">
                        Insert variable chips:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {TEMPLATE_VARIABLES.map((variable) => (
                          <button
                            key={variable}
                            type="button"
                            disabled={isLocked}
                            onClick={() => insertVariableChip(variable)}
                            className="rounded-md border border-border bg-canvas px-2 py-1 text-xs font-mono text-text hover:border-primary hover:text-primary disabled:opacity-50"
                          >
                            {variable}
                          </button>
                        ))}
                      </div>
                    </div>

                    <Textarea
                      label="Proposal message"
                      rows={7}
                      disabled={isLocked}
                      value={currentEditorBody}
                      onChange={(e) =>
                        setLocalBodyEdits((prev) => ({
                          ...prev,
                          [activeDraft.id]: e.target.value,
                        }))
                      }
                      showCharCount
                      maxLength={700}
                      placeholder="Click Regenerate or Use template to draft a proposal..."
                    />

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={mutations.generateOne.isPending}
                        disabled={isLocked || aiUnavailable}
                        disabledReason={
                          aiUnavailable
                            ? 'Gemini unavailable — use template instead'
                            : 'Unapprove message to edit or regenerate'
                        }
                        leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                        onClick={() => handleRegenerate(activeDraft, false)}
                      >
                        Regenerate
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={mutations.generateOne.isPending}
                        disabled={isLocked}
                        leftIcon={<FileText className="h-3.5 w-3.5" />}
                        onClick={() => handleRegenerate(activeDraft, true)}
                      >
                        Use template
                      </Button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={isLocked}
                          onClick={() => {
                            void mutations.updateDraft
                              .mutateAsync({
                                draftId: activeDraft.id,
                                payload: { approvalStatus: 'rejected' },
                              })
                              .then(() =>
                                pushToast({ variant: 'info', title: 'Draft marked rejected' }),
                              )
                              .catch((err: unknown) => handleApiError(err, 'Reject failed'));
                          }}
                        >
                          Reject
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={isLocked}
                          onClick={() => {
                            void mutations.updateDraft
                              .mutateAsync({
                                draftId: activeDraft.id,
                                payload: {
                                  body: currentEditorBody,
                                  approvalStatus: 'draft',
                                },
                              })
                              .then(() =>
                                pushToast({ variant: 'success', title: 'Saved as draft' }),
                              )
                              .catch((err: unknown) => handleApiError(err, 'Save draft failed'));
                          }}
                        >
                          Save draft
                        </Button>
                      </div>
                      <Button
                        variant="primary"
                        loading={mutations.approveDraft.isPending}
                        disabled={isLocked || !currentEditorBody.trim()}
                        disabledReason={
                          !currentEditorBody.trim() ? 'Draft cannot be empty' : undefined
                        }
                        leftIcon={<CheckCircle2 className="h-4 w-4" />}
                        onClick={() => {
                          const approveAction =
                            localBodyEdits[activeDraft.id] !== undefined
                              ? mutations.updateDraft
                                  .mutateAsync({
                                    draftId: activeDraft.id,
                                    payload: { body: currentEditorBody },
                                  })
                                  .then(() => mutations.approveDraft.mutateAsync(activeDraft.id))
                              : mutations.approveDraft.mutateAsync(activeDraft.id);

                          void approveAction
                            .then(() => {
                              pushToast({
                                variant: 'success',
                                title: 'Message approved',
                                description: `${activeDraft.businessName} is ready for outreach.`,
                              });
                            })
                            .catch((err: unknown) => handleApiError(err, 'Approve failed'));
                        }}
                      >
                        {isLocked ? 'Approved' : 'Approve'}
                      </Button>
                    </div>

                    <div className="space-y-1.5 rounded-lg border border-border bg-canvas p-3">
                      <Button
                        variant="primary"
                        className="w-full"
                        loading={mutations.markSent.isPending}
                        disabled={
                          !activeDraftPhone || activeLeadOptedOut || !resolvedPreviewText.trim()
                        }
                        disabledReason={
                          !activeDraftPhone
                            ? 'This business has no usable phone number'
                            : activeLeadOptedOut
                              ? 'This business opted out of messages'
                              : 'Message cannot be empty'
                        }
                        leftIcon={<Send className="h-4 w-4" />}
                        onClick={() => handleSendOnWhatsApp(activeDraft)}
                      >
                        Send on WhatsApp
                      </Button>
                      <p className="text-xs text-text-muted">
                        {activeDraftPhone
                          ? `Opens your WhatsApp with this message typed for +${activeDraftPhone}. Tap Send there.`
                          : 'No phone number for this business, so it cannot be messaged.'}
                      </p>
                    </div>
                  </CardContent>
                </>
              )}
            </Card>

            <div className="lg:col-span-4 space-y-4">
              {activeDraft && (
                <>
                  <WhatsAppPreview
                    businessName={activeDraft.businessName}
                    message={resolvedPreviewText}
                  />

                  <Card className="p-4 space-y-3">
                    <h3 className="text-sm font-semibold text-text">
                      Mapped Category Features (Zero AI tokens)
                    </h3>
                    <p className="text-xs text-text-muted">
                      Automatically mapped from <strong>{activeDraft.category}</strong> config:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        CATEGORY_FEATURES_MAP[activeDraft.category] ?? activeDraft.suggestedFeatures
                      ).map((feat) => (
                        <Badge key={feat} tone="slate">
                          {feat}
                        </Badge>
                      ))}
                    </div>
                    <p className="text-[11px] text-text-muted border-t border-border pt-2.5">
                      Guardrail: No invented ratings, pricing, or years in business. Always includes
                      a clear STOP opt-out line.
                    </p>
                  </Card>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <Modal
        open={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        title="Create Reusable Template"
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setTemplateModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={mutations.createTemplate.isPending}
              onClick={saveTemplate}
            >
              Save template
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Template name"
            value={tplName}
            onChange={(e) => setTplName(e.target.value)}
            placeholder="e.g. Salon Website Intro (EN)"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Select
              label="Category"
              value={tplCategory}
              onChange={(e) => setTplCategory(e.target.value)}
              options={BUSINESS_CATEGORIES.map((c) => ({ value: c.label, label: c.label }))}
            />
            <Select
              label="Language"
              value={tplLanguage}
              onChange={(e) => {
                const parsed = MessageLanguageEnum.safeParse(e.target.value);
                if (parsed.success) setTplLanguage(parsed.data);
              }}
              options={[
                { value: 'English', label: 'English' },
                { value: 'Hindi', label: 'Hindi' },
                { value: 'Gujarati', label: 'Gujarati' },
              ]}
            />
            <Select
              label="Tone"
              value={tplTone}
              onChange={(e) => {
                const parsed = MessageToneEnum.safeParse(e.target.value);
                if (parsed.success) setTplTone(parsed.data);
              }}
              options={[
                { value: 'Friendly', label: 'Friendly' },
                { value: 'Professional', label: 'Professional' },
              ]}
            />
          </div>
          <Textarea
            label="Template body"
            rows={5}
            value={tplBody}
            onChange={(e) => setTplBody(e.target.value)}
            showCharCount
            helperText="Supports {{business_name}}, {{city}}, and {{features}}."
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTemplateTarget)}
        onClose={() => setDeleteTemplateTarget(null)}
        onConfirm={() => {
          if (deleteTemplateTarget) {
            void mutations.deleteTemplate
              .mutateAsync(deleteTemplateTarget.id)
              .then(() => {
                setDeleteTemplateTarget(null);
                pushToast({ variant: 'info', title: 'Template deleted' });
              })
              .catch((err: unknown) => handleApiError(err, 'Delete failed'));
          }
        }}
        title="Delete template?"
        description={`Are you sure you want to delete "${deleteTemplateTarget?.name ?? ''}"?`}
        confirmLabel="Delete"
      />

      <Modal
        open={addLeadsOpen}
        onClose={() => setAddLeadsOpen(false)}
        title="Draft Proposals for Saved Leads"
        description="Pick saved leads from your workspace to generate personalized proposals right away."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddLeadsOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={mutations.generateBatch.isPending}
              disabled={selectedNewLeadIds.size === 0}
              leftIcon={<Sparkles className="h-4 w-4" />}
              onClick={() => {
                const ids = Array.from(selectedNewLeadIds).slice(0, 25);
                void mutations.generateBatch
                  .mutateAsync({
                    leadIds: ids,
                    language: pickerLanguage,
                    tone: pickerTone,
                    forceTemplate: aiUnavailable,
                  })
                  .then((results) => {
                    const firstOk = results.find((r) => r.success && r.draft);
                    if (firstOk?.draft) {
                      setActiveDraftId(firstOk.draft.id);
                    }
                    setAddLeadsOpen(false);
                    pushToast({
                      variant: 'success',
                      title: `Prepared ${results.filter((r) => r.success).length} proposal draft(s)`,
                    });
                  })
                  .catch((err: unknown) => handleApiError(err, 'Could not generate drafts'));
              }}
            >
              Generate ({selectedNewLeadIds.size})
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Language"
              value={pickerLanguage}
              onChange={(e) => {
                const parsed = MessageLanguageEnum.safeParse(e.target.value);
                if (parsed.success) setPickerLanguage(parsed.data);
              }}
              options={[
                { value: 'English', label: 'English' },
                { value: 'Hindi', label: 'Hindi' },
                { value: 'Gujarati', label: 'Gujarati' },
              ]}
            />
            <Select
              label="Tone"
              value={pickerTone}
              onChange={(e) => {
                const parsed = MessageToneEnum.safeParse(e.target.value);
                if (parsed.success) setPickerTone(parsed.data);
              }}
              options={[
                { value: 'Friendly', label: 'Friendly' },
                { value: 'Professional', label: 'Professional' },
              ]}
            />
          </div>

          <div className="max-h-64 divide-y divide-border overflow-y-auto rounded-lg border border-border">
            {undraftedLeads.map((lead) => (
              <div
                key={lead.id}
                className="flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-surface-subtle/60"
              >
                <Checkbox
                  checked={selectedNewLeadIds.has(lead.id)}
                  onChange={(checked) => {
                    setSelectedNewLeadIds((prev) => {
                      const next = new Set(prev);
                      if (checked) next.add(lead.id);
                      else next.delete(lead.id);
                      return next;
                    });
                  }}
                  label={lead.name}
                />
                <span className="shrink-0 text-xs text-text-muted">
                  {lead.city} • {lead.category}
                </span>
              </div>
            ))}
          </div>
        </div>
      </Modal>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={() => void refetch()}
      />
    </div>
  );
}
