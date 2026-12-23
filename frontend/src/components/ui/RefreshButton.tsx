import { RefreshCw } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Button } from './Button';
import type { ButtonProps } from './Button';

export interface RefreshButtonProps extends Omit<ButtonProps, 'leftIcon' | 'loading'> {
  /** True while the refresh request runs: the icon spins and further clicks are blocked. */
  refreshing: boolean;
  iconClassName?: string;
}

/**
 * A button whose refresh icon rotates while its request is in flight, instead of being
 * swapped for a generic spinner. The caller owns the request and its success/error toast.
 */
export function RefreshButton({
  refreshing,
  disabled,
  iconClassName,
  variant = 'secondary',
  size = 'sm',
  children,
  ...props
}: RefreshButtonProps) {
  return (
    <Button
      variant={variant}
      size={size}
      disabled={disabled || refreshing}
      aria-busy={refreshing}
      leftIcon={
        <RefreshCw
          aria-hidden="true"
          className={cn('h-3.5 w-3.5', refreshing && 'animate-spin', iconClassName)}
        />
      }
      {...props}
    >
      {children}
    </Button>
  );
}
