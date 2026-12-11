import { HttpClient, HttpResourceRef } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, retry, throwError, timer } from 'rxjs';
import { apiProblemOf } from './api-error';
import { apiResource, queryParams, segment } from './api-resource';
import type {
  AssignmentResponse,
  CloseIncidentResponse,
  DetectionAddedResponse,
  DetectionRequest,
  IncidentAcceptedResponse,
  IncidentDetail,
  IncidentEvent,
  operations,
  PageResponseIncidentSummary,
  SeverityChangeResponse,
} from './generated/api';

/** Filters and page of the incident list; the ones left out are not applied. */
export type IncidentFilter = NonNullable<operations['listIncidents']['parameters']['query']>;

/**
 * A report of the operator. The id is created by the console (newId) before
 * the first attempt and kept for every retry and for the confirmation, so
 * the core registers it only once. The core sets the source and the version.
 */
export type NewIncidentReport = Omit<IncidentEvent, 'id' | 'source' | 'schemaVersion'> & {
  readonly id: string;
};

/** A report added to an open incident; its id makes it safe to send again. */
export type NewDetection = Omit<DetectionRequest, 'id'> & { readonly id: string };

export interface RegistrationWait {
  /** How many times to ask again while the incident does not exist yet. */
  readonly attempts: number;
  readonly intervalMs: number;
}

/** About ten seconds: the core registers a report in well under a second. */
const DEFAULT_REGISTRATION_WAIT: RegistrationWait = { attempts: 20, intervalMs: 500 };

const INCIDENTS = '/api/incidents';

@Injectable({ providedIn: 'root' })
export class IncidentsApi {
  private readonly http = inject(HttpClient);

  /** Page of incidents; no request while the filter is undefined. */
  list(
    filter: () => IncidentFilter | undefined,
  ): HttpResourceRef<PageResponseIncidentSummary | undefined> {
    return apiResource<PageResponseIncidentSummary>(() => {
      const current = filter();
      return current ? { url: INCIDENTS, params: queryParams(current) } : undefined;
    });
  }

  /** Incident with its detections and assignments; no request while the id is undefined. */
  detail(id: () => string | undefined): HttpResourceRef<IncidentDetail | undefined> {
    return apiResource<IncidentDetail>(() => {
      const current = id();
      return current ? { url: incidentUrl(current) } : undefined;
    });
  }

  /**
   * Sends a report. The core answers 202 before registering it; whenRegistered
   * waits for it. Without confirmNew, a nearby open incident of the same type
   * makes it fail with the 'nearby-incident' problem and nothing is registered.
   */
  create(report: NewIncidentReport, confirmNew = false): Observable<IncidentAcceptedResponse> {
    return this.http.post<IncidentAcceptedResponse>(INCIDENTS, report, {
      params: confirmNew ? { confirmNew: true } : {},
    });
  }

  /** The incident once the core has registered it: asks again while it answers 404. */
  whenRegistered(
    id: string,
    wait: RegistrationWait = DEFAULT_REGISTRATION_WAIT,
  ): Observable<IncidentDetail> {
    return this.http.get<IncidentDetail>(incidentUrl(id)).pipe(
      retry({
        count: wait.attempts,
        delay: (error: unknown) =>
          apiProblemOf(error)?.kind === 'not-found'
            ? timer(wait.intervalMs)
            : throwError(() => error),
      }),
    );
  }

  /** Adds a report to an open incident, when the operator says it is the same emergency. */
  addDetection(incidentId: string, detection: NewDetection): Observable<DetectionAddedResponse> {
    return this.http.post<DetectionAddedResponse>(
      `${incidentUrl(incidentId)}/detections`,
      detection,
    );
  }

  assign(incidentId: string, resourceId: string): Observable<AssignmentResponse> {
    return this.http.post<AssignmentResponse>(`${incidentUrl(incidentId)}/assignments`, {
      resourceId,
    });
  }

  /** Answers with the incident and its new recommendation. */
  changeSeverity(incidentId: string, severity: number): Observable<SeverityChangeResponse> {
    return this.http.patch<SeverityChangeResponse>(`${incidentUrl(incidentId)}/severity`, {
      severity,
    });
  }

  /** Closes the incident and releases its resources. */
  close(incidentId: string): Observable<CloseIncidentResponse> {
    return this.http.post<CloseIncidentResponse>(`${incidentUrl(incidentId)}/close`, null);
  }
}

function incidentUrl(id: string): string {
  return `${INCIDENTS}/${segment(id)}`;
}
