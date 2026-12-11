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

  list(filter: () => ResourceFilter = () => ({})): HttpResourceRef<ResourceSummary[] | undefined> {
    return apiResource<ResourceSummary[]>(() => ({
      url: RESOURCES,
      params: queryParams(filter()),
    }));
  }

  create(resource: ResourceRequest): Observable<ResourceResponse> {
    return this.http.post<ResourceResponse>(RESOURCES, resource);
  }
}
