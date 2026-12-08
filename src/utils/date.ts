const MS_IN_DAY = 24 * 60 * 60 * 1000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A YYYY-MM-DD calendar date as a UTC midnight Date, so no timezone can shift the day. */
function parseIsoDate(isoDate: string): Date | null {
  const match = ISO_DATE.exec(isoDate);
  if (!match) return null;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

function toIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Calendar dates are read in UTC; timestamps in the device's zone. */
function asDate(value: string): { date: Date; utc: boolean } | null {
  const day = parseIsoDate(value);
  if (day) return { date: day, utc: true };
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : { date, utc: false };
}

function format(value: string, options: Intl.DateTimeFormatOptions): string {
  const parsed = asDate(value);
  if (!parsed) return value;
  return parsed.date.toLocaleDateString('en-IN', { ...options, ...(parsed.utc ? { timeZone: 'UTC' } : null) });
}

/** "27-03-2027" */
export function formatDate(isoDate: string): string {
  const parsed = asDate(isoDate);
  if (!parsed) return isoDate;
  const { date, utc } = parsed;
  const day = String(utc ? date.getUTCDate() : date.getDate()).padStart(2, '0');
  const month = String((utc ? date.getUTCMonth() : date.getMonth()) + 1).padStart(2, '0');
  return `${day}-${month}-${utc ? date.getUTCFullYear() : date.getFullYear()}`;
}

/** "27 Mar 2027" — for timestamps such as offer validity and notification dates. */
export function formatDisplayDate(isoDateOrTimestamp: string): string {
  return format(isoDateOrTimestamp, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "27 Mar" */
export function formatDateShort(isoDate: string): string {
  return format(isoDate, { day: 'numeric', month: 'short' });
}

/** "Sat, 27 Mar" */
export function formatDayAndDate(isoDate: string): string {
  return format(isoDate, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** "27 Mar 2027, 4:05 pm" in the device's zone. */
export function formatDateTime(timestamp: string): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return timestamp;
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** "5 min ago", "3 h ago", "2 d ago", else a date. */
export function formatRelative(timestamp: string, now = Date.now()): string {
  const time = new Date(timestamp).getTime();
  if (Number.isNaN(time)) return '';
  const minutes = Math.round((now - time) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} d ago`;
  return formatDisplayDate(timestamp);
}

export function addDays(isoDate: string, days: number): string {
  const date = parseIsoDate(isoDate) ?? new Date(isoDate);
  return toIso(new Date(date.getTime() + days * MS_IN_DAY));
}

/** Today's date on the device clock (local, not UTC) as YYYY-MM-DD. */
export function todayIso(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/** Same as Java's LocalDate.plusMonths: clamps to the last day of the target month. */
export function addMonths(isoDate: string, months: number): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return toIso(target);
}

export function daysBetweenInclusive(fromIso: string, toIsoDate: string): number {
  const from = parseIsoDate(fromIso);
  const to = parseIsoDate(toIsoDate);
  if (!from || !to) return 0;
  return Math.round((to.getTime() - from.getTime()) / MS_IN_DAY) + 1;
}

export function formatDateRange(fromIso: string, toIsoDate: string): string {
  return `${formatDateShort(fromIso)} - ${formatDateShort(toIsoDate)}`;
}

/** Converts DD-MM-YYYY to YYYY-MM-DD, or null if it isn't a real calendar date. */
export function dmyToIso(value: string): string | null {
  const match = value.trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!match) return null;
  const iso = `${match[3]}-${match[2]}-${match[1]}`;
  const date = parseIsoDate(iso);
  if (!date || toIso(date) !== iso) return null;
  return iso;
}

/** "November 2026" for the first day of a month. */
export function formatMonthYear(isoDate: string): string {
  return format(isoDate, { month: 'long', year: 'numeric' });
}

/** First day (YYYY-MM-01) of the month containing the date. */
export function startOfMonth(isoDate: string): string {
  return `${isoDate.slice(0, 7)}-01`;
}

/**
 * The weeks of a month for a calendar grid, Monday first. Days outside the month are null.
 */
export function monthGrid(monthStartIso: string): (string | null)[][] {
  const first = parseIsoDate(startOfMonth(monthStartIso));
  if (!first) return [];
  const daysInMonth = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const leading = (first.getUTCDay() + 6) % 7; // Monday = 0
  const cells: (string | null)[] = Array.from({ length: leading }, () => null);
  for (let day = 0; day < daysInMonth; day += 1) cells.push(addDays(toIso(first), day));
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7));
  return weeks;
}

/** MONDAY … SUNDAY for a YYYY-MM-DD date. */
export function dayOfWeek(isoDate: string): string {
  const date = parseIsoDate(isoDate);
  const names = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  return date ? names[date.getUTCDay()] : '';
}

/** "09:00:00" → "9:00 am" */
export function formatClockTime(time: string | null): string {
  if (!time) return '';
  const [hours, minutes] = time.split(':').map(Number);
  if (Number.isNaN(hours)) return time;
  const suffix = hours >= 12 ? 'pm' : 'am';
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour12}:${String(minutes ?? 0).padStart(2, '0')} ${suffix}`;
}

const WEEK = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'] as const;
const DAY_LABEL: Record<string, string> = {
  MONDAY: 'Monday',
  TUESDAY: 'Tuesday',
  WEDNESDAY: 'Wednesday',
  THURSDAY: 'Thursday',
  FRIDAY: 'Friday',
  SATURDAY: 'Saturday',
  SUNDAY: 'Sunday',
};

export interface HoursGroup {
  /** e.g. "Monday – Saturday" or "Sunday" */
  label: string;
  /** e.g. "8:00 am – 10:00 pm", "Closed", or "Hours not published" */
  hours: string;
  closed: boolean;
  days: string[];
}

/**
 * Collapses a week of opening hours into runs of consecutive days with the same hours, e.g.
 * "Monday – Saturday: 8:00 am – 10:00 pm" and "Sunday: Closed". Days missing from the schedule are
 * shown as "Hours not published" instead of being silently dropped.
 */
export function groupOperatingHours(
  days: { dayOfWeek: string; openTime: string | null; closeTime: string | null; closed: boolean }[],
): HoursGroup[] {
  const byDay = new Map(days.map((day) => [day.dayOfWeek, day]));
  const groups: HoursGroup[] = [];
  for (const name of WEEK) {
    const day = byDay.get(name);
    const closed = day?.closed ?? false;
    const hours = !day
      ? 'Hours not published'
      : closed
        ? 'Closed'
        : `${formatClockTime(day.openTime)} – ${formatClockTime(day.closeTime)}`;
    const last = groups[groups.length - 1];
    if (last && last.hours === hours) {
      last.days.push(name);
    } else {
      groups.push({ label: '', hours, closed, days: [name] });
    }
  }
  for (const group of groups) {
    const first = DAY_LABEL[group.days[0]];
    const end = DAY_LABEL[group.days[group.days.length - 1]];
    group.label = group.days.length === 1 ? first : `${first} – ${end}`;
  }
  return groups;
}
