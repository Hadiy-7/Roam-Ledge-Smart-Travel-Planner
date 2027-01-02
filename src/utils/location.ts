import type { NearbyTransitPlace, SavedLocationPoint, TripPlan } from '../types/travel.ts';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface GeolocationResult {
  ok: boolean;
  coords?: LatLngPoint;
  accuracyMeters?: number | null;
  errorKind?: 'denied' | 'unavailable' | 'timeout' | 'unsupported';
  message?: string;
}

export interface GeolocationLike {
  getCurrentPosition: (
    success: (pos: { coords: { latitude: number; longitude: number; accuracy?: number } }) => void,
    error: (err: { code: number; message?: string }) => void,
    options?: PositionOptions
  ) => void;
}

export function isValidLatLng(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function formatCoords(lat: number, lng: number, precision = 4): string {
  return `${lat.toFixed(precision)}, ${lng.toFixed(precision)}`;
}

/**
 * Great-circle Haversine distance in kilometers rounded to 1 decimal place.
 */
export function haversineDistanceKm(a: LatLngPoint, b: LatLngPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
  return Math.round(R * c * 10) / 10;
}

export function mapGeolocationError(code: number): {
  errorKind: 'denied' | 'unavailable' | 'timeout';
  message: string;
} {
  switch (code) {
    case 1:
      return {
        errorKind: 'denied',
        message:
          'Location permission was denied. You can search manually or choose a point on the map instead.',
      };
    case 3:
      return {
        errorKind: 'timeout',
        message:
          'Getting your current location timed out. Try again, choose on the map, or enter a city/station manually.',
      };
    default:
      return {
        errorKind: 'unavailable',
        message:
          'Your current location is unavailable right now. Use manual text search or choose a point on the map.',
      };
  }
}

/**
 * Requests browser geolocation strictly once on demand (never watchPosition / background tracking).
 */
export function requestCurrentLocationOnce(
  geo?: GeolocationLike | null,
  timeoutMs = 10_000
): Promise<GeolocationResult> {
  const impl =
    geo !== undefined
      ? geo
      : typeof navigator !== 'undefined' && navigator.geolocation
        ? navigator.geolocation
        : null;

  if (!impl || typeof impl.getCurrentPosition !== 'function') {
    return Promise.resolve({
      ok: false,
      errorKind: 'unsupported',
      message:
        'This browser does not support location access. Use manual search or the map picker.',
    });
  }

  return new Promise((resolve) => {
    impl.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        if (!isValidLatLng(lat, lng)) {
          resolve({
            ok: false,
            errorKind: 'unavailable',
            message: 'Received invalid coordinates. Please search manually or choose on the map.',
          });
          return;
        }
        resolve({
          ok: true,
          coords: { lat, lng },
          accuracyMeters:
            typeof pos.coords.accuracy === 'number' && Number.isFinite(pos.coords.accuracy)
              ? Math.round(pos.coords.accuracy)
              : null,
        });
      },
      (err) => {
        const mapped = mapGeolocationError(err.code);
        resolve({
          ok: false,
          errorKind: mapped.errorKind,
          message: mapped.message,
        });
      },
      {
        enableHighAccuracy: false,
        timeout: timeoutMs,
        maximumAge: 60_000,
      }
    );
  });
}

export function createConfirmedLocation(input: {
  label: string;
  lat: number;
  lng: number;
  source: SavedLocationPoint['source'];
  placeId?: string;
  nowIso?: string;
}): SavedLocationPoint {
  const cleanLabel = input.label.trim();
  return {
    label: cleanLabel || formatCoords(input.lat, input.lng),
    lat: Math.round(input.lat * 1_000_000) / 1_000_000,
    lng: Math.round(input.lng * 1_000_000) / 1_000_000,
    source: input.source,
    confirmedAt: input.nowIso || new Date().toISOString(),
    ...(input.placeId ? { placeId: input.placeId } : {}),
  };
}

/**
 * Pure helper to swap origin and destination along with their confirmed map pins.
 * Legacy hub/bus-stop fields are swapped only when already present on an old object.
 */
export function swapTripEndpoints<
  T extends Pick<
    TripPlan,
    | 'origin'
    | 'originLocation'
    | 'dest'
    | 'destLocation'
  > &
    Partial<Pick<TripPlan, 'originHub' | 'originBusStop' | 'destHub' | 'destBusStop'>>,
>(state: T): T {
  const hasOriginHub = 'originHub' in state || 'destHub' in state;
  const hasOriginBusStop = 'originBusStop' in state || 'destBusStop' in state;
  return {
    ...state,
    origin: state.dest,
    ...(hasOriginHub ? { originHub: state.destHub } : {}),
    ...(hasOriginBusStop ? { originBusStop: state.destBusStop } : {}),
    originLocation: state.destLocation ?? null,
    dest: state.origin,
    ...(hasOriginHub ? { destHub: state.originHub } : {}),
    ...(hasOriginBusStop ? { destBusStop: state.originBusStop } : {}),
    destLocation: state.originLocation ?? null,
  };
}

/**
 * Sorts candidate nearby transit places by distance from the confirmed pin without auto-selecting any.
 */
export function rankNearbyTransitPlaces(
  originPin: LatLngPoint,
  candidates: Array<{
    id: string;
    name: string;
    address: string;
    lat: number;
    lng: number;
    kind: 'train_station' | 'bus_stop';
    verifiedStationCode?: string | null;
  }>,
  limit = 8
): NearbyTransitPlace[] {
  return candidates
    .filter((c) => isValidLatLng(c.lat, c.lng) && c.name.trim().length > 0)
    .map((c) => ({
      id: c.id,
      name: c.name.trim(),
      address: c.address.trim(),
      lat: c.lat,
      lng: c.lng,
      kind: c.kind,
      distanceKm: haversineDistanceKm(originPin, { lat: c.lat, lng: c.lng }),
      verifiedStationCode: c.verifiedStationCode ?? null,
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm || a.name.localeCompare(b.name))
    .slice(0, limit);
}

/**
 * Validates whether a confirmed map pin alone can be used as a train station search endpoint.
 * A map pin is never a railway station; the user must explicitly select a station.
 */
export function isTrainEndpointFromPinOnly(
  stationCode: string,
  location?: SavedLocationPoint | null
): boolean {
  return Boolean(location && !stationCode.trim());
}

/**
 * Detects whether an error/status indicates Google Maps quota exhaustion.
 */
export function isMapsQuotaError(err: unknown): boolean {
  if (!err) return false;
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('OverQuotaMapError') ||
    msg.includes('QuotaExceededError') ||
    msg.includes('429')
  );
}
