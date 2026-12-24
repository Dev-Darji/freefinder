import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Skeleton } from './States';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** Lifts the card on hover; for cards that are clickable or invite a closer look. */
  interactive?: boolean;
}

export function Card({ className, children, interactive = false, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-border bg-surface shadow-card transition-all duration-normal ease-smooth',
        interactive && 'hover:-translate-y-0.5 hover:border-border-strong hover:shadow-card-hover',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex items-start justify-between gap-3 p-4 pb-3 sm:gap-4 sm:p-5 sm:pb-3',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardTitle({ className, children, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3 className={cn('text-base font-bold tracking-tight text-text', className)} {...props}>
      {children}
    </h3>
  );
}

export function CardDescription({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={cn('mt-0.5 text-xs text-text-muted', className)} {...props}>
      {children}
    </p>
  );
}

export function CardContent({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('p-4 pt-2 sm:p-5 sm:pt-2', className)} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-3 border-t border-border px-5 py-3',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export type StatCardTone = 'primary' | 'emerald' | 'amber' | 'sky' | 'violet' | 'rose';

const STAT_TONE_CLASSES: Record<StatCardTone, { chip: string; glow: string }> = {
  primary: {
    chip: 'bg-brand-gradient text-primary-foreground shadow-glow',
    glow: 'bg-primary/15',
  },
  emerald: {
    chip: 'bg-status-emerald-bg text-status-emerald-fg ring-1 ring-status-emerald-border',
    glow: 'bg-success/15',
  },
  amber: {
    chip: 'bg-status-amber-bg text-status-amber-fg ring-1 ring-status-amber-border',
    glow: 'bg-warning/15',
  },
  sky: {
    chip: 'bg-status-sky-bg text-status-sky-fg ring-1 ring-status-sky-border',
    glow: 'bg-info/15',
  },
  violet: {
    chip: 'bg-status-violet-bg text-status-violet-fg ring-1 ring-status-violet-border',
    glow: 'bg-accent/15',
  },
  rose: {
    chip: 'bg-status-rose-bg text-status-rose-fg ring-1 ring-status-rose-border',
    glow: 'bg-danger/15',
  },
};

export interface StatCardProps {
  label: string;
  value: number | string | null | undefined;
  trend?: { value: string; positive?: boolean };
  icon: ReactNode;
  loading?: boolean;
  helperText?: string;
  tone?: StatCardTone;
  className?: string;
  style?: CSSProperties;
}

export function StatCard({
  label,
  value,
  trend,
  icon,
  loading = false,
  helperText,
  tone = 'primary',
  className,
  style,
}: StatCardProps) {
  const displayValue =
    loading || value === null || value === undefined ? '—' : value.toLocaleString();
  const toneClasses = STAT_TONE_CLASSES[tone];

  return (
    <Card
      interactive
      className={cn('relative overflow-hidden p-4 sm:p-5', className)}
      style={style}
    >
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full blur-2xl',
          toneClasses.glow,
        )}
      />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-text-muted sm:text-xs">
            {label}
          </p>
          {loading ? (
            <Skeleton className="mt-2.5 h-8 w-20" />
          ) : (
            <p className="mt-2 font-display text-2xl font-extrabold leading-none tracking-tight text-text tabular-nums sm:text-[28px]">
              {displayValue}
            </p>
          )}
        </div>
        <div
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl sm:h-10 sm:w-10',
            toneClasses.chip,
          )}
        >
          {icon}
        </div>
      </div>

      {(trend || helperText) && !loading && (
        <div className="relative mt-2.5 flex items-center gap-2 text-[11px] sm:mt-3 sm:text-xs">
          {trend && (
            <span
              className={cn(
                'inline-flex items-center gap-0.5 font-medium tabular-nums',
                trend.positive ? 'text-status-emerald-fg' : 'text-status-rose-fg',
              )}
            >
              {trend.positive ? (
                <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {trend.value}
            </span>
          )}
          {helperText && <span className="truncate text-text-muted">{helperText}</span>}
        </div>
      )}
    </Card>
  );
}
