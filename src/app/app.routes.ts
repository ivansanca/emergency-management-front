import { Routes } from '@angular/router';
import { NotFoundPage } from './layout/not-found-page/not-found-page';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'situacion' },
  {
    path: 'situacion',
    loadChildren: () => import('./features/situation/situation.routes'),
  },
  {
    path: 'incidentes',
    loadChildren: () => import('./features/incidents/incidents.routes'),
  },
  {
    path: 'recursos',
    loadChildren: () => import('./features/resources/resources.routes'),
  },
  { path: '**', title: 'Página no encontrada', component: NotFoundPage },
];
