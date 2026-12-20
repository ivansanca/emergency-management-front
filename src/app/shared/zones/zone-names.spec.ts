import { ZONES } from '../../features/incidents/new-incident/testing/new-incident-fixtures';
import { matchingZones, zoneKey, zoneNamed, zoneOfPlaceName } from './zone-names';

describe('zone names', () => {
  it('compare without case, accents nor extra spaces', () => {
    expect(zoneKey('  CAMALEÑO ')).toBe('camaleno');
    expect(zoneKey('San   Vicente de la Barquera')).toBe('san vicente de la barquera');
  });

  it('suggest every municipality that contains the text, those that start with it first', () => {
    expect(matchingZones(ZONES, 'san').map((zone) => zone.name)).toEqual([
      'Santander',
      'San Vicente de la Barquera',
      'San Pedro del Romeral',
    ]);
    expect(matchingZones(ZONES, '')).toHaveLength(ZONES.length);
  });

  it('find the municipality written, and none for a part of a name or nothing', () => {
    expect(zoneNamed(ZONES, 'cabuerniga')?.ineCode).toBe('39014');
    expect(zoneNamed(ZONES, 'Cabu')).toBeUndefined();
    expect(zoneNamed(ZONES, ' ')).toBeUndefined();
  });

  it('find the municipality of a place name, also with the article at the end', () => {
    const zones = [
      ...ZONES,
      { ineCode: '39025', name: 'Los Corrales de Buelna' },
      { ineCode: '39008', name: 'El Astillero' },
    ];

    expect(zoneOfPlaceName(zones, 'CABUÉRNIGA')?.ineCode).toBe('39014');
    expect(zoneOfPlaceName(zones, 'Los Corrales de Buelna')?.ineCode).toBe('39025');
    expect(zoneOfPlaceName(zones, 'Corrales de Buelna, Los')?.ineCode).toBe('39025');
    expect(zoneOfPlaceName(zones, 'Astillero (El)')?.ineCode).toBe('39008');
    expect(zoneOfPlaceName(zones, 'Torrelavega')).toBeUndefined();
    expect(zoneOfPlaceName(zones, 'Penagos, Los')).toBeUndefined();
  });
});
