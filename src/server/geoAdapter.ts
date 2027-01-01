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

function pickComponent(components: AddressComponent[] | undefined, type: string): string | null {
  if (!Array.isArray(components)) return null;
  const hit = components.find((c) => Array.isArray(c.types) && c.types.includes(type));
  return hit?.long_name || null;
}

export function readMapsServerKey(env: NodeJS.ProcessEnv = process.env): string {
  return (env.GOOGLE_MAPS_API_KEY || env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
}

export async function reverseGeocodeServer(
  lat: number,
  lng: number,
  apiKey: string = readMapsServerKey()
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

  if (!apiKey) {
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

  const params = new URLSearchParams({
    latlng: `${lat.toFixed(6)},${lng.toFixed(6)}`,
    key: apiKey,
    language: 'en',
  });

  try {
    const res = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?${params.toString()}`, {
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

    const payload = (await res.json()) as GeocodeApiPayload;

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
      return {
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

    return {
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
  }
}
