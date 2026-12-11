import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  KilometersPipe,
  MadridDateTimePipe,
  MadridTimePipe,
  MinutesPipe,
  RelativeTimePipe,
} from './format-pipes';

@Component({
  imports: [MadridTimePipe, MadridDateTimePipe, RelativeTimePipe, KilometersPipe, MinutesPipe],
  template: `
    <span id="time">{{ at | madridTime }}</span>
    <span id="date-time">{{ at | madridDateTime }}</span>
    <span id="relative">{{ at | relativeTime: now() }}</span>
    <span id="distance">{{ 24.5 | kilometers }}</span>
    <span id="minutes">{{ 28.5 | minutes }}</span>
  `,
})
class Host {
  readonly at = '2026-11-27T13:53:00Z';
  readonly now = signal(Date.parse('2026-11-27T13:58:00Z'));
}

describe('format pipes', () => {
  it('format in templates, and the relative time follows now', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const text = (id: string) =>
      (fixture.nativeElement as HTMLElement).querySelector(`#${id}`)?.textContent;

    expect(text('time')).toBe('14:53');
    expect(text('date-time')).toBe('vie 27 nov, 14:53');
    expect(text('relative')).toBe('hace 5 min');
    expect(text('distance')).toBe('24,5 km');
    expect(text('minutes')).toBe('28,5 min');

    fixture.componentInstance.now.set(Date.parse('2026-11-27T15:00:00Z'));
    await fixture.whenStable();

    expect(text('relative')).toBe('hace 1 h');
  });
});
