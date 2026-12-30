import {describe, expect, it} from 'vitest';
import {
  getPlaceCoordinates,
  googleMapsUrl,
  parseGedcomCoordinate,
  PlaceDisplay,
  shortenPlace,
} from './place_util';

const LONG = 'Cyclone, Keating Township, McKean, Pennsylvania, United States';

describe('shortenPlace', () => {
  it('returns full place unchanged in FULL mode', () => {
    expect(shortenPlace(LONG, PlaceDisplay.FULL)).toBe(LONG);
  });

  it('returns undefined in HIDE mode', () => {
    expect(shortenPlace(LONG, PlaceDisplay.HIDE)).toBeUndefined();
  });

  it('defaults to 2 components in SHORT mode', () => {
    expect(shortenPlace(LONG, PlaceDisplay.SHORT)).toBe(
      'Cyclone, Keating Township',
    );
  });

  it('keeps first N components when count is specified', () => {
    expect(shortenPlace(LONG, PlaceDisplay.SHORT, 1)).toBe('Cyclone');
    expect(shortenPlace(LONG, PlaceDisplay.SHORT, 3)).toBe(
      'Cyclone, Keating Township, McKean',
    );
  });

  it('leaves place unchanged when it has fewer parts than count', () => {
    expect(shortenPlace('Berlin, Germany', PlaceDisplay.SHORT, 3)).toBe(
      'Berlin, Germany',
    );
  });

  it('leaves single-component place unchanged in SHORT mode', () => {
    expect(shortenPlace('Germany', PlaceDisplay.SHORT)).toBe('Germany');
  });

  it('handles undefined place', () => {
    expect(shortenPlace(undefined, PlaceDisplay.SHORT)).toBeUndefined();
  });

  it('handles empty string', () => {
    expect(shortenPlace('', PlaceDisplay.SHORT)).toBe('');
  });

  it('is idempotent — applying SHORT twice with same count gives same result', () => {
    const once = shortenPlace(LONG, PlaceDisplay.SHORT, 2);
    expect(shortenPlace(once, PlaceDisplay.SHORT, 2)).toBe(once);
  });
});

describe('parseGedcomCoordinate', () => {
  it('parses hemispheres', () => {
    expect(parseGedcomCoordinate('N51.5', 'N', 'S')).toBe(51.5);
    expect(parseGedcomCoordinate('S51.5', 'N', 'S')).toBe(-51.5);
    expect(parseGedcomCoordinate('E19.79', 'E', 'W')).toBe(19.79);
    expect(parseGedcomCoordinate('W19.79', 'E', 'W')).toBe(-19.79);
  });
  it('rejects malformed input', () => {
    expect(parseGedcomCoordinate(undefined, 'N', 'S')).toBeUndefined();
    expect(parseGedcomCoordinate('51.5', 'N', 'S')).toBeUndefined();
    expect(parseGedcomCoordinate('Nabc', 'N', 'S')).toBeUndefined();
    expect(parseGedcomCoordinate('E10', 'N', 'S')).toBeUndefined();
  });
});

describe('getPlaceCoordinates', () => {
  const entry = (tree: any[]) => ({tag: 'PLAC', data: 'X', tree}) as any;
  it('reads MAP coordinates', () => {
    const place = entry([
      {
        tag: 'MAP',
        data: '',
        tree: [
          {tag: 'LATI', data: 'N51.742099', tree: []},
          {tag: 'LONG', data: 'E19.796532', tree: []},
        ],
      },
    ]);
    const coords = getPlaceCoordinates(place)!;
    expect(coords).toEqual({lat: 51.742099, lng: 19.796532});
    expect(googleMapsUrl(coords)).toBe(
      'https://www.google.com/maps/search/?api=1&query=51.742099,19.796532',
    );
  });
  it('returns undefined without MAP or with partial data', () => {
    expect(getPlaceCoordinates(entry([]))).toBeUndefined();
    expect(
      getPlaceCoordinates(
        entry([
          {tag: 'MAP', data: '', tree: [{tag: 'LATI', data: 'N1', tree: []}]},
        ]),
      ),
    ).toBeUndefined();
  });
});
