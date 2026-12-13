import { Component, computed, DestroyRef, ElementRef, inject, input, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatProgressBar } from '@angular/material/progress-bar';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { lastValueOf } from '../../core/api/api-resource';
import type { IncidentSummary } from '../../core/api/generated/api';
import { IncidentsApi } from '../../core/api/incidents-api';
import { ResourcesApi } from '../../core/api/resources-api';
import { ZonesApi } from '../../core/api/zones-api';
import { Catalog } from '../../core/catalog/catalog';
import { INCIDENT_SOURCE_LABELS, incidentSourceLabel } from '../../core/catalog/fixed-labels';
import { incidentTitle } from '../../core/catalog/incident-title';
import { Clock } from '../../core/clock';
import { RelativeTimePipe } from '../../shared/format/format-pipes';
import {
  capitalsByZone,
  incidentMarkers,
  incidentPosition,
} from '../../shared/map/incident-markers';
import { IncidentMap } from '../../shared/map/incident-map';
import { SeverityPlate } from '../../shared/severity/severity-plate';
import {
  byLatestDetection,
  filterIncidents,
  hasFilter,
  SituationFilter,
  situationCounts,
} from './situation-logic';

/** As the detail: often enough for an operator, light for the core. */
export const SITUATION_REFRESH_MS = 30_000;

/** An open incident as the list and the card of the map show it. */
interface IncidentRow {
  readonly id: string;
  readonly incident: IncidentSummary;
  readonly title: string;
  readonly source: string;
  /** The latest detection or, without one, the registration. */
  readonly detectedAt: string | undefined;
  /** Drawn at the capital of its municipality. */
  readonly approximate: boolean;
  /** Not on the map: neither its coordinates nor its municipality are known. */
  readonly unplaced: boolean;
}

type FilterName = keyof SituationFilter;

/**
 * The starting screen: the open incidents on the map and in a list, which
 * is the way in for screen readers and holds everything the map shows. The
 * filters are in the address, so they are still set when coming back from
 * the detail of an incident.
 */
@Component({
  selector: 'em-situation-page',
  imports: [IncidentMap, MatButton, MatProgressBar, RelativeTimePipe, RouterLink, SeverityPlate],
  templateUrl: './situation-page.html',
  styleUrl: './situation-page.scss',
})
export class SituationPage {
  private readonly catalog = inject(Catalog);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly clock = inject(Clock);

  /** Query parameters of the address. */
  readonly type = input<string>();
  readonly source = input<string>();

  private readonly incidentsResource = inject(IncidentsApi).allIncidents(() => ({
    status: 'ACTIVE',
  }));
  private readonly availableResource = inject(ResourcesApi).list(() => ({ available: true }));
  private readonly zonesResource = inject(ZonesApi).list();

  // A reload that fails keeps what arrived last on screen.
  private readonly incidents = lastValueOf(this.incidentsResource, () => 'ACTIVE');
  private readonly available = lastValueOf(this.availableResource, () => 'available');
  private readonly capitals = computed(() =>
    capitalsByZone(this.zonesResource.hasValue() ? (this.zonesResource.value() ?? []) : []),
  );

  protected readonly filter = computed<SituationFilter>(() => ({
    type: this.type() || undefined,
    source: this.source() || undefined,
  }));
  protected readonly filtered = computed(() => hasFilter(this.filter()));
  private readonly shown = computed(() =>
    byLatestDetection(filterIncidents(this.incidents() ?? [], this.filter())),
  );
  protected readonly rows = computed(() => this.shown().map((incident) => this.row(incident)));
  protected readonly markers = computed(() =>
    incidentMarkers(this.shown(), this.capitals(), this.catalog),
  );
  protected readonly counts = computed(() =>
    situationCounts(this.incidents() ?? [], this.available()?.length),
  );

  protected readonly types = this.catalog.incidentTypes;
  protected readonly sources = Object.entries(INCIDENT_SOURCE_LABELS).map(([code, name]) => ({
    code,
    name,
  }));

  /** The row under the pointer or the focus, whose marker stands out. */
  protected readonly hovered = signal<string | undefined>(undefined);
  /** The marker selected on the map, whose row stands out. */
  protected readonly selected = signal<string | undefined>(undefined);
  protected readonly highlighted = computed(() => this.hovered() ?? this.selected());

  protected readonly loaded = computed(
    () => this.incidents() !== undefined && this.catalog.ready(),
  );
  protected readonly failed = computed(
    () => this.incidents() === undefined && this.incidentsResource.status() === 'error',
  );

  constructor() {
    const timer = setInterval(() => this.refresh(), SITUATION_REFRESH_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected rowById(id: string): IncidentRow | undefined {
    return this.rows().find((row) => row.id === id);
  }

  protected changeFilter(name: FilterName, event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.navigateWith({ [name]: value || null });
  }

  protected clearFilters(): void {
    this.navigateWith({ type: null, source: null });
  }

  protected selectFromMap(id: string): void {
    this.selected.set(id);
    Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('[data-incident]'))
      .find((row) => row.dataset['incident'] === id)
      ?.scrollIntoView?.({ block: 'nearest' });
  }

  private refresh(): void {
    this.incidentsResource.reload();
    this.availableResource.reload();
  }

  private navigateWith(queryParams: Record<string, string | null>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private row(incident: IncidentSummary): IncidentRow {
    const position = incidentPosition(incident, this.capitals());
    return {
      id: incident.id ?? '',
      incident,
      title: incidentTitle(this.catalog, incident),
      source: incidentSourceLabel(incident.source),
      detectedAt: incident.lastDetectedAt ?? incident.receivedAt,
      approximate: position?.approximate ?? false,
      unplaced: !position,
    };
  }
}
