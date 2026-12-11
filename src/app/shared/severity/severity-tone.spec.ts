import { severityTone } from './severity-tone';

describe('severityTone', () => {
  it('spreads the IGP levels from 0 to 3 over the ramp', () => {
    expect([0, 1, 2, 3].map((severity) => severityTone([0, 1, 2, 3], severity))).toEqual([
      'ochre',
      'amber',
      'orange',
      'red',
    ]);
  });

  it('spreads the structure fire levels from 1 to 4 over the same ramp', () => {
    expect([1, 2, 3, 4].map((severity) => severityTone([4, 3, 2, 1], severity))).toEqual([
      'ochre',
      'amber',
      'orange',
      'red',
    ]);
  });

  it('places a scale of two levels at both ends', () => {
    expect(severityTone([1, 2], 1)).toBe('ochre');
    expect(severityTone([1, 2], 2)).toBe('red');
  });

  it('takes the nearest end for a severity outside the levels', () => {
    expect(severityTone([0, 1, 2, 3], 4)).toBe('red');
    expect(severityTone([1, 2, 3, 4], 0)).toBe('ochre');
  });

  it('gives the lowest tone to a type with a single level, and none without levels', () => {
    expect(severityTone([2], 2)).toBe('ochre');
    expect(severityTone([], 2)).toBeUndefined();
  });
});
