import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ShieldCheck, Sparkles } from 'lucide-react';
import type { Campaign } from '@lead-finder/shared';
import {
  Button,
  Checkbox,
  Input,
  Modal,
  Select,
  StatusPill,
  Stepper,
  Textarea,
  useToast,
} from '@/components/ui';
import { useLeadsQuery, useSavedListsQuery } from '@/features/leads/api/leadsApi';
import { useStudioDataset, useStudioMutations } from '@/features/studio/api/studioApi';
import { ELIGIBILITY_STATUS_MAP } from '@/lib/statusMap';
import { useCampaignMutations } from '../api/campaignsApi';

const WIZARD_STEPS = [
  { id: 'basics', title: 'Basics', description: 'Name & goal' },
  { id: 'leads', title: 'Select leads', description: 'Consent filter' },
  { id: 'messages', title: 'Messages', description: 'Review & approve' },
  { id: 'schedule', title: 'Schedule', description: 'Window & cap' },
  { id: 'confirm', title: 'Confirm', description: 'Final check' },
] as const;

export interface CampaignWizardModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (campaign: Campaign) => void;
}

export function CampaignWizardModal({ open, onClose, onCreated }: CampaignWizardModalProps) {
  const { pushToast } = useToast();
  const leadsQuery = useLeadsQuery({ page: 1, pageSize: 100 });
  const listsQuery = useSavedListsQuery();
  const studioQuery = useStudioDataset();
  const studioMutations = useStudioMutations();
  const { createCampaign } = useCampaignMutations();

  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [nameError, setNameError] = useState<string | undefined>();

  const [sourceListId, setSourceListId] = useState<string>('ALL');
  const [selectedLeadIds, setSelectedLeadIds] = useState<Set<string>>(() => new Set());

  const [sendMode, setSendMode] = useState<'now' | 'later'>('now');
  const [scheduledFor, setScheduledFor] = useState('2026-12-10T10:00');
  const [dailyLimit, setDailyLimit] = useState(25);
  const [windowStart, setWindowStart] = useState('10:00');
  const [windowEnd, setWindowEnd] = useState('18:00');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [confirmConsent, setConfirmConsent] = useState(false);

  const allLeads = useMemo(() => leadsQuery.data?.items ?? [], [leadsQuery.data?.items]);
  const savedLists = listsQuery.data ?? [];
  const drafts = useMemo(() => studioQuery.data?.drafts ?? [], [studioQuery.data?.drafts]);

  const availableLeads = useMemo(() => {
    if (sourceListId === 'ALL') return allLeads;
    return allLeads.filter((l) => l.listIds.includes(sourceListId));
  }, [allLeads, sourceListId]);

  const selectedLeads = useMemo(
    () => allLeads.filter((l) => selectedLeadIds.has(l.id)),
    [allLeads, selectedLeadIds],
  );

  const eligibleLeads = useMemo(
    () => selectedLeads.filter((l) => l.eligibility === 'ELIGIBLE'),
    [selectedLeads],
  );

  const ineligibleLeads = useMemo(
    () => selectedLeads.filter((l) => l.eligibility !== 'ELIGIBLE'),
    [selectedLeads],
  );

  const draftByLeadId = useMemo(() => new Map(drafts.map((d) => [d.leadId, d])), [drafts]);

  const pendingApprovalCount = useMemo(
    () =>
      eligibleLeads.filter((l) => draftByLeadId.get(l.id)?.approvalStatus !== 'approved').length,
    [eligibleLeads, draftByLeadId],
  );

  const resetAndClose = () => {
    setStep(0);
    setName('');
    setDescription('');
    setNameError(undefined);
    setConfirmConsent(false);
    onClose();
  };

  const handleNext = () => {
    if (step === 0) {
      if (name.trim().length < 3) {
        setNameError('Campaign name must be at least 3 characters.');
        return;
      }
      setNameError(undefined);
    }
    if (step === 1 && selectedLeadIds.size === 0) {
      pushToast({ variant: 'error', title: 'Select at least one lead to continue' });
      return;
    }
    setStep((s) => Math.min(s + 1, WIZARD_STEPS.length - 1));
  };

  const handleLaunch = () => {
    if (!confirmConsent) {
      pushToast({
        variant: 'error',
        title: 'Consent confirmation required',
        description: 'Confirm that selected eligible contacts have valid consent.',
      });
      return;
    }

    void createCampaign
      .mutateAsync({
        name: name.trim(),
        description: description.trim() || 'Manual approval outreach campaign',
        sourceListId: sourceListId === 'ALL' ? null : sourceListId,
        selectedLeadIds: Array.from(selectedLeadIds),
        sendMode,
        scheduledFor: sendMode === 'later' ? scheduledFor : null,
        dailyLimit,
        sendingWindowStart: windowStart,
        sendingWindowEnd: windowEnd,
        timezone,
        confirmConsent: true,
      })
      .then((created) => {
        onCreated?.(created);
        pushToast({
          variant: 'success',
          title: `Campaign "${created.name}" created`,
          description: `${created.counts.eligible} eligible leads queued (${created.counts.ineligible} ineligible excluded).`,
        });
        resetAndClose();
      })
      .catch((err: unknown) => {
        pushToast({
          variant: 'error',
          title: 'Could not create campaign',
          description: err instanceof Error ? err.message : 'Unexpected server error.',
        });
      });
  };

  return (
    <Modal
      open={open}
      onClose={resetAndClose}
      title="Create Outreach Campaign"
      description="Step-by-step setup with eligibility verification and consent confirmation."
      size="xl"
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <Button
            variant="secondary"
            onClick={() => (step === 0 ? resetAndClose() : setStep((s) => s - 1))}
          >
            {step === 0 ? 'Cancel' : 'Back'}
          </Button>
          {step < WIZARD_STEPS.length - 1 ? (
            <Button variant="primary" onClick={handleNext}>
              Continue
            </Button>
          ) : (
            <Button
              variant="primary"
              loading={createCampaign.isPending}
              disabled={!confirmConsent || eligibleLeads.length === 0}
              disabledReason={
                eligibleLeads.length === 0
                  ? 'At least 1 eligible lead is required'
                  : 'Confirm contact consent checkbox above'
              }
              onClick={handleLaunch}
            >
              {sendMode === 'now' ? 'Launch campaign' : 'Schedule campaign'}
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-6">
        <Stepper steps={WIZARD_STEPS} currentStepIndex={step} onStepClick={setStep} />

        {step === 0 && (
          <div className="space-y-4">
            <Input
              label="Campaign name"
              placeholder="e.g. Surat Cafes & Restaurants Dec"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (nameError) setNameError(undefined);
              }}
              error={nameError}
            />
            <Textarea
              label="Description & target notes"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the target city, category, or offer..."
              showCharCount
              maxLength={300}
            />
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="w-full sm:w-72">
                <Select
                  label="Filter by saved list"
                  value={sourceListId}
                  onChange={(e) => setSourceListId(e.target.value)}
                  options={[
                    { value: 'ALL', label: 'All saved leads' },
                    ...savedLists.map((l) => ({ value: l.id, label: l.name })),
                  ]}
                />
              </div>
              <div className="flex items-center gap-3 text-xs">
                <span className="rounded-full bg-status-green-bg px-2.5 py-1 font-medium text-status-green-fg">
                  Eligible: {eligibleLeads.length}
                </span>
                <span className="rounded-full bg-status-amber-bg px-2.5 py-1 font-medium text-status-amber-fg">
                  Ineligible: {ineligibleLeads.length}
                </span>
              </div>
            </div>

            {availableLeads.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-text-muted">
                No leads saved yet. Discover and save leads before creating a campaign.
              </p>
            ) : (
              <div className="max-h-60 overflow-y-auto rounded-xl border border-border divide-y divide-border">
                {availableLeads.map((lead) => {
                  const checked = selectedLeadIds.has(lead.id);
                  return (
                    <label
                      key={lead.id}
                      className="flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-surface-subtle/60"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Checkbox
                          checked={checked}
                          onChange={(isChecked) => {
                            setSelectedLeadIds((prev) => {
                              const next = new Set(prev);
                              if (isChecked) next.add(lead.id);
                              else next.delete(lead.id);
                              return next;
                            });
                          }}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-text">{lead.name}</p>
                          <p className="text-xs text-text-muted">
                            {lead.city} • {lead.category}
                          </p>
                        </div>
                      </div>
                      <StatusPill kind="eligibility" status={lead.eligibility} />
                    </label>
                  );
                })}
              </div>
            )}

            {ineligibleLeads.length > 0 && (
              <div className="rounded-xl border border-status-amber-border bg-status-amber-bg p-3.5 text-xs text-status-amber-fg space-y-1.5">
                <p className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  {ineligibleLeads.length} ineligible lead(s) will NOT be messaged:
                </p>
                <ul className="list-disc pl-5 space-y-0.5">
                  {ineligibleLeads.map((lead) => (
                    <li key={lead.id}>
                      <strong>{lead.name}</strong> —{' '}
                      {ELIGIBILITY_STATUS_MAP[lead.eligibility].tooltip}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-canvas p-3.5 text-sm">
              <span>
                Eligible leads: <strong>{eligibleLeads.length}</strong> • Pending approval:{' '}
                <strong className="text-warning">{pendingApprovalCount}</strong>
              </span>
              {pendingApprovalCount > 0 && (
                <Button
                  variant="secondary"
                  size="sm"
                  loading={studioMutations.generateBatch.isPending}
                  leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                  onClick={() => {
                    const needGen = eligibleLeads
                      .filter((l) => !draftByLeadId.get(l.id))
                      .map((l) => l.id);
                    if (needGen.length > 0) {
                      void studioMutations.generateBatch.mutateAsync({
                        leadIds: needGen,
                        language: 'English',
                        tone: 'Friendly',
                      });
                    }
                  }}
                >
                  Generate missing drafts
                </Button>
              )}
            </div>

            <div className="max-h-60 overflow-y-auto rounded-xl border border-border divide-y divide-border">
              {eligibleLeads.map((lead) => {
                const draft = draftByLeadId.get(lead.id);
                const isApproved = draft?.approvalStatus === 'approved';
                return (
                  <div key={lead.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-text">{lead.name}</p>
                      <p className="text-xs text-text-muted">
                        {draft ? `Draft ready (${draft.language})` : 'No draft generated yet'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusPill
                        kind="approval"
                        status={draft?.approvalStatus ?? 'pending_generation'}
                      />
                      {draft && !isApproved && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => void studioMutations.approveDraft.mutateAsync(draft.id)}
                        >
                          Approve
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Start mode"
              value={sendMode}
              onChange={(e) => {
                if (e.target.value === 'now' || e.target.value === 'later') {
                  setSendMode(e.target.value);
                }
              }}
              options={[
                { value: 'now', label: 'Start immediately within sending window' },
                { value: 'later', label: 'Schedule for later date & time' },
              ]}
            />
            {sendMode === 'later' && (
              <Input
                label="Scheduled date & time"
                type="datetime-local"
                value={scheduledFor}
                onChange={(e) => setScheduledFor(e.target.value)}
              />
            )}
            <Input
              label="Daily send limit"
              type="number"
              inputMode="numeric"
              min={1}
              max={250}
              value={dailyLimit}
              onChange={(e) => setDailyLimit(Math.max(1, Number(e.target.value)))}
              helperText="Gentle pacing protects your WhatsApp quality rating."
            />
            <Select
              label="Timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              options={[
                { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST)' },
                { value: 'UTC', label: 'UTC' },
              ]}
            />
            <Input
              label="Window start"
              type="time"
              value={windowStart}
              onChange={(e) => setWindowStart(e.target.value)}
            />
            <Input
              label="Window end"
              type="time"
              value={windowEnd}
              onChange={(e) => setWindowEnd(e.target.value)}
            />
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-border bg-canvas p-3">
                <p className="text-xs text-text-muted">Selected</p>
                <p className="mt-1 text-lg font-semibold text-text tabular-nums">
                  {selectedLeads.length}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-canvas p-3">
                <p className="text-xs text-text-muted">Eligible</p>
                <p className="mt-1 text-lg font-semibold text-success tabular-nums">
                  {eligibleLeads.length}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-canvas p-3">
                <p className="text-xs text-text-muted">Excluded (ineligible)</p>
                <p className="mt-1 text-lg font-semibold text-warning tabular-nums">
                  {ineligibleLeads.length}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-canvas p-3">
                <p className="text-xs text-text-muted">Daily limit</p>
                <p className="mt-1 text-lg font-semibold text-text tabular-nums">
                  {dailyLimit}/day
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-status-emerald-border bg-status-emerald-bg p-4 text-xs text-status-emerald-fg space-y-1">
              <p className="flex items-center gap-1.5 font-semibold">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Compliance Summary
              </p>
              <p>
                Window: {windowStart}–{windowEnd} ({timezone}). Only approved messages for eligible
                contacts will be sent via official WhatsApp Cloud templates.
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface p-4">
              <Checkbox
                checked={confirmConsent}
                onChange={setConfirmConsent}
                label="I confirm these contacts have consented"
                description="Every eligible recipient has a recorded opt-in basis and is not opted out."
              />
            </div>

            {confirmConsent && (
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Ready to {sendMode === 'now' ? 'launch' : 'schedule'}
              </p>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
