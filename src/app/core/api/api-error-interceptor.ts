import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, tap, throwError } from 'rxjs';
import { toApiError } from './api-error';
import { CoreAvailability } from './core-availability';

export const API_PREFIX = '/api/';

/**
 * Turns every error response of the core into an ApiError and keeps the
 * availability up to date. Only an unavailable core is shown globally: every
 * other error goes back to whoever made the request (the form shows a 400,
 * the new report dialog handles the nearby incident 409…).
 */
export const apiErrorInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith(API_PREFIX)) {
    return next(request);
  }
  const availability = inject(CoreAvailability);

  return next(request).pipe(
    tap((event) => {
      if (event instanceof HttpResponse) {
        availability.markAvailable();
      }
    }),
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse)) {
        return throwError(() => error);
      }
      const apiError = toApiError(error);
      if (apiError.problem.kind === 'unavailable') {
        availability.markUnavailable();
      } else {
        // Any other error is an answer of the core: it is there.
        availability.markAvailable();
      }
      return throwError(() => apiError);
    }),
  );
};
