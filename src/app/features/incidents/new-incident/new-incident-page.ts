import { Location, NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FieldTree, form, FormField, submit, TreeValidationResult } from '@angular/forms/signals';
import { MatAutocomplete, MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { MatOption, MatOptionSelectionChange } from '@angular/material/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatProgressBar } from '@angular/material/progress-bar';
import { Router, RouterLink } from '@angular/router';
import { catchError, firstValueFrom, map, of, Subscription, switchMap, timer } from 'rxjs';
import { ApiProblem, apiProblemOf } from '../../../core/api/api-error';
import { IncidentsApi } from '../../../core/api/incidents-api';
import { newId } from '../../../core/api/new-id';
import { ZonesApi } from '../../../core/api/zones-api';
import { Catalog } from '../../../core/catalog/catalog';
import {
  AddressCandidate,
  addressZoom,
  AddressSearch,
  PointAddress,
} from '../../../core/geocoding/address-search';
import { GeoPoint, insideCantabria } from '../../../shared/map/cantabria';
import { MapView } from '../../../shared/map/incident-map';
import { matchingZones, zoneKey, zoneOfPlaceName } from '../../../shared/zones/zone-names';
import {
  NearbyIncidentChoice,
  NearbyIncidentDialog,
  NearbyIncidentDialogData,
} from './nearby-incident-dialog';
import {
  addressPoint,
  ADDRESSES_UNAVAILABLE,
  chosenAddress,
  correctedAddress,
  doorwayZoneName,
  EMPTY_REPORT,
  fieldOfDetail,
  formatCoordinate,
  LocationMode,
  pointOf,
  proposesZone,
  ReportModel,
  reportSchema,
  toDetection,
  toReport,
} from './report-form';
import { ReportPointMap } from './report-point-map';

/**
 * editing: the operator fills the form (also after an error).
 * sending: the core has not answered the report yet.
 * registering: the core accepted it (202) and the console waits for the incident.
 * sent: accepted, but not registered within the wait.
 */
type Phase = 'editing' | 'sending' | 'registering' | 'sent';

/** The dialogs grow to fit their content, up to the window with a margin. */
const DIALOG_MAX_HEIGHT = 'calc(100vh - 2rem)';

/** Fewer letters match half of Cantabria. */
export const MIN_ADDRESS_LENGTH = 3;

/** CartoCiudad is asked once the operator stops typing for a moment, not for every key. */
export const ADDRESS_SEARCH_DELAY_MS = 300;

/**
 * Where the point of the chosen address stands: being asked to CartoCiudad,
 * not given by it (failed: it did not answer; missing: it has none in Cantabria).
 */
type AddressLocating = 'idle' | 'locating' | 'failed' | 'missing';

/**
 * The address of a point the operator corrected on the map: being asked,
 * or what the description will say (the address at the point, one near it,
 * or none).
 */
type PointCheck = 'idle' | 'checking' | 'at' | 'near' | 'none';

/** The municipality the console proposes for the point: being asked, or its name in the list. */
interface ZoneProposal {
  readonly pending: boolean;
  readonly name: string | undefined;
}

const NO_PROPOSAL: ZoneProposal = { pending: false, name: undefined };

function samePoint(a: GeoPoint | undefined, b: GeoPoint | undefined): boolean {
  return a === b || (!!a && !!b && a.latitude === b.latitude && a.longitude === b.longitude);
}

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
    NgTemplateOutlet,
    ReportPointMap,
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
  private readonly addressSearch = inject(AddressSearch);
  private readonly pointMap = viewChild(ReportPointMap);

  /**
   * Created once per form and sent in every attempt, in the confirmation and
   * as the id of the detection: the core never registers the same report twice.
   */
  protected readonly reportId = newId();

  protected readonly zones = computed(() =>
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
      addressSearchFailed: () => this.addressSearchFailed(),
      addressPending: () => this.pointCheck() === 'checking',
      now: () => Date.now(),
    }),
  );

  protected readonly locationModes: readonly { value: LocationMode; label: string }[] = [
    { value: 'zone', label: 'Municipio' },
    { value: 'address', label: 'Dirección' },
    { value: 'map', label: 'Mapa' },
    { value: 'coordinates', label: 'Coordenadas' },
  ];

  protected readonly types = this.catalog.incidentTypes;
  protected readonly levels = computed(() => this.catalog.levels(this.model().type));
  protected readonly scale = computed(() => this.catalog.scaleName(this.model().type));
  protected readonly zoneSuggestions = computed(() =>
    matchingZones(this.zones(), this.model().zoneName),
  );
  protected readonly pointZoneSuggestions = computed(() =>
    matchingZones(this.zones(), this.model().pointZoneName),
  );

  /**
   * The operator wrote or chose the municipality of the point (also by
   * emptying it): from then on the console proposes nothing.
   */
  private readonly pointZoneByOperator = signal(false);
  /**
   * The point whose nearest doorway is asked, on the map or by coordinates,
   * when the type lets the console propose a municipality. By address, the
   * address chosen or found already says it.
   */
  private readonly doorwayQuery = computed(
    () => {
      const model = this.model();
      return !this.pointZoneByOperator() &&
        proposesZone(model.type) &&
        (model.location === 'map' || model.location === 'coordinates')
        ? pointOf(model)
        : undefined;
    },
    { equal: samePoint },
  );
  /** As the address search: a new point cancels the request of the previous one. */
  private readonly doorwayResult = rxResource({
    params: this.doorwayQuery,
    stream: ({ params }) =>
      timer(ADDRESS_SEARCH_DELAY_MS).pipe(
        switchMap(() => this.addressSearch.reverse(params)),
        // CartoCiudad does not answer: nothing is proposed, the point goes alone.
        catchError(() => of(undefined)),
        map((doorway) => ({ point: params, doorway })),
      ),
  });
  /** The municipality the console would put in the field now, by its name in the list. */
  private readonly pointZoneProposal = computed<ZoneProposal>(() => {
    const model = this.model();
    if (!proposesZone(model.type)) {
      return NO_PROPOSAL;
    }
    if (model.location === 'address') {
      if (this.addressLocating() === 'locating' || this.pointCheck() === 'checking') {
        return { pending: true, name: undefined };
      }
      const point = addressPoint(model.address, model.chosenAddress);
      return this.proposal(doorwayZoneName(model.type, point, model.chosenAddress?.anchor));
    }
    if (!this.doorwayQuery()) {
      return NO_PROPOSAL;
    }
    if (this.doorwayResult.isLoading()) {
      return { pending: true, name: undefined };
    }
    const result = this.doorwayResult.hasValue() ? this.doorwayResult.value() : undefined;
    return this.proposal(doorwayZoneName(model.type, result?.point, result?.doorway));
  });

  /** The address chosen in the list, so that writing it in the field does not search again. */
  private readonly selectedAddress = signal<string | undefined>(undefined);
  private readonly addressQuery = computed(() => {
    const model = this.model();
    const text = model.address.trim();
    return model.location === 'address' &&
      text.length >= MIN_ADDRESS_LENGTH &&
      model.address !== this.selectedAddress()
      ? text
      : undefined;
  });
  /** A new text cancels the search under way, so the wait before asking is a debounce. */
  private readonly addressResults = rxResource({
    params: this.addressQuery,
    stream: ({ params }) =>
      timer(ADDRESS_SEARCH_DELAY_MS).pipe(switchMap(() => this.addressSearch.candidates(params))),
  });
  protected readonly addressSuggestions = computed(() =>
    this.addressResults.hasValue() ? this.addressResults.value() : [],
  );
  protected readonly addressLocating = signal<AddressLocating>('idle');
  private addressRequest = 0;
  protected readonly pointCheck = signal<PointCheck>('idle');
  /** CartoCiudad did not answer for the corrected point (it is then as if it found nothing). */
  private readonly pointCheckFailed = signal(false);
  /** Only the last correction counts: a new one cancels the request of the previous one. */
  private pointCheckRequest: Subscription | undefined;
  /** Close to the address chosen, more or less by its kind; corrections do not move it. */
  protected readonly addressView = signal<MapView | undefined>(undefined);
  private readonly addressSearchFailed = computed(
    () => this.addressResults.status() === 'error' || this.addressLocating() === 'failed',
  );
  /** What the search is doing, read out as it changes. */
  protected readonly addressStatus = computed(() => {
    if (this.addressLocating() === 'locating') {
      return 'Buscando el punto de la dirección…';
    }
    if (this.addressLocating() === 'missing') {
      return 'CartoCiudad no tiene el punto de esa dirección en Cantabria. Elige otra o pon el punto en el mapa.';
    }
    if (this.pointCheck() === 'checking') {
      return 'Buscando la dirección del punto corregido…';
    }
    if (!this.addressQuery()) {
      return this.pointCheckText();
    }
    if (this.addressResults.isLoading()) {
      return 'Buscando direcciones…';
    }
    return this.addressResults.hasValue() && this.addressResults.value().length === 0
      ? 'No hay ninguna dirección de Cantabria que coincida.'
      : '';
  });
  /** What the description will say of the corrected point, while the field shows its address. */
  private pointCheckText(): string {
    const chosen = this.chosenPoint() ? this.model().chosenAddress : null;
    const why = this.pointCheckFailed()
      ? 'CartoCiudad no responde'
      : 'No hay ninguna dirección en ese punto';
    switch (chosen ? this.pointCheck() : 'idle') {
      case 'at':
        return `Dirección del punto corregido: ${chosen!.label}.`;
      case 'near':
        return `${why}: en la descripción irá «Cerca de: ${chosen!.reference!.label}».`;
      case 'none':
        return `${why} ni ninguna cerca: el aviso irá sin dirección en la descripción.`;
      default:
        return '';
    }
  }

  /** CartoCiudad is down: said at once, unless the field already says it. */
  protected readonly addressUnavailable = computed(
    () =>
      this.addressSearchFailed() &&
      !this.errorOf(this.reportForm.address) &&
      !addressPoint(this.model().address, this.model().chosenAddress),
  );
  protected readonly addressesUnavailableText = ADDRESSES_UNAVAILABLE;
  /** The point of the chosen address, on the small map under the field. */
  protected readonly chosenPoint = computed(() =>
    addressPoint(this.model().address, this.model().chosenAddress),
  );
  /** The option the operator was on, where the map starts when there is a point. */
  private lastLocation: LocationMode = EMPTY_REPORT.location;

  protected readonly phase = signal<Phase>('editing');
  protected readonly busy = computed(() => ['sending', 'registering'].includes(this.phase()));
  /** An answer of the core about the whole report, next to the buttons. */
  protected readonly formError = signal<string | undefined>(undefined);

  constructor() {
    // The console keeps the field on its proposal, also empty, until the operator touches it.
    effect(() => {
      const { pending, name } = this.pointZoneProposal();
      if (this.pointZoneByOperator()) {
        return;
      }
      const proposed = pending ? '' : (name ?? '');
      untracked(() => {
        if (this.model().pointZoneName !== proposed) {
          this.model.update((model) => ({ ...model, pointZoneName: proposed }));
        }
      });
    });
  }

  /** The name of a municipality given by CartoCiudad, as the list of the core writes it. */
  private proposal(placeName: string | undefined): ZoneProposal {
    return {
      pending: false,
      name: placeName ? zoneOfPlaceName(this.zones(), placeName)?.name : undefined,
    };
  }

  protected pointZoneWritten(): void {
    this.pointZoneByOperator.set(true);
  }

  /** The first error of a field, once the operator has left it or tried to send. */
  protected errorOf<T>(field: FieldTree<T>): string | undefined {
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
    const first = this.reportForm().errorSummary()[0]?.fieldTree();
    // The map is not a control of the form: it takes the focus itself.
    if (first?.keyInParent() === 'mapPoint') {
      this.pointMap()?.focus();
    } else {
      first?.focusBoundControl();
    }
  }

  /**
   * What was written in the other options stays. The map starts on the point
   * of another option, the one the operator comes from first, if it has one.
   */
  protected locationChanged(): void {
    const model = this.model();
    if (model.location === 'map' && !model.mapPoint) {
      const start = [this.lastLocation, 'address', 'coordinates']
        .map((mode) => pointOf(model, mode as LocationMode))
        .find((point) => point !== undefined);
      if (start) {
        this.model.update((current) => ({ ...current, mapPoint: start }));
      }
    }
    this.lastLocation = model.location;
  }

  protected addressOptionSelected(
    event: MatOptionSelectionChange,
    candidate: AddressCandidate,
  ): void {
    if (event.isUserInput && event.source.selected) {
      void this.chooseAddress(candidate);
    }
  }

  /** The point of the address, from CartoCiudad; a later choice wins over an earlier one. */
  private async chooseAddress(candidate: AddressCandidate): Promise<void> {
    const request = ++this.addressRequest;
    this.cancelPointCheck();
    this.selectedAddress.set(candidate.label);
    this.addressLocating.set('locating');
    let point: GeoPoint | undefined;
    try {
      point = await firstValueFrom(this.addressSearch.locate(candidate));
    } catch {
      if (request === this.addressRequest) {
        this.addressLocating.set('failed');
      }
      return;
    }
    if (request !== this.addressRequest) {
      return;
    }
    if (!point || !insideCantabria(point)) {
      this.addressLocating.set('missing');
      return;
    }
    this.addressLocating.set('idle');
    this.addressView.set({ center: point, zoom: addressZoom(candidate.type) });
    this.model.update((model) => ({
      ...model,
      chosenAddress: chosenAddress(candidate.label, point, candidate.doorwayMunicipality),
    }));
  }

  /**
   * CartoCiudad places a street or a village at one of its points: the operator moves it.
   * The point moves at once; its address comes from CartoCiudad, and until it
   * arrives the report waits, so that it never names an address of another place.
   */
  protected correctAddressPoint(point: GeoPoint): void {
    const chosen = this.model().chosenAddress;
    if (!chosen) {
      return;
    }
    this.cancelPointCheck();
    this.model.update((model) => ({ ...model, chosenAddress: { ...chosen, point } }));
    this.pointCheck.set('checking');
    this.pointCheckRequest = this.addressSearch.reverse(point).subscribe({
      next: (found) => this.pointChecked(point, found, false),
      error: () => this.pointChecked(point, undefined, true),
    });
  }

  private pointChecked(point: GeoPoint, found: PointAddress | undefined, failed: boolean): void {
    const { address, chosenAddress: chosen } = this.model();
    // Written over while it was asked: the operator is looking for another address.
    if (!chosen || address !== chosen.label) {
      this.pointCheck.set('idle');
      return;
    }
    const corrected = correctedAddress(chosen, point, found);
    // The field shows the address found: it is chosen, not searched again.
    this.selectedAddress.set(corrected.label);
    this.model.update((model) => ({
      ...model,
      address: corrected.label,
      chosenAddress: corrected,
    }));
    this.pointCheckFailed.set(failed);
    this.pointCheck.set(corrected.reference?.kind ?? 'none');
  }

  private cancelPointCheck(): void {
    this.pointCheckRequest?.unsubscribe();
    this.pointCheckRequest = undefined;
    this.pointCheck.set('idle');
    this.pointCheckFailed.set(false);
  }

  protected pickMapPoint(point: GeoPoint): void {
    this.model.update((model) => ({ ...model, mapPoint: point }));
    this.reportForm.mapPoint().markAsTouched();
  }

  protected pointText(point: GeoPoint): string {
    return `Latitud ${formatCoordinate(point.latitude)}, longitud ${formatCoordinate(point.longitude)}`;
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
