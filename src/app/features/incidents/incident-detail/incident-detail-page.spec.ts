import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { provideRouter } from '@angular/router';
import { apiErrorInterceptor } from '../../../core/api/api-error-interceptor';
import type { DecisionResponse, IncidentDetail } from '../../../core/api/generated/api';
import { resetUnknownCodeWarnings } from '../../../core/catalog/unknown-code';
import { DETAIL_REFRESH_MS, IncidentDetailPage } from './incident-detail-page';
import {
  ASSIGNED_RESOURCES,
  closedDetail,
  detail,
  INCIDENT_ID,
  INCIDENT_TYPES,
  recommendation,
  recommendationWithSurplus,
  RESOURCE_TYPES,
} from './testing/incident-detail-fixtures';

const DETAIL_URL = `/api/incidents/${INCIDENT_ID}`;
const RECOMMENDATION_URL = `${DETAIL_URL}/recommendations`;
const RESOURCES_URL = '/api/resources?available=false';

describe('IncidentDetailPage', () => {
  let fixture: ComponentFixture<IncidentDetailPage>;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    resetUnknownCodeWarnings();
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    vi.setSystemTime(Date.parse('2026-11-27T14:00:00Z'));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    httpTesting.verify();
  });

  const page = () => fixture.nativeElement as HTMLElement;
  const text = (root: Node = page()) => visibleText(root);
  const all = (selector: string, root: ParentNode = page()) =>
    Array.from(root.querySelectorAll<HTMLElement>(selector));
  const button = (label: string, root: ParentNode = page()) =>
    Array.from(root.querySelectorAll('button')).find((candidate) =>
      squash(candidate.textContent).startsWith(label),
    );
  const dialog = () => document.querySelector<HTMLElement>('mat-dialog-container');
  const settle = () => fixture.whenStable();

  /** The dialog hands its result over once it has closed, a moment later. */
  const noticeSays = (notice: string) =>
    vi.waitFor(() => {
      TestBed.tick();
      expect(text(page().querySelector('.notice')!)).toBe(notice);
    });

  /** Opens the page and answers the catalogs; the incident requests are left to the test. */
  async function open(id = INCIDENT_ID) {
    fixture = TestBed.createComponent(IncidentDetailPage);
    fixture.componentRef.setInput('id', id);
    TestBed.tick();
    httpTesting.expectOne('/api/incident-types').flush(INCIDENT_TYPES);
    httpTesting.expectOne('/api/resource-types').flush(RESOURCE_TYPES);
  }

  /**
   * Answers the reads of the incident, as on opening the page or after a
   * reload. The recommendation and the assigned resources are only asked for
   * while the incident is not known to be closed.
   */
  async function answer(
    incident: IncidentDetail | TestAnswer = detail(),
    decision: DecisionResponse | TestAnswer = recommendation(),
  ) {
    TestBed.tick();
    respond(httpTesting.expectOne(DETAIL_URL), incident);
    httpTesting.match(RECOMMENDATION_URL).forEach((request) => respond(request, decision));
    httpTesting.match(RESOURCES_URL).forEach((request) => request.flush(ASSIGNED_RESOURCES));
    await settle();
  }

  async function openWith(
    incident: IncidentDetail | TestAnswer = detail(),
    decision: DecisionResponse | TestAnswer = recommendation(),
  ) {
    await open();
    await answer(incident, decision);
  }

  const needs = () => all('.need');
  const need = (name: string) => needs().find((card) => text(card.querySelector('h3')!) === name)!;

  describe('header', () => {
    it('says what, where and how severe, with the description of the level', async () => {
      await openWith();

      expect(text(page().querySelector('h1')!)).toBe('Incendio forestal en Cabuérniga');
      expect(text()).toContain('Columna de humo visible desde Renedo');
      const plate = page().querySelector<HTMLElement>('em-severity-plate .plate')!;
      expect(text(plate)).toBe('IGP 2');
      expect(plate.dataset['tone']).toBe('orange');
      expect(text(page().querySelector('em-severity-plate')!)).toContain(
        'Amenaza seria a núcleos de población.',
      );
    });

    it('gives the status, source, detections, hours and id', async () => {
      await openWith();

      const facts = Object.fromEntries(
        all('.facts > div').map((fact) => [
          text(fact.querySelector('dt')!),
          text(fact.querySelector('dd')!),
        ]),
      );
      expect(facts).toEqual({
        Estado: 'Activo',
        Origen: 'Satélite (NASA FIRMS)',
        Detecciones: '2',
        Ocurrió: 'vie 27 nov, 14:40',
        Registrado: 'vie 27 nov, 14:42',
        'Última detección': 'vie 27 nov, 14:55 (hace 5 min)',
        Identificador: INCIDENT_ID,
      });
    });

    it('gives the type alone when the municipality is unknown', async () => {
      await openWith(detail({ zoneName: undefined }));

      expect(text(page().querySelector('h1')!)).toBe('Incendio forestal');
    });
  });

  describe('recommendation', () => {
    it('says the rule applied by its name, without the codes of the core', async () => {
      await openWith();

      expect(text(page().querySelector('.rule')!)).toBe(
        'Regla aplicada: Incendio forestal - IGP 2',
      );
      expect(text()).not.toMatch(/[A-Z]+_[A-Z]+/);
    });

    it('names each need from its resource types', async () => {
      await openWith();

      expect(needs().map((card) => text(card.querySelector('h3')!))).toEqual([
        'Medio aéreo',
        'Vehículo de mando',
        'Autobomba forestal o rural',
      ]);
    });

    it('marks a need with everything assigned as covered', async () => {
      await openWith();

      const command = need('Vehículo de mando');
      expect(text(command.querySelector('.count')!)).toBe('1 de 1 asignado Cubierta');
      expect(all('.segment.filled', command)).toHaveLength(1);
      expect(command.querySelector('.shortfall')).toBeNull();
      expect(command.querySelector('.candidate')).toBeNull();
    });

    it('warns when there are fewer resources to send than missing', async () => {
      await openWith();

      const engines = need('Autobomba forestal o rural');
      expect(text(engines.querySelector('.count')!)).toBe('1 de 4 asignados');
      expect(
        all('.segment', engines).map((segment) => segment.classList.contains('filled')),
      ).toEqual([true, false, false, false]);
      expect(text(engines.querySelector('.shortfall')!)).toBe(
        'Faltan 2: no hay más recursos libres que lleguen a tiempo',
      );
    });

    it('shows each resource by its arrival time, from its station to the incident', async () => {
      await openWith();

      const candidate = need('Autobomba forestal o rural').querySelector('.candidate')!;
      expect(text(candidate.querySelector('.eta-value')!)).toBe('28,5 min');
      expect(text(candidate.querySelector('.name')!)).toBe(
        'BRP-22 Autobomba de segunda salida - Parque nº 2 Valdáliga',
      );
      expect(text(candidate.querySelector('.meta')!)).toBe(
        'Autobomba rural · Parque: Valdáliga · 24,5 km',
      );
      expect(text(candidate.querySelector('.route')!)).toBe(
        'Ruta: Valdáliga › Cabezón de la Sal › Ruente › Cabuérniga',
      );
      expect(text()).not.toContain('Ruta: Cabuérniga →');
    });

    it('shows an aerial resource without road route nor time', async () => {
      await openWith();

      const helicopter = need('Medio aéreo').querySelector('.candidate')!;
      expect(text(helicopter.querySelector('.eta')!)).toBe('Aéreo');
      expect(text(helicopter.querySelector('.route')!)).toBe('Medio aéreo: sin ruta por carretera');
      expect(text(helicopter)).not.toContain('Se moviliza');
    });

    it('says why nothing is recommended when no rule applies', async () => {
      await openWith(detail(), { ...recommendation(), needs: [] });

      expect(text(page().querySelector('.empty')!)).toContain('ninguna regla activa cubre');
    });

    it('says that it could not get the recommendation', async () => {
      await openWith(detail(), failure(500));

      expect(text()).toContain('No se ha podido obtener la recomendación.');
    });
  });

  describe('assigning a resource', () => {
    const assignButton = () => button('Asignar BRP-22')!;

    it('disables the button while it is sent, then reloads the incident', async () => {
      await openWith();

      assignButton().click();
      // The request is still open: the page is drawn without waiting for it.
      fixture.detectChanges();
      expect(assignButton()).toBeUndefined();
      expect(button('Asignando… BRP-22')?.disabled).toBe(true);

      const request = httpTesting.expectOne(`${DETAIL_URL}/assignments`);
      expect(request.request.body).toEqual({ resourceId: 'BRP-22' });
      request.flush(
        { incidentId: INCIDENT_ID, resourceId: 'BRP-22' },
        { status: 201, statusText: 'Created' },
      );
      // The reloads are open now: the page is drawn without waiting for them.
      TestBed.tick();
      expect(button('Asignado BRP-22')?.disabled).toBe(true);

      const reloaded = recommendation();
      reloaded.needs![2] = { ...reloaded.needs![2], assigned: 2, recommendations: [] };
      await answer(detail(), reloaded);

      expect(text(need('Autobomba forestal o rural').querySelector('.count')!)).toBe(
        '2 de 4 asignados',
      );
    });

    it('explains a busy resource in its row and reloads', async () => {
      await openWith();

      assignButton().click();
      httpTesting
        .expectOne(`${DETAIL_URL}/assignments`)
        .flush(
          { status: 409, detail: 'El recurso BRP-22 no está disponible' },
          { status: 409, statusText: 'Conflict' },
        );
      TestBed.tick();

      const row = need('Autobomba forestal o rural').querySelector('.candidate')!;
      expect(text(row.querySelector('[role="alert"]')!)).toBe(
        'El recurso BRP-22 no está disponible',
      );
      expect(assignButton().disabled).toBe(false);

      // Reloaded, the busy resource is no longer proposed: its message stays with the need.
      const reloaded = recommendation();
      reloaded.needs![2] = { ...reloaded.needs![2], recommendations: [] };
      await answer(detail(), reloaded);

      expect(text(need('Autobomba forestal o rural').querySelector('[role="alert"]')!)).toBe(
        'BRP-22: El recurso BRP-22 no está disponible',
      );
    });

    it('gives a generic message when the core says nothing', async () => {
      await openWith();

      assignButton().click();
      httpTesting.expectOne(`${DETAIL_URL}/assignments`).error(new ProgressEvent('error'));
      await answer();

      expect(text(need('Autobomba forestal o rural').querySelector('[role="alert"]')!)).toBe(
        'El núcleo no está disponible.',
      );
    });
  });

  describe('resources left over', () => {
    const surplus = () => page().querySelector<HTMLElement>('.surplus');

    it('shows nothing when nothing is left over', async () => {
      await openWith();

      expect(surplus()).toBeNull();
    });

    it('says how many are left over, each by type and name, with a button to release it', async () => {
      await openWith(detail(), recommendationWithSurplus());

      expect(text(surplus()!.querySelector('h3')!)).toBe('Sobran 2 recursos');
      expect(all('.surplus-item').map((item) => text(item))).toEqual([
        'BRP-21 Autobomba de primera salida - Parque nº 2 Valdáliga Autobomba rural · Asignado desde vie 27 nov, 14:50 Liberar BRP-21',
        'OLD-7 Tipo desconocido Liberar OLD-7',
      ]);
      expect(text(surplus()!)).not.toMatch(/[A-Z]+_[A-Z]+/);
    });

    it('says it in singular for one resource', async () => {
      const decision = recommendationWithSurplus();
      decision.surplus = decision.surplus!.slice(0, 1);
      await openWith(detail(), decision);

      expect(text(surplus()!.querySelector('h3')!)).toBe('Sobra 1 recurso');
    });
  });

  describe('releasing a resource', () => {
    const RELEASE_URL = `${DETAIL_URL}/assignments/BRP-21/release`;
    const ENGINE = 'Autobomba de primera salida - Parque nº 2 Valdáliga';

    type ReleaseFrom = '.surplus' | 'em-incident-sidebar';

    async function clickRelease(from: ReleaseFrom) {
      button('Liberar BRP-21', page().querySelector(from)!)!.click();
      await settle();
      return dialog()!;
    }

    async function openDialog(from: ReleaseFrom) {
      await openWith(detail(), recommendationWithSurplus());
      return clickRelease(from);
    }

    async function confirm(opened: HTMLElement) {
      button('Liberar', opened)!.click();
      fixture.detectChanges();
      return httpTesting.expectOne(RELEASE_URL);
    }

    /** Detail with the engine released, as the core gives it afterwards. */
    function releasedDetail(): IncidentDetail {
      const released = detail();
      released.assignments![0] = {
        ...released.assignments![0],
        releasedAt: '2026-11-27T14:00:00Z',
      };
      return released;
    }

    it.each<ReleaseFrom>(['.surplus', 'em-incident-sidebar'])(
      'asks first from %s, with the type and the resource',
      async (from) => {
        const opened = await openDialog(from);

        expect(text(opened.querySelector('h2')!)).toBe('Liberar recurso');
        expect(text(opened.querySelector('.resource')!)).toBe(
          `Tipo Autobomba rural Recurso BRP-21 ${ENGINE}`,
        );

        button('Cancelar', opened)!.click();
        await settle();
        expect(dialog()).toBeNull();
        expect(text(page().querySelector('.notice')!)).toBe('');
      },
    );

    it('releases it and shows the recommendation of the answer, with a replacement', async () => {
      const opened = await openDialog('.surplus');

      const request = await confirm(opened);
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toBeNull();
      expect(button('Liberando…', opened)?.disabled).toBe(true);

      const after = recommendation();
      after.needs![2] = { ...after.needs![2], assigned: 0 };
      request.flush({
        incidentId: INCIDENT_ID,
        resourceId: 'BRP-21',
        resourceName: ENGINE,
        resourceType: 'RURAL_ENGINE',
        assignedAt: '2026-11-27T13:50:00Z',
        releasedAt: '2026-11-27T14:00:00Z',
        recommendation: { ...after, surplus: [] },
      });
      await noticeSays(`Recurso liberado: ${ENGINE}.`);

      // The recommendation comes in the answer: it is not asked for again.
      httpTesting.expectNone(RECOMMENDATION_URL);
      await answer(releasedDetail());
      expect(dialog()).toBeNull();
      expect(page().querySelector('.surplus')).toBeNull();
      expect(text(need('Autobomba forestal o rural').querySelector('.count')!)).toBe(
        '0 de 4 asignados',
      );
      expect(text(page().querySelector('em-incident-sidebar section')!)).toContain(
        'Ningún recurso asignado.',
      );
    });

    it('names a resource without name nor type by its id', async () => {
      await openWith(detail(), recommendationWithSurplus());
      button('Liberar OLD-7', page().querySelector('.surplus')!)!.click();
      await settle();

      expect(text(dialog()!.querySelector('.resource')!)).toBe(
        'Tipo Tipo desconocido Recurso OLD-7',
      );
      button('Liberar', dialog()!)!.click();
      httpTesting
        .expectOne(`${DETAIL_URL}/assignments/OLD-7/release`)
        .flush({ resourceId: 'OLD-7', recommendation: recommendation() });
      await noticeSays('Recurso liberado: OLD-7.');
      await answer();
    });

    it('asks for the recommendation again if the answer has none', async () => {
      const request = await confirm(await openDialog('em-incident-sidebar'));

      request.flush({ incidentId: INCIDENT_ID, resourceId: 'BRP-21' });
      await noticeSays(`Recurso liberado: ${ENGINE}.`);

      await answer(releasedDetail());
      expect(page().querySelector('.surplus')).toBeNull();
    });

    it.each([
      [409, 'El recurso BRP-21 no está asignado al incidente INC-1'],
      [404, 'No existe el recurso BRP-21'],
    ])('closes on a %i, says why and reloads everything', async (status, reason) => {
      const request = await confirm(await openDialog('.surplus'));

      request.flush({ status, detail: reason }, { status, statusText: 'Error' });
      await vi.waitFor(() => {
        TestBed.tick();
        expect(text(page().querySelector('.failure')!)).toBe(reason);
      });
      expect(page().querySelector('.failure')!.getAttribute('role')).toBe('alert');
      expect(dialog()).toBeNull();

      const reloads = [DETAIL_URL, RECOMMENDATION_URL, RESOURCES_URL].map((url) =>
        httpTesting.expectOne(url),
      );
      reloads[0].flush(releasedDetail());
      reloads[1].flush(recommendation());
      reloads[2].flush(ASSIGNED_RESOURCES);
      await settle();
      expect(page().querySelector('.surplus')).toBeNull();
    });

    it('clears the reason of a refusal once an action works', async () => {
      const request = await confirm(await openDialog('.surplus'));
      request.flush(
        { status: 409, detail: 'El incidente INC-1 está cerrado' },
        { status: 409, statusText: 'Conflict' },
      );
      await vi.waitFor(() => {
        TestBed.tick();
        expect(text(page().querySelector('.failure')!)).not.toBe('');
      });
      await answer(detail(), recommendationWithSurplus());

      const retried = await confirm(await clickRelease('.surplus'));
      retried.flush({ resourceId: 'BRP-21', recommendation: recommendation() });
      await noticeSays(`Recurso liberado: ${ENGINE}.`);
      expect(text(page().querySelector('.failure')!)).toBe('');
      await answer(releasedDetail());
    });

    it('keeps the dialog open to try again when the core is not available', async () => {
      const request = await confirm(await openDialog('.surplus'));

      request.flush({ status: 503 }, { status: 503, statusText: 'Service Unavailable' });
      await settle();

      expect(text(dialog()!.querySelector('[role="alert"]')!)).toBe(
        'El núcleo no está disponible.',
      );
      expect(button('Liberar', dialog()!)?.disabled).toBe(false);
      button('Cancelar', dialog()!)!.click();
      await settle();
      expect(dialog()).toBeNull();
    });

    it('offers no release on a closed incident', async () => {
      const closed = closedDetail();
      closed.assignments![0] = { ...closed.assignments![0], releasedAt: undefined };
      await openWith(closed);

      expect(all('.assigned li')).toHaveLength(1);
      expect(button('Liberar')).toBeUndefined();
    });
  });

  describe('changing the severity', () => {
    async function openDialog() {
      await openWith();
      button('Cambiar gravedad')!.click();
      await settle();
      return dialog()!;
    }

    const radios = () =>
      Array.from(dialog()!.querySelectorAll<HTMLInputElement>('input[type="radio"]'));

    it('offers the levels of the type with their descriptions', async () => {
      const opened = await openDialog();

      expect(text(opened.querySelector('h2')!)).toBe('Cambiar gravedad');
      expect(opened.getAttribute('aria-labelledby')).toBeTruthy();
      expect(all('.level', opened).map((level) => text(level))).toEqual([
        'IGP 0 Sin amenaza para personas.',
        'IGP 1 Amenaza a bienes aislados.',
        'IGP 2 (actual) Amenaza seria a núcleos de población.',
        'IGP 3 Daños a personas.',
      ]);
      expect(radios().find((radio) => radio.checked)?.value).toBe('2');
      expect(button('Cambiar gravedad', opened)?.disabled).toBe(true);

      button('Cancelar', opened)!.click();
      await settle();
    });

    it('sends the new level, closes and reloads', async () => {
      const opened = await openDialog();

      radios()[3].click();
      await settle();
      button('Cambiar gravedad', opened)!.click();
      fixture.detectChanges();
      expect(button('Cambiando…', opened)?.disabled).toBe(true);

      const request = httpTesting.expectOne(`${DETAIL_URL}/severity`);
      expect(request.request.method).toBe('PATCH');
      expect(request.request.body).toEqual({ severity: 3 });
      request.flush({ incident: { severity: 3 }, previousSeverity: 2, changed: true });
      await noticeSays('Gravedad cambiada a IGP 3.');
      await answer(detail({ severity: 3 }));
      expect(dialog()).toBeNull();
      expect(text(page().querySelector('em-severity-plate .plate')!)).toBe('IGP 3');
    });

    it('keeps the dialog open with the error of the core', async () => {
      const opened = await openDialog();

      radios()[0].click();
      await settle();
      button('Cambiar gravedad', opened)!.click();
      httpTesting
        .expectOne(`${DETAIL_URL}/severity`)
        .flush(
          { status: 400, detail: 'No hay regla activa para IGP 0' },
          { status: 400, statusText: 'Bad Request' },
        );
      await settle();

      expect(text(dialog()!.querySelector('[role="alert"]')!)).toBe(
        'No hay regla activa para IGP 0',
      );
      expect(button('Cambiar gravedad', dialog()!)?.disabled).toBe(false);

      button('Cancelar', dialog()!)!.click();
      await settle();
      expect(dialog()).toBeNull();
    });
  });

  describe('closing the incident', () => {
    async function openDialog() {
      await openWith();
      button('Cerrar incidente')!.click();
      await settle();
      return dialog()!;
    }

    it('asks first, saying which resources it releases', async () => {
      const opened = await openDialog();

      expect(text(opened.querySelector('h2')!)).toBe('Cerrar incidente');
      expect(text(opened)).toContain('¿Cerrar «Incendio forestal en Cabuérniga»?');
      expect(text(opened)).toContain('Se liberará el recurso que tiene asignado.');

      button('Cancelar', opened)!.click();
      await settle();
      expect(dialog()).toBeNull();
    });

    it.each([
      [0, 'No tiene recursos asignados.'],
      [3, 'Se liberarán los 3 recursos que tiene asignados.'],
    ])('says how it ends with %i resources assigned', async (count, sentence) => {
      const incident = detail();
      incident.assignments = Array.from({ length: count }, (_, index) => ({
        resourceId: `R-${index}`,
        resourceName: `Recurso ${index}`,
        assignedAt: '2026-11-27T13:50:00Z',
      }));
      await openWith(incident);
      button('Cerrar incidente')!.click();
      await settle();

      expect(text(dialog()!)).toContain(sentence);
      button('Cancelar', dialog()!)!.click();
      await settle();
    });

    it('closes it, says how many resources were released and hides the actions', async () => {
      const opened = await openDialog();

      button('Cerrar incidente', opened)!.click();
      const request = httpTesting.expectOne(`${DETAIL_URL}/close`);
      expect(request.request.method).toBe('POST');
      request.flush({ incidentId: INCIDENT_ID, status: 'CLOSED', releasedResources: 1 });
      await noticeSays('Incidente cerrado. Se ha liberado 1 recurso.');
      await answer(closedDetail());
      expect(dialog()).toBeNull();
      expect(button('Cerrar incidente')).toBeUndefined();
    });

    it('keeps the dialog open with the error of the core', async () => {
      const opened = await openDialog();

      button('Cerrar incidente', opened)!.click();
      httpTesting
        .expectOne(`${DETAIL_URL}/close`)
        .flush(
          { status: 409, detail: 'El incidente INC-1 ya está cerrado' },
          { status: 409, statusText: 'Conflict' },
        );
      await settle();

      expect(text(dialog()!.querySelector('[role="alert"]')!)).toBe(
        'El incidente INC-1 ya está cerrado',
      );
      button('Cancelar', dialog()!)!.click();
      await settle();
    });
  });

  describe('closed incident', () => {
    it('has no actions nor recommendation, and says when it was closed', async () => {
      // Asked for before the detail says it is closed, the recommendation is not shown.
      await openWith(closedDetail());

      vi.advanceTimersByTime(DETAIL_REFRESH_MS);
      TestBed.tick();
      httpTesting.expectNone(RECOMMENDATION_URL);
      httpTesting.expectNone(RESOURCES_URL);
      await answer(closedDetail());

      expect(button('Cambiar gravedad')).toBeUndefined();
      expect(button('Cerrar incidente')).toBeUndefined();
      expect(button('Asignar')).toBeUndefined();
      expect(text()).toContain('El incidente está cerrado: ya no se recomiendan recursos.');
      expect(text()).toContain('Cerrado vie 27 nov, 16:10');
      expect(text(page().querySelector('em-incident-sidebar section')!)).toContain(
        'Ningún recurso asignado.',
      );
    });
  });

  describe('sidebar', () => {
    it('lists the resources assigned now with their station', async () => {
      await openWith();

      const assigned = all('.assigned li');
      expect(assigned.map((item) => text(item))).toEqual([
        'Autobomba de primera salida - Parque nº 2 Valdáliga Autobomba rural · Parque: Valdáliga Desde vie 27 nov, 14:50 Liberar BRP-21',
      ]);
      expect(all('.history button')).toHaveLength(0);
    });

    it('lists detections, assignments and releases from the most recent', async () => {
      await openWith();

      expect(all('.history li').map((item) => text(item))).toEqual([
        'vie 27 nov, 14:55 Detección: Operador del 112',
        'vie 27 nov, 14:52 Liberado: Autobomba nodriza - Parque de Torrelavega',
        'vie 27 nov, 14:50 Asignado: Autobomba de primera salida - Parque nº 2 Valdáliga',
        'vie 27 nov, 14:45 Asignado: Autobomba nodriza - Parque de Torrelavega',
        'vie 27 nov, 14:40 Detección: Satélite (NASA FIRMS)',
      ]);
    });
  });

  describe('states', () => {
    it('says it is loading until the incident arrives', async () => {
      await open();
      await Promise.resolve();
      TestBed.tick();

      expect(text(page().querySelector('h1')!)).toBe('Detalle del incidente');
      expect(text(page().querySelector('[role="status"]')!)).toBe('Cargando el incidente…');
      expect(page().querySelector('mat-progress-bar')).not.toBeNull();

      await answer();
    });

    it('says the incident does not exist, with a way back to the situation', async () => {
      await openWith(failure(404), failure(404));

      expect(text(page().querySelector('h1')!)).toBe('Incidente no encontrado');
      expect(page().querySelector('a')?.getAttribute('href')).toBe('/situacion');
    });

    it('says that the incident could not be loaded for any other error', async () => {
      await openWith(failure(500));

      expect(text()).toContain('No se ha podido cargar el incidente.');
    });

    it('reloads every 30 seconds and keeps the data if a reload fails', async () => {
      await openWith();

      vi.advanceTimersByTime(DETAIL_REFRESH_MS);
      await answer(detail({ detectionCount: 3 }), failure(503));

      expect(text(all('.facts > div')[2])).toBe('Detecciones 3');
      expect(needs()).toHaveLength(3);
    });
  });
});

/** An error answer of the core, instead of a body. */
interface TestAnswer {
  readonly status: number;
}

function failure(status: number): TestAnswer {
  return { status };
}

function isFailure(body: unknown): body is TestAnswer {
  return typeof body === 'object' && body !== null && Object.keys(body).join() === 'status';
}

function respond(request: TestRequest, body: unknown): void {
  if (isFailure(body)) {
    request.flush({ status: body.status }, { status: body.status, statusText: 'Error' });
  } else {
    request.flush(body as object);
  }
}

/** The text of a node as read aloud: separate elements give separate words. */
function visibleText(root: Node): string {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const parts: string[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    parts.push(node.textContent ?? '');
  }
  return squash(parts.join(' ')).replace(/ ([.,:)])/g, '$1');
}

function squash(text: string | null | undefined): string {
  return (text ?? '').replace(/\s+/g, ' ').trim();
}
