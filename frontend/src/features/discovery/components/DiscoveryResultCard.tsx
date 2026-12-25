import type { CSSProperties } from 'react';
import { ExternalLink, FileSearch, MapPin, Phone, PhoneOff, Star, Trash2 } from 'lucide-react';
import { BUSINESS_CATEGORIES } from '@lead-finder/shared';
import type { BusinessDiscoveryItem, WebsiteStatus } from '@lead-finder/shared';
import { Badge, Checkbox } from '@/components/ui';
import { CategoryIcon } from '@/components/shared/CategoryIcon';
import { cn } from '@/lib/cn';

interface WebsiteIndicator {
  label: string;
  hint: string;
  stripe: string;
  chip: string;
  dot: string;
  pulse: boolean;
}

const WEBSITE_INDICATORS: Record<WebsiteStatus, WebsiteIndicator> = {
  NO_WEBSITE_DETECTED: {
    label: 'No website',
    hint: 'Good lead: they need a website',
    stripe: 'bg-success',
    chip: 'border-status-emerald-border bg-status-emerald-bg text-status-emerald-fg',
    dot: 'bg-success',
    pulse: true,
  },
  POSSIBLY_BROKEN: {
    label: 'Website may be broken',
    hint: 'Possible lead: site did not load',
    stripe: 'bg-warning',
    chip: 'border-status-amber-border bg-status-amber-bg text-status-amber-fg',
    dot: 'bg-warning',
    pulse: false,
  },
  INCONCLUSIVE: {
    label: 'Not sure',
    hint: 'Check the evidence before contacting',
    stripe: 'bg-info',
    chip: 'border-status-sky-border bg-status-sky-bg text-status-sky-fg',
    dot: 'bg-info',
    pulse: false,
  },
  WEBSITE_AVAILABLE: {
    label: 'Has website',
    hint: 'Already online',
    stripe: 'bg-border-strong',
    chip: 'border-border bg-surface-subtle text-text-muted',
    dot: 'bg-text-muted/60',
    pulse: false,
  },
};

function iconNameFor(category: string): string {
  const needle = category.trim().toLowerCase();
  return (
    BUSINESS_CATEGORIES.find(
      (c) => c.label.toLowerCase() === needle || c.id.toLowerCase() === needle,
    )?.iconName ?? 'Store'
  );
}

interface DiscoveryResultCardProps {
  item: BusinessDiscoveryItem;
  selected: boolean;
  onToggle: (checked: boolean) => void;
  onShowEvidence: () => void;
  onOpenMap: () => void;
  onReject: () => void;
  style?: CSSProperties;
}

export function DiscoveryResultCard({
  item,
  selected,
  onToggle,
  onShowEvidence,
  onOpenMap,
  onReject,
  style,
}: DiscoveryResultCardProps) {
  const indicator = WEBSITE_INDICATORS[item.websiteStatus];

  return (
    <article
      style={style}
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-2xl border bg-surface shadow-card animate-rise-in',
        'transition-[transform,box-shadow,border-color] duration-normal ease-smooth hover:-translate-y-0.5 hover:shadow-card-hover motion-reduce:hover:translate-y-0',
        selected ? 'border-primary ring-4 ring-primary/10' : 'border-border',
      )}
    >
      <span className={cn('absolute inset-y-0 left-0 w-1', indicator.stripe)} aria-hidden="true" />

      <div className="flex flex-1 flex-col p-4 pl-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary transition-transform duration-normal group-hover:scale-105">
            <CategoryIcon iconName={iconNameFor(item.category)} className="h-[18px] w-[18px]" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-display text-[15px] font-bold text-text" title={item.name}>
              {item.name}
            </h3>
            <p className="truncate text-xs text-text-muted">{item.category}</p>
          </div>
          {item.alreadyInLeads ? (
            <Badge tone="indigo">In your leads</Badge>
          ) : (
            <Checkbox
              checked={selected}
              onChange={onToggle}
              ariaLabel={`Save ${item.name} to leads`}
            />
          )}
        </div>

        <div
          className={cn(
            'mt-3 flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs',
            indicator.chip,
          )}
        >
          <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
            {indicator.pulse && (
              <span
                className={cn(
                  'absolute inset-0 animate-ping-soft rounded-full motion-reduce:hidden',
                  indicator.dot,
                )}
              />
            )}
            <span className={cn('relative h-2 w-2 rounded-full', indicator.dot)} />
          </span>
          <span className="font-semibold">{indicator.label}</span>
          <span className="hidden truncate opacity-80 sm:inline">· {indicator.hint}</span>
        </div>

        <p className="mt-3 flex items-start gap-1.5 text-xs text-text-muted">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="line-clamp-2">{item.address}</span>
        </p>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
          {item.phone ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-text tabular-nums">
              <Phone className="h-3.5 w-3.5 text-success" aria-hidden="true" />
              {item.phone}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-text-muted">
              <PhoneOff className="h-3.5 w-3.5" aria-hidden="true" />
              No phone
            </span>
          )}
          {item.rating !== null && (
            <span className="inline-flex items-center gap-1 font-medium text-text tabular-nums">
              <Star className="h-3.5 w-3.5 fill-warning text-warning" aria-hidden="true" />
              {item.rating.toFixed(1)}
              {item.reviewCount !== null && (
                <span className="font-normal text-text-muted">({item.reviewCount})</span>
              )}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-border bg-surface-subtle/50 px-4 py-2 pl-5">
        <button
          type="button"
          onClick={onShowEvidence}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-1 text-xs font-semibold text-primary transition-colors duration-fast hover:text-primary-hover"
        >
          <FileSearch className="h-3.5 w-3.5" aria-hidden="true" />
          Check evidence
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenMap}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-1 text-xs font-medium text-text-muted transition-colors duration-fast hover:text-text"
          >
            Map <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </button>
          {!item.alreadyInLeads && (
            <button
              type="button"
              onClick={onReject}
              title="Remove this business"
              aria-label={`Remove ${item.name}`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-text-muted transition-colors duration-fast hover:bg-danger/10 hover:text-danger"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
