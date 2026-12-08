import type {
  ApprovalStatus,
  CampaignStatus,
  Eligibility,
  IntegrationConnectionStatus,
  LeadStatus,
  RecipientDeliveryStatus,
  WebsiteStatus,
} from '@lead-finder/shared';

export type StatusTone =
  | 'slate'
  | 'emerald'
  | 'emerald-solid'
  | 'indigo'
  | 'violet'
  | 'amber'
  | 'teal'
  | 'sky'
  | 'blue'
  | 'green'
  | 'gray'
  | 'rose';

export interface StatusMeta {
  label: string;
  tone: StatusTone;
  tooltip?: string;
  iconName:
    | 'CircleDot'
    | 'CheckCircle2'
    | 'Sparkles'
    | 'Clock'
    | 'ShieldCheck'
    | 'Send'
    | 'MessageSquare'
    | 'Star'
    | 'MinusCircle'
    | 'Award'
    | 'Ban'
    | 'GlobeOff'
    | 'Globe'
    | 'AlertTriangle'
    | 'HelpCircle'
    | 'ShieldAlert'
    | 'PhoneOff'
    | 'FileEdit'
    | 'CalendarClock'
    | 'PlayCircle'
    | 'PauseCircle'
    | 'XCircle'
    | 'CheckCheck';
  chartCssVar: string;
}

export const TONE_CLASSES: Record<StatusTone, string> = {
  slate: 'bg-status-slate-bg text-status-slate-fg border-status-slate-border',
  emerald: 'bg-status-emerald-bg text-status-emerald-fg border-status-emerald-border',
  'emerald-solid':
    'bg-status-emerald-solid-bg text-status-emerald-solid-fg border-status-emerald-solid-border',
  indigo: 'bg-status-indigo-bg text-status-indigo-fg border-status-indigo-border',
  violet: 'bg-status-violet-bg text-status-violet-fg border-status-violet-border',
  amber: 'bg-status-amber-bg text-status-amber-fg border-status-amber-border',
  teal: 'bg-status-teal-bg text-status-teal-fg border-status-teal-border',
  sky: 'bg-status-sky-bg text-status-sky-fg border-status-sky-border',
  blue: 'bg-status-blue-bg text-status-blue-fg border-status-blue-border',
  green: 'bg-status-green-bg text-status-green-fg border-status-green-border',
  gray: 'bg-status-gray-bg text-status-gray-fg border-status-gray-border',
  rose: 'bg-status-rose-bg text-status-rose-fg border-status-rose-border',
};

export const LEAD_STATUS_MAP: Record<LeadStatus, StatusMeta> = {
  New: {
    label: 'New',
    tone: 'slate',
    iconName: 'CircleDot',
    chartCssVar: '--status-slate-fg',
  },
  Verified: {
    label: 'Verified',
    tone: 'emerald',
    iconName: 'CheckCircle2',
    chartCssVar: '--status-emerald-fg',
  },
  Selected: {
    label: 'Selected',
    tone: 'indigo',
    iconName: 'CheckCircle2',
    chartCssVar: '--status-indigo-fg',
  },
  'Message Generated': {
    label: 'Message Generated',
    tone: 'violet',
    iconName: 'Sparkles',
    chartCssVar: '--status-violet-fg',
  },
  'Awaiting Approval': {
    label: 'Awaiting Approval',
    tone: 'amber',
    iconName: 'Clock',
    chartCssVar: '--status-amber-fg',
  },
  'Eligible for Outreach': {
    label: 'Eligible for Outreach',
    tone: 'teal',
    iconName: 'ShieldCheck',
    chartCssVar: '--status-teal-fg',
  },
  Contacted: {
    label: 'Contacted',
    tone: 'sky',
    iconName: 'Send',
    chartCssVar: '--status-sky-fg',
  },
  Replied: {
    label: 'Replied',
    tone: 'blue',
    iconName: 'MessageSquare',
    chartCssVar: '--status-blue-fg',
  },
  Interested: {
    label: 'Interested',
    tone: 'green',
    iconName: 'Star',
    chartCssVar: '--status-green-fg',
  },
  'Not Interested': {
    label: 'Not Interested',
    tone: 'gray',
    iconName: 'MinusCircle',
    chartCssVar: '--status-gray-fg',
  },
  Converted: {
    label: 'Converted',
    tone: 'emerald-solid',
    iconName: 'Award',
    chartCssVar: '--status-emerald-solid-bg',
  },
  'Opted Out': {
    label: 'Opted Out',
    tone: 'rose',
    iconName: 'Ban',
    chartCssVar: '--status-rose-fg',
  },
};

export const WEBSITE_STATUS_MAP: Record<WebsiteStatus, StatusMeta> = {
  NO_WEBSITE_DETECTED: {
    label: 'No website detected',
    tone: 'emerald',
    tooltip: 'No official website found in checked sources.',
    iconName: 'GlobeOff',
    chartCssVar: '--status-emerald-fg',
  },
  WEBSITE_AVAILABLE: {
    label: 'Website available',
    tone: 'slate',
    tooltip: 'Official website found and reachable.',
    iconName: 'Globe',
    chartCssVar: '--status-slate-fg',
  },
  POSSIBLY_BROKEN: {
    label: 'Possibly broken',
    tone: 'amber',
    tooltip: 'Website did not respond. Re-check before assuming it is down.',
    iconName: 'AlertTriangle',
    chartCssVar: '--status-amber-fg',
  },
  INCONCLUSIVE: {
    label: 'Inconclusive',
    tone: 'gray',
    tooltip: 'Could not verify. Treat as unknown.',
    iconName: 'HelpCircle',
    chartCssVar: '--status-gray-fg',
  },
};

export const ELIGIBILITY_STATUS_MAP: Record<Eligibility, StatusMeta> = {
  ELIGIBLE: {
    label: 'Eligible',
    tone: 'green',
    tooltip: 'Has valid opt-in and is not opted out',
    iconName: 'ShieldCheck',
    chartCssVar: '--status-green-fg',
  },
  NEEDS_CONSENT: {
    label: 'Needs consent',
    tone: 'amber',
    tooltip: 'No opt-in recorded. Cannot send business-initiated message',
    iconName: 'ShieldAlert',
    chartCssVar: '--status-amber-fg',
  },
  OPTED_OUT: {
    label: 'Opted out',
    tone: 'rose',
    tooltip: 'Must never be contacted',
    iconName: 'Ban',
    chartCssVar: '--status-rose-fg',
  },
  NO_PHONE: {
    label: 'No phone / invalid',
    tone: 'gray',
    tooltip: 'Cannot send',
    iconName: 'PhoneOff',
    chartCssVar: '--status-gray-fg',
  },
};

export const CAMPAIGN_STATUS_MAP: Record<CampaignStatus, StatusMeta> = {
  Draft: {
    label: 'Draft',
    tone: 'slate',
    iconName: 'FileEdit',
    chartCssVar: '--status-slate-fg',
  },
  Scheduled: {
    label: 'Scheduled',
    tone: 'indigo',
    iconName: 'CalendarClock',
    chartCssVar: '--status-indigo-fg',
  },
  Running: {
    label: 'Running',
    tone: 'sky',
    iconName: 'PlayCircle',
    chartCssVar: '--status-sky-fg',
  },
  Paused: {
    label: 'Paused',
    tone: 'amber',
    iconName: 'PauseCircle',
    chartCssVar: '--status-amber-fg',
  },
  Completed: {
    label: 'Completed',
    tone: 'emerald',
    iconName: 'CheckCircle2',
    chartCssVar: '--status-emerald-fg',
  },
  Cancelled: {
    label: 'Cancelled',
    tone: 'gray',
    iconName: 'XCircle',
    chartCssVar: '--status-gray-fg',
  },
  Failed: {
    label: 'Failed',
    tone: 'rose',
    iconName: 'AlertTriangle',
    chartCssVar: '--status-rose-fg',
  },
};

export const APPROVAL_STATUS_MAP: Record<ApprovalStatus, StatusMeta> = {
  pending_generation: {
    label: 'To generate',
    tone: 'slate',
    iconName: 'CircleDot',
    chartCssVar: '--status-slate-fg',
  },
  draft: {
    label: 'Draft',
    tone: 'violet',
    iconName: 'FileEdit',
    chartCssVar: '--status-violet-fg',
  },
  awaiting_approval: {
    label: 'Awaiting approval',
    tone: 'amber',
    iconName: 'Clock',
    chartCssVar: '--status-amber-fg',
  },
  approved: {
    label: 'Approved',
    tone: 'emerald',
    iconName: 'CheckCircle2',
    chartCssVar: '--status-emerald-fg',
  },
  rejected: {
    label: 'Rejected',
    tone: 'rose',
    iconName: 'XCircle',
    chartCssVar: '--status-rose-fg',
  },
  failed: {
    label: 'Generation failed',
    tone: 'rose',
    iconName: 'AlertTriangle',
    chartCssVar: '--status-rose-fg',
  },
};

export const DELIVERY_STATUS_MAP: Record<RecipientDeliveryStatus, StatusMeta> = {
  pending: {
    label: 'Pending',
    tone: 'slate',
    iconName: 'CircleDot',
    chartCssVar: '--status-slate-fg',
  },
  scheduled: {
    label: 'Scheduled',
    tone: 'indigo',
    iconName: 'CalendarClock',
    chartCssVar: '--status-indigo-fg',
  },
  sent: {
    label: 'Sent',
    tone: 'sky',
    iconName: 'Send',
    chartCssVar: '--status-sky-fg',
  },
  delivered: {
    label: 'Delivered',
    tone: 'teal',
    iconName: 'CheckCheck',
    chartCssVar: '--status-teal-fg',
  },
  read: {
    label: 'Read',
    tone: 'blue',
    iconName: 'CheckCheck',
    chartCssVar: '--status-blue-fg',
  },
  failed: {
    label: 'Failed',
    tone: 'rose',
    iconName: 'AlertTriangle',
    chartCssVar: '--status-rose-fg',
  },
  replied: {
    label: 'Replied',
    tone: 'green',
    iconName: 'MessageSquare',
    chartCssVar: '--status-green-fg',
  },
  opted_out: {
    label: 'Opted out',
    tone: 'rose',
    iconName: 'Ban',
    chartCssVar: '--status-rose-fg',
  },
};

export const INTEGRATION_STATUS_MAP: Record<IntegrationConnectionStatus, StatusMeta> = {
  connected: {
    label: 'Connected',
    tone: 'emerald',
    iconName: 'CheckCircle2',
    chartCssVar: '--status-emerald-fg',
  },
  not_connected: {
    label: 'Not connected',
    tone: 'amber',
    iconName: 'AlertTriangle',
    chartCssVar: '--status-amber-fg',
  },
  error: {
    label: 'Error',
    tone: 'rose',
    iconName: 'XCircle',
    chartCssVar: '--status-rose-fg',
  },
};
