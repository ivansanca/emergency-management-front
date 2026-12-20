import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { apiErrorInterceptor } from '../../core/api/api-error-interceptor';
import type { IncidentSummary } from '../../core/api/generated/api';
import { MAX_PAGE_SIZE } from '../../core/api/incidents-api';
import { resetUnknownCodeWarnings } from '../../core/catalog/unknown-code';
import {
  INCIDENT_TYPES,
  RESOURCE_TYPES,
  ZONES,
} from '../incidents/new-incident/testing/new-incident-fixtures';
import {
  FOREST_FIRE_CABUERNIGA,
  OPEN_INCIDENTS,
  STRUCTURE_FIRE_SANTANDER,
} from '../../shared/map/testing/open-incidents';
import { SITUATION_REFRESH_MS, SituationPage } from './situation-page';

@Component({ template: '<h1>Detalle</h1>' })
class IncidentDetailStub {}

const INCIDENTS_URL = `/api/incidents?status=ACTIVE&page=0&size=${MAX_PAGE_SIZE}`;
const AVAILABLE_URL = '/api/resources?available=true';
const AVAILABLE_RESOURCES = [
  { id: 'BRP-22', type: 'RURAL_ENGINE', available: true },
  { id: 'TOR-01', type: 'WATER_TENDER', available: true },
  { id: 'DELTA-ROMEO', type: 'AERIAL_UNIT', available: true },
];

describe('SituationPage', () => {
  let harness: RouterTestingHarness;
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    resetUnknownCodeWarnings();
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    vi.setSystemTime(Date.parse('2026-11-27T14:00:00Z'));
    // jsdom does not lay out: the map takes the size of a screen.
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [
            { path: 'situacion', component: SituationPage },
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
  const rows = () => all<HTMLAnchorElement>('.incidents a.row');
  const rowTitles = () => rows().map((row) => text(row.querySelector('.title')!));
  const markers = () => all('.em-marker');
  const marker = (name: string) =>
    markers().find((candidate) => candidate.getAttribute('aria-label')?.startsWith(name))!;
  const counter = (name: string) =>
    text(all('.counter').find((candidate) => text(candidate).startsWith(name))!);
  const select = (id: string) => page().querySelector<HTMLSelectElement>(`#${id}`)!;
  const button = (label: string) =>
    all<HTMLButtonElement>('button').filter((candidate) => text(candidate) === label);
  const url = () => TestBed.inject(Router).url;
  const settle = () => harness.fixture.whenStable();

  /** Opens the screen at an address and answers the requests of its data. */
  async function open(
    address = '/situacion',
    incidents: IncidentSummary[] = OPEN_INCIDENTS,
    available: unknown[] = AVAILABLE_RESOURCES,
  ) {
    await harness.navigateByUrl(address);
    TestBed.tick();
    httpTesting.expectOne('/api/incident-types').flush(INCIDENT_TYPES);
    httpTesting.expectOne('/api/resource-types').flush(RESOURCE_TYPES);
    httpTesting.expectOne('/api/zones').flush(ZONES);
    httpTesting.expectOne(AVAILABLE_URL).flush(available);
    httpTesting
      .expectOne(INCIDENTS_URL)
      .flush({ items: incidents, page: 0, size: MAX_PAGE_SIZE, totalPages: 1 });
    await settle();
  }

  async function choose(id: string, value: string) {
    select(id).value = value;
    select(id).dispatchEvent(new Event('change'));
    await settle();
  }

  it('counts the open incidents, those without resources and the available resources', async () => {
    await open();

    expect(text(page().querySelector('h1')!)).toBe('Situación');
    expect(counter('Incidentes abiertos')).toBe('Incidentes abiertos 4');
    expect(counter('Abiertos sin recursos')).toBe('Abiertos sin recursos asignados 2');
    expect(counter('Recursos disponibles')).toBe('Recursos disponibles 3');
    expect(all('.counter.alert')).toHaveLength(1);
  });

  it('takes from the available resources to their list', async () => {
    await open();

    const link = all<HTMLAnchorElement>('.counter a').find(
      (candidate) => text(candidate) === 'Recursos disponibles',
    )!;
    expect(link.getAttribute('href')).toBe('/recursos?availability=available');
  });

  it('lists the open incidents, the most recently detected first', async () => {
    await open();

    expect(rowTitles()).toEqual([
      'Incendio estructural en Santander',
      'Incendio forestal en Cabuérniga',
      'Incendio forestal en Villanueva',
      'Incendio forestal en Camaleño',
    ]);
    expect(text(page().querySelector('#situation-list-title')!)).toBe('Incidentes abiertos (4)');
  });

  it('shows in each row all that the map shows, and leads to the detail', async () => {
    await open();
    const [santander, cabuerniga, villanueva] = rows();

    expect(text(cabuerniga)).toBe(
      'Incendio forestal en Cabuérniga IGP 2 Amenaza seria a núcleos de población. ' +
        'Satélite (NASA FIRMS) 3 detecciones 2 recursos Última detección: hace 5 min',
    );
    expect(cabuerniga.getAttribute('href')).toBe('/incidentes/INC-1');

    expect(text(santander)).toContain('Operador del 112 1 detección Sin recursos');
    expect(santander.querySelector('.no-resources')).not.toBeNull();
    expect(text(santander)).toContain('Ubicación aproximada: Santander');
    expect(text(villanueva)).toContain('Sin ubicación en el mapa');
    expect(text(rows()[3])).toContain('1 recurso Última detección: hace 1 h');
  });

  it('draws a marker for each incident with a place on the map', async () => {
    await open();

    expect(page().querySelector('.em-map__canvas')?.getAttribute('aria-label')).toBe(
      'Mapa de incidentes abiertos',
    );
    expect(markers().map((candidate) => candidate.getAttribute('aria-label'))).toEqual([
      'Incendio estructural en Santander, Nivel 1, ubicación aproximada',
      'Incendio forestal en Cabuérniga, IGP 2',
      'Incendio forestal en Camaleño, IGP 3',
    ]);
  });

  it('makes the marker of the row under the pointer or the focus stand out', async () => {
    await open();
    const cabuerniga = rows()[1];

    cabuerniga.dispatchEvent(new MouseEvent('mouseenter'));
    await settle();
    expect(marker('Incendio forestal en Cabuérniga').classList).toContain('em-marker--highlighted');

    cabuerniga.dispatchEvent(new MouseEvent('mouseleave'));
    rows()[0].dispatchEvent(new FocusEvent('focus'));
    await settle();
    expect(marker('Incendio forestal en Cabuérniga').classList).not.toContain(
      'em-marker--highlighted',
    );
    expect(marker('Incendio estructural').classList).toContain('em-marker--highlighted');

    rows()[0].dispatchEvent(new FocusEvent('blur'));
    await settle();
    expect(all('.em-marker--highlighted')).toHaveLength(0);
  });

  it('opens the card of a marker and makes its row stand out', async () => {
    await open();
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;

    marker('Incendio estructural').click();
    await settle();

    const card = page().querySelector<HTMLElement>('.em-map__card')!;
    expect(text(card)).toBe(
      'Incendio estructural en Santander Nivel 1 Sin riesgo inminente. ' +
        'Detecciones 1 Recursos asignados Sin recursos Última detección hace 2 min ' +
        'Ubicación aproximada: Santander Ver incidente',
    );
    expect(all('li.selected').map((row) => row.dataset['incident'])).toEqual(['INC-2']);
    expect(scrolled).toHaveBeenCalledWith({ block: 'nearest' });

    card.querySelector<HTMLAnchorElement>('a')!.click();
    await settle();
    expect(url()).toBe('/incidentes/INC-2');
  });

  it('shows the resources of an incident with them on its card', async () => {
    await open();

    marker('Incendio forestal en Cabuérniga').click();
    await settle();

    const card = text(page().querySelector('.em-map__card')!);
    expect(card).toContain('Recursos asignados 2');
    expect(card).not.toContain('Ubicación aproximada');
  });

  it('filters the map and the list by type and keeps the filter in the address', async () => {
    await open();

    expect(all<HTMLOptionElement>('option', select('situation-type')).map((o) => o.text)).toEqual([
      'Todos',
      'Incendio estructural',
      'Incendio forestal',
    ]);
    await choose('situation-type', 'STRUCTURE_FIRE');

    expect(url()).toBe('/situacion?type=STRUCTURE_FIRE');
    expect(rowTitles()).toEqual(['Incendio estructural en Santander']);
    expect(markers()).toHaveLength(1);
    // The counters are of the whole region, not of the filter.
    expect(counter('Incidentes abiertos')).toBe('Incidentes abiertos 4');
  });

  it('filters by origin with the names of the console', async () => {
    await open();

    expect(
      all<HTMLOptionElement>('option', select('situation-source')).map((o) => o.text.trim()),
    ).toEqual(['Todos', 'Operador del 112', 'Satélite (NASA FIRMS)', 'Sensor']);
    await choose('situation-source', 'SENSOR');

    expect(url()).toBe('/situacion?source=SENSOR');
    expect(rowTitles()).toEqual(['Incendio forestal en Camaleño']);

    await choose('situation-source', '');
    expect(url()).toBe('/situacion');
    expect(rows()).toHaveLength(4);
  });

  it('starts with the filters of the address, as when coming back from the detail', async () => {
    await open('/situacion?type=FOREST_FIRE&source=MANUAL');

    expect(select('situation-type').value).toBe('FOREST_FIRE');
    expect(select('situation-source').value).toBe('MANUAL');
    expect(rowTitles()).toEqual(['Incendio forestal en Villanueva']);
    expect(markers()).toHaveLength(0);

    button('Quitar filtros')[0].click();
    await settle();

    expect(url()).toBe('/situacion');
    expect(rows()).toHaveLength(4);
    expect(button('Quitar filtros')).toHaveLength(0);
  });

  it('says when no incident matches the filters, and lets the operator take them off', async () => {
    await open('/situacion?type=STRUCTURE_FIRE&source=FIRMS');

    expect(text(page().querySelector('.list')!)).toContain(
      'Ningún incidente coincide con los filtros.',
    );
    button('Quitar filtros')[1].click();
    await settle();

    expect(url()).toBe('/situacion');
    expect(rows()).toHaveLength(4);
  });

  it('says when there are no open incidents', async () => {
    await open('/situacion', [], []);

    expect(text(page().querySelector('.list')!)).toContain('No hay incidentes abiertos.');
    expect(counter('Incidentes abiertos')).toBe('Incidentes abiertos 0');
    expect(counter('Recursos disponibles')).toBe('Recursos disponibles 0');
    expect(all('.counter.alert')).toHaveLength(0);
  });

  it('asks for every page of open incidents', async () => {
    await harness.navigateByUrl('/situacion');
    TestBed.tick();
    httpTesting.expectOne('/api/incident-types').flush(INCIDENT_TYPES);
    httpTesting.expectOne('/api/resource-types').flush(RESOURCE_TYPES);
    httpTesting.expectOne('/api/zones').flush(ZONES);
    httpTesting.expectOne(AVAILABLE_URL).flush(AVAILABLE_RESOURCES);
    httpTesting
      .expectOne(INCIDENTS_URL)
      .flush({ items: [FOREST_FIRE_CABUERNIGA], page: 0, totalPages: 2 });
    httpTesting
      .expectOne(INCIDENTS_URL.replace('page=0', 'page=1'))
      .flush({ items: [STRUCTURE_FIRE_SANTANDER], page: 1, totalPages: 2 });
    await settle();

    expect(rows()).toHaveLength(2);
  });

  it('shows that it is loading, and what failed when nothing arrived', async () => {
    await harness.navigateByUrl('/situacion');
    TestBed.tick();
    httpTesting.expectOne('/api/incident-types').flush(INCIDENT_TYPES);
    httpTesting.expectOne('/api/resource-types').flush(RESOURCE_TYPES);
    httpTesting.expectOne('/api/zones').flush(ZONES);
    httpTesting.expectOne(AVAILABLE_URL).flush(AVAILABLE_RESOURCES);
    // Not whenStable: the incidents are still on their way.
    TestBed.tick();

    expect(text(page().querySelector('.list')!)).toContain('Cargando los incidentes…');
    expect(counter('Incidentes abiertos')).toBe('Incidentes abiertos –');

    httpTesting.expectOne(INCIDENTS_URL).flush(null, { status: 503, statusText: 'Unavailable' });
    await settle();

    expect(text(page().querySelector('.list')!)).toContain(
      'No se han podido cargar los incidentes.',
    );
  });

  it('reloads every 30 seconds and keeps the last data when a reload fails', async () => {
    await open();

    vi.advanceTimersByTime(SITUATION_REFRESH_MS);
    TestBed.tick();
    httpTesting.expectOne(AVAILABLE_URL).flush(null, { status: 503, statusText: 'Unavailable' });
    httpTesting.expectOne(INCIDENTS_URL).flush(null, { status: 503, statusText: 'Unavailable' });
    await settle();

    expect(rows()).toHaveLength(4);
    expect(counter('Recursos disponibles')).toBe('Recursos disponibles 3');

    vi.advanceTimersByTime(SITUATION_REFRESH_MS);
    TestBed.tick();
    httpTesting.expectOne(AVAILABLE_URL).flush([]);
    httpTesting
      .expectOne(INCIDENTS_URL)
      .flush({ items: [FOREST_FIRE_CABUERNIGA], page: 0, totalPages: 1 });
    await settle();

    expect(rowTitles()).toEqual(['Incendio forestal en Cabuérniga']);
    expect(markers()).toHaveLength(1);
    expect(counter('Recursos disponibles')).toBe('Recursos disponibles 0');
  });

  it('stops reloading when the operator leaves', async () => {
    await open();

    await harness.navigateByUrl('/incidentes/INC-1');
    vi.advanceTimersByTime(SITUATION_REFRESH_MS);
    TestBed.tick();

    httpTesting.expectNone(INCIDENTS_URL);
  });
});

/** The text a person reads, with the words of each element apart. */
function visibleText(root: Node): string {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const parts: string[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    parts.push(node.textContent ?? '');
  }
  return parts
    .join(' ')
    .replace(/\s+/g, ' ')
    .replace(/ ([.,:)])/g, '$1')
    .replace(/\( /g, '(')
    .trim();
}
