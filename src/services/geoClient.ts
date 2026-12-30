import type { ReverseGeocodeResponse } from '../server/geoAdapter';

export function dispatchMapsQuotaExceeded(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

export async function reverseGeocodeCoords(lat: number, lng: number): Promise<ReverseGeocodeResponse> {
  try {
    const params = new URLSearchParams({
      lat: String(lat),
      lng: String(lng),
    });
    const res = await fetch(`/api/geo/reverse?${params.toString()}`, {
      headers: { Accept: 'application/json' },
    });
    if (res.status === 429) {
      dispatchMapsQuotaExceeded();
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
        message: 'Reverse geocoding unavailable right now. Enter a place name manually.',
      };
    }
    const data = (await res.json()) as ReverseGeocodeResponse;
    if (data.state === 'quota_exceeded') {
      dispatchMapsQuotaExceeded();
    }
    return data;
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
      message: 'Reverse geocoding unavailable right now. Enter a place name manually.',
    };
  }
}
