import type {
  TransitBusesResponse,
  TransitDeparturesResponse,
  TransitPlanResponse,
  TransitStatusResponse,
  TransitStopsResponse,
  TransitSystemsResponse,
} from '../types/transit';

const DOCS_URL = 'https://api.reclaim.city/docs/';
const TRANSIT_STATUS_CACHE_TTL_MS = 60_000;
let cachedTransitStatus: { value: TransitStatusResponse; expiresAt: number } | null = null;
let inFlightTransitStatus: Promise<TransitStatusResponse> | null = null;

export function clearTransitClientStatusCache(): void {
  cachedTransitStatus = null;
  inFlightTransitStatus = null;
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

async function fetchTransitJson<T extends { state: string; message: string }>(
  path: string,
  timeoutMs: number,
  fallback: () => T,
  signal?: AbortSignal
): Promise<T> {
  try {
    const res = await fetch(path, {
      signal: combineSignal(timeoutMs, signal),
      headers: { Accept: 'application/json' },
    });
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = (await res.json()) as Partial<T>;
      if (res.ok && data && typeof data === 'object' && typeof data.state === 'string') {
        return data as T;
      }
      if (data && typeof data.message === 'string') {
        const fb = fallback();
        return {
          ...fb,
          state: data.state === 'rate_limited' ? 'rate_limited' : 'error',
          message: data.message,
        };
      }
    }
    return fallback();
  } catch {
    return fallback();
  }
}

export async function getTransitProviderStatus(options?: { force?: boolean }): Promise<TransitStatusResponse> {
  const now = Date.now();
  if (!options?.force && cachedTransitStatus && now < cachedTransitStatus.expiresAt) {
    return cachedTransitStatus.value;
  }
  if (!options?.force && inFlightTransitStatus) {
    return inFlightTransitStatus;
  }

  const req = fetchTransitJson<TransitStatusResponse>('/api/transit/status', 9000, () => ({
    state: 'error',
    providerName: 'Reclaim.city',
    isIndependentAggregator: true,
    supportsFares: false,
    supportsSeats: false,
    supportsBooking: false,
    systemsCount: null,
    liveSystemsCount: null,
    attribution: 'Bus data via reclaim.city (independent open-data aggregator)',
    docsUrl: DOCS_URL,
    checkedAt: new Date().toISOString(),
    message: 'Unable to reach /api/transit/status right now. Check directly with the bus operator.',
  })).then((res) => {
    if (res.state === 'connected') {
      cachedTransitStatus = { value: res, expiresAt: Date.now() + TRANSIT_STATUS_CACHE_TTL_MS };
    }
    return res;
  }).finally(() => {
    inFlightTransitStatus = null;
  });

  inFlightTransitStatus = req;
  return req;
}

export async function searchTransitSystems(
  query: string,
  signal?: AbortSignal
): Promise<TransitSystemsResponse> {
  const qs = new URLSearchParams();
  if (query.trim()) qs.set('q', query.trim());
  const url = qs.toString() ? `/api/transit/systems?${qs.toString()}` : '/api/transit/systems';
  return fetchTransitJson<TransitSystemsResponse>(
    url,
    9000,
    () => ({
      state: 'error',
      providerName: 'Reclaim.city',
      query: query.trim(),
      systems: [],
      totalCatalogCount: 0,
      liveSystemsCount: 0,
      checkedAt: new Date().toISOString(),
      docsUrl: DOCS_URL,
      message: 'Unable to load Reclaim.city transit networks right now.',
    }),
    signal
  );
}

export async function searchTransitStops(
  params: {
    system: string;
    q: string;
    limit?: number;
  },
  signal?: AbortSignal
): Promise<TransitStopsResponse> {
  const qs = new URLSearchParams({
    system: params.system,
    q: params.q.trim(),
    limit: String(params.limit ?? 15),
  });
  return fetchTransitJson<TransitStopsResponse>(
    `/api/transit/stops?${qs.toString()}`,
    9000,
    () => ({
      state: 'error',
      providerName: 'Reclaim.city',
      system: params.system,
      networkName: null,
      stops: [],
      excludedLandmarksCount: 0,
      isNationwide: false,
      attribution: 'Bus data via reclaim.city',
      docsUrl: DOCS_URL,
      fetchedAt: new Date().toISOString(),
      cached: false,
      message: 'Unable to search bus stops right now.',
    }),
    signal
  );
}

export async function getTransitDepartures(
  params: {
    system: string;
    stop: string;
    time?: string;
    windowMinutes?: number;
    route?: string;
    to?: string;
    limit?: number;
  },
  signal?: AbortSignal
): Promise<TransitDeparturesResponse> {
  const qs = new URLSearchParams({
    system: params.system,
    stop: params.stop.trim(),
  });
  if (params.time?.trim()) qs.set('time', params.time.trim());
  if (typeof params.windowMinutes === 'number') qs.set('window', String(params.windowMinutes));
  if (params.route?.trim()) qs.set('route', params.route.trim());
  if (params.to?.trim()) qs.set('to', params.to.trim());
  if (typeof params.limit === 'number') qs.set('limit', String(params.limit));

  return fetchTransitJson<TransitDeparturesResponse>(
    `/api/transit/departures?${qs.toString()}`,
    10_000,
    () => ({
      state: 'error',
      providerName: 'Reclaim.city',
      system: params.system,
      networkName: params.system,
      mapUrl: null,
      mapLinkLabel: 'View docs on reclaim.city',
      isNationwide: false,
      attribution: 'Bus data via reclaim.city',
      docsUrl: DOCS_URL,
      stop: {
        requested: params.stop,
        name: params.stop,
        stopIds: [],
        lat: null,
        lon: null,
        mapUrl: null,
        warnings: [],
      },
      time: {
        from: params.time || '',
        to: null,
        timezone: 'Asia/Kolkata (IST)',
        dayNote: null,
        windowMinutes: params.windowMinutes ?? 60,
      },
      live: {
        supported: false,
        feedAgeSeconds: null,
        isStale: false,
        predictions: [],
        note: null,
      },
      timetable: null,
      supportsFares: false,
      supportsSeats: false,
      supportsBooking: false,
      fetchedAt: new Date().toISOString(),
      cached: false,
      message: 'Unable to fetch departures right now.',
    }),
    signal
  );
}

export async function getTransitPlan(
  params: {
    system: string;
    from: string;
    to: string;
    time?: string;
    arriveBy?: boolean;
    max?: number;
  },
  signal?: AbortSignal
): Promise<TransitPlanResponse> {
  const qs = new URLSearchParams({
    system: params.system,
    from: params.from.trim(),
    to: params.to.trim(),
  });
  if (params.time?.trim()) qs.set('time', params.time.trim());
  if (params.arriveBy) qs.set('arriveBy', 'true');
  if (typeof params.max === 'number') qs.set('max', String(params.max));

  return fetchTransitJson<TransitPlanResponse>(
    `/api/transit/plan?${qs.toString()}`,
    10_000,
    () => ({
      state: 'error',
      providerName: 'Reclaim.city',
      system: params.system,
      networkName: params.system,
      mapUrl: null,
      mapLinkLabel: 'View docs on reclaim.city',
      isNationwide: false,
      isDateSpecific: false,
      isLiveTracking: false,
      scheduleLabel:
        'Timetable journey option (provider weekday timetable; not live tracking; no fares or seat availability)',
      attribution: 'Bus data via reclaim.city',
      docsUrl: DOCS_URL,
      from: null,
      to: null,
      time: {
        leaveAfter: params.time || null,
        arriveBy: Boolean(params.arriveBy),
        timezone: 'Asia/Kolkata (IST)',
        dayNote: null,
      },
      options: [],
      supportsFares: false,
      supportsSeats: false,
      supportsBooking: false,
      fetchedAt: new Date().toISOString(),
      cached: false,
      message: 'Unable to fetch journey plan options right now.',
    }),
    signal
  );
}

export async function getTransitLiveBuses(
  params: {
    system: string;
    route?: string;
    bus?: string;
    limit?: number;
  },
  signal?: AbortSignal
): Promise<TransitBusesResponse> {
  const qs = new URLSearchParams({ system: params.system });
  if (params.route?.trim()) qs.set('route', params.route.trim());
  if (params.bus?.trim()) qs.set('bus', params.bus.trim());
  if (typeof params.limit === 'number') qs.set('limit', String(params.limit));

  return fetchTransitJson<TransitBusesResponse>(
    `/api/transit/buses?${qs.toString()}`,
    10_000,
    () => ({
      state: 'error',
      providerName: 'Reclaim.city',
      system: params.system,
      networkName: null,
      isNationwide: false,
      attribution: 'Bus data via reclaim.city',
      docsUrl: DOCS_URL,
      feedAgeSeconds: null,
      staleThresholdSeconds: 120,
      isStale: false,
      matched: 0,
      buses: [],
      note: null,
      supportsFares: false,
      supportsSeats: false,
      supportsOccupancy: false,
      supportsBooking: false,
      fetchedAt: new Date().toISOString(),
      cached: false,
      message: 'Unable to load live bus fixes right now.',
    }),
    signal
  );
}
