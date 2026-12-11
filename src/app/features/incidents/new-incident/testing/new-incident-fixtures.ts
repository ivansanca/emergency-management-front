import type {
  IncidentTypeSummary,
  NearbyIncident,
  ZoneSummary,
} from '../../../../core/api/generated/api';
import { INCIDENT_TYPES as DETAIL_INCIDENT_TYPES } from '../../incident-detail/testing/incident-detail-fixtures';

export { RESOURCE_TYPES } from '../../incident-detail/testing/incident-detail-fixtures';

/** Both types of the core, each with its own scale. */
export const INCIDENT_TYPES: IncidentTypeSummary[] = [
  {
    code: 'STRUCTURE_FIRE',
    name: 'Incendio estructural',
    scale: 'Nivel',
    levels: [
      {
        severity: 1,
        ruleName: 'Incendio estructural - nivel 1',
        description: 'Sin riesgo inminente.',
      },
      { severity: 2, ruleName: 'Incendio estructural - nivel 2', description: 'Riesgo inminente.' },
    ],
  },
  ...DETAIL_INCIDENT_TYPES,
];

/** A few municipalities of Cantabria, as GET /api/zones gives them. */
export const ZONES: ZoneSummary[] = [
  { ineCode: '39014', name: 'Cabuérniga', latitude: 43.2259, longitude: -4.2911 },
  { ineCode: '39015', name: 'Camaleño', latitude: 43.1667, longitude: -4.7167 },
  { ineCode: '39075', name: 'Santander', latitude: 43.4623, longitude: -3.81 },
  { ineCode: '39080', name: 'San Vicente de la Barquera', latitude: 43.3845, longitude: -4.3995 },
  { ineCode: '39052', name: 'Pesquera', latitude: 43.0858, longitude: -4.0758 },
  { ineCode: '39070', name: 'San Pedro del Romeral', latitude: 43.1132, longitude: -3.8225 },
];

export const NEARBY_INCIDENT: NearbyIncident = {
  incidentId: 'INC-7',
  type: 'FOREST_FIRE',
  severity: 2,
  source: 'FIRMS',
  detectionCount: 3,
  distanceMeters: 850,
  lastDetectedAt: '2026-11-27T13:55:00Z',
};

/** The 409 of the core for a report near an open incident of the same type. */
export function nearbyProblem(reportId: string, nearby: NearbyIncident = NEARBY_INCIDENT) {
  return {
    status: 409,
    title: 'Incidente cercano',
    detail: `Ya hay un incidente FOREST_FIRE abierto a ${nearby.distanceMeters} m.`,
    reportId,
    nearbyIncident: nearby,
  };
}
