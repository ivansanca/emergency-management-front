import type { IncidentSummary } from '../api/generated/api';
import { Catalog } from './catalog';

/** «Incendio forestal en Cabuérniga», or the type alone when the municipality is unknown. */
export function incidentTitle(
  catalog: Catalog,
  incident: Pick<IncidentSummary, 'type' | 'zoneName'>,
): string {
  const typeName = catalog.incidentTypeName(incident.type);
  return incident.zoneName ? `${typeName} en ${incident.zoneName}` : typeName;
}
