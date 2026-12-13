import {
  FOREST_FIRE_CABUERNIGA,
  FOREST_FIRE_CAMALENO,
  FOREST_FIRE_NOWHERE,
  OPEN_INCIDENTS,
  STRUCTURE_FIRE_SANTANDER,
} from '../../shared/map/testing/open-incidents';
import { byLatestDetection, filterIncidents, hasFilter, situationCounts } from './situation-logic';

const ids = (incidents: { id?: string }[]) => incidents.map((incident) => incident.id);

describe('situation logic', () => {
  describe('filterIncidents', () => {
    it('keeps every incident without filters', () => {
      expect(filterIncidents(OPEN_INCIDENTS, {})).toEqual(OPEN_INCIDENTS);
      expect(hasFilter({})).toBe(false);
    });

    it('keeps the incidents of the type', () => {
      expect(ids(filterIncidents(OPEN_INCIDENTS, { type: 'STRUCTURE_FIRE' }))).toEqual(['INC-2']);
      expect(hasFilter({ type: 'STRUCTURE_FIRE' })).toBe(true);
    });

    it('keeps the incidents of the type and the source at once', () => {
      const filter = { type: 'FOREST_FIRE', source: 'MANUAL' };

      expect(ids(filterIncidents(OPEN_INCIDENTS, filter))).toEqual(['INC-4']);
      expect(hasFilter({ source: 'MANUAL' })).toBe(true);
    });
  });

  describe('byLatestDetection', () => {
    it('puts the most recently detected first', () => {
      expect(ids(byLatestDetection(OPEN_INCIDENTS))).toEqual(['INC-2', 'INC-1', 'INC-4', 'INC-3']);
    });

    it('goes by the registration without a detection, and puts last those without either', () => {
      const registeredOnly = { ...FOREST_FIRE_CAMALENO, lastDetectedAt: undefined };
      const unknown = { ...FOREST_FIRE_NOWHERE, lastDetectedAt: undefined, receivedAt: undefined };

      expect(ids(byLatestDetection([unknown, registeredOnly, FOREST_FIRE_CABUERNIGA]))).toEqual([
        'INC-1',
        'INC-3',
        'INC-4',
      ]);
    });

    it('keeps a steady order between incidents detected at the same time', () => {
      const twin = { ...FOREST_FIRE_CABUERNIGA, id: 'INC-0' };

      expect(ids(byLatestDetection([FOREST_FIRE_CABUERNIGA, twin]))).toEqual(['INC-0', 'INC-1']);
    });

    it('does not change the list it is given', () => {
      const incidents = [FOREST_FIRE_CAMALENO, STRUCTURE_FIRE_SANTANDER];

      byLatestDetection(incidents);

      expect(ids(incidents)).toEqual(['INC-3', 'INC-2']);
    });
  });

  describe('situationCounts', () => {
    it('counts the open incidents, those without resources and the available resources', () => {
      expect(situationCounts(OPEN_INCIDENTS, 12)).toEqual({
        open: 4,
        withoutResources: 2,
        availableResources: 12,
      });
    });

    it('takes an incident without the field as without resources', () => {
      expect(situationCounts([{}], undefined)).toEqual({
        open: 1,
        withoutResources: 1,
        availableResources: undefined,
      });
    });
  });
});
