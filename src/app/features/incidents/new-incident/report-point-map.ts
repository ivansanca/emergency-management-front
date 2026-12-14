import {
  booleanAttribute,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { ZoneSummary } from '../../../core/api/generated/api';
import { IncidentsApi } from '../../../core/api/incidents-api';
import { Catalog } from '../../../core/catalog/catalog';
import { GeoPoint, insideCantabria } from '../../../shared/map/cantabria';
import { IncidentMap, MapView } from '../../../shared/map/incident-map';
import { capitalsByZone, incidentMarkers } from '../../../shared/map/incident-markers';

/**
 * The point of a report on the map, with the open incidents on it to see
 * whether there is one nearby. A click inside Cantabria gives the point; the
 * form says which one it is, under the map. It is never the only way: the
 * other options of the form give the place without it.
 */
@Component({
  selector: 'em-report-point-map',
  imports: [IncidentMap],
  template: `
    <em-incident-map
      class="map"
      pickPoint
      [label]="label()"
      [markers]="markers()"
      [point]="point()"
      [view]="view()"
      (pointPicked)="pick($event)"
    />
    @if (outside()) {
      <p class="outside" role="alert">Ese punto está fuera de Cantabria: elige uno dentro.</p>
    }
  `,
  styleUrl: './report-point-map.scss',
  host: { '[class.compact]': 'compact()' },
})
export class ReportPointMap {
  private readonly catalog = inject(Catalog);
  private readonly map = viewChild.required(IncidentMap);

  readonly point = input<GeoPoint | undefined>();
  /** Where to look, such as close to an address just chosen; without it, the point or all Cantabria. */
  readonly view = input<MapView | undefined>();
  readonly label = input.required<string>();
  /** Smaller, under a field, to check a point rather than to look for it. */
  readonly compact = input(false, { transform: booleanAttribute });
  /** The municipalities, to place the incidents that only have one. */
  readonly zones = input<readonly ZoneSummary[]>([]);

  readonly pointPicked = output<GeoPoint>();

  private readonly incidents = inject(IncidentsApi).allIncidents(() => ({ status: 'ACTIVE' }));
  protected readonly markers = computed(() =>
    incidentMarkers(
      this.incidents.hasValue() ? (this.incidents.value() ?? []) : [],
      capitalsByZone(this.zones()),
      this.catalog,
    ),
  );

  protected readonly outside = signal(false);

  focus(): void {
    this.map().focus();
  }

  protected pick(point: GeoPoint): void {
    const inside = insideCantabria(point);
    this.outside.set(!inside);
    if (inside) {
      this.pointPicked.emit(point);
    }
  }
}
