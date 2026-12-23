import type { ReactNode } from 'react';
import { AlertCircle, ChevronDown, ChevronUp, Inbox, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import { Button } from './Button';

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('relative overflow-hidden rounded-lg bg-surface-subtle', className)}
    >
      <span className="absolute inset-0 -translate-x-full animate-shimmer bg-shimmer" />
    </div>
  );
}

export function TextSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="space-y-2.5" aria-hidden="true">
      {Array.from({ length: lines }).map((_, idx) => (
        <Skeleton key={idx} className={cn('h-3.5', idx === lines - 1 ? 'w-2/3' : 'w-full')} />
      ))}
    </div>
  );
}

export function CardSkeleton() {
  return (
    <div className="rounded-2xl border border-border bg-surface p-5 shadow-card" aria-hidden="true">
      <div className="flex items-start justify-between">
        <div className="space-y-2.5 flex-1">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-7 w-16" />
        </div>
        <Skeleton className="h-10 w-10 rounded-xl" />
      </div>
      <Skeleton className="mt-4 h-3 w-32" />
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
      <div className="border-b border-border bg-surface-subtle/60 px-4 py-3">
        <div
          className="grid gap-4"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: cols }).map((_, idx) => (
            <Skeleton key={idx} className="h-4 w-20" />
          ))}
        </div>
      </div>
      <div className="divide-y divide-border">
        {Array.from({ length: rows }).map((_, rowIdx) => (
          <div
            key={rowIdx}
            className="grid items-center gap-4 px-4 py-3.5"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: cols }).map((_, colIdx) => (
              <Skeleton key={colIdx} className={cn('h-4', colIdx === 0 ? 'w-32' : 'w-24')} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryAction?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  secondaryAction,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed border-border-strong bg-surface px-6 py-14 text-center animate-fade-in',
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-dot-grid [mask-image:radial-gradient(22rem_12rem_at_50%_35%,black,transparent_75%)]"
      />
      <div className="relative mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-soft text-primary ring-1 ring-status-indigo-border animate-float">
        {icon ?? <Inbox className="h-6 w-6" aria-hidden="true" />}
      </div>
      <h3 className="relative text-base font-bold text-text">{title}</h3>
      <p className="relative mt-1.5 max-w-md text-sm leading-relaxed text-text-muted">
        {description}
      </p>
      {(actionLabel || secondaryAction) && (
        <div className="relative mt-6 flex flex-wrap items-center justify-center gap-3">
          {actionLabel && onAction && (
            <Button variant="primary" onClick={onAction}>
              {actionLabel}
            </Button>
          )}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  message: string;
  technicalDetail?: string;
  onRetry?: () => void;
  /** True while the retry request runs: spins the icon and blocks repeat clicks. */
  retrying?: boolean;
  className?: string;
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  technicalDetail,
  onRetry,
  retrying = false,
  className,
}: ErrorStateProps) {
  const [showDetails, setShowDetails] = useState(false);

  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-status-rose-border bg-surface px-6 py-12 text-center animate-fade-in',
        className,
      )}
    >
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-danger-soft text-danger ring-1 ring-status-rose-border">
        <AlertCircle className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="text-base font-bold text-text">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-text-muted">{message}</p>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        {onRetry && (
          <Button
            variant="primary"
            leftIcon={
              <RefreshCw className={cn('h-4 w-4', retrying && 'animate-spin')} aria-hidden="true" />
            }
            disabled={retrying}
            onClick={onRetry}
          >
            {retrying ? 'Retrying…' : 'Try again'}
          </Button>
        )}
        {technicalDetail && (
          <Button
            variant="ghost"
            size="sm"
            rightIcon={
              showDetails ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />
            }
            onClick={() => setShowDetails((prev) => !prev)}
          >
            {showDetails ? 'Hide details' : 'Technical details'}
          </Button>
        )}
      </div>

      {technicalDetail && showDetails && (
        <pre className="mt-4 max-w-lg overflow-x-auto rounded-lg border border-border bg-surface-subtle p-3 text-left text-xs text-text-muted">
          {technicalDetail}
        </pre>
      )}
    </div>
  );
}
