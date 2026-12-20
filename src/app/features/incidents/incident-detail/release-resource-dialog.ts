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
import type { ReleaseResponse } from '../../../core/api/generated/api';
import { IncidentsApi } from '../../../core/api/incidents-api';

/** A resource assigned to the incident, as the operator reads it, to release it. */
export interface ReleaseTarget {
  readonly resourceId: string;
  /** Empty when the console does not know it. */
  readonly name: string;
  /** Spanish name of its type, or the generic one for an unknown type. */
  readonly typeName: string;
}

export interface ReleaseResourceDialogData extends ReleaseTarget {
  readonly incidentId: string;
}

/**
 * How the release ended: released, or refused because the incident or the
 * resource are no longer what the screen showed (404 or 409), with the reason
 * of the core.
 */
export type ReleaseOutcome = { readonly released: ReleaseResponse } | { readonly refused: string };

/**
 * Asks before releasing a resource and releases it. A refusal of the core
 * closes it, because trying again would get the same answer; any other error,
 * such as an unavailable core, keeps it open to try again.
 */
@Component({
  selector: 'em-release-resource-dialog',
  imports: [MatButton, MatDialogActions, MatDialogClose, MatDialogContent, MatDialogTitle],
  template: `
    <h2 mat-dialog-title>Liberar recurso</h2>

    <mat-dialog-content>
      <p>¿Liberar este recurso? Quedará disponible y el incidente seguirá abierto.</p>
      <dl class="resource">
        <div>
          <dt>Tipo</dt>
          <dd>{{ data.typeName }}</dd>
        </div>
        <div>
          <dt>Recurso</dt>
          <dd>
            <span class="code">{{ data.resourceId }}</span> {{ data.name }}
          </dd>
        </div>
      </dl>

      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close [disabled]="sending()">Cancelar</button>
      <button matButton="filled" type="button" [disabled]="sending()" (click)="release()">
        {{ sending() ? 'Liberando…' : 'Liberar' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .resource {
      margin: 0;

      div {
        display: flex;
        gap: 0.5rem;
      }

      dt {
        min-width: 4.5rem;
        font-weight: 600;
      }

      dd {
        margin: 0;
      }
    }

    .code {
      font-family: ui-monospace, monospace;
    }

    .error {
      color: var(--mat-sys-error);
      font-weight: 600;
    }
  `,
})
export class ReleaseResourceDialog {
  protected readonly data = inject<ReleaseResourceDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef =
    inject<MatDialogRef<ReleaseResourceDialog, ReleaseOutcome>>(MatDialogRef);
  private readonly incidents = inject(IncidentsApi);

  protected readonly sending = signal(false);
  protected readonly error = signal<string | undefined>(undefined);

  protected release(): void {
    this.sending.set(true);
    this.dialogRef.disableClose = true;
    this.error.set(undefined);
    this.incidents.release(this.data.incidentId, this.data.resourceId).subscribe({
      next: (released) => this.dialogRef.close({ released }),
      error: (error: unknown) => {
        const problem = apiProblemOf(error);
        if (problem?.kind === 'conflict' || problem?.kind === 'not-found') {
          this.dialogRef.close({ refused: problem.detail });
          return;
        }
        this.sending.set(false);
        this.dialogRef.disableClose = false;
        this.error.set(problem?.detail ?? 'No se ha podido liberar el recurso.');
      },
    });
  }
}
