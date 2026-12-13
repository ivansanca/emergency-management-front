import { Location } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { provideRouter, Router } from '@angular/router';
import { apiErrorInterceptor } from '../../../core/api/api-error-interceptor';
import { CoreAvailability } from '../../../core/api/core-availability';
import { resetUnknownCodeWarnings } from '../../../core/catalog/unknown-code';
import { NewIncidentPage } from './new-incident-page';
import {
  INCIDENT_TYPES,
  NEARBY_INCIDENT,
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
  const status = () => text(page().querySelector('[role="status"]')!);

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

    it('closes when the operator opens the incident', async () => {
      const opened = await openNearbyDialog();

      opened.querySelector<HTMLAnchorElement>('.view')!.click();

      await until(() => expect(url()).toBe('/incidentes/INC-7'));
      await until(() => expect(dialog()).toBeNull());
    });
  });

  describe('choosing the point on the map', () => {
    const OPEN_INCIDENTS_URL = '/api/incidents?status=ACTIVE&page=0&size=100';
    const canvas = () => dialog()!.querySelector<HTMLElement>('.em-map__canvas')!;
    const chosen = () => text(dialog()!.querySelector('.status')!);

    beforeEach(() => {
      // jsdom does not lay out: the map takes the size of a screen.
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
      vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
    });

    /** Opens the map from the form, with the open incidents on it. */
    async function openMap() {
      button('Elegir en el mapa')!.click();
      // Not whenStable: the dialog waits for its incidents.
      TestBed.tick();
      httpTesting
        .expectOne(OPEN_INCIDENTS_URL)
        .flush({ items: [{ ...NEARBY_INCIDENT_SUMMARY }], page: 0, totalPages: 1 });
      httpTesting.expectOne('/api/zones').flush(ZONES);
      await settle();
      return dialog()!;
    }

    function clickMap(clientX: number, clientY: number) {
      canvas().dispatchEvent(new MouseEvent('click', { bubbles: true, clientX, clientY }));
    }

    it('is offered only with the option of coordinates', async () => {
      await open();
      expect(button('Elegir en el mapa')).toBeUndefined();

      await choose('Coordenadas');

      expect(button('Elegir en el mapa')).toBeDefined();
    });

    it('shows the open incidents and fills the coordinates with the point chosen', async () => {
      await open();
      await choose('Coordenadas');

      const opened = await openMap();
      expect(text(opened.querySelector('h2')!)).toBe('Elegir el punto en el mapa');
      expect(canvas().getAttribute('aria-label')).toBe('Mapa para elegir el punto del aviso');
      expect(opened.querySelectorAll('.em-marker')).toHaveLength(1);
      expect(chosen()).toBe('Todavía no has elegido ningún punto.');
      expect(button('Usar este punto', opened)!.disabled).toBe(true);

      clickMap(400, 300);
      await settle();

      expect(chosen()).toMatch(/^Punto elegido: Latitud 43,\d{4}, longitud -[34],\d{4}$/);
      button('Usar este punto', opened)!.click();
      await until(() => expect(dialog()).toBeNull());

      expect(input('#report-latitude').value).toMatch(/^43,\d{4}$/);
      expect(input('#report-longitude').value).toMatch(/^-[34],\d{4}$/);
      expect(errorOf('latitude')).toBeUndefined();
    });

    it('does not take a point outside Cantabria', async () => {
      await open();
      await choose('Coordenadas');
      const opened = await openMap();

      // The corner of the map is out at sea, north of the rectangle of the core.
      clickMap(0, 0);
      await settle();

      expect(chosen()).toBe('Ese punto está fuera de Cantabria: elige uno dentro.');
      expect(button('Usar este punto', opened)!.disabled).toBe(true);
    });

    it('starts on the coordinates of the form and keeps them when cancelled', async () => {
      await open();
      await choose('Coordenadas');
      await write('#report-latitude', '43,2259');
      await write('#report-longitude', '-4,2911');

      const opened = await openMap();

      expect(chosen()).toBe('Punto elegido: Latitud 43,2259, longitud -4,2911');
      expect(opened.querySelector('.em-map__point')).not.toBeNull();

      button('Cancelar', opened)!.click();
      await until(() => expect(dialog()).toBeNull());
      expect(input('#report-latitude').value).toBe('43,2259');
    });

    it('starts on the whole region when the coordinates of the form are not valid', async () => {
      await open();
      await choose('Coordenadas');
      await write('#report-latitude', '40,1');

      await openMap();

      expect(chosen()).toBe('Todavía no has elegido ningún punto.');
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
