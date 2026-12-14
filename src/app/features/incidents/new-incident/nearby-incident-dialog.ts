import { Component, computed, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { apiProblemOf } from '../../../core/api/api-error';
import type { NearbyIncident } from '../../../core/api/generated/api';
import { IncidentsApi, NewDetection } from '../../../core/api/incidents-api';
import { Catalog } from '../../../core/catalog/catalog';
import { incidentSourceLabel } from '../../../core/catalog/fixed-labels';
import { Clock } from '../../../core/clock';
import { formatDistance } from '../../../shared/format/format';
import { MadridDateTimePipe, RelativeTimePipe } from '../../../shared/format/format-pipes';
import { SeverityPlate } from '../../../shared/severity/severity-plate';

export interface NearbyIncidentDialogData {
  readonly nearby: NearbyIncident;
  /** The report as a detection of the nearby incident, with the id of the report. */
  readonly detection: NewDetection;
}

/** What the operator decided. Going back to the form closes the dialog without a choice. */
export type NearbyIncidentChoice =
  { readonly kind: 'added'; readonly incidentId: string } | { readonly kind: 'separate' };

/**
 * The core found an open incident of the same type that may be the same
 * emergency, near the report or, when the distance cannot be measured, in the
 * same municipality, and registered nothing: the operator says whether it is.
 * Adding the report happens here, so that an error is shown next to the
 * choice; registering it apart is up to the form, which sends it again.
 */
@Component({
  selector: 'em-nearby-incident-dialog',
  imports: [
    MadridDateTimePipe,
    MatButton,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    RelativeTimePipe,
    RouterLink,
    SeverityPlate,
  ],
  templateUrl: './nearby-incident-dialog.html',
  styleUrl: './nearby-incident-dialog.scss',
})
export class NearbyIncidentDialog {
  protected readonly data = inject<NearbyIncidentDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef =
    inject<MatDialogRef<NearbyIncidentDialog, NearbyIncidentChoice>>(MatDialogRef);
  private readonly incidents = inject(IncidentsApi);
  private readonly catalog = inject(Catalog);
  protected readonly clock = inject(Clock);

  protected readonly nearby = this.data.nearby;
  protected readonly separate: NearbyIncidentChoice = { kind: 'separate' };

  /** Found by municipality: the report or the incident has no exact position. */
  protected readonly byZone = this.nearby.match === 'ZONE';

  protected readonly title = computed(() => {
    const typeName = lowerFirst(this.catalog.incidentTypeName(this.nearby.type));
    const distance = formatDistance(this.nearby.distanceMeters);
    if (this.byZone && this.nearby.zoneName) {
      return `Ya hay un ${typeName} abierto en ${this.nearby.zoneName}`;
    }
    return distance
      ? `Ya hay un ${typeName} abierto a ${distance}`
      : `Ya hay un ${typeName} abierto cerca`;
  });
  protected readonly source = incidentSourceLabel(this.nearby.source);

  protected readonly sending = signal(false);
  protected readonly error = signal<string | undefined>(undefined);

  protected addToIncident(): void {
    const incidentId = this.nearby.incidentId;
    if (!incidentId) {
      return;
    }
    this.sending.set(true);
    this.dialogRef.disableClose = true;
    this.error.set(undefined);
    this.incidents.addDetection(incidentId, this.data.detection).subscribe({
      next: () => this.dialogRef.close({ kind: 'added', incidentId }),
      error: (error: unknown) => {
        this.sending.set(false);
        this.dialogRef.disableClose = false;
        this.error.set(apiProblemOf(error)?.detail ?? 'No se ha podido añadir el aviso.');
      },
    });
  }

  /** The link opens the incident; the dialog does not stay over it. */
  protected viewIncident(): void {
    this.dialogRef.close();
  }
}

/** «Incendio forestal» inside a sentence: «un incendio forestal». */
function lowerFirst(text: string): string {
  return text.charAt(0).toLocaleLowerCase('es') + text.slice(1);
}
