import { afterNextRender, Component, computed, inject, Injector, signal } from '@angular/core';
import { FieldTree, form, FormField, submit, TreeValidationResult } from '@angular/forms/signals';
import { MatAutocomplete, MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { MatButton } from '@angular/material/button';
import { MatOption } from '@angular/material/core';
import {
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { ApiProblem, apiProblemOf } from '../../core/api/api-error';
import type { ResourceResponse } from '../../core/api/generated/api';
import { ResourcesApi } from '../../core/api/resources-api';
import { ZonesApi } from '../../core/api/zones-api';
import { Catalog } from '../../core/catalog/catalog';
import { matchingZones, zoneNamed } from '../../shared/zones/zone-names';
import {
  EMPTY_RESOURCE,
  fieldRejection,
  ResourceModel,
  resourceSchema,
  toResourceRequest,
} from './resource-form';

/** Registers a resource. It closes with the answer of the core once created. */
@Component({
  selector: 'em-new-resource-dialog',
  imports: [
    FormField,
    MatAutocomplete,
    MatAutocompleteTrigger,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatOption,
  ],
  templateUrl: './new-resource-dialog.html',
  styleUrl: './new-resource-dialog.scss',
})
export class NewResourceDialog {
  private readonly dialogRef =
    inject<MatDialogRef<NewResourceDialog, ResourceResponse>>(MatDialogRef);
  private readonly resources = inject(ResourcesApi);
  private readonly injector = inject(Injector);
  private readonly zonesResource = inject(ZonesApi).list();

  protected readonly types = inject(Catalog).resourceTypes;
  private readonly zones = computed(() =>
    this.zonesResource.hasValue() ? (this.zonesResource.value() ?? []) : [],
  );
  private readonly zoneCodeOf = (name: string) => zoneNamed(this.zones(), name)?.ineCode;

  private readonly model = signal<ResourceModel>(EMPTY_RESOURCE);
  protected readonly resourceForm = form(
    this.model,
    resourceSchema({
      zoneCodeOf: this.zoneCodeOf,
      zonesLoaded: () => this.zonesResource.hasValue(),
    }),
  );
  protected readonly zoneSuggestions = computed(() =>
    matchingZones(this.zones(), this.model().zoneName),
  );

  protected readonly sending = signal(false);
  /** A refusal that is not about one field. */
  protected readonly error = signal<string | undefined>(undefined);

  protected errorOf<T>(field: FieldTree<T>): string | undefined {
    const state = field();
    return state.touched() ? state.errors()[0]?.message : undefined;
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    if (this.sending()) {
      return;
    }
    await submit(this.resourceForm, () => this.send());
    const first = this.resourceForm().errorSummary()[0]?.fieldTree();
    // After a refusal the fields are still disabled until the dialog is drawn again.
    if (first) {
      afterNextRender(() => first.focusBoundControl(), { injector: this.injector });
    }
  }

  private async send(): Promise<TreeValidationResult> {
    const model = this.model();
    this.sending.set(true);
    this.dialogRef.disableClose = true;
    this.error.set(undefined);
    try {
      const created = await firstValueFrom(
        this.resources.create(toResourceRequest(model, this.zoneCodeOf(model.zoneName)!)),
      );
      this.dialogRef.close(created);
      return undefined;
    } catch (error: unknown) {
      this.sending.set(false);
      this.dialogRef.disableClose = false;
      return this.rejected(apiProblemOf(error), model);
    }
  }

  private rejected(problem: ApiProblem | undefined, model: ResourceModel): TreeValidationResult {
    const rejection = problem && fieldRejection(problem, model);
    if (rejection) {
      return {
        kind: 'core',
        message: rejection.message,
        fieldTree: this.resourceForm[rejection.field],
      };
    }
    this.error.set(
      problem?.kind === 'unavailable'
        ? 'El núcleo no está disponible: el recurso no se ha dado de alta. Inténtalo de nuevo.'
        : (problem?.detail ?? 'No se ha podido dar de alta el recurso.'),
    );
    return undefined;
  }
}
