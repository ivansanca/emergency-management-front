import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { resetUnknownCodeWarnings } from '../../core/catalog/unknown-code';
import {
  INCIDENT_TYPES,
  RESOURCE_TYPES,
} from '../../features/incidents/incident-detail/testing/incident-detail-fixtures';
import { SeverityPlate } from './severity-plate';

describe('SeverityPlate', () => {
  beforeEach(() => {
    resetUnknownCodeWarnings();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  async function render(type: string, severity: number, plateOnly = false) {
    const fixture = TestBed.createComponent(SeverityPlate);
    fixture.componentRef.setInput('type', type);
    fixture.componentRef.setInput('severity', severity);
    fixture.componentRef.setInput('plateOnly', plateOnly);
    TestBed.tick();
    const httpTesting = TestBed.inject(HttpTestingController);
    httpTesting.expectOne('/api/incident-types').flush(INCIDENT_TYPES);
    httpTesting.expectOne('/api/resource-types').flush(RESOURCE_TYPES);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    return {
      plate: element.querySelector('.plate') as HTMLElement,
      description: element.querySelector('.description')?.textContent?.trim(),
      hidden: element.querySelector('.description')?.classList.contains('visually-hidden'),
    };
  }

  it('can show only the plate, and keep the description for screen readers', async () => {
    const { plate, description, hidden } = await render('FOREST_FIRE', 2, true);

    expect(plate.textContent?.trim()).toBe('IGP 2');
    expect(description).toBe('Amenaza seria a núcleos de población.');
    expect(hidden).toBe(true);
  });

  it('shows the scale and number on the colour of the level, with its description', async () => {
    const { plate, description } = await render('FOREST_FIRE', 2);

    expect(plate.textContent?.trim()).toBe('IGP 2');
    expect(plate.dataset['tone']).toBe('orange');
    expect(description).toBe('Amenaza seria a núcleos de población.');
  });

  it('has no colour for a type that is not in the catalog', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const { plate, description } = await render('FLOOD', 1);

    expect(plate.textContent?.trim()).toBe('Gravedad 1');
    expect(plate.dataset['tone']).toBe('none');
    expect(description).toBe('Sin descripción');
  });
});
