import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import {
  ApplicationRef,
  createEnvironmentInjector,
  EnvironmentInjector,
  runInInjectionContext,
  signal,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ApiError } from './api-error';
import { apiErrorInterceptor } from './api-error-interceptor';
import { apiResource, lastValueOf, queryParams, segment } from './api-resource';
import { CoreAvailability } from './core-availability';

describe('apiResource', () => {
  let httpTesting: HttpTestingController;
  let availability: CoreAvailability;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
    availability = TestBed.inject(CoreAvailability);
  });

  afterEach(() => httpTesting.verify());

  const settle = () => TestBed.inject(ApplicationRef).whenStable();

  it('follows its request and gives the answer of the core', async () => {
    const code = signal<string | undefined>(undefined);
    const zone = TestBed.runInInjectionContext(() =>
      apiResource<{ name: string }>(() => (code() ? { url: `/api/zones/${code()}` } : undefined)),
    );
    TestBed.tick();
    httpTesting.expectNone(() => true);

    code.set('39075');
    TestBed.tick();
    httpTesting.expectOne('/api/zones/39075').flush({ name: 'Santander' });
    await settle();

    expect(zone.value()).toEqual({ name: 'Santander' });
  });

  it('keeps the ApiError of a failed read and reloads it with Reintentar', async () => {
    const zones = TestBed.runInInjectionContext(() =>
      apiResource<string[]>(() => ({ url: '/api/zones' })),
    );
    TestBed.tick();
    httpTesting.expectOne('/api/zones').flush(null, { status: 503, statusText: 'Unavailable' });
    await settle();

    expect(zones.status()).toBe('error');
    expect(zones.error()).toBeInstanceOf(ApiError);
    expect(availability.unavailable()).toBe(true);

    availability.retry();
    TestBed.tick();
    httpTesting.expectOne('/api/zones').flush(['39075']);
    await settle();

    expect(zones.value()).toEqual(['39075']);
    expect(availability.unavailable()).toBe(false);
  });

  it('stops being retried when its owner is destroyed', async () => {
    const owner = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
    runInInjectionContext(owner, () => apiResource<string[]>(() => ({ url: '/api/zones' })));
    TestBed.tick();
    httpTesting.expectOne('/api/zones').flush(null, { status: 503, statusText: 'Unavailable' });
    await settle();

    owner.destroy();
    availability.retry();
    TestBed.tick();

    httpTesting.expectNone('/api/zones');
    expect(availability.unavailable()).toBe(false);
  });
});

describe('lastValueOf', () => {
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
  });

  const settle = () => TestBed.inject(ApplicationRef).whenStable();

  it('keeps the value while a reload fails and drops it for another key', async () => {
    const code = signal('39075');
    const { zone, last } = TestBed.runInInjectionContext(() => {
      const resource = apiResource<string>(() => ({ url: `/api/zones/${code()}` }));
      return { zone: resource, last: lastValueOf(resource, code) };
    });
    TestBed.tick();
    httpTesting.expectOne('/api/zones/39075').flush('Santander');
    await settle();
    expect(last()).toBe('Santander');

    zone.reload();
    TestBed.tick();
    httpTesting
      .expectOne('/api/zones/39075')
      .flush(null, { status: 503, statusText: 'Unavailable' });
    await settle();
    expect(zone.status()).toBe('error');
    expect(last()).toBe('Santander');

    code.set('39014');
    TestBed.tick();
    expect(last()).toBeUndefined();
    httpTesting.expectOne('/api/zones/39014').flush('Cabuérniga');
    await settle();
    expect(last()).toBe('Cabuérniga');
  });
});

describe('queryParams', () => {
  it('leaves out the empty filters', () => {
    expect(
      queryParams({
        status: 'ACTIVE',
        type: '',
        zoneCode: null,
        source: undefined,
        page: 0,
        available: false,
      }),
    ).toEqual({ status: 'ACTIVE', page: 0, available: false });
  });

  it('gives no parameters without a filter', () => {
    expect(queryParams(undefined)).toEqual({});
  });
});

describe('segment', () => {
  it('escapes what would change the path', () => {
    expect(segment('INC 1/2?x')).toBe('INC%201%2F2%3Fx');
  });
});
