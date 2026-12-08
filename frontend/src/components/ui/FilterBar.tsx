import { X } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface ActiveFilterChip {
  id: string;
  label: string;
  value: string;
  onRemove: () => void;
}

export interface FilterBarProps {
  filters: readonly ActiveFilterChip[];
  onClearAll: () => void;
  className?: string;
}

export function FilterBar({ filters, onClearAll, className }: FilterBarProps) {
  if (filters.length === 0) return null;

  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)} aria-label="Active filters">
      <span className="text-xs font-medium text-text-muted">Active filters:</span>
      {filters.map((chip) => (
        <span
          key={chip.id}
          className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary"
        >
          <span>
            <span className="text-text-muted">{chip.label}: </span>
            {chip.value}
          </span>
          <button
            type="button"
            onClick={chip.onRemove}
            aria-label={`Remove ${chip.label} filter`}
            className="rounded-full p-0.5 hover:bg-primary/15"
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        </span>
      ))}
      <button
        type="button"
        onClick={onClearAll}
        className="text-xs font-medium text-text-muted underline-offset-2 hover:text-text hover:underline"
      >
        Clear all
      </button>
    </div>
  );
}
