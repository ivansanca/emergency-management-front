import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form } from '@angular/forms/signals';
import type { ApiProblem } from '../../core/api/api-error';
import {
  EMPTY_RESOURCE,
  fieldRejection,
  ResourceModel,
  resourceSchema,
  toResourceRequest,
} from './resource-form';

const MODEL: ResourceModel = {
  id: ' BRP-30 ',
  name: ' Autobomba de Potes ',
  type: 'RURAL_ENGINE',
  zoneName: 'Camaleño',
  available: false,
};

function problem(kind: ApiProblem['kind'], detail: string): ApiProblem {
  return { kind, detail, status: 400, body: {} } as ApiProblem;
}

function errorsOf(values: Partial<ResourceModel>, zonesLoaded = true) {
  return TestBed.runInInjectionContext(() => {
    const resourceForm = form(
      signal({ ...EMPTY_RESOURCE, ...values }),
      resourceSchema({
        zoneCodeOf: (name) => (name === 'Camaleño' ? '39015' : undefined),
        zonesLoaded: () => zonesLoaded,
      }),
    );
    return Object.fromEntries(
      (['id', 'name', 'type', 'zoneName'] as const).map((field) => [
        field,
        resourceForm[field]().errors()[0]?.message,
      ]),
    );
  });
}

describe('resource form', () => {
  it('asks for every field', () => {
    expect(errorsOf({})).toEqual({
      id: 'Escribe el código del recurso.',
      name: 'Escribe el nombre del recurso.',
      type: 'Elige el tipo de recurso.',
      zoneName: 'Escribe el municipio del parque y elígelo de la lista.',
    });
    expect(errorsOf({ id: '  ', name: ' ' })).toMatchObject({
      id: 'Escribe el código del recurso.',
      name: 'Escribe el nombre del recurso.',
    });
  });

  it('takes only a municipality of the list', () => {
    expect(errorsOf(MODEL)).toEqual({
      id: undefined,
      name: undefined,
      type: undefined,
      zoneName: undefined,
    });
    expect(errorsOf({ ...MODEL, zoneName: 'Potes de Arriba' })['zoneName']).toBe(
      'Elige un municipio de la lista.',
    );
    expect(errorsOf({ ...MODEL, zoneName: 'Potes de Arriba' }, false)['zoneName']).toBe(
      'No se han podido cargar los municipios: inténtalo más tarde.',
    );
  });

  it('sends the texts without spaces around and the code of the municipality', () => {
    expect(toResourceRequest(MODEL, '39015')).toEqual({
      id: 'BRP-30',
      name: 'Autobomba de Potes',
      type: 'RURAL_ENGINE',
      zoneCode: '39015',
      available: false,
    });
  });

  it('puts each refusal of the core next to its field, in words of the console', () => {
    expect(fieldRejection(problem('conflict', 'Ya existe el recurso BRP-30'), MODEL)).toEqual({
      field: 'id',
      message: 'Ya existe un recurso con el código BRP-30.',
    });
    expect(fieldRejection(problem('invalid', 'No existe la zona 39999'), MODEL)).toEqual({
      field: 'zoneName',
      message: 'El núcleo no conoce ese municipio: elige otro.',
    });
    expect(
      fieldRejection(problem('invalid', 'No existe el tipo de recurso HOVERCRAFT'), MODEL),
    ).toEqual({ field: 'type', message: 'El núcleo no conoce ese tipo de recurso: elige otro.' });
    expect(fieldRejection(problem('invalid', 'Invalid request content.'), MODEL)).toBeUndefined();
    expect(fieldRejection(problem('unavailable', 'Neo4j no responde'), MODEL)).toBeUndefined();
  });
});
