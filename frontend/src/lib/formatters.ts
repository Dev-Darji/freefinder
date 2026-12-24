import { platform } from '@/platform';

export function getCssRgbColor(cssVarName: string, alpha = 1): string {
  const raw = platform.dom.getCssVar(cssVarName);
  if (!raw) {
    return `rgb(var(${cssVarName}))`;
  }
  const parts = raw.split(/\s+/).join(', ');
  return alpha < 1 ? `rgba(${parts}, ${alpha})` : `rgb(${parts})`;
}

const UTF8_BOM = String.fromCharCode(0xfeff);

export function exportRowsToCsv(
  filename: string,
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<string | number | boolean | null | undefined>>,
): void {
  const escapeCell = (value: string | number | boolean | null | undefined): string => {
    let str = value === null || value === undefined ? '' : String(value);
    // Neutralise spreadsheet formula injection from third-party text (e.g. business names).
    if (typeof value === 'string' && /^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ];
  // BOM lets Excel detect UTF-8, so Hindi / Gujarati text opens correctly.
  platform.files.downloadTextFile(
    filename,
    `${UTF8_BOM}${lines.join('\r\n')}`,
    'text/csv;charset=utf-8;',
  );
}

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const shortDateFormatter = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
});
const dateTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
});
const numberFormatter = new Intl.NumberFormat('en-IN');

export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

export function formatDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  return Number.isNaN(parsed.getTime()) ? isoDate : shortDateFormatter.format(parsed);
}

export function formatDateTime(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return dateTimeFormatter.format(parsed);
}

export function formatRelativeTime(isoDate: string): string {
  const target = new Date(isoDate).getTime();
  if (Number.isNaN(target)) return isoDate;
  const diffSec = Math.round((target - Date.now()) / 1000);
  const absSec = Math.abs(diffSec);
  if (absSec < 60) return 'Just now';
  const diffMin = Math.round(diffSec / 60);
  if (Math.abs(diffMin) < 60) return rtf.format(diffMin, 'minute');
  const diffHours = Math.round(diffMin / 60);
  if (Math.abs(diffHours) < 24) return rtf.format(diffHours, 'hour');
  const diffDays = Math.round(diffHours / 24);
  if (Math.abs(diffDays) < 30) return rtf.format(diffDays, 'day');
  return shortDateFormatter.format(new Date(isoDate));
}
