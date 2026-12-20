import type { IncidentDetail } from '../../../core/api/generated/api';

const alternatives = new Intl.ListFormat('es', { type: 'disjunction' });

/**
 * One name for the resource types that can cover a need, from their Spanish
 * names: the words they share at the start go once («Autobomba forestal o
 * rural»), and otherwise the names are listed («Medio aéreo o vehículo de
 * mando»).
 */
export function alternativesName(names: readonly string[]): string {
  if (names.length <= 1) {
    return names[0] ?? '';
  }
  const words = names.map((name) => name.split(' '));
  const shortest = Math.min(...words.map((nameWords) => nameWords.length));
  let shared = 0;
  while (
    shared < shortest - 1 &&
    words.every((nameWords) => nameWords[shared] === words[0][shared])
  ) {
    shared++;
  }
  const prefix = words[0].slice(0, shared).join(' ');
  const rests = words.map((nameWords, index) => {
    const rest = nameWords.slice(shared).join(' ');
    return index === 0 && !prefix ? rest : lowerFirst(rest);
  });
  return [prefix, alternatives.format(rests)].filter(Boolean).join(' ');
}

/**
 * The route as the resource travels it, from its station to the incident.
 * The core gives it from the incident; if it ever comes the other way, it is
 * left as it is.
 */
export function routeText(route: readonly string[] | undefined, incidentZone?: string): string {
  if (!route?.length) {
    return '';
  }
  const fromIncident = route[0] === incidentZone && route.at(-1) !== incidentZone;
  return (fromIncident ? [...route].reverse() : route).join(' › ');
}

export type HistoryKind = 'detection' | 'assignment' | 'release';

export interface HistoryEntry {
  readonly kind: HistoryKind;
  readonly at: string;
  /** Source of a detection, or name of the resource. */
  readonly subject: string | undefined;
}

// At the same instant, what happened later in the flow goes first.
const ORDER_AT_SAME_TIME: Readonly<Record<HistoryKind, number>> = {
  release: 0,
  assignment: 1,
  detection: 2,
};

/** Detections, assignments and releases of an incident, from the most recent. */
export function incidentHistory(detail: IncidentDetail): HistoryEntry[] {
  const entries: HistoryEntry[] = [];
  for (const detection of detail.detections ?? []) {
    const at = detection.observedAt ?? detection.receivedAt;
    if (at) {
      entries.push({ kind: 'detection', at, subject: detection.source });
    }
  }
  for (const assignment of detail.assignments ?? []) {
    if (assignment.assignedAt) {
      entries.push({
        kind: 'assignment',
        at: assignment.assignedAt,
        subject: assignment.resourceName,
      });
    }
    if (assignment.releasedAt) {
      entries.push({
        kind: 'release',
        at: assignment.releasedAt,
        subject: assignment.resourceName,
      });
    }
  }
  return entries.sort(
    (a, b) =>
      Date.parse(b.at) - Date.parse(a.at) ||
      ORDER_AT_SAME_TIME[a.kind] - ORDER_AT_SAME_TIME[b.kind],
  );
}

/** What the operator reads after closing an incident. */
export function closedText(releasedResources: number | undefined): string {
  if (!releasedResources) {
    return 'Incidente cerrado. No tenía recursos asignados.';
  }
  return releasedResources === 1
    ? 'Incidente cerrado. Se ha liberado 1 recurso.'
    : `Incidente cerrado. Se han liberado ${releasedResources} recursos.`;
}

/** Heading of the resources left over in a recommendation. */
export function surplusTitle(count: number): string {
  return count === 1 ? 'Sobra 1 recurso' : `Sobran ${count} recursos`;
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLocaleLowerCase('es') + text.slice(1);
}
