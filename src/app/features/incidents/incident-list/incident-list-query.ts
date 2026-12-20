import type { IncidentSource, IncidentStatus } from '../../../core/api/generated/api';
import type { IncidentFilter } from '../../../core/api/incidents-api';
import { INCIDENT_SOURCE_LABELS, INCIDENT_STATUS_LABELS } from '../../../core/catalog/fixed-labels';
import { madridDay } from '../../../shared/format/format';
import { ListSort, listSort } from '../../../shared/table/list-sort';
import { pageIndexOf, pageSizeOf } from '../../../shared/table/pages';

/**
 * The columns the core sorts by, by their name in its sort parameter. Not
 * the source: the core does not sort by it, and the filter is there for it.
 */
export const INCIDENT_SORT_COLUMNS = [
  'severity',
  'zoneName',
  'status',
  'detectionCount',
  'assignedResources',
  'lastDetectedAt',
  'closedAt',
] as const;

export type IncidentSortColumn = (typeof INCIDENT_SORT_COLUMNS)[number];

/** The most severe first, whatever the scale of each type. */
export const USUAL_INCIDENT_SORT = { column: 'severity', direction: 'desc' } as const;

/** The query parameters of /incidentes, as the router gives them. */
export interface IncidentListParams {
  readonly status?: string;
  readonly type?: string;
  readonly source?: string;
  /** INE code of the municipality. */
  readonly zone?: string;
  /** Days in Madrid, as a date input gives them: «2026-11-27». */
  readonly from?: string;
  readonly to?: string;
  /** A column of INCIDENT_SORT_COLUMNS, ascending unless the direction is desc. */
  readonly sort?: string;
  readonly direction?: string;
  /** Counted from 1, as the operator reads it. */
  readonly page?: string;
  readonly size?: string;
}

/** The list asked for, with what the address may say wrong left out. */
export interface IncidentListQuery {
  readonly status: IncidentStatus | undefined;
  readonly type: string | undefined;
  readonly source: IncidentSource | undefined;
  readonly zone: string | undefined;
  readonly from: string | undefined;
  readonly to: string | undefined;
  readonly sort: ListSort<IncidentSortColumn>;
  /** Counted from 0, as the core counts it. */
  readonly page: number;
  readonly size: number;
}

export function incidentListQuery(params: IncidentListParams): IncidentListQuery {
  return {
    status: knownCode(INCIDENT_STATUS_LABELS, params.status),
    type: params.type || undefined,
    source: knownCode(INCIDENT_SOURCE_LABELS, params.source),
    zone: params.zone || undefined,
    from: params.from && madridDay(params.from) ? params.from : undefined,
    to: params.to && madridDay(params.to) ? params.to : undefined,
    sort: listSort(INCIDENT_SORT_COLUMNS, USUAL_INCIDENT_SORT, params.sort, params.direction),
    page: pageIndexOf(params.page),
    size: pageSizeOf(params.size),
  };
}

export function hasFilters(query: IncidentListQuery): boolean {
  return Boolean(
    query.status || query.type || query.source || query.zone || query.from || query.to,
  );
}

/** The core refuses an interval that ends before it starts: it is not asked for. */
export function intervalError(query: IncidentListQuery): string | undefined {
  return query.from && query.to && query.from > query.to
    ? 'La fecha «Hasta» es anterior a «Desde».'
    : undefined;
}

/**
 * The request of the core: the whole days chosen, from the first instant of
 * «from» to the last of «to» in Madrid, and the order, also the usual one,
 * which the core does not apply by itself. Undefined while the interval is wrong.
 */
export function incidentFilter(query: IncidentListQuery): IncidentFilter | undefined {
  if (intervalError(query)) {
    return undefined;
  }
  return {
    status: query.status,
    type: query.type,
    source: query.source,
    zoneCode: query.zone,
    from: query.from ? madridDay(query.from)?.start.toISOString() : undefined,
    to: query.to ? madridDay(query.to)?.end.toISOString() : undefined,
    sort: `${query.sort.column},${query.sort.direction}`,
    page: query.page,
    size: query.size,
  };
}

function knownCode<T extends string>(
  labels: Readonly<Record<T, string>>,
  code: string | undefined,
): T | undefined {
  return code && Object.hasOwn(labels, code) ? (code as T) : undefined;
}
