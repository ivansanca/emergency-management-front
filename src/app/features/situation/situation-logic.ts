import type { IncidentSummary } from '../../core/api/generated/api';

/** The filters of the screen, as they are in the address; empty means all. */
export interface SituationFilter {
  readonly type?: string;
  readonly source?: string;
}

export interface SituationCounts {
  readonly open: number;
  readonly withoutResources: number;
  /** Undefined until the resources arrive. */
  readonly availableResources: number | undefined;
}

export function hasFilter(filter: SituationFilter): boolean {
  return Boolean(filter.type || filter.source);
}

/** The incidents of the type and the source chosen. */
export function filterIncidents<T extends Pick<IncidentSummary, 'type' | 'source'>>(
  incidents: readonly T[],
  filter: SituationFilter,
): T[] {
  return incidents.filter(
    (incident) =>
      (!filter.type || incident.type === filter.type) &&
      (!filter.source || incident.source === filter.source),
  );
}

/**
 * The most recently detected first. An incident without a detection time
 * goes by when it was registered, and those without either go last.
 */
export function byLatestDetection<
  T extends Pick<IncidentSummary, 'id' | 'lastDetectedAt' | 'receivedAt'>,
>(incidents: readonly T[]): T[] {
  const time = (incident: T) =>
    Date.parse(incident.lastDetectedAt ?? incident.receivedAt ?? '') || Number.NEGATIVE_INFINITY;
  return [...incidents].sort((a, b) => time(b) - time(a) || (a.id ?? '').localeCompare(b.id ?? ''));
}

/** Counted over every open incident, whatever the filters. */
export function situationCounts(
  incidents: readonly Pick<IncidentSummary, 'assignedResources'>[],
  availableResources: number | undefined,
): SituationCounts {
  return {
    open: incidents.length,
    withoutResources: incidents.filter((incident) => !incident.assignedResources).length,
    availableResources,
  };
}
