import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { apiErrorInterceptor } from '../../core/api/api-error-interceptor';
import type { ResourceSummary } from '../../core/api/generated/api';
import { MAX_PAGE_SIZE } from '../../core/api/incidents-api';
import { resetUnknownCodeWarnings } from '../../core/catalog/unknown-code';
import { FOREST_FIRE_CABUERNIGA, OPEN_INCIDENTS } from '../../shared/map/testing/open-incidents';
import { visibleText } from '../../testing/page-text';
import {
  INCIDENT_TYPES,
  RESOURCE_TYPES,
  ZONES,
} from '../incidents/new-incident/testing/new-incident-fixtures';
import { RESOURCES_REFRESH_MS, ResourcesPage } from './resources-page';

@Component({ template: '<h1>Detalle</h1>' })
class IncidentDetailStub {}

const OPEN_INCIDENTS_URL = `/api/incidents?status=ACTIVE&page=0&size=${MAX_PAGE_SIZE}`;

const RURAL_CABUERNIGA: ResourceSummary = {
  id: 'BRP-22',
  name: 'Autobomba rural de Cabuérniga',
  type: 'RURAL_ENGINE',
  aerial: false,
  available: true,
  zoneCode: '39014',
  zoneName: 'Cabuérniga',
};
const TENDER_SANTANDER: ResourceSummary = {
  id: 'TOR-01',
  name: 'Nodriza de Santander',
  type: 'WATER_TENDER',
  aerial: false,
  available: false,
  assignedIncidentId: FOREST_FIRE_CABUERNIGA.id,
  zoneCode: '39075',
  zoneName: 'Santander',
};
const HELICOPTER_SANTANDER: ResourceSummary = {
  id: 'DELTA-ROMEO',
  name: 'Helicóptero del Gobierno de Cantabria',
  type: 'AERIAL_UNIT',
  aerial: true,
  available: true,
  zoneCode: '39075',
  zoneName: 'Santander',
};
/** Registered as not available, and assigned to nothing. */
const RURAL_CAMALENO: ResourceSummary = {
  id: 'BRP-30',
  name: 'Autobomba rural de Potes',
  type: 'RURAL_ENGINE',
  aerial: false,
  available: false,
  zoneCode: '39015',
  zoneName: 'Camaleño',
};
/** Assigned to an incident that is no longer among the open ones it was asked with. */
const COMMAND_CAMALENO: ResourceSummary = {
  id: 'MANDO-2',
  name: 'Mando de Camaleño',
  type: 'COMMAND_UNIT',
  aerial: false,
  available: false,
  assignedIncidentId: 'INC-99',
  zoneCode: '39015',
  zoneName: 'Camaleño',
};

/** As the core sorts them: by municipality and code. */
const RESOURCES = [
  RURAL_CABUERNIGA,
  COMMAND_CAMALENO,
  RURAL_CAMALENO,
  HELICOPTER_SANTANDER,
  TENDER_SANTANDER,
];

describe('ResourcesPage', () => {
  let harness: RouterTestingHarness;
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    resetUnknownCodeWarnings();
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    vi.setSystemTime(Date.parse('2026-11-27T14:00:00Z'));
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [
            { path: 'recursos', component: ResourcesPage },
            { path: 'incidentes/:id', component: IncidentDetailStub },
          ],
          withComponentInputBinding(),
        ),
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    httpTesting.verify();
  });

  const page = () => harness.routeNativeElement!;
  const text = (root: Node = page()) => visibleText(root);
  const all = <T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = page()) =>
    Array.from(root.querySelectorAll<T>(selector));
  const rows = () => all<HTMLTableRowElement>('tbody tr');
  const cells = (row: HTMLTableRowElement) => all('td', row).map((cell) => text(cell));
  const codes = () => rows().map((row) => cells(row)[0]);
  const counter = (name: string) =>
    text(all('.counter').find((candidate) => text(candidate).startsWith(name))!);
  const url = () => decodeURIComponent(TestBed.inject(Router).url);
  const settle = () => harness.fixture.whenStable();
  /** Not whenStable, which would wait for the request the new address makes. */
  const navigated = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
  };

  /** Opens the screen at an address and answers the requests of its data. */
  async function open(address = '/recursos', resources = RESOURCES, query = '') {
    await harness.navigateByUrl(address);
    TestBed.tick();
    httpTesting.expectOne('/api/incident-types').flush(INCIDENT_TYPES);
    httpTesting.expectOne('/api/resource-types').flush(RESOURCE_TYPES);
    httpTesting.expectOne('/api/zones').flush(ZONES);
    httpTesting.expectOne(`/api/resources${query}`).flush(resources);
    httpTesting
      .expectOne(OPEN_INCIDENTS_URL)
      .flush({ items: OPEN_INCIDENTS, page: 0, size: MAX_PAGE_SIZE, totalPages: 1 });
    await settle();
  }

  async function choose(id: string, value: string) {
    const select = page().querySelector<HTMLSelectElement>(`#${id}`)!;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    await navigated();
  }

  it('shows each resource with its type, its station and what it is doing', async () => {
    await open();

    expect(all('th').map((header) => text(header))).toEqual([
      'Código',
      'Nombre',
      'Tipo',
      'Aéreo',
      'Municipio del parque',
      'Estado',
    ]);
    expect(page().querySelector('caption')).toBeNull();
    expect(rows().map(cells)).toEqual([
      [
        'BRP-22',
        'Autobomba rural de Cabuérniga',
        'Autobomba rural',
        'No',
        'Cabuérniga',
        'Disponible',
      ],
      [
        'BRP-30',
        'Autobomba rural de Potes',
        'Autobomba rural',
        'No',
        'Camaleño',
        'Fuera de servicio',
      ],
      [
        'MANDO-2',
        'Mando de Camaleño',
        'Vehículo de mando',
        'No',
        'Camaleño',
        'Asignado a un incidente',
      ],
      [
        'DELTA-ROMEO',
        'Helicóptero del Gobierno de Cantabria',
        'Medio aéreo',
        'Sí',
        'Santander',
        'Disponible',
      ],
      [
        'TOR-01',
        'Nodriza de Santander',
        'Autobomba nodriza',
        'No',
        'Santander',
        'Asignado a Incendio forestal en Cabuérniga',
      ],
    ]);
    expect(rows()[4].querySelector('a')!.getAttribute('href')).toBe('/incidentes/INC-1');
  });

  it('counts all of them, the available, the assigned and those out of service', async () => {
    await open();

    expect(counter('Total')).toBe('Total 5');
    expect(counter('Disponibles')).toBe('Disponibles 2');
    expect(counter('Asignados')).toBe('Asignados 2');
    expect(counter('Fuera de servicio')).toBe('Fuera de servicio 1');
  });

  it('does not count out of service when there is none', async () => {
    await open('/recursos', [RURAL_CABUERNIGA, TENDER_SANTANDER]);

    expect(all('.counter').map((candidate) => text(candidate))).toEqual([
      'Total 2',
      'Disponibles 1',
      'Asignados 1',
    ]);
  });

  it('asks the core for the type and the municipality, and filters the availability itself', async () => {
    await open();

    await choose('resources-type', 'RURAL_ENGINE');
    expect(url()).toBe('/recursos?type=RURAL_ENGINE');
    httpTesting
      .expectOne('/api/resources?type=RURAL_ENGINE')
      .flush([RURAL_CABUERNIGA, RURAL_CAMALENO]);
    await settle();
    expect(codes()).toEqual(['BRP-22', 'BRP-30']);

    await choose('resources-availability', 'outOfService');
    expect(url()).toBe('/recursos?type=RURAL_ENGINE&availability=outOfService');
    httpTesting.expectNone((request) => request.url === '/api/resources');
    expect(codes()).toEqual(['BRP-30']);
    // The counters count what the type and the municipality leave, whatever the availability.
    expect(counter('Total')).toBe('Total 2');
    expect(text(page().querySelector('#resources-title')!)).toBe('Resultados (1 recurso)');
  });

  it('opens with the filters of the address, as Situación links to the available ones', async () => {
    await open('/recursos?availability=available&zone=39075', RESOURCES, '?zoneCode=39075');

    expect(codes()).toEqual(['BRP-22', 'DELTA-ROMEO']);
    expect(page().querySelector<HTMLSelectElement>('#resources-availability')!.value).toBe(
      'available',
    );
    expect(page().querySelector<HTMLInputElement>('#resources-zone')!.value).toBe('Santander');
  });

  it('tells the assigned apart from those out of service', async () => {
    await open('/recursos?availability=assigned');

    expect(codes()).toEqual(['MANDO-2', 'TOR-01']);
  });

  it('says when no resource matches the filters, and clears them', async () => {
    await open(
      '/recursos?type=AERIAL_UNIT&availability=assigned',
      [HELICOPTER_SANTANDER],
      '?type=AERIAL_UNIT',
    );

    expect(text(page().querySelector('.empty')!)).toBe(
      'Ningún recurso coincide con los filtros. Quitar filtros',
    );
    page().querySelector<HTMLButtonElement>('.empty button')!.click();
    await navigated();
    expect(url()).toBe('/recursos');
    httpTesting.expectOne('/api/resources').flush(RESOURCES);
  });

  it('says when there are no resources at all', async () => {
    await open('/recursos', []);

    expect(text(page().querySelector('.empty')!)).toBe('No hay recursos.');
  });

  it('sorts ascending, descending and back to the usual order, in the address', async () => {
    await open();
    const header = (name: string) => all('th').find((candidate) => text(candidate) === name)!;
    const usual = codes();

    expect(header('Municipio del parque').getAttribute('aria-sort')).toBe('ascending');

    header('Código').querySelector<HTMLElement>('.mat-sort-header-container')!.click();
    await settle();
    expect(url()).toBe('/recursos?sort=code');
    expect(codes()).toEqual(['BRP-22', 'BRP-30', 'DELTA-ROMEO', 'MANDO-2', 'TOR-01']);

    header('Código').querySelector<HTMLElement>('.mat-sort-header-container')!.click();
    await settle();
    expect(url()).toBe('/recursos?sort=code&direction=desc');
    expect(codes()).toEqual(['TOR-01', 'MANDO-2', 'DELTA-ROMEO', 'BRP-30', 'BRP-22']);
    expect(header('Código').getAttribute('aria-sort')).toBe('descending');

    header('Código').querySelector<HTMLElement>('.mat-sort-header-container')!.click();
    await settle();
    expect(url()).toBe('/recursos');
    expect(codes()).toEqual(usual);
    expect(header('Municipio del parque').getAttribute('aria-sort')).toBe('ascending');
    expect(header('Código').getAttribute('aria-sort')).toBe('none');

    // The usual column goes on descending, and then back to the usual order.
    header('Municipio del parque')
      .querySelector<HTMLElement>('.mat-sort-header-container')!
      .click();
    await settle();
    expect(url()).toBe('/recursos?sort=zone&direction=desc');
    header('Municipio del parque')
      .querySelector<HTMLElement>('.mat-sort-header-container')!
      .click();
    await settle();
    expect(url()).toBe('/recursos');
  });

  it('pages in the console, keeping the page in the address', async () => {
    const many = Array.from({ length: 45 }, (_, index) => ({
      ...RURAL_CABUERNIGA,
      id: `BRP-${index + 1}`,
    }));
    await open('/recursos?page=3', many);

    expect(codes()).toEqual(many.slice(40).map((resource) => resource.id));
    expect(text(page().querySelector('.mat-mdc-paginator-range-label')!)).toBe('41–45 de 45');

    page().querySelector<HTMLButtonElement>('button[aria-label="Primera página"]')!.click();
    await settle();
    expect(url()).toBe('/recursos');
    expect(codes()).toHaveLength(20);
  });

  it('shows the last page when the one of the address is past the end', async () => {
    await open('/recursos?page=7');

    expect(codes()).toHaveLength(5);
  });

  it('reloads every 30 s, and keeps what arrived last if it fails', async () => {
    await open();

    vi.advanceTimersByTime(RESOURCES_REFRESH_MS);
    TestBed.tick();
    httpTesting.expectOne('/api/resources').flush(null, { status: 500, statusText: 'Error' });
    httpTesting.expectOne(OPEN_INCIDENTS_URL).flush(null, { status: 500, statusText: 'Error' });
    await settle();
    expect(codes()).toHaveLength(5);
    expect(text(rows()[4])).toContain('Asignado a Incendio forestal en Cabuérniga');

    vi.advanceTimersByTime(RESOURCES_REFRESH_MS);
    TestBed.tick();
    httpTesting.expectOne('/api/resources').flush([RURAL_CABUERNIGA]);
    httpTesting
      .expectOne(OPEN_INCIDENTS_URL)
      .flush({ items: [], page: 0, size: MAX_PAGE_SIZE, totalPages: 0 });
    await settle();
    expect(codes()).toEqual(['BRP-22']);
  });

  it('says so when the resources cannot be loaded', async () => {
    await harness.navigateByUrl('/recursos');
    TestBed.tick();
    httpTesting.expectOne('/api/incident-types').flush(INCIDENT_TYPES);
    httpTesting.expectOne('/api/resource-types').flush(RESOURCE_TYPES);
    httpTesting.expectOne('/api/zones').flush(ZONES);
    httpTesting.expectOne('/api/resources').flush(null, { status: 500, statusText: 'Error' });
    httpTesting.expectOne(OPEN_INCIDENTS_URL).flush({ items: [], totalPages: 0 });
    await settle();

    expect(text(page().querySelector('.empty')!)).toBe('No se han podido cargar los recursos.');
  });

  describe('new resource', () => {
    const dialog = () => document.querySelector<HTMLElement>('mat-dialog-container');
    const field = <T extends HTMLElement = HTMLInputElement>(id: string) =>
      dialog()!.querySelector<T>(`#${id}`)!;
    const errorOf = (id: string) => {
      TestBed.tick();
      const error = dialog()!.querySelector(`#${id}-error`);
      return error ? text(error) : undefined;
    };
    const options = () => Array.from(document.querySelectorAll<HTMLElement>('mat-option'));

    async function openDialog() {
      await open();
      all<HTMLButtonElement>('button')
        .find((candidate) => text(candidate) === 'Nuevo recurso')!
        .click();
      TestBed.tick();
      // The dialog asks for the municipalities of its field.
      await vi.waitFor(() => httpTesting.expectOne('/api/zones').flush(ZONES));
      TestBed.tick();
    }

    function write(id: string, value: string) {
      const input = field(id);
      input.focus();
      input.value = value;
      input.dispatchEvent(new Event('input'));
      TestBed.tick();
    }

    async function fill() {
      write('resource-id', ' BRP-40 ');
      write('resource-name', 'Autobomba rural de Potes');
      const type = field<HTMLSelectElement>('resource-type');
      type.value = 'RURAL_ENGINE';
      // As a browser does when an option is chosen.
      type.dispatchEvent(new Event('input'));
      type.dispatchEvent(new Event('change'));
      write('resource-zone', 'cama');
      await vi.waitFor(() => expect(options().map((option) => text(option))).toEqual(['Camaleño']));
      options()[0].click();
      TestBed.tick();
    }

    async function send(): Promise<TestRequest> {
      dialog()!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
      return vi.waitFor(() =>
        httpTesting.expectOne(
          (request) => request.method === 'POST' && request.url === '/api/resources',
        ),
      );
    }

    afterEach(() => {
      // The dialog lives in the overlay, outside the page.
      document.querySelectorAll('.cdk-overlay-container').forEach((overlay) => overlay.remove());
    });

    it('registers it, says so and reloads the list', async () => {
      await openDialog();
      expect(text(dialog()!.querySelector('h2')!)).toBe('Nuevo recurso');
      expect(field('resource-available').checked).toBe(true);

      await fill();
      field('resource-available').click();
      TestBed.tick();
      const request = await send();

      expect(request.request.body).toEqual({
        id: 'BRP-40',
        name: 'Autobomba rural de Potes',
        type: 'RURAL_ENGINE',
        zoneCode: '39015',
        available: false,
      });
      request.flush(
        { ...request.request.body, zoneName: 'Camaleño' },
        { status: 201, statusText: 'Created' },
      );
      await vi.waitFor(() => {
        TestBed.tick();
        expect(dialog()).toBeNull();
      });
      expect(text(page().querySelector('.notice')!)).toBe(
        'Recurso BRP-40 (Autobomba rural de Potes) dado de alta.',
      );
      httpTesting.expectOne('/api/resources').flush([...RESOURCES, RURAL_CAMALENO]);
      httpTesting
        .expectOne(OPEN_INCIDENTS_URL)
        .flush({ items: OPEN_INCIDENTS, page: 0, size: MAX_PAGE_SIZE, totalPages: 1 });
      await settle();
    });

    it('asks for what is missing before sending anything', async () => {
      await openDialog();

      dialog()!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
      await vi.waitFor(() => expect(errorOf('resource-id')).toBe('Escribe el código del recurso.'));

      expect(errorOf('resource-name')).toBe('Escribe el nombre del recurso.');
      expect(errorOf('resource-type')).toBe('Elige el tipo de recurso.');
      expect(errorOf('resource-zone')).toBe(
        'Escribe el municipio del parque y elígelo de la lista.',
      );
      expect(document.activeElement).toBe(field('resource-id'));
      httpTesting.expectNone((request) => request.method === 'POST');
    });

    it('says next to the code that it already exists', async () => {
      await openDialog();
      await fill();

      (await send()).flush(
        { status: 409, detail: 'Ya existe el recurso BRP-40' },
        { status: 409, statusText: 'Conflict' },
      );

      await vi.waitFor(() =>
        expect(errorOf('resource-id')).toBe('Ya existe un recurso con el código BRP-40.'),
      );
      expect(field('resource-id').getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement).toBe(field('resource-id'));
      expect(dialog()).not.toBeNull();

      // Another code takes the error away.
      write('resource-id', 'BRP-41');
      expect(errorOf('resource-id')).toBeUndefined();
    });

    it('says next to the municipality that the core does not know it', async () => {
      await openDialog();
      await fill();

      (await send()).flush(
        { status: 400, detail: 'No existe la zona 39015' },
        { status: 400, statusText: 'Bad Request' },
      );

      await vi.waitFor(() =>
        expect(errorOf('resource-zone')).toBe('El núcleo no conoce ese municipio: elige otro.'),
      );
      expect(text(dialog()!)).not.toContain('39015');
    });

    it('says in the dialog a refusal that is not about one field', async () => {
      await openDialog();
      await fill();

      (await send()).flush(
        { status: 400, detail: 'El nombre es demasiado largo' },
        { status: 400, statusText: 'Bad Request' },
      );

      await vi.waitFor(() => {
        TestBed.tick();
        expect(text(dialog()!.querySelector('[role="alert"]')!)).toBe(
          'El nombre es demasiado largo',
        );
      });
      expect(field<HTMLButtonElement>('resource-id').disabled).toBe(false);
    });

    it('keeps what was written when the core is not available', async () => {
      await openDialog();
      await fill();

      (await send()).flush(null, { status: 503, statusText: 'Unavailable' });

      await vi.waitFor(() => {
        TestBed.tick();
        expect(text(dialog()!.querySelector('[role="alert"]')!)).toBe(
          'El núcleo no está disponible: el recurso no se ha dado de alta. Inténtalo de nuevo.',
        );
      });
      expect(field('resource-id').value).toBe(' BRP-40 ');
    });

    it('closes without registering anything', async () => {
      await openDialog();

      all<HTMLButtonElement>('button', dialog()!)
        .find((candidate) => text(candidate) === 'Cancelar')!
        .click();
      await vi.waitFor(() => {
        TestBed.tick();
        expect(dialog()).toBeNull();
      });
      expect(text(page().querySelector('.notice')!)).toBe('');
      httpTesting.expectNone((request) => request.method === 'POST');
    });
  });
});
