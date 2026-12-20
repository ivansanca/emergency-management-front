import { Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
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
import { lastValueOf } from '../../core/api/api-resource';
import type { ResourceResponse, ResourceSummary } from '../../core/api/generated/api';
import { IncidentsApi } from '../../core/api/incidents-api';
import { ResourcesApi } from '../../core/api/resources-api';
import { Catalog } from '../../core/catalog/catalog';
import { incidentTitle } from '../../core/catalog/incident-title';
import { SPANISH_PAGINATOR } from '../../shared/table/spanish-paginator-intl';
import { sortParams } from '../../shared/table/list-sort';
import { PAGE_SIZES, pageParams } from '../../shared/table/pages';
import { ZoneFilter } from '../../shared/zones/zone-filter';
import { NewResourceDialog } from './new-resource-dialog';
import {
  hasResourceFilters,
  pageOf,
  RESOURCE_STATUS_LABELS,
  RESOURCE_STATUSES,
  resourceCounts,
  ResourceRow,
  resourceListQuery,
  ResourceStatus,
  resourceStatus,
  sortResources,
} from './resource-list';

/** As the other screens: often enough for an operator, light for the core. */
export const RESOURCES_REFRESH_MS = 30_000;

/** The options of the filter, in plural. */
const STATUS_FILTER_NAMES: Readonly<Record<ResourceStatus, string>> = {
  available: 'Disponibles',
  assigned: 'Asignados',
  outOfService: 'Fuera de servicio',
};

/**
 * The resources of the stations and what each one is doing. The core gives
 * the whole list, filtered by type and municipality; the availability, the
 * order and the pages are the console's, so the counters can tell available,
 * assigned and out of service apart. Everything is in the address.
 */
@Component({
  selector: 'em-resources-page',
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
    ZoneFilter,
  ],
  providers: [SPANISH_PAGINATOR],
  templateUrl: './resources-page.html',
  styleUrl: './resources-page.scss',
})
export class ResourcesPage {
  private readonly catalog = inject(Catalog);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = inject(MatDialog);

  /** Query parameters of the address. */
  readonly type = input<string>();
  readonly zone = input<string>();
  readonly availability = input<string>();
  readonly sort = input<string>();
  readonly direction = input<string>();
  readonly page = input<string>();
  readonly size = input<string>();

  protected readonly query = computed(() =>
    resourceListQuery({
      type: this.type(),
      zone: this.zone(),
      availability: this.availability(),
      sort: this.sort(),
      direction: this.direction(),
      page: this.page(),
      size: this.size(),
    }),
  );
  protected readonly filtered = computed(() => hasResourceFilters(this.query()));
  // The order, the page and the availability are the console's: they do not ask the core again.
  private readonly coreFilter = computed(
    () => ({ type: this.query().type, zoneCode: this.query().zone }),
    { equal: (a, b) => a.type === b.type && a.zoneCode === b.zoneCode },
  );

  private readonly resourcesResource = inject(ResourcesApi).list(this.coreFilter);
  // The titles of the incidents the resources are assigned to: only open ones have resources.
  private readonly openIncidentsResource = inject(IncidentsApi).allIncidents(() => ({
    status: 'ACTIVE',
  }));
  // A reload that fails keeps what arrived last for the same filters.
  private readonly resources = lastValueOf(this.resourcesResource, () =>
    JSON.stringify(this.coreFilter()),
  );
  private readonly openIncidents = lastValueOf(this.openIncidentsResource, () => 'ACTIVE');
  private readonly titles = computed(
    () =>
      new Map(
        (this.openIncidents() ?? []).map((incident) => [
          incident.id,
          incidentTitle(this.catalog, incident),
        ]),
      ),
  );

  /** Counted after the type and the municipality, and before the availability they count. */
  protected readonly counts = computed(() => resourceCounts(this.resources() ?? []));
  private readonly shown = computed(() => {
    const { availability, sort } = this.query();
    const rows = (this.resources() ?? [])
      .map((resource) => this.row(resource))
      .filter((row) => !availability || row.status === availability);
    return sortResources(rows, sort.column, sort.direction);
  });
  protected readonly pageView = computed(() =>
    pageOf(this.shown(), this.query().page, this.query().size),
  );
  protected readonly shownCount = computed(() => this.shown().length);

  protected readonly loaded = computed(
    () => this.resources() !== undefined && this.catalog.ready(),
  );
  protected readonly loading = computed(() => this.resourcesResource.isLoading());
  protected readonly failed = computed(
    () => this.resources() === undefined && this.resourcesResource.status() === 'error',
  );

  protected readonly columns = ['code', 'name', 'type', 'aerial', 'zone', 'status'];
  protected readonly pageSizes = PAGE_SIZES;
  protected readonly types = this.catalog.resourceTypes;
  protected readonly statuses = RESOURCE_STATUSES.map((status) => ({
    status,
    name: STATUS_FILTER_NAMES[status],
  }));

  /** The result of the last registration, read by screen readers. */
  protected readonly notice = signal('');

  constructor() {
    const timer = setInterval(() => this.refresh(), RESOURCES_REFRESH_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected statusLabel(status: ResourceStatus): string {
    return RESOURCE_STATUS_LABELS[status];
  }

  protected changeFilter(name: 'type' | 'availability', event: Event): void {
    this.filterBy(name, (event.target as HTMLSelectElement).value);
  }

  /** Another filter shows other resources: back to the first page. */
  protected filterBy(name: 'type' | 'zone' | 'availability', value: string | undefined): void {
    this.navigateWith({ [name]: value || null, page: null });
  }

  protected clearFilters(): void {
    this.navigateWith({ type: null, zone: null, availability: null, page: null });
  }

  /** Ascending, descending and back to the usual order; always from the first page. */
  protected changeSort(sort: Sort): void {
    this.navigateWith(sortParams(sort, this.query().sort));
  }

  protected changePage(event: PageEvent): void {
    this.navigateWith(pageParams(event.pageIndex, event.pageSize));
  }

  protected openNewResourceDialog(): void {
    this.dialog
      .open<NewResourceDialog, undefined, ResourceResponse>(NewResourceDialog, { width: '34rem' })
      .afterClosed()
      .subscribe((created) => {
        if (created) {
          this.notice.set(`Recurso ${created.id} (${created.name}) dado de alta.`);
          this.refresh();
        }
      });
  }

  private refresh(): void {
    this.resourcesResource.reload();
    this.openIncidentsResource.reload();
  }

  private navigateWith(queryParams: Record<string, string | null>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private row(resource: ResourceSummary): ResourceRow {
    return {
      code: resource.id ?? '',
      name: resource.name ?? '',
      type: this.catalog.resourceTypeName(resource.type),
      aerial: resource.aerial ?? false,
      zone: resource.zoneName ?? '',
      status: resourceStatus(resource),
      incidentId: resource.assignedIncidentId,
      incidentTitle: this.titles().get(resource.assignedIncidentId),
    };
  }
}
