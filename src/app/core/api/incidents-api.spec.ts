import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { apiProblemOf } from './api-error';
import { apiErrorInterceptor } from './api-error-interceptor';
import type { IncidentDetail, PageResponseIncidentSummary } from './generated/api';
import { CoreAvailability } from './core-availability';
import {
  IncidentFilter,
  IncidentQuery,
  IncidentsApi,
  MAX_PAGE_SIZE,
  NewIncidentReport,
} from './incidents-api';

const REPORT: NewIncidentReport = {
  id: '6f1c2b1e-1c7a-4d4f-9a52-0d7d3c1b2a10',
  type: 'FOREST_FIRE',
  severity: 2,
  latitude: 43.36,
  longitude: -3.95,
  occurredAt: '2026-11-27T13:53:00Z',
  description: 'Columna de humo en el monte',
};

const DETAIL: IncidentDetail = {
  incident: { id: REPORT.id, type: 'FOREST_FIRE', severity: 2, status: 'ACTIVE' },
  detections: [],
  assignments: [],
};

describe('IncidentsApi', () => {
  let api: IncidentsApi;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    api = TestBed.inject(IncidentsApi);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  const settle = () => TestBed.inject(ApplicationRef).whenStable();

  describe('list', () => {
    it('asks for a page with the filters that are set', async () => {
      const page: PageResponseIncidentSummary = {
        items: [{ id: 'INC-1', status: 'ACTIVE' }],
        page: 1,
        size: 10,
        totalElements: 11,
        totalPages: 2,
      };
      const filter = signal<IncidentFilter>({
        status: 'ACTIVE',
        type: 'FOREST_FIRE',
        source: 'FIRMS',
        zoneCode: '',
        from: '2026-11-27T00:00:00Z',
        page: 1,
        size: 10,
      });
      const incidents = TestBed.runInInjectionContext(() => api.list(filter));
      TestBed.tick();

      const request = httpTesting.expectOne((candidate) => candidate.url === '/api/incidents');
      expect(request.request.method).toBe('GET');
      expect(request.request.urlWithParams).toBe(
        '/api/incidents?status=ACTIVE&type=FOREST_FIRE&source=FIRMS&from=2026-11-27T00:00:00Z&page=1&size=10',
      );
      request.flush(page);
      await settle();

      expect(incidents.value()).toEqual(page);
    });

    it('asks again when the filter changes', async () => {
      const filter = signal<IncidentFilter>({ status: 'ACTIVE' });
      TestBed.runInInjectionContext(() => api.list(filter));
      TestBed.tick();
      httpTesting.expectOne('/api/incidents?status=ACTIVE').flush({ items: [] });
      await settle();

      filter.set({ status: 'CLOSED', page: 2 });
      TestBed.tick();

      httpTesting.expectOne('/api/incidents?status=CLOSED&page=2').flush({ items: [] });
    });

    it('does not ask while there is no filter', () => {
      TestBed.runInInjectionContext(() => api.list(() => undefined));
      TestBed.tick();

      httpTesting.expectNone(() => true);
    });
  });

  describe('allIncidents', () => {
    const pageUrl = (page: number) =>
      `/api/incidents?status=ACTIVE&page=${page}&size=${MAX_PAGE_SIZE}`;

    it('asks pages of 100 until it has every incident', async () => {
      const incidents = TestBed.runInInjectionContext(() =>
        api.allIncidents(() => ({ status: 'ACTIVE' })),
      );
      TestBed.tick();

      httpTesting
        .expectOne(pageUrl(0))
        .flush({ items: [{ id: 'A' }, { id: 'B' }], page: 0, totalPages: 3 });
      httpTesting.expectOne(pageUrl(1)).flush({ items: [{ id: 'C' }], page: 1, totalPages: 3 });
      // B moved to a later page between two requests: it is kept once.
      httpTesting.expectOne(pageUrl(2)).flush({ items: [{ id: 'B' }], page: 2, totalPages: 3 });
      await settle();

      expect(incidents.value()?.map((incident) => incident.id)).toEqual(['A', 'B', 'C']);
      httpTesting.expectNone(pageUrl(3));
    });

    it('stops at an empty page whatever the core announces', async () => {
      const incidents = TestBed.runInInjectionContext(() =>
        api.allIncidents(() => ({ status: 'ACTIVE' })),
      );
      TestBed.tick();

      httpTesting.expectOne(pageUrl(0)).flush({ items: [{ id: 'A' }], page: 0, totalPages: 9 });
      httpTesting.expectOne(pageUrl(1)).flush({ items: [], page: 1, totalPages: 9 });
      await settle();

      expect(incidents.value()?.map((incident) => incident.id)).toEqual(['A']);
    });

    it('gives an empty list without incidents, and nothing while there is no filter', async () => {
      const filter = signal<IncidentQuery | undefined>(undefined);
      const incidents = TestBed.runInInjectionContext(() => api.allIncidents(filter));
      TestBed.tick();
      httpTesting.expectNone(() => true);

      filter.set({ status: 'ACTIVE' });
      TestBed.tick();
      httpTesting.expectOne(pageUrl(0)).flush({});
      await settle();

      expect(incidents.value()).toEqual([]);
    });

    it('fails as a whole when a page fails, and the notice can retry it', async () => {
      const incidents = TestBed.runInInjectionContext(() =>
        api.allIncidents(() => ({ status: 'ACTIVE' })),
      );
      TestBed.tick();
      httpTesting.expectOne(pageUrl(0)).flush({ items: [{ id: 'A' }], page: 0, totalPages: 2 });
      httpTesting.expectOne(pageUrl(1)).flush(null, { status: 503, statusText: 'Unavailable' });
      await settle();
      expect(incidents.status()).toBe('error');

      TestBed.inject(CoreAvailability).retry();
      TestBed.tick();

      httpTesting.expectOne(pageUrl(0)).flush({ items: [{ id: 'A' }], page: 0, totalPages: 1 });
      await settle();
      expect(incidents.value()?.map((incident) => incident.id)).toEqual(['A']);
    });
  });

  describe('detail', () => {
    it('asks for the incident by its escaped id', async () => {
      const id = signal<string | undefined>(undefined);
      const detail = TestBed.runInInjectionContext(() => api.detail(id));
      TestBed.tick();
      httpTesting.expectNone(() => true);

      id.set('INC/1');
      TestBed.tick();
      httpTesting.expectOne('/api/incidents/INC%2F1').flush(DETAIL);
      await settle();

      expect(detail.value()).toEqual(DETAIL);
    });
  });

  describe('create', () => {
    it('sends the report with the id created by the console', async () => {
      const response = firstValueFrom(api.create(REPORT));

      const request = httpTesting.expectOne('/api/incidents');
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual(REPORT);
      expect(request.request.params.keys()).toEqual([]);
      request.flush(
        { incidentId: REPORT.id, message: 'Evento enviado a Kafka' },
        { status: 202, statusText: 'Accepted' },
      );

      expect(await response).toEqual({ incidentId: REPORT.id, message: 'Evento enviado a Kafka' });
    });

    it('confirms a new emergency next to an open incident with the same id', async () => {
      const response = firstValueFrom(api.create(REPORT, true));

      const request = httpTesting.expectOne('/api/incidents?confirmNew=true');
      expect(request.request.body.id).toBe(REPORT.id);
      request.flush({ incidentId: REPORT.id }, { status: 202, statusText: 'Accepted' });

      await response;
    });

    it('fails with the nearby incident so that the dialog can offer both options', async () => {
      const response = firstValueFrom(api.create(REPORT));

      httpTesting.expectOne('/api/incidents').flush(
        {
          status: 409,
          detail: 'Hay un incendio forestal abierto cerca',
          reportId: REPORT.id,
          nearbyIncident: { incidentId: 'INC-1', distanceMeters: 300 },
        },
        { status: 409, statusText: 'Conflict' },
      );

      const problem = await response.then(
        () => undefined,
        (error: unknown) => apiProblemOf(error),
      );
      expect(problem).toMatchObject({
        kind: 'nearby-incident',
        reportId: REPORT.id,
        nearbyIncident: { incidentId: 'INC-1', distanceMeters: 300 },
      });
    });
  });

  describe('whenRegistered', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    const notYet = () => [{ status: 404 }, { status: 404, statusText: 'Not Found' }] as const;

    it('asks again while the incident is not registered yet', async () => {
      const response = firstValueFrom(
        api.whenRegistered(REPORT.id, { attempts: 3, intervalMs: 500 }),
      );

      httpTesting.expectOne(`/api/incidents/${REPORT.id}`).flush(...notYet());
      await vi.advanceTimersByTimeAsync(499);
      httpTesting.expectNone(`/api/incidents/${REPORT.id}`);
      await vi.advanceTimersByTimeAsync(1);
      httpTesting.expectOne(`/api/incidents/${REPORT.id}`).flush(DETAIL);

      expect(await response).toEqual(DETAIL);
    });

    it('gives up with the 404 after the last attempt', async () => {
      const response = firstValueFrom(
        api.whenRegistered(REPORT.id, { attempts: 1, intervalMs: 500 }),
      );
      const failure = response.then(
        () => undefined,
        (error: unknown) => apiProblemOf(error),
      );

      httpTesting.expectOne(`/api/incidents/${REPORT.id}`).flush(...notYet());
      await vi.advanceTimersByTimeAsync(500);
      httpTesting.expectOne(`/api/incidents/${REPORT.id}`).flush(...notYet());

      expect((await failure)?.kind).toBe('not-found');
    });

    it('does not wait on errors other than 404', async () => {
      const failure = firstValueFrom(api.whenRegistered(REPORT.id)).then(
        () => undefined,
        (error: unknown) => apiProblemOf(error),
      );

      httpTesting
        .expectOne(`/api/incidents/${REPORT.id}`)
        .flush(null, { status: 503, statusText: 'Service Unavailable' });

      expect((await failure)?.kind).toBe('unavailable');
    });

    it('waits about ten seconds by default', async () => {
      const response = firstValueFrom(api.whenRegistered(REPORT.id));

      for (let attempt = 0; attempt < 20; attempt++) {
        httpTesting.expectOne(`/api/incidents/${REPORT.id}`).flush(...notYet());
        await vi.advanceTimersByTimeAsync(500);
      }
      httpTesting.expectOne(`/api/incidents/${REPORT.id}`).flush(DETAIL);

      expect(await response).toEqual(DETAIL);
    });
  });

  describe('orders', () => {
    it('adds a report to an open incident with its own id', async () => {
      const detection = {
        id: REPORT.id,
        latitude: 43.36,
        longitude: -3.95,
        occurredAt: '2026-11-27T13:53:00Z',
      };
      const response = firstValueFrom(api.addDetection('INC-1', detection));

      const request = httpTesting.expectOne('/api/incidents/INC-1/detections');
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual(detection);
      request.flush(
        { incidentId: 'INC-1', detectionId: REPORT.id, detectionCount: 4, added: true },
        { status: 201, statusText: 'Created' },
      );

      expect((await response).added).toBe(true);
    });

    it('assigns a resource', async () => {
      const response = firstValueFrom(api.assign('INC-1', 'ENGINE-1'));

      const request = httpTesting.expectOne('/api/incidents/INC-1/assignments');
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({ resourceId: 'ENGINE-1' });
      request.flush(
        { incidentId: 'INC-1', resourceId: 'ENGINE-1' },
        { status: 201, statusText: 'Created' },
      );

      expect((await response).resourceId).toBe('ENGINE-1');
    });

    it('returns a busy resource to the caller as a conflict', async () => {
      const failure = firstValueFrom(api.assign('INC-1', 'ENGINE-1')).then(
        () => undefined,
        (error: unknown) => apiProblemOf(error),
      );

      httpTesting
        .expectOne('/api/incidents/INC-1/assignments')
        .flush(
          { status: 409, detail: 'El recurso ENGINE-1 no está disponible' },
          { status: 409, statusText: 'Conflict' },
        );

      expect(await failure).toMatchObject({
        kind: 'conflict',
        detail: 'El recurso ENGINE-1 no está disponible',
      });
    });

    it('changes the severity', async () => {
      const response = firstValueFrom(api.changeSeverity('INC-1', 3));

      const request = httpTesting.expectOne('/api/incidents/INC-1/severity');
      expect(request.request.method).toBe('PATCH');
      expect(request.request.body).toEqual({ severity: 3 });
      request.flush({ previousSeverity: 2, changed: true, recommendation: { needs: [] } });

      expect((await response).changed).toBe(true);
    });

    it('closes the incident', async () => {
      const response = firstValueFrom(api.close('INC-1'));

      const request = httpTesting.expectOne('/api/incidents/INC-1/close');
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toBeNull();
      request.flush({ incidentId: 'INC-1', status: 'CLOSED', releasedResources: 2 });

      expect((await response).releasedResources).toBe(2);
    });

    it('releases one resource, escaping its id', async () => {
      const response = firstValueFrom(api.release('INC-1', 'BRP 21'));

      const request = httpTesting.expectOne('/api/incidents/INC-1/assignments/BRP%2021/release');
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toBeNull();
      request.flush({
        incidentId: 'INC-1',
        resourceId: 'BRP 21',
        releasedAt: '2026-11-27T14:00:00Z',
        recommendation: { needs: [], surplus: [] },
      });

      expect((await response).releasedAt).toBe('2026-11-27T14:00:00Z');
    });

    it('returns a resource that is no longer assigned to the caller as a conflict', async () => {
      const failure = firstValueFrom(api.release('INC-1', 'BRP-21')).then(
        () => undefined,
        (error: unknown) => apiProblemOf(error),
      );

      httpTesting
        .expectOne('/api/incidents/INC-1/assignments/BRP-21/release')
        .flush(
          { status: 409, detail: 'El recurso BRP-21 no está asignado al incidente INC-1' },
          { status: 409, statusText: 'Conflict' },
        );

      expect(await failure).toMatchObject({
        kind: 'conflict',
        detail: 'El recurso BRP-21 no está asignado al incidente INC-1',
      });
    });
  });
});
