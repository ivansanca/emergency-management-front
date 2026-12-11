import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, throwError } from 'rxjs';
import { ApiError, apiProblemOf } from './api-error';
import { apiErrorInterceptor } from './api-error-interceptor';
import { CoreAvailability } from './core-availability';

const PROBLEM_HEADERS = { 'Content-Type': 'application/problem+json' };

describe('apiErrorInterceptor', () => {
  let http: HttpClient;
  let httpTesting: HttpTestingController;
  let availability: CoreAvailability;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
    availability = TestBed.inject(CoreAvailability);
  });

  afterEach(() => httpTesting.verify());

  /** Makes a GET to the URL, answers it with the callback and returns what it failed with. */
  async function failureOf(
    answer: (request: ReturnType<HttpTestingController['expectOne']>) => void,
    url = '/api/incidents',
  ): Promise<unknown> {
    const response = firstValueFrom(http.get(url));
    answer(httpTesting.expectOne(url));
    return response.then(
      () => expect.fail('The request should have failed'),
      (error: unknown) => error,
    );
  }

  it('gives the detail of a 400 to show it next to the form', async () => {
    const error = await failureOf((request) =>
      request.flush(
        { title: 'Bad Request', status: 400, detail: 'La gravedad debe estar entre 0 y 4' },
        { status: 400, statusText: 'Bad Request', headers: PROBLEM_HEADERS },
      ),
    );

    expect(error).toBeInstanceOf(ApiError);
    expect(apiProblemOf(error)).toEqual({
      kind: 'invalid',
      status: 400,
      detail: 'La gravedad debe estar entre 0 y 4',
      body: { title: 'Bad Request', status: 400, detail: 'La gravedad debe estar entre 0 y 4' },
    });
    expect((error as ApiError).message).toBe('La gravedad debe estar entre 0 y 4');
    expect(availability.unavailable()).toBe(false);
  });

  it('gives a generic text for a 400 without detail', async () => {
    const error = await failureOf((request) =>
      request.flush({ status: 400, detail: '  ' }, { status: 400, statusText: 'Bad Request' }),
    );

    expect(apiProblemOf(error)?.detail).toBe('Los datos enviados no son válidos.');
  });

  it('returns the nearby incident 409 typed to the caller, without the global notice', async () => {
    const nearbyIncident = {
      incidentId: 'INC-1',
      type: 'FOREST_FIRE',
      severity: 1,
      source: 'FIRMS',
      detectionCount: 3,
      lastDetectedAt: '2026-11-27T13:50:00Z',
      distanceMeters: 420,
    };
    const error = await failureOf((request) =>
      request.flush(
        {
          title: 'Incidente cercano',
          status: 409,
          detail: 'Hay un incendio forestal abierto a 420 m',
          reportId: 'REPORT-1',
          nearbyIncident,
        },
        { status: 409, statusText: 'Conflict', headers: PROBLEM_HEADERS },
      ),
    );

    const problem = apiProblemOf(error);
    expect(problem?.kind).toBe('nearby-incident');
    if (problem?.kind === 'nearby-incident') {
      expect(problem.reportId).toBe('REPORT-1');
      expect(problem.nearbyIncident).toEqual(nearbyIncident);
      expect(problem.detail).toBe('Hay un incendio forestal abierto a 420 m');
    }
    expect(availability.unavailable()).toBe(false);
  });

  it('returns any other 409 to the caller as a conflict', async () => {
    const error = await failureOf((request) =>
      request.flush(
        { status: 409, detail: 'El recurso ENGINE-1 ya está asignado' },
        { status: 409, statusText: 'Conflict' },
      ),
    );

    expect(apiProblemOf(error)).toMatchObject({
      kind: 'conflict',
      detail: 'El recurso ENGINE-1 ya está asignado',
    });
    expect(availability.unavailable()).toBe(false);
  });

  it('does not take a 409 with only part of the nearby incident as one', async () => {
    const error = await failureOf((request) =>
      request.flush({ status: 409, reportId: 'REPORT-1' }, { status: 409, statusText: 'Conflict' }),
    );

    expect(apiProblemOf(error)?.kind).toBe('conflict');
  });

  it('returns a 404 to the caller', async () => {
    const error = await failureOf((request) =>
      request.flush(
        { status: 404, detail: 'No existe el incidente INC-9' },
        { status: 404, statusText: 'Not Found' },
      ),
    );

    expect(apiProblemOf(error)).toMatchObject({
      kind: 'not-found',
      detail: 'No existe el incidente INC-9',
    });
  });

  it('shows the global notice for a 503 and still returns it to the caller', async () => {
    const error = await failureOf((request) =>
      request.flush(
        { status: 503, detail: 'Neo4j no está disponible' },
        { status: 503, statusText: 'Service Unavailable', headers: PROBLEM_HEADERS },
      ),
    );

    expect(apiProblemOf(error)).toMatchObject({
      kind: 'unavailable',
      status: 503,
      detail: 'Neo4j no está disponible',
    });
    expect(availability.unavailable()).toBe(true);
  });

  it('shows the global notice without connection', async () => {
    const error = await failureOf((request) => request.error(new ProgressEvent('error')));

    expect(apiProblemOf(error)).toEqual({
      kind: 'unavailable',
      status: 0,
      detail: 'El núcleo no está disponible.',
      body: {},
    });
    expect(availability.unavailable()).toBe(true);
  });

  it.each([502, 504])(
    'shows the global notice when the proxy cannot reach the core (%i)',
    async (status) => {
      const error = await failureOf((request) =>
        request.flush('', {
          status,
          statusText: 'Bad Gateway',
          headers: { 'Content-Type': 'text/plain' },
        }),
      );

      expect(apiProblemOf(error)?.kind).toBe('unavailable');
      expect(availability.unavailable()).toBe(true);
    },
  );

  it('gives any other error status as unexpected', async () => {
    const error = await failureOf((request) =>
      request.flush(null, { status: 500, statusText: 'Internal Server Error' }),
    );

    expect(apiProblemOf(error)).toEqual({
      kind: 'unexpected',
      status: 500,
      detail: 'El núcleo ha respondido con un error inesperado.',
      body: {},
    });
  });

  it('hides the global notice once the core answers again', async () => {
    availability.markUnavailable();

    const response = firstValueFrom(http.get('/api/zones'));
    httpTesting.expectOne('/api/zones').flush([]);
    await response;

    expect(availability.unavailable()).toBe(false);
  });

  it('hides the global notice when the core answers with an error of its own', async () => {
    availability.markUnavailable();

    await failureOf((request) =>
      request.flush({ status: 404 }, { status: 404, statusText: 'Not Found' }),
    );

    expect(availability.unavailable()).toBe(false);
  });

  it('leaves requests outside the API as they are', async () => {
    const error = await failureOf(
      (request) => request.flush('', { status: 503, statusText: 'Service Unavailable' }),
      '/assets/fonts.css',
    );

    expect(error).not.toBeInstanceOf(ApiError);
    expect(availability.unavailable()).toBe(false);
  });

  it('finds no problem in an error that is not an ApiError', () => {
    expect(apiProblemOf(new Error('other'))).toBeUndefined();
  });
});

describe('apiErrorInterceptor with a failure that is not a response', () => {
  it('lets it through as it is', async () => {
    const failure = new Error('Serialization failed');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor, () => throwError(() => failure)])),
        provideHttpClientTesting(),
      ],
    });

    await expect(firstValueFrom(TestBed.inject(HttpClient).get('/api/zones'))).rejects.toBe(
      failure,
    );
    expect(TestBed.inject(CoreAvailability).unavailable()).toBe(false);
  });
});
