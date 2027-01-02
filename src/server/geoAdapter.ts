import { isValidLatLng } from '../utils/location.ts';

export interface ReverseGeocodeResponse {
  state: 'ok' | 'not_configured' | 'error' | 'quota_exceeded' | 'zero_results';
  label: string | null;
  formattedAddress: string | null;
  locality: string | null;
  adminArea: string | null;
  placeId: string | null;
  lat: number;
  lng: number;
  message: string;
}

export interface GeoAdapterOptions {
  fetchImpl?: typeof fetch;
  nowMs?: () => number;
}

interface AddressComponent {
  long_name: string;
  short_name: string;
  types: string[];
}

interface GeocodeResultItem {
  formatted_address?: string;
  place_id?: string;
  address_components?: AddressComponent[];
}

interface GeocodeApiPayload {
  status?: string;
  error_message?: string;
  results?: GeocodeResultItem[];
}

interface GeoCacheEntry {
  value: ReverseGeocodeResponse;
  expiresAt: number;
}

export const GEO_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const GEO_CACHE_MAX_ENTRIES = 250;
export const GEO_MAX_RESPONSE_BYTES = 256 * 1024; // 256 KB

const geoCache = new Map<string, GeoCacheEntry>();
const inFlightGeo = new Map<string, Promise<ReverseGeocodeResponse>>();

export function clearGeoCache(): void {
  geoCache.clear();
  inFlightGeo.clear();
}

export function getGeoCacheSize(): number {
  return geoCache.size;
}

export function makeGeoCacheKey(lat: number, lng: number): string {
  return `${lat.toFixed(4)},${lng.toFixed(4)}`;
}

function getCachedGeo(key: string, nowMs: number): ReverseGeocodeResponse | null {
  const hit = geoCache.get(key);
  if (!hit) return null;
  if (nowMs >= hit.expiresAt) {
    geoCache.delete(key);
    return null;
  }
  // Refresh LRU order
  geoCache.delete(key);
  geoCache.set(key, hit);
  return hit.value;
}

function setCachedGeo(key: string, value: ReverseGeocodeResponse, nowMs: number): void {
  if (geoCache.size >= GEO_CACHE_MAX_ENTRIES) {
    const oldestKey = geoCache.keys().next().value;
    if (oldestKey !== undefined) {
      geoCache.delete(oldestKey);
    }
  }
  geoCache.set(key, { value, expiresAt: nowMs + GEO_CACHE_TTL_MS });
}

function pickComponent(components: AddressComponent[] | undefined, type: string): string | null {
  if (!Array.isArray(components)) return null;
  const hit = components.find((c) => Array.isArray(c.types) && c.types.includes(type));
  return hit?.long_name || null;
}

/**
 * Reads the server-only Google Maps Geocoding API key.
 * Intentionally does NOT fall back to browser-exposed VITE_GOOGLE_MAPS_API_KEY.
 */
export function readMapsServerKey(env: NodeJS.ProcessEnv = process.env): string {
  return (env.GOOGLE_MAPS_API_KEY || '').trim();
}

export function parseStrictLatLng(
  rawLat: string | null | undefined,
  rawLng: string | null | undefined
): { ok: true; lat: number; lng: number } | { ok: false; message: string } {
  if (
    typeof rawLat !== 'string' ||
    typeof rawLng !== 'string' ||
    rawLat.trim() === '' ||
    rawLng.trim() === ''
  ) {
    return {
      ok: false,
      message: 'Both lat and lng query parameters are required.',
    };
  }
  const lat = Number(rawLat.trim());
  const lng = Number(rawLng.trim());
  if (!isValidLatLng(lat, lng)) {
    return {
      ok: false,
      message: 'Invalid latitude or longitude coordinates.',
    };
  }
  return { ok: true, lat, lng };
}

async function readBoundedJson(res: Response, maxBytes: number): Promise<GeocodeApiPayload | null> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    return null;
  }
  const contentLength = Number(res.headers.get('content-length') || '0');
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return null;
  }
  const text = await res.text();
  if (text.length > maxBytes) {
    return null;
  }
  try {
    return JSON.parse(text) as GeocodeApiPayload;
  } catch {
    return null;
  }
}

export async function reverseGeocodeServer(
  lat: number,
  lng: number,
  apiKey: string = readMapsServerKey(),
  options: GeoAdapterOptions = {}
): Promise<ReverseGeocodeResponse> {
  if (!isValidLatLng(lat, lng)) {
    return {
      state: 'error',
      label: null,
      formattedAddress: null,
      locality: null,
      adminArea: null,
      placeId: null,
      lat,
      lng,
      message: 'Invalid latitude or longitude coordinates.',
    };
  }

  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    return {
      state: 'not_configured',
      label: null,
      formattedAddress: null,
      locality: null,
      adminArea: null,
      placeId: null,
      lat,
      lng,
      message:
        'Geocoding service is not configured on the server. Confirm the coordinates with a custom label or use manual text search.',
    };
  }

  const nowMs = options.nowMs ? options.nowMs() : Date.now();
  const cacheKey = makeGeoCacheKey(lat, lng);
  const cached = getCachedGeo(cacheKey, nowMs);
  if (cached) {
    return { ...cached, lat, lng };
  }

  const pending = inFlightGeo.get(cacheKey);
  if (pending) {
    const shared = await pending;
    return { ...shared, lat, lng };
  }

  const params = new URLSearchParams({
    latlng: `${lat.toFixed(6)},${lng.toFixed(6)}`,
    key: cleanKey,
    language: 'en',
  });

  const fetchImpl = options.fetchImpl || fetch;

  const reqPromise = (async (): Promise<ReverseGeocodeResponse> => {
  try {
    const res = await fetchImpl(`https://maps.googleapis.com/maps/api/geocode/json?${params.toString()}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(7000),
    });

    if (res.status === 429) {
      return {
        state: 'quota_exceeded',
        label: null,
        formattedAddress: null,
        locality: null,
        adminArea: null,
        placeId: null,
        lat,
        lng,
        message: 'Google Maps Platform geocoding quota reached. Use manual search instead.',
      };
    }

    if (!res.ok) {
      return {
        state: 'error',
        label: null,
        formattedAddress: null,
        locality: null,
        adminArea: null,
        placeId: null,
        lat,
        lng,
        message: `Reverse geocoding returned HTTP ${res.status}. You can still edit the label manually.`,
      };
    }

    const payload = await readBoundedJson(res, GEO_MAX_RESPONSE_BYTES);
    if (!payload) {
      return {
        state: 'error',
        label: null,
        formattedAddress: null,
        locality: null,
        adminArea: null,
        placeId: null,
        lat,
        lng,
        message: 'Reverse geocoding returned an invalid response. Enter a place name manually.',
      };
    }

    if (payload.status === 'OVER_QUERY_LIMIT' || payload.status === 'OVER_DAILY_LIMIT') {
      return {
        state: 'quota_exceeded',
        label: null,
        formattedAddress: null,
        locality: null,
        adminArea: null,
        placeId: null,
        lat,
        lng,
        message: 'Google Maps Platform geocoding quota reached. Use manual search instead.',
      };
    }

    if (payload.status === 'ZERO_RESULTS' || !payload.results?.length) {
      const zeroRes: ReverseGeocodeResponse = {
        state: 'zero_results',
        label: null,
        formattedAddress: null,
        locality: null,
        adminArea: null,
        placeId: null,
        lat,
        lng,
        message: 'No address found for this pin. Enter a place name manually or move the pin.',
      };
      setCachedGeo(cacheKey, zeroRes, nowMs);
      return zeroRes;
    }

    if (payload.status !== 'OK') {
      return {
        state: 'error',
        label: null,
        formattedAddress: null,
        locality: null,
        adminArea: null,
        placeId: null,
        lat,
        lng,
        message:
          'Reverse geocoding is unavailable for this key or request. Enter a place name manually or use text search.',
      };
    }

    const first = payload.results[0];
    const locality =
      pickComponent(first.address_components, 'locality') ||
      pickComponent(first.address_components, 'administrative_area_level_2') ||
      pickComponent(first.address_components, 'sublocality_level_1');
    const adminArea = pickComponent(first.address_components, 'administrative_area_level_1');
    const formattedAddress = first.formatted_address || null;
    const label = locality || formattedAddress || null;

    const okRes: ReverseGeocodeResponse = {
      state: 'ok',
      label,
      formattedAddress,
      locality,
      adminArea,
      placeId: first.place_id || null,
      lat,
      lng,
      message: formattedAddress ? 'Address loaded from Google Maps Geocoding.' : 'Location resolved.',
    };
    setCachedGeo(cacheKey, okRes, nowMs);
    return okRes;
  } catch {
    return {
      state: 'error',
      label: null,
      formattedAddress: null,
      locality: null,
      adminArea: null,
      placeId: null,
      lat,
      lng,
      message: 'Could not reach reverse geocoding right now. You can enter a place name manually.',
    };
  } finally {
    inFlightGeo.delete(cacheKey);
  }
  })();

  inFlightGeo.set(cacheKey, reqPromise);
  return reqPromise;
}
