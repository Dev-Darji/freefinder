import { forwardRef, useId } from 'react';
import type { SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  helperText?: string;
  error?: string;
  options: readonly SelectOption[];
  placeholder?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, helperText, error, options, placeholder, className, id, ...props },
  ref,
) {
  const autoId = useId();
  const selectId = id ?? autoId;

  return (
    <div className="w-full">
      {label && (
        <label htmlFor={selectId} className="mb-1.5 block text-sm font-medium text-text">
          {label}
        </label>
      )}
      <div className="relative">
        <select
          ref={ref}
          id={selectId}
          aria-invalid={Boolean(error)}
          className={cn(
            'h-11 w-full appearance-none rounded-xl border bg-surface pl-3 pr-9 text-base text-text shadow-card sm:h-10 sm:text-sm',
            'transition-all duration-fast hover:border-border-strong focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/15',
            'disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:opacity-60',
            error ? 'border-danger focus:border-danger focus:ring-danger/15' : 'border-border',
            className,
          )}
          {...props}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value} disabled={opt.disabled}>
              {opt.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
          aria-hidden="true"
        />
      </div>
      {error ? (
        <p className="mt-1 text-xs text-danger" role="alert">
          {error}
        </p>
      ) : (
        helperText && <p className="mt-1 text-xs text-text-muted">{helperText}</p>
      )}
    </div>
  );
});

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  helperText?: string;
  error?: string;
  showCharCount?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, helperText, error, showCharCount, maxLength, value, className, id, ...props },
  ref,
) {
  const autoId = useId();
  const textareaId = id ?? autoId;
  const currentLength = typeof value === 'string' ? value.length : 0;

  return (
    <div className="w-full">
      {label && (
        <label htmlFor={textareaId} className="mb-1.5 block text-sm font-medium text-text">
          {label}
        </label>
      )}
      <textarea
        ref={ref}
        id={textareaId}
        value={value}
        maxLength={maxLength}
        aria-invalid={Boolean(error)}
        className={cn(
          'w-full rounded-xl border bg-surface p-3 text-base leading-relaxed text-text shadow-card placeholder:text-text-muted sm:text-sm',
          'transition-all duration-fast hover:border-border-strong focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/15',
          'disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:opacity-60',
          error ? 'border-danger focus:border-danger focus:ring-danger/15' : 'border-border',
          className,
        )}
        {...props}
      />
      <div className="mt-1 flex items-center justify-between gap-2">
        <div>
          {error ? (
            <p className="text-xs text-danger" role="alert">
              {error}
            </p>
          ) : (
            helperText && <p className="text-xs text-text-muted">{helperText}</p>
          )}
        </div>
        {showCharCount && (
          <span className="text-xs text-text-muted tabular-nums">
            {currentLength}
            {maxLength ? ` / ${maxLength}` : ' chars'}
          </span>
        )}
      </div>
    </div>
  );
});
