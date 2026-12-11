import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { apiErrorInterceptor } from './api-error-interceptor';
import { CatalogApi } from './catalog-api';
import type { DecisionResponse, ResourceRequest } from './generated/api';
import { RecommendationsApi } from './recommendations-api';
import { ResourceFilter, ResourcesApi } from './resources-api';
import { ZonesApi } from './zones-api';

describe('APIs of recommendations, resources, zones and catalogs', () => {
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

  afterEach(() => httpTesting.verify());

  const settle = () => TestBed.inject(ApplicationRef).whenStable();

  describe('RecommendationsApi', () => {
    it('gives the recommendation of the incident grouped by need', async () => {
      const decision: DecisionResponse = {
        incidentId: 'INC-1',
        incidentType: 'FOREST_FIRE',
        severity: 2,
        recommendations: [{ resourceId: 'ENGINE-2', distanceKm: 24.5, travelTimeMinutes: 28.5 }],
        shortfalls: [],
        needs: [
          {
            label: 'RURAL_ENGINE',
            resourceTypes: ['RURAL_ENGINE'],
            quantity: 3,
            assigned: 1,
            recommendations: [{ resourceId: 'ENGINE-2' }],
          },
        ],
      };
      const id = signal<string | undefined>(undefined);
      const recommendation = TestBed.runInInjectionContext(() =>
        TestBed.inject(RecommendationsApi).forIncident(id),
      );
      TestBed.tick();
      httpTesting.expectNone(() => true);

      id.set('INC-1');
      TestBed.tick();
      httpTesting.expectOne('/api/incidents/INC-1/recommendations').flush(decision);
      await settle();

      expect(recommendation.value()?.needs?.[0].assigned).toBe(1);
    });
  });

  describe('ResourcesApi', () => {
    it('lists every resource without filters', async () => {
      const resources = TestBed.runInInjectionContext(() => TestBed.inject(ResourcesApi).list());
      TestBed.tick();

      httpTesting.expectOne('/api/resources').flush([{ id: 'ENGINE-1' }]);
      await settle();

      expect(resources.value()).toEqual([{ id: 'ENGINE-1' }]);
    });

    it('lists the resources with the filters that are set', () => {
      const filter = signal<ResourceFilter>({ zoneCode: '39087', type: '', available: true });
      TestBed.runInInjectionContext(() => TestBed.inject(ResourcesApi).list(filter));
      TestBed.tick();

      httpTesting.expectOne('/api/resources?zoneCode=39087&available=true').flush([]);
    });

    it('does not ask while there is no filter', () => {
      TestBed.runInInjectionContext(() => TestBed.inject(ResourcesApi).list(() => undefined));
      TestBed.tick();

      httpTesting.expectNone(() => true);
    });

    it('creates a resource', async () => {
      const resource: ResourceRequest = {
        id: 'ENGINE-9',
        name: 'Autobomba rural Potes',
        type: 'RURAL_ENGINE',
        zoneCode: '39052',
        available: true,
      };
      const response = firstValueFrom(TestBed.inject(ResourcesApi).create(resource));

      const request = httpTesting.expectOne('/api/resources');
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual(resource);
      request.flush({ ...resource, zoneName: 'Potes' }, { status: 201, statusText: 'Created' });

      expect((await response).zoneName).toBe('Potes');
    });
  });

  describe('ZonesApi', () => {
    it('lists the municipalities', async () => {
      const zones = TestBed.runInInjectionContext(() => TestBed.inject(ZonesApi).list());
      TestBed.tick();

      httpTesting.expectOne('/api/zones').flush([{ ineCode: '39075', name: 'Santander' }]);
      await settle();

      expect(zones.value()).toEqual([{ ineCode: '39075', name: 'Santander' }]);
    });
  });

  describe('CatalogApi', () => {
    it('reads both catalogs', async () => {
      const catalogApi = TestBed.inject(CatalogApi);
      const incidentTypes = TestBed.runInInjectionContext(() => catalogApi.incidentTypes());
      const resourceTypes = TestBed.runInInjectionContext(() => catalogApi.resourceTypes());
      TestBed.tick();

      httpTesting.expectOne('/api/incident-types').flush([{ code: 'FOREST_FIRE' }]);
      httpTesting.expectOne('/api/resource-types').flush([{ code: 'AERIAL_UNIT', aerial: true }]);
      await settle();

      expect(incidentTypes.value()).toEqual([{ code: 'FOREST_FIRE' }]);
      expect(resourceTypes.value()).toEqual([{ code: 'AERIAL_UNIT', aerial: true }]);
    });
  });
});
