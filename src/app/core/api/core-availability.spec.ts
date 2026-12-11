import { ResourceStatus, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CoreAvailability, RetryableRead } from './core-availability';

function read(status: ResourceStatus): RetryableRead & { reload: ReturnType<typeof vi.fn> } {
  return { status: signal(status), reload: vi.fn(() => true) };
}

describe('CoreAvailability', () => {
  let availability: CoreAvailability;

  beforeEach(() => {
    availability = TestBed.inject(CoreAvailability);
  });

  it('starts available', () => {
    expect(availability.unavailable()).toBe(false);
  });

  it('follows what the responses say', () => {
    availability.markUnavailable();
    expect(availability.unavailable()).toBe(true);

    availability.markAvailable();
    expect(availability.unavailable()).toBe(false);
  });

  it('retries only the reads that failed and keeps the notice until they answer', () => {
    const failed = read('error');
    const loaded = read('resolved');
    availability.track(failed);
    availability.track(loaded);
    availability.markUnavailable();

    availability.retry();

    expect(failed.reload).toHaveBeenCalledTimes(1);
    expect(loaded.reload).not.toHaveBeenCalled();
    expect(availability.unavailable()).toBe(true);
  });

  it('does not retry a read it has forgotten', () => {
    const failed = read('error');
    const forget = availability.track(failed);

    forget();
    availability.retry();

    expect(failed.reload).not.toHaveBeenCalled();
  });

  it('hides the notice when no read failed, so the operator repeats the order', () => {
    availability.track(read('resolved'));
    availability.markUnavailable();

    availability.retry();

    expect(availability.unavailable()).toBe(false);
  });
});
