import { HttpErrorResponse } from '@angular/common/http';
import type { NearbyIncident, Problem } from './generated/api';

/**
 * No connection (0), the development proxy cannot reach the core (502, 504)
 * or the core cannot reach Neo4j or Kafka (503).
 */
const UNAVAILABLE_STATUSES: ReadonlySet<number> = new Set([0, 502, 503, 504]);

interface ProblemFields {
  readonly status: number;
  /** Text for the operator: the detail of the core or, without one, a generic text. */
  readonly detail: string;
  /** The Problem Details body as the core sent it; empty when there was none. */
  readonly body: Problem;
}

/** An error response of the core, by what the caller has to do with it. */
export type ApiProblem =
  | (ProblemFields & { readonly kind: 'unavailable' })
  | (ProblemFields & { readonly kind: 'invalid' })
  | (ProblemFields & { readonly kind: 'not-found' })
  | (ProblemFields & {
      readonly kind: 'nearby-incident';
      /** Id of the report that was not registered, to add it to the nearby incident. */
      readonly reportId: string;
      readonly nearbyIncident: NearbyIncident;
    })
  | (ProblemFields & { readonly kind: 'conflict' })
  | (ProblemFields & { readonly kind: 'unexpected' });

export type ApiProblemKind = ApiProblem['kind'];

const GENERIC_DETAIL: Readonly<Record<ApiProblemKind, string>> = {
  unavailable: 'El núcleo no está disponible.',
  invalid: 'Los datos enviados no son válidos.',
  'not-found': 'No se ha encontrado lo que se buscaba.',
  'nearby-incident': 'Hay un incidente abierto del mismo tipo cerca.',
  conflict: 'La operación no es posible en el estado actual.',
  unexpected: 'El núcleo ha respondido con un error inesperado.',
};

/**
 * What every request to the core fails with, instead of an HttpErrorResponse.
 * It is an Error so that resources keep it as it is in their error signal.
 */
export class ApiError extends Error {
  override readonly name = 'ApiError';

  constructor(readonly problem: ApiProblem) {
    super(problem.detail);
  }
}

/** The error of a request to the core, or undefined if it failed for another reason. */
export function apiProblemOf(error: unknown): ApiProblem | undefined {
  return error instanceof ApiError ? error.problem : undefined;
}

export function toApiError(response: HttpErrorResponse): ApiError {
  const body = problemBody(response.error);
  const status = response.status;
  const kind = kindOf(status, body);
  const detail = nonBlank(body.detail) ?? GENERIC_DETAIL[kind];

  if (kind === 'nearby-incident') {
    const nearby = body as NearbyIncidentBody;
    return new ApiError({
      kind,
      status,
      detail,
      body,
      reportId: nearby.reportId,
      nearbyIncident: nearby.nearbyIncident,
    });
  }
  return new ApiError({ kind, status, detail, body });
}

interface NearbyIncidentBody extends Problem {
  readonly reportId: string;
  readonly nearbyIncident: NearbyIncident;
}

function kindOf(status: number, body: Problem): ApiProblemKind {
  if (UNAVAILABLE_STATUSES.has(status)) {
    return 'unavailable';
  }
  switch (status) {
    case 400:
      return 'invalid';
    case 404:
      return 'not-found';
    case 409:
      return isNearbyIncident(body) ? 'nearby-incident' : 'conflict';
    default:
      return 'unexpected';
  }
}

function isNearbyIncident(body: Problem): body is NearbyIncidentBody {
  const candidate = body as Partial<NearbyIncidentBody>;
  return typeof candidate.reportId === 'string' && isPlainObject(candidate.nearbyIncident);
}

/** The parsed JSON body; a text body, a network error event or no body give an empty one. */
function problemBody(error: unknown): Problem {
  return isPlainObject(error) ? (error as Problem) : {};
}

function isPlainObject(value: unknown): value is object {
  return (
    typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype
  );
}

function nonBlank(text: string | undefined): string | undefined {
  return text?.trim() ? text : undefined;
}
