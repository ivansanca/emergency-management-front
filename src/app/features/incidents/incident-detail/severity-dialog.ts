import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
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
import type { SeverityChangeResponse } from '../../../core/api/generated/api';
import { IncidentsApi } from '../../../core/api/incidents-api';
import { Catalog } from '../../../core/catalog/catalog';

export interface SeverityDialogData {
  readonly incidentId: string;
  readonly type: string | undefined;
  readonly severity: number;
}

/**
 * Changes the severity of an incident to one of the levels of its type, each
 * with its description. It closes with the answer of the core once changed.
 */
@Component({
  selector: 'em-severity-dialog',
  imports: [
    FormField,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
  ],
  templateUrl: './severity-dialog.html',
  styleUrl: './severity-dialog.scss',
})
export class SeverityDialog {
  protected readonly data = inject<SeverityDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef =
    inject<MatDialogRef<SeverityDialog, SeverityChangeResponse>>(MatDialogRef);
  private readonly incidents = inject(IncidentsApi);
  private readonly catalog = inject(Catalog);

  protected readonly levels = computed(() => this.catalog.levels(this.data.type));
  protected readonly scale = computed(() => this.catalog.scaleName(this.data.type));
  protected readonly typeName = computed(() => this.catalog.incidentTypeName(this.data.type));

  // Radio buttons hold their value as text.
  private readonly model = signal({ severity: String(this.data.severity) });
  protected readonly severityForm = form(this.model);

  protected readonly sending = signal(false);
  protected readonly error = signal<string | undefined>(undefined);
  protected readonly unchanged = computed(
    () => Number(this.model().severity) === this.data.severity,
  );

  protected save(event: Event): void {
    event.preventDefault();
    if (this.sending() || this.unchanged()) {
      return;
    }
    this.sending.set(true);
    this.dialogRef.disableClose = true;
    this.error.set(undefined);
    this.incidents.changeSeverity(this.data.incidentId, Number(this.model().severity)).subscribe({
      next: (response) => this.dialogRef.close(response),
      error: (error: unknown) => {
        this.sending.set(false);
        this.dialogRef.disableClose = false;
        this.error.set(apiProblemOf(error)?.detail ?? 'No se ha podido cambiar la gravedad.');
      },
    });
  }
}
