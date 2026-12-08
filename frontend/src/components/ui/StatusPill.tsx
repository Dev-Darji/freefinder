import {
  AlertTriangle,
  Award,
  Ban,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  CircleDot,
  Clock,
  FileEdit,
  Globe,
  HelpCircle,
  MinusCircle,
  MessageSquare,
  PauseCircle,
  PhoneOff,
  PlayCircle,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  XCircle,
} from 'lucide-react';
import type {
  ApprovalStatus,
  CampaignStatus,
  Eligibility,
  IntegrationConnectionStatus,
  LeadStatus,
  RecipientDeliveryStatus,
  WebsiteStatus,
} from '@lead-finder/shared';
import {
  APPROVAL_STATUS_MAP,
  CAMPAIGN_STATUS_MAP,
  DELIVERY_STATUS_MAP,
  ELIGIBILITY_STATUS_MAP,
  INTEGRATION_STATUS_MAP,
  LEAD_STATUS_MAP,
  TONE_CLASSES,
  WEBSITE_STATUS_MAP,
} from '@/lib/statusMap';
import type { StatusMeta, StatusTone } from '@/lib/statusMap';
import { cn } from '@/lib/cn';
import { Tooltip } from './Tooltip';

function StatusIcon({ name }: { name: StatusMeta['iconName'] }) {
  const cls = 'h-3.5 w-3.5 shrink-0';
  switch (name) {
    case 'CircleDot':
      return <CircleDot className={cls} aria-hidden="true" />;
    case 'CheckCircle2':
      return <CheckCircle2 className={cls} aria-hidden="true" />;
    case 'Sparkles':
      return <Sparkles className={cls} aria-hidden="true" />;
    case 'Clock':
      return <Clock className={cls} aria-hidden="true" />;
    case 'ShieldCheck':
      return <ShieldCheck className={cls} aria-hidden="true" />;
    case 'Send':
      return <Send className={cls} aria-hidden="true" />;
    case 'MessageSquare':
      return <MessageSquare className={cls} aria-hidden="true" />;
    case 'Star':
      return <Star className={cls} aria-hidden="true" />;
    case 'MinusCircle':
      return <MinusCircle className={cls} aria-hidden="true" />;
    case 'Award':
      return <Award className={cls} aria-hidden="true" />;
    case 'Ban':
      return <Ban className={cls} aria-hidden="true" />;
    case 'GlobeOff':
      return <Globe className={cn(cls, 'opacity-60')} aria-hidden="true" />;
    case 'Globe':
      return <Globe className={cls} aria-hidden="true" />;
    case 'AlertTriangle':
      return <AlertTriangle className={cls} aria-hidden="true" />;
    case 'HelpCircle':
      return <HelpCircle className={cls} aria-hidden="true" />;
    case 'ShieldAlert':
      return <ShieldAlert className={cls} aria-hidden="true" />;
    case 'PhoneOff':
      return <PhoneOff className={cls} aria-hidden="true" />;
    case 'FileEdit':
      return <FileEdit className={cls} aria-hidden="true" />;
    case 'CalendarClock':
      return <CalendarClock className={cls} aria-hidden="true" />;
    case 'PlayCircle':
      return <PlayCircle className={cls} aria-hidden="true" />;
    case 'PauseCircle':
      return <PauseCircle className={cls} aria-hidden="true" />;
    case 'XCircle':
      return <XCircle className={cls} aria-hidden="true" />;
    case 'CheckCheck':
      return <CheckCheck className={cls} aria-hidden="true" />;
  }
}

export interface BadgeProps {
  tone?: StatusTone;
  children: React.ReactNode;
  className?: string;
}

export function Badge({ tone = 'slate', children, className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export type StatusPillProps =
  | { kind: 'lead'; status: LeadStatus; className?: string; showTooltip?: boolean }
  | { kind: 'website'; status: WebsiteStatus; className?: string; showTooltip?: boolean }
  | { kind: 'eligibility'; status: Eligibility; className?: string; showTooltip?: boolean }
  | { kind: 'campaign'; status: CampaignStatus; className?: string; showTooltip?: boolean }
  | { kind: 'approval'; status: ApprovalStatus; className?: string; showTooltip?: boolean }
  | { kind: 'delivery'; status: RecipientDeliveryStatus; className?: string; showTooltip?: boolean }
  | {
      kind: 'integration';
      status: IntegrationConnectionStatus;
      className?: string;
      showTooltip?: boolean;
    };

function resolveStatusMeta(props: StatusPillProps): StatusMeta {
  switch (props.kind) {
    case 'lead':
      return LEAD_STATUS_MAP[props.status];
    case 'website':
      return WEBSITE_STATUS_MAP[props.status];
    case 'eligibility':
      return ELIGIBILITY_STATUS_MAP[props.status];
    case 'campaign':
      return CAMPAIGN_STATUS_MAP[props.status];
    case 'approval':
      return APPROVAL_STATUS_MAP[props.status];
    case 'delivery':
      return DELIVERY_STATUS_MAP[props.status];
    case 'integration':
      return INTEGRATION_STATUS_MAP[props.status];
  }
}

export function StatusPill(props: StatusPillProps) {
  const meta = resolveStatusMeta(props);
  const badge = (
    <Badge tone={meta.tone} className={props.className}>
      <StatusIcon name={meta.iconName} />
      <span>{meta.label}</span>
    </Badge>
  );

  if (meta.tooltip && props.showTooltip !== false) {
    return <Tooltip content={meta.tooltip}>{badge}</Tooltip>;
  }
  return badge;
}
