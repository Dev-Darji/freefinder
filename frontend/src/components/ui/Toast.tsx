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
        className="pointer-events-none fixed bottom-20 right-4 z-[60] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0 md:bottom-5"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.variant === 'error' ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto flex items-start gap-3 rounded-xl border bg-surface p-3.5 shadow-popover animate-slide-up',
              toast.variant === 'success' && 'border-status-emerald-border',
              toast.variant === 'error' && 'border-status-rose-border',
              toast.variant === 'info' && 'border-status-sky-border',
            )}
          >
            <span className="mt-0.5 shrink-0">
              {toast.variant === 'success' && (
                <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
              )}
              {toast.variant === 'error' && (
                <AlertCircle className="h-4 w-4 text-danger" aria-hidden="true" />
              )}
              {toast.variant === 'info' && (
                <Info className="h-4 w-4 text-info" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-text">{toast.title}</p>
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
