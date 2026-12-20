import { Location } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { provideRouter, Router } from '@angular/router';
import * as L from 'leaflet';
import { apiErrorInterceptor } from '../../../core/api/api-error-interceptor';
import { CoreAvailability } from '../../../core/api/core-availability';
import { resetUnknownCodeWarnings } from '../../../core/catalog/unknown-code';
import { CARTOCIUDAD_GEOCODER } from '../../../core/geocoding/address-search';
import { ADDRESS_SEARCH_DELAY_MS, NewIncidentPage } from './new-incident-page';
import { ADDRESSES_UNAVAILABLE } from './report-form';
import {
  INCIDENT_TYPES,
  NEARBY_INCIDENT,
  NEARBY_INCIDENT_BY_ZONE,
  nearbyProblem,
  RESOURCE_TYPES,
  ZONES,
} from './testing/new-incident-fixtures';

@Component({ template: '' })
class Elsewhere {}

const REPORT_ID = '6f1c2a9e-0d4b-4c3e-9a51-2b7d8e4f1a00';
const INCIDENTS_URL = '/api/incidents';

/** The nearby incident as the list of open incidents gives it. */
const NEARBY_INCIDENT_SUMMARY = {
  id: NEARBY_INCIDENT.incidentId,
  type: 'FOREST_FIRE',
  severity: 2,
  status: 'ACTIVE' as const,
  source: 'FIRMS' as const,
  zoneCode: '39014',
  zoneName: 'Cabuérniga',
  latitude: 43.2301,
  longitude: -4.2987,
};
const ADD_DETECTION_URL = `/api/incidents/${NEARBY_INCIDENT.incidentId}/detections`;

describe('NewIncidentPage', () => {
  let fixture: ComponentFixture<NewIncidentPage>;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    resetUnknownCodeWarnings();
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    vi.setSystemTime(Date.parse('2026-11-27T14:00:00Z'));
    vi.spyOn(globalThis.crypto, 'randomUUID').mockReturnValue(REPORT_ID);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'incidentes/:id', component: Elsewhere },
          { path: 'situacion', component: Elsewhere },
        ]),
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    httpTesting.verify();
  });

  const page = () => fixture.nativeElement as HTMLElement;
  const text = (root: Node = page()) => visibleText(root);
  const all = <T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = page()) =>
    Array.from(root.querySelectorAll<T>(selector));
  const input = (selector: string) => page().querySelector<HTMLInputElement>(selector)!;
  const radio = (label: string, root: ParentNode = page()) =>
    all<HTMLLabelElement>('label', root)
      .find((candidate) => text(candidate).startsWith(label))!
      .querySelector<HTMLInputElement>('input[type="radio"]')!;
  const button = (label: string, root: ParentNode = page()) =>
    Array.from(root.querySelectorAll('button')).find((candidate) =>
      text(candidate).startsWith(label),
    );
  const dialog = () => document.querySelector<HTMLElement>('mat-dialog-container');
  const settle = () => fixture.whenStable();
  const url = () => TestBed.inject(Router).url;
  const errorOf = (id: string) => page().querySelector(`#${id}-error`)?.textContent?.trim();
  const formError = () => page().querySelector('.form-error')?.textContent?.trim();
  const status = () => text(page().querySelector('.status[role="status"]')!);

  /**
   * Sending is a chain of promises (validation, request, wait) that Angular
   * does not track, so the test waits for what it expects to see.
   */
  const until = (assertion: () => void) =>
    vi.waitFor(() => {
      TestBed.tick();
      assertion();
    });

  /** The next request of the page to an address (without its query). */
  const nextRequest = (address: string) =>
    vi.waitFor(() => httpTesting.expectOne((request) => request.url === address));

  async function open(zones: unknown = ZONES) {
    fixture = TestBed.createComponent(NewIncidentPage);
    TestBed.tick();
    httpTesting.expectOne('/api/incident-types').flush(INCIDENT_TYPES);
    httpTesting.expectOne('/api/resource-types').flush(RESOURCE_TYPES);
    const zonesRequest = httpTesting.expectOne('/api/zones');
    if (zones === 'unavailable') {
      zonesRequest.flush(null, { status: 503, statusText: 'Unavailable' });
    } else {
      zonesRequest.flush(zones as object);
    }
    await settle();
  }

  async function write(selector: string, value: string) {
    const field = input(selector);
    field.focus();
    field.value = value;
    field.dispatchEvent(new Event('input'));
    field.dispatchEvent(new Event('blur'));
    await settle();
  }

  async function choose(label: string) {
    radio(label).click();
    await settle();
  }

  /** A valid forest fire at IGP 2, by coordinates (the only reports the core checks for nearby incidents). */
  async function fillByCoordinates() {
    await choose('Incendio forestal');
    await choose('IGP 2');
    await choose('Coordenadas');
    await write('#report-latitude', '43,2259');
    await write('#report-longitude', '-4,2911');
    await write('#report-occurred-at', '2026-11-27T14:30');
  }

  function registerReport() {
    page()
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
  }

  /** Sends a valid report and answers it with the error of the core. */
  async function rejectWith(body: object, status: number) {
    await open();
    await fillByCoordinates();
    registerReport();
    (await nextRequest(INCIDENTS_URL)).flush(body, { status, statusText: 'Error' });
  }

  describe('form', () => {
    it('offers the incident types of the catalog with their scale', async () => {
      await open();

      expect(all('.type-option').map((option) => text(option))).toEqual([
        'Incendio estructural Escala: Nivel',
        'Incendio forestal Escala: IGP',
      ]);
    });

    it('offers the levels of the chosen type, with their description', async () => {
      await open();
      expect(text(page().querySelectorAll('fieldset')[1])).toContain(
        'Elige primero el tipo de incendio.',
      );

      await choose('Incendio forestal');

      expect(all('.level').map((level) => text(level))).toEqual([
        'IGP 0 Sin amenaza para personas.',
        'IGP 1 Amenaza a bienes aislados.',
        'IGP 2 Amenaza seria a núcleos de población.',
        'IGP 3 Daños a personas.',
      ]);
    });

    it('empties the severity when the type changes', async () => {
      await open();
      await choose('Incendio forestal');
      await choose('IGP 2');

      await choose('Incendio estructural');

      expect(all('.level').map((level) => text(level))).toEqual([
        'Nivel 1 Sin riesgo inminente.',
        'Nivel 2 Riesgo inminente.',
      ]);
      expect(all<HTMLInputElement>('.level input').some((level) => level.checked)).toBe(false);
      expect(errorOf('severity')).toBeUndefined();

      registerReport();
      await until(() => expect(errorOf('severity')).toBe('Elige la gravedad.'));
    });

    it('suggests municipalities by their name, those that start with it first', async () => {
      await open();

      await write('#report-zone', 'san');

      await until(() =>
        expect(all('mat-option', document.body).map((option) => text(option))).toEqual([
          'Santander',
          'San Vicente de la Barquera',
          'San Pedro del Romeral',
        ]),
      );
    });

    it('offers every municipality that matches, not only the first ones', async () => {
      const many = Array.from({ length: 12 }, (_, index) => ({
        ineCode: `390${String(index).padStart(2, '0')}`,
        name: `Municipio ${String(index + 1).padStart(2, '0')}`,
      }));
      await open([...many, ...ZONES]);

      await write('#report-zone', 'municipio');

      await until(() => expect(all('mat-option', document.body)).toHaveLength(12));
      expect(text(all('mat-option', document.body).at(-1)!)).toBe('Municipio 12');
    });
  });

  describe('validation', () => {
    it('says what is missing next to each field and goes to the first one', async () => {
      await open();

      registerReport();

      await until(() => expect(document.activeElement).toBe(radio('Incendio estructural')));
      expect(errorOf('type')).toBe('Elige el tipo de incendio.');
      expect(errorOf('severity')).toBe('Elige la gravedad.');
      expect(errorOf('zone')).toBe('Escribe el municipio y elígelo de la lista.');
      expect(radio('Incendio forestal').getAttribute('aria-describedby')).toBe('type-error');
      expect(radio('Incendio forestal').getAttribute('aria-invalid')).toBe('true');
      expect(input('#report-zone').getAttribute('aria-invalid')).toBe('true');
      expect(input('#report-zone').getAttribute('aria-describedby')).toBe('zone-hint zone-error');
      httpTesting.expectNone(INCIDENTS_URL);
    });

    it('only takes a municipality of the list', async () => {
      await open();
      await choose('Incendio forestal');
      await choose('IGP 1');
      await write('#report-zone', 'Villanueva');

      registerReport();

      await until(() => expect(document.activeElement).toBe(input('#report-zone')));
      expect(errorOf('zone')).toBe('Elige un municipio de la lista.');
      httpTesting.expectNone(INCIDENTS_URL);
    });

    it('says when the municipalities could not be loaded', async () => {
      await open('unavailable');

      await write('#report-zone', 'Cabuérniga');

      expect(errorOf('zone')).toBe(
        'No se han podido cargar los municipios: indica las coordenadas.',
      );
    });

    it('checks that the coordinates fall in Cantabria', async () => {
      await open();
      await choose('Coordenadas');

      await write('#report-latitude', '40,4');
      await write('#report-longitude', 'oeste');

      expect(errorOf('latitude')).toBe(
        'Fuera de Cantabria: la latitud tiene que estar entre 42,65 y 43,6.',
      );
      expect(errorOf('longitude')).toBe(
        'Escribe la longitud en grados decimales, por ejemplo -4,1.',
      );
      expect(input('#report-latitude').getAttribute('aria-describedby')).toBe(
        'coordinates-hint latitude-error',
      );
    });

    it('does not take a time in the future', async () => {
      await open();

      await write('#report-occurred-at', '2026-11-27T18:00');

      expect(errorOf('occurred-at')).toBe('La hora de ocurrencia no puede ser posterior a ahora.');
    });
  });

  describe('sending', () => {
    it('registers the report and opens its incident', async () => {
      await open();
      await choose('Incendio forestal');
      await choose('IGP 2');
      await write('#report-zone', 'cabuerniga');
      await write('#report-description', '  Columna de humo  ');

      registerReport();

      const request = await nextRequest(INCIDENTS_URL);
      expect(request.request.params.has('confirmNew')).toBe(false);
      expect(request.request.body).toEqual({
        id: REPORT_ID,
        type: 'FOREST_FIRE',
        severity: 2,
        zoneCode: '39014',
        description: 'Columna de humo',
        occurredAt: undefined,
      });
      await until(() => expect(button('Enviando…')?.disabled).toBe(true));
      expect(button('Cancelar')?.disabled).toBe(true);
      expect(status()).toBe('Enviando el aviso…');

      request.flush({ incidentId: REPORT_ID }, { status: 202, statusText: 'Accepted' });
      await until(() => expect(status()).toBe('Registrando el aviso…'));
      expect(button('Registrando…')?.disabled).toBe(true);

      (await nextRequest(`${INCIDENTS_URL}/${REPORT_ID}`)).flush({ incident: { id: REPORT_ID } });
      await until(() => expect(url()).toBe(`/incidentes/${REPORT_ID}`));
    });

    it('sends coordinates as numbers and the time in Madrid as an instant', async () => {
      await open();
      await fillByCoordinates();

      registerReport();

      expect((await nextRequest(INCIDENTS_URL)).request.body).toEqual({
        id: REPORT_ID,
        type: 'FOREST_FIRE',
        severity: 2,
        latitude: 43.2259,
        longitude: -4.2911,
        description: undefined,
        occurredAt: '2026-11-27T13:30:00.000Z',
      });
    });

    it('says the report is sent when it takes longer to register, with a link to it', async () => {
      await open();
      await fillByCoordinates();
      registerReport();
      (await nextRequest(INCIDENTS_URL)).flush(
        { incidentId: REPORT_ID },
        { status: 202, statusText: 'Accepted' },
      );

      // The console asks again every half second while the core answers 404.
      for (let attempt = 0; attempt <= 20; attempt++) {
        (await nextRequest(`${INCIDENTS_URL}/${REPORT_ID}`)).flush(
          { status: 404 },
          { status: 404, statusText: 'Not Found' },
        );
        await vi.advanceTimersByTimeAsync(500);
      }

      await until(() =>
        expect(text(page().querySelector('.sent')!)).toBe(
          'El aviso está enviado y se registrará en breve. Ver el aviso',
        ),
      );
      expect(page().querySelector('.sent a')?.getAttribute('href')).toBe(
        `/incidentes/${REPORT_ID}`,
      );
      expect(button('Aviso enviado')?.disabled).toBe(true);
      expect(url()).toBe('/');
    });

    it('shows a rejection of the core next to the form and next to its field', async () => {
      await rejectWith(
        { status: 400, detail: 'No hay ninguna regla activa para FOREST_FIRE con gravedad 2' },
        400,
      );

      const message = 'No hay ninguna regla activa para incendio forestal con gravedad 2';
      await until(() => expect(document.activeElement).toBe(radio('IGP 0')));
      expect(formError()).toBe(message);
      expect(errorOf('severity')).toBe(message);
      expect(button('Registrar aviso')?.disabled).toBe(false);
    });

    it('keeps next to the form a rejection it cannot place', async () => {
      await rejectWith({ status: 400, detail: 'Los datos del incidente no son válidos' }, 400);

      await until(() => expect(formError()).toBe('Los datos del incidente no son válidos'));
      expect(all('.field-error')).toHaveLength(0);
    });

    it('says what went wrong for any other error of the core', async () => {
      await rejectWith({ status: 500, detail: 'Se ha producido un error interno.' }, 500);

      await until(() => expect(formError()).toBe('Se ha producido un error interno.'));
    });

    it('keeps what was written when the core is down, and sends it again with the same id', async () => {
      await open();
      await fillByCoordinates();
      registerReport();
      (await nextRequest(INCIDENTS_URL)).error(new ProgressEvent('error'));

      await until(() => expect(button('Registrar aviso')?.disabled).toBe(false));
      expect(TestBed.inject(CoreAvailability).unavailable()).toBe(true);
      expect(formError()).toBeUndefined();
      expect(input('#report-latitude').value).toBe('43,2259');
      expect(radio('IGP 2').checked).toBe(true);

      registerReport();
      expect((await nextRequest(INCIDENTS_URL)).request.body.id).toBe(REPORT_ID);
    });
  });

  describe('a nearby incident', () => {
    async function openNearbyDialog() {
      await open();
      await fillByCoordinates();
      registerReport();
      (await nextRequest(INCIDENTS_URL)).flush(nearbyProblem(REPORT_ID), {
        status: 409,
        statusText: 'Conflict',
      });
      await until(() => expect(button('Volver al formulario', dialog() ?? page())).toBeDefined());
      return dialog()!;
    }

    async function choice(label: string) {
      button(label, dialog()!)!.click();
      await settle();
    }

    it('asks whether the report is the same fire, showing the open incident', async () => {
      const opened = await openNearbyDialog();

      expect(text(opened.querySelector('h2')!)).toBe('Ya hay un incendio forestal abierto a 850 m');
      expect(opened.getAttribute('aria-labelledby')).toBe(opened.querySelector('h2')?.id);
      expect(text(opened.querySelector('em-severity-plate')!)).toBe(
        'IGP 2 Amenaza seria a núcleos de población.',
      );
      expect(all('.facts > div', opened).map((fact) => text(fact))).toEqual([
        'Origen Satélite (NASA FIRMS)',
        'Detecciones 3',
        'Última detección hace 5 min (vie 27 nov, 14:55)',
      ]);
      expect(opened.querySelector('.view')?.getAttribute('href')).toBe('/incidentes/INC-7');
      expect(text(opened)).toContain('¿Tu aviso es este mismo incendio?');
      expect(button('Es el mismo', opened)?.getAttribute('aria-describedby')).toBe('nearby-same');
      expect(text(opened.querySelector('#nearby-same')!)).toBe(
        'Cuenta como una detección más. No cambia la gravedad ni vuelve a avisar a nadie.',
      );
      expect(button('Es otro incendio', opened)?.getAttribute('aria-describedby')).toBe(
        'nearby-separate',
      );
      expect(text(opened.querySelector('#nearby-separate')!)).toBe(
        'Se crea un incidente nuevo con su propia recomendación.',
      );

      await choice('Volver al formulario');
    });

    it('adds the report to the incident when it is the same fire, and opens it', async () => {
      await openNearbyDialog();

      await choice('Es el mismo');
      const request = await nextRequest(ADD_DETECTION_URL);
      expect(request.request.body).toEqual({
        id: REPORT_ID,
        latitude: 43.2259,
        longitude: -4.2911,
        occurredAt: '2026-11-27T13:30:00.000Z',
      });
      expect(button('Añadiendo tu aviso…', dialog()!)?.disabled).toBe(true);
      request.flush(
        { incidentId: 'INC-7', detectionId: REPORT_ID, detectionCount: 4, added: true },
        { status: 201, statusText: 'Created' },
      );

      await until(() => expect(url()).toBe('/incidentes/INC-7'));
      await until(() => expect(dialog()).toBeNull());
      httpTesting.expectNone(INCIDENTS_URL);
    });

    it('stays in the dialog when the report cannot be added', async () => {
      await openNearbyDialog();

      await choice('Es el mismo');
      (await nextRequest(ADD_DETECTION_URL)).flush(
        { status: 409, detail: 'El incidente INC-7 está cerrado' },
        { status: 409, statusText: 'Conflict' },
      );

      await until(() =>
        expect(text(dialog()!.querySelector('[role="alert"]')!)).toBe(
          'El incidente INC-7 está cerrado',
        ),
      );
      expect(button('Es el mismo', dialog()!)?.disabled).toBe(false);
      await choice('Volver al formulario');
    });

    it('registers it apart, with the same id, when it is another fire', async () => {
      await openNearbyDialog();

      await choice('Es otro incendio');

      const request = await nextRequest(INCIDENTS_URL);
      expect(request.request.params.get('confirmNew')).toBe('true');
      expect(request.request.body.id).toBe(REPORT_ID);
      request.flush({ incidentId: REPORT_ID }, { status: 202, statusText: 'Accepted' });
      (await nextRequest(`${INCIDENTS_URL}/${REPORT_ID}`)).flush({ incident: { id: REPORT_ID } });

      await until(() => expect(url()).toBe(`/incidentes/${REPORT_ID}`));
      expect(dialog()).toBeNull();
    });

    it('goes back to the form as it was', async () => {
      await openNearbyDialog();

      await choice('Volver al formulario');

      await until(() => expect(dialog()).toBeNull());
      expect(input('#report-latitude').value).toBe('43,2259');
      expect(radio('IGP 2').checked).toBe(true);
      expect(button('Registrar aviso')?.disabled).toBe(false);
      httpTesting.expectNone(INCIDENTS_URL);
    });

    describe('in the same municipality', () => {
      /** A report by municipality: the core cannot measure the distance to anything. */
      async function openByZone() {
        await open();
        await choose('Incendio forestal');
        await choose('IGP 2');
        await write('#report-zone', 'Cabuérniga');
        registerReport();
        (await nextRequest(INCIDENTS_URL)).flush(
          nearbyProblem(REPORT_ID, NEARBY_INCIDENT_BY_ZONE),
          {
            status: 409,
            statusText: 'Conflict',
          },
        );
        await until(() => expect(button('Volver al formulario', dialog() ?? page())).toBeDefined());
        return dialog()!;
      }

      it('names the municipality instead of a distance, and says why', async () => {
        const opened = await openByZone();

        expect(text(opened.querySelector('h2')!)).toBe(
          'Ya hay un incendio forestal abierto en Cabuérniga',
        );
        expect(text(opened.querySelector('.match')!)).toBe(
          'No se puede medir la distancia porque tu aviso o el incidente no tienen una posición exacta: coinciden el tipo y el municipio.',
        );
        expect(button('Es el mismo', opened)).toBeDefined();
        expect(button('Es otro incendio', opened)).toBeDefined();

        await choice('Volver al formulario');
      });

      it('adds the report without coordinates when it is the same fire', async () => {
        await openByZone();

        await choice('Es el mismo');

        const request = await nextRequest(ADD_DETECTION_URL);
        expect(request.request.body).toEqual({ id: REPORT_ID, occurredAt: undefined });
        request.flush(
          { incidentId: 'INC-7', detectionId: REPORT_ID, detectionCount: 4, added: true },
          { status: 201, statusText: 'Created' },
        );
        await until(() => expect(url()).toBe('/incidentes/INC-7'));
      });

      it('registers it apart when it is another fire', async () => {
        await openByZone();

        await choice('Es otro incendio');

        const request = await nextRequest(INCIDENTS_URL);
        expect(request.request.params.get('confirmNew')).toBe('true');
        expect(request.request.body.zoneCode).toBe('39014');
        request.flush({ incidentId: REPORT_ID }, { status: 202, statusText: 'Accepted' });
        (await nextRequest(`${INCIDENTS_URL}/${REPORT_ID}`)).flush({ incident: { id: REPORT_ID } });
        await until(() => expect(url()).toBe(`/incidentes/${REPORT_ID}`));
      });
    });

    it('closes when the operator opens the incident', async () => {
      const opened = await openNearbyDialog();

      opened.querySelector<HTMLAnchorElement>('.view')!.click();

      await until(() => expect(url()).toBe('/incidentes/INC-7'));
      await until(() => expect(dialog()).toBeNull());
    });
  });

  describe('location', () => {
    const OPEN_INCIDENTS_URL = '/api/incidents?status=ACTIVE&page=0&size=100';
    const CANDIDATES_URL = `${CARTOCIUDAD_GEOCODER}/candidates`;
    const FIND_URL = `${CARTOCIUDAD_GEOCODER}/find`;
    const REVERSE_URL = `${CARTOCIUDAD_GEOCODER}/reverseGeocode`;
    const canvas = () => page().querySelector<HTMLElement>('.em-map__canvas')!;
    const pointText = () => text(page().querySelector('.point-text')!);
    const options = () => all('mat-option', document.body);

    /** A street of Santander: CartoCiudad gives its point only with find. */
    const STREET = {
      id: '390750000174',
      type: 'callejero',
      address: 'CALLE ALTA, Santander',
      lat: 0,
      lng: 0,
    };
    const PORTAL = {
      id: '06.39.075_390750004265',
      type: 'portal',
      address: 'CALLE ALTA 10, Santander',
      muni: 'Santander',
      lat: 43.4603,
      lng: -3.811,
    };

    beforeEach(() => {
      // jsdom does not lay out: the map takes the size of a screen.
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
      vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
    });

    /*
     * A search of an address or a map that loads its incidents leaves a request
     * pending, and whenStable waits for it: these steps only run the effects.
     */
    async function typeIn(selector: string, value: string) {
      const field = input(selector);
      field.focus();
      field.value = value;
      field.dispatchEvent(new Event('input'));
      TestBed.tick();
      await Promise.resolve();
    }

    function pick(label: string) {
      radio(label).click();
      TestBed.tick();
    }

    /** The map loads the open incidents when it appears. */
    async function mapShown() {
      const request = await vi.waitFor(() => {
        TestBed.tick();
        return httpTesting.expectOne(OPEN_INCIDENTS_URL);
      });
      request.flush({ items: [{ ...NEARBY_INCIDENT_SUMMARY }], page: 0, totalPages: 1 });
      await settle();
    }

    function clickMap(clientX: number, clientY: number) {
      canvas().dispatchEvent(new MouseEvent('click', { bubbles: true, clientX, clientY }));
    }

    /** Writes in the address field and lets the wait before asking CartoCiudad go by. */
    async function searchAddress(value: string) {
      await typeIn('#report-address', value);
      vi.advanceTimersByTime(ADDRESS_SEARCH_DELAY_MS);
      return vi.waitFor(() => httpTesting.expectOne((request) => request.url === CANDIDATES_URL));
    }

    async function chooseOption(label: string) {
      await until(() => expect(options().map((option) => text(option))).toContain(label));
      options()
        .find((option) => text(option) === label)!
        .click();
      TestBed.tick();
    }

    function addressStatus() {
      TestBed.tick();
      return text(page().querySelector('#address-status')!);
    }

    /** The street of Santander, chosen in the list and placed by CartoCiudad. */
    async function chooseStreet() {
      await choose('Dirección');
      (await searchAddress('calle alta')).flush([STREET, PORTAL]);
      await chooseOption('CALLE ALTA, Santander');
      (await nextRequest(FIND_URL)).flush({ ...STREET, lat: 43.459, lng: -3.8187 });
      await mapShown();
    }

    describe('options', () => {
      it('offers four options as radios with their label, by municipality first', async () => {
        await open();

        const modes = all('.location-modes label');
        expect(modes.map((mode) => text(mode))).toEqual([
          'Municipio',
          'Dirección',
          'Mapa',
          'Coordenadas',
        ]);
        expect(modes.every((mode) => mode.querySelector('input[type="radio"]'))).toBe(true);
        expect(radio('Municipio').checked).toBe(true);
        expect(input('#report-zone')).not.toBeNull();
      });

      it('keeps what was written in each option when going from one to another', async () => {
        await open();
        await write('#report-zone', 'Cabuérniga');
        await choose('Coordenadas');
        await write('#report-latitude', '43,2259');
        await write('#report-longitude', '-4,2911');
        await choose('Dirección');
        await write('#report-address', 'ca');

        await choose('Municipio');
        expect(input('#report-zone').value).toBe('Cabuérniga');
        await choose('Coordenadas');
        expect(input('#report-latitude').value).toBe('43,2259');
        expect(input('#report-longitude').value).toBe('-4,2911');
        await choose('Dirección');
        expect(input('#report-address').value).toBe('ca');
        // Two letters: CartoCiudad is not asked.
        vi.advanceTimersByTime(ADDRESS_SEARCH_DELAY_MS);
        httpTesting.expectNone((request) => request.url === CANDIDATES_URL);
      });

      it('sends only the option chosen', async () => {
        await open();
        await choose('Incendio forestal');
        await choose('IGP 2');
        await choose('Coordenadas');
        await write('#report-latitude', '43,2259');
        await write('#report-longitude', '-4,2911');
        await choose('Municipio');
        await write('#report-zone', 'Cabuérniga');

        registerReport();

        const body = (await nextRequest(INCIDENTS_URL)).request.body;
        expect(body.zoneCode).toBe('39014');
        expect(body).not.toHaveProperty('latitude');
        expect(body).not.toHaveProperty('longitude');
      });
    });

    describe('by address', () => {
      it('searches CartoCiudad from three letters, once the operator stops typing', async () => {
        await open();
        await choose('Dirección');

        await typeIn('#report-address', 'cal');
        await typeIn('#report-address', 'calle al');
        vi.advanceTimersByTime(ADDRESS_SEARCH_DELAY_MS - 1);
        httpTesting.expectNone((request) => request.url === CANDIDATES_URL);

        vi.advanceTimersByTime(1);
        const request = await vi.waitFor(() =>
          httpTesting.expectOne((candidate) => candidate.url === CANDIDATES_URL),
        );
        expect(request.request.params.get('q')).toBe('calle al');
        expect(request.request.params.get('provincia_filter')).toBe('Cantabria');
        expect(addressStatus()).toBe('Buscando direcciones…');

        request.flush([STREET, PORTAL]);
        await until(() =>
          expect(options().map((option) => text(option))).toEqual([
            'CALLE ALTA, Santander',
            'CALLE ALTA 10, Santander',
          ]),
        );
        expect(input('#report-address').getAttribute('aria-describedby')).toBe(
          'address-hint address-status',
        );
        expect(text(page().querySelector('.attribution')!)).toBe(
          'Direcciones: CartoCiudad (IGN) · CC BY 4.0 scne.es',
        );
      });

      it('says when no address matches', async () => {
        await open();
        await choose('Dirección');

        (await searchAddress('zzzz')).flush([]);

        await until(() =>
          expect(addressStatus()).toBe('No hay ninguna dirección de Cantabria que coincida.'),
        );
      });

      it('shows the point of the chosen address on a map with the open incidents', async () => {
        await open();

        await chooseStreet();

        expect(input('#report-address').value).toBe('CALLE ALTA, Santander');
        expect(canvas().getAttribute('aria-label')).toBe('Mapa del punto de la dirección');
        expect(page().querySelectorAll('.em-marker')).toHaveLength(1);
        expect(page().querySelector('.em-map__point')).not.toBeNull();
        expect(pointText()).toBe('Punto de la dirección: Latitud 43,4590, longitud -3,8187');
        // Choosing it does not search again.
        vi.advanceTimersByTime(ADDRESS_SEARCH_DELAY_MS);
        httpTesting.expectNone((request) => request.url === CANDIDATES_URL);
      });

      it('shows the address close, by its kind', async () => {
        const setView = vi.spyOn(L.Map.prototype, 'setView');
        await open();

        await chooseStreet();
        expect(setView.mock.calls.at(-1)?.[1]).toBe(16);

        (await searchAddress('calle alta 10')).flush([PORTAL]);
        await chooseOption('CALLE ALTA 10, Santander');
        // Writing another address took the map away: it comes back with the new one.
        await mapShown();
        expect(setView.mock.calls.at(-1)?.[1]).toBe(18);
      });

      describe('corrected on the map', () => {
        /** The street chosen, with a description, and a click on the map. */
        async function correct(clientX: number, clientY: number) {
          await open();
          await choose('Incendio forestal');
          await choose('IGP 2');
          await write('#report-description', 'Humo detrás de las casas');
          await chooseStreet();
          clickMap(clientX, clientY);
          TestBed.tick();
          return nextRequest(REVERSE_URL);
        }

        /** The point asked for, as a doorway exactly there. */
        function doorwayAt(request: TestRequest, number: number) {
          return {
            type: 'portal',
            tip_via: 'CALLE',
            address: 'ALTA',
            portalNumber: number,
            muni: 'Santander',
            poblacion: 'Santander',
            lat: Number(request.request.params.get('lat')),
            lng: Number(request.request.params.get('lon')),
          };
        }

        async function sent() {
          registerReport();
          return (await nextRequest(INCIDENTS_URL)).request.body;
        }

        it('asks the address of the new point, waits for it and sends it', async () => {
          const reverse = await correct(100, 100);

          expect(addressStatus()).toBe('Buscando la dirección del punto corregido…');
          registerReport();
          await until(() =>
            expect(errorOf('address')).toBe(
              'Espera a que se encuentre la dirección del punto corregido.',
            ),
          );
          httpTesting.expectNone(INCIDENTS_URL);

          reverse.flush(doorwayAt(reverse, 40));
          await settle();

          expect(input('#report-address').value).toBe('CALLE ALTA 40, Santander');
          expect(addressStatus()).toBe('Dirección del punto corregido: CALLE ALTA 40, Santander.');
          const body = await sent();
          expect(body.latitude).toBe(Number(reverse.request.params.get('lat')));
          expect(body.longitude).toBe(Number(reverse.request.params.get('lon')));
          expect(body.description).toBe(
            'Dirección: CALLE ALTA 40, Santander. Humo detrás de las casas',
          );
          // The field says the address found: it is not searched again.
          vi.advanceTimersByTime(ADDRESS_SEARCH_DELAY_MS);
          httpTesting.expectNone((request) => request.url === CANDIDATES_URL);
        });

        it('only takes the last of several corrections', async () => {
          const first = await correct(100, 100);

          clickMap(120, 110);
          TestBed.tick();

          expect(first.cancelled).toBe(true);
          const last = await nextRequest(REVERSE_URL);
          last.flush(doorwayAt(last, 42));
          await settle();
          expect(input('#report-address').value).toBe('CALLE ALTA 42, Santander');
        });

        it('says the address chosen is near when CartoCiudad does not answer', async () => {
          // About 90 m from the point of the street.
          const reverse = await correct(350, 280);

          reverse.flush(null, { status: 503, statusText: 'Unavailable' });
          await settle();

          expect(addressStatus()).toBe(
            'CartoCiudad no responde: en la descripción irá «Cerca de: CALLE ALTA, Santander».',
          );
          expect(input('#report-address').value).toBe('CALLE ALTA, Santander');
          expect((await sent()).description).toBe(
            'Cerca de: CALLE ALTA, Santander. Humo detrás de las casas',
          );
        });

        it('sends no address when there is none near the new point', async () => {
          // Most of a kilometre from the point of the street.
          const reverse = await correct(0, 0);

          reverse.flush(null, { status: 204, statusText: 'No Content' });
          await settle();

          expect(addressStatus()).toBe(
            'No hay ninguna dirección en ese punto ni ninguna cerca: el aviso irá sin dirección en la descripción.',
          );
          const body = await sent();
          expect(body.description).toBe('Humo detrás de las casas');
          expect(body).not.toHaveProperty('zoneCode');
        });

        it('leaves the field alone when the operator writes over it meanwhile', async () => {
          const reverse = await correct(100, 100);

          await typeIn('#report-address', 'otra calle');
          reverse.flush(doorwayAt(reverse, 40));
          // Not whenStable: the search of «otra calle» is waiting for the operator to stop.
          TestBed.tick();

          expect(input('#report-address').value).toBe('otra calle');
          // What it says is about the new search, not about the corrected point.
          expect(addressStatus()).toBe('Buscando direcciones…');
        });
      });

      it('only takes an address of the list', async () => {
        await open();
        await choose('Incendio forestal');
        await choose('IGP 2');
        await choose('Dirección');
        (await searchAddress('calle alta 99')).flush([PORTAL]);

        registerReport();

        await until(() => expect(document.activeElement).toBe(input('#report-address')));
        expect(errorOf('address')).toBe('Elige una dirección de la lista.');
        httpTesting.expectNone(INCIDENTS_URL);
      });

      it('proposes the map or the municipality when CartoCiudad does not answer', async () => {
        await open();
        await choose('Dirección');

        (await searchAddress('calle alta')).flush(null, { status: 503, statusText: 'Unavailable' });

        await until(() =>
          expect(text(page().querySelector('[role="alert"]')!)).toBe(ADDRESSES_UNAVAILABLE),
        );
        // CartoCiudad is not the core: the notice of the core stays hidden.
        expect(TestBed.inject(CoreAvailability).unavailable()).toBe(false);

        pick('Mapa');
        await mapShown();
        expect(canvas()).not.toBeNull();
      });

      it('says so when CartoCiudad does not give the point of the address', async () => {
        await open();
        await choose('Dirección');
        (await searchAddress('calle alta')).flush([STREET]);
        await chooseOption('CALLE ALTA, Santander');
        expect(addressStatus()).toBe('Buscando el punto de la dirección…');

        (await nextRequest(FIND_URL)).flush(null, { status: 500, statusText: 'Error' });

        await until(() =>
          expect(text(page().querySelector('[role="alert"]')!)).toBe(ADDRESSES_UNAVAILABLE),
        );
        expect(page().querySelector('.em-map__canvas')).toBeNull();
      });

      it('says so when CartoCiudad has no point for the address', async () => {
        await open();
        await choose('Dirección');
        (await searchAddress('calle alta')).flush([STREET]);
        await chooseOption('CALLE ALTA, Santander');

        (await nextRequest(FIND_URL)).flush({ ...STREET, lat: 40.4, lng: -3.7 });

        await until(() =>
          expect(addressStatus()).toBe(
            'CartoCiudad no tiene el punto de esa dirección en Cantabria. Elige otra o pon el punto en el mapa.',
          ),
        );
        expect(page().querySelector('.em-map__canvas')).toBeNull();
      });
    });

    describe('on the map', () => {
      it('puts the point where the operator clicks and sends it', async () => {
        await open();
        await choose('Incendio forestal');
        await choose('IGP 2');
        pick('Mapa');
        await mapShown();

        expect(canvas().getAttribute('aria-label')).toBe('Mapa para elegir el punto del aviso');
        expect(page().querySelectorAll('.em-marker')).toHaveLength(1);
        expect(pointText()).toBe('Todavía no has elegido ningún punto.');
        expect(text(page().querySelector('#map-help')!)).toContain(
          'Si lo prefieres, usa la dirección, el municipio o las coordenadas.',
        );

        clickMap(400, 300);
        await settle();
        expect(pointText()).toMatch(/^Punto elegido: Latitud 43,\d{4}, longitud -[34],\d{4}$/);

        registerReport();

        const body = (await nextRequest(INCIDENTS_URL)).request.body;
        expect(body.latitude).toBeCloseTo(43.125, 0);
        expect(body).not.toHaveProperty('zoneCode');
      });

      it('asks for the point and takes the operator to the map', async () => {
        await open();
        await choose('Incendio forestal');
        await choose('IGP 2');
        pick('Mapa');
        await mapShown();

        registerReport();

        await until(() => expect(document.activeElement).toBe(canvas()));
        expect(errorOf('map-point')).toBe('Pulsa en el mapa para poner el punto del aviso.');
        httpTesting.expectNone(INCIDENTS_URL);
      });

      it('does not take a point outside Cantabria', async () => {
        await open();
        pick('Mapa');
        await mapShown();

        // The corner of the map is out at sea, north of the rectangle of the core.
        clickMap(0, 0);
        await settle();

        expect(text(page().querySelector('.outside')!)).toBe(
          'Ese punto está fuera de Cantabria: elige uno dentro.',
        );
        expect(pointText()).toBe('Todavía no has elegido ningún punto.');
      });

      it('starts on the coordinates of another option', async () => {
        await open();
        await choose('Coordenadas');
        await write('#report-latitude', '43,2259');
        await write('#report-longitude', '-4,2911');

        pick('Mapa');
        await mapShown();

        expect(pointText()).toBe('Punto elegido: Latitud 43,2259, longitud -4,2911');
        expect(page().querySelector('.em-map__point')).not.toBeNull();
      });

      it('starts on the address chosen, the option the operator comes from', async () => {
        await open();
        await choose('Coordenadas');
        await write('#report-latitude', '43,2259');
        await write('#report-longitude', '-4,2911');
        await chooseStreet();

        pick('Mapa');
        await mapShown();

        expect(pointText()).toBe('Punto elegido: Latitud 43,4590, longitud -3,8187');
      });

      it('starts on the whole region when no option has a valid point', async () => {
        await open();
        await choose('Coordenadas');
        await write('#report-latitude', '40,1');

        pick('Mapa');
        await mapShown();

        expect(pointText()).toBe('Todavía no has elegido ningún punto.');
        expect(page().querySelector('.em-map__point')).toBeNull();
      });
    });
    describe('municipality of the point', () => {
      const pointZone = () => input('#report-point-zone');

      /** The nearest doorway, at the given metres north of the point asked. */
      function doorwayNear(request: TestRequest, muni: string, meters = 0) {
        return {
          type: 'portal',
          tip_via: 'BARRIO',
          address: 'LA IGLESIA',
          portalNumber: 3,
          muni,
          poblacion: muni,
          lat: Number(request.request.params.get('lat')) + meters / 111_195,
          lng: Number(request.request.params.get('lon')),
        };
      }

      async function structureFire() {
        await open();
        await choose('Incendio estructural');
        await choose('Nivel 1');
      }

      /** A click on the map and the wait before asking CartoCiudad for its doorway. */
      async function clickAndAsk(clientX: number, clientY: number) {
        clickMap(clientX, clientY);
        TestBed.tick();
        vi.advanceTimersByTime(ADDRESS_SEARCH_DELAY_MS);
        return nextRequest(REVERSE_URL);
      }

      async function sent() {
        registerReport();
        return (await nextRequest(INCIDENTS_URL)).request.body;
      }

      async function structureFireOnMap() {
        await structureFire();
        pick('Mapa');
        await mapShown();
        return clickAndAsk(400, 300);
      }

      it('proposes the municipality of a doorway at the point, and sends it with the point', async () => {
        const reverse = await structureFireOnMap();
        // Empty while the doorway is asked: a report sent now goes with the point alone.
        expect(pointZone().value).toBe('');

        reverse.flush(doorwayNear(reverse, 'CABUERNIGA', 60));
        await settle();

        // As the list of the core writes it, whatever CartoCiudad's spelling.
        expect(pointZone().value).toBe('Cabuérniga');
        const body = await sent();
        expect(body.zoneCode).toBe('39014');
        expect(body.latitude).toBe(Number(reverse.request.params.get('lat')));
        expect(body.longitude).toBe(Number(reverse.request.params.get('lon')));
      });

      it('proposes nothing when the doorway is farther than 100 m, and sends only the point', async () => {
        const reverse = await structureFireOnMap();

        reverse.flush(doorwayNear(reverse, 'Cabuérniga', 150));
        await settle();

        expect(pointZone().value).toBe('');
        const body = await sent();
        expect(body).not.toHaveProperty('zoneCode');
        expect(body.latitude).toBeCloseTo(43.125, 0);
      });

      it('proposes nothing when CartoCiudad does not answer or has no doorway', async () => {
        const failed = await structureFireOnMap();
        failed.flush(null, { status: 503, statusText: 'Unavailable' });
        await settle();
        expect(pointZone().value).toBe('');

        const none = await clickAndAsk(420, 310);
        none.flush(null, { status: 204, statusText: 'No Content' });
        await settle();
        expect(pointZone().value).toBe('');
      });

      it('proposes nothing when the municipality of the doorway is not one of the list', async () => {
        const reverse = await structureFireOnMap();

        reverse.flush(doorwayNear(reverse, 'Mazcuerras'));
        await settle();

        expect(pointZone().value).toBe('');
        expect((await sent()).zoneCode).toBeUndefined();
      });

      it('asks nothing for a forest fire, whose nearest doorway can be in the next municipality', async () => {
        await open();
        await choose('Incendio forestal');
        await choose('IGP 2');
        pick('Mapa');
        await mapShown();
        clickMap(400, 300);
        TestBed.tick();
        vi.advanceTimersByTime(ADDRESS_SEARCH_DELAY_MS);

        httpTesting.expectNone((request) => request.url === REVERSE_URL);
        expect(pointZone().value).toBe('');
      });

      it('takes back its proposal when the type becomes a forest fire', async () => {
        const reverse = await structureFireOnMap();
        reverse.flush(doorwayNear(reverse, 'Cabuérniga'));
        await settle();

        await choose('Incendio forestal');

        expect(pointZone().value).toBe('');
      });

      it('proposes again when the point moves, while the municipality is its proposal', async () => {
        const first = await structureFireOnMap();
        first.flush(doorwayNear(first, 'Cabuérniga'));
        await settle();

        const second = await clickAndAsk(100, 100);
        // The previous one no longer counts while the new point is asked.
        expect(pointZone().value).toBe('');
        second.flush(doorwayNear(second, 'Camaleño'));
        await settle();

        expect(pointZone().value).toBe('Camaleño');
      });

      it('sends the municipality the operator writes, and keeps it when the point moves', async () => {
        const reverse = await structureFireOnMap();
        reverse.flush(doorwayNear(reverse, 'Cabuérniga'));
        await settle();

        await typeIn('#report-point-zone', 'San Vicente de la Barquera');
        clickMap(100, 100);
        TestBed.tick();
        vi.advanceTimersByTime(ADDRESS_SEARCH_DELAY_MS);

        httpTesting.expectNone((request) => request.url === REVERSE_URL);
        expect(pointZone().value).toBe('San Vicente de la Barquera');
        expect((await sent()).zoneCode).toBe('39080');
      });

      it('takes a municipality of the list for a forest fire too, and only one of the list', async () => {
        await open();
        await fillByCoordinates();

        await typeIn('#report-point-zone', 'cabu');
        await until(() => expect(options().map((option) => text(option))).toEqual(['Cabuérniga']));
        options()[0].click();
        TestBed.tick();
        expect(pointZone().value).toBe('Cabuérniga');
        const body = await sent();
        expect(body).toMatchObject({ zoneCode: '39014', latitude: 43.2259, longitude: -4.2911 });
      });

      it('says when the municipality written is not one of the list', async () => {
        await open();
        await fillByCoordinates();
        await write('#report-point-zone', 'Potes');

        registerReport();

        await until(() => expect(errorOf('point-zone')).toBe('Elige un municipio de la lista.'));
        expect(pointZone().getAttribute('aria-invalid')).toBe('true');
        expect(pointZone().getAttribute('aria-describedby')).toBe('point-zone-error');
        httpTesting.expectNone(INCIDENTS_URL);
      });

      it('proposes the municipality by coordinates, once both are written', async () => {
        await structureFire();
        await choose('Coordenadas');
        await typeIn('#report-latitude', '43,2259');
        await typeIn('#report-longitude', '-4,2911');
        vi.advanceTimersByTime(ADDRESS_SEARCH_DELAY_MS);

        const reverse = await nextRequest(REVERSE_URL);
        expect(reverse.request.params.get('lat')).toBe('43.2259');
        reverse.flush(doorwayNear(reverse, 'Cabuérniga', 20));
        await settle();

        expect(pointZone().value).toBe('Cabuérniga');
      });

      it('takes the municipality of a doorway chosen by address, without asking for it', async () => {
        await structureFire();
        await choose('Dirección');
        (await searchAddress('calle alta 10')).flush([STREET, PORTAL]);
        await chooseOption('CALLE ALTA 10, Santander');
        await mapShown();

        httpTesting.expectNone((request) => request.url === REVERSE_URL);
        expect(pointZone().value).toBe('Santander');
        expect(await sent()).toMatchObject({
          zoneCode: '39075',
          latitude: PORTAL.lat,
          longitude: PORTAL.lng,
        });
      });

      it('proposes nothing for a street, and the doorway found when its point is corrected', async () => {
        await structureFire();
        await chooseStreet();
        expect(pointZone().value).toBe('');

        clickMap(100, 100);
        TestBed.tick();
        const reverse = await nextRequest(REVERSE_URL);
        reverse.flush(doorwayNear(reverse, 'Santander'));
        await settle();

        expect(input('#report-address').value).toBe('BARRIO LA IGLESIA 3, Santander');
        expect(pointZone().value).toBe('Santander');
      });
    });
  });

  describe('cancelling', () => {
    it('goes back to the previous screen without sending anything', async () => {
      await open();
      const location = TestBed.inject(Location);
      vi.spyOn(location, 'getState').mockReturnValue({ navigationId: 3 });
      const back = vi.spyOn(location, 'back').mockImplementation(() => undefined);

      button('Cancelar')!.click();

      expect(back).toHaveBeenCalled();
      httpTesting.expectNone(INCIDENTS_URL);
    });

    it('goes to Situación when the form was opened directly', async () => {
      await open();

      button('Cancelar')!.click();

      await until(() => expect(url()).toBe('/situacion'));
    });
  });
});

/** The text of a node as read aloud: separate elements give separate words. */
function visibleText(root: Node): string {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const parts: string[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    parts.push(node.textContent ?? '');
  }
  return parts
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/ ([.,:)])/g, '$1')
    .replace(/\( /g, '(');
}
