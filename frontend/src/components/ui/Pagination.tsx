import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Button } from './Button';

export interface PaginationProps {
  page: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (page: number) => void;
  className?: string;
}

export function Pagination({
  page,
  pageSize,
  totalItems,
  onPageChange,
  className,
}: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(safePage * pageSize, totalItems);

  const pageNumbers: number[] = [];
  for (let p = 1; p <= totalPages; p += 1) {
    if (p === 1 || p === totalPages || Math.abs(p - safePage) <= 1) {
      pageNumbers.push(p);
    }
  }

  return (
    <nav
      aria-label="Pagination"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 text-xs text-text-muted',
        className,
      )}
    >
      <span className="tabular-nums">
        Showing <strong className="font-medium text-text">{start}</strong>–
        <strong className="font-medium text-text">{end}</strong> of{' '}
        <strong className="font-medium text-text">{totalItems}</strong>
      </span>

      <div className="flex items-center gap-1">
        <Button
          variant="secondary"
          size="sm"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
          aria-label="Previous page"
        >
          Prev
        </Button>

        {pageNumbers.map((p, idx) => {
          const prev = pageNumbers[idx - 1];
          const showEllipsis = prev !== undefined && p - prev > 1;
          return (
            <span key={p} className="inline-flex items-center gap-1">
              {showEllipsis && <span className="px-1.5">…</span>}
              <button
                type="button"
                onClick={() => onPageChange(p)}
                aria-current={p === safePage ? 'page' : undefined}
                aria-label={`Page ${p}`}
                className={cn(
                  'h-10 min-w-[40px] rounded-lg px-2 text-xs font-medium tabular-nums transition-colors duration-fast sm:h-8 sm:min-w-[32px]',
                  p === safePage
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-surface border border-border text-text hover:bg-surface-subtle',
                )}
              >
                {p}
              </button>
            </span>
          );
        })}

        <Button
          variant="secondary"
          size="sm"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
          aria-label="Next page"
        >
          Next
        </Button>
      </div>
    </nav>
  );
}
