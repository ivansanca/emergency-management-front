import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import {
  AddressCandidate,
  AddressSearch,
  addressZoom,
  CARTOCIUDAD_GEOCODER,
} from './address-search';

const CANDIDATES_URL = `${CARTOCIUDAD_GEOCODER}/candidates`;
const FIND_URL = `${CARTOCIUDAD_GEOCODER}/find`;
const REVERSE_URL = `${CARTOCIUDAD_GEOCODER}/reverseGeocode`;

/** A street of Santander: CartoCiudad gives its point only with find. */
const STREET = {
  id: '390750000174',
  type: 'callejero',
  address: 'CALLE ALTA, Santander',
  province: 'Cantabria',
  muni: 'Santander',
  lat: 0,
  lng: 0,
};

describe('AddressSearch', () => {
  let search: AddressSearch;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    search = TestBed.inject(AddressSearch);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('asks for addresses of Cantabria, without municipalities', async () => {
    const found = firstValueFrom(search.candidates('calle alta'));

    const request = httpTesting.expectOne((candidate) => candidate.url === CANDIDATES_URL);
    expect(request.request.params.get('q')).toBe('calle alta');
    expect(request.request.params.get('limit')).toBe('8');
    expect(request.request.params.get('provincia_filter')).toBe('Cantabria');
    expect(request.request.params.get('no_process')).toBe('municipio');
    request.flush([
      STREET,
      {
        id: '06.39.075_390750004265',
        type: 'portal',
        address: 'CALLE ALTA 10, Santander',
        muni: 'Santander',
        lat: 43.4603,
        lng: -3.811,
      },
    ]);

    expect(await found).toEqual([
      { id: STREET.id, type: 'callejero', label: 'CALLE ALTA, Santander', point: undefined },
      {
        id: '06.39.075_390750004265',
        type: 'portal',
        label: 'CALLE ALTA 10, Santander',
        point: { latitude: 43.4603, longitude: -3.811 },
        // Only a doorway brings its municipality: a building is in one.
        doorwayMunicipality: 'Santander',
      },
    ]);
  });

  it('leaves out places outside the rectangle of the core and incomplete answers', async () => {
    const found = firstValueFrom(search.candidates('alta'));

    httpTesting
      .expectOne((request) => request.url === CANDIDATES_URL)
      .flush([
        { id: 'FAR', type: 'portal', address: 'CALLE ALTA 3, Madrid', lat: 40.4, lng: -3.7 },
        { id: 'NO-TYPE', address: 'Sin tipo', lat: 43.4, lng: -3.8 },
        { id: 'NO-POINT', type: 'toponimo', address: 'Faro', lat: null, lng: null },
      ]);

    expect(await found).toEqual([
      { id: 'NO-POINT', type: 'toponimo', label: 'Faro', point: undefined },
    ]);
  });

  it('takes an empty answer as no address', async () => {
    const found = firstValueFrom(search.candidates('zzz'));

    httpTesting.expectOne((request) => request.url === CANDIDATES_URL).flush(null);

    expect(await found).toEqual([]);
  });

  it('finds the point of a street', async () => {
    const street: AddressCandidate = {
      id: STREET.id,
      type: 'callejero',
      label: STREET.address,
      point: undefined,
    };
    const located = firstValueFrom(search.locate(street));

    const request = httpTesting.expectOne((candidate) => candidate.url === FIND_URL);
    expect(request.request.params.get('id')).toBe(STREET.id);
    expect(request.request.params.get('type')).toBe('callejero');
    request.flush({ ...STREET, lat: 43.459, lng: -3.8187 });

    expect(await located).toEqual({ latitude: 43.459, longitude: -3.8187 });
  });

  it('says when CartoCiudad has no point for it', async () => {
    const located = firstValueFrom(
      search.locate({ id: 'X', type: 'callejero', label: 'X', point: undefined }),
    );

    httpTesting.expectOne((request) => request.url === FIND_URL).flush(null);

    expect(await located).toBeUndefined();
  });

  it('does not ask again for a point it already has', async () => {
    const point = { latitude: 43.4603, longitude: -3.811 };

    expect(
      await firstValueFrom(search.locate({ id: 'P', type: 'portal', label: 'P', point })),
    ).toBe(point);
    httpTesting.expectNone(FIND_URL);
  });

  describe('reverse', () => {
    const point = { latitude: 43.2265, longitude: -4.3016 };

    async function reverseWith(body: object | null) {
      const found = firstValueFrom(search.reverse(point));
      const request = httpTesting.expectOne((candidate) => candidate.url === REVERSE_URL);
      expect(request.request.params.get('lon')).toBe('-4.3016');
      expect(request.request.params.get('lat')).toBe('43.2265');
      request.flush(body);
      return found;
    }

    it('writes the nearest doorway as the candidates are written', async () => {
      expect(
        await reverseWith({
          type: 'portal',
          tip_via: 'POBLADO',
          address: 'VALLE',
          portalNumber: 70,
          extension: null,
          muni: 'Cabuérniga',
          poblacion: 'Valle',
          lat: 43.22657,
          lng: -4.30152,
        }),
      ).toEqual({
        label: 'POBLADO VALLE 70, Valle (Cabuérniga)',
        point: { latitude: 43.22657, longitude: -4.30152 },
        doorwayMunicipality: 'Cabuérniga',
      });
    });

    it('leaves out what the doorway does not have', async () => {
      const found = await reverseWith({
        address: 'CA-283',
        tip_via: null,
        portalNumber: 0,
        extension: 'A',
        muni: 'Mazcuerras',
        poblacion: 'Mazcuerras',
        lat: 43.3102,
        lng: -4.1347,
      });

      expect(found?.label).toBe('CA-283 A, Mazcuerras');
      // Not said to be a doorway: its municipality is not given.
      expect(found?.doorwayMunicipality).toBeUndefined();
    });

    it('gives nothing when CartoCiudad has no doorway near (204) or an incomplete one', async () => {
      expect(await reverseWith(null)).toBeUndefined();
      expect(await reverseWith({ address: 'ALTA', lat: 43.46, lng: -3.81 })).toBeUndefined();
      expect(
        await reverseWith({ address: 'ALTA', muni: 'Santander', lat: 0, lng: 0 }),
      ).toBeUndefined();
    });
  });

  it('shows a doorway closest, then a street, then a village', () => {
    expect(addressZoom('portal')).toBe(18);
    expect(addressZoom('toponimo')).toBe(18);
    expect(addressZoom('callejero')).toBe(16);
    expect(addressZoom('poblacion')).toBe(14);
    expect(addressZoom('Municipio')).toBe(15);
  });
});
