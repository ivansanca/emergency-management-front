import { computed, inject, Injectable, Signal } from '@angular/core';
import { CatalogApi } from '../api/catalog-api';
import type { IncidentTypeSummary, ResourceTypeSummary, SeverityLevel } from '../api/generated/api';
import { UNKNOWN_TYPE, warnUnknownCode } from './unknown-code';

/** A severity as the operator reads it: never the number alone. */
export interface SeverityText {
  /** Scale and number, such as «IGP 2» or «Nivel 3». */
  readonly label: string;
  readonly description: string;
}

/** Scale of a type that is not in the catalog. */
const UNKNOWN_SCALE = 'Gravedad';
const NO_DESCRIPTION = 'Sin descripción';

/**
 * The Spanish names of the codes of the core, from its catalogs, which are
 * loaded once for the whole console. The texts read signals, so in a
 * template they update when the catalog arrives.
 *
 * Until a catalog is loaded, its texts are empty, so that the screen shows
 * nothing rather than a wrong text. Once loaded, a code that is not in it
 * shows a generic text and is warned about in the browser console.
 */
@Injectable({ providedIn: 'root' })
export class Catalog {
  private readonly api = inject(CatalogApi);
  private readonly incidentTypesResource = this.api.incidentTypes();
  private readonly resourceTypesResource = this.api.resourceTypes();

  /** Incident types with active rules, by name: the options of the new report form. */
  readonly incidentTypes = computed(() => this.incidentTypesResource.value() ?? []);
  readonly resourceTypes = computed(() => this.resourceTypesResource.value() ?? []);

  private readonly incidentTypesByCode = indexByCode(this.incidentTypes);
  private readonly resourceTypesByCode = indexByCode(this.resourceTypes);

  /** Both catalogs are loaded. */
  readonly ready = computed(
    () => this.incidentTypesResource.hasValue() && this.resourceTypesResource.hasValue(),
  );

  incidentTypeName(code: string | null | undefined): string {
    if (!this.incidentTypesResource.hasValue()) {
      return '';
    }
    return this.knownIncidentType(code)?.name ?? UNKNOWN_TYPE;
  }

  /** Name of the severity scale of a type: «IGP» or «Nivel». */
  scaleName(code: string | null | undefined): string {
    if (!this.incidentTypesResource.hasValue()) {
      return '';
    }
    return this.knownIncidentType(code)?.scale ?? UNKNOWN_SCALE;
  }

  /** The severity of an incident: «IGP 2» and the description of the rule for that level. */
  severity(code: string | null | undefined, severity: number): SeverityText {
    if (!this.incidentTypesResource.hasValue()) {
      return { label: '', description: '' };
    }
    const type = this.knownIncidentType(code);
    const level = type?.levels?.find((candidate) => candidate.severity === severity);
    if (type && !level) {
      warnUnknownCode('severity level', `${code} ${severity}`);
    }
    return {
      label: `${type?.scale ?? UNKNOWN_SCALE} ${severity}`,
      description: level?.description || NO_DESCRIPTION,
    };
  }

  /** Valid levels of a type, in order, with the rule of each one: the options of a severity change. */
  levels(code: string | null | undefined): readonly SeverityLevel[] {
    if (!this.incidentTypesResource.hasValue()) {
      return [];
    }
    return this.knownIncidentType(code)?.levels ?? [];
  }

  /** Name of the rule the core applies to a type and severity, such as «Incendio forestal - IGP 2». */
  ruleName(code: string | null | undefined, severity: number | null | undefined): string {
    return this.levels(code).find((level) => level.severity === severity)?.ruleName ?? '';
  }

  /** Aerial resources have no road route nor travel time. */
  isAerial(code: string | null | undefined): boolean {
    if (!this.resourceTypesResource.hasValue()) {
      return false;
    }
    return this.find(this.resourceTypesByCode, 'resource type', code)?.aerial ?? false;
  }

  resourceTypeName(code: string | null | undefined): string {
    if (!this.resourceTypesResource.hasValue()) {
      return '';
    }
    const type = this.find(this.resourceTypesByCode, 'resource type', code);
    // A type without a Spanish name in the graph is as good as unknown.
    if (type && !type.name) {
      warnUnknownCode('resource type name', code);
    }
    return type?.name || UNKNOWN_TYPE;
  }

  private knownIncidentType(code: string | null | undefined): IncidentTypeSummary | undefined {
    return this.find(this.incidentTypesByCode, 'incident type', code);
  }

  private find<T>(
    byCode: Signal<ReadonlyMap<string, T>>,
    kind: string,
    code: string | null | undefined,
  ): T | undefined {
    const entry = code ? byCode().get(code) : undefined;
    if (!entry) {
      warnUnknownCode(kind, code);
    }
    return entry;
  }
}

function indexByCode<T extends IncidentTypeSummary | ResourceTypeSummary>(
  entries: Signal<readonly T[]>,
): Signal<ReadonlyMap<string, T>> {
  return computed(() => {
    const byCode = new Map<string, T>();
    for (const entry of entries()) {
      if (entry.code) {
        byCode.set(entry.code, entry);
      }
    }
    return byCode;
  });
}
