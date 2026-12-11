import { TestBed } from '@angular/core/testing';
import { Clock, CLOCK_TICK_MS } from './clock';

describe('Clock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse('2026-11-27T14:00:00Z'));
  });

  afterEach(() => vi.useRealTimers());

  it('gives the current time and moves on every tick', () => {
    const clock = TestBed.inject(Clock);
    expect(clock.now()).toBe(Date.parse('2026-11-27T14:00:00Z'));

    vi.advanceTimersByTime(CLOCK_TICK_MS);

    expect(clock.now()).toBe(Date.parse('2026-11-27T14:00:30Z'));
  });

  it('stops when the application is destroyed', () => {
    const clock = TestBed.inject(Clock);
    TestBed.resetTestingModule();

    vi.advanceTimersByTime(CLOCK_TICK_MS);

    expect(clock.now()).toBe(Date.parse('2026-11-27T14:00:00Z'));
  });
});
