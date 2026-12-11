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

const decimalFormat = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });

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
