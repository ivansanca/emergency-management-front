import { httpResource, HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { DestroyRef, inject, linkedSignal, Resource, Signal } from '@angular/core';
import { CoreAvailability, RetryableRead } from './core-availability';

/**
 * A GET to the core as a resource that follows its request signal, and that
 * the «Reintentar» button of the unavailable core notice reloads if it fails.
 * Like httpResource, it must be created in an injection context, such as the
 * field initializers of a component.
 */
export function apiResource<T>(
  request: () => HttpResourceRequest | undefined,
): HttpResourceRef<T | undefined> {
  return retryable(httpResource<T>(request));
}

/**
 * A read that the «Reintentar» button of the unavailable core notice reloads
 * if it fails, for as long as whoever created it lives. Injection context.
 */
export function retryable<R extends RetryableRead>(read: R): R {
  const forget = inject(CoreAvailability).track(read);
  inject(DestroyRef).onDestroy(forget);
  return read;
}

/**
 * The last value a resource got for the same key. A reload keeps the data on
 * screen while it is under way and also when it fails, because value() throws
 * once a resource is in error; the unavailable core notice already says that
 * the data may be old. A new key, such as another incident, starts empty.
 */
export function lastValueOf<T>(
  resource: Resource<T | undefined>,
  key: () => unknown,
): Signal<T | undefined> {
  return linkedSignal<{ key: unknown; value: T | undefined }, T | undefined>({
    source: () => ({ key: key(), value: resource.hasValue() ? resource.value() : undefined }),
    computation: (current, previous) =>
      current.value ??
      (previous && previous.source.key === current.key ? previous.value : undefined),
  });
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
