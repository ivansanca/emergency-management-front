import type { IncidentSummary, ZoneSummary } from '../../core/api/generated/api';
import { Catalog } from '../../core/catalog/catalog';
import { incidentTitle } from '../../core/catalog/incident-title';
import { incidentTone, SeverityTone } from '../severity/severity-tone';
import type { GeoPoint } from './cantabria';

/** Where an incident is drawn. */
export interface IncidentPosition extends GeoPoint {
  /** At the capital of its municipality, because it was reported without coordinates. */
  readonly approximate: boolean;
}

/** A marker as the map draws it, without anything of Leaflet. */
export interface MapMarker extends IncidentPosition {
  readonly id: string;
  /** Inside the marker, next to its colour: the number of the level. */
  readonly label: string;
  readonly tone: SeverityTone | undefined;
  /** For screen readers and the tooltip: «Incendio forestal en Cabuérniga, IGP 2». */
  readonly name: string;
}

/** The capital of each municipality by its INE code, for the incidents reported by municipality. */
export function capitalsByZone(zones: readonly ZoneSummary[]): ReadonlyMap<string, GeoPoint> {
  const capitals = new Map<string, GeoPoint>();
  for (const zone of zones) {
    if (zone.ineCode && isCoordinate(zone.latitude) && isCoordinate(zone.longitude)) {
      capitals.set(zone.ineCode, { latitude: zone.latitude, longitude: zone.longitude });
    }
  }
  return capitals;
}

/**
 * Its own coordinates or, without them, the capital of its municipality.
 * Undefined when neither is known: the incident is only in the list.
 */
export function incidentPosition(
  incident: Pick<IncidentSummary, 'latitude' | 'longitude' | 'zoneCode'>,
  capitals: ReadonlyMap<string, GeoPoint>,
): IncidentPosition | undefined {
  if (isCoordinate(incident.latitude) && isCoordinate(incident.longitude)) {
    return { latitude: incident.latitude, longitude: incident.longitude, approximate: false };
  }
  const capital = incident.zoneCode ? capitals.get(incident.zoneCode) : undefined;
  return capital ? { ...capital, approximate: true } : undefined;
}

/** A marker for every incident that has a position. */
export function incidentMarkers(
  incidents: readonly IncidentSummary[],
  capitals: ReadonlyMap<string, GeoPoint>,
  catalog: Catalog,
): MapMarker[] {
  return incidents.flatMap((incident) => {
    const position = incidentPosition(incident, capitals);
    if (!position || !incident.id) {
      return [];
    }
    const severity = incident.severity ?? 0;
    return [
      {
        ...position,
        id: incident.id,
        label: String(severity),
        tone: incidentTone(catalog, incident.type, severity),
        name: `${incidentTitle(catalog, incident)}, ${catalog.severity(incident.type, severity).label}`,
      },
    ];
  });
}

function isCoordinate(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
