import type { IncidentDetail } from '../../../core/api/generated/api';
import { alternativesName, closedText, incidentHistory, routeText } from './incident-texts';

describe('incident texts', () => {
  describe('alternativesName', () => {
    it('says the shared words once', () => {
      expect(alternativesName(['Autobomba forestal', 'Autobomba rural'])).toBe(
        'Autobomba forestal o rural',
      );
      expect(alternativesName(['Autobomba forestal', 'Autobomba rural', 'Autobomba urbana'])).toBe(
        'Autobomba forestal, rural o urbana',
      );
    });

    it('lists names that share nothing', () => {
      expect(alternativesName(['Medio aéreo', 'Vehículo de mando'])).toBe(
        'Medio aéreo o vehículo de mando',
      );
    });

    it('keeps a whole name that is the start of another', () => {
      expect(alternativesName(['Autobomba', 'Autobomba rural'])).toBe(
        'Autobomba o autobomba rural',
      );
    });

    it('gives a single name as it is, and nothing without names', () => {
      expect(alternativesName(['Autobomba nodriza'])).toBe('Autobomba nodriza');
      expect(alternativesName([])).toBe('');
    });
  });

  describe('routeText', () => {
    it('goes from the station to the incident', () => {
      expect(routeText(['Cabuérniga', 'Ruente', 'Valdáliga'], 'Cabuérniga')).toBe(
        'Valdáliga › Ruente › Cabuérniga',
      );
    });

    it('leaves a route that already ends at the incident', () => {
      expect(routeText(['Valdáliga', 'Ruente', 'Cabuérniga'], 'Cabuérniga')).toBe(
        'Valdáliga › Ruente › Cabuérniga',
      );
    });

    it('gives nothing without a route', () => {
      expect(routeText([], 'Cabuérniga')).toBe('');
      expect(routeText(undefined)).toBe('');
    });
  });

  describe('incidentHistory', () => {
    it('puts detections, assignments and releases from the most recent', () => {
      const detail: IncidentDetail = {
        detections: [
          { observedAt: '2026-11-27T13:40:00Z', source: 'FIRMS' },
          { receivedAt: '2026-11-27T13:50:00Z', source: 'MANUAL' },
          { source: 'SENSOR' },
        ],
        assignments: [
          {
            resourceName: 'Autobomba',
            assignedAt: '2026-11-27T13:45:00Z',
            releasedAt: '2026-11-27T13:50:00Z',
          },
          { resourceName: 'Sin fecha' },
        ],
      };

      expect(incidentHistory(detail)).toEqual([
        { kind: 'release', at: '2026-11-27T13:50:00Z', subject: 'Autobomba' },
        { kind: 'detection', at: '2026-11-27T13:50:00Z', subject: 'MANUAL' },
        { kind: 'assignment', at: '2026-11-27T13:45:00Z', subject: 'Autobomba' },
        { kind: 'detection', at: '2026-11-27T13:40:00Z', subject: 'FIRMS' },
      ]);
    });

    it('is empty for an incident without activity', () => {
      expect(incidentHistory({})).toEqual([]);
    });
  });

  describe('closedText', () => {
    it('says how many resources were released', () => {
      expect(closedText(0)).toBe('Incidente cerrado. No tenía recursos asignados.');
      expect(closedText(undefined)).toBe('Incidente cerrado. No tenía recursos asignados.');
      expect(closedText(1)).toBe('Incidente cerrado. Se ha liberado 1 recurso.');
      expect(closedText(3)).toBe('Incidente cerrado. Se han liberado 3 recursos.');
    });
  });
});
