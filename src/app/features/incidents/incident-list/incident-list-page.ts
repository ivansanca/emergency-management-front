import { Component, computed, DestroyRef, inject, input } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatPaginator, PageEvent } from '@angular/material/paginator';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatSort, MatSortHeader, Sort } from '@angular/material/sort';
import {
  MatCell,
  MatCellDef,
  MatColumnDef,
  MatHeaderCell,
  MatHeaderCellDef,
  MatHeaderRow,
  MatHeaderRowDef,
  MatRow,
  MatRowDef,
  MatTable,
} from '@angular/material/table';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { lastValueOf } from '../../../core/api/api-resource';
import type { IncidentSummary } from '../../../core/api/generated/api';
import { IncidentsApi } from '../../../core/api/incidents-api';
import { Catalog } from '../../../core/catalog/catalog';
import {
  INCIDENT_SOURCE_LABELS,
  incidentSourceLabel,
  incidentStatusLabel,
} from '../../../core/catalog/fixed-labels';
import { formatDateTimeWithYear } from '../../../shared/format/format';
import { SeverityPlate } from '../../../shared/severity/severity-plate';
import { SPANISH_PAGINATOR } from '../../../shared/table/spanish-paginator-intl';
import { ZoneFilter } from '../../../shared/zones/zone-filter';
import { sortParams } from '../../../shared/table/list-sort';
import { PAGE_SIZES, pageParams } from '../../../shared/table/pages';
import {
  hasFilters,
  incidentFilter,
  incidentListQuery,
  intervalError,
} from './incident-list-query';

/** As Situación and the detail: often enough for an operator, light for the core. */
export const INCIDENTS_REFRESH_MS = 30_000;

/** An incident as a row of the table shows it. */
interface IncidentRow {
  readonly id: string;
  readonly incident: IncidentSummary;
  /** The municipality, the name of the link to the detail. */
  readonly zone: string;
  readonly status: string;
  readonly closed: boolean;
  readonly source: string;
  readonly detections: number;
  readonly resources: number;
  /** The latest detection or, without one, the registration. */
  readonly detectedAt: string;
  readonly closedAt: string;
}

type FilterName = 'status' | 'type' | 'source' | 'zone' | 'from' | 'to';

/**
 * Every incident, open and closed, a page at a time. The core filters,
 * sorts and counts, the most severe first unless a header says otherwise;
 * the filters, the order and the page are in the address, so they are still
 * set when coming back from the detail of an incident.
 */
@Component({
  selector: 'em-incident-list-page',
  imports: [
    MatButton,
    MatCell,
    MatCellDef,
    MatColumnDef,
    MatHeaderCell,
    MatHeaderCellDef,
    MatHeaderRow,
    MatHeaderRowDef,
    MatPaginator,
    MatProgressBar,
    MatRow,
    MatRowDef,
    MatSort,
    MatSortHeader,
    MatTable,
    RouterLink,
    SeverityPlate,
    ZoneFilter,
  ],
  providers: [SPANISH_PAGINATOR],
  templateUrl: './incident-list-page.html',
  styleUrl: './incident-list-page.scss',
})
export class IncidentListPage {
  private readonly catalog = inject(Catalog);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  /** Query parameters of the address. */
  readonly status = input<string>();
  readonly type = input<string>();
  readonly source = input<string>();
  readonly zone = input<string>();
  readonly from = input<string>();
  readonly to = input<string>();
  readonly sort = input<string>();
  readonly direction = input<string>();
  readonly page = input<string>();
  readonly size = input<string>();

  protected readonly query = computed(() =>
    incidentListQuery({
      status: this.status(),
      type: this.type(),
      source: this.source(),
      zone: this.zone(),
      from: this.from(),
      to: this.to(),
      sort: this.sort(),
      direction: this.direction(),
      page: this.page(),
      size: this.size(),
    }),
  );
  protected readonly intervalError = computed(() => intervalError(this.query()));
  protected readonly filtered = computed(() => hasFilters(this.query()));
  private readonly filter = computed(() => incidentFilter(this.query()));

  private readonly pageResource = inject(IncidentsApi).list(this.filter);
  // A reload that fails keeps what arrived last for the same filters and page.
  private readonly result = lastValueOf(this.pageResource, () => JSON.stringify(this.filter()));

  protected readonly rows = computed(() =>
    (this.result()?.items ?? []).map((incident) => this.row(incident)),
  );
  protected readonly total = computed(() => this.result()?.totalElements ?? 0);
  protected readonly loaded = computed(() => this.result() !== undefined && this.catalog.ready());
  protected readonly loading = computed(() => this.pageResource.isLoading());
  protected readonly failed = computed(
    () => this.result() === undefined && this.pageResource.status() === 'error',
  );

  // Named as the sort parameter of the core, so that a header is its own key.
  protected readonly columns = [
    'severity',
    'zoneName',
    'status',
    'source',
    'detectionCount',
    'assignedResources',
    'lastDetectedAt',
    'closedAt',
  ];
  protected readonly pageSizes = PAGE_SIZES;
  protected readonly types = this.catalog.incidentTypes;
  protected readonly sources = Object.entries(INCIDENT_SOURCE_LABELS).map(([code, name]) => ({
    code,
    name,
  }));

  constructor() {
    const timer = setInterval(() => this.pageResource.reload(), INCIDENTS_REFRESH_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected changeFilter(name: FilterName, event: Event): void {
    this.filterBy(name, (event.target as HTMLInputElement | HTMLSelectElement).value);
  }

  /** Another filter shows other incidents: back to the first page. */
  protected filterBy(name: FilterName, value: string | undefined): void {
    this.navigateWith({ [name]: value || null, page: null });
  }

  protected clearFilters(): void {
    this.navigateWith({
      status: null,
      type: null,
      source: null,
      zone: null,
      from: null,
      to: null,
      page: null,
    });
  }

  /** Another order shows other incidents first: back to the first page. */
  protected changeSort(sort: Sort): void {
    this.navigateWith(sortParams(sort, this.query().sort));
  }

  protected changePage(event: PageEvent): void {
    this.navigateWith(pageParams(event.pageIndex, event.pageSize));
  }

  protected firstPage(): void {
    this.navigateWith({ page: null });
  }

  /** The whole row leads to the detail; the link of the municipality is the way for the keyboard. */
  protected openRow(row: IncidentRow, event: MouseEvent): void {
    const target = event.target as Element;
    // The link goes by itself, also to a new tab; and selecting text is not a click.
    if (target.closest('a') || globalThis.getSelection?.()?.toString()) {
      return;
    }
    void this.router.navigate(['/incidentes', row.id]);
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
    return {
      id: incident.id ?? '',
      incident,
      zone: incident.zoneName || 'Sin municipio',
      status: incidentStatusLabel(incident.status),
      closed: incident.status === 'CLOSED',
      source: incidentSourceLabel(incident.source),
      detections: incident.detectionCount ?? 0,
      resources: incident.assignedResources ?? 0,
      detectedAt: formatDateTimeWithYear(incident.lastDetectedAt ?? incident.receivedAt),
      closedAt: formatDateTimeWithYear(incident.closedAt),
    };
  }
}
