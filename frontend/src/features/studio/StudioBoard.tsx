import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileClock, PencilLine, RefreshCw, RotateCcw, Send, Trash2 } from 'lucide-react';
import { MessageLanguageEnum, MessageToneEnum, isLikelyIndianLandline } from '@lead-finder/shared';
import type { LeadStatus, MessageDraft, StudioDatasetResponse } from '@lead-finder/shared';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  EmptyState,
  Select,
  Switch,
  Tabs,
  Textarea,
  useToast,
} from '@/components/ui';
import { demoSiteFor, withDemoLink } from '@/features/demo/demoSites';
import type { useDemoLink } from '@/features/demo/useDemoLink';
import { DateFilter } from '@/components/shared/DateFilter';
import { dateFilterRange } from '@/lib/dateFilter';
import { formatDate } from '@/lib/formatters';
import { toWhatsAppNumber } from '@/lib/whatsapp';
import { platform } from '@/platform';
import { useStudioMutations } from './api/studioApi';

type Bucket = 'ready' | 'draft' | 'sent';

const CONTACTED_STATUSES: ReadonlySet<LeadStatus> = new Set<LeadStatus>([
  'Contacted',
  'Replied',
  'Interested',
  'Not Interested',
  'Converted',
]);

function bucketOf(draft: MessageDraft): Bucket | null {
  if (draft.leadStatus === 'Opted Out') return null;
  if (draft.lastContactedAt || (draft.leadStatus && CONTACTED_STATUSES.has(draft.leadStatus))) {
    return 'sent';
  }
  const held = draft.approvalStatus !== 'awaiting_approval' && draft.approvalStatus !== 'approved';
  return held || !toWhatsAppNumber(draft.phone) ? 'draft' : 'ready';
}

function isLandline(draft: MessageDraft): boolean {
  return isLikelyIndianLandline(toWhatsAppNumber(draft.phone) ?? '');
}

function messageText(draft: MessageDraft): string {
  return draft.body
    .replace(/\{\{business_name\}\}/g, draft.businessName)
    .replace(/\{\{city\}\}/g, draft.city)
    .replace(/\{\{features\}\}/g, draft.suggestedFeatures.slice(0, 3).join(', '))
    .trim();
}

const EMPTY_TEXT: Record<Bucket, { title: string; description: string }> = {
  ready: {
    title: 'Nothing waiting to be sent',
    description: 'Press Auto in the top bar to find businesses and prepare messages.',
  },
  draft: { title: 'No drafts', description: 'Messages you hold back for later appear here.' },
  sent: { title: 'Nothing sent yet', description: 'Businesses you message appear here.' },
};

export function StudioBoard({
  data,
  demoLink,
  onEdit,
  onDelete,
  onError,
}: {
  data: StudioDatasetResponse;
  demoLink: ReturnType<typeof useDemoLink>;
  onEdit: (draftId: string) => void;
  onDelete: (drafts: MessageDraft[]) => void;
  onError: (err: unknown, title: string) => void;
}) {
  const { pushToast } = useToast();
  const mutations = useStudioMutations();
  const [bucket, setBucket] = useState<Bucket>('ready');
  // Hides a card the moment it is sent, before the refreshed list arrives.
  const [justSent, setJustSent] = useState<ReadonlySet<string>>(() => new Set());
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [foundOn, setFoundOn] = useState('ALL');
  const [pickedLocation, setLocation] = useState('ALL');
  const [commonEdit, setCommonEdit] = useState<string | null>(null);

  const common = data.commonMessage;
  // Only locations that were searched and still have businesses here.
  const locations = useMemo(
    () =>
      [...new Set(data.drafts.map((d) => d.location ?? d.city))]
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b)),
    [data.drafts],
  );
  // A location disappears once its last business is deleted.
  const location = locations.includes(pickedLocation) ? pickedLocation : 'ALL';
  const filtered = foundOn !== 'ALL' || location !== 'ALL';
  const buckets = useMemo(() => {
    const groups: Record<Bucket, MessageDraft[]> = { ready: [], draft: [], sent: [] };
    const { createdFrom, createdTo } = dateFilterRange(foundOn);
    for (const draft of data.drafts) {
      // ISO timestamps in UTC compare correctly as text.
      const found = draft.leadCreatedAt ?? '';
      if ((createdFrom && found < createdFrom) || (createdTo && found >= createdTo)) continue;
      if (location !== 'ALL' && (draft.location ?? draft.city) !== location) continue;
      const target = justSent.has(draft.id) ? 'sent' : bucketOf(draft);
      if (target) groups[target].push(draft);
    }
    // Mobiles first: landlines are rarely on WhatsApp.
    groups.ready.sort((a, b) => Number(isLandline(a)) - Number(isLandline(b)));
    return groups;
  }, [data.drafts, justSent, foundOn, location]);
  // Counts everyone: the common message is not limited by the filters.
  const followers = data.drafts.filter(
    (d) => d.usesCommonMessage && d.approvalStatus !== 'approved' && !d.lastContactedAt,
  ).length;

  const send = (draft: MessageDraft) => {
    const text = withDemoLink(messageText(draft), draft, demoLink.baseUrl);
    // Open inside the click, or the browser blocks it as a popup.
    if (!draft.phone || !text || !platform.links.openWhatsAppLink(draft.phone, text)) {
      pushToast({ variant: 'error', title: 'This business has no usable phone number' });
      return;
    }
    setJustSent((prev) => new Set(prev).add(draft.id));
    void mutations.markSent.mutateAsync({ draftId: draft.id, body: text }).catch((err: unknown) => {
      setJustSent((prev) => new Set([...prev].filter((id) => id !== draft.id)));
      onError(err, 'Could not mark this business as contacted');
    });
  };

  const moveTo = (draft: MessageDraft, approvalStatus: 'draft' | 'awaiting_approval') => {
    const unlocked =
      draft.approvalStatus === 'approved'
        ? mutations.unapproveDraft.mutateAsync(draft.id)
        : Promise.resolve();
    void unlocked
      .then(() =>
        mutations.updateDraft.mutateAsync({ draftId: draft.id, payload: { approvalStatus } }),
      )
      .catch((err: unknown) => onError(err, 'Could not move this message'));
  };

  const regenerate = (draft: MessageDraft) => {
    void mutations.generateOne
      .mutateAsync({
        leadId: draft.leadId,
        language: draft.language,
        tone: draft.tone,
        forceTemplate: !data.aiConfigured,
        forceRegenerate: true,
      })
      .then((updated) =>
        pushToast({
          variant: updated.errorReason ? 'info' : 'success',
          title: `New message for ${draft.businessName}`,
          description: updated.errorReason
            ? `AI could not write it, so a built-in message was used. ${updated.errorReason}`
            : undefined,
        }),
      )
      .catch((err: unknown) => onError(err, 'Could not regenerate this message'));
  };

  const saveCommon = (change: { body?: string; language?: string; tone?: string }) => {
    void mutations.updateCommon
      .mutateAsync({
        body: change.body,
        language: MessageLanguageEnum.parse(change.language ?? common?.language ?? 'English'),
        tone: MessageToneEnum.parse(change.tone ?? common?.tone ?? 'Friendly'),
      })
      .then((res) => {
        setCommonEdit(null);
        pushToast({
          variant: res.errorReason ? 'info' : 'success',
          title: `Common message updated for ${res.updatedDrafts} business${res.updatedDrafts === 1 ? '' : 'es'}`,
          description: res.errorReason
            ? `AI could not write it, so a built-in message was used. ${res.errorReason}`
            : undefined,
        });
      })
      .catch((err: unknown) => onError(err, 'Could not update the common message'));
  };

  const list = buckets[bucket];
  // Only cards on screen count, so a filter never hides what will be deleted.
  const selected = list.filter((d) => selectedIds.has(d.id));
  const next = buckets.ready[0];
  const commonBody = commonEdit ?? common?.body ?? '';
  const commonBusy = mutations.updateCommon.isPending;
  const regeneratingLeadId = mutations.generateOne.isPending
    ? mutations.generateOne.variables.leadId
    : null;

  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-4 sm:p-5">
        <div>
          <h2 className="text-base font-bold text-text">Common message</h2>
          <p className="mt-0.5 text-xs text-text-muted">
            {`Used for every business. {{business_name}} becomes each business's name. ${followers} unsent message${followers === 1 ? '' : 's'} follow it.`}
          </p>
        </div>
        <Textarea
          aria-label="Common message"
          rows={5}
          maxLength={1000}
          disabled={commonBusy}
          value={commonBody}
          placeholder="Press Regenerate for all to write one, or type your own."
          onChange={(e) => setCommonEdit(e.target.value)}
        />
        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <Select
            aria-label="Common message language"
            disabled={commonBusy}
            value={common?.language ?? 'English'}
            onChange={(e) => saveCommon({ language: e.target.value })}
            options={MessageLanguageEnum.options.map((v) => ({ value: v, label: v }))}
          />
          <Select
            aria-label="Common message tone"
            disabled={commonBusy}
            value={common?.tone ?? 'Friendly'}
            onChange={(e) => saveCommon({ tone: e.target.value })}
            options={MessageToneEnum.options.map((v) => ({ value: v, label: v }))}
          />
          <Button
            variant="secondary"
            loading={commonBusy}
            leftIcon={<RefreshCw className="h-4 w-4" />}
            onClick={() => saveCommon({})}
          >
            Regenerate for all
          </Button>
          <Button
            disabled={commonBusy || commonEdit === null || commonEdit.trim().length < 5}
            onClick={() => saveCommon({ body: commonBody.trim() })}
          >
            Save for all
          </Button>
        </div>
        <Switch
          checked={demoLink.enabled}
          onChange={demoLink.setEnabled}
          label="Add a sample website link"
          description={
            demoLink.available
              ? "Each message ends with a ready-made sample site that shows the business's name."
              : 'Added only when you send from your live site; customers cannot open a localhost link.'
          }
        />
      </Card>

      <Card className="space-y-3 p-4" role="group" aria-label="Filters">
        <div className="flex min-h-[32px] items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-text">Filters</h2>
          {filtered && (
            <button
              type="button"
              onClick={() => {
                setFoundOn('ALL');
                setLocation('ALL');
              }}
              className="min-h-[32px] text-xs font-semibold text-primary hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <Select
            label="Location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            options={[
              { value: 'ALL', label: 'All locations' },
              ...locations.map((l) => ({ value: l, label: l })),
            ]}
          />
          <DateFilter label="Date found" value={foundOn} onChange={setFoundOn} />
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          activeId={bucket}
          onChange={(id) => {
            if (id === 'ready' || id === 'draft' || id === 'sent') setBucket(id);
          }}
          items={[
            { id: 'ready', label: 'Ready', count: buckets.ready.length },
            { id: 'draft', label: 'Drafts', count: buckets.draft.length },
            { id: 'sent', label: 'Sent', count: buckets.sent.length },
          ]}
        />
        {bucket === 'ready' && next && (
          <Button leftIcon={<Send className="h-4 w-4" />} onClick={() => send(next)}>
            Send next ({buckets.ready.length} left)
          </Button>
        )}
      </div>

      {list.length === 0 ? (
        <EmptyState
          {...(!filtered
            ? EMPTY_TEXT[bucket]
            : {
                title: 'Nothing matches these filters',
                description: 'Choose another location or date, or clear the filters.',
              })}
        />
      ) : (
        <>
          <div className="flex min-h-[40px] flex-wrap items-center justify-between gap-2">
            <Checkbox
              checked={selected.length === list.length}
              indeterminate={selected.length > 0 && selected.length < list.length}
              onChange={(checked) =>
                setSelectedIds(checked ? new Set(list.map((d) => d.id)) : new Set())
              }
              label={`Select all (${list.length})`}
            />
            {selected.length > 0 && (
              <Button
                variant="danger"
                size="sm"
                leftIcon={<Trash2 className="h-4 w-4" />}
                onClick={() => onDelete(selected)}
              >
                Delete {selected.length} selected
              </Button>
            )}
          </div>
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {list.map((draft) => {
              const reachable = Boolean(toWhatsAppNumber(draft.phone));
              return (
                <li key={draft.id}>
                  <Card className="flex h-full flex-col gap-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <Checkbox
                        checked={selectedIds.has(draft.id)}
                        onChange={(checked) =>
                          setSelectedIds((prev) => {
                            const next = new Set(prev);
                            if (checked) next.add(draft.id);
                            else next.delete(draft.id);
                            return next;
                          })
                        }
                        ariaLabel={`Select ${draft.businessName}`}
                      />
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-sm font-bold text-text">
                          {draft.businessName}
                        </h3>
                        <p className="truncate text-xs text-text-muted">
                          {draft.category} · {draft.phone ?? 'No phone'}
                        </p>
                        {draft.leadCreatedAt && (
                          <p className="truncate text-xs text-text-muted">
                            {draft.location ?? draft.city} · Found {formatDate(draft.leadCreatedAt)}
                          </p>
                        )}
                      </div>
                      {!draft.usesCommonMessage && <Badge tone="violet">Own message</Badge>}
                      <button
                        type="button"
                        onClick={() => onDelete([draft])}
                        title="Delete this business"
                        aria-label={`Delete ${draft.businessName}`}
                        className="-mr-2 -mt-2 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors duration-fast hover:bg-danger/10 hover:text-danger"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    {isLandline(draft) && bucket !== 'sent' && (
                      <p className="text-xs font-medium text-status-amber-fg">
                        Looks like a landline, may not be on WhatsApp
                      </p>
                    )}
                    <p className="line-clamp-6 flex-1 whitespace-pre-wrap rounded-xl border border-border bg-canvas p-3 text-xs leading-relaxed text-text">
                      {messageText(draft)}
                    </p>
                    {demoLink.enabled && (
                      <Link
                        to={`/demo/${demoSiteFor(draft.category)}?name=${encodeURIComponent(draft.businessName)}`}
                        target="_blank"
                        className="self-start text-xs font-semibold text-primary hover:underline"
                      >
                        View sample site
                      </Link>
                    )}
                    {bucket === 'sent' ? (
                      <Button
                        variant="secondary"
                        disabled={!reachable}
                        leftIcon={<RotateCcw className="h-4 w-4" />}
                        onClick={() => send(draft)}
                      >
                        Open chat again
                      </Button>
                    ) : (
                      <div className="grid grid-cols-3 gap-2">
                        <Button
                          className="col-span-3"
                          disabled={!reachable}
                          disabledReason="This business has no usable phone number"
                          leftIcon={<Send className="h-4 w-4" />}
                          onClick={() => send(draft)}
                        >
                          Send on WhatsApp
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          className="px-2"
                          loading={regeneratingLeadId === draft.leadId}
                          disabled={mutations.generateOne.isPending}
                          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                          onClick={() => regenerate(draft)}
                        >
                          Regenerate
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          className="px-2"
                          leftIcon={<PencilLine className="h-3.5 w-3.5" />}
                          onClick={() => onEdit(draft.id)}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          className="px-2"
                          disabled={bucket === 'draft' && !reachable}
                          leftIcon={<FileClock className="h-3.5 w-3.5" />}
                          onClick={() =>
                            moveTo(draft, bucket === 'draft' ? 'awaiting_approval' : 'draft')
                          }
                        >
                          {bucket === 'draft' ? 'Ready' : 'Draft'}
                        </Button>
                      </div>
                    )}
                  </Card>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
