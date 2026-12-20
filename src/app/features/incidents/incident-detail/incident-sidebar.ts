import { Component, computed, inject, input, output } from '@angular/core';
import { MatButton } from '@angular/material/button';
import type { IncidentDetail, ResourceSummary } from '../../../core/api/generated/api';
import { Catalog } from '../../../core/catalog/catalog';
import { incidentSourceLabel } from '../../../core/catalog/fixed-labels';
import { MadridDateTimePipe } from '../../../shared/format/format-pipes';
import { HistoryKind, incidentHistory } from './incident-texts';
import { ReleaseTarget } from './release-resource-dialog';

const HISTORY_TITLES: Readonly<Record<HistoryKind, string>> = {
  detection: 'Detección',
  assignment: 'Asignado',
  release: 'Liberado',
};

/** What the incident has now and what has happened to it. */
@Component({
  selector: 'em-incident-sidebar',
  imports: [MadridDateTimePipe, MatButton],
  templateUrl: './incident-sidebar.html',
  styleUrl: './incident-sidebar.scss',
})
export class IncidentSidebar {
  private readonly catalog = inject(Catalog);

  readonly detail = input.required<IncidentDetail>();
  /**
   * Resources assigned now to any incident: the assignments of the detail do
   * not carry the station of the resource.
   */
  readonly assignedResources = input<readonly ResourceSummary[]>([]);
  /** Whether the resources assigned now can be released: only while the incident is open. */
  readonly releasable = input(false);

  /** The operator wants to release a resource assigned now. */
  readonly release = output<ReleaseTarget>();

  protected readonly assignedNow = computed(() => {
    const stations = new Map(
      this.assignedResources().map((resource) => [resource.id, resource.zoneName]),
    );
    return (this.detail().assignments ?? [])
      .filter((assignment) => !assignment.releasedAt)
      .map((assignment) => ({
        resourceId: assignment.resourceId ?? '',
        name: assignment.resourceName ?? '',
        typeName: this.catalog.resourceTypeName(assignment.resourceType),
        zoneName: stations.get(assignment.resourceId),
        since: assignment.assignedAt,
      }));
  });

  protected readonly history = computed(() =>
    incidentHistory(this.detail()).map((entry) => ({
      ...entry,
      title: HISTORY_TITLES[entry.kind],
      text: entry.kind === 'detection' ? incidentSourceLabel(entry.subject) : entry.subject,
    })),
  );
}
