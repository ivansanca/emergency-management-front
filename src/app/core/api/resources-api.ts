import { HttpClient, HttpResourceRef } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { apiResource, queryParams } from './api-resource';
import type {
  operations,
  ResourceRequest,
  ResourceResponse,
  ResourceSummary,
} from './generated/api';

/** Filters of the resource list; the ones left out are not applied. */
export type ResourceFilter = NonNullable<operations['listResources']['parameters']['query']>;

const RESOURCES = '/api/resources';

@Injectable({ providedIn: 'root' })
export class ResourcesApi {
  private readonly http = inject(HttpClient);

  /** Resources that match the filter; no request while the filter is undefined. */
  list(
    filter: () => ResourceFilter | undefined = () => ({}),
  ): HttpResourceRef<ResourceSummary[] | undefined> {
    return apiResource<ResourceSummary[]>(() => {
      const current = filter();
      return current ? { url: RESOURCES, params: queryParams(current) } : undefined;
    });
  }

  create(resource: ResourceRequest): Observable<ResourceResponse> {
    return this.http.post<ResourceResponse>(RESOURCES, resource);
  }
}
