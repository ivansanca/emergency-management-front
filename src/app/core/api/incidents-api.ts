import { HttpClient, HttpResourceRef } from '@angular/common/http';
import { inject, Injectable, ResourceRef } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { EMPTY, expand, map, Observable, reduce, retry, throwError, timer } from 'rxjs';
import { apiProblemOf } from './api-error';
import { apiResource, queryParams, retryable, segment } from './api-resource';
import type {
  AssignmentResponse,
  CloseIncidentResponse,
  DetectionAddedResponse,
  DetectionRequest,
  IncidentAcceptedResponse,
  IncidentDetail,
  IncidentEvent,
  IncidentSummary,
  operations,
  PageResponseIncidentSummary,
  ReleaseResponse,
  SeverityChangeResponse,
} from './generated/api';

/** Filters and page of the incident list; the ones left out are not applied. */
export type IncidentFilter = NonNullable<operations['listIncidents']['parameters']['query']>;

/** The filters alone: allIncidents goes through every page. */
export type IncidentQuery = Omit<IncidentFilter, 'page' | 'size'>;

/** The largest page the core serves (IncidentQueryService.MAX_PAGE_SIZE). */
export const MAX_PAGE_SIZE = 100;

/**
 * A ceiling for a core that kept announcing more pages: 5,000 incidents, far
 * more than the open ones of a region.
 */
const MAX_PAGES = 50;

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

  /**
   * Every incident that matches the filter, asking pages of MAX_PAGE_SIZE
   * until it has them all; no request while the filter is undefined. The
   * core sorts them by their latest detection, and one that moves between
   * two pages while they are asked for would come twice: it is kept once.
   * One that moves the other way is missed until the next reload.
   */
  allIncidents(
    filter: () => IncidentQuery | undefined,
  ): ResourceRef<IncidentSummary[] | undefined> {
    return retryable(
      rxResource({
        params: filter,
        stream: ({ params }) => this.everyPage(params),
      }),
    );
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

  private everyPage(filter: IncidentQuery): Observable<IncidentSummary[]> {
    const page = (number: number) =>
      this.http.get<PageResponseIncidentSummary>(INCIDENTS, {
        params: queryParams({ ...filter, page: number, size: MAX_PAGE_SIZE }),
      });
    return page(0).pipe(
      expand((response) => {
        const next = (response.page ?? 0) + 1;
        const more = (response.items?.length ?? 0) > 0 && next < (response.totalPages ?? 0);
        return more && next < MAX_PAGES ? page(next) : EMPTY;
      }),
      reduce((all, response) => all.concat(response.items ?? []), [] as IncidentSummary[]),
      map(uniqueById),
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

  /**
   * Releases one resource and leaves the incident open. Answers with the
   * recommendation computed after the release, which proposes a replacement
   * if the resource covered a need.
   */
  release(incidentId: string, resourceId: string): Observable<ReleaseResponse> {
    return this.http.post<ReleaseResponse>(
      `${incidentUrl(incidentId)}/assignments/${segment(resourceId)}/release`,
      null,
    );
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

function uniqueById(incidents: IncidentSummary[]): IncidentSummary[] {
  return [...new Map(incidents.map((incident) => [incident.id, incident])).values()];
}

function incidentUrl(id: string): string {
  return `${INCIDENTS}/${segment(id)}`;
}
