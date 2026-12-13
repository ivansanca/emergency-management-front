import { Location } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FieldTree, form, FormField, submit, TreeValidationResult } from '@angular/forms/signals';
import { MatAutocomplete, MatAutocompleteTrigger, MatOption } from '@angular/material/autocomplete';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatProgressBar } from '@angular/material/progress-bar';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiProblem, apiProblemOf } from '../../../core/api/api-error';
import { IncidentsApi } from '../../../core/api/incidents-api';
import { newId } from '../../../core/api/new-id';
import { ZonesApi } from '../../../core/api/zones-api';
import { Catalog } from '../../../core/catalog/catalog';
import { GeoPoint } from '../../../shared/map/cantabria';
import { MapPointDialog, MapPointDialogData } from './map-point-dialog';
import {
  NearbyIncidentChoice,
  NearbyIncidentDialog,
  NearbyIncidentDialogData,
} from './nearby-incident-dialog';
import {
  EMPTY_REPORT,
  fieldOfDetail,
  formatCoordinate,
  ReportModel,
  reportSchema,
  toDetection,
  toReport,
  validCoordinates,
  zoneKey,
} from './report-form';

/**
 * editing: the operator fills the form (also after an error).
 * sending: the core has not answered the report yet.
 * registering: the core accepted it (202) and the console waits for the incident.
 * sent: accepted, but not registered within the wait.
 */
type Phase = 'editing' | 'sending' | 'registering' | 'sent';

/** The dialogs grow to fit their content, up to the window with a margin. */
const DIALOG_MAX_HEIGHT = 'calc(100vh - 2rem)';

/** Enough suggestions to choose from without hiding the form. */
const MAX_ZONE_SUGGESTIONS = 8;

/** A report of the 112 operator, registered as a new incident or added to a nearby one. */
@Component({
  selector: 'em-new-incident-page',
  imports: [
    FormField,
    MatAutocomplete,
    MatAutocompleteTrigger,
    MatButton,
    MatOption,
    MatProgressBar,
    RouterLink,
  ],
  templateUrl: './new-incident-page.html',
  styleUrl: './new-incident-page.scss',
})
export class NewIncidentPage {
  private readonly catalog = inject(Catalog);
  private readonly incidents = inject(IncidentsApi);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly zonesResource = inject(ZonesApi).list();

  /**
   * Created once per form and sent in every attempt, in the confirmation and
   * as the id of the detection: the core never registers the same report twice.
   */
  protected readonly reportId = newId();

  private readonly zones = computed(() =>
    this.zonesResource.hasValue() ? (this.zonesResource.value() ?? []) : [],
  );
  private readonly zoneCodes = computed(
    () => new Map(this.zones().map((zone) => [zoneKey(zone.name ?? ''), zone.ineCode])),
  );
  private readonly zoneCodeOf = (name: string) => this.zoneCodes().get(zoneKey(name));

  protected readonly model = signal<ReportModel>(EMPTY_REPORT);
  protected readonly reportForm = form(
    this.model,
    reportSchema({
      zoneCodeOf: this.zoneCodeOf,
      zonesLoaded: () => this.zonesResource.hasValue(),
      now: () => Date.now(),
    }),
  );

  protected readonly types = this.catalog.incidentTypes;
  protected readonly levels = computed(() => this.catalog.levels(this.model().type));
  protected readonly scale = computed(() => this.catalog.scaleName(this.model().type));
  protected readonly zoneSuggestions = computed(() => {
    const typed = zoneKey(this.model().zoneName);
    const matches = this.zones().filter((zone) => zoneKey(zone.name ?? '').includes(typed));
    // Those that start with what was typed first: «San» gives San Vicente before Pesquera de San….
    matches.sort(
      (a, b) =>
        Number(!zoneKey(a.name ?? '').startsWith(typed)) -
        Number(!zoneKey(b.name ?? '').startsWith(typed)),
    );
    return matches.slice(0, MAX_ZONE_SUGGESTIONS);
  });

  protected readonly phase = signal<Phase>('editing');
  protected readonly busy = computed(() => ['sending', 'registering'].includes(this.phase()));
  /** An answer of the core about the whole report, next to the buttons. */
  protected readonly formError = signal<string | undefined>(undefined);

  /** The first error of a field, once the operator has left it or tried to send. */
  protected errorOf(field: FieldTree<string>): string | undefined {
    const state = field();
    return state.touched() ? state.errors()[0]?.message : undefined;
  }

  /** A different type has other levels: the severity chosen for the previous one no longer applies. */
  protected typeChanged(): void {
    this.reportForm.severity().reset('');
  }

  protected async register(event?: Event, confirmNew = false): Promise<void> {
    event?.preventDefault();
    if (this.phase() !== 'editing') {
      return;
    }
    await submit(this.reportForm, () => this.send(confirmNew));
    this.reportForm().errorSummary()[0]?.fieldTree().focusBoundControl();
  }

  /** The map starts on the coordinates already written, if they are valid. */
  protected chooseOnMap(): void {
    this.dialog
      .open<MapPointDialog, MapPointDialogData, GeoPoint>(MapPointDialog, {
        data: { start: validCoordinates(this.model()) },
        width: '64rem',
        maxWidth: 'calc(100vw - 2rem)',
        maxHeight: DIALOG_MAX_HEIGHT,
      })
      .afterClosed()
      .subscribe((point) => {
        if (point) {
          this.model.update((model) => ({
            ...model,
            latitude: formatCoordinate(point.latitude),
            longitude: formatCoordinate(point.longitude),
          }));
          this.reportForm.latitude().markAsTouched();
          this.reportForm.longitude().markAsTouched();
        }
      });
  }

  /** Back to where the operator came from, without sending anything. */
  protected cancel(): void {
    const state = this.location.getState() as { navigationId?: number } | null;
    if ((state?.navigationId ?? 1) > 1) {
      this.location.back();
    } else {
      void this.router.navigateByUrl('/situacion');
    }
  }

  private async send(confirmNew: boolean): Promise<TreeValidationResult> {
    const model = this.model();
    this.formError.set(undefined);
    this.phase.set('sending');
    try {
      await firstValueFrom(
        this.incidents.create(toReport(this.reportId, model, this.zoneCodeOf), confirmNew),
      );
    } catch (error: unknown) {
      this.phase.set('editing');
      return this.rejected(apiProblemOf(error), model);
    }

    this.phase.set('registering');
    try {
      await firstValueFrom(this.incidents.whenRegistered(this.reportId));
    } catch {
      // Accepted by the core, which registers it on its own: it is not sent again.
      this.phase.set('sent');
      return undefined;
    }
    await this.router.navigate(['/incidentes', this.reportId]);
    return undefined;
  }

  private rejected(problem: ApiProblem | undefined, model: ReportModel): TreeValidationResult {
    switch (problem?.kind) {
      case 'unavailable':
        // The notice of the layout says so; the form keeps what was written.
        return undefined;
      case 'nearby-incident':
        this.askAboutNearby(problem, model);
        return undefined;
      case 'invalid': {
        const detail = this.withNames(problem.detail, model.type);
        this.formError.set(detail);
        const field = fieldOfDetail(problem.detail, model.location);
        return field
          ? { kind: 'core', message: detail, fieldTree: this.reportForm[field] }
          : undefined;
      }
      default:
        this.formError.set(problem?.detail ?? 'No se ha podido enviar el aviso.');
        return undefined;
    }
  }

  private askAboutNearby(
    problem: Extract<ApiProblem, { kind: 'nearby-incident' }>,
    model: ReportModel,
  ): void {
    this.dialog
      .open<NearbyIncidentDialog, NearbyIncidentDialogData, NearbyIncidentChoice>(
        NearbyIncidentDialog,
        {
          data: {
            nearby: problem.nearbyIncident,
            detection: toDetection(problem.reportId, model),
          },
          width: '40rem',
          maxHeight: DIALOG_MAX_HEIGHT,
          autoFocus: 'first-heading',
        },
      )
      .afterClosed()
      .subscribe((choice) => {
        if (choice?.kind === 'added') {
          void this.router.navigate(['/incidentes', choice.incidentId]);
        } else if (choice?.kind === 'separate') {
          void this.register(undefined, true);
        }
      });
  }

  /** Some texts of the core name the type by its code: the operator reads its name. */
  private withNames(detail: string, type: string): string {
    const name = type ? this.catalog.incidentTypeName(type) : '';
    return type && name ? detail.replaceAll(type, name.toLocaleLowerCase('es')) : detail;
  }
}
