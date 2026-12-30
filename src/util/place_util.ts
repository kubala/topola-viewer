export enum PlaceDisplay {
  FULL,
  SHORT,
  HIDE,
}

export const DEFAULT_PLACE_DISPLAY_COUNT = 2;

/**
 * Shortens a GEDCOM place string for display in chart nodes.
 *
 * GEDCOM places are comma-separated from most-specific to least-specific,
 * e.g. "Cyclone, McKean, Pennsylvania, United States".
 * SHORT keeps the first `count` components (most-specific).
 * HIDE removes the place entirely.
 */
export function shortenPlace(
  place: string | undefined,
  mode: PlaceDisplay,
  count: number = DEFAULT_PLACE_DISPLAY_COUNT,
): string | undefined {
  if (!place || mode === PlaceDisplay.FULL) {
    return place;
  }
  if (mode === PlaceDisplay.HIDE) {
    return undefined;
  }
  const parts = place
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length <= count) {
    return place;
  }
  return parts.slice(0, count).join(', ');
}

export interface Coordinates {
  lat: number;
  lng: number;
}

/**
 * Parses a GEDCOM coordinate such as "N51.742099" or "W19.5".
 * `positive` and `negative` are the hemisphere letters, e.g. 'N' and 'S'.
 */
export function parseGedcomCoordinate(
  value: string | undefined,
  positive: string,
  negative: string,
): number | undefined {
  const match = value
    ?.trim()
    .match(
      new RegExp(`^([${positive}${negative}])\\s*(\\d+(?:\\.\\d+)?)$`, 'i'),
    );
  if (!match) {
    return undefined;
  }
  const number = parseFloat(match[2]);
  return match[1].toUpperCase() === negative ? -number : number;
}

/** Extracts coordinates from a GEDCOM PLAC entry's MAP/LATI/LONG sub-entries. */
export function getPlaceCoordinates(placeEntry: {
  tree: {tag: string; data: string; tree: {tag: string; data: string}[]}[];
}): Coordinates | undefined {
  const map = placeEntry.tree.find((e) => e.tag === 'MAP');
  const lat = parseGedcomCoordinate(
    map?.tree.find((e) => e.tag === 'LATI')?.data,
    'N',
    'S',
  );
  const lng = parseGedcomCoordinate(
    map?.tree.find((e) => e.tag === 'LONG')?.data,
    'E',
    'W',
  );
  return lat === undefined || lng === undefined ? undefined : {lat, lng};
}

export function googleMapsUrl(coords: Coordinates): string {
  return `https://www.google.com/maps/search/?api=1&query=${coords.lat},${coords.lng}`;
}
