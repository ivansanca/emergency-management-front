import { DestroyRef, inject, Injectable, signal } from '@angular/core';

/** Often enough for texts in minutes, such as «hace 5 min». */
export const CLOCK_TICK_MS = 30_000;

/** The current time as a signal, for the texts that depend on it. */
@Injectable({ providedIn: 'root' })
export class Clock {
  private readonly nowState = signal(Date.now());

  /** Epoch milliseconds, updated every CLOCK_TICK_MS. */
  readonly now = this.nowState.asReadonly();

  constructor() {
    const timer = setInterval(() => this.nowState.set(Date.now()), CLOCK_TICK_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
