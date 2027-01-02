import type {
  RailSearchQuery,
  RailSearchResponse,
  RailStationsResponse,
  RailStatusResponse,
} from '../types/rail';

const STATUS_CACHE_TTL_MS = 60_000;
let cachedRailStatus: { value: RailStatusResponse; expiresAt: number } | null = null;
let inFlightRailStatus: Promise<RailStatusResponse> | null = null;

export function clearRailClientStatusCache(): void {
  cachedRailStatus = null;
  inFlightRailStatus = null;
}

function combineSignal(timeoutMs: number, external?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  if (!external) return timeout;
  if (typeof AbortSignal.any === 'function') {
    return AbortSignal.any([external, timeout]);
  }
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (external.aborted || timeout.aborted) {
    controller.abort();
    return controller.signal;
  }
  external.addEventListener('abort', onAbort, { once: true });
  timeout.addEventListener('abort', onAbort, { once: true });
  return controller.signal;
}

const CLIENT_UNAVAILABLE_COVERAGE = (stations: string[] = [], routes: string[] = []) => ({
  isNationwide: false,
  stationDirectoryCount: null,
  directorySource: null,
  uncheckedStations: stations,
  uncheckedRoutes: routes,
  message:
    'Authorized nationwide Indian Railways data provider is not connected. Station directory, timetables, fares, and seat availability are not checked here—do not assume nationwide coverage.',
});

export async function getRailProviderStatus(options?: { force?: boolean }): Promise<RailStatusResponse> {
  const now = Date.now();
  if (!options?.force && cachedRailStatus && now < cachedRailStatus.expiresAt) {
    return cachedRailStatus.value;
  }
  if (!options?.force && inFlightRailStatus) {
    return inFlightRailStatus;
  }

  const req = (async (): Promise<RailStatusResponse> => {
    try {
      const res = await fetch('/api/rail/status', {
        signal: AbortSignal.timeout(4000),
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error('Rail status endpoint unavailable');
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) throw new Error('Non-JSON response');
      const data = (await res.json()) as RailStatusResponse;
      cachedRailStatus = { value: data, expiresAt: Date.now() + STATUS_CACHE_TTL_MS };
      return data;
    } catch {
      return {
        state: 'not_connected',
        providerName: null,
        supportsFareAvailability: false,
        supportsConnections: false,
        coverage: CLIENT_UNAVAILABLE_COVERAGE(),
        checkedAt: new Date().toISOString(),
        setupHint:
          'Connect an authorized Indian Railways data provider in server secrets (RAIL_PROVIDER_BASE_URL and RAIL_PROVIDER_API_KEY) behind /api/rail/* to enable live nationwide search.',
      };
    } finally {
      inFlightRailStatus = null;
    }
  })();

  inFlightRailStatus = req;
  return req;
}

export async function searchRailStations(
  query: string,
  signal?: AbortSignal
): Promise<RailStationsResponse> {
  try {
    const qs = new URLSearchParams({ q: query.trim() });
    const res = await fetch(`/api/rail/stations?${qs.toString()}`, {
      signal: combineSignal(6000, signal),
      headers: { Accept: 'application/json' },
    });
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const payload = (await res.json()) as Partial<RailStationsResponse>;
      if (res.ok) {
        return payload as RailStationsResponse;
      }
      if (payload && typeof payload.message === 'string') {
        return {
          state: payload.state === 'not_connected' ? 'not_connected' : 'error',
          stations: [],
          totalMatched: 0,
          directorySource: payload.directorySource ?? null,
          message: payload.message,
        };
      }
    }
    if (!res.ok) throw new Error('Station search unavailable');
    throw new Error('Non-JSON response');
  } catch (err) {
    if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
      return {
        state: 'connected',
        stations: [],
        totalMatched: 0,
        directorySource: null,
        message: 'Station search canceled.',
      };
    }
    return {
      state: 'not_connected',
      stations: [],
      totalMatched: 0,
      directorySource: null,
      message:
        'Nationwide station directory not connected right now. No station will be silently substituted — search directly on IRCTC or try again once connected.',
    };
  }
}

export async function searchNationwideTrains(
  query: RailSearchQuery,
  signal?: AbortSignal
): Promise<RailSearchResponse> {
  const checkedAt = new Date().toISOString();
  const originCode = query.originCode.trim();
  const destCode = query.destCode.trim();
  const routeLabel = `${originCode || query.originName} → ${destCode || query.destName} (${query.travelDate})`;

  const params = new URLSearchParams({
    origin: originCode,
    originName: query.originName.trim(),
    dest: destCode,
    destName: query.destName.trim(),
    date: query.travelDate,
    passengers: String(query.passengers),
    class: query.classCode,
    quota: query.quota,
  });

  try {
    const res = await fetch(`/api/rail/search?${params.toString()}`, {
      signal: combineSignal(10000, signal),
      headers: { Accept: 'application/json' },
    });
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const payload = (await res.json()) as Partial<RailSearchResponse>;
      if (res.ok) {
        return payload as RailSearchResponse;
      }
      if (payload && typeof payload.message === 'string') {
        return {
          state: payload.state === 'not_connected' ? 'not_connected' : 'error',
          query: payload.query ?? { ...query, originCode, destCode },
          originResolved: null,
          destResolved: null,
          directTrains: [],
          connections: [],
          fareAvailabilitySupported: false,
          checkedAt: payload.checkedAt ?? checkedAt,
          coverage:
            payload.coverage ??
            CLIENT_UNAVAILABLE_COVERAGE(
              [originCode, destCode].filter(Boolean),
              [routeLabel]
            ),
          sourceName: payload.sourceName ?? null,
          sourceUrl: payload.sourceUrl ?? null,
          providerKind: payload.providerKind,
          message: payload.message,
        };
      }
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    throw new Error('Non-JSON response');
  } catch {
    return {
      state: 'not_connected',
      query: { ...query, originCode, destCode },
      originResolved: null,
      destResolved: null,
      directTrains: [],
      connections: [],
      fareAvailabilitySupported: false,
      checkedAt,
      coverage: CLIENT_UNAVAILABLE_COVERAGE(
        [originCode, destCode].filter(Boolean),
        [routeLabel]
      ),
      sourceName: null,
      sourceUrl: null,
      message:
        'Live availability not connected—no trains, schedules, fares, or seat counts are fabricated. Configure an authorized Indian Railways data provider on the server or search directly on IRCTC.',
    };
  }
}
