import { Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { CoreAvailability } from '../../core/api/core-availability';

/**
 * Global notice while the core does not answer. The live region is always in
 * the page, so screen readers announce the notice when it appears.
 */
@Component({
  selector: 'em-core-unavailable-notice',
  imports: [MatButton],
  templateUrl: './core-unavailable-notice.html',
  styleUrl: './core-unavailable-notice.scss',
})
export class CoreUnavailableNotice {
  protected readonly availability = inject(CoreAvailability);
}
