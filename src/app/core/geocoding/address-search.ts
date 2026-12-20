import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, of } from 'rxjs';
import { GeoPoint, insideCantabria } from '../../shared/map/cantabria';

/**
 * The geocoder of CartoCiudad (IGN), called from the browser: it answers with
 * Access-Control-Allow-Origin: *, so it needs no proxy. Its licence is
 * CC BY 4.0 with the credit «scne.es», shown under the address field.
 */
export const CARTOCIUDAD_GEOCODER = 'https://www.cartociudad.es/geocoder/api/geocoder';

/** Enough addresses to choose from without hiding the form, as with the municipalities. */
export const MAX_ADDRESS_SUGGESTIONS = 8;

/** An address found for what the operator wrote. */
export interface AddressCandidate {
  readonly id: string;
  /** Kind of place of CartoCiudad (callejero, portal, poblacion, toponimo…), needed by find. */
  readonly type: string;
  /** The address as CartoCiudad writes it, such as «CALLE ALTA 10, Santander». */
  readonly label: string;
  /** Streets and villages come without a point: find gives it. */
  readonly point: GeoPoint | undefined;
  /** The municipality of a doorway (portal), as CartoCiudad names it; none for other kinds. */
  readonly doorwayMunicipality?: string;
}

/** The address of the nearest doorway to a point, from reverseGeocode. */
export interface PointAddress {
  readonly label: string;
  /** Where the doorway is, which can be hundreds of metres from the point asked. */
  readonly point: GeoPoint;
  /**
   * The municipality of the doorway, as CartoCiudad names it, when it is a
   * doorway (portal): a building is in one municipality. None otherwise.
   */
  readonly doorwayMunicipality?: string;
}

/**
 * How close the map shows an address, by its kind: a doorway or a place
 * with its street and buildings, a street along a few blocks, a village
 * whole. IGN Base draws the numbers of the doorways from 19, its last useful
 * level (20 only enlarges it).
 */
const ADDRESS_ZOOM: Readonly<Record<string, number>> = {
  portal: 18,
  toponimo: 18,
  callejero: 16,
  carretera: 15,
  poblacion: 14,
};
const DEFAULT_ADDRESS_ZOOM = 15;

export function addressZoom(type: string): number {
  return ADDRESS_ZOOM[type.toLowerCase()] ?? DEFAULT_ADDRESS_ZOOM;
}

/** The fields of a place of CartoCiudad that the console reads. */
interface CartoCiudadPlace {
  readonly id?: string | null;
  readonly type?: string | null;
  readonly address?: string | null;
  readonly lat?: number | null;
  readonly lng?: number | null;
  readonly tip_via?: string | null;
  readonly portalNumber?: number | null;
  readonly extension?: string | null;
  readonly muni?: string | null;
  readonly poblacion?: string | null;
}

/** Addresses of Cantabria and their point, from CartoCiudad. */
@Injectable({ providedIn: 'root' })
export class AddressSearch {
  private readonly http = inject(HttpClient);

  /**
   * Addresses of Cantabria that match the text. The municipalities are left
   * out: the form has its own option for them, which the core places better.
   * A point outside the rectangle of the core is left out too.
   */
  candidates(text: string): Observable<AddressCandidate[]> {
    return this.http
      .get<CartoCiudadPlace[] | null>(`${CARTOCIUDAD_GEOCODER}/candidates`, {
        params: {
          q: text,
          limit: MAX_ADDRESS_SUGGESTIONS,
          provincia_filter: 'Cantabria',
          no_process: 'municipio',
        },
      })
      .pipe(
        map((places) =>
          (places ?? []).flatMap((place) => {
            const candidate = toCandidate(place);
            return candidate && (!candidate.point || insideCantabria(candidate.point))
              ? [candidate]
              : [];
          }),
        ),
      );
  }

  /** The point of an address; undefined if CartoCiudad does not have one. */
  locate(candidate: AddressCandidate): Observable<GeoPoint | undefined> {
    if (candidate.point) {
      return of(candidate.point);
    }
    return this.http
      .get<CartoCiudadPlace | null>(`${CARTOCIUDAD_GEOCODER}/find`, {
        params: { id: candidate.id, type: candidate.type },
      })
      .pipe(map((place) => pointOf(place ?? {})));
  }

  /**
   * The nearest doorway to a point, written as the candidates are; undefined
   * when CartoCiudad has none near (it answers 204, without a body).
   */
  reverse(point: GeoPoint): Observable<PointAddress | undefined> {
    return this.http
      .get<CartoCiudadPlace | null>(`${CARTOCIUDAD_GEOCODER}/reverseGeocode`, {
        params: { lon: point.longitude, lat: point.latitude },
      })
      .pipe(
        map((place) => {
          if (!place) {
            return undefined;
          }
          const doorway = pointOf(place);
          const label = doorwayLabel(place);
          return doorway && label
            ? { label, point: doorway, ...doorwayMunicipalityOf(place) }
            : undefined;
        }),
      );
  }
}

/** «CALLE ALTA 10, Santander», «POBLADO VALLE 70, Valle (Cabuérniga)», as the candidates. */
function doorwayLabel(place: CartoCiudadPlace): string | undefined {
  if (!place.address || !place.muni) {
    return undefined;
  }
  const street = [
    place.tip_via,
    place.address,
    place.portalNumber ? String(place.portalNumber) : undefined,
    place.extension,
  ]
    .filter((part) => part)
    .join(' ');
  const where =
    place.poblacion && place.poblacion !== place.muni
      ? `${place.poblacion} (${place.muni})`
      : place.muni;
  return `${street}, ${where}`;
}

function toCandidate(place: CartoCiudadPlace): AddressCandidate | undefined {
  if (!place.id || !place.type || !place.address) {
    return undefined;
  }
  return {
    id: place.id,
    type: place.type,
    label: place.address,
    point: pointOf(place),
    ...doorwayMunicipalityOf(place),
  };
}

function doorwayMunicipalityOf(place: CartoCiudadPlace): { doorwayMunicipality?: string } {
  return place.type?.toLowerCase() === 'portal' && place.muni
    ? { doorwayMunicipality: place.muni }
    : {};
}

/** CartoCiudad sends 0, 0 for a place whose point only find gives. */
function pointOf(place: CartoCiudadPlace): GeoPoint | undefined {
  const { lat, lng } = place;
  if (typeof lat !== 'number' || typeof lng !== 'number' || (lat === 0 && lng === 0)) {
    return undefined;
  }
  return { latitude: lat, longitude: lng };
}
