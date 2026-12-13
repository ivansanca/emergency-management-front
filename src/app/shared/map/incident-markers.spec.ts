import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Catalog } from '../../core/catalog/catalog';
import {
  INCIDENT_TYPES,
  RESOURCE_TYPES,
  ZONES,
} from '../../features/incidents/new-incident/testing/new-incident-fixtures';
import { capitalsByZone, incidentMarkers, incidentPosition } from './incident-markers';
import {
  FOREST_FIRE_CABUERNIGA,
  FOREST_FIRE_NOWHERE,
  OPEN_INCIDENTS,
  STRUCTURE_FIRE_SANTANDER,
} from './testing/open-incidents';

describe('incident markers', () => {
  const capitals = capitalsByZone(ZONES);

  describe('capitalsByZone', () => {
    it('keeps the municipalities with a code and the coordinates of their capital', () => {
      const result = capitalsByZone([
        ...ZONES,
        { ineCode: '39001', name: 'Sin capital' },
        { name: 'Sin código', latitude: 43, longitude: -4 },
      ]);

      expect(result.size).toBe(ZONES.length);
      expect(result.get('39075')).toEqual({ latitude: 43.4623, longitude: -3.81 });
    });
  });

  describe('incidentPosition', () => {
    it('places an incident on its own coordinates', () => {
      expect(incidentPosition(FOREST_FIRE_CABUERNIGA, capitals)).toEqual({
        latitude: 43.2301,
        longitude: -4.2987,
        approximate: false,
      });
    });

    it('places one reported by municipality on its capital, as approximate', () => {
      expect(incidentPosition(STRUCTURE_FIRE_SANTANDER, capitals)).toEqual({
        latitude: 43.4623,
        longitude: -3.81,
        approximate: true,
      });
    });

    it('does not place one with half its coordinates or without a known municipality', () => {
      expect(incidentPosition(FOREST_FIRE_NOWHERE, capitals)).toBeUndefined();
      expect(incidentPosition({ latitude: 43.2, longitude: undefined }, capitals)).toBeUndefined();
      expect(incidentPosition({ latitude: Number.NaN, longitude: -4 }, capitals)).toBeUndefined();
    });
  });

  describe('incidentMarkers', () => {
    it('gives each placed incident its number, its colour and its name', async () => {
      TestBed.configureTestingModule({
        providers: [provideHttpClient(), provideHttpClientTesting()],
      });
      const catalog = TestBed.inject(Catalog);
      const httpTesting = TestBed.inject(HttpTestingController);
      TestBed.tick();
      httpTesting.expectOne('/api/incident-types').flush(INCIDENT_TYPES);
      httpTesting.expectOne('/api/resource-types').flush(RESOURCE_TYPES);
      await TestBed.inject(ApplicationRef).whenStable();

      const markers = incidentMarkers(
        [...OPEN_INCIDENTS, { ...FOREST_FIRE_CABUERNIGA, id: undefined }],
        capitals,
        catalog,
      );

      expect(markers).toEqual([
        {
          id: 'INC-3',
          latitude: 43.1702,
          longitude: -4.7101,
          approximate: false,
          label: '3',
          tone: 'red',
          name: 'Incendio forestal en Camaleño, IGP 3',
        },
        {
          id: 'INC-1',
          latitude: 43.2301,
          longitude: -4.2987,
          approximate: false,
          label: '2',
          tone: 'orange',
          name: 'Incendio forestal en Cabuérniga, IGP 2',
        },
        {
          id: 'INC-2',
          latitude: 43.4623,
          longitude: -3.81,
          approximate: true,
          label: '1',
          tone: 'ochre',
          name: 'Incendio estructural en Santander, Nivel 1',
        },
      ]);
    });
  });
});
