import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { apiProblemOf } from '../../../core/api/api-error';
import type {
  AssignmentSummary,
  DecisionResponse,
  ResourceNeed,
  ResourceRecommendation,
} from '../../../core/api/generated/api';
import { IncidentsApi } from '../../../core/api/incidents-api';
import { Catalog } from '../../../core/catalog/catalog';
import { UNKNOWN_TYPE } from '../../../core/catalog/unknown-code';
import { formatKilometers, formatMinutes } from '../../../shared/format/format';
import { MadridDateTimePipe } from '../../../shared/format/format-pipes';
import { alternativesName, routeText, surplusTitle } from './incident-texts';
import { ReleaseTarget } from './release-resource-dialog';

interface CandidateView {
  readonly id: string;
  readonly name: string;
  readonly typeName: string;
  readonly zoneName: string | undefined;
  readonly aerial: boolean;
  readonly time: string;
  readonly distance: string;
  readonly route: string;
}

interface NeedView {
  readonly key: string;
  readonly name: string;
  readonly quantity: number;
  readonly assigned: number;
  readonly covered: boolean;
  /** One per resource the rule asks for: true for the ones already assigned. */
  readonly segments: readonly boolean[];
  /** Missing resources that nothing free can cover in time. */
  readonly uncovered: number;
  readonly candidates: readonly CandidateView[];
}

interface SurplusView extends ReleaseTarget {
  readonly assignedAt: string | undefined;
}

interface AssignFailure {
  readonly needKey: string;
  readonly message: string;
}

/**
 * The recommendation by need of the rule: what each one asks for, what it
 * already has and the resources to send for the rest, fastest first. The
 * reason of each resource is a text of the core for other consumers; here the
 * explanation comes from the fields.
 */
@Component({
  selector: 'em-recommendation-panel',
  imports: [MadridDateTimePipe, MatButton],
  templateUrl: './recommendation-panel.html',
  styleUrl: './recommendation-panel.scss',
})
export class RecommendationPanel {
  private readonly catalog = inject(Catalog);
  private readonly incidents = inject(IncidentsApi);

  readonly incidentId = input.required<string>();
  readonly decision = input.required<DecisionResponse>();
  /** Municipality of the incident, to show each route from the station of the resource. */
  readonly incidentZone = input<string | undefined>();
  /** Assignments of the incident: the surplus of the recommendation does not carry the names. */
  readonly assignments = input<readonly AssignmentSummary[]>([]);

  /** After an assignment, whether it worked or not, the detail and the recommendation are old. */
  readonly changed = output();
  /** The operator wants to release a resource that is left over. */
  readonly release = output<ReleaseTarget>();

  protected readonly ruleName = computed(() =>
    this.catalog.ruleName(this.decision().incidentType, this.decision().severity),
  );
  protected readonly needs = computed(() =>
    (this.decision().needs ?? []).map((need, index) => this.needView(need, index)),
  );

  /** Assigned resources that the rule applied no longer counts. */
  protected readonly surplus = computed(() => {
    const names = new Map(
      this.assignments().map((assignment) => [assignment.resourceId, assignment.resourceName]),
    );
    return (this.decision().surplus ?? []).map((resource): SurplusView => ({
      resourceId: resource.resourceId ?? '',
      name: names.get(resource.resourceId) ?? '',
      // A resource without a type is not a gap of the catalog: it is not warned about.
      typeName: resource.resourceType
        ? this.catalog.resourceTypeName(resource.resourceType)
        : UNKNOWN_TYPE,
      assignedAt: resource.assignedAt,
    }));
  });
  protected readonly surplusTitle = computed(() => surplusTitle(this.surplus().length));

  private readonly sending = signal<ReadonlySet<string>>(new Set());
  /** Assigned in this recommendation: they stay disabled until the new one arrives without them. */
  private readonly assigned = linkedSignal<DecisionResponse, ReadonlySet<string>>({
    source: this.decision,
    computation: () => new Set(),
  });
  private readonly failures = signal<ReadonlyMap<string, AssignFailure>>(new Map());

  protected isSending(resourceId: string): boolean {
    return this.sending().has(resourceId);
  }

  protected isAssigned(resourceId: string): boolean {
    return this.assigned().has(resourceId);
  }

  protected failureOf(resourceId: string): string | undefined {
    return this.failures().get(resourceId)?.message;
  }

  /**
   * Failures of resources that are no longer in the need: a resource that
   * someone else took disappears from the recommendation when it reloads,
   * and its message stays with the need.
   */
  protected orphanFailures(need: NeedView): string[] {
    const shown = new Set(need.candidates.map((candidate) => candidate.id));
    return [...this.failures()]
      .filter(([resourceId, failure]) => failure.needKey === need.key && !shown.has(resourceId))
      .map(([resourceId, failure]) => `${resourceId}: ${failure.message}`);
  }

  protected assign(resourceId: string, needKey: string): void {
    this.failures.set(new Map());
    this.sending.update((ids) => new Set(ids).add(resourceId));
    this.incidents.assign(this.incidentId(), resourceId).subscribe({
      next: () => {
        this.stopSending(resourceId);
        this.assigned.update((ids) => new Set(ids).add(resourceId));
        this.changed.emit();
      },
      error: (error: unknown) => {
        this.stopSending(resourceId);
        const message = apiProblemOf(error)?.detail ?? 'No se ha podido asignar el recurso.';
        this.failures.update((failures) => new Map(failures).set(resourceId, { needKey, message }));
        this.changed.emit();
      },
    });
  }

  private stopSending(resourceId: string): void {
    this.sending.update((ids) => {
      const remaining = new Set(ids);
      remaining.delete(resourceId);
      return remaining;
    });
  }

  private needView(need: ResourceNeed, index: number): NeedView {
    const quantity = need.quantity ?? 0;
    const assigned = need.assigned ?? 0;
    const missing = Math.max(0, quantity - assigned);
    const candidates = (need.recommendations ?? []).map((candidate) =>
      this.candidateView(candidate),
    );
    return {
      key: need.label ?? String(index),
      name: alternativesName(
        (need.resourceTypes ?? []).map((type) => this.catalog.resourceTypeName(type)),
      ),
      quantity,
      assigned,
      covered: missing === 0,
      segments: Array.from({ length: quantity }, (_, segment) => segment < assigned),
      uncovered: Math.max(0, missing - candidates.length),
      candidates,
    };
  }

  private candidateView(candidate: ResourceRecommendation): CandidateView {
    return {
      id: candidate.resourceId ?? '',
      name: candidate.name ?? '',
      typeName: this.catalog.resourceTypeName(candidate.type),
      zoneName: candidate.zoneName,
      aerial: this.catalog.isAerial(candidate.type),
      time: formatMinutes(candidate.travelTimeMinutes),
      distance: formatKilometers(candidate.distanceKm),
      route: routeText(candidate.route, this.incidentZone()),
    };
  }
}
