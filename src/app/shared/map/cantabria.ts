/**
 * The rectangle the core checks coordinates against (IncidentEventValidator),
 * limits included: a coarse box around Cantabria that also takes in edges of
 * the neighbouring provinces. It is not in the graph nor in the API, so it is
 * repeated here: if it changes in the core, it has to change here too. The
 * report form validates with it and the map does not leave it.
 */
export const CANTABRIA_BOUNDS = {
  minLatitude: 42.65,
  maxLatitude: 43.6,
  minLongitude: -4.95,
  maxLongitude: -3.05,
} as const;

export interface GeoPoint {
  readonly latitude: number;
  readonly longitude: number;
}

/** Inside the rectangle of the core, limits included. */
export function insideCantabria(point: GeoPoint): boolean {
  return (
    point.latitude >= CANTABRIA_BOUNDS.minLatitude &&
    point.latitude <= CANTABRIA_BOUNDS.maxLatitude &&
    point.longitude >= CANTABRIA_BOUNDS.minLongitude &&
    point.longitude <= CANTABRIA_BOUNDS.maxLongitude
  );
}
