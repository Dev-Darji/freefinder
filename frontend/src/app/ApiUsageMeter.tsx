import { useDiscoveryQuota } from '@/features/discovery/api/discoveryApi';
import { useAiQuota } from '@/features/studio/api/studioApi';
import { cn } from '@/lib/cn';

function UsageBar({
  label,
  used,
  limit,
  collapsed,
}: {
  label: string;
  used: number;
  limit: number;
  collapsed: boolean;
}) {
  const percent = Math.min(100, Math.round((used / limit) * 100));
  const summary = `${label}: ${used} of ${limit} requests used today, ${Math.max(0, limit - used)} left`;
  return (
    <div title={summary}>
      {!collapsed && (
        <div className="mb-1 flex justify-between gap-2 text-[11px] text-text-muted">
          <span className="truncate">{label}</span>
          <span className="shrink-0 font-semibold tabular-nums text-text">
            {Math.max(0, limit - used)} left of {limit}
          </span>
        </div>
      )}
      <div
        role="progressbar"
        aria-label={`${label} requests today`}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={Math.min(used, limit)}
        aria-valuetext={summary}
        className="h-1.5 overflow-hidden rounded-full bg-surface-subtle ring-1 ring-border"
      >
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-slow',
            percent >= 100 ? 'bg-danger' : percent >= 80 ? 'bg-warning' : 'bg-primary',
          )}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

/** Today's API requests against the app's daily limits, shown in the sidebar. */
export function ApiUsageMeter({ collapsed }: { collapsed: boolean }) {
  const { data: search } = useDiscoveryQuota();
  const { data: ai } = useAiQuota();
  if (!search && !ai) return null;

  return (
    <section aria-label="API usage today" className="space-y-2 border-t border-border px-4 py-3">
      {!collapsed && (
        <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
          API usage today
        </p>
      )}
      {search && (
        <UsageBar
          label={search.provider === 'places' ? 'Google Places' : 'Business search'}
          used={search.usedToday}
          limit={search.dailyLimit}
          collapsed={collapsed}
        />
      )}
      {ai?.configured && (
        <UsageBar
          label="Gemini AI"
          used={ai.usedToday}
          limit={ai.dailyLimit}
          collapsed={collapsed}
        />
      )}
      {ai && !ai.configured && !collapsed && (
        <p className="text-[11px] text-text-muted">Gemini AI: not connected</p>
      )}
    </section>
  );
}
