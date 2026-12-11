import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { apiErrorInterceptor } from '../api/api-error-interceptor';
import type { IncidentTypeSummary, ResourceTypeSummary } from '../api/generated/api';
import { Catalog } from './catalog';
import { resetUnknownCodeWarnings } from './unknown-code';

const INCIDENT_TYPES: IncidentTypeSummary[] = [
  {
    code: 'STRUCTURE_FIRE',
    name: 'Incendio estructural',
    scale: 'Nivel',
    levels: [
      {
        severity: 1,
        ruleName: 'Incendio estructural - nivel 1',
        description: 'Sin riesgo inminente.',
      },
      { severity: 3, ruleName: 'Incendio estructural - nivel 3', description: '' },
    ],
  },
  {
    code: 'FOREST_FIRE',
    name: 'Incendio forestal',
    scale: 'IGP',
    levels: [
      {
        severity: 2,
        ruleName: 'Incendio forestal - IGP 2',
        description: 'Amenaza seria a núcleos de población.',
      },
    ],
  },
];

const RESOURCE_TYPES: ResourceTypeSummary[] = [
  { code: 'AERIAL_UNIT', name: 'Medio aéreo', aerial: true },
  { code: 'RURAL_ENGINE', name: 'Autobomba rural', aerial: false },
  { code: 'NEW_TYPE', aerial: false },
];

describe('Catalog', () => {
  let catalog: Catalog;
  let httpTesting: HttpTestingController;
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    resetUnknownCodeWarnings();
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
    catalog = TestBed.inject(Catalog);
  });

  afterEach(() => {
    httpTesting.verify();
    warn.mockRestore();
  });

  async function load() {
    TestBed.tick();
    httpTesting.expectOne('/api/incident-types').flush(INCIDENT_TYPES);
    httpTesting.expectOne('/api/resource-types').flush(RESOURCE_TYPES);
    await TestBed.inject(ApplicationRef).whenStable();
  }

  it('loads both catalogs once for every use', async () => {
    await load();

    expect(TestBed.inject(Catalog)).toBe(catalog);
    catalog.incidentTypeName('FOREST_FIRE');
    TestBed.tick();
    httpTesting.expectNone(() => true);
    expect(catalog.ready()).toBe(true);
    expect(catalog.incidentTypes().map((type) => type.code)).toEqual([
      'STRUCTURE_FIRE',
      'FOREST_FIRE',
    ]);
    expect(catalog.resourceTypes()).toEqual(RESOURCE_TYPES);
  });

  it('gives empty texts and no warnings until the catalogs arrive', () => {
    TestBed.tick();

    expect(catalog.ready()).toBe(false);
    expect(catalog.incidentTypes()).toEqual([]);
    expect(catalog.resourceTypes()).toEqual([]);
    expect(catalog.incidentTypeName('FOREST_FIRE')).toBe('');
    expect(catalog.scaleName('FOREST_FIRE')).toBe('');
    expect(catalog.severity('FOREST_FIRE', 2)).toEqual({ label: '', description: '' });
    expect(catalog.resourceTypeName('AERIAL_UNIT')).toBe('');
    expect(warn).not.toHaveBeenCalled();

    httpTesting.match(() => true);
  });

  it('names incident types and their scale', async () => {
    await load();

    expect(catalog.incidentTypeName('FOREST_FIRE')).toBe('Incendio forestal');
    expect(catalog.incidentTypeName('STRUCTURE_FIRE')).toBe('Incendio estructural');
    expect(catalog.scaleName('FOREST_FIRE')).toBe('IGP');
    expect(catalog.scaleName('STRUCTURE_FIRE')).toBe('Nivel');
  });

  it('gives a severity as its scale and number with the description of its level', async () => {
    await load();

    expect(catalog.severity('FOREST_FIRE', 2)).toEqual({
      label: 'IGP 2',
      description: 'Amenaza seria a núcleos de población.',
    });
    expect(catalog.severity('STRUCTURE_FIRE', 1)).toEqual({
      label: 'Nivel 1',
      description: 'Sin riesgo inminente.',
    });
  });

  it('names resource types in Spanish', async () => {
    await load();

    expect(catalog.resourceTypeName('AERIAL_UNIT')).toBe('Medio aéreo');
    expect(catalog.resourceTypeName('RURAL_ENGINE')).toBe('Autobomba rural');
  });

  it('gives the levels of a type and the rule of each one', async () => {
    expect(catalog.levels('FOREST_FIRE')).toEqual([]);
    expect(catalog.isAerial('AERIAL_UNIT')).toBe(false);

    await load();

    expect(catalog.levels('STRUCTURE_FIRE').map((level) => level.severity)).toEqual([1, 3]);
    expect(catalog.levels('FLOOD')).toEqual([]);
    expect(catalog.ruleName('FOREST_FIRE', 2)).toBe('Incendio forestal - IGP 2');
    expect(catalog.ruleName('FOREST_FIRE', 4)).toBe('');
    expect(catalog.ruleName('FOREST_FIRE', undefined)).toBe('');
  });

  it('says whether a resource type is aerial', async () => {
    await load();

    expect(catalog.isAerial('AERIAL_UNIT')).toBe(true);
    expect(catalog.isAerial('RURAL_ENGINE')).toBe(false);
    expect(catalog.isAerial('SUBMARINE')).toBe(false);
  });

  it('never shows an unknown code, and warns once about it', async () => {
    await load();

    expect(catalog.incidentTypeName('FLOOD')).toBe('Tipo desconocido');
    expect(catalog.incidentTypeName('FLOOD')).toBe('Tipo desconocido');
    expect(catalog.scaleName('FLOOD')).toBe('Gravedad');
    expect(catalog.severity('FLOOD', 1)).toEqual({
      label: 'Gravedad 1',
      description: 'Sin descripción',
    });
    expect(catalog.resourceTypeName('SUBMARINE')).toBe('Tipo desconocido');

    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('incident type code "FLOOD"'));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('resource type code "SUBMARINE"'));
  });

  it('gives the generic text when there is no code', async () => {
    await load();

    expect(catalog.incidentTypeName(undefined)).toBe('Tipo desconocido');
    expect(catalog.resourceTypeName(null)).toBe('Tipo desconocido');
  });

  it('treats a resource type without a Spanish name as unknown', async () => {
    await load();

    expect(catalog.resourceTypeName('NEW_TYPE')).toBe('Tipo desconocido');
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('resource type name code "NEW_TYPE"'),
    );
  });

  it('keeps the scale of a known type for a level it does not have', async () => {
    await load();

    expect(catalog.severity('FOREST_FIRE', 4)).toEqual({
      label: 'IGP 4',
      description: 'Sin descripción',
    });
    expect(catalog.severity('STRUCTURE_FIRE', 3)).toEqual({
      label: 'Nivel 3',
      description: 'Sin descripción',
    });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"FOREST_FIRE 4"'));
  });

  it('skips entries of the catalog without a code', async () => {
    TestBed.tick();
    httpTesting
      .expectOne('/api/incident-types')
      .flush([{ name: 'Sin código', scale: 'Nivel' }, INCIDENT_TYPES[1]]);
    httpTesting.expectOne('/api/resource-types').flush([]);
    await TestBed.inject(ApplicationRef).whenStable();

    expect(catalog.incidentTypeName('FOREST_FIRE')).toBe('Incendio forestal');
    expect(catalog.incidentTypeName('')).toBe('Tipo desconocido');
  });
});
