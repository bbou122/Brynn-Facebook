// All dates are handled as plain YYYY-MM-DD strings and computed in UTC,
// so the user's time zone can never shift a day.

const DAY = 86_400_000;

export function parseIso(d: string): number {
  const [y, m, day] = d.split('-').map(Number);
  return Date.UTC(y, m - 1, day);
}

export function toIsoDate(t: number | Date): string {
  const d = typeof t === 'number' ? new Date(t) : t;
  return d.toISOString().slice(0, 10);
}

export function addDays(d: string, n: number): string {
  return toIsoDate(parseIso(d) + n * DAY);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseIso(b) - parseIso(a)) / DAY);
}

/** 0 = Sunday … 6 = Saturday */
export function weekday(d: string): number {
  return new Date(parseIso(d)).getUTCDay();
}

/** Monday of the week containing d. */
export function weekStart(d: string): string {
  const wd = weekday(d);
  return addDays(d, wd === 0 ? -6 : 1 - wd);
}

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const fmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const fmtShort = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export function formatDate(d: string): string {
  return fmt.format(parseIso(d));
}

export function formatShortDate(d: string): string {
  return fmtShort.format(parseIso(d));
}

export function formatHour(h: number): string {
  const suffix = h < 12 ? 'am' : 'pm';
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `${hr}${suffix}`;
}
