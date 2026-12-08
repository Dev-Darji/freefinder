import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { platform } from '@/platform';

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  headerActions?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  widthClassName?: string;
  mobileVariant?: 'right' | 'bottom';
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  headerActions,
  children,
  footer,
  widthClassName = 'sm:max-w-xl',
  mobileVariant = 'right',
}: DrawerProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const prevActive = platform.dom.getActiveElement();
    platform.dom.focusElement(panelRef.current);
    platform.dom.setBodyScrollLock(true);

    const unsubKey = platform.dom.subscribeKeydown((e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    });

    return () => {
      unsubKey();
      platform.dom.setBodyScrollLock(false);
      if (prevActive instanceof HTMLElement) {
        platform.dom.focusElement(prevActive);
      }
    };
  }, [open, onClose]);

  if (!open) return null;

  const isBottomSheetOnMobile = mobileVariant === 'bottom';

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 flex',
        isBottomSheetOnMobile
          ? 'items-end justify-center sm:items-stretch sm:justify-end'
          : 'justify-end',
      )}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        className="fixed inset-0 bg-text/35 backdrop-blur-[1px] transition-opacity duration-normal"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        ref={panelRef}
        tabIndex={-1}
        className={cn(
          'relative z-10 flex w-full flex-col border-border bg-surface shadow-popover focus:outline-none',
          isBottomSheetOnMobile
            ? 'max-h-[88dvh] rounded-t-2xl border-t pb-safe sm:h-[100dvh] sm:max-h-[100dvh] sm:rounded-none sm:border-t-0 sm:border-l sm:pb-0'
            : 'h-[100dvh] border-l pt-safe pb-safe sm:pt-0 sm:pb-0',
          widthClassName,
        )}
      >
        {isBottomSheetOnMobile && (
          <div className="flex justify-center pt-2 sm:hidden" aria-hidden="true">
            <span className="h-1 w-10 rounded-full bg-border-strong" />
          </div>
        )}

        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="truncate text-lg font-semibold text-text">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 truncate text-xs text-text-muted">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {headerActions}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-text-muted transition-colors duration-fast hover:bg-surface-subtle hover:text-text sm:h-8 sm:w-8"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">{children}</div>

        {footer && <div className="border-t border-border bg-surface px-5 py-3.5">{footer}</div>}
      </aside>
    </div>
  );
}
