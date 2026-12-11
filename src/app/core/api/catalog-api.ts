import { HttpResourceRef } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { apiResource } from './api-resource';
import type { IncidentTypeSummary, ResourceTypeSummary } from './generated/api';

/** The catalogs of the core. Screens use them through Catalog, which loads them once. */
@Injectable({ providedIn: 'root' })
export class CatalogApi {
  /** Incident types with active rules, their scale and their levels in order. */
  incidentTypes(): HttpResourceRef<IncidentTypeSummary[] | undefined> {
    return apiResource<IncidentTypeSummary[]>(() => ({ url: '/api/incident-types' }));
  }

  /** Resource types with their Spanish name and whether they are aerial. */
  resourceTypes(): HttpResourceRef<ResourceTypeSummary[] | undefined> {
    return apiResource<ResourceTypeSummary[]>(() => ({ url: '/api/resource-types' }));
  }
}
