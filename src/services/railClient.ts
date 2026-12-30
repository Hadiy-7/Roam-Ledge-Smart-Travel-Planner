import type {
  RailSearchQuery,
  RailSearchResponse,
  RailStationsResponse,
  RailStatusResponse,
} from '../types/rail';

const CLIENT_UNAVAILABLE_COVERAGE = (stations: string[] = [], routes: string[] = []) => ({
  isNationwide: false,
  stationDirectoryCount: null,
  directorySource: null,
  uncheckedStations: stations,
  uncheckedRoutes: routes,
  message:
    'Authorized nationwide Indian Railways data provider is not connected. Station directory, timetables, fares, and seat availability are not checked here—do not assume nationwide coverage.',
});

export async function getRailProviderStatus(): Promise<RailStatusResponse> {
  try {
    const res = await fetch('/api/rail/status', {
      signal: AbortSignal.timeout(4000),
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error('Rail status endpoint unavailable');
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) throw new Error('Non-JSON response');
    return (await res.json()) as RailStatusResponse;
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
  }
}

export async function searchRailStations(query: string): Promise<RailStationsResponse> {
  try {
    const res = await fetch(`/api/rail/stations?q=${encodeURIComponent(query.trim())}`, {
      signal: AbortSignal.timeout(6000),
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error('Station search unavailable');
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) throw new Error('Non-JSON response');
    return (await res.json()) as RailStationsResponse;
  } catch {
    return {
      state: 'not_connected',
      stations: [],
      totalMatched: 0,
      directorySource: null,
      message:
        'Nationwide station directory not connected. Enter exact station code and name manually—no nearby station will be silently substituted.',
    };
  }
}

export async function searchNationwideTrains(query: RailSearchQuery): Promise<RailSearchResponse> {
  const checkedAt = new Date().toISOString();
  const originCode = query.originCode.trim().toUpperCase();
  const destCode = query.destCode.trim().toUpperCase();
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
      signal: AbortSignal.timeout(10000),
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) throw new Error('Non-JSON response');
    return (await res.json()) as RailSearchResponse;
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
