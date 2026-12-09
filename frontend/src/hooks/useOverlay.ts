import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { platform } from '@/platform';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/** Open overlays, innermost last. Only the top layer reacts to Escape / back. */
const overlayStack: symbol[] = [];

function isTopLayer(id: symbol): boolean {
  return overlayStack[overlayStack.length - 1] === id;
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.getClientRects().length > 0,
  );
}

export interface UseOverlayOptions {
  open: boolean;
  onClose: () => void;
  /** The dialog panel. Receives focus when nothing inside requests it. */
  containerRef: RefObject<HTMLElement | null>;
  /** Lock page scroll while open (default true). */
  lockScroll?: boolean;
}

/**
 * Shared behaviour for modal surfaces (Modal, Drawer, mobile nav):
 * focus trap, focus restore, Escape / Android back on the top-most layer only,
 * and reference-counted body scroll lock.
 *
 * `onClose` is read through a ref, so passing an inline arrow does not
 * re-run the effect (which previously stole focus from inputs on every render).
 */
export function useOverlay({ open, onClose, containerRef, lockScroll = true }: UseOverlayOptions) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const id = Symbol('overlay');
    overlayStack.push(id);

    const previouslyFocused = platform.dom.getActiveElement();
    const container = containerRef.current;
    // Respect children that focused themselves (e.g. `autoFocus` inputs).
    const active = platform.dom.getActiveElement();
    if (container && !(active instanceof Node && container.contains(active))) {
      platform.dom.focusElement(container);
    }
    if (lockScroll) platform.dom.setBodyScrollLock(true);

    const unsubKey = platform.dom.subscribeKeydown((e) => {
      if (!isTopLayer(id) || e.defaultPrevented) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !container) return;
      const focusables = getFocusableElements(container);
      if (focusables.length === 0) {
        e.preventDefault();
        platform.dom.focusElement(container);
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const current = platform.dom.getActiveElement();
      const outside = !(current instanceof Node && container.contains(current));
      if (e.shiftKey && (current === first || current === container || outside)) {
        e.preventDefault();
        platform.dom.focusElement(last ?? null);
      } else if (!e.shiftKey && (current === last || outside)) {
        e.preventDefault();
        platform.dom.focusElement(first ?? null);
      }
    });

    const unsubBack = platform.backButton.subscribe(() => {
      if (!isTopLayer(id)) return false;
      onCloseRef.current();
      return true;
    });

    return () => {
      unsubKey();
      unsubBack();
      const idx = overlayStack.indexOf(id);
      if (idx >= 0) overlayStack.splice(idx, 1);
      if (lockScroll) platform.dom.setBodyScrollLock(false);
      if (previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected) {
        platform.dom.focusElement(previouslyFocused);
      }
    };
  }, [open, containerRef, lockScroll]);
}
