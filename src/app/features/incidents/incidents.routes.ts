import { Routes } from '@angular/router';
import { IncidentDetailPage } from './incident-detail/incident-detail-page';
import { IncidentListPage } from './incident-list/incident-list-page';
import { NewIncidentPage } from './new-incident/new-incident-page';

export default [
  { path: '', title: 'Incidentes', component: IncidentListPage },
  { path: 'nuevo', title: 'Nuevo aviso', component: NewIncidentPage },
  { path: ':id', title: 'Detalle del incidente', component: IncidentDetailPage },
] satisfies Routes;
