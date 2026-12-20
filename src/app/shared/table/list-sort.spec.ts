import { listSort, sortParams } from './list-sort';

const COLUMNS = ['severity', 'zoneName', 'closedAt'] as const;
type Column = (typeof COLUMNS)[number];
const USUAL = { column: 'severity' as Column, direction: 'desc' as const };

describe('list sort', () => {
  it('reads the order of the address, or the usual one', () => {
    expect(listSort(COLUMNS, USUAL, 'zoneName', undefined)).toEqual({
      column: 'zoneName',
      direction: 'asc',
      explicit: true,
    });
    expect(listSort(COLUMNS, USUAL, 'closedAt', 'desc')).toEqual({
      column: 'closedAt',
      direction: 'desc',
      explicit: true,
    });
    expect(listSort(COLUMNS, USUAL, 'source', 'desc')).toEqual({ ...USUAL, explicit: false });
    expect(listSort(COLUMNS, USUAL, undefined, undefined)).toEqual({ ...USUAL, explicit: false });
  });

  it('goes ascending, descending and back to the usual order', () => {
    const usual = listSort(COLUMNS, USUAL, undefined, undefined);
    const ascending = listSort(COLUMNS, USUAL, 'zoneName', undefined);
    const descending = listSort(COLUMNS, USUAL, 'zoneName', 'desc');

    expect(sortParams({ active: 'zoneName', direction: 'asc' }, usual)).toEqual({
      sort: 'zoneName',
      direction: null,
      page: null,
    });
    expect(sortParams({ active: 'zoneName', direction: 'desc' }, ascending)).toEqual({
      sort: 'zoneName',
      direction: 'desc',
      page: null,
    });
    expect(sortParams({ active: 'zoneName', direction: '' }, descending)).toEqual({
      sort: null,
      direction: null,
      page: null,
    });
  });

  it('takes the column of the usual order ascending on its first click', () => {
    const usual = listSort(COLUMNS, USUAL, undefined, undefined);
    const explicitDescending = listSort(COLUMNS, USUAL, 'severity', 'desc');

    // The header goes from descending to no order: the list starts the cycle instead.
    expect(sortParams({ active: 'severity', direction: '' }, usual)).toEqual({
      sort: 'severity',
      direction: null,
      page: null,
    });
    expect(sortParams({ active: 'severity', direction: '' }, explicitDescending)).toEqual({
      sort: null,
      direction: null,
      page: null,
    });
  });
});
