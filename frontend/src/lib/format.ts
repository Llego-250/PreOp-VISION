import i18n from '@/i18n';

/** The mockups use day-month-year ("12 Nov 2026"), so plain English formats as en-GB. */
const locale = () => (!i18n.language || i18n.language === 'en' ? 'en-GB' : i18n.language);

/** "12 Nov 2026" — matches the mockups. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return new Intl.DateTimeFormat(locale(), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatTime(iso: string): string {
  return new Intl.DateTimeFormat(locale(), {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Calendar-day difference from today (0 = today, 1 = yesterday). */
export function daysAgo(iso: string, now = new Date()): number {
  return Math.round((startOfDay(now) - startOfDay(new Date(iso))) / 86_400_000);
}

/** "2 h ago", "Yesterday", "Mon", "18 Nov" — compact relative label used in lists. */
export function formatRelative(iso: string, now = new Date()): string {
  const diffMinutes = Math.round((now.getTime() - new Date(iso).getTime()) / 60_000);
  const rtf = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto', style: 'short' });
  if (diffMinutes < 60) return rtf.format(-Math.max(diffMinutes, 1), 'minute');
  const days = daysAgo(iso, now);
  if (days === 0) return rtf.format(-Math.round(diffMinutes / 60), 'hour');
  if (days === 1) return i18n.t('time.yesterday');
  if (days < 7)
    return new Intl.DateTimeFormat(locale(), { weekday: 'short' }).format(new Date(iso));
  return new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short' }).format(
    new Date(iso),
  );
}

/** Group heading for activity lists: Today / Yesterday / "Mon 23 Nov". */
export function formatDayHeading(iso: string, now = new Date()): string {
  const days = daysAgo(iso, now);
  if (days === 0) return i18n.t('time.today');
  if (days === 1) return i18n.t('time.yesterday');
  return new Intl.DateTimeFormat(locale(), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(iso));
}

export function formatDuration(totalMinutes: number): string {
  return i18n.t('units.hoursMinutes', {
    hours: Math.floor(totalMinutes / 60),
    minutes: totalMinutes % 60,
  });
}

export function initials(first: string, last: string): string {
  return `${first.trim().charAt(0)}${last.trim().charAt(0)}`.toUpperCase() || '?';
}
