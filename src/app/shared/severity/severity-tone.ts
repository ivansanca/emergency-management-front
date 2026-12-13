import { Catalog } from '../../core/catalog/catalog';

/** The severity ramp of the console, from least to most severe. */
export const SEVERITY_TONES = ['ochre', 'amber', 'orange', 'red'] as const;

export type SeverityTone = (typeof SEVERITY_TONES)[number];

/**
 * The colour of a severity within the scale of its type: the lowest level of
 * the type is ochre and the highest red, whatever their numbers (IGP goes
 * from 0 to 3 and the structure fire levels from 1 to 4). A severity outside
 * the levels takes the nearest end. Undefined when the type has no levels.
 */
export function severityTone(
  levels: readonly number[],
  severity: number,
): SeverityTone | undefined {
  if (levels.length === 0) {
    return undefined;
  }
  const sorted = [...new Set(levels)].sort((a, b) => a - b);
  const last = sorted.length - 1;
  const rank = sorted.filter((level) => level < severity).length;
  const position = last === 0 ? 0 : Math.min(rank, last) / last;
  return SEVERITY_TONES[Math.round(position * (SEVERITY_TONES.length - 1))];
}

/** The colour of the severity of an incident within the levels of its type in the catalog. */
export function incidentTone(
  catalog: Catalog,
  type: string | null | undefined,
  severity: number,
): SeverityTone | undefined {
  return severityTone(
    catalog.levels(type).flatMap((level) => level.severity ?? []),
    severity,
  );
}
