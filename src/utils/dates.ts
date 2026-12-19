const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const WEEKDAYS = 'Sun Mon Tue Wed Thu Fri Sat'.split(' ');

export type DateRange = 'all' | 'today' | 'yesterday' | 'week' | 'month';

export const DATE_RANGES: Array<{ key: DateRange; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'week', label: 'Last 7 days' },
  { key: 'month', label: 'Last 30 days' },
];

function parseDate(iso: string): Date | null {
  const date = new Date(iso);
  return iso && !Number.isNaN(date.getTime()) ? date : null;
}

/** Whole days between the date and today, in the phone's time zone. */
function daysAgo(date: Date, now = new Date()): number {
  const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((today - day) / 86400000);
}

export function formatDay(iso: string): string {
  const date = parseDate(iso);
  return date
    ? `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`
    : iso || '—';
}

export function formatTime(iso: string): string {
  const date = parseDate(iso);
  if (!date) {
    return '—';
  }
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours % 12 || 12}:${minutes} ${hours < 12 ? 'am' : 'pm'}`;
}

export function isInRange(iso: string, range: DateRange): boolean {
  if (range === 'all') {
    return true;
  }
  const date = parseDate(iso);
  if (!date) {
    return false;
  }
  const ago = daysAgo(date);
  switch (range) {
    case 'today':
      return ago === 0;
    case 'yesterday':
      return ago === 1;
    case 'week':
      return ago >= 0 && ago < 7;
    case 'month':
      return ago >= 0 && ago < 30;
  }
}

function dayTitle(iso: string): string {
  const date = parseDate(iso);
  if (!date) {
    return 'No date';
  }
  const ago = daysAgo(date);
  if (ago === 0) {
    return 'Today';
  }
  if (ago === 1) {
    return 'Yesterday';
  }
  return `${WEEKDAYS[date.getDay()]}, ${formatDay(iso)}`;
}

export function newestFirst<T extends { created_at: string }>(items: T[]): T[] {
  const time = (item: T) => parseDate(item.created_at)?.getTime() ?? 0;
  return [...items].sort((a, b) => time(b) - time(a));
}

/** Sections for a SectionList, newest day first. */
export function groupByDay<T extends { created_at: string }>(
  items: T[],
): Array<{ title: string; data: T[] }> {
  const groups = new Map<string, T[]>();
  for (const item of newestFirst(items)) {
    const title = dayTitle(item.created_at);
    groups.set(title, [...(groups.get(title) ?? []), item]);
  }
  return [...groups].map(([title, data]) => ({ title, data }));
}
