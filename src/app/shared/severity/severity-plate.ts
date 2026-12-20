import { booleanAttribute, Component, computed, inject, input } from '@angular/core';
import { Catalog } from '../../core/catalog/catalog';
import { incidentTone } from './severity-tone';

/**
 * The severity of an incident: scale and number on the colour of its level,
 * and the description of the level next to it. The colour never goes alone.
 */
@Component({
  selector: 'em-severity-plate',
  templateUrl: './severity-plate.html',
  styleUrl: './severity-plate.scss',
  host: { '[class.compact]': 'compact()' },
})
export class SeverityPlate {
  private readonly catalog = inject(Catalog);

  /** Code of the incident type. */
  readonly type = input.required<string | undefined>();
  readonly severity = input.required<number>();
  /** Smaller, for lists and cards: the description is still there. */
  readonly compact = input(false, { transform: booleanAttribute });
  /**
   * Only the plate on screen, for a column of plates. The description stays
   * for screen readers: the severity is never the number alone.
   */
  readonly plateOnly = input(false, { transform: booleanAttribute });

  protected readonly text = computed(() => this.catalog.severity(this.type(), this.severity()));
  protected readonly tone = computed(() =>
    incidentTone(this.catalog, this.type(), this.severity()),
  );
}
