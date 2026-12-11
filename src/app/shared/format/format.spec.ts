import {
  formatDateTime,
  formatKilometers,
  formatMinutes,
  formatRelativeTime,
  formatTime,
} from './format';

/** The number and its unit go together, with a no-break space. */
const NBSP = ' ';

describe('format', () => {
  describe('formatTime', () => {
    it('gives the hour in Madrid, in winter and in summer', () => {
      expect(formatTime('2026-11-27T13:05:00Z')).toBe('14:05');
      expect(formatTime('2026-07-15T13:05:00Z')).toBe('15:05');
    });

    it('uses 24 hours with two digits', () => {
      expect(formatTime('2026-06-01T22:07:00Z')).toBe('00:07');
    });

    it('takes dates and epoch milliseconds too', () => {
      expect(formatTime(new Date('2026-11-27T13:05:00Z'))).toBe('14:05');
      expect(formatTime(Date.parse('2026-11-27T13:05:00Z'))).toBe('14:05');
    });

    it('gives nothing for a missing or invalid instant', () => {
      expect(formatTime(undefined)).toBe('');
      expect(formatTime(null)).toBe('');
      expect(formatTime('')).toBe('');
      expect(formatTime('ayer')).toBe('');
    });
  });

  describe('formatDateTime', () => {
    it('gives the weekday, the date and the hour in Madrid', () => {
      expect(formatDateTime('2026-11-27T13:53:00Z')).toBe('vie 27 nov, 14:53');
    });

    it('moves to the next day in Madrid before UTC does', () => {
      expect(formatDateTime('2026-06-01T22:00:00Z')).toBe('mar 2 jun, 00:00');
    });

    it('follows the change to summer time', () => {
      expect(formatDateTime('2026-03-29T00:30:00Z')).toBe('dom 29 mar, 01:30');
      expect(formatDateTime('2026-03-29T01:30:00Z')).toBe('dom 29 mar, 03:30');
    });

    it('gives nothing for a missing instant', () => {
      expect(formatDateTime(undefined)).toBe('');
    });
  });

  describe('formatRelativeTime', () => {
    const now = Date.parse('2026-11-27T14:00:00Z');
    const before = (ms: number) => new Date(now - ms).toISOString();

    it.each([
      [0, 'ahora'],
      [59_000, 'ahora'],
      [60_000, 'hace 1 min'],
      [5 * 60_000 + 59_000, 'hace 5 min'],
      [59 * 60_000, 'hace 59 min'],
      [60 * 60_000, 'hace 1 h'],
      [23 * 3_600_000 + 59 * 60_000, 'hace 23 h'],
      [24 * 3_600_000, 'hace 1 día'],
      [3 * 24 * 3_600_000, 'hace 3 días'],
    ])('gives %i ms ago as «%s»', (elapsed, text) => {
      expect(formatRelativeTime(before(elapsed), now)).toBe(text);
    });

    it('gives an instant slightly ahead of now as now', () => {
      expect(formatRelativeTime(before(-5_000), now)).toBe('ahora');
    });

    it('gives nothing for a missing instant', () => {
      expect(formatRelativeTime(null, now)).toBe('');
    });
  });

  describe('distances and times', () => {
    it('uses a decimal comma and at most one decimal', () => {
      expect(formatKilometers(24.5)).toBe(`24,5${NBSP}km`);
      expect(formatKilometers(24.46)).toBe(`24,5${NBSP}km`);
      expect(formatKilometers(24)).toBe(`24${NBSP}km`);
      expect(formatMinutes(28.5)).toBe(`28,5${NBSP}min`);
      expect(formatMinutes(0)).toBe(`0${NBSP}min`);
    });

    it('gives nothing without a value, as for aerial resources', () => {
      expect(formatKilometers(null)).toBe('');
      expect(formatMinutes(undefined)).toBe('');
      expect(formatMinutes(Number.NaN)).toBe('');
    });
  });
});
