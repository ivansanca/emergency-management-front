import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { apiErrorInterceptor } from '../../../core/api/api-error-interceptor';
import type { IncidentSummary } from '../../../core/api/generated/api';
import { resetUnknownCodeWarnings } from '../../../core/catalog/unknown-code';
import {
  FOREST_FIRE_CABUERNIGA,
  STRUCTURE_FIRE_SANTANDER,
} from '../../../shared/map/testing/open-incidents';
import { visibleText } from '../../../testing/page-text';
import {
  INCIDENT_TYPES,
  RESOURCE_TYPES,
  ZONES,
} from '../new-incident/testing/new-incident-fixtures';
import { INCIDENTS_REFRESH_MS, IncidentListPage } from './incident-list-page';

@Component({ template: '<h1>Detalle</h1>' })
class IncidentDetailStub {}

/** Closed a year ago: the dates of the history need their year. */
const CLOSED_IN_CAMALENO: IncidentSummary = {
  id: 'INC-0',
  type: 'FOREST_FIRE',
  severity: 1,
  status: 'CLOSED',
  source: 'SENSOR',
  zoneCode: '39015',
  zoneName: 'Camaleño',
  receivedAt: '2025-08-10T10:00:00Z',
  lastDetectedAt: '2025-08-10T15:30:00Z',
  closedAt: '2025-08-11T07:05:00Z',
  detectionCount: 4,
  assignedResources: 0,
};

const INCIDENTS = [STRUCTURE_FIRE_SANTANDER, FOREST_FIRE_CABUERNIGA, CLOSED_IN_CAMALENO];

function pageOf(items: IncidentSummary[], total = items.length, page = 0, size = 20) {
  return { items, page, size, totalElements: total, totalPages: Math.ceil(total / size) };
}

describe('IncidentListPage', () => {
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
            { path: 'incidentes', component: IncidentListPage },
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
  const field = <T extends HTMLElement = HTMLInputElement>(id: string) =>
    page().querySelector<T>(`#${id}`)!;
  const button = (label: string) =>
    all<HTMLButtonElement>('button').find((candidate) => text(candidate) === label)!;
  const url = () => decodeURIComponent(TestBed.inject(Router).url);
  const header = (name: string) => all('th').find((candidate) => text(candidate) === name)!;
  const sortBy = async (name: string) => {
    header(name).querySelector<HTMLElement>('.mat-sort-header-container')!.click();
    await navigated();
  };
  const settle = () => harness.fixture.whenStable();
  /** Not whenStable, which would wait for the request the new address makes. */
  const navigated = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
  };
  const options = () => Array.from(document.querySelectorAll<HTMLElement>('mat-option'));

  /** The request of a page of incidents, by its query: the most severe first unless asked otherwise. */
  const incidentsRequest = (query = 'sort=severity,desc&page=0&size=20') =>
    httpTesting.expectOne(`/api/incidents?${query}`);

  /** Opens the screen at an address, with the catalogs and the municipalities. */
  async function open(address = '/incidentes') {
    await harness.navigateByUrl(address);
    TestBed.tick();
    httpTesting.expectOne('/api/incident-types').flush(INCIDENT_TYPES);
    httpTesting.expectOne('/api/resource-types').flush(RESOURCE_TYPES);
    httpTesting.expectOne('/api/zones').flush(ZONES);
  }

  /** Opens it and answers the first page. */
  async function openWith(address = '/incidentes', query?: string, answer = pageOf(INCIDENTS)) {
    await open(address);
    incidentsRequest(query).flush(answer);
    await settle();
  }

  async function choose(id: string, value: string) {
    const select = field<HTMLSelectElement>(id);
    select.value = value;
    select.dispatchEvent(new Event('change'));
    await navigated();
  }

  async function write(id: string, value: string) {
    const input = field(id);
    input.focus();
    input.value = value;
    input.dispatchEvent(new Event('input'));
    TestBed.tick();
  }

  it('lists every incident, open and closed, with what the core says of each', async () => {
    await openWith();

    expect(all('th').map((header) => text(header))).toEqual([
      'Gravedad',
      'Municipio',
      'Estado',
      'Origen',
      'Detecciones',
      'Recursos asignados',
      'Última detección',
      'Cierre',
    ]);
    expect(all('th').every((header) => header.getAttribute('scope') === 'col')).toBe(true);
    expect(page().querySelector('caption')).toBeNull();
    expect(cells(rows()[1])).toEqual([
      'IGP 2 Amenaza seria a núcleos de población.',
      'Cabuérniga',
      'Activo',
      'Satélite (NASA FIRMS)',
      '3',
      '2',
      '27 nov 2026, 14:55',
      '',
    ]);
    expect(cells(rows()[0])[5]).toBe('Sin recursos');
    expect(cells(rows()[2])).toEqual([
      'IGP 1 Amenaza a bienes aislados.',
      'Camaleño',
      'Cerrado',
      'Sensor',
      '4',
      '0',
      '10 ago 2025, 17:30',
      '11 ago 2025, 09:05',
    ]);
    expect(text(page().querySelector('#incidents-title')!)).toBe('Resultados (3 incidentes)');
    // Only the plate on screen; screen readers still read the description.
    expect(
      all('.description', rows()[1]).every((part) => part.classList.contains('visually-hidden')),
    ).toBe(true);
  });

  it('shows the order on the headers, and sorts by severity unless told otherwise', async () => {
    await openWith();

    expect(header('Gravedad').getAttribute('aria-sort')).toBe('descending');
    expect(header('Municipio').getAttribute('aria-sort')).toBe('none');
    // The core does not sort by source: the filter is there for it.
    expect(header('Origen').querySelector('.mat-sort-header-container')).toBeNull();
    expect(header('Origen').hasAttribute('aria-sort')).toBe(false);
  });

  it('sorts in the core, ascending, descending and back to the usual order', async () => {
    await openWith(
      '/incidentes?status=CLOSED&page=2',
      'status=CLOSED&sort=severity,desc&page=1&size=20',
    );

    await sortBy('Cierre');
    expect(url()).toBe('/incidentes?status=CLOSED&sort=closedAt');
    incidentsRequest('status=CLOSED&sort=closedAt,asc&page=0&size=20').flush(pageOf(INCIDENTS));
    await settle();
    expect(header('Cierre').getAttribute('aria-sort')).toBe('ascending');
    expect(header('Gravedad').getAttribute('aria-sort')).toBe('none');

    await sortBy('Cierre');
    expect(url()).toBe('/incidentes?status=CLOSED&sort=closedAt&direction=desc');
    incidentsRequest('status=CLOSED&sort=closedAt,desc&page=0&size=20').flush(pageOf(INCIDENTS));
    await settle();
    expect(header('Cierre').getAttribute('aria-sort')).toBe('descending');

    await sortBy('Cierre');
    expect(url()).toBe('/incidentes?status=CLOSED');
    incidentsRequest('status=CLOSED&sort=severity,desc&page=0&size=20').flush(pageOf(INCIDENTS));
    await settle();
    expect(header('Gravedad').getAttribute('aria-sort')).toBe('descending');
  });

  it('takes the severity ascending on its first click, as any other column', async () => {
    await openWith();

    await sortBy('Gravedad');
    expect(url()).toBe('/incidentes?sort=severity');
    incidentsRequest('sort=severity,asc&page=0&size=20').flush(pageOf(INCIDENTS));
    await settle();
    expect(header('Gravedad').getAttribute('aria-sort')).toBe('ascending');
  });

  it('opens with the order of the address, and sends each column by its name in the core', async () => {
    const columns: [string, string][] = [
      ['zoneName', 'Municipio'],
      ['status', 'Estado'],
      ['detectionCount', 'Detecciones'],
      ['assignedResources', 'Recursos asignados'],
      ['lastDetectedAt', 'Última detección'],
    ];
    await openWith(
      `/incidentes?sort=${columns[0][0]}&direction=desc`,
      `sort=${columns[0][0]},desc&page=0&size=20`,
    );
    expect(header(columns[0][1]).getAttribute('aria-sort')).toBe('descending');

    for (const [column, name] of columns.slice(1)) {
      await sortBy(name);
      incidentsRequest(`sort=${column},asc&page=0&size=20`).flush(pageOf(INCIDENTS));
      await settle();
    }
  });

  it('ignores an order the core would refuse', async () => {
    await openWith('/incidentes?sort=source&direction=desc');

    expect(header('Gravedad').getAttribute('aria-sort')).toBe('descending');
  });

  it('leads to the detail from the link of the municipality and from the whole row', async () => {
    await openWith();

    expect(rows()[1].querySelector('a')!.getAttribute('href')).toBe('/incidentes/INC-1');

    rows()[2].querySelector('td')!.click();
    await vi.waitFor(() => expect(url()).toBe('/incidentes/INC-0'));
  });

  it('puts each filter in the address and asks the core for it', async () => {
    await openWith();

    await choose('incidents-status', 'CLOSED');
    expect(url()).toBe('/incidentes?status=CLOSED');
    incidentsRequest('status=CLOSED&sort=severity,desc&page=0&size=20').flush(
      pageOf([CLOSED_IN_CAMALENO]),
    );

    await choose('incidents-type', 'FOREST_FIRE');
    incidentsRequest('status=CLOSED&type=FOREST_FIRE&sort=severity,desc&page=0&size=20').flush(
      pageOf([]),
    );

    await choose('incidents-source', 'SENSOR');
    incidentsRequest(
      'status=CLOSED&type=FOREST_FIRE&source=SENSOR&sort=severity,desc&page=0&size=20',
    ).flush(pageOf([]));

    await choose('incidents-from', '2025-08-01');
    httpTesting
      .expectOne((request) => request.params.get('from') === '2025-07-31T22:00:00.000Z')
      .flush(pageOf([CLOSED_IN_CAMALENO]));
    await choose('incidents-to', '2025-08-31');
    expect(url()).toBe(
      '/incidentes?status=CLOSED&type=FOREST_FIRE&source=SENSOR&from=2025-08-01&to=2025-08-31',
    );
    // Whole days in Madrid, in summer time.
    httpTesting
      .expectOne(
        (request) =>
          request.url === '/api/incidents' &&
          request.params.get('from') === '2025-07-31T22:00:00.000Z' &&
          request.params.get('to') === '2025-08-31T21:59:59.999Z',
      )
      .flush(pageOf([CLOSED_IN_CAMALENO]));
    await settle();
    expect(rows()).toHaveLength(1);
  });

  it('filters by a municipality chosen from the list, and stops when the field is emptied', async () => {
    await openWith();

    await write('incidents-zone', 'cabu');
    await vi.waitFor(() => expect(options().map((option) => text(option))).toEqual(['Cabuérniga']));
    options()[0].click();
    await navigated();

    expect(url()).toBe('/incidentes?zone=39014');
    incidentsRequest('zoneCode=39014&sort=severity,desc&page=0&size=20').flush(
      pageOf([FOREST_FIRE_CABUERNIGA]),
    );
    await settle();
    expect(field('incidents-zone').value).toBe('Cabuérniga');

    await write('incidents-zone', '');
    await navigated();
    expect(url()).toBe('/incidentes');
    incidentsRequest().flush(pageOf(INCIDENTS));
  });

  it('takes a municipality written whole, and says so when it is not one', async () => {
    await openWith();

    await write('incidents-zone', 'Potes');
    field('incidents-zone').dispatchEvent(new Event('change'));
    await settle();
    expect(text(page().querySelector('#incidents-zone-error')!)).toBe(
      'Elige un municipio de la lista.',
    );
    expect(field('incidents-zone').getAttribute('aria-invalid')).toBe('true');
    expect(url()).toBe('/incidentes');

    await write('incidents-zone', 'SANTANDER');
    // As Tab does: the list closes before the field is left.
    field('incidents-zone').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    field('incidents-zone').dispatchEvent(new Event('change'));
    await navigated();
    expect(url()).toBe('/incidentes?zone=39075');
    expect(page().querySelector('#incidents-zone-error')).toBeNull();
    incidentsRequest('zoneCode=39075&sort=severity,desc&page=0&size=20').flush(
      pageOf([STRUCTURE_FIRE_SANTANDER]),
    );
  });

  it('opens with the filters and the page of the address', async () => {
    await open('/incidentes?status=ACTIVE&zone=39014&sort=severity,desc&page=3&size=50');
    incidentsRequest('status=ACTIVE&zoneCode=39014&sort=severity,desc&page=2&size=50').flush(
      pageOf([FOREST_FIRE_CABUERNIGA], 120, 2, 50),
    );
    await settle();

    expect(field<HTMLSelectElement>('incidents-status').value).toBe('ACTIVE');
    expect(field('incidents-zone').value).toBe('Cabuérniga');
    expect(text(page().querySelector('.mat-mdc-paginator-range-label')!)).toBe('101–120 de 120');
    expect(text(page().querySelector('#incidents-title')!)).toBe('Resultados (120 incidentes)');
  });

  it('goes to the next page keeping the filters, and back to the first one on a new filter', async () => {
    await openWith(
      '/incidentes?type=FOREST_FIRE',
      'type=FOREST_FIRE&sort=severity,desc&page=0&size=20',
      {
        ...pageOf(INCIDENTS, 45),
      },
    );
    expect(text(page().querySelector('.mat-mdc-paginator-range-label')!)).toBe('1–20 de 45');

    page().querySelector<HTMLButtonElement>('button[aria-label="Página siguiente"]')!.click();
    await navigated();
    expect(url()).toBe('/incidentes?type=FOREST_FIRE&page=2');
    incidentsRequest('type=FOREST_FIRE&sort=severity,desc&page=1&size=20').flush(
      pageOf(INCIDENTS, 45, 1),
    );
    await settle();

    await choose('incidents-source', 'MANUAL');
    expect(url()).toBe('/incidentes?type=FOREST_FIRE&source=MANUAL');
    incidentsRequest('type=FOREST_FIRE&source=MANUAL&sort=severity,desc&page=0&size=20').flush(
      pageOf([]),
    );
  });

  it('says when no incident matches the filters, and clears them', async () => {
    await open('/incidentes?status=CLOSED&from=2026-11-01');
    httpTesting.expectOne((request) => request.params.get('status') === 'CLOSED').flush(pageOf([]));
    await settle();

    expect(text(page().querySelector('.empty')!)).toBe(
      'Ningún incidente coincide con los filtros. Quitar filtros',
    );
    expect(page().querySelector('mat-paginator')!.classList).toContain('hidden');

    page().querySelector<HTMLButtonElement>('.empty button')!.click();
    await navigated();
    expect(url()).toBe('/incidentes');
    incidentsRequest().flush(pageOf(INCIDENTS));
  });

  it('says when there are no incidents at all', async () => {
    await openWith('/incidentes', undefined, pageOf([]));

    expect(text(page().querySelector('.empty')!)).toBe('No hay incidentes.');
    expect(button('Quitar filtros')).toBeUndefined();
  });

  it('offers the first page when the one of the address has no incidents any more', async () => {
    await openWith('/incidentes?page=9', 'sort=severity,desc&page=8&size=20', pageOf([], 45, 8));

    expect(text(page().querySelector('.empty')!)).toBe(
      'Esta página ya no tiene incidentes. Ir a la primera página',
    );
    button('Ir a la primera página').click();
    await navigated();
    expect(url()).toBe('/incidentes');
    incidentsRequest().flush(pageOf(INCIDENTS, 45));
  });

  it('does not ask for an interval that ends before it starts', async () => {
    await open('/incidentes?from=2026-11-27&to=2026-11-01');
    await settle();

    expect(text(page().querySelector('#interval-error')!)).toBe(
      'La fecha «Hasta» es anterior a «Desde».',
    );
    expect(field('incidents-to').getAttribute('aria-invalid')).toBe('true');
    expect(text(page().querySelector('.empty')!)).toBe(
      'Corrige las fechas para ver los incidentes.',
    );
    httpTesting.expectNone((request) => request.url === '/api/incidents');
  });

  it('reloads every 30 s the same page, and keeps what arrived last if it fails', async () => {
    await openWith(
      '/incidentes?page=2',
      'sort=severity,desc&page=1&size=20',
      pageOf(INCIDENTS, 45, 1),
    );

    vi.advanceTimersByTime(INCIDENTS_REFRESH_MS);
    TestBed.tick();
    incidentsRequest('sort=severity,desc&page=1&size=20').flush(null, {
      status: 500,
      statusText: 'Error',
    });
    await settle();
    expect(rows()).toHaveLength(3);
    expect(url()).toBe('/incidentes?page=2');

    vi.advanceTimersByTime(INCIDENTS_REFRESH_MS);
    TestBed.tick();
    incidentsRequest('sort=severity,desc&page=1&size=20').flush(
      pageOf([CLOSED_IN_CAMALENO], 41, 1),
    );
    await settle();
    expect(rows()).toHaveLength(1);
  });

  it('says so when the incidents cannot be loaded', async () => {
    await open();
    incidentsRequest().flush(null, { status: 500, statusText: 'Error' });
    await settle();

    expect(text(page().querySelector('.empty')!)).toBe('No se han podido cargar los incidentes.');
  });

  it('stops reloading when the operator leaves', async () => {
    await openWith();

    await harness.navigateByUrl('/incidentes/INC-1');
    vi.advanceTimersByTime(INCIDENTS_REFRESH_MS);
    TestBed.tick();
    httpTesting.expectNone((request) => request.url === '/api/incidents');
  });
});
