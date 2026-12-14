import { CANTABRIA_BOUNDS, distanceMeters, insideCantabria } from './cantabria';

describe('insideCantabria', () => {
  it('takes in the points of the rectangle of the core, limits included', () => {
    expect(insideCantabria({ latitude: 43.4623, longitude: -3.81 })).toBe(true);
    expect(
      insideCantabria({
        latitude: CANTABRIA_BOUNDS.minLatitude,
        longitude: CANTABRIA_BOUNDS.maxLongitude,
      }),
    ).toBe(true);
    expect(
      insideCantabria({
        latitude: CANTABRIA_BOUNDS.maxLatitude,
        longitude: CANTABRIA_BOUNDS.minLongitude,
      }),
    ).toBe(true);
  });

  it.each([
    ['south', 42.6499, -4],
    ['north, at sea', 43.6001, -4],
    ['west', 43.2, -4.9501],
    ['east', 43.2, -3.0499],
  ])('leaves out a point to the %s', (_side, latitude, longitude) => {
    expect(insideCantabria({ latitude, longitude })).toBe(false);
  });
});

describe('distanceMeters', () => {
  it('measures along the surface of the Earth', () => {
    const calleAlta = { latitude: 43.4603, longitude: -3.811 };

    expect(distanceMeters(calleAlta, calleAlta)).toBe(0);
    // A thousandth of a degree of latitude is about 111 m.
    expect(distanceMeters(calleAlta, { latitude: 43.4613, longitude: -3.811 })).toBeCloseTo(
      111.2,
      0,
    );
    // Santander to Torrelavega, about 20 km.
    const km = distanceMeters(calleAlta, { latitude: 43.3494, longitude: -4.0478 }) / 1000;
    expect(km).toBeGreaterThan(21);
    expect(km).toBeLessThan(23);
  });
});
