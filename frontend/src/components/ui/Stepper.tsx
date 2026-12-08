import { Check } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface StepItem {
  id: string;
  title: string;
  description?: string;
}

export interface StepperProps {
  steps: readonly StepItem[];
  currentStepIndex: number;
  onStepClick?: (index: number) => void;
  className?: string;
}

export function Stepper({ steps, currentStepIndex, onStepClick, className }: StepperProps) {
  return (
    <nav aria-label="Wizard progress" className={cn('w-full', className)}>
      <ol className="grid grid-cols-1 gap-2 sm:grid-cols-5 sm:gap-3">
        {steps.map((step, index) => {
          const isCompleted = index < currentStepIndex;
          const isCurrent = index === currentStepIndex;
          const clickable = Boolean(onStepClick) && index < currentStepIndex;

          return (
            <li key={step.id} className="relative">
              <button
                type="button"
                disabled={!clickable}
                onClick={() => clickable && onStepClick?.(index)}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors duration-fast',
                  isCurrent && 'border-primary bg-primary-soft/60',
                  isCompleted && 'border-status-emerald-border bg-surface hover:bg-surface-subtle',
                  !isCurrent && !isCompleted && 'border-border bg-surface opacity-70',
                  clickable ? 'cursor-pointer' : 'cursor-default',
                )}
              >
                <span
                  className={cn(
                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums',
                    isCompleted && 'bg-success text-primary-foreground',
                    isCurrent && 'bg-primary text-primary-foreground',
                    !isCurrent && !isCompleted && 'bg-surface-subtle text-text-muted',
                  )}
                >
                  {isCompleted ? <Check className="h-4 w-4" aria-hidden="true" /> : index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p
                    className={cn(
                      'truncate text-xs font-semibold',
                      isCurrent ? 'text-primary' : 'text-text',
                    )}
                  >
                    {step.title}
                  </p>
                  {step.description && (
                    <p className="truncate text-xs text-text-muted">{step.description}</p>
                  )}
                </div>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
