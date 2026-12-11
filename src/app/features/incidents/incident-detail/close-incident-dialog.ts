import { Component, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { apiProblemOf } from '../../../core/api/api-error';
import type { CloseIncidentResponse } from '../../../core/api/generated/api';
import { IncidentsApi } from '../../../core/api/incidents-api';

export interface CloseIncidentDialogData {
  readonly incidentId: string;
  readonly title: string;
  /** Resources assigned now, which closing releases. */
  readonly assigned: number;
}

/** Asks before closing an incident, and closes with the answer of the core once closed. */
@Component({
  selector: 'em-close-incident-dialog',
  imports: [MatButton, MatDialogActions, MatDialogClose, MatDialogContent, MatDialogTitle],
  template: `
    <h2 mat-dialog-title>Cerrar incidente</h2>

    <mat-dialog-content>
      <p>¿Cerrar «{{ data.title }}»? Dejará de tener recomendación y no se podrá reabrir.</p>
      <p>
        @switch (data.assigned) {
          @case (0) {
            No tiene recursos asignados.
          }
          @case (1) {
            Se liberará el recurso que tiene asignado.
          }
          @default {
            Se liberarán los {{ data.assigned }} recursos que tiene asignados.
          }
        }
      </p>

      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close [disabled]="sending()">Cancelar</button>
      <button matButton="filled" type="button" [disabled]="sending()" (click)="closeIncident()">
        {{ sending() ? 'Cerrando…' : 'Cerrar incidente' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .error {
      color: var(--mat-sys-error);
      font-weight: 600;
    }
  `,
})
export class CloseIncidentDialog {
  protected readonly data = inject<CloseIncidentDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef =
    inject<MatDialogRef<CloseIncidentDialog, CloseIncidentResponse>>(MatDialogRef);
  private readonly incidents = inject(IncidentsApi);

  protected readonly sending = signal(false);
  protected readonly error = signal<string | undefined>(undefined);

  protected closeIncident(): void {
    this.sending.set(true);
    this.dialogRef.disableClose = true;
    this.error.set(undefined);
    this.incidents.close(this.data.incidentId).subscribe({
      next: (response) => this.dialogRef.close(response),
      error: (error: unknown) => {
        this.sending.set(false);
        this.dialogRef.disableClose = false;
        this.error.set(apiProblemOf(error)?.detail ?? 'No se ha podido cerrar el incidente.');
      },
    });
  }
}
