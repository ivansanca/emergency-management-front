import { httpResource, HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { DestroyRef, inject } from '@angular/core';
import { CoreAvailability } from './core-availability';

/**
 * A GET to the core as a resource that follows its request signal, and that
 * the «Reintentar» button of the unavailable core notice reloads if it fails.
 * Like httpResource, it must be created in an injection context, such as the
 * field initializers of a component.
 */
export function apiResource<T>(
  request: () => HttpResourceRequest | undefined,
): HttpResourceRef<T | undefined> {
  const resource = httpResource<T>(request);
  const forget = inject(CoreAvailability).track(resource);
  inject(DestroyRef).onDestroy(forget);
  return resource;
}

type QueryValue = string | number | boolean | null | undefined;

/** Query parameters without the empty filters, which the core would read as values. */
export function queryParams(
  filter: Readonly<Record<string, QueryValue>> | undefined,
): Record<string, string | number | boolean> {
  const params: Record<string, string | number | boolean> = {};
  for (const [name, value] of Object.entries(filter ?? {})) {
    if (value !== undefined && value !== null && value !== '') {
      params[name] = value;
    }
  }
  return params;
}

/** A path segment of the API, escaped: ids come from the operator or from other systems. */
export function segment(value: string): string {
  return encodeURIComponent(value);
}
