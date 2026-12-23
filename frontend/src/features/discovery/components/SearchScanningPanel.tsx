import { useEffect, useState } from 'react';
import { MapPin, X } from 'lucide-react';
import { Button } from '@/components/ui';

interface SearchScanningPanelProps {
  city: string;
  category: string;
  radiusKm: number;
  onCancel: () => void;
}

/**
 * Shown while a discovery search request is in flight. It does not pretend to know
 * progress: the radar and bar are indeterminate, and the timer is the real time elapsed.
 */
export function SearchScanningPanel({
  city,
  category,
  radiusKm,
  onCancel,
}: SearchScanningPanelProps) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const startedAt = Date.now();
    const id = globalThis.setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => globalThis.clearInterval(id);
  }, []);

  const categoryLabel = category === 'All' ? 'all categories' : category.toLowerCase();

  return (
    <div
      role="status"
      aria-live="polite"
      className="gradient-ring relative overflow-hidden rounded-2xl bg-surface shadow-card animate-rise-in"
    >
      <div
        className="bg-dot-grid pointer-events-none absolute inset-0 opacity-60"
        aria-hidden="true"
      />
      <div className="relative flex flex-col items-center gap-5 px-5 py-6 sm:flex-row sm:gap-6 sm:px-6">
        {/* Radar */}
        <div className="relative h-24 w-24 shrink-0" aria-hidden="true">
          <span className="absolute inset-0 rounded-full border border-primary/20 bg-primary-soft/60" />
          <span className="absolute inset-3 rounded-full border border-primary/20" />
          <span className="absolute inset-6 rounded-full border border-primary/25" />
          <span className="absolute inset-0 overflow-hidden rounded-full">
            <span className="absolute inset-0 animate-radar-sweep rounded-full bg-[conic-gradient(from_0deg,transparent_0deg,transparent_270deg,rgb(var(--color-primary)/0.45)_360deg)] motion-reduce:animate-none" />
          </span>
          <span className="absolute left-[22%] top-[30%] h-2 w-2 rounded-full bg-accent-2">
            <span className="absolute inset-0 animate-ping-soft rounded-full bg-accent-2 motion-reduce:hidden" />
          </span>
          <span className="absolute bottom-[26%] right-[24%] h-1.5 w-1.5 rounded-full bg-accent">
            <span className="absolute inset-0 animate-ping-soft rounded-full bg-accent [animation-delay:700ms] motion-reduce:hidden" />
          </span>
          <span className="absolute left-1/2 top-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-primary bg-brand-gradient text-white shadow-glow">
            <MapPin className="h-4 w-4" />
          </span>
        </div>

        <div className="min-w-0 flex-1 text-center sm:text-left">
          <p className="font-display text-lg font-bold text-text">
            Scanning <span className="text-gradient">{city}</span>
          </p>
          <p className="mt-1 text-sm text-text-muted">
            Finding {categoryLabel} within {radiusKm} km and checking which ones have no website.
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs text-text-muted sm:justify-start">
            {['Discovering businesses', 'Checking websites', 'Removing duplicates'].map((label) => (
              <span
                key={label}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1"
              >
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary motion-reduce:animate-none" />
                {label}
              </span>
            ))}
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-center gap-2 sm:items-end">
          <span
            className="text-xs tabular-nums text-text-muted"
            aria-label={`${elapsed} seconds elapsed`}
          >
            {elapsed}s elapsed
          </span>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<X className="h-3.5 w-3.5" />}
            onClick={onCancel}
          >
            Cancel
          </Button>
        </div>
      </div>
      <div className="relative h-1 w-full overflow-hidden bg-primary-soft">
        <div className="absolute inset-y-0 left-0 w-full origin-left animate-progress-indeterminate bg-brand-gradient motion-reduce:animate-none" />
      </div>
    </div>
  );
}
