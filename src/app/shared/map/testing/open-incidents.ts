import type { IncidentSummary } from '../../../core/api/generated/api';

// Open incidents as GET /api/incidents?status=ACTIVE gives them, against the
// municipalities of the new incident fixtures (Cabuérniga, Camaleño, Santander…).

/** By satellite, with its own coordinates and two resources. */
export const FOREST_FIRE_CABUERNIGA: IncidentSummary = {
  id: 'INC-1',
  type: 'FOREST_FIRE',
  severity: 2,
  status: 'ACTIVE',
  source: 'FIRMS',
  zoneCode: '39014',
  zoneName: 'Cabuérniga',
  latitude: 43.2301,
  longitude: -4.2987,
  receivedAt: '2026-11-27T13:20:00Z',
  lastDetectedAt: '2026-11-27T13:55:00Z',
  detectionCount: 3,
  assignedResources: 2,
};

/** Reported by municipality: without coordinates, and without resources yet. */
export const STRUCTURE_FIRE_SANTANDER: IncidentSummary = {
  id: 'INC-2',
  type: 'STRUCTURE_FIRE',
  severity: 1,
  status: 'ACTIVE',
  source: 'MANUAL',
  zoneCode: '39075',
  zoneName: 'Santander',
  receivedAt: '2026-11-27T13:50:00Z',
  lastDetectedAt: '2026-11-27T13:58:00Z',
  detectionCount: 1,
  assignedResources: 0,
};

/** From a sensor, the most severe, detected the longest ago. */
export const FOREST_FIRE_CAMALENO: IncidentSummary = {
  id: 'INC-3',
  type: 'FOREST_FIRE',
  severity: 3,
  status: 'ACTIVE',
  source: 'SENSOR',
  zoneCode: '39015',
  zoneName: 'Camaleño',
  latitude: 43.1702,
  longitude: -4.7101,
  receivedAt: '2026-11-27T12:00:00Z',
  lastDetectedAt: '2026-11-27T12:30:00Z',
  detectionCount: 1,
  assignedResources: 1,
};

/** Neither coordinates nor a known municipality: only in the list. */
export const FOREST_FIRE_NOWHERE: IncidentSummary = {
  id: 'INC-4',
  type: 'FOREST_FIRE',
  severity: 0,
  status: 'ACTIVE',
  source: 'MANUAL',
  zoneCode: '39999',
  zoneName: 'Villanueva',
  receivedAt: '2026-11-27T13:00:00Z',
  lastDetectedAt: '2026-11-27T13:00:00Z',
  detectionCount: 1,
  assignedResources: 0,
};

/** In the order the core does not guarantee across pages. */
export const OPEN_INCIDENTS: IncidentSummary[] = [
  FOREST_FIRE_CAMALENO,
  FOREST_FIRE_CABUERNIGA,
  FOREST_FIRE_NOWHERE,
  STRUCTURE_FIRE_SANTANDER,
];
