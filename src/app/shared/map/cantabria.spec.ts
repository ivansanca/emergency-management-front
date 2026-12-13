import { CANTABRIA_BOUNDS, insideCantabria } from './cantabria';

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
