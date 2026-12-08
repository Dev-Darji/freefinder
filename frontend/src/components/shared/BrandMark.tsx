import { cn } from '@/lib/cn';

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={cn('h-8 w-8 shrink-0', className)}
    >
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="7"
        className="fill-primary stroke-primary"
        strokeWidth="1.5"
      />
      <circle
        cx="15.5"
        cy="15.5"
        r="7.5"
        stroke="currentColor"
        strokeOpacity="0.35"
        strokeWidth="1.75"
        className="text-primary-foreground"
      />
      <path
        d="M9.5 16.5H13L15 11.5L17.5 20L19.5 15H22.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-primary-foreground"
      />
      <circle cx="23.5" cy="8.5" r="2" fill="currentColor" className="text-primary-foreground" />
    </svg>
  );
}
