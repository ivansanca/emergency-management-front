import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form } from '@angular/forms/signals';
import { CANTABRIA_BOUNDS } from '../../../shared/map/cantabria';
import {
  EMPTY_REPORT,
  fieldOfDetail,
  formatCoordinate,
  parseDecimal,
  ReportModel,
  reportSchema,
  toDetection,
  toReport,
  validCoordinates,
  zoneKey,
} from './report-form';

const NOW = Date.parse('2026-11-27T14:00:00Z');
const ZONE_CODES = new Map([[zoneKey('Cabuérniga'), '39014']]);
const zoneCodeOf = (name: string) => ZONE_CODES.get(zoneKey(name));

function errorsOf(values: Partial<ReportModel>, zonesLoaded = true) {
  const reportForm = TestBed.runInInjectionContext(() =>
    form(
      signal<ReportModel>({ ...EMPTY_REPORT, ...values }),
      reportSchema({ zoneCodeOf, zonesLoaded: () => zonesLoaded, now: () => NOW }),
    ),
  );
  return Object.fromEntries(
    reportForm()
      .errorSummary()
      .map((error) => [error.fieldTree().keyInParent(), error.message]),
  );
}

const VALID: Partial<ReportModel> = { type: 'FOREST_FIRE', severity: '2', zoneName: 'Cabuérniga' };

describe('report form', () => {
  describe('rules', () => {
    it('accepts a report with type, severity and a municipality of the list', () => {
      expect(errorsOf(VALID)).toEqual({});
    });

    it('asks for the type, the severity and the municipality', () => {
      expect(errorsOf({})).toEqual({
        type: 'Elige el tipo de incendio.',
        severity: 'Elige la gravedad.',
        zoneName: 'Escribe el municipio y elígelo de la lista.',
      });
    });

    it('takes the municipality whatever the case and accents, but only one of the list', () => {
      expect(errorsOf({ ...VALID, zoneName: '  cabuerniga ' })).toEqual({});
      expect(errorsOf({ ...VALID, zoneName: 'Cabuérniga de Arriba' })).toEqual({
        zoneName: 'Elige un municipio de la lista.',
      });
    });

    it('says when the municipalities could not be loaded', () => {
      expect(errorsOf({ ...VALID, zoneName: 'Cabuérniga de Arriba' }, false)).toEqual({
        zoneName: 'No se han podido cargar los municipios: indica las coordenadas.',
      });
    });

    it('asks for both coordinates instead of the municipality', () => {
      expect(errorsOf({ ...VALID, location: 'coordinates', zoneName: '' })).toEqual({
        latitude: 'Escribe la latitud.',
        longitude: 'Escribe la longitud.',
      });
    });

    it('accepts coordinates with a decimal comma or point, limits included', () => {
      const coordinates = { ...VALID, location: 'coordinates' as const };
      expect(errorsOf({ ...coordinates, latitude: '43,2259', longitude: '-4.2911' })).toEqual({});
      expect(
        errorsOf({
          ...coordinates,
          latitude: String(CANTABRIA_BOUNDS.maxLatitude),
          longitude: String(CANTABRIA_BOUNDS.minLongitude),
        }),
      ).toEqual({});
    });

    it('rejects coordinates outside Cantabria with the rectangle of the core', () => {
      expect(
        errorsOf({
          ...VALID,
          location: 'coordinates',
          latitude: '43,61',
          longitude: '-3,04',
        }),
      ).toEqual({
        latitude: 'Fuera de Cantabria: la latitud tiene que estar entre 42,65 y 43,6.',
        longitude: 'Fuera de Cantabria: la longitud tiene que estar entre -4,95 y -3,05.',
      });
    });

    it('rejects coordinates that are not numbers', () => {
      expect(
        errorsOf({ ...VALID, location: 'coordinates', latitude: '43º 13′', longitude: 'oeste' }),
      ).toEqual({
        latitude: 'Escribe la latitud en grados decimales, por ejemplo 43,2.',
        longitude: 'Escribe la longitud en grados decimales, por ejemplo -4,1.',
      });
    });

    it('accepts a past time in Madrid and rejects one in the future', () => {
      // 14:00 UTC is 15:00 in Madrid.
      expect(errorsOf({ ...VALID, occurredAt: '2026-11-27T15:00' })).toEqual({});
      expect(errorsOf({ ...VALID, occurredAt: '2026-11-27T15:05' })).toEqual({
        occurredAt: 'La hora de ocurrencia no puede ser posterior a ahora.',
      });
      expect(errorsOf({ ...VALID, occurredAt: 'ayer' })).toEqual({
        occurredAt: 'Escribe una fecha y una hora válidas.',
      });
    });
  });

  describe('parseDecimal', () => {
    it('reads a decimal comma or point and any minus sign', () => {
      expect(parseDecimal('43,25')).toBe(43.25);
      expect(parseDecimal(' -4.1 ')).toBe(-4.1);
      expect(parseDecimal('−4,1')).toBe(-4.1);
      expect(parseDecimal('+43')).toBe(43);
      expect(parseDecimal(',5')).toBe(0.5);
    });

    it('gives nothing for what is not a number', () => {
      expect(parseDecimal('')).toBeUndefined();
      expect(parseDecimal('43,2,1')).toBeUndefined();
      expect(parseDecimal('1e3')).toBeUndefined();
      expect(parseDecimal('cuarenta')).toBeUndefined();
    });
  });

  describe('formatCoordinate', () => {
    it('writes four decimals with a decimal comma', () => {
      expect(formatCoordinate(43.225912)).toBe('43,2259');
      expect(formatCoordinate(-4.29115)).toBe('-4,2912');
      expect(formatCoordinate(43)).toBe('43,0000');
    });
  });

  describe('validCoordinates', () => {
    const coordinates = (latitude: string, longitude: string) =>
      validCoordinates({ ...EMPTY_REPORT, latitude, longitude });

    it('gives the point of the form when both coordinates are valid and in Cantabria', () => {
      expect(coordinates('43,2259', '-4.2911')).toEqual({ latitude: 43.2259, longitude: -4.2911 });
    });

    it('gives nothing when a coordinate is missing, wrong or outside Cantabria', () => {
      expect(coordinates('', '-4,29')).toBeUndefined();
      expect(coordinates('43,2', 'oeste')).toBeUndefined();
      expect(coordinates('40,1', '-4,29')).toBeUndefined();
    });
  });

  describe('requests', () => {
    it('sends the municipality by its code', () => {
      expect(
        toReport(
          'R-1',
          { ...EMPTY_REPORT, ...VALID, description: '  Humo en el monte  ' },
          zoneCodeOf,
        ),
      ).toEqual({
        id: 'R-1',
        type: 'FOREST_FIRE',
        severity: 2,
        zoneCode: '39014',
        description: 'Humo en el monte',
        occurredAt: undefined,
      });
    });

    it('sends the coordinates as numbers and the time as an instant', () => {
      expect(
        toReport(
          'R-1',
          {
            ...EMPTY_REPORT,
            ...VALID,
            location: 'coordinates',
            latitude: '43,2259',
            longitude: '-4,2911',
            occurredAt: '2026-11-27T14:30',
          },
          zoneCodeOf,
        ),
      ).toEqual({
        id: 'R-1',
        type: 'FOREST_FIRE',
        severity: 2,
        latitude: 43.2259,
        longitude: -4.2911,
        description: undefined,
        occurredAt: '2026-11-27T13:30:00.000Z',
      });
    });

    it('adds the report to an incident with its id, coordinates and time', () => {
      const model: ReportModel = {
        ...EMPTY_REPORT,
        ...VALID,
        location: 'coordinates',
        latitude: '43,2259',
        longitude: '-4,2911',
        occurredAt: '2026-11-27T14:30',
      };
      expect(toDetection('R-1', model)).toEqual({
        id: 'R-1',
        latitude: 43.2259,
        longitude: -4.2911,
        occurredAt: '2026-11-27T13:30:00.000Z',
      });
      expect(toDetection('R-1', { ...model, location: 'zone' })).toEqual({
        id: 'R-1',
        occurredAt: '2026-11-27T13:30:00.000Z',
      });
    });
  });

  describe('fieldOfDetail', () => {
    it('places the texts of the core on the field they are about', () => {
      expect(fieldOfDetail('Las coordenadas están fuera de Cantabria', 'coordinates')).toBe(
        'latitude',
      );
      expect(fieldOfDetail('No existe la zona 39999', 'zone')).toBe('zoneName');
      expect(fieldOfDetail('Hay que indicar el código de zona o las coordenadas', 'zone')).toBe(
        'zoneName',
      );
      expect(
        fieldOfDetail('No hay ninguna regla activa para FOREST_FIRE con gravedad 4', 'zone'),
      ).toBe('severity');
    });

    it('leaves next to the form what it cannot place', () => {
      expect(fieldOfDetail('Los datos del incidente no son válidos', 'zone')).toBeUndefined();
      expect(fieldOfDetail('No existe la zona 39999', 'coordinates')).toBeUndefined();
    });
  });
});
