import { applyWhen, required, schema, validate } from '@angular/forms/signals';
import type { NewDetection, NewIncidentReport } from '../../../core/api/incidents-api';
import { madridInstant } from '../../../shared/format/format';
import { CANTABRIA_BOUNDS, GeoPoint, insideCantabria } from '../../../shared/map/cantabria';

export type LocationMode = 'zone' | 'coordinates';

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
  latitude: '',
  longitude: '',
  description: '',
  occurredAt: '',
};

/** A clock running slightly ahead of the computer is not a time in the future. */
const FUTURE_TOLERANCE_MS = 60_000;

const boundFormat = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });

export interface ReportRulesContext {
  /** INE code of the municipality with that name, if there is one. */
  zoneCodeOf(name: string): string | undefined;
  /** False while the municipalities have not arrived. */
  zonesLoaded(): boolean;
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
        validate(zonePath.zoneName, ({ value }) => {
          if (!value().trim() || context.zoneCodeOf(value())) {
            return undefined;
          }
          return context.zonesLoaded()
            ? { kind: 'unknownZone', message: 'Elige un municipio de la lista.' }
            : {
                kind: 'zonesUnavailable',
                message: 'No se han podido cargar los municipios: indica las coordenadas.',
              };
        });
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

/** A number written with a decimal comma or point; undefined if it is not one. */
export function parseDecimal(text: string): number | undefined {
  const normalized = text.trim().replace(/^[−–]/, '-').replace(',', '.');
  if (!/^[-+]?(\d+(\.\d*)?|\.\d+)$/.test(normalized)) {
    return undefined;
  }
  return Number(normalized);
}

/** A municipality name as the operator may write it: without case, accents nor extra spaces. */
export function zoneKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('es')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The request of the core for a valid report. */
export function toReport(
  id: string,
  model: ReportModel,
  zoneCodeOf: (name: string) => string | undefined,
): NewIncidentReport {
  return {
    id,
    type: model.type,
    severity: Number(model.severity),
    ...location(model, zoneCodeOf),
    description: model.description.trim() || undefined,
    occurredAt: madridInstant(model.occurredAt)?.toISOString(),
  };
}

/** The same report, added to an open incident as one more detection. */
export function toDetection(reportId: string, model: ReportModel): NewDetection {
  return {
    id: reportId,
    ...(model.location === 'coordinates' ? coordinates(model) : {}),
    occurredAt: madridInstant(model.occurredAt)?.toISOString(),
  };
}

function location(model: ReportModel, zoneCodeOf: (name: string) => string | undefined) {
  return model.location === 'zone' ? { zoneCode: zoneCodeOf(model.zoneName) } : coordinates(model);
}

function coordinates(model: ReportModel) {
  return { latitude: parseDecimal(model.latitude), longitude: parseDecimal(model.longitude) };
}

/**
 * The field a 400 of the core is about. The core only sends a text, so it is
 * read from it; a text that cannot be placed stays next to the form.
 */
export function fieldOfDetail(
  detail: string,
  location: LocationMode,
): 'severity' | 'zoneName' | 'latitude' | undefined {
  if (location === 'coordinates' && /coordenadas|latitud|longitud/i.test(detail)) {
    return 'latitude';
  }
  if (location === 'zone' && /zona/i.test(detail)) {
    return 'zoneName';
  }
  if (/gravedad|regla activa/i.test(detail)) {
    return 'severity';
  }
  return undefined;
}
