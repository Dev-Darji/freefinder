import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { platform } from '@/platform';

export interface TooltipProps {
  content: string;
  children: ReactNode;
  className?: string;
}

export function Tooltip({ content, children, className }: TooltipProps) {
  const [visible, setVisible] = useState(false);
  const wrapperRef = useRef<HTMLSpanElement | null>(null);
  const id = useId();

  useEffect(() => {
    if (!visible) return;
    const unsubPointer = platform.dom.subscribePointerDown((target) => {
      if (wrapperRef.current && target instanceof Node && !wrapperRef.current.contains(target)) {
        setVisible(false);
      }
    });
    const unsubKey = platform.dom.subscribeKeydown((e) => {
      if (e.key === 'Escape') setVisible(false);
    });
    return () => {
      unsubPointer();
      unsubKey();
    };
  }, [visible]);

  return (
    <span
      ref={wrapperRef}
      className={cn('relative inline-flex items-center', className)}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
      onClick={(e) => {
        e.stopPropagation();
        setVisible((prev) => !prev);
      }}
      aria-describedby={visible ? id : undefined}
    >
      {children}
      {visible && (
        <span
          id={id}
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 z-40 mb-2 w-max max-w-xs -translate-x-1/2 rounded-lg border border-border-strong bg-text px-2.5 py-1.5 text-xs font-normal text-surface shadow-popover"
        >
          {content}
        </span>
      )}
    </span>
  );
}
