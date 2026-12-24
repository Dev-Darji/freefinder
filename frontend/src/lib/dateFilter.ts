/** 'ALL', a preset, or one day as YYYY-MM-DD in the user's time zone. */
export type DateFilterValue = string;

export const DATE_PRESETS = [
  { value: 'ALL', label: 'All dates' },
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
] as const;

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isDayValue(value: DateFilterValue): boolean {
  return DAY_PATTERN.test(value) && !Number.isNaN(new Date(`${value}T00:00:00`).getTime());
}

export function parseDateFilter(raw: string | null): DateFilterValue {
  if (!raw) return 'ALL';
  return isDayValue(raw) || DATE_PRESETS.some((p) => p.value === raw) ? raw : 'ALL';
}

/** Today as YYYY-MM-DD in the user's time zone. */
export function todayValue(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** The moments a filter covers: from (inclusive) up to `to` (exclusive). */
export function dateFilterRange(value: DateFilterValue): {
  createdFrom?: string;
  createdTo?: string;
} {
  const startOfDay = (daysFromBase: number, base = new Date()) =>
    new Date(base.getFullYear(), base.getMonth(), base.getDate() + daysFromBase).toISOString();
  if (isDayValue(value)) {
    const day = new Date(`${value}T00:00:00`);
    return { createdFrom: startOfDay(0, day), createdTo: startOfDay(1, day) };
  }
  switch (value) {
    case 'today':
      return { createdFrom: startOfDay(0) };
    case 'yesterday':
      return { createdFrom: startOfDay(-1), createdTo: startOfDay(0) };
    case '7d':
      return { createdFrom: startOfDay(-6) };
    case '30d':
      return { createdFrom: startOfDay(-29) };
    default:
      return {};
  }
}
