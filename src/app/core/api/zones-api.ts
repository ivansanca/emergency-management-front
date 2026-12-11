import { HttpResourceRef } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { apiResource } from './api-resource';
import type { ZoneSummary } from './generated/api';

@Injectable({ providedIn: 'root' })
export class ZonesApi {
  /** Municipalities of Cantabria, by name. */
  list(): HttpResourceRef<ZoneSummary[] | undefined> {
    return apiResource<ZoneSummary[]>(() => ({ url: '/api/zones' }));
  }
}
