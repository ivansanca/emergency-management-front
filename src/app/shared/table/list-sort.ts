import { Sort } from '@angular/material/sort';

export type SortDirection = 'asc' | 'desc';

/** The order of a list: the one the address asks for, or the usual one of the list. */
export interface ListSort<T extends string> {
  readonly column: T;
  readonly direction: SortDirection;
  /** Asked for in the address; false for the usual order of the list. */
  readonly explicit: boolean;
}

/**
 * The order of the address (`?sort=column&direction=desc`, ascending without
 * a direction), or the usual one when the column is not one of the list.
 */
export function listSort<T extends string>(
  columns: readonly T[],
  usual: { readonly column: T; readonly direction: SortDirection },
  sort: string | undefined,
  direction: string | undefined,
): ListSort<T> {
  const column = columns.find((candidate) => candidate === sort);
  return column
    ? { column, direction: direction === 'desc' ? 'desc' : 'asc', explicit: true }
    : { ...usual, explicit: false };
}

/**
 * The address after a click on a header. Each column goes ascending,
 * descending and back to the usual order, which the header sort gives as no
 * direction. The column of the usual order already shows one direction: from
 * there, its first click goes ascending rather than back to where it is.
 */
export function sortParams<T extends string>(
  clicked: Sort,
  current: ListSort<T>,
): Record<'sort' | 'direction' | 'page', string | null> {
  const usualColumnShown = !current.explicit && clicked.active === current.column;
  if (!clicked.direction && !usualColumnShown) {
    return { sort: null, direction: null, page: null };
  }
  const direction = clicked.direction || 'asc';
  return { sort: clicked.active, direction: direction === 'desc' ? 'desc' : null, page: null };
}
