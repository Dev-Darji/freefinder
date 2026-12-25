import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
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
import { withDemoLink } from '@/features/demo/demoSites';
import { useDemoLink } from '@/features/demo/useDemoLink';
import { useLeadMutations, useLeadsQuery } from '@/features/leads/api/leadsApi';
import { PageHeader } from '@/components/shared/PageHeader';
import { NormalizedApiError } from '@/lib/apiClient';
import { cn } from '@/lib/cn';
import { formatRelativeTime } from '@/lib/formatters';
import { toWhatsAppNumber } from '@/lib/whatsapp';
import { platform } from '@/platform';
import { useAppUi } from '@/hooks/useAppUi';
import { useStudioDataset, useStudioMutations } from './api/studioApi';
import { StudioBoard } from './StudioBoard';

type QueueFilter = 'ALL' | 'pending_generation' | 'awaiting_approval' | 'approved';

export function MessageStudioPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const { viewState, setViewState, setAwaitingApprovalBadgeCount } = useAppUi();
  const { data, isLoading, isError, error: queryError, refetch } = useStudioDataset();
  const leadsQuery = useLeadsQuery({ page: 1, pageSize: 100 });
  const mutations = useStudioMutations();
  const leadMutations = useLeadMutations();
  const [removeTargets, setRemoveTargets] = useState<MessageDraft[] | null>(null);
  const demoLink = useDemoLink();

  // The board is the everyday view; links to specific leads go straight to the editor.
  const [mainTab, setMainTab] = useState(() =>
    searchParams.has('leadId') || searchParams.has('leadIds') ? 'queue' : 'board',
  );
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('ALL');
  const [activeDraftId, setActiveDraftId] = useState<string>('');
  // Phones show one screen at a time: the lead list, or the message editor.
  const [mobileView, setMobileView] = useState<'list' | 'editor'>(() =>
    searchParams.get('leadId') ? 'editor' : 'list',
  );
  const openDraft = (draftId: string) => {
    setActiveDraftId(draftId);
    setMobileView('editor');
    globalThis.scrollTo({ top: 0, behavior: 'smooth' });
  };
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
          .then((created) => {
            setActiveDraftId(created.id);
            setMobileView('editor');
          })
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
        if (requestedIds.length === 1) setMobileView('editor');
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
    const text = currentEditorBody
      .replace(/\{\{business_name\}\}/g, activeDraft.businessName)
      .replace(/\{\{city\}\}/g, activeDraft.city)
      .replace(/\{\{features\}\}/g, features);
    return withDemoLink(text, activeDraft, demoLink.baseUrl);
  }, [activeDraft, currentEditorBody, demoLink.baseUrl]);

  const activeDraftPhone = toWhatsAppNumber(activeDraft?.phone);
  const activeLeadOptedOut = Boolean(
    activeDraft &&
    leadsQuery.data?.items.some((l) => l.id === activeDraft.leadId && l.leadStatus === 'Opted Out'),
  );

  const removeBusinesses = (targets: readonly MessageDraft[]) => {
    void leadMutations.bulkDelete
      .mutateAsync({ leadIds: targets.map((d) => d.leadId) })
      .then((res) => {
        setRemoveTargets(null);
        setSelectedQueueIds(new Set());
        setMobileView('list');
        pushToast({
          variant: 'info',
          title: `Deleted ${res.deletedCount} business${res.deletedCount === 1 ? '' : 'es'}`,
        });
      })
      .catch((err: unknown) => handleApiError(err, 'Could not delete'));
  };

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
      "Hi *{{business_name}}*! I noticed you don't have a website yet. I build simple, mobile-friendly sites with {{features}}, so new customers can find you and message you on WhatsApp.\n\nShall I make a free sample for you to see?",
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

  // On a phone, an open message gets the whole screen: no page header or tabs above it.
  const editorFocused = mainTab === 'queue' && mobileView === 'editor' && drafts.length > 0;

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        className={cn(editorFocused && 'hidden lg:flex')}
        title="Message Studio"
        description="Write a short proposal for each lead, then send it from your own WhatsApp."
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
            <div className="hidden items-center gap-2 rounded-lg border border-status-amber-border bg-status-amber-bg px-3 py-1.5 text-xs font-medium text-status-amber-fg sm:flex">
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
          {activeDraft && mainTab === 'queue' && (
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

      <div className={cn(editorFocused && 'hidden lg:block')}>
        <Tabs
          activeId={mainTab}
          onChange={setMainTab}
          items={[
            { id: 'board', label: 'Send' },
            { id: 'queue', label: 'Edit messages', count: drafts.length },
            { id: 'templates', label: 'Templates', count: templates.length },
          ]}
        />
      </div>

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
      ) : mainTab === 'board' && data && !loading && !empty ? (
        <StudioBoard
          data={data}
          demoLink={demoLink}
          onEdit={(draftId) => {
            setMainTab('queue');
            openDraft(draftId);
          }}
          onDelete={setRemoveTargets}
          onError={handleApiError}
        />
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
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start lg:gap-5">
          {/* Lead queue: full screen on mobile, left column on desktop */}
          <Card
            className={cn(
              'flex flex-col lg:sticky lg:top-20 lg:col-span-4 lg:max-h-[calc(100dvh-7rem)] xl:col-span-3',
              mobileView === 'editor' && 'hidden lg:flex',
            )}
          >
            <div className="space-y-2.5 border-b border-border p-3">
              <div className="flex items-center justify-between gap-2">
                <Checkbox
                  checked={
                    filteredQueue.length > 0 &&
                    filteredQueue.every((d) => selectedQueueIds.has(d.id))
                  }
                  onChange={(checked) => {
                    setSelectedQueueIds(
                      checked ? new Set(filteredQueue.map((d) => d.id)) : new Set(),
                    );
                  }}
                  label={`Select all (${filteredQueue.length})`}
                />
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
                    Add leads ({undraftedLeads.length})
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
                  { value: 'ALL', label: 'All messages' },
                  { value: 'pending_generation', label: 'To generate' },
                  { value: 'awaiting_approval', label: 'Awaiting approval' },
                  { value: 'approved', label: 'Approved' },
                ]}
              />
            </div>

            <ul className="flex-1 divide-y divide-border lg:overflow-y-auto">
              {filteredQueue.map((item) => {
                const isActive = activeDraft?.id === item.id;
                const failReason = batchFailedReasons[item.leadId] ?? item.errorReason;
                return (
                  <li
                    key={item.id}
                    className={cn(
                      'flex items-center gap-3 px-3 transition-colors duration-fast',
                      isActive ? 'lg:bg-primary-soft/60' : 'hover:bg-surface-subtle/60',
                    )}
                  >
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
                    <button
                      type="button"
                      onClick={() => openDraft(item.id)}
                      aria-current={isActive ? 'true' : undefined}
                      className="flex min-h-[64px] min-w-0 flex-1 items-center gap-2 py-3 text-left"
                    >
                      <span className="min-w-0 flex-1 space-y-1">
                        <span className="block truncate text-sm font-semibold text-text">
                          {item.businessName}
                        </span>
                        <span className="flex flex-wrap items-center gap-1.5">
                          <StatusPill kind="approval" status={item.approvalStatus} />
                          {!toWhatsAppNumber(item.phone) && (
                            <span className="text-[11px] text-text-muted">No phone</span>
                          )}
                        </span>
                        {failReason && (
                          <span className="block text-[11px] text-danger line-clamp-2">
                            {failReason}
                          </span>
                        )}
                      </span>
                      <ChevronRight
                        className="h-4 w-4 shrink-0 text-text-muted lg:hidden"
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                );
              })}
            </ul>

            {selectedQueueIds.size > 0 && (
              <div className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-10 rounded-b-2xl border-t border-border bg-surface/95 p-3 backdrop-blur-xl md:bottom-0">
                <Button
                  variant="primary"
                  className="w-full"
                  leftIcon={<Sparkles className="h-4 w-4" />}
                  disabled={mutations.generateBatch.isPending}
                  loading={mutations.generateBatch.isPending}
                  onClick={handleBatchGenerate}
                >
                  Write messages for {selectedQueueIds.size} selected
                </Button>
                <Button
                  variant="secondary"
                  className="mt-2 w-full text-danger"
                  leftIcon={<Trash2 className="h-4 w-4" />}
                  onClick={() => setRemoveTargets(drafts.filter((d) => selectedQueueIds.has(d.id)))}
                >
                  Delete {selectedQueueIds.size} selected
                </Button>
              </div>
            )}
          </Card>

          {/* Editor: its own screen on mobile, middle column on desktop */}
          <div
            className={cn(
              'lg:col-span-8 xl:col-span-5',
              mobileView === 'list' && 'hidden lg:block',
            )}
          >
            {activeDraft && (
              <Card>
                <div className="flex items-center gap-2 border-b border-border p-3 sm:p-4">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileView('list');
                      setMainTab('board');
                    }}
                    className="-ml-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-text-muted transition-colors duration-fast hover:bg-surface-subtle hover:text-text lg:hidden"
                    aria-label="Back to all messages"
                  >
                    <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-display text-base font-bold text-text sm:text-lg">
                      {activeDraft.businessName}
                    </h2>
                    <p className="truncate text-xs text-text-muted">
                      {activeDraft.category} · {formatRelativeTime(activeDraft.generatedAt)}
                    </p>
                  </div>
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
                  <button
                    type="button"
                    onClick={() => setRemoveTargets([activeDraft])}
                    title="Delete this business"
                    aria-label={`Delete ${activeDraft.businessName}`}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors duration-fast hover:bg-danger/10 hover:text-danger"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="space-y-4 p-4 sm:p-5">
                  {isLocked && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-status-emerald-border bg-status-emerald-bg px-3 py-2 text-xs text-status-emerald-fg">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        Approved. Unapprove to edit.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void mutations.unapproveDraft
                            .mutateAsync(activeDraft.id)
                            .catch((err: unknown) => handleApiError(err, 'Could not unapprove'));
                        }}
                        className="inline-flex min-h-[32px] items-center gap-1 font-semibold underline"
                      >
                        <Unlock className="h-3 w-3" aria-hidden="true" />
                        Unapprove
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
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
                            .catch((err: unknown) => handleApiError(err, 'Language update failed'));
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

                  <Textarea
                    label="Message"
                    rows={6}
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
                    placeholder="Tap New AI message or Use template to write one..."
                  />

                  {!isLocked && currentEditorBody !== activeDraft.body && (
                    <Button
                      className="w-full"
                      loading={mutations.updateDraft.isPending}
                      disabled={!currentEditorBody.trim()}
                      onClick={() => {
                        const { id } = activeDraft;
                        void mutations.updateDraft
                          .mutateAsync({ draftId: id, payload: { body: currentEditorBody } })
                          .then(() =>
                            pushToast({
                              variant: 'success',
                              title: `Saved for ${activeDraft.businessName}`,
                            }),
                          )
                          .catch((err: unknown) => handleApiError(err, 'Save failed'));
                      }}
                    >
                      Save for this business
                    </Button>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="secondary"
                      className="w-full"
                      loading={mutations.generateOne.isPending}
                      disabled={isLocked || aiUnavailable}
                      disabledReason={
                        aiUnavailable
                          ? 'Gemini unavailable — use template instead'
                          : 'Unapprove message to edit or regenerate'
                      }
                      leftIcon={<RefreshCw className="h-4 w-4" />}
                      onClick={() => handleRegenerate(activeDraft, false)}
                    >
                      Regenerate
                    </Button>
                    <Button
                      variant="secondary"
                      className="w-full"
                      loading={mutations.generateOne.isPending}
                      disabled={isLocked}
                      leftIcon={<FileText className="h-4 w-4" />}
                      onClick={() => handleRegenerate(activeDraft, true)}
                    >
                      Use template
                    </Button>
                  </div>

                  <details className="group rounded-xl border border-border bg-canvas">
                    <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 px-3 text-xs font-medium text-text-muted [&::-webkit-details-marker]:hidden">
                      More options
                      <ChevronRight
                        className="h-4 w-4 transition-transform duration-fast group-open:rotate-90"
                        aria-hidden="true"
                      />
                    </summary>
                    <div className="space-y-3 border-t border-border p-3">
                      <div>
                        <span className="mb-1.5 block text-xs font-medium text-text-muted">
                          Insert a variable
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {TEMPLATE_VARIABLES.map((variable) => (
                            <button
                              key={variable}
                              type="button"
                              disabled={isLocked}
                              onClick={() => insertVariableChip(variable)}
                              className="min-h-[36px] rounded-lg border border-border bg-surface px-2.5 py-1 font-mono text-xs text-text hover:border-primary hover:text-primary disabled:opacity-50"
                            >
                              {variable}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={isLocked}
                          onClick={() => {
                            void mutations.updateDraft
                              .mutateAsync({
                                draftId: activeDraft.id,
                                payload: { body: currentEditorBody, approvalStatus: 'draft' },
                              })
                              .then(() =>
                                pushToast({ variant: 'success', title: 'Saved as draft' }),
                              )
                              .catch((err: unknown) => handleApiError(err, 'Save draft failed'));
                          }}
                        >
                          Save draft
                        </Button>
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
                      </div>
                    </div>
                  </details>

                  <p className="text-xs text-text-muted">
                    {activeLeadOptedOut
                      ? 'This business opted out of messages.'
                      : activeDraftPhone
                        ? `Send opens your WhatsApp with this message typed for +${activeDraftPhone}. Tap Send there.`
                        : 'No phone number for this business, so it cannot be messaged.'}
                  </p>
                </div>

                {/* Always-visible actions: above the bottom tab bar on mobile */}
                <div className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-10 grid grid-cols-2 gap-2 rounded-b-2xl border-t border-border bg-surface/95 p-3 backdrop-blur-xl sm:p-4 md:bottom-0">
                  <Button
                    variant="secondary"
                    className="w-full"
                    loading={mutations.approveDraft.isPending}
                    disabled={isLocked || !currentEditorBody.trim()}
                    disabledReason={
                      !currentEditorBody.trim() ? 'Message cannot be empty' : undefined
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
                    WhatsApp
                  </Button>
                </div>
              </Card>
            )}
          </div>

          {/* Preview: wide screens only; the editor already shows the text on smaller ones */}
          <div className="hidden space-y-4 xl:sticky xl:top-20 xl:col-span-4 xl:block">
            {activeDraft && (
              <>
                <WhatsAppPreview
                  businessName={activeDraft.businessName}
                  message={resolvedPreviewText}
                />
                <Card className="space-y-3 p-4">
                  <h3 className="text-sm font-semibold text-text">
                    Website sections for this business
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      CATEGORY_FEATURES_MAP[activeDraft.category] ?? activeDraft.suggestedFeatures
                    ).map((feat) => (
                      <Badge key={feat} tone="slate">
                        {feat}
                      </Badge>
                    ))}
                  </div>
                  <p className="border-t border-border pt-2.5 text-[11px] text-text-muted">
                    Messages stay short and personal: no location, and no invented ratings, prices
                    or years in business.
                  </p>
                </Card>
              </>
            )}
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
        open={Boolean(removeTargets)}
        onClose={() => setRemoveTargets(null)}
        onConfirm={() => removeTargets && removeBusinesses(removeTargets)}
        loading={leadMutations.bulkDelete.isPending}
        title={
          removeTargets?.length === 1
            ? `Delete ${removeTargets[0]?.businessName ?? 'this business'}?`
            : `Delete ${removeTargets?.length ?? 0} businesses?`
        }
        description="This also removes them from My Leads. Searches and Auto will not bring them back. This cannot be undone."
        confirmLabel="Delete"
      />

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
