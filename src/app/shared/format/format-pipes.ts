import { Pipe, PipeTransform } from '@angular/core';
import {
  formatDateTime,
  formatKilometers,
  formatMinutes,
  formatRelativeTime,
  formatTime,
  InstantInput,
} from './format';

/** «14:05», in Europe/Madrid. */
@Pipe({ name: 'madridTime' })
export class MadridTimePipe implements PipeTransform {
  transform(value: InstantInput): string {
    return formatTime(value);
  }
}

/** «vie 27 nov, 14:53», in Europe/Madrid. */
@Pipe({ name: 'madridDateTime' })
export class MadridDateTimePipe implements PipeTransform {
  transform(value: InstantInput): string {
    return formatDateTime(value);
  }
}

/**
 * «hace 5 min». It takes now as an argument, usually Clock.now(), so that the
 * text changes as time goes by: `{{ incident.receivedAt | relativeTime: clock.now() }}`.
 */
@Pipe({ name: 'relativeTime' })
export class RelativeTimePipe implements PipeTransform {
  transform(value: InstantInput, now: number): string {
    return formatRelativeTime(value, now);
  }
}

/** «24,5 km». */
@Pipe({ name: 'kilometers' })
export class KilometersPipe implements PipeTransform {
  transform(value: number | null | undefined): string {
    return formatKilometers(value);
  }
}

/** «28,5 min». */
@Pipe({ name: 'minutes' })
export class MinutesPipe implements PipeTransform {
  transform(value: number | null | undefined): string {
    return formatMinutes(value);
  }
}
