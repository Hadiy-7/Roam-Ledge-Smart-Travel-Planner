import type { RailStation } from '../types/rail.ts';

export type RailEndpointResolutionStatus =
  | 'empty'
  | 'auto_resolved'
  | 'ambiguous'
  | 'no_match';

export interface RailEndpointResolution {
  status: RailEndpointResolutionStatus;
  station: RailStation | null;
  candidates: RailStation[];
  differsFromTrip: boolean;
}

export function normalizeRailPlaceText(raw: string): string {
  return (raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function dedupeStations(candidates: RailStation[]): RailStation[] {
  const seen = new Set<string>();
  const out: RailStation[] = [];
  for (const c of candidates) {
    const code = (c.code || '').trim().toUpperCase();
    const name = (c.name || '').trim();
    if (!code || !name || seen.has(code)) continue;
    seen.add(code);
    out.push({
      ...c,
      code,
      name,
    });
  }
  return out;
}

/**
 * Returns true when the selected station does not match the trip endpoint text
 * by exact normalized code or exact normalized station name.
 */
export function doesStationDifferFromTripPlace(
  station: Pick<RailStation, 'code' | 'name'>,
  tripPlace: string
): boolean {
  const target = normalizeRailPlaceText(tripPlace);
  if (!target) return false;
  return (
    normalizeRailPlaceText(station.code) !== target &&
    normalizeRailPlaceText(station.name) !== target
  );
}

/**
 * Auto-selects a rail station ONLY when there is a single candidate whose
 * normalized code or name exactly matches the normalized trip place text.
 * Ambiguous, prefix/substring, or fuzzy matches always require explicit user choice.
 */
export function resolveRailEndpoint(
  place: string,
  candidates: RailStation[]
): RailEndpointResolution {
  const target = normalizeRailPlaceText(place);
  if (!target) {
    return {
      status: 'empty',
      station: null,
      candidates: [],
      differsFromTrip: false,
    };
  }

  const unique = dedupeStations(candidates);
  if (unique.length === 0) {
    return {
      status: 'no_match',
      station: null,
      candidates: [],
      differsFromTrip: false,
    };
  }

  const exactMatches = unique.filter(
    (station) =>
      normalizeRailPlaceText(station.code) === target ||
      normalizeRailPlaceText(station.name) === target
  );

  if (exactMatches.length === 1) {
    return {
      status: 'auto_resolved',
      station: exactMatches[0],
      candidates: unique,
      differsFromTrip: false,
    };
  }

  return {
    status: 'ambiguous',
    station: null,
    candidates: unique,
    differsFromTrip: false,
  };
}
