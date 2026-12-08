import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  disabledReason?: string;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-primary-foreground hover:bg-primary-hover border border-transparent shadow-card',
  secondary: 'bg-surface text-text border border-border-strong hover:bg-surface-subtle shadow-card',
  ghost:
    'bg-transparent text-text-muted hover:text-text hover:bg-surface-subtle border border-transparent',
  danger:
    'bg-danger text-primary-foreground hover:opacity-90 border border-transparent shadow-card',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-9 px-3 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-11 px-5 text-base gap-2',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  leftIcon,
  rightIcon,
  disabled,
  disabledReason,
  className,
  children,
  type = 'button',
  title,
  ...props
}: ButtonProps) {
  const isDisabled = Boolean(disabled) || loading;
  const resolvedTitle = isDisabled && disabledReason ? disabledReason : title;

  return (
    <button
      type={type}
      disabled={isDisabled}
      title={resolvedTitle}
      aria-busy={loading}
      className={cn(
        'inline-flex items-center justify-center rounded-lg font-medium transition-all duration-fast active:scale-[0.985]',
        'disabled:cursor-not-allowed disabled:opacity-50',
        'whitespace-nowrap select-none min-h-[44px] sm:min-h-0',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
      ) : (
        leftIcon && <span className="shrink-0 inline-flex items-center">{leftIcon}</span>
      )}
      {children && <span>{children}</span>}
      {!loading && rightIcon && (
        <span className="shrink-0 inline-flex items-center">{rightIcon}</span>
      )}
    </button>
  );
}
