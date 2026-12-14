/**
 * IGN Base, the base map of the Instituto Geográfico Nacional, from its WMTS
 * service in the GoogleMapsCompatible grid, the one Leaflet uses. The licence
 * it declares (AccessConstraints of its GetCapabilities) is CC BY 4.0 with
 * the credit «scne.es», which goes on the map.
 */
export const IGN_BASE_URL =
  'https://www.ign.es/wmts/ign-base?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0' +
  '&LAYER=IGNBaseTodo&STYLE=default&TILEMATRIXSET=GoogleMapsCompatible' +
  '&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg';

export const IGN_BASE_ATTRIBUTION =
  'Mapa base: <a href="https://www.ign.es">IGN</a> · ' +
  '<a href="https://www.scne.es">CC BY 4.0 scne.es</a>';

/**
 * The service has tiles up to 20, but 20 only enlarges 19, which already draws
 * the numbers of the doorways: enough to place a report on its building.
 */
export const IGN_BASE_MAX_ZOOM = 19;
