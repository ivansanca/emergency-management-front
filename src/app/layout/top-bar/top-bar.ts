import { Component } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink, RouterLinkActive } from '@angular/router';

interface Section {
  readonly label: string;
  readonly path: string;
}

@Component({
  selector: 'em-top-bar',
  imports: [RouterLink, RouterLinkActive, MatButton],
  templateUrl: './top-bar.html',
  styleUrl: './top-bar.scss',
})
export class TopBar {
  protected readonly sections: readonly Section[] = [
    { label: 'Situación', path: '/situacion' },
    { label: 'Incidentes', path: '/incidentes' },
    { label: 'Recursos', path: '/recursos' },
  ];
}
