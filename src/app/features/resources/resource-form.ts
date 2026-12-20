import {
  PathKind,
  required,
  schema,
  SchemaPath,
  SchemaPathRules,
  validate,
} from '@angular/forms/signals';
import type { ApiProblem } from '../../core/api/api-error';
import type { ResourceRequest } from '../../core/api/generated/api';

/** What the operator writes in the new resource dialog. */
export interface ResourceModel {
  /** The code of the resource, which the core uses as its id. */
  readonly id: string;
  readonly name: string;
  /** Code of the resource type, chosen by its name. */
  readonly type: string;
  /** Municipality of the station, written and chosen from the list. */
  readonly zoneName: string;
  readonly available: boolean;
}

export const EMPTY_RESOURCE: ResourceModel = {
  id: '',
  name: '',
  type: '',
  zoneName: '',
  // A new resource usually goes into service at once.
  available: true,
};

export interface ResourceRulesContext {
  readonly zoneCodeOf: (name: string) => string | undefined;
  readonly zonesLoaded: () => boolean;
}

export function resourceSchema(context: ResourceRulesContext) {
  return schema<ResourceModel>((path) => {
    requiredText(path.id, 'Escribe el código del recurso.');
    requiredText(path.name, 'Escribe el nombre del recurso.');
    required(path.type, { message: 'Elige el tipo de recurso.' });
    requiredText(path.zoneName, 'Escribe el municipio del parque y elígelo de la lista.');
    validate(path.zoneName, ({ value }) => {
      if (!value().trim() || context.zoneCodeOf(value())) {
        return undefined;
      }
      return context.zonesLoaded()
        ? { kind: 'unknownZone', message: 'Elige un municipio de la lista.' }
        : {
            kind: 'zonesUnavailable',
            message: 'No se han podido cargar los municipios: inténtalo más tarde.',
          };
    });
  });
}

/** The core refuses blank texts too (@NotBlank): spaces alone are not a value. */
function requiredText(
  field: SchemaPath<string, SchemaPathRules.Supported, PathKind.Child>,
  message: string,
): void {
  required(field, { message });
  validate(field, ({ value }) =>
    value() && !value().trim() ? { kind: 'blank', message } : undefined,
  );
}

export function toResourceRequest(model: ResourceModel, zoneCode: string): ResourceRequest {
  return {
    id: model.id.trim(),
    name: model.name.trim(),
    type: model.type,
    zoneCode,
    available: model.available,
  };
}

/** A refusal of the core that belongs to a field, with the text to show next to it. */
export interface FieldRejection {
  readonly field: 'id' | 'type' | 'zoneName';
  readonly message: string;
}

/**
 * The field a refusal of the core is about. The texts are the console's:
 * those of the core name the codes of the zone or the type, which the
 * operator never sees.
 */
export function fieldRejection(
  problem: ApiProblem,
  model: ResourceModel,
): FieldRejection | undefined {
  if (problem.kind === 'conflict') {
    return { field: 'id', message: `Ya existe un recurso con el código ${model.id.trim()}.` };
  }
  if (problem.kind !== 'invalid') {
    return undefined;
  }
  if (/tipo de recurso/i.test(problem.detail)) {
    return { field: 'type', message: 'El núcleo no conoce ese tipo de recurso: elige otro.' };
  }
  if (/zona|municipio/i.test(problem.detail)) {
    return { field: 'zoneName', message: 'El núcleo no conoce ese municipio: elige otro.' };
  }
  return undefined;
}
