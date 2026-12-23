import { useId } from 'react';
import { cn } from '@/lib/cn';

/**
 * FreeFinder mark: a location pin whose head is a globe lens (a business place and its
 * missing website), with a spark for the lead just discovered. Drawn on the brand
 * gradient tile. Gradient ids are unique per instance so several marks can share a page.
 */
export function BrandMark({ className }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  const tileId = `ff-tile-${uid}`;
  const sheenId = `ff-sheen-${uid}`;

  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={cn('h-8 w-8 shrink-0', className)}
    >
      <defs>
        <linearGradient id={tileId} x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="rgb(var(--color-primary))" />
          <stop offset="1" stopColor="rgb(var(--color-accent))" />
        </linearGradient>
        <linearGradient id={sheenId} x1="16" y1="1" x2="16" y2="16" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff" stopOpacity="0.28" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="30" height="30" rx="9" fill={`url(#${tileId})`} />
      <rect x="1" y="1" width="30" height="15" rx="9" fill={`url(#${sheenId})`} />
      {/* Pin */}
      <path
        d="M16 26.6c-.42 0-.82-.2-1.07-.54C12.4 22.7 8.6 18.4 8.6 13.9a7.4 7.4 0 0 1 14.8 0c0 4.5-3.8 8.8-6.33 12.16-.25.34-.65.54-1.07.54Z"
        fill="#fff"
      />
      {/* Globe lens inside the pin head */}
      <circle cx="16" cy="13.9" r="3.7" stroke={`url(#${tileId})`} strokeWidth="1.7" />
      <ellipse cx="16" cy="13.9" rx="1.45" ry="3.7" stroke={`url(#${tileId})`} strokeWidth="1.2" />
      <path d="M12.4 13.9h7.2" stroke={`url(#${tileId})`} strokeWidth="1.2" strokeLinecap="round" />
      {/* Discovery spark */}
      <path
        d="M24.6 5.2l.62 1.58 1.58.62-1.58.62-.62 1.58-.62-1.58-1.58-.62 1.58-.62.62-1.58Z"
        fill="rgb(var(--color-accent-2))"
        stroke="#fff"
        strokeWidth="0.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Logo lockup: mark + wordmark, with an optional tagline line. */
export function BrandLogo({
  className,
  markClassName,
  tagline,
  compact = false,
}: {
  className?: string;
  markClassName?: string;
  tagline?: string;
  compact?: boolean;
}) {
  return (
    <span className={cn('flex min-w-0 items-center gap-2.5', className)}>
      <BrandMark className={markClassName} />
      {!compact && (
        <span className="min-w-0">
          <span className="block truncate font-display text-[15px] font-bold leading-5 tracking-tight text-text">
            Free<span className="text-gradient">Finder</span>
          </span>
          {tagline && (
            <span className="block truncate text-[11px] font-medium text-text-muted">
              {tagline}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
