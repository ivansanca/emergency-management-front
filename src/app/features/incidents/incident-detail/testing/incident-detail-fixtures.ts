import type {
  DecisionResponse,
  IncidentDetail,
  IncidentTypeSummary,
  ResourceSummary,
  ResourceTypeSummary,
  SurplusResource,
} from '../../../../core/api/generated/api';

// Data shaped as the core answers for a forest fire in Cabuérniga (taken
// from a real recommendation), trimmed to what the screen shows.

export const INCIDENT_ID = 'INC-1';

export const INCIDENT_TYPES: IncidentTypeSummary[] = [
  {
    code: 'FOREST_FIRE',
    name: 'Incendio forestal',
    scale: 'IGP',
    levels: [
      {
        severity: 0,
        ruleName: 'Incendio forestal - IGP 0',
        description: 'Sin amenaza para personas.',
      },
      {
        severity: 1,
        ruleName: 'Incendio forestal - IGP 1',
        description: 'Amenaza a bienes aislados.',
      },
      {
        severity: 2,
        ruleName: 'Incendio forestal - IGP 2',
        description: 'Amenaza seria a núcleos de población.',
      },
      { severity: 3, ruleName: 'Incendio forestal - IGP 3', description: 'Daños a personas.' },
    ],
  },
];

export const RESOURCE_TYPES: ResourceTypeSummary[] = [
  { code: 'AERIAL_UNIT', name: 'Medio aéreo', aerial: true },
  { code: 'COMMAND_UNIT', name: 'Vehículo de mando', aerial: false },
  { code: 'FOREST_ENGINE', name: 'Autobomba forestal', aerial: false },
  { code: 'RURAL_ENGINE', name: 'Autobomba rural', aerial: false },
  { code: 'WATER_TENDER', name: 'Autobomba nodriza', aerial: false },
];

export function detail(overrides: Partial<IncidentDetail['incident']> = {}): IncidentDetail {
  return {
    incident: {
      id: INCIDENT_ID,
      type: 'FOREST_FIRE',
      severity: 2,
      status: 'ACTIVE',
      source: 'FIRMS',
      description: 'Columna de humo visible desde Renedo',
      zoneCode: '39014',
      zoneName: 'Cabuérniga',
      occurredAt: '2026-11-27T13:40:00Z',
      receivedAt: '2026-11-27T13:42:00Z',
      lastDetectedAt: '2026-11-27T13:55:00Z',
      closedAt: undefined,
      detectionCount: 2,
      assignedResources: 1,
      ...overrides,
    },
    detections: [
      { id: 'D-1', observedAt: '2026-11-27T13:40:00Z', source: 'FIRMS' },
      { id: 'D-2', observedAt: '2026-11-27T13:55:00Z', source: 'MANUAL' },
    ],
    assignments: [
      {
        resourceId: 'BRP-21',
        resourceName: 'Autobomba de primera salida - Parque nº 2 Valdáliga',
        resourceType: 'RURAL_ENGINE',
        assignedAt: '2026-11-27T13:50:00Z',
      },
      {
        resourceId: 'TOR-05',
        resourceName: 'Autobomba nodriza - Parque de Torrelavega',
        resourceType: 'WATER_TENDER',
        assignedAt: '2026-11-27T13:45:00Z',
        releasedAt: '2026-11-27T13:52:00Z',
      },
    ],
  };
}

export function closedDetail(): IncidentDetail {
  const closed = detail({
    status: 'CLOSED',
    closedAt: '2026-11-27T15:10:00Z',
    assignedResources: 0,
  });
  return {
    ...closed,
    assignments: closed.assignments?.map((assignment) => ({
      ...assignment,
      releasedAt: assignment.releasedAt ?? '2026-11-27T15:10:00Z',
    })),
  };
}

/** Resources assigned now to any incident: one of them to this one. */
export const ASSIGNED_RESOURCES: ResourceSummary[] = [
  {
    id: 'BRP-21',
    name: 'Autobomba de primera salida - Parque nº 2 Valdáliga',
    type: 'RURAL_ENGINE',
    available: false,
    zoneName: 'Valdáliga',
    assignedIncidentId: INCIDENT_ID,
  },
  {
    id: 'SAN-01',
    name: 'Autobomba urbana - Parque de Santander',
    type: 'URBAN_ENGINE',
    available: false,
    zoneName: 'Santander',
    assignedIncidentId: 'INC-2',
  },
];

const ROUTE_FROM_INCIDENT = ['Cabuérniga', 'Ruente', 'Cabezón de la Sal', 'Valdáliga'];

/**
 * A covered need (command unit), one with resources still to send and not
 * enough of them (engines), and an aerial one (helicopter).
 */
export function recommendation(): DecisionResponse {
  return {
    incidentId: INCIDENT_ID,
    incidentType: 'FOREST_FIRE',
    severity: 2,
    ruleApplied: 'Incendio forestal - IGP 2: … Necesidades: 4 x FOREST_ENGINE/RURAL_ENGINE',
    recommendations: [],
    shortfalls: [],
    needs: [
      {
        label: 'AERIAL_UNIT',
        resourceTypes: ['AERIAL_UNIT'],
        quantity: 1,
        assigned: 0,
        recommendations: [
          {
            resourceId: 'DELTA-ROMEO',
            name: 'Helicóptero del 112',
            type: 'AERIAL_UNIT',
            reason: 'Medio aéreo con base en Santander. Se moviliza sin cálculo de ruta.',
            zoneName: 'Santander',
            route: [],
          },
        ],
      },
      {
        label: 'COMMAND_UNIT',
        resourceTypes: ['COMMAND_UNIT'],
        quantity: 1,
        assigned: 1,
        recommendations: [],
      },
      {
        label: 'FOREST_ENGINE/RURAL_ENGINE',
        resourceTypes: ['FOREST_ENGINE', 'RURAL_ENGINE'],
        quantity: 4,
        assigned: 1,
        recommendations: [
          {
            resourceId: 'BRP-22',
            name: 'Autobomba de segunda salida - Parque nº 2 Valdáliga',
            type: 'RURAL_ENGINE',
            reason: 'Ruta: Cabuérniga → Ruente → Cabezón de la Sal → Valdáliga.',
            zoneName: 'Valdáliga',
            distanceKm: 24.5,
            travelTimeMinutes: 28.5,
            route: ROUTE_FROM_INCIDENT,
          },
        ],
      },
    ],
  };
}

/**
 * After lowering the severity: the engine assigned now is left over, and so
 * is a resource without a type that the detail does not name.
 */
export function recommendationWithSurplus(): DecisionResponse {
  return {
    ...recommendation(),
    surplus: [
      { resourceId: 'BRP-21', resourceType: 'RURAL_ENGINE', assignedAt: '2026-11-27T13:50:00Z' },
      // The core sends null for a resource without a type; the generated types only say optional.
      { resourceId: 'OLD-7', resourceType: null } as unknown as SurplusResource,
    ],
  };
}
