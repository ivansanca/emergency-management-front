/** An instant as the API sends it (ISO 8601), or already as a date or epoch milliseconds. */
export type InstantInput = string | number | Date | null | undefined;

// The 112 room is in Cantabria: hours are always in its time zone, whatever
// the zone of the computer.
const TIME_ZONE = 'Europe/Madrid';
const LOCALE = 'es-ES';

const timeFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const dateTimeFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

// The list of incidents goes back in time: there the year is needed.
const dateTimeWithYearFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const decimalFormat = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });

/** Every field of a date and time in Madrid, to know its offset from UTC at an instant. */
const wallClockFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
  hourCycle: 'h23',
});

/** Keeps the number and its unit on the same line. */
const NO_BREAK_SPACE = ' ';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** «14:05». Empty for a missing or invalid instant. */
export function formatTime(value: InstantInput): string {
  const date = toDate(value);
  return date ? timeFormat.format(date) : '';
}

/** «vie 27 nov, 14:53». Empty for a missing or invalid instant. */
export function formatDateTime(value: InstantInput): string {
  const date = toDate(value);
  if (!date) {
    return '';
  }
  const parts = Object.fromEntries(
    dateTimeFormat
      .formatToParts(date)
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, part.value.replace(/\.$/, '')]),
  );
  return `${parts['weekday']} ${parts['day']} ${parts['month']}, ${parts['hour']}:${parts['minute']}`;
}

/** «27 nov 2026, 14:53». Empty for a missing or invalid instant. */
export function formatDateTimeWithYear(value: InstantInput): string {
  const date = toDate(value);
  if (!date) {
    return '';
  }
  const parts = Object.fromEntries(
    dateTimeWithYearFormat
      .formatToParts(date)
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, part.value.replace(/\.$/, '')]),
  );
  return `${parts['day']} ${parts['month']} ${parts['year']}, ${parts['hour']}:${parts['minute']}`;
}

/**
 * «hace 5 min», from now (epoch milliseconds). An instant slightly ahead of
 * now, because the clocks of the computer and the core differ, is «ahora».
 */
export function formatRelativeTime(value: InstantInput, now: number): string {
  const date = toDate(value);
  if (!date) {
    return '';
  }
  const elapsed = now - date.getTime();
  if (elapsed < MINUTE_MS) {
    return 'ahora';
  }
  if (elapsed < HOUR_MS) {
    return `hace ${Math.floor(elapsed / MINUTE_MS)} min`;
  }
  if (elapsed < DAY_MS) {
    return `hace ${Math.floor(elapsed / HOUR_MS)} h`;
  }
  const days = Math.floor(elapsed / DAY_MS);
  return days === 1 ? 'hace 1 día' : `hace ${days} días`;
}

/** «24,5 km». Empty without a distance, as for aerial resources. */
export function formatKilometers(value: number | null | undefined): string {
  return withUnit(value, 'km');
}

/** «28,5 min». Empty without a time, as for aerial resources. */
export function formatMinutes(value: number | null | undefined): string {
  return withUnit(value, 'min');
}

/** «850 m» below one kilometre, «1,2 km» from there. Empty without a distance. */
export function formatDistance(meters: number | null | undefined): string {
  if (meters === null || meters === undefined || !Number.isFinite(meters)) {
    return '';
  }
  const rounded = Math.round(meters);
  return rounded < 1000 ? `${rounded}${NO_BREAK_SPACE}m` : formatKilometers(meters / 1000);
}

/**
 * The instant of a date and time read on a clock in Madrid, as a
 * datetime-local input gives it («2026-11-27T14:05»), whatever the zone of the
 * computer. Undefined for an empty or malformed value. In the hour repeated
 * when summer time ends, it takes the first one.
 */
export function madridInstant(local: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(local.trim());
  if (!match) {
    return undefined;
  }
  const [year, month, day, hour, minute, second] = match.slice(1).map((part) => part ?? '0');
  const wallClock = Date.UTC(+year, +month - 1, +day, +hour, +minute, +second);
  // The offset depends on the instant, which is what is being found: a second
  // pass corrects the first guess when it falls on the other side of a change.
  const guess = wallClock - madridOffset(wallClock);
  const instant = wallClock - madridOffset(guess);
  return new Date(instant);
}

/**
 * The first and the last instant of a day in Madrid, as a date input gives it
 * («2026-11-27»). Undefined for an empty, malformed or impossible date.
 */
export function madridDay(date: string): { start: Date; end: Date } | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  if (!match) {
    return undefined;
  }
  const [year, month, day] = match.slice(1).map(Number);
  const noon = new Date(Date.UTC(year, month - 1, day, 12));
  if (noon.getUTCFullYear() !== year || noon.getUTCMonth() !== month - 1) {
    return undefined;
  }
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  const start = madridInstant(`${match[0]}T00:00`)!;
  // Days of 23 or 25 hours when summer time starts or ends: the next midnight says where it ends.
  const end = madridInstant(`${next.toISOString().slice(0, 10)}T00:00`)!;
  return { start, end: new Date(end.getTime() - 1) };
}

/** Milliseconds Madrid is ahead of UTC at an instant: one hour in winter, two in summer. */
function madridOffset(instant: number): number {
  const parts = Object.fromEntries(
    wallClockFormat.formatToParts(new Date(instant)).map((part) => [part.type, Number(part.value)]),
  );
  const wallClock = Date.UTC(
    parts['year'],
    parts['month'] - 1,
    parts['day'],
    parts['hour'],
    parts['minute'],
    parts['second'],
  );
  return wallClock - Math.floor(instant / 1000) * 1000;
}

function withUnit(value: number | null | undefined, unit: string): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '';
  }
  return `${decimalFormat.format(value)}${NO_BREAK_SPACE}${unit}`;
}

function toDate(value: InstantInput): Date | undefined {
  if (value === null || value === undefined || value === '') {
    return undefined;
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}
