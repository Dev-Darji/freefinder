import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { platform } from '@/platform';
import { Button } from './Button';
import { Input } from './Input';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const SIZE_CLASSES: Record<NonNullable<ModalProps['size']>, string> = {
  sm: 'sm:max-w-md',
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-4xl',
};

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
}: ModalProps) {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const prevActive = platform.dom.getActiveElement();
    platform.dom.focusElement(dialogRef.current);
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
    >
      <div
        className="fixed inset-0 bg-text/40 backdrop-blur-[1px] transition-opacity duration-fast"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={cn(
          'relative z-10 flex h-[100dvh] w-full flex-col border-0 bg-surface shadow-popover focus:outline-none',
          'sm:h-auto sm:max-h-[90dvh] sm:rounded-xl sm:border sm:border-border',
          'pt-safe pb-safe sm:pt-0 sm:pb-0',
          SIZE_CLASSES[size],
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div>
            <h2 id={titleId} className="text-base font-semibold text-text">
              {title}
            </h2>
            {description && (
              <p id={descId} className="mt-1 text-xs text-text-muted">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-text-muted transition-colors duration-fast hover:bg-surface-subtle hover:text-text sm:h-8 sm:w-8"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-border px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'primary' | 'danger';
  loading?: boolean;
  requireConfirmText?: string;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  loading = false,
  requireConfirmText,
}: ConfirmDialogProps) {
  const [typedText, setTypedText] = useState('');

  useEffect(() => {
    if (!open) setTypedText('');
  }, [open]);

  const canConfirm = requireConfirmText ? typedText.trim() === requireConfirmText.trim() : true;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={variant}
            onClick={() => {
              if (canConfirm) onConfirm();
            }}
            loading={loading}
            disabled={!canConfirm}
            disabledReason={
              requireConfirmText ? `Type "${requireConfirmText}" to enable` : undefined
            }
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm text-text-muted">{description}</p>
      {requireConfirmText && (
        <div className="mt-4">
          <Input
            label={`Type "${requireConfirmText}" to confirm`}
            value={typedText}
            onChange={(e) => setTypedText(e.target.value)}
            placeholder={requireConfirmText}
            autoFocus
          />
        </div>
      )}
    </Modal>
  );
}
