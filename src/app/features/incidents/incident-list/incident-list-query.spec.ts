import {
  hasFilters,
  incidentFilter,
  incidentListQuery,
  intervalError,
} from './incident-list-query';

describe('incident list query', () => {
  it('reads every filter and the page of the address', () => {
    const query = incidentListQuery({
      status: 'CLOSED',
      type: 'FOREST_FIRE',
      source: 'FIRMS',
      zone: '39014',
      from: '2026-11-01',
      to: '2026-11-27',
      sort: 'closedAt',
      direction: 'desc',
      page: '3',
      size: '50',
    });

    expect(query).toEqual({
      status: 'CLOSED',
      type: 'FOREST_FIRE',
      source: 'FIRMS',
      zone: '39014',
      from: '2026-11-01',
      to: '2026-11-27',
      sort: { column: 'closedAt', direction: 'desc', explicit: true },
      page: 2,
      size: 50,
    });
    expect(hasFilters(query)).toBe(true);
  });

  it('leaves out what the core would refuse', () => {
    const query = incidentListQuery({
      status: 'ARCHIVED',
      source: 'toString',
      from: 'ayer',
      to: '2026-02-30',
      sort: 'source',
      page: '-1',
      size: '1000',
    });

    expect(query).toEqual({
      status: undefined,
      type: undefined,
      source: undefined,
      zone: undefined,
      from: undefined,
      to: undefined,
      sort: { column: 'severity', direction: 'desc', explicit: false },
      page: 0,
      size: 20,
    });
    expect(hasFilters(query)).toBe(false);
  });

  it('asks for whole days in Madrid', () => {
    const query = incidentListQuery({ from: '2026-11-01', to: '2026-11-27', page: '2' });

    expect(incidentFilter(query)).toEqual({
      status: undefined,
      type: undefined,
      source: undefined,
      zoneCode: undefined,
      from: '2026-10-31T23:00:00.000Z',
      to: '2026-11-27T22:59:59.999Z',
      sort: 'severity,desc',
      page: 1,
      size: 20,
    });
  });

  it('does not ask for an interval that ends before it starts', () => {
    const query = incidentListQuery({ from: '2026-11-27', to: '2026-11-01' });

    expect(intervalError(query)).toBe('La fecha «Hasta» es anterior a «Desde».');
    expect(incidentFilter(query)).toBeUndefined();
    expect(intervalError(incidentListQuery({ from: '2026-11-27', to: '2026-11-27' }))).toBe(
      undefined,
    );
  });
});
