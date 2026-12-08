import { Fragment } from 'react';
import { CheckCheck, Phone } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface WhatsAppPreviewProps {
  businessName: string;
  message: string;
  timestamp?: string;
  delivered?: boolean;
  className?: string;
}

function renderFormattedLine(line: string) {
  const parts = line.split(/(\*[^*]+\*|_[^_]+_)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <strong key={idx} className="font-semibold">
          {part.slice(1, -1)}
        </strong>
      );
    }
    if (part.startsWith('_') && part.endsWith('_') && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

export function WhatsAppPreview({
  businessName,
  message,
  timestamp = '10:42 AM',
  delivered = true,
  className,
}: WhatsAppPreviewProps) {
  const lines = message.trim() ? message.split('\n') : ['Your message preview will appear here...'];
  const initials = businessName
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');

  return (
    <div className={cn('overflow-hidden rounded-xl border border-border shadow-card', className)}>
      {/* Chat Header */}
      <div className="flex items-center justify-between bg-whatsapp-header px-3.5 py-2.5 text-primary-foreground">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface/20 text-xs font-semibold">
            {initials || 'B'}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{businessName}</p>
            <p className="text-[11px] opacity-80">WhatsApp Business Cloud</p>
          </div>
        </div>
        <Phone className="h-4 w-4 opacity-80" aria-hidden="true" />
      </div>

      {/* Chat Body */}
      <div className="bg-whatsapp-canvas p-4 min-h-[190px] flex flex-col justify-end">
        <div className="ml-auto max-w-[92%] rounded-xl rounded-tr-sm bg-whatsapp-bubble px-3.5 py-2.5 text-sm text-text shadow-card">
          <div className="space-y-1 break-words leading-relaxed">
            {lines.map((line, i) => (
              <p key={i} className={line.trim() === '' ? 'h-2' : ''}>
                {renderFormattedLine(line)}
              </p>
            ))}
          </div>
          <div className="mt-1.5 flex items-center justify-end gap-1 text-[11px] text-text-muted tabular-nums">
            <span>{timestamp}</span>
            {delivered && (
              <CheckCheck className="h-3.5 w-3.5 text-whatsapp-tick" aria-label="Delivered" />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
