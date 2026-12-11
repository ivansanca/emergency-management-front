import { Injectable, ResourceStatus, signal, Signal } from '@angular/core';

/** What the availability needs of a read to retry it. */
export interface RetryableRead {
  readonly status: Signal<ResourceStatus>;
  reload(): boolean;
}

/**
 * Whether the core answers. The error interceptor updates it with every
 * response, and the notice in the layout shows it and retries the reads.
 */
@Injectable({ providedIn: 'root' })
export class CoreAvailability {
  private readonly unavailableState = signal(false);
  private readonly reads = new Set<RetryableRead>();

  /** True from a response that says the core cannot answer until the next one that it can. */
  readonly unavailable = this.unavailableState.asReadonly();

  markUnavailable(): void {
    this.unavailableState.set(true);
  }

  markAvailable(): void {
    this.unavailableState.set(false);
  }

  /** Keeps a read to retry it; the function returned forgets it. */
  track(read: RetryableRead): () => void {
    this.reads.add(read);
    return () => this.reads.delete(read);
  }

  /**
   * Reloads the reads that failed. The notice stays until one of them gets an
   * answer. With no failed read (only an order failed) there is nothing to
   * check, so it is hidden and the operator repeats the order.
   */
  retry(): void {
    const failed = [...this.reads].filter((read) => read.status() === 'error');
    if (failed.length === 0) {
      this.markAvailable();
      return;
    }
    failed.forEach((read) => read.reload());
  }
}
