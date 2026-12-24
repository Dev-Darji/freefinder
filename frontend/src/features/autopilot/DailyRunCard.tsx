import { useState } from 'react';
import { CalendarClock } from 'lucide-react';
import type { AutopilotPlan, AutopilotRequest } from '@lead-finder/shared';
import { Button, Select, useToast } from '@/components/ui';
import { formatDateTime } from '@/lib/formatters';
import { useAutopilotPlan, useSaveAutopilotPlan } from './autopilotApi';

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, hour) => ({
  value: String(hour),
  label: `${hour % 12 || 12}:00 ${hour < 12 ? 'AM' : 'PM'}`,
}));

function lastRunText(plan: AutopilotPlan): string {
  if (!plan.lastRunAt) return 'It has not run yet.';
  const when = formatDateTime(plan.lastRunAt);
  if (plan.lastError) return `Last run ${when} failed: ${plan.lastError}`;
  if (plan.lastMessagesReady === null) return `Last started ${when}.`;
  return `Last run ${when}: ${plan.lastMessagesReady} messages prepared.`;
}

/** Turns the settings chosen in the autopilot form into a run that repeats every day. */
export function DailyRunCard({ settings }: { settings: AutopilotRequest | null }) {
  const { pushToast } = useToast();
  const { data } = useAutopilotPlan();
  const save = useSaveAutopilotPlan();
  const [pickedHour, setPickedHour] = useState<string | null>(null);
  const plan = data?.plan ?? null;
  const active = plan?.enabled ? plan : null;
  const hour = pickedHour ?? String(plan?.hour ?? 9);

  const submit = (request: AutopilotRequest, enabled: boolean) => {
    void save
      .mutateAsync({ ...request, enabled, hour: Number(hour) })
      .then(() =>
        pushToast({
          variant: 'success',
          title: enabled ? 'Daily run saved' : 'Daily run turned off',
        }),
      )
      .catch((err: unknown) =>
        pushToast({
          variant: 'error',
          title: 'Could not save the daily run',
          description: err instanceof Error ? err.message : undefined,
        }),
      );
  };

  return (
    <section className="space-y-3 rounded-xl border border-border bg-canvas p-3.5">
      <div className="flex items-start gap-2.5">
        <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-text">
            {active
              ? `Runs every day at ${HOUR_OPTIONS[active.hour]?.label ?? ''} for ${active.city}`
              : 'Run every day'}
          </h3>
          <p className="mt-0.5 text-xs text-text-muted">
            {active
              ? lastRunText(active)
              : 'New messages will be waiting in Studio. Uses the settings above.'}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-32">
          <Select
            aria-label="Daily run time (India)"
            value={hour}
            onChange={(e) => setPickedHour(e.target.value)}
            options={HOUR_OPTIONS}
          />
        </div>
        <Button
          variant="secondary"
          loading={save.isPending}
          disabled={!settings}
          disabledReason="Enter a location first"
          onClick={() => {
            if (settings) submit(settings, true);
          }}
        >
          {active ? 'Update' : 'Turn on'}
        </Button>
        {active && (
          <Button variant="ghost" disabled={save.isPending} onClick={() => submit(active, false)}>
            Turn off
          </Button>
        )}
      </div>
    </section>
  );
}
