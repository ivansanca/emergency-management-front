import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CoreAvailability } from '../../core/api/core-availability';
import { CoreUnavailableNotice } from './core-unavailable-notice';

describe('CoreUnavailableNotice', () => {
  let fixture: ComponentFixture<CoreUnavailableNotice>;
  let availability: CoreAvailability;

  const element = () => fixture.nativeElement as HTMLElement;
  const retryButton = () =>
    Array.from(element().querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Reintentar',
    );

  beforeEach(async () => {
    availability = TestBed.inject(CoreAvailability);
    fixture = TestBed.createComponent(CoreUnavailableNotice);
    await fixture.whenStable();
  });

  it('shows nothing while the core answers, but keeps the live region', () => {
    const region = element().querySelector('[aria-live]');

    expect(region?.getAttribute('aria-live')).toBe('assertive');
    expect(region?.textContent?.trim()).toBe('');
  });

  it('says that the core is not available, with a button to retry', async () => {
    availability.markUnavailable();
    await fixture.whenStable();

    expect(element().querySelector('[aria-live] p')?.textContent?.trim()).toBe(
      'El núcleo no está disponible',
    );
    expect(retryButton()?.getAttribute('type')).toBe('button');
  });

  it('retries when Reintentar is pressed', async () => {
    const retry = vi.spyOn(availability, 'retry');
    availability.markUnavailable();
    await fixture.whenStable();

    retryButton()?.click();
    await fixture.whenStable();

    expect(retry).toHaveBeenCalledTimes(1);
    // Nothing had failed to read again, so the notice goes away.
    expect(retryButton()).toBeUndefined();
  });
});
