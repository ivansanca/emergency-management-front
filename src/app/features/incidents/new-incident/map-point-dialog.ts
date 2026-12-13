import { Component, computed, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';
import { IncidentsApi } from '../../../core/api/incidents-api';
import { ZonesApi } from '../../../core/api/zones-api';
import { Catalog } from '../../../core/catalog/catalog';
import { GeoPoint, insideCantabria } from '../../../shared/map/cantabria';
import { capitalsByZone, incidentMarkers } from '../../../shared/map/incident-markers';
import { IncidentMap } from '../../../shared/map/incident-map';
import { formatCoordinate } from './report-form';

export interface MapPointDialogData {
  /** The coordinates already in the form, if they are valid: the map starts on them. */
  readonly start: GeoPoint | undefined;
}

/**
 * The point of a report, chosen on the map, with the open incidents on it to
 * see whether there is one nearby. It closes with the point; the form keeps
 * its fields, which can still be written by hand.
 */
@Component({
  selector: 'em-map-point-dialog',
  imports: [
    IncidentMap,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
  ],
  templateUrl: './map-point-dialog.html',
  styleUrl: './map-point-dialog.scss',
})
export class MapPointDialog {
  private readonly catalog = inject(Catalog);
  protected readonly data = inject<MapPointDialogData>(MAT_DIALOG_DATA);

  private readonly incidents = inject(IncidentsApi).allIncidents(() => ({ status: 'ACTIVE' }));
  private readonly zones = inject(ZonesApi).list();

  protected readonly markers = computed(() =>
    incidentMarkers(
      this.incidents.hasValue() ? (this.incidents.value() ?? []) : [],
      capitalsByZone(this.zones.hasValue() ? (this.zones.value() ?? []) : []),
      this.catalog,
    ),
  );

  protected readonly point = signal<GeoPoint | undefined>(this.data.start);
  protected readonly outside = signal(false);
  protected readonly pointText = computed(() => {
    const point = this.point();
    return point
      ? `Latitud ${formatCoordinate(point.latitude)}, longitud ${formatCoordinate(point.longitude)}`
      : '';
  });

  protected pick(point: GeoPoint): void {
    const inside = insideCantabria(point);
    this.outside.set(!inside);
    if (inside) {
      this.point.set(point);
    }
  }
}
