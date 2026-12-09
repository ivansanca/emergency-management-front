import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, Router, TitleStrategy } from '@angular/router';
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
      providers: [provideRouter(routes), { provide: TitleStrategy, useClass: PageTitleStrategy }],
    });
    harness = await RouterTestingHarness.create();
  });

  it('redirects the root to Situación', async () => {
    await harness.navigateByUrl('/');

    expect(currentUrl()).toBe('/situacion');
    expect(heading()).toBe('Situación');
  });

  it.each([
    ['/situacion', 'Situación'],
    ['/incidentes', 'Incidentes'],
    ['/incidentes/nuevo', 'Nuevo aviso'],
    ['/incidentes/42', 'Detalle del incidente'],
    ['/recursos', 'Recursos'],
  ])('shows the provisional page at %s', async (url, title) => {
    await harness.navigateByUrl(url);

    expect(currentUrl()).toBe(url);
    expect(heading()).toBe(title);
    expect(harness.routeNativeElement?.textContent).toContain('Pendiente');
    expect(documentTitle()).toBe(`${title} · Emergencias Cantabria`);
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
