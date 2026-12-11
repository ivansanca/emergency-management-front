import { Component, computed, inject, input, output } from '@angular/core';
import { MatButton } from '@angular/material/button';
import type { IncidentSummary } from '../../../core/api/generated/api';
import { Catalog } from '../../../core/catalog/catalog';
import { incidentSourceLabel, incidentStatusLabel } from '../../../core/catalog/fixed-labels';
import { Clock } from '../../../core/clock';
import { MadridDateTimePipe, RelativeTimePipe } from '../../../shared/format/format-pipes';
import { SeverityPlate } from '../../../shared/severity/severity-plate';

/** Who, where, how severe and since when; and the actions while the incident is open. */
@Component({
  selector: 'em-incident-header',
  imports: [MatButton, MadridDateTimePipe, RelativeTimePipe, SeverityPlate],
  templateUrl: './incident-header.html',
  styleUrl: './incident-header.scss',
})
export class IncidentHeader {
  private readonly catalog = inject(Catalog);
  protected readonly clock = inject(Clock);

  readonly incident = input.required<IncidentSummary>();

  readonly changeSeverity = output();
  readonly closeIncident = output();

  /** «Incendio forestal en Cabuérniga». */
  readonly title = computed(() => incidentTitle(this.catalog, this.incident()));
  protected readonly closed = computed(() => this.incident().status === 'CLOSED');
  protected readonly status = computed(() => incidentStatusLabel(this.incident().status));
  protected readonly source = computed(() => incidentSourceLabel(this.incident().source));
}

export function incidentTitle(catalog: Catalog, incident: IncidentSummary): string {
  const typeName = catalog.incidentTypeName(incident.type);
  return incident.zoneName ? `${typeName} en ${incident.zoneName}` : typeName;
}
