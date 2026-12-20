import { Component, computed, inject, input, linkedSignal, output, viewChild } from '@angular/core';
import { MatAutocomplete, MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { MatOption } from '@angular/material/core';
import { ZonesApi } from '../../core/api/zones-api';
import { matchingZones, zoneNamed } from './zone-names';

/**
 * The municipality filter of a list: written and chosen from the list of
 * /api/zones, as in the new report. It applies once a municipality is
 * chosen or written whole, and stops applying when the field is emptied.
 */
@Component({
  selector: 'em-zone-filter',
  imports: [MatAutocomplete, MatAutocompleteTrigger, MatOption],
  templateUrl: './zone-filter.html',
  styleUrl: './zone-filter.scss',
})
export class ZoneFilter {
  readonly inputId = input.required<string>();
  readonly label = input('Municipio');
  /** INE code of the municipality that filters, if one does. */
  readonly zoneCode = input<string | undefined>();
  readonly zoneCodeChange = output<string | undefined>();

  private readonly trigger = viewChild.required(MatAutocompleteTrigger);
  private readonly zonesResource = inject(ZonesApi).list();
  private readonly zones = computed(() =>
    this.zonesResource.hasValue() ? (this.zonesResource.value() ?? []) : [],
  );

  /** What the field says: the name of the municipality filtering, until the operator writes. */
  protected readonly text = linkedSignal(
    () => this.zones().find((zone) => zone.ineCode === this.zoneCode())?.name ?? '',
  );
  protected readonly suggestions = computed(() => matchingZones(this.zones(), this.text()));
  /** A name that is not in the list was left in the field; a new filter starts without it. */
  protected readonly unknown = linkedSignal({ source: this.zoneCode, computation: () => false });
  protected readonly errorId = computed(() => `${this.inputId()}-error`);

  protected write(event: Event): void {
    this.text.set((event.target as HTMLInputElement).value);
    this.unknown.set(false);
    if (!this.text().trim() && this.zoneCode()) {
      this.zoneCodeChange.emit(undefined);
    }
  }

  protected choose(name: string): void {
    this.text.set(name);
    this.apply();
  }

  /**
   * On leaving the field: a name written whole applies as if it had been
   * chosen. While the list is open, clicking an option or outside also
   * leaves it: then the list decides when it closes.
   */
  protected commit(): void {
    if (!this.trigger().panelOpen) {
      this.apply();
    }
  }

  protected apply(): void {
    if (!this.text().trim()) {
      return;
    }
    const zone = zoneNamed(this.zones(), this.text());
    this.unknown.set(!zone);
    // Choosing and closing the list may both apply it before the address changes: the
    // second navigation is the same as the first.
    if (zone && zone.ineCode !== this.zoneCode()) {
      this.zoneCodeChange.emit(zone.ineCode);
    }
  }
}
