import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'em-not-found-page',
  imports: [RouterLink],
  template: `
    <h1>Página no encontrada</h1>
    <p>La dirección no corresponde a ninguna pantalla de la consola.</p>
    <p><a routerLink="/situacion">Ir a Situación</a></p>
  `,
})
export class NotFoundPage {}
