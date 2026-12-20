import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form } from '@angular/forms/signals';
import { CANTABRIA_BOUNDS } from '../../../shared/map/cantabria';
import { GeoPoint } from '../../../shared/map/cantabria';
import {
  ADDRESS_AT_METERS,
  ADDRESS_NEAR_METERS,
  addressPoint,
  ADDRESSES_UNAVAILABLE,
  ChosenAddress,
  chosenAddress,
  correctedAddress,
  doorwayZoneName,
  EMPTY_REPORT,
  fieldOfDetail,
  formatCoordinate,
  parseDecimal,
  pointOf,
  proposesZone,
  ReportModel,
  reportSchema,
  toDetection,
  toReport,
  validCoordinates,
} from './report-form';
import { zoneKey } from '../../../shared/zones/zone-names';

const NOW = Date.parse('2026-11-27T14:00:00Z');
const ZONE_CODES = new Map([[zoneKey('Cabuérniga'), '39014']]);
const zoneCodeOf = (name: string) => ZONE_CODES.get(zoneKey(name));

function errorsOf(
  values: Partial<ReportModel>,
  zonesLoaded = true,
  addressSearchFailed = false,
  addressPending = false,
) {
  const reportForm = TestBed.runInInjectionContext(() =>
    form(
      signal<ReportModel>({ ...EMPTY_REPORT, ...values }),
      reportSchema({
        zoneCodeOf,
        zonesLoaded: () => zonesLoaded,
        addressSearchFailed: () => addressSearchFailed,
        addressPending: () => addressPending,
        now: () => NOW,
      }),
    ),
  );
  return Object.fromEntries(
    reportForm()
      .errorSummary()
      .map((error) => [error.fieldTree().keyInParent(), error.message]),
  );
}

const VALID: Partial<ReportModel> = { type: 'FOREST_FIRE', severity: '2', zoneName: 'Cabuérniga' };

const CALLE_ALTA: ChosenAddress = chosenAddress('CALLE ALTA 10, Santander', {
  latitude: 43.4603,
  longitude: -3.811,
});

/** A point the given metres north of another (a degree of latitude is about 111.2 km). */
function north(point: GeoPoint, meters: number): GeoPoint {
  return { latitude: point.latitude + meters / 111_195, longitude: point.longitude };
}
const BY_ADDRESS: Partial<ReportModel> = {
  location: 'address',
  address: CALLE_ALTA.label,
  chosenAddress: CALLE_ALTA,
};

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

    it('takes an address only when it was chosen in the list', () => {
      expect(errorsOf({ ...VALID, ...BY_ADDRESS })).toEqual({});
      expect(errorsOf({ ...VALID, location: 'address' })).toEqual({
        address: 'Escribe la dirección y elígela de la lista.',
      });
      // Written again after choosing it: the point was of the address chosen.
      expect(errorsOf({ ...VALID, ...BY_ADDRESS, address: 'CALLE ALTA 12, Santander' })).toEqual({
        address: 'Elige una dirección de la lista.',
      });
    });

    it('waits for the address of a corrected point before sending', () => {
      expect(errorsOf({ ...VALID, ...BY_ADDRESS }, true, false, true)).toEqual({
        address: 'Espera a que se encuentre la dirección del punto corregido.',
      });
    });

    it('proposes the other options when CartoCiudad does not answer', () => {
      expect(
        errorsOf({ ...VALID, location: 'address', address: 'calle alta' }, true, true),
      ).toEqual({ address: ADDRESSES_UNAVAILABLE });
      expect(ADDRESSES_UNAVAILABLE).toContain('Pon el punto en el mapa o indica el municipio.');
    });

    it('asks for a point on the map', () => {
      expect(errorsOf({ ...VALID, location: 'map' })).toEqual({
        mapPoint: 'Pulsa en el mapa para poner el punto del aviso.',
      });
      expect(errorsOf({ ...VALID, location: 'map', mapPoint: CALLE_ALTA.point })).toEqual({});
    });

    it('checks only the chosen option, whatever the others hold', () => {
      expect(
        errorsOf({
          ...VALID,
          location: 'map',
          mapPoint: CALLE_ALTA.point,
          zoneName: 'Ninguno',
          address: 'a medias',
          latitude: 'x',
        }),
      ).toEqual({});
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

  describe('municipality of a point', () => {
    const MAP_POINT = { latitude: 43.2, longitude: -4.1 };
    const BY_MAP: Partial<ReportModel> = { ...VALID, location: 'map', mapPoint: MAP_POINT };

    it('is optional, but has to be one of the list when written', () => {
      expect(errorsOf(BY_MAP)).toEqual({});
      expect(errorsOf({ ...BY_MAP, pointZoneName: 'cabuerniga' })).toEqual({});
      expect(errorsOf({ ...BY_MAP, pointZoneName: 'Potes' })).toEqual({
        pointZoneName: 'Elige un municipio de la lista.',
      });
      expect(errorsOf({ ...BY_MAP, pointZoneName: 'Potes' }, false)).toEqual({
        pointZoneName: 'No se han podido cargar los municipios: deja el municipio vacío.',
      });
      // By municipality it is not asked: only the field of that option counts.
      expect(errorsOf({ ...VALID, pointZoneName: 'Potes' })).toEqual({});
    });

    it('goes with the point when written, and only the point when empty', () => {
      const withZone = { ...EMPTY_REPORT, ...BY_MAP, pointZoneName: ' cabuérniga ' };

      expect(toReport('R-1', withZone, zoneCodeOf)).toMatchObject({
        zoneCode: '39014',
        latitude: 43.2,
        longitude: -4.1,
      });
      expect(toReport('R-1', { ...EMPTY_REPORT, ...BY_MAP }, zoneCodeOf)).not.toHaveProperty(
        'zoneCode',
      );
      // By municipality, the field of that option is the one sent.
      expect(
        toReport('R-1', { ...withZone, location: 'zone', zoneName: 'Cabuérniga' }, zoneCodeOf),
      ).toMatchObject({ zoneCode: '39014' });
      // A detection belongs to its incident, which already has a municipality.
      expect(toDetection('R-1', withZone)).not.toHaveProperty('zoneCode');
    });

    it('is proposed from the doorway at the point, only for a structure fire', () => {
      const doorway = {
        label: 'CALLE ALTA 10, Santander',
        point: MAP_POINT,
        doorwayMunicipality: 'Santander',
      };

      expect(proposesZone('STRUCTURE_FIRE')).toBe(true);
      expect(proposesZone('FOREST_FIRE')).toBe(false);
      expect(
        doorwayZoneName('STRUCTURE_FIRE', north(MAP_POINT, ADDRESS_AT_METERS - 1), doorway),
      ).toBe('Santander');
      expect(
        doorwayZoneName('STRUCTURE_FIRE', north(MAP_POINT, ADDRESS_AT_METERS + 1), doorway),
      ).toBeUndefined();
      // The nearest doorway of a forest can be across the boundary.
      expect(doorwayZoneName('FOREST_FIRE', MAP_POINT, doorway)).toBeUndefined();
      // Not a doorway, or no answer.
      expect(
        doorwayZoneName('STRUCTURE_FIRE', MAP_POINT, { label: 'CALLE ALTA', point: MAP_POINT }),
      ).toBeUndefined();
      expect(doorwayZoneName('STRUCTURE_FIRE', MAP_POINT, undefined)).toBeUndefined();
      expect(doorwayZoneName('STRUCTURE_FIRE', undefined, doorway)).toBeUndefined();
    });

    it('keeps the municipality of a doorway chosen in the list', () => {
      expect(chosenAddress('CALLE ALTA 10, Santander', MAP_POINT, 'Santander').anchor).toEqual({
        label: 'CALLE ALTA 10, Santander',
        point: MAP_POINT,
        doorwayMunicipality: 'Santander',
      });
      expect(CALLE_ALTA.anchor).not.toHaveProperty('doorwayMunicipality');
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

  describe('correctedAddress', () => {
    const corrected = north(CALLE_ALTA.point, 300);

    it('takes the doorway found as the address when it is at the point', () => {
      const found = { label: 'CALLE ALTA 40, Santander', point: north(corrected, 60) };

      expect(correctedAddress(CALLE_ALTA, corrected, found)).toEqual({
        label: 'CALLE ALTA 40, Santander',
        point: corrected,
        anchor: found,
        reference: { kind: 'at', label: 'CALLE ALTA 40, Santander' },
      });
    });

    it('says the nearest known address is near when the doorway is not at the point', () => {
      // The doorway is 150 m away; the address chosen, 300 m.
      const found = { label: 'CALLE ALTA 40, Santander', point: north(corrected, 150) };
      expect(correctedAddress(CALLE_ALTA, corrected, found)).toMatchObject({
        label: CALLE_ALTA.label,
        point: corrected,
        reference: { kind: 'near', label: 'CALLE ALTA 40, Santander' },
      });

      // Nothing found: the address chosen, 300 m away.
      expect(correctedAddress(CALLE_ALTA, corrected, undefined).reference).toEqual({
        kind: 'near',
        label: CALLE_ALTA.label,
      });
    });

    it('names no address when none is near the point', () => {
      const far = north(CALLE_ALTA.point, ADDRESS_NEAR_METERS + 50);

      expect(correctedAddress(CALLE_ALTA, far, undefined)).toMatchObject({
        point: far,
        reference: undefined,
      });
      expect(
        correctedAddress(CALLE_ALTA, far, { label: 'Lejos', point: north(far, 800) }).reference,
      ).toBeUndefined();
    });

    it('measures from the last address that was at its point', () => {
      const first = correctedAddress(CALLE_ALTA, corrected, {
        label: 'CALLE ALTA 40, Santander',
        point: corrected,
      });
      // 450 m from the second address, 750 m from the one chosen first.
      const second = north(corrected, 450);

      expect(correctedAddress(first, second, undefined).reference).toEqual({
        kind: 'near',
        label: 'CALLE ALTA 40, Santander',
      });
    });

    it('describes the address near the point, or none', () => {
      const model: ReportModel = { ...EMPTY_REPORT, ...VALID, ...BY_ADDRESS, description: 'Humo' };
      const near = correctedAddress(CALLE_ALTA, corrected, undefined);
      const none = correctedAddress(CALLE_ALTA, north(CALLE_ALTA.point, 900), undefined);

      expect(toReport('R-1', { ...model, chosenAddress: near }, zoneCodeOf).description).toBe(
        'Cerca de: CALLE ALTA 10, Santander. Humo',
      );
      expect(toReport('R-1', { ...model, chosenAddress: none }, zoneCodeOf).description).toBe(
        'Humo',
      );
      expect(
        toReport('R-1', { ...model, chosenAddress: none, description: '' }, zoneCodeOf).description,
      ).toBeUndefined();
      expect(ADDRESS_AT_METERS).toBeLessThan(ADDRESS_NEAR_METERS);
    });
  });

  describe('pointOf', () => {
    const model: ReportModel = {
      ...EMPTY_REPORT,
      ...BY_ADDRESS,
      mapPoint: { latitude: 43.2, longitude: -4.1 },
      latitude: '43,3',
      longitude: '-4',
    };

    it('gives the point of each option, and none by municipality', () => {
      expect(pointOf(model)).toBe(CALLE_ALTA.point);
      expect(pointOf(model, 'map')).toEqual({ latitude: 43.2, longitude: -4.1 });
      expect(pointOf(model, 'coordinates')).toEqual({ latitude: 43.3, longitude: -4 });
      expect(pointOf(model, 'zone')).toBeUndefined();
    });

    it('gives nothing for an address no longer written nor without a point', () => {
      expect(pointOf({ ...model, address: 'otra' })).toBeUndefined();
      expect(pointOf({ ...model, mapPoint: null }, 'map')).toBeUndefined();
      expect(addressPoint('CALLE ALTA 10, Santander', null)).toBeUndefined();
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

    it('sends the point of the address, which goes first in the description', () => {
      const model: ReportModel = {
        ...EMPTY_REPORT,
        ...VALID,
        ...BY_ADDRESS,
        description: ' Humo negro ',
        latitude: '43,1',
        longitude: '-4,2',
      };

      expect(toReport('R-1', model, zoneCodeOf)).toEqual({
        id: 'R-1',
        type: 'FOREST_FIRE',
        severity: 2,
        latitude: 43.4603,
        longitude: -3.811,
        description: 'Dirección: CALLE ALTA 10, Santander. Humo negro',
        occurredAt: undefined,
      });
      expect(
        toReport(
          'R-1',
          { ...model, chosenAddress: chosenAddress('Faro.', CALLE_ALTA.point), address: 'Faro.' },
          zoneCodeOf,
        ).description,
      ).toBe('Dirección: Faro. Humo negro');
      expect(toReport('R-1', { ...model, description: '' }, zoneCodeOf).description).toBe(
        'Dirección: CALLE ALTA 10, Santander.',
      );
      // Only the chosen option: the address is not added to another one.
      expect(toReport('R-1', { ...model, location: 'zone' }, zoneCodeOf).description).toBe(
        'Humo negro',
      );
    });

    it('sends the point of the map', () => {
      const model: ReportModel = {
        ...EMPTY_REPORT,
        ...VALID,
        location: 'map',
        mapPoint: { latitude: 43.2, longitude: -4.1 },
      };

      expect(toReport('R-1', model, zoneCodeOf)).toMatchObject({ latitude: 43.2, longitude: -4.1 });
      expect(toReport('R-1', model, zoneCodeOf)).not.toHaveProperty('zoneCode');
      expect(toDetection('R-1', model)).toEqual({
        id: 'R-1',
        latitude: 43.2,
        longitude: -4.1,
        occurredAt: undefined,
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
      expect(fieldOfDetail('Ubicación desconocida: no existe el municipio 39999', 'zone')).toBe(
        'zoneName',
      );
      expect(fieldOfDetail('Las coordenadas están fuera de Cantabria', 'address')).toBe('address');
      expect(fieldOfDetail('Las coordenadas están fuera de Cantabria', 'map')).toBe('mapPoint');
      expect(
        fieldOfDetail('No hay ninguna regla activa para FOREST_FIRE con gravedad 4', 'zone'),
      ).toBe('severity');
    });

    it('leaves next to the form what it cannot place', () => {
      expect(fieldOfDetail('Los datos del incidente no son válidos', 'zone')).toBeUndefined();
    });

    it('places a municipality the core does not know on the municipality of the point', () => {
      expect(
        fieldOfDetail('Ubicación desconocida: no existe el municipio 39999', 'coordinates'),
      ).toBe('pointZoneName');
      expect(fieldOfDetail('No existe la zona 39999', 'map')).toBe('pointZoneName');
    });
  });
});
