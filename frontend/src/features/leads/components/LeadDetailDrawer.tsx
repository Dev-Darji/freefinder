import { useState } from 'react';
import {
  Clock,
  ExternalLink,
  MapPin,
  Phone,
  PhoneOff,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ConsentBasisEnum, LEAD_STATUS_TRANSITIONS, LeadStatusEnum } from '@lead-finder/shared';
import type { ConsentBasis, Lead, LeadStatus } from '@lead-finder/shared';
import {
  Button,
  Drawer,
  Input,
  RefreshButton,
  Select,
  StatusPill,
  Tabs,
  Textarea,
  useToast,
} from '@/components/ui';
import { useVerifyWebsiteMutation } from '@/features/discovery/api/discoveryApi';
import { useInvalidateLeads } from '@/features/leads/api/leadsApi';
import { formatRelativeTime } from '@/lib/formatters';
import { platform } from '@/platform';

export interface LeadDetailDrawerProps {
  lead: Lead | null;
  onClose: () => void;
  onUpdateStatus: (leadId: string, nextStatus: LeadStatus) => void;
  onRecordConsent: (leadId: string, basis: ConsentBasis, note: string) => void;
  onUpdateNotes: (leadId: string, notes: string) => void;
  onGenerateMessage: (lead: Lead) => void;
  onDelete: (lead: Lead) => void;
}

export function LeadDetailDrawer({
  lead,
  onClose,
  onUpdateStatus,
  onRecordConsent,
  onUpdateNotes,
  onGenerateMessage,
  onDelete,
}: LeadDetailDrawerProps) {
  const { pushToast } = useToast();
  const verifyWebsiteMutation = useVerifyWebsiteMutation();
  const invalidateLeads = useInvalidateLeads();
  const [activeTab, setActiveTab] = useState('overview');
  const [consentBasis, setConsentBasis] = useState<ConsentBasis>('inbound_enquiry');
  const [consentNote, setConsentNote] = useState('');
  const [draftNotes, setDraftNotes] = useState('');
  const [notesLeadId, setNotesLeadId] = useState<string | null>(null);

  if (lead && notesLeadId !== lead.id) {
    setNotesLeadId(lead.id);
    setDraftNotes(lead.notes);
  }

  const allowedTransitions = lead ? LEAD_STATUS_TRANSITIONS[lead.leadStatus] : [];

  return (
    <Drawer
      open={Boolean(lead)}
      onClose={onClose}
      title={lead?.name ?? ''}
      subtitle={lead ? `${lead.category} • ${lead.city}` : undefined}
      footer={
        lead && (
          <div className="flex w-full gap-2">
            <Button
              variant="primary"
              className="min-w-0 flex-1"
              leftIcon={<Sparkles className="h-4 w-4" />}
              onClick={() => onGenerateMessage(lead)}
            >
              Write message for this lead
            </Button>
            <Button
              variant="secondary"
              className="px-3 text-danger"
              title="Delete lead"
              aria-label={`Delete ${lead.name}`}
              onClick={() => onDelete(lead)}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        )
      }
    >
      {lead && (
        <div className="space-y-5">
          {/* Status Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill kind="lead" status={lead.leadStatus} />
            <StatusPill kind="website" status={lead.websiteStatus} />
            <StatusPill kind="eligibility" status={lead.eligibility} />
          </div>

          <Tabs
            activeId={activeTab}
            onChange={setActiveTab}
            items={[
              { id: 'overview', label: 'Details & Evidence' },
              { id: 'consent', label: 'Consent', count: lead.consentHistory.length },
              { id: 'messages', label: 'Messages', count: lead.messageHistory.length },
              { id: 'timeline', label: 'Timeline', count: lead.statusHistory.length },
            ]}
          />

          {activeTab === 'overview' && (
            <div className="space-y-5">
              {/* Contact info & map link */}
              <div className="rounded-xl border border-border bg-canvas p-4 space-y-2.5 text-sm">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                  Contact & Location
                </h3>
                <p className="flex items-start gap-2 text-text">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-text-muted" aria-hidden="true" />
                  <span>{lead.address}</span>
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {lead.phone ? (
                    <span className="inline-flex items-center gap-2 text-text tabular-nums">
                      <Phone className="h-4 w-4 text-success" aria-hidden="true" />
                      {lead.phone}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-2 text-text-muted">
                      <PhoneOff className="h-4 w-4" aria-hidden="true" />
                      No public phone listed
                    </span>
                  )}
                  <div className="flex items-center gap-3">
                    {lead.phone && (
                      <button
                        type="button"
                        onClick={() => platform.links.openWhatsAppLink(lead.phone ?? '')}
                        className="inline-flex items-center gap-1 text-xs font-medium text-success hover:underline min-h-[36px]"
                      >
                        Open WhatsApp <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => platform.links.openExternalUrl(lead.mapLink)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline min-h-[36px]"
                    >
                      Open Google Maps <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Website Verification Evidence */}
              <div className="rounded-xl border border-border bg-canvas p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold uppercase tracking-wide text-text-muted">
                    Website Verification Evidence
                  </h3>
                  <div className="flex items-center gap-2">
                    <span className="text-text-muted">
                      {formatRelativeTime(lead.websiteEvidence.checkedAt)}
                    </span>
                    <RefreshButton
                      refreshing={verifyWebsiteMutation.isPending}
                      iconClassName="h-3 w-3"
                      onClick={() => {
                        void verifyWebsiteMutation
                          .mutateAsync({
                            url: lead.websiteEvidence.checkedUrl ?? lead.officialWebsite,
                            leadId: lead.id,
                          })
                          .then(() => {
                            invalidateLeads();
                            pushToast({ variant: 'success', title: 'Website status re-checked' });
                          })
                          .catch((err: unknown) => {
                            pushToast({
                              variant: 'error',
                              title: 'Re-check failed',
                              description:
                                err instanceof Error ? err.message : 'Unable to verify website.',
                            });
                          });
                      }}
                    >
                      Re-check
                    </RefreshButton>
                  </div>
                </div>
                <p className="text-sm text-text">{lead.websiteEvidence.reason}</p>
                <div className="grid grid-cols-1 gap-1.5 pt-1 text-text-muted sm:grid-cols-2">
                  <span>
                    Checked URL:{' '}
                    <strong className="text-text">
                      {lead.websiteEvidence.checkedUrl ?? 'None'}
                    </strong>
                  </span>
                  <span>
                    Denylist match:{' '}
                    <strong className="text-text">
                      {lead.websiteEvidence.denylistMatched ? 'Yes' : 'No'}
                    </strong>
                  </span>
                  <span>
                    HTTP result:{' '}
                    <strong className="text-text">
                      {lead.websiteEvidence.httpStatus ?? 'N/A'}
                    </strong>
                  </span>
                  <span>
                    Sources:{' '}
                    <strong className="text-text">
                      {lead.websiteEvidence.sourcesChecked.join(', ')}
                    </strong>
                  </span>
                </div>
              </div>

              {/* Status Update */}
              <div className="rounded-xl border border-border bg-surface p-4 space-y-3">
                <Select
                  label="Update Lead Status"
                  value={lead.leadStatus}
                  onChange={(e) => {
                    const parsed = LeadStatusEnum.safeParse(e.target.value);
                    if (parsed.success && parsed.data !== lead.leadStatus) {
                      onUpdateStatus(lead.id, parsed.data);
                    }
                  }}
                  options={[
                    { value: lead.leadStatus, label: `${lead.leadStatus} (current)` },
                    ...allowedTransitions.map((s) => ({ value: s, label: s })),
                  ]}
                  helperText={
                    allowedTransitions.length > 0
                      ? 'Only valid status transitions are enabled.'
                      : 'Opted Out leads cannot be transitioned back into outreach.'
                  }
                />
              </div>

              {/* Notes */}
              <div className="space-y-2">
                <Textarea
                  label="Internal Notes"
                  rows={3}
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  placeholder="Add context from calls or research..."
                />
                <div className="flex justify-end">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      onUpdateNotes(lead.id, draftNotes);
                      pushToast({ variant: 'success', title: 'Notes saved' });
                    }}
                  >
                    Save notes
                  </Button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'consent' && (
            <div className="space-y-5">
              <div className="rounded-xl border border-status-amber-border bg-status-amber-bg p-3.5 text-xs text-status-amber-fg">
                A publicly listed phone number is <strong>not</strong> outreach consent. Record a
                valid basis (inbound enquiry, signed form, or direct WhatsApp opt-in) before
                messaging.
              </div>

              {lead.eligibility !== 'OPTED_OUT' && lead.eligibility !== 'NO_PHONE' && (
                <div className="rounded-xl border border-border bg-canvas p-4 space-y-3">
                  <h3 className="text-sm font-semibold text-text">Record Valid Consent</h3>
                  <Select
                    label="Consent basis"
                    value={consentBasis}
                    onChange={(e) => {
                      const parsed = ConsentBasisEnum.safeParse(e.target.value);
                      if (parsed.success) setConsentBasis(parsed.data);
                    }}
                    options={[
                      { value: 'inbound_message', label: 'They messaged first on WhatsApp' },
                      { value: 'inbound_enquiry', label: 'Inbound website / referral enquiry' },
                      { value: 'signed_form', label: 'Signed opt-in form / card' },
                      {
                        value: 'verbal_recorded',
                        label: 'Recorded verbal opt-in during visit/call',
                      },
                    ]}
                  />
                  <Input
                    label="Consent note / reference"
                    value={consentNote}
                    onChange={(e) => setConsentNote(e.target.value)}
                    placeholder="e.g. Owner requested demo link at counter on Dec 8"
                  />
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<ShieldCheck className="h-4 w-4" />}
                    onClick={() => {
                      onRecordConsent(
                        lead.id,
                        consentBasis,
                        consentNote.trim() || 'Consent basis recorded manually.',
                      );
                      setConsentNote('');
                      pushToast({
                        variant: 'success',
                        title: 'Consent recorded',
                        description: `${lead.name} is now marked Eligible.`,
                      });
                    }}
                  >
                    Mark Eligible
                  </Button>
                </div>
              )}

              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-muted">
                  Consent History
                </h3>
                {lead.consentHistory.length === 0 ? (
                  <p className="text-xs text-text-muted">No consent records logged yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {lead.consentHistory.map((item) => (
                      <li
                        key={item.id}
                        className="rounded-lg border border-border bg-surface p-3 text-xs"
                      >
                        <div className="flex items-center justify-between font-medium text-text">
                          <span className="capitalize">
                            {item.action.replace('_', ' ')} • {item.basis.replace('_', ' ')}
                          </span>
                          <span className="text-text-muted">
                            {formatRelativeTime(item.recordedAt)}
                          </span>
                        </div>
                        <p className="mt-1 text-text-muted">{item.note}</p>
                        <p className="mt-1 text-[11px] text-text-muted">By {item.recordedBy}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {activeTab === 'messages' && (
            <div className="space-y-3">
              {lead.messageHistory.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-text-muted">
                  No WhatsApp messages sent or received yet.
                </p>
              ) : (
                lead.messageHistory.map((msg) => (
                  <div
                    key={msg.id}
                    className="rounded-xl border border-border bg-canvas p-3.5 text-sm space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-text">
                        {msg.direction === 'outbound' ? 'Outbound Proposal' : 'Inbound Reply'}
                        {msg.campaignName ? ` • ${msg.campaignName}` : ''}
                      </span>
                      <StatusPill kind="delivery" status={msg.deliveryStatus} />
                    </div>
                    <p className="text-sm text-text">{msg.body}</p>
                    <p className="text-xs text-text-muted">
                      {msg.language} • {formatRelativeTime(msg.timestamp)}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'timeline' && (
            <ol className="space-y-3">
              {lead.statusHistory.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-start gap-3 rounded-lg border border-border bg-canvas p-3 text-xs"
                >
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-text">
                      {entry.fromStatus
                        ? `${entry.fromStatus} -> ${entry.toStatus}`
                        : entry.toStatus}
                    </p>
                    {entry.note && <p className="mt-0.5 text-text-muted">{entry.note}</p>}
                    <p className="mt-1 text-text-muted">
                      {entry.changedBy} • {formatRelativeTime(entry.changedAt)}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </Drawer>
  );
}
