import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, Router, TitleStrategy, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { PageTitleStrategy } from './core/page-title-strategy';

describe('App routes', () => {
  let harness: RouterTestingHarness;

  const heading = () => harness.routeNativeElement?.querySelector('h1')?.textContent?.trim();
  const currentUrl = () => TestBed.inject(Router).url;
  const documentTitle = () => TestBed.inject(Title).getTitle();

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TitleStrategy, useClass: PageTitleStrategy },
      ],
    });
    harness = await RouterTestingHarness.create();
  });

  it('redirects the root to Situación', async () => {
    await harness.navigateByUrl('/');

    expect(currentUrl()).toBe('/situacion');
    expect(heading()).toBe('Situación');
  });

  it('opens Situación with the open incidents', async () => {
    await harness.navigateByUrl('/situacion?type=FOREST_FIRE');

    expect(currentUrl()).toBe('/situacion?type=FOREST_FIRE');
    expect(heading()).toBe('Situación');
    expect(documentTitle()).toBe('Situación · Emergencias Cantabria');
    const httpTesting = TestBed.inject(HttpTestingController);
    expect(httpTesting.match((request) => request.url === '/api/incidents')).toHaveLength(1);
  });

  it.each([
    ['/incidentes?status=CLOSED', 'Incidentes', '/api/incidents'],
    ['/recursos?availability=available', 'Recursos', '/api/resources'],
  ])('opens the list at %s and asks the core for it', async (url, title, api) => {
    await harness.navigateByUrl(url);

    expect(currentUrl()).toBe(url);
    expect(heading()).toBe(title);
    expect(documentTitle()).toBe(`${title} · Emergencias Cantabria`);
    const httpTesting = TestBed.inject(HttpTestingController);
    expect(httpTesting.match((request) => request.url === api)).toHaveLength(1);
  });

  it('opens the form of a new report', async () => {
    await harness.navigateByUrl('/incidentes/nuevo');

    expect(currentUrl()).toBe('/incidentes/nuevo');
    expect(heading()).toBe('Nuevo aviso');
    expect(documentTitle()).toBe('Nuevo aviso · Emergencias Cantabria');
    expect(harness.routeNativeElement?.querySelector('form')).not.toBeNull();
  });

  it('opens the detail of the incident in the address', async () => {
    await harness.navigateByUrl('/incidentes/42');

    expect(currentUrl()).toBe('/incidentes/42');
    expect(documentTitle()).toBe('Detalle del incidente · Emergencias Cantabria');
    const httpTesting = TestBed.inject(HttpTestingController);
    expect(httpTesting.match('/api/incidents/42')).toHaveLength(1);
  });

  it.each(['/no-existe', '/incidentes/42/otra'])(
    'shows the not found page at %s without changing the address',
    async (url) => {
      await harness.navigateByUrl(url);

      expect(currentUrl()).toBe(url);
      expect(heading()).toBe('Página no encontrada');
      expect(documentTitle()).toBe('Página no encontrada · Emergencias Cantabria');
      expect(harness.routeNativeElement?.querySelector('a')?.getAttribute('href')).toBe(
        '/situacion',
      );
    },
  );
});
