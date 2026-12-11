import { incidentSourceLabel, incidentStatusLabel } from './fixed-labels';
import { resetUnknownCodeWarnings } from './unknown-code';

describe('fixed labels', () => {
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    resetUnknownCodeWarnings();
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => warn.mockRestore());

  it('names the statuses of an incident', () => {
    expect(incidentStatusLabel('ACTIVE')).toBe('Activo');
    expect(incidentStatusLabel('CLOSED')).toBe('Cerrado');
  });

  it('names the sources of an incident', () => {
    expect(incidentSourceLabel('MANUAL')).toBe('Operador del 112');
    expect(incidentSourceLabel('FIRMS')).toBe('Satélite (NASA FIRMS)');
    expect(incidentSourceLabel('SENSOR')).toBe('Sensor');
    expect(warn).not.toHaveBeenCalled();
  });

  it('never shows an unknown value, and warns once about it', () => {
    expect(incidentStatusLabel('ARCHIVED')).toBe('Estado desconocido');
    expect(incidentStatusLabel('ARCHIVED')).toBe('Estado desconocido');
    expect(incidentSourceLabel('DRONE')).toBe('Origen desconocido');
    expect(incidentSourceLabel(undefined)).toBe('Origen desconocido');

    expect(warn).toHaveBeenCalledTimes(3);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('incident status code "ARCHIVED"'));
  });

  it('does not take members of every object as values', () => {
    expect(incidentStatusLabel('toString')).toBe('Estado desconocido');
  });
});
