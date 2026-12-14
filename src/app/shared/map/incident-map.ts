import {
  afterNextRender,
  booleanAttribute,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  EmbeddedViewRef,
  inject,
  input,
  output,
  signal,
  TemplateRef,
  untracked,
  viewChild,
  ViewContainerRef,
  ViewEncapsulation,
} from '@angular/core';
import * as L from 'leaflet';
import { IGN_BASE_ATTRIBUTION, IGN_BASE_MAX_ZOOM, IGN_BASE_URL } from './base-layer';
import { CANTABRIA_BOUNDS, GeoPoint } from './cantabria';
import type { MapMarker } from './incident-markers';

/** Where to look: a centre and how close, such as an address just chosen. */
export interface MapView {
  readonly center: GeoPoint;
  readonly zoom: number;
}

/** The context of the card template: the id of the incident of the marker. */
export interface MapCardContext {
  readonly $implicit: string;
}

const MARKER_SIZE = 34;
/** Close enough to see the streets around a point chosen in the report form. */
const POINT_ZOOM = 13;

const CANTABRIA = L.latLngBounds(
  [CANTABRIA_BOUNDS.minLatitude, CANTABRIA_BOUNDS.minLongitude],
  [CANTABRIA_BOUNDS.maxLatitude, CANTABRIA_BOUNDS.maxLongitude],
);

/**
 * The open incidents on the IGN base map, inside Cantabria. Each marker
 * carries the number of its level on the colour of its severity, a dashed
 * border when it stands at the capital of its municipality, and can be reached
 * with the keyboard. Selecting one opens the card that the page gives as a
 * template. With pickPoint, a click on the map is a point for the report.
 *
 * Leaflet draws outside Angular, so its styles are global (no encapsulation)
 * and prefixed with em-map. Everything on the map is also in the list of the
 * page, which is the way in for screen readers.
 */
@Component({
  selector: 'em-incident-map',
  templateUrl: './incident-map.html',
  styleUrl: './incident-map.scss',
  encapsulation: ViewEncapsulation.None,
  host: { class: 'em-map', '[class.em-map--picking]': 'pickPoint()' },
})
export class IncidentMap {
  private readonly viewContainer = inject(ViewContainerRef);
  private readonly container = viewChild.required<ElementRef<HTMLElement>>('container');

  readonly markers = input<readonly MapMarker[]>([]);
  /** The marker to stand out, such as the one of the row under the pointer. */
  readonly highlighted = input<string | undefined>();
  readonly label = input('Mapa de incidentes abiertos');
  /** The card of a marker, opened when it is selected. */
  readonly card = input<TemplateRef<MapCardContext>>();
  /** A click on the map gives a point (pointPicked) instead of doing nothing. */
  readonly pickPoint = input(false, { transform: booleanAttribute });
  /**
   * A point to show, such as the one chosen; the map starts on it and moves to
   * it when it changes to a place out of sight, such as another address.
   */
  readonly point = input<GeoPoint | undefined>();
  /**
   * A view to show, over the point: the map goes to it each time it changes,
   * and not when only the point moves, as when the operator corrects it.
   */
  readonly view = input<MapView | undefined>();

  readonly markerSelected = output<string>();
  readonly pointPicked = output<GeoPoint>();

  /** The tiles of the base map do not load, such as without internet. */
  protected readonly baseLayerFailed = signal(false);

  private readonly map = signal<L.Map | undefined>(undefined);
  private readonly layers = new Map<string, L.Marker>();
  private readonly drawn = new Map<string, MapMarker>();
  private pointLayer: L.Marker | undefined;
  private readonly popup = L.popup({ maxWidth: 320, minWidth: 240, autoPanPadding: [24, 24] });
  private cardView: EmbeddedViewRef<MapCardContext> | undefined;
  /** The marker whose card was opened with the keyboard, to give it the focus back. */
  private cardMarker: L.Marker | undefined;

  constructor() {
    afterNextRender(() => this.createMap());
    inject(DestroyRef).onDestroy(() => {
      this.cardView?.destroy();
      this.map()?.remove();
    });

    effect(() => {
      const map = this.map();
      const markers = this.markers();
      if (map) {
        untracked(() => this.drawMarkers(map, markers));
      }
    });
    effect(() => {
      const map = this.map();
      const highlighted = this.highlighted();
      if (map) {
        untracked(() => this.highlight(highlighted));
      }
    });
    // Before the point: a new address moves the map, and then its point is in sight.
    effect(() => {
      const map = this.map();
      const view = this.view();
      if (map && view) {
        untracked(() => map.setView([view.center.latitude, view.center.longitude], view.zoom));
      }
    });
    effect(() => {
      const map = this.map();
      const point = this.point();
      if (map) {
        untracked(() => this.drawPoint(map, point));
      }
    });
  }

  /** The map itself, as the place to go when a point is missing. */
  focus(): void {
    this.container().nativeElement.focus();
  }

  private createMap(): void {
    const element = this.container().nativeElement;
    const map = L.map(element, {
      maxBounds: CANTABRIA.pad(0.05),
      maxBoundsViscosity: 1,
      maxZoom: IGN_BASE_MAX_ZOOM,
      zoomSnap: 0.5,
      attributionControl: false,
    });
    L.control.attribution({ prefix: '<a href="https://leafletjs.com">Leaflet</a>' }).addTo(map);

    L.tileLayer(IGN_BASE_URL, { attribution: IGN_BASE_ATTRIBUTION, maxZoom: IGN_BASE_MAX_ZOOM })
      .on('tileerror', () => this.baseLayerFailed.set(true))
      .on('tileload', () => this.baseLayerFailed.set(false))
      .addTo(map);

    const point = untracked(this.point);
    if (point) {
      map.setView([point.latitude, point.longitude], POINT_ZOOM);
    } else {
      map.fitBounds(CANTABRIA);
    }
    this.limitZoomOut(map);
    map.on('click', (event: L.LeafletMouseEvent) => {
      if (this.pickPoint()) {
        this.pointPicked.emit({ latitude: event.latlng.lat, longitude: event.latlng.lng });
      }
    });
    map.on('popupclose', (event: L.PopupEvent) => {
      if (event.popup === this.popup) {
        this.closeCard();
      }
    });

    // The map is focusable (Leaflet makes it so for its keyboard controls).
    element.setAttribute('role', 'region');
    element.setAttribute('aria-label', untracked(this.label));

    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(() => {
        map.invalidateSize();
        this.limitZoomOut(map);
      });
      observer.observe(element);
      map.on('unload', () => observer.disconnect());
    }
    this.map.set(map);
  }

  /** Never further out than the whole of Cantabria, whatever the size of the map. */
  private limitZoomOut(map: L.Map): void {
    const zoom = map.getBoundsZoom(CANTABRIA);
    if (Number.isFinite(zoom)) {
      map.setMinZoom(zoom);
    }
  }

  private drawMarkers(map: L.Map, markers: readonly MapMarker[]): void {
    const ids = new Set(markers.map((marker) => marker.id));
    for (const [id, layer] of this.layers) {
      if (!ids.has(id)) {
        layer.remove();
        this.layers.delete(id);
        this.drawn.delete(id);
      }
    }
    for (const marker of markers) {
      const layer = this.layers.get(marker.id);
      if (layer) {
        this.update(layer, this.drawn.get(marker.id), marker);
      } else {
        this.layers.set(marker.id, this.create(map, marker));
      }
      this.drawn.set(marker.id, marker);
    }
    this.highlight(untracked(this.highlighted));
  }

  private create(map: L.Map, marker: MapMarker): L.Marker {
    const layer = L.marker([marker.latitude, marker.longitude], {
      icon: markerIcon(marker),
      title: marker.name,
      keyboard: true,
      riseOnHover: true,
    });
    layer.on('click', () => this.select(marker.id, layer, false));
    // A focusable div is not a button: Leaflet makes it one for the mouse only.
    layer.on('keydown', (event: L.LeafletKeyboardEvent) => {
      if (isActivation(event.originalEvent)) {
        event.originalEvent.preventDefault();
        this.select(marker.id, layer, true);
      }
    });
    layer.addTo(map);
    describe(layer, marker);
    return layer;
  }

  private update(layer: L.Marker, before: MapMarker | undefined, marker: MapMarker): void {
    if (before?.latitude !== marker.latitude || before.longitude !== marker.longitude) {
      layer.setLatLng([marker.latitude, marker.longitude]);
    }
    if (
      before?.label !== marker.label ||
      before.tone !== marker.tone ||
      before.approximate !== marker.approximate ||
      before.name !== marker.name
    ) {
      layer.setIcon(markerIcon(marker));
      describe(layer, marker);
    }
  }

  private select(id: string, layer: L.Marker, keyboard: boolean): void {
    this.markerSelected.emit(id);
    const map = this.map();
    const template = this.card();
    if (!map || !template) {
      return;
    }
    this.closeCard();
    const view = this.viewContainer.createEmbeddedView(template, { $implicit: id });
    view.detectChanges();
    const content = document.createElement('div');
    content.className = 'em-map__card';
    content.append(...view.rootNodes);
    // Leaflet only closes a card with Escape while the map itself has the focus.
    content.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        this.closeCard();
      }
    });

    this.popup.setLatLng(layer.getLatLng()).setContent(content).openOn(map);
    // Set after opening: the card that was open closes first and must not take them.
    this.cardView = view;
    this.cardMarker = keyboard ? layer : undefined;
    if (keyboard) {
      // Opened with the keyboard: the card comes next, not after every other marker.
      content.querySelector<HTMLElement>('a, button')?.focus();
    }
  }

  private closeCard(): void {
    const view = this.cardView;
    const marker = this.cardMarker;
    if (!view) {
      return;
    }
    // Cleared first: closing the popup fires popupclose, which comes back here.
    this.cardView = undefined;
    this.cardMarker = undefined;
    view.destroy();
    this.map()?.closePopup(this.popup);
    marker?.getElement()?.focus();
  }

  private highlight(id: string | undefined): void {
    for (const [markerId, layer] of this.layers) {
      const on = markerId === id;
      layer.getElement()?.classList.toggle('em-marker--highlighted', on);
      layer.setZIndexOffset(on ? 1000 : 0);
    }
  }

  private drawPoint(map: L.Map, point: GeoPoint | undefined): void {
    if (!point) {
      this.pointLayer?.remove();
      this.pointLayer = undefined;
      return;
    }
    const position = L.latLng(point.latitude, point.longitude);
    // A point picked on the map is in sight: the map only moves for one set from outside.
    if (!map.getBounds().contains(position)) {
      map.setView(position, Math.max(map.getZoom(), POINT_ZOOM));
    }
    if (this.pointLayer) {
      this.pointLayer.setLatLng(position);
    } else {
      this.pointLayer = L.marker(position, {
        icon: L.divIcon({
          className: 'em-map__point',
          html: '<span class="em-map__point-dot"></span>',
          iconSize: [28, 28],
        }),
        interactive: false,
        keyboard: false,
        zIndexOffset: 2000,
      }).addTo(map);
    }
  }
}

function markerIcon(marker: MapMarker): L.DivIcon {
  const classes = ['em-marker', `em-marker--${marker.tone ?? 'none'}`];
  if (marker.approximate) {
    classes.push('em-marker--approximate');
  }
  const label = document.createElement('span');
  label.className = 'em-marker__label';
  label.textContent = marker.label;
  return L.divIcon({
    className: classes.join(' '),
    html: label,
    iconSize: [MARKER_SIZE, MARKER_SIZE],
  });
}

/** Leaflet only gives a title to a marker; screen readers need a name. */
function describe(layer: L.Marker, marker: MapMarker): void {
  layer
    .getElement()
    ?.setAttribute(
      'aria-label',
      marker.approximate ? `${marker.name}, ubicación aproximada` : marker.name,
    );
}

/** Enter or space on a focused marker, as on any button. */
function isActivation(event: KeyboardEvent): boolean {
  return event.key === 'Enter' || event.key === ' ';
}
