import { cloneElement, isValidElement, useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { platform } from '@/platform';

interface TriggerAriaProps {
  'aria-haspopup'?: 'menu';
  'aria-expanded'?: boolean;
  'aria-controls'?: string;
}

export interface DropdownItem {
  id: string;
  label: string;
  icon?: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export interface DropdownProps {
  trigger: ReactNode;
  items: readonly DropdownItem[];
  align?: 'left' | 'right';
  className?: string;
}

export function Dropdown({ trigger, items, align = 'right', className }: DropdownProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuId = useId();

  const getEnabledItems = (): HTMLButtonElement[] =>
    Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])') ??
        [],
    );

  const focusTrigger = () => {
    const triggerEl = containerRef.current?.querySelector<HTMLElement>(
      'button, [href], [tabindex]:not([tabindex="-1"])',
    );
    platform.dom.focusElement(triggerEl ?? null);
  };

  useEffect(() => {
    if (!open) return;
    // Move focus into the menu so arrow keys work immediately.
    platform.dom.focusElement(getEnabledItems()[0] ?? null);
    return platform.dom.subscribePointerDown((target) => {
      if (
        containerRef.current &&
        target instanceof Node &&
        !containerRef.current.contains(target)
      ) {
        setOpen(false);
      }
    });
  }, [open]);

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!open) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    const enabled = getEnabledItems();
    const current = platform.dom.getActiveElement();
    const idx = enabled.findIndex((el) => el === current);
    switch (e.key) {
      case 'Escape':
        // preventDefault marks the event handled so an enclosing Drawer/Modal stays open.
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        focusTrigger();
        break;
      case 'ArrowDown':
        e.preventDefault();
        platform.dom.focusElement(enabled[(idx + 1) % enabled.length] ?? null);
        break;
      case 'ArrowUp':
        e.preventDefault();
        platform.dom.focusElement(enabled[(idx - 1 + enabled.length) % enabled.length] ?? null);
        break;
      case 'Home':
        e.preventDefault();
        platform.dom.focusElement(enabled[0] ?? null);
        break;
      case 'End':
        e.preventDefault();
        platform.dom.focusElement(enabled[enabled.length - 1] ?? null);
        break;
      case 'Tab':
        setOpen(false);
        break;
      default:
        break;
    }
  };

  return (
    <div
      ref={containerRef}
      className={cn('relative inline-block', className)}
      onKeyDown={handleKeyDown}
    >
      <div
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
      >
        {isValidElement<TriggerAriaProps>(trigger)
          ? cloneElement(trigger, {
              'aria-haspopup': 'menu',
              'aria-expanded': open,
              'aria-controls': open ? menuId : undefined,
            })
          : trigger}
      </div>
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          className={cn(
            'absolute z-40 mt-1.5 min-w-[180px] rounded-xl border border-border bg-surface p-1 shadow-popover animate-scale-in',
            align === 'right' ? 'right-0 origin-top-right' : 'left-0 origin-top-left',
          )}
        >
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              tabIndex={-1}
              disabled={item.disabled}
              onClick={(e) => {
                e.stopPropagation();
                if (!item.disabled) {
                  setOpen(false);
                  item.onSelect();
                }
              }}
              className={cn(
                'flex min-h-[40px] w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors duration-fast sm:min-h-0',
                'focus:outline-none disabled:cursor-not-allowed disabled:opacity-50',
                item.danger
                  ? 'text-danger hover:bg-danger-soft focus:bg-danger-soft'
                  : 'text-text hover:bg-surface-subtle focus:bg-surface-subtle',
              )}
            >
              {item.icon && <span className="shrink-0">{item.icon}</span>}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
