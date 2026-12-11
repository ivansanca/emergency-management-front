import { HttpResourceRef } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { apiResource, segment } from './api-resource';
import type { DecisionResponse } from './generated/api';

@Injectable({ providedIn: 'root' })
export class RecommendationsApi {
  /**
   * Recommendation for an incident: needs groups it by need of the rule
   * (how many it asks for, how many are assigned and what to send for the
   * rest); recommendations and shortfalls give it as flat lists. After a
   * severity change, the recommendation in its answer can be set on this
   * resource instead of asking again.
   */
  forIncident(incidentId: () => string | undefined): HttpResourceRef<DecisionResponse | undefined> {
    return apiResource<DecisionResponse>(() => {
      const id = incidentId();
      return id ? { url: `/api/incidents/${segment(id)}/recommendations` } : undefined;
    });
  }
}
