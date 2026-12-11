import { Component, computed, inject, input } from '@angular/core';
import { Catalog } from '../../core/catalog/catalog';
import { severityTone } from './severity-tone';

/**
 * The severity of an incident: scale and number on the colour of its level,
 * and the description of the level next to it. The colour never goes alone.
 */
@Component({
  selector: 'em-severity-plate',
  templateUrl: './severity-plate.html',
  styleUrl: './severity-plate.scss',
})
export class SeverityPlate {
  private readonly catalog = inject(Catalog);

  /** Code of the incident type. */
  readonly type = input.required<string | undefined>();
  readonly severity = input.required<number>();

  protected readonly text = computed(() => this.catalog.severity(this.type(), this.severity()));
  protected readonly tone = computed(() =>
    severityTone(
      this.catalog.levels(this.type()).flatMap((level) => level.severity ?? []),
      this.severity(),
    ),
  );
}
