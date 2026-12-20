import type { ResourceSummary } from '../../core/api/generated/api';
import { ListSort, SortDirection, listSort } from '../../shared/table/list-sort';
import { pageIndexOf, pageSizeOf } from '../../shared/table/pages';

/**
 * Available, assigned to an incident, or neither: a resource registered as
 * not available, which the core lists with the assigned ones (available=false).
 */
export type ResourceStatus = 'available' | 'assigned' | 'outOfService';

export const RESOURCE_STATUSES: readonly ResourceStatus[] = [
  'available',
  'assigned',
  'outOfService',
];

/** Fixed texts of the console: the status is not a code of the core. */
export const RESOURCE_STATUS_LABELS: Readonly<Record<ResourceStatus, string>> = {
  available: 'Disponible',
  assigned: 'Asignado',
  outOfService: 'Fuera de servicio',
};

export function resourceStatus(resource: ResourceSummary): ResourceStatus {
  if (resource.assignedIncidentId) {
    return 'assigned';
  }
  return resource.available ? 'available' : 'outOfService';
}

export interface ResourceCounts {
  readonly total: number;
  readonly available: number;
  readonly assigned: number;
  readonly outOfService: number;
}

export function resourceCounts(resources: readonly ResourceSummary[]): ResourceCounts {
  const counts = { total: resources.length, available: 0, assigned: 0, outOfService: 0 };
  for (const resource of resources) {
    counts[resourceStatus(resource)]++;
  }
  return counts;
}

export const RESOURCE_SORT_COLUMNS = ['code', 'name', 'type', 'zone', 'status'] as const;
export type ResourceSortColumn = (typeof RESOURCE_SORT_COLUMNS)[number];

/** A resource as a row of the table shows it, with the names already in Spanish. */
export interface ResourceRow {
  readonly code: string;
  readonly name: string;
  readonly type: string;
  readonly aerial: boolean;
  readonly zone: string;
  readonly status: ResourceStatus;
  readonly incidentId: string | undefined;
  /** «Incendio forestal en Cabuérniga»; undefined if the incident is not among the open ones. */
  readonly incidentTitle: string | undefined;
}

const collator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

/**
 * By the column chosen and, between equals, by code: the code is unique, so
 * the order is the same on every reload. The status goes in the order of
 * RESOURCE_STATUSES, from available to out of service.
 */
export function sortResources(
  rows: readonly ResourceRow[],
  column: ResourceSortColumn,
  direction: SortDirection,
): ResourceRow[] {
  const sign = direction === 'asc' ? 1 : -1;
  const compare = (a: ResourceRow, b: ResourceRow) =>
    column === 'status'
      ? RESOURCE_STATUSES.indexOf(a.status) - RESOURCE_STATUSES.indexOf(b.status)
      : collator.compare(a[column], b[column]);
  return [...rows].sort((a, b) => sign * compare(a, b) || collator.compare(a.code, b.code));
}

/** The query parameters of /recursos, as the router gives them. */
export interface ResourceListParams {
  readonly type?: string;
  /** INE code of the municipality of the station. */
  readonly zone?: string;
  readonly availability?: string;
  readonly sort?: string;
  readonly direction?: string;
  /** Counted from 1, as the operator reads it. */
  readonly page?: string;
  readonly size?: string;
}

export interface ResourceListQuery {
  readonly type: string | undefined;
  readonly zone: string | undefined;
  readonly availability: ResourceStatus | undefined;
  readonly sort: ListSort<ResourceSortColumn>;
  /** Counted from 0. */
  readonly page: number;
  readonly size: number;
}

/** By municipality of the station and code, unless the address says otherwise. */
export const USUAL_RESOURCE_SORT = { column: 'zone', direction: 'asc' } as const;

export function resourceListQuery(params: ResourceListParams): ResourceListQuery {
  return {
    type: params.type || undefined,
    zone: params.zone || undefined,
    availability: oneOf(RESOURCE_STATUSES, params.availability),
    sort: listSort(RESOURCE_SORT_COLUMNS, USUAL_RESOURCE_SORT, params.sort, params.direction),
    page: pageIndexOf(params.page),
    size: pageSizeOf(params.size),
  };
}

export function hasResourceFilters(query: ResourceListQuery): boolean {
  return Boolean(query.type || query.zone || query.availability);
}

/** The rows of the page asked for or, past the end, of the last page. */
export function pageOf<T>(
  rows: readonly T[],
  page: number,
  size: number,
): { rows: T[]; page: number } {
  const last = Math.max(0, Math.ceil(rows.length / size) - 1);
  const shown = Math.min(page, last);
  return { rows: rows.slice(shown * size, (shown + 1) * size), page: shown };
}

function oneOf<T extends string>(values: readonly T[], value: string | undefined): T | undefined {
  return values.find((candidate) => candidate === value);
}
