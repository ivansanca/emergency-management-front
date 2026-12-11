import type { IncidentSource, IncidentStatus } from '../api/generated/api';
import { warnUnknownCode } from './unknown-code';

// The only names that are not in the catalog of the core: they are enums of
// the contract. Typed by the generated enums, so a new value in the contract
// does not compile until it has a name here.

export const INCIDENT_STATUS_LABELS: Readonly<Record<IncidentStatus, string>> = {
  ACTIVE: 'Activo',
  CLOSED: 'Cerrado',
};

export const INCIDENT_SOURCE_LABELS: Readonly<Record<IncidentSource, string>> = {
  MANUAL: 'Operador del 112',
  FIRMS: 'Satélite (NASA FIRMS)',
  SENSOR: 'Sensor',
};

export function incidentStatusLabel(status: string | null | undefined): string {
  return labelOf(INCIDENT_STATUS_LABELS, 'incident status', status) ?? 'Estado desconocido';
}

export function incidentSourceLabel(source: string | null | undefined): string {
  return labelOf(INCIDENT_SOURCE_LABELS, 'incident source', source) ?? 'Origen desconocido';
}

function labelOf(
  labels: Readonly<Record<string, string>>,
  kind: string,
  code: string | null | undefined,
): string | undefined {
  // Only own keys: a code such as "toString" must not find a prototype member.
  if (code && Object.hasOwn(labels, code)) {
    return labels[code];
  }
  warnUnknownCode(kind, code);
  return undefined;
}
