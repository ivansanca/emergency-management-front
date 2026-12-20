import type { ResourceSummary } from '../../core/api/generated/api';
import {
  hasResourceFilters,
  pageOf,
  resourceCounts,
  resourceListQuery,
  ResourceRow,
  resourceStatus,
  sortResources,
} from './resource-list';

function row(code: string, overrides: Partial<ResourceRow> = {}): ResourceRow {
  return {
    code,
    name: `Recurso ${code}`,
    type: 'Autobomba rural',
    aerial: false,
    zone: 'Santander',
    status: 'available',
    incidentId: undefined,
    incidentTitle: undefined,
    ...overrides,
  };
}

describe('resource list', () => {
  const available: ResourceSummary = { id: 'A', available: true };
  const assigned: ResourceSummary = { id: 'B', available: false, assignedIncidentId: 'INC-1' };
  const outOfService: ResourceSummary = { id: 'C', available: false };

  it('tells available, assigned and out of service apart', () => {
    expect(resourceStatus(available)).toBe('available');
    expect(resourceStatus(assigned)).toBe('assigned');
    expect(resourceStatus(outOfService)).toBe('outOfService');
  });

  it('counts each status', () => {
    expect(resourceCounts([available, assigned, outOfService, { ...available, id: 'D' }])).toEqual({
      total: 4,
      available: 2,
      assigned: 1,
      outOfService: 1,
    });
  });

  it('sorts by the column chosen and then by code, with numbers in order', () => {
    const rows = [
      row('BRP-10', { zone: 'Torrelavega' }),
      row('BRP-9', { zone: 'Cabuérniga' }),
      row('BRP-2', { zone: 'Torrelavega' }),
      row('BRP-1', { zone: 'cabuerniga' }),
    ];

    expect(sortResources(rows, 'zone', 'asc').map((r) => r.code)).toEqual([
      'BRP-1',
      'BRP-9',
      'BRP-2',
      'BRP-10',
    ]);
    // Descending by municipality, still by code between equals.
    expect(sortResources(rows, 'zone', 'desc').map((r) => r.code)).toEqual([
      'BRP-2',
      'BRP-10',
      'BRP-1',
      'BRP-9',
    ]);
  });

  it('sorts the statuses from available to out of service', () => {
    const rows = [
      row('A', { status: 'outOfService' }),
      row('B', { status: 'assigned' }),
      row('C', { status: 'available' }),
    ];

    expect(sortResources(rows, 'status', 'asc').map((r) => r.code)).toEqual(['C', 'B', 'A']);
    expect(sortResources(rows, 'status', 'desc').map((r) => r.code)).toEqual(['A', 'B', 'C']);
  });

  it('reads the address, by municipality and code unless it says otherwise', () => {
    expect(resourceListQuery({})).toEqual({
      type: undefined,
      zone: undefined,
      availability: undefined,
      sort: { column: 'zone', direction: 'asc', explicit: false },
      page: 0,
      size: 20,
    });
    const query = resourceListQuery({
      type: 'RURAL_ENGINE',
      zone: '39075',
      availability: 'outOfService',
      sort: 'name',
      direction: 'desc',
      page: '2',
      size: '100',
    });
    expect(query).toEqual({
      type: 'RURAL_ENGINE',
      zone: '39075',
      availability: 'outOfService',
      sort: { column: 'name', direction: 'desc', explicit: true },
      page: 1,
      size: 100,
    });
    expect(hasResourceFilters(query)).toBe(true);
    expect(resourceListQuery({ availability: 'broken', sort: 'aerial' })).toMatchObject({
      availability: undefined,
      sort: { column: 'zone', direction: 'asc', explicit: false },
    });
  });

  it('gives the page asked for, or the last one past the end', () => {
    const codes = Array.from({ length: 45 }, (_, index) => index);

    expect(pageOf(codes, 1, 20)).toEqual({ rows: codes.slice(20, 40), page: 1 });
    expect(pageOf(codes, 7, 20)).toEqual({ rows: codes.slice(40), page: 2 });
    expect(pageOf([], 3, 20)).toEqual({ rows: [], page: 0 });
  });
});
