import type { ReverseGeocodeResponse } from '../server/geoAdapter';

export function dispatchMapsQuotaExceeded(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

function createCombinedSignal(timeoutMs: number, external?: AbortSignal): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!external) return timeoutSignal;
  if (typeof AbortSignal.any === 'function') {
    return AbortSignal.any([external, timeoutSignal]);
  }
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (external.aborted || timeoutSignal.aborted) {
    controller.abort();
    return controller.signal;
  }
  external.addEventListener('abort', abort, { once: true });
  timeoutSignal.addEventListener('abort', abort, { once: true });
  return controller.signal;
}

export async function reverseGeocodeCoords(
  lat: number,
  lng: number,
  signal?: AbortSignal
): Promise<ReverseGeocodeResponse> {
  try {
    const params = new URLSearchParams({
      lat: String(lat),
      lng: String(lng),
    });
    const res = await fetch(`/api/geo/reverse?${params.toString()}`, {
      headers: { Accept: 'application/json' },
      signal: createCombinedSignal(8000, signal),
    });

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const isJson = contentType.includes('application/json');
    const data = isJson ? ((await res.json()) as Partial<ReverseGeocodeResponse>) : null;

    // App-level rate limit returns 429 with state: 'rate_limited' (NOT Google Maps quota exhaustion).
    if (res.status === 429 && data?.state === 'quota_exceeded') {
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
        message:
          data.message || 'Geocoding quota reached. Enter a place name manually or use text search.',
      };
    }

    if (res.status === 429) {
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
          data?.message || 'Too many location lookups right now. Wait a moment or enter a place name manually.',
      };
    }

    if (!res.ok) {
      const normalizedState =
        data?.state === 'not_configured'
          ? 'not_configured'
          : data?.state === 'quota_exceeded'
            ? 'quota_exceeded'
            : data?.state === 'zero_results'
              ? 'zero_results'
              : 'error';
      if (normalizedState === 'quota_exceeded') {
        dispatchMapsQuotaExceeded();
      }
      return {
        state: normalizedState,
        label: null,
        formattedAddress: null,
        locality: null,
        adminArea: null,
        placeId: null,
        lat,
        lng,
        message:
          data?.message || 'Reverse geocoding unavailable right now. Enter a place name manually.',
      };
    }

    if (!data || !data.state) {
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

    if (data.state === 'quota_exceeded') {
      dispatchMapsQuotaExceeded();
    }

    return data as ReverseGeocodeResponse;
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
