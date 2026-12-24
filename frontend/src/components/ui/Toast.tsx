import { useCallback, useState } from 'react';
import type { ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { ToastContext } from './toastContext';
import type { ToastItem } from './toastContext';

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    ({ durationMs, ...rest }: Omit<ToastItem, 'id'> & { durationMs?: number }) => {
      // Errors stay longer so there is time to read what went wrong.
      const effectiveDuration = durationMs ?? (rest.variant === 'error' ? 7000 : 4500);
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...rest, id }]);
      if (effectiveDuration > 0) {
        globalThis.setTimeout(() => {
          dismissToast(id);
        }, effectiveDuration);
      }
    },
    [dismissToast],
  );

  return (
    <ToastContext.Provider value={{ pushToast, dismissToast }}>
      {children}
      <div
        aria-live="polite"
        aria-label="Notifications"
        className="pointer-events-none fixed inset-x-0 top-[calc(4.5rem+env(safe-area-inset-top))] z-[60] mx-auto flex w-full max-w-sm flex-col gap-2 px-3 sm:inset-x-auto sm:right-4 sm:px-0 md:bottom-5 md:top-auto"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.variant === 'error' ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-2xl border border-border bg-surface/95 p-3.5 pl-4 shadow-popover backdrop-blur animate-slide-up',
              // Coloured edge that says the outcome at a glance.
              'before:absolute before:inset-y-0 before:left-0 before:w-1',
              toast.variant === 'success' && 'before:bg-success',
              toast.variant === 'error' && 'before:bg-danger',
              toast.variant === 'info' && 'before:bg-primary',
            )}
          >
            <span
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl',
                toast.variant === 'success' && 'bg-status-emerald-bg text-success',
                toast.variant === 'error' && 'bg-status-rose-bg text-danger',
                toast.variant === 'info' && 'bg-primary-soft text-primary',
              )}
            >
              {toast.variant === 'success' && (
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              )}
              {toast.variant === 'error' && <AlertCircle className="h-4 w-4" aria-hidden="true" />}
              {toast.variant === 'info' && <Info className="h-4 w-4" aria-hidden="true" />}
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="text-sm font-semibold text-text">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs text-text-muted">{toast.description}</p>
              )}
              {toast.actionLabel && toast.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    toast.onAction?.();
                    dismissToast(toast.id);
                  }}
                  className="mt-1.5 text-xs font-semibold text-primary hover:underline"
                >
                  {toast.actionLabel}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="-m-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-text-muted hover:bg-surface-subtle hover:text-text"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
