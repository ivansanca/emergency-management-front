import { applyWhen, required, schema, validate } from '@angular/forms/signals';
import type { NewDetection, NewIncidentReport } from '../../../core/api/incidents-api';
import { madridInstant } from '../../../shared/format/format';
import type { PointAddress } from '../../../core/geocoding/address-search';
import {
  CANTABRIA_BOUNDS,
  distanceMeters,
  GeoPoint,
  insideCantabria,
} from '../../../shared/map/cantabria';

/** The four ways of giving the place, in the order of the form. Only the chosen one is sent. */
export type LocationMode = 'zone' | 'address' | 'map' | 'coordinates';

/** What the description says of the place: the address at the point sent, or one near it. */
export interface AddressReference {
  readonly kind: 'at' | 'near';
  readonly label: string;
}

/** An address of CartoCiudad chosen in the list, with its point (corrected on the map, maybe). */
export interface ChosenAddress {
  /** The text of the field: the address chosen or the one found for the point corrected. */
  readonly label: string;
  /** The point sent. */
  readonly point: GeoPoint;
  /** The last address known to be at its point, to tell how far a corrected point is from it. */
  readonly anchor: PointAddress;
  /** What goes in the description; nothing when no address is near the point sent. */
  readonly reference: AddressReference | undefined;
}

/**
 * The doorway CartoCiudad gives for a point is the nearest one, even hundreds
 * of metres away: within this distance it is taken as the address of the point.
 */
export const ADDRESS_AT_METERS = 100;

/** Up to this distance an address still says where the point is, as «Cerca de». */
export const ADDRESS_NEAR_METERS = 500;

/** The address chosen in the list, at its own point; a doorway brings its municipality. */
export function chosenAddress(
  label: string,
  point: GeoPoint,
  doorwayMunicipality?: string,
): ChosenAddress {
  const anchor: PointAddress = doorwayMunicipality
    ? { label, point, doorwayMunicipality }
    : { label, point };
  return { label, point, anchor, reference: { kind: 'at', label } };
}

/**
 * The types whose municipality the console proposes from the nearest
 * doorway: a building on fire is that doorway, in its municipality. Not a
 * forest fire, whose nearest doorway can be across the boundary.
 */
const ZONE_FROM_DOORWAY_TYPES: ReadonlySet<string> = new Set(['STRUCTURE_FIRE']);

/**
 * The municipality the console proposes for a point, as CartoCiudad names
 * it: the one of the nearest doorway when the type allows it and the doorway
 * is at the point (ADDRESS_AT_METERS, as for «Dirección»). Undefined otherwise.
 */
export function doorwayZoneName(
  type: string,
  point: GeoPoint | undefined,
  doorway: PointAddress | undefined,
): string | undefined {
  if (!ZONE_FROM_DOORWAY_TYPES.has(type) || !point || !doorway?.doorwayMunicipality) {
    return undefined;
  }
  return distanceMeters(point, doorway.point) <= ADDRESS_AT_METERS
    ? doorway.doorwayMunicipality
    : undefined;
}

/** Whether the console proposes a municipality for this type, so it asks for the doorway. */
export function proposesZone(type: string): boolean {
  return ZONE_FROM_DOORWAY_TYPES.has(type);
}

/**
 * The address after the operator moved its point, with the doorway CartoCiudad
 * found for the new point (none if it found none or did not answer). The
 * description never names an address that is not at the point sent: one
 * close enough is the address; otherwise the nearest known one, the doorway
 * or the last address at its point, goes as «Cerca de» if it is within
 * ADDRESS_NEAR_METERS; and with none that close, nothing.
 */
export function correctedAddress(
  chosen: ChosenAddress,
  point: GeoPoint,
  found: PointAddress | undefined,
): ChosenAddress {
  if (found && distanceMeters(point, found.point) <= ADDRESS_AT_METERS) {
    return {
      label: found.label,
      point,
      anchor: found,
      reference: { kind: 'at', label: found.label },
    };
  }
  const near = [found, chosen.anchor]
    .filter((address): address is PointAddress => address !== undefined)
    .map((address) => ({ address, distance: distanceMeters(point, address.point) }))
    .filter(({ distance }) => distance <= ADDRESS_NEAR_METERS)
    .sort((a, b) => a.distance - b.distance)[0];
  return {
    ...chosen,
    point,
    reference: near ? { kind: 'near', label: near.address.label } : undefined,
  };
}

/**
 * What the operator writes, as the controls hold it: text, so that a field
 * can be empty and a coordinate can be written with a decimal comma. It is
 * turned into the request of the core only when it is sent.
 */
export interface ReportModel {
  /** Code of the incident type, or empty. */
  readonly type: string;
  /** Number of the level, or empty. */
  readonly severity: string;
  readonly location: LocationMode;
  readonly zoneName: string;
  /**
   * The municipality of a point (address, map or coordinates), optional: sent
   * with the point so that the core does not take the one whose capital is
   * closest, which near a boundary can be the next one.
   */
  readonly pointZoneName: string;
  /** What is written in the address field. */
  readonly address: string;
  /** The address chosen in the list; it counts while the field still says it. */
  readonly chosenAddress: ChosenAddress | null;
  /** The point put on the map of the option Mapa. */
  readonly mapPoint: GeoPoint | null;
  readonly latitude: string;
  readonly longitude: string;
  readonly description: string;
  /** Date and time on a clock in Madrid, as a datetime-local input gives it, or empty. */
  readonly occurredAt: string;
}

export const EMPTY_REPORT: ReportModel = {
  type: '',
  severity: '',
  location: 'zone',
  zoneName: '',
  pointZoneName: '',
  address: '',
  chosenAddress: null,
  mapPoint: null,
  latitude: '',
  longitude: '',
  description: '',
  occurredAt: '',
};

/** A clock running slightly ahead of the computer is not a time in the future. */
const FUTURE_TOLERANCE_MS = 60_000;

const boundFormat = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });

/** CartoCiudad does not answer: the other options do not need it. */
export const ADDRESSES_UNAVAILABLE =
  'No se pueden buscar direcciones porque CartoCiudad no responde. ' +
  'Pon el punto en el mapa o indica el municipio.';

export interface ReportRulesContext {
  /** INE code of the municipality with that name, if there is one. */
  zoneCodeOf(name: string): string | undefined;
  /** False while the municipalities have not arrived. */
  zonesLoaded(): boolean;
  /** CartoCiudad did not answer the last search of an address. */
  addressSearchFailed(): boolean;
  /** The address of a corrected point is being asked: sending now could name another one. */
  addressPending(): boolean;
  /** Epoch milliseconds. */
  now(): number;
}

/** What has to hold for a report to be sent, with the texts for the operator. */
export function reportSchema(context: ReportRulesContext) {
  return schema<ReportModel>((path) => {
    required(path.type, { message: 'Elige el tipo de incendio.' });
    required(path.severity, { message: 'Elige la gravedad.' });

    applyWhen(
      path,
      ({ valueOf }) => valueOf(path.location) === 'zone',
      (zonePath) => {
        required(zonePath.zoneName, { message: 'Escribe el municipio y elígelo de la lista.' });
        validate(zonePath.zoneName, ({ value }) =>
          zoneError(value(), context, 'indica las coordenadas'),
        );
      },
    );

    applyWhen(
      path,
      ({ valueOf }) => valueOf(path.location) !== 'zone',
      (pointPath) => {
        validate(pointPath.pointZoneName, ({ value }) =>
          zoneError(value(), context, 'deja el municipio vacío'),
        );
      },
    );

    applyWhen(
      path,
      ({ valueOf }) => valueOf(path.location) === 'address',
      (addressPath) => {
        required(addressPath.address, { message: 'Escribe la dirección y elígela de la lista.' });
        validate(addressPath.address, ({ value, valueOf }) => {
          if (value().trim() && context.addressPending()) {
            return {
              kind: 'addressPending',
              message: 'Espera a que se encuentre la dirección del punto corregido.',
            };
          }
          if (!value().trim() || addressPoint(value(), valueOf(addressPath.chosenAddress))) {
            return undefined;
          }
          return context.addressSearchFailed()
            ? { kind: 'addressesUnavailable', message: ADDRESSES_UNAVAILABLE }
            : { kind: 'unknownAddress', message: 'Elige una dirección de la lista.' };
        });
      },
    );

    applyWhen(
      path,
      ({ valueOf }) => valueOf(path.location) === 'map',
      (mapPath) => {
        validate(mapPath.mapPoint, ({ value }) =>
          value()
            ? undefined
            : { kind: 'noPoint', message: 'Pulsa en el mapa para poner el punto del aviso.' },
        );
      },
    );

    applyWhen(
      path,
      ({ valueOf }) => valueOf(path.location) === 'coordinates',
      (coordinatesPath) => {
        required(coordinatesPath.latitude, { message: 'Escribe la latitud.' });
        required(coordinatesPath.longitude, { message: 'Escribe la longitud.' });
        validate(coordinatesPath.latitude, ({ value }) =>
          coordinateError(value(), {
            name: 'latitud',
            example: '43,2',
            min: CANTABRIA_BOUNDS.minLatitude,
            max: CANTABRIA_BOUNDS.maxLatitude,
          }),
        );
        validate(coordinatesPath.longitude, ({ value }) =>
          coordinateError(value(), {
            name: 'longitud',
            example: '-4,1',
            min: CANTABRIA_BOUNDS.minLongitude,
            max: CANTABRIA_BOUNDS.maxLongitude,
          }),
        );
      },
    );

    validate(path.occurredAt, ({ value }) => {
      if (!value()) {
        return undefined;
      }
      const instant = madridInstant(value());
      if (!instant) {
        return { kind: 'invalidTime', message: 'Escribe una fecha y una hora válidas.' };
      }
      return instant.getTime() > context.now() + FUTURE_TOLERANCE_MS
        ? { kind: 'futureTime', message: 'La hora de ocurrencia no puede ser posterior a ahora.' }
        : undefined;
    });
  });
}

/** A municipality written that is not one of the list; empty is for required. */
function zoneError(text: string, context: ReportRulesContext, otherwise: string) {
  if (!text.trim() || context.zoneCodeOf(text)) {
    return undefined;
  }
  return context.zonesLoaded()
    ? { kind: 'unknownZone', message: 'Elige un municipio de la lista.' }
    : {
        kind: 'zonesUnavailable',
        message: `No se han podido cargar los municipios: ${otherwise}.`,
      };
}

interface CoordinateLimits {
  readonly name: string;
  readonly example: string;
  readonly min: number;
  readonly max: number;
}

function coordinateError(text: string, limits: CoordinateLimits) {
  if (!text.trim()) {
    return undefined;
  }
  const value = parseDecimal(text);
  if (value === undefined) {
    return {
      kind: 'notANumber',
      message: `Escribe la ${limits.name} en grados decimales, por ejemplo ${limits.example}.`,
    };
  }
  if (value < limits.min || value > limits.max) {
    return {
      kind: 'outsideCantabria',
      message: `Fuera de Cantabria: la ${limits.name} tiene que estar entre ${boundFormat.format(limits.min)} y ${boundFormat.format(limits.max)}.`,
    };
  }
  return undefined;
}

/** A coordinate as the operator writes it: decimal comma and four decimals (about 10 m). */
export function formatCoordinate(value: number): string {
  return value.toFixed(4).replace('.', ',');
}

/** The coordinates of the form, if both are valid and inside Cantabria. */
export function validCoordinates(model: ReportModel): GeoPoint | undefined {
  const latitude = parseDecimal(model.latitude);
  const longitude = parseDecimal(model.longitude);
  if (latitude === undefined || longitude === undefined) {
    return undefined;
  }
  const point = { latitude, longitude };
  return insideCantabria(point) ? point : undefined;
}

/** The point of the chosen address, while the field still says that address. */
export function addressPoint(address: string, chosen: ChosenAddress | null): GeoPoint | undefined {
  return chosen && chosen.label === address ? chosen.point : undefined;
}

/** The point the report would send with an option; none by municipality. */
export function pointOf(
  model: ReportModel,
  mode: LocationMode = model.location,
): GeoPoint | undefined {
  switch (mode) {
    case 'address':
      return addressPoint(model.address, model.chosenAddress);
    case 'map':
      return model.mapPoint ?? undefined;
    case 'coordinates':
      return validCoordinates(model);
    default:
      return undefined;
  }
}

/** A number written with a decimal comma or point; undefined if it is not one. */
export function parseDecimal(text: string): number | undefined {
  const normalized = text.trim().replace(/^[−–]/, '-').replace(',', '.');
  if (!/^[-+]?(\d+(\.\d*)?|\.\d+)$/.test(normalized)) {
    return undefined;
  }
  return Number(normalized);
}

/**
 * The request of the core for a valid report: only the place of the chosen
 * option. A point goes with its municipality when there is one: the core
 * takes the municipality from the code and measures from the point.
 */
export function toReport(
  id: string,
  model: ReportModel,
  zoneCodeOf: (name: string) => string | undefined,
): NewIncidentReport {
  const pointZone = model.pointZoneName.trim() ? zoneCodeOf(model.pointZoneName) : undefined;
  return {
    id,
    type: model.type,
    severity: Number(model.severity),
    ...(model.location === 'zone'
      ? { zoneCode: zoneCodeOf(model.zoneName) }
      : { ...(pointZone ? { zoneCode: pointZone } : {}), ...coordinates(model) }),
    description: description(model),
    occurredAt: madridInstant(model.occurredAt)?.toISOString(),
  };
}

/** The same report, added to an open incident as one more detection; by municipality, without a point. */
export function toDetection(reportId: string, model: ReportModel): NewDetection {
  return {
    id: reportId,
    ...coordinates(model),
    occurredAt: madridInstant(model.occurredAt)?.toISOString(),
  };
}

function coordinates(model: ReportModel) {
  const point = pointOf(model);
  return point ? { latitude: point.latitude, longitude: point.longitude } : {};
}

/**
 * The core has no field for an address: it goes first in the description,
 * so that whoever reads the incident knows where it was reported. Only one
 * at the point sent, or near it as «Cerca de».
 */
function description(model: ReportModel): string | undefined {
  const written = model.description.trim();
  const reference = model.location === 'address' ? model.chosenAddress?.reference : undefined;
  if (!reference) {
    return written || undefined;
  }
  const prefix = reference.kind === 'at' ? 'Dirección' : 'Cerca de';
  const address = `${prefix}: ${reference.label.replace(/\.$/, '')}.`;
  return written ? `${address} ${written}` : address;
}

const LOCATION_FIELD = {
  address: 'address',
  map: 'mapPoint',
  coordinates: 'latitude',
} as const;

/**
 * The field a 400 of the core is about. The core only sends a text, so it is
 * read from it; a text that cannot be placed stays next to the form.
 */
export function fieldOfDetail(
  detail: string,
  location: LocationMode,
): 'severity' | 'zoneName' | 'pointZoneName' | 'address' | 'mapPoint' | 'latitude' | undefined {
  if (location !== 'zone' && /coordenadas|latitud|longitud/i.test(detail)) {
    return LOCATION_FIELD[location];
  }
  if (/zona|municipio|ubicación desconocida/i.test(detail)) {
    return location === 'zone' ? 'zoneName' : 'pointZoneName';
  }
  if (/gravedad|regla activa/i.test(detail)) {
    return 'severity';
  }
  return undefined;
}
