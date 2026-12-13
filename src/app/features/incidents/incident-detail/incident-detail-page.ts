import { Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatProgressBar } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';
import { apiProblemOf } from '../../../core/api/api-error';
import { lastValueOf } from '../../../core/api/api-resource';
import type {
  CloseIncidentResponse,
  IncidentSummary,
  SeverityChangeResponse,
} from '../../../core/api/generated/api';
import { IncidentsApi } from '../../../core/api/incidents-api';
import { RecommendationsApi } from '../../../core/api/recommendations-api';
import { ResourcesApi } from '../../../core/api/resources-api';
import { Catalog } from '../../../core/catalog/catalog';
import { incidentTitle } from '../../../core/catalog/incident-title';
import { CloseIncidentDialog, CloseIncidentDialogData } from './close-incident-dialog';
import { IncidentHeader } from './incident-header';
import { IncidentSidebar } from './incident-sidebar';
import { closedText } from './incident-texts';
import { RecommendationPanel } from './recommendation-panel';
import { SeverityDialog, SeverityDialogData } from './severity-dialog';

/** New detections and changes made from other consoles show up within this time. */
export const DETAIL_REFRESH_MS = 30_000;

/** An incident: its severity, the recommendation to cover its needs and what has happened. */
@Component({
  selector: 'em-incident-detail-page',
  imports: [IncidentHeader, IncidentSidebar, MatProgressBar, RecommendationPanel, RouterLink],
  templateUrl: './incident-detail-page.html',
  styleUrl: './incident-detail-page.scss',
})
export class IncidentDetailPage {
  private readonly incidents = inject(IncidentsApi);
  private readonly dialog = inject(MatDialog);
  private readonly catalog = inject(Catalog);

  /** From the route /incidentes/:id. */
  readonly id = input.required<string>();

  private readonly detailResource = this.incidents.detail(() => this.id());
  protected readonly detail = lastValueOf(this.detailResource, this.id);
  protected readonly incident = computed(() => this.detail()?.incident);
  /** The detail and its incident, once both are there. */
  protected readonly view = computed(() => {
    const detail = this.detail();
    return detail?.incident ? { detail, incident: detail.incident } : undefined;
  });
  protected readonly closed = computed(() => this.incident()?.status === 'CLOSED');

  // A closed incident has no recommendation nor assigned resources: neither is asked for.
  private readonly recommendationResource = inject(RecommendationsApi).forIncident(() =>
    this.closed() ? undefined : this.id(),
  );
  protected readonly recommendation = lastValueOf(this.recommendationResource, this.id);
  private readonly assignedResource = inject(ResourcesApi).list(() =>
    this.closed() ? undefined : { available: false },
  );
  private readonly allAssignedResources = lastValueOf(this.assignedResource, this.id);
  protected readonly assignedResources = computed(
    () =>
      this.allAssignedResources()?.filter(
        (resource) => resource.assignedIncidentId === this.id(),
      ) ?? [],
  );

  protected readonly notFound = computed(
    () => apiProblemOf(this.detailResource.error())?.kind === 'not-found',
  );
  protected readonly loading = computed(
    () => !this.detail() && (this.detailResource.isLoading() || !this.catalog.ready()),
  );
  protected readonly recommendationLoading = computed(() =>
    this.recommendationResource.isLoading(),
  );

  /** The result of the last action, read by screen readers. */
  protected readonly notice = signal('');

  constructor() {
    const timer = setInterval(() => this.refresh(), DETAIL_REFRESH_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected refresh(): void {
    this.detailResource.reload();
    this.recommendationResource.reload();
    this.assignedResource.reload();
  }

  protected openSeverityDialog(incident: IncidentSummary): void {
    this.dialog
      .open<SeverityDialog, SeverityDialogData, SeverityChangeResponse>(SeverityDialog, {
        data: { incidentId: this.id(), type: incident.type, severity: incident.severity ?? 0 },
        width: '36rem',
      })
      .afterClosed()
      .subscribe((response) => {
        if (response) {
          const severity = response.incident?.severity ?? 0;
          this.notice.set(
            `Gravedad cambiada a ${this.catalog.severity(incident.type, severity).label}.`,
          );
          this.refresh();
        }
      });
  }

  protected openCloseDialog(incident: IncidentSummary): void {
    this.dialog
      .open<CloseIncidentDialog, CloseIncidentDialogData, CloseIncidentResponse>(
        CloseIncidentDialog,
        {
          data: {
            incidentId: this.id(),
            title: incidentTitle(this.catalog, incident),
            assigned: this.activeAssignments(),
          },
          width: '32rem',
        },
      )
      .afterClosed()
      .subscribe((response) => {
        if (response) {
          this.notice.set(closedText(response.releasedResources));
          this.refresh();
        }
      });
  }

  private activeAssignments(): number {
    return (this.detail()?.assignments ?? []).filter((assignment) => !assignment.releasedAt).length;
  }
}
