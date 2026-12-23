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
  primary: cn(
    'bg-primary bg-brand-gradient text-primary-foreground border border-transparent',
    'shadow-glow shadow-inner-highlight hover:shadow-glow-lg hover:brightness-[1.08]',
    'enabled:hover:-translate-y-px',
  ),
  secondary: cn(
    'bg-surface text-text border border-border shadow-card',
    'hover:border-border-strong hover:bg-surface-subtle enabled:hover:-translate-y-px',
  ),
  ghost:
    'bg-transparent text-text-muted hover:text-text hover:bg-surface-subtle border border-transparent',
  danger: cn(
    'bg-danger text-primary-foreground border border-transparent shadow-card',
    'hover:brightness-110 enabled:hover:-translate-y-px',
  ),
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-9 px-3 text-xs gap-1.5 rounded-lg',
  md: 'h-10 px-4 text-sm gap-2 rounded-xl',
  lg: 'h-12 px-6 text-[15px] gap-2 rounded-xl',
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
        'inline-flex items-center justify-center font-semibold tracking-[-0.005em]',
        'transition-all duration-fast ease-smooth active:scale-[0.97]',
        'disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none',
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
