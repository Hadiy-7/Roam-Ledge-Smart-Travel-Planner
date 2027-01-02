import type {
  TransitBusesResponse,
  TransitDeparturesResponse,
  TransitLiveBus,
  TransitLivePrediction,
  TransitPlanBusLeg,
  TransitPlanLeg,
  TransitPlanOption,
  TransitPlanResponse,
  TransitStatusResponse,
  TransitStop,
  TransitStopsResponse,
  TransitSystem,
  TransitSystemsResponse,
  TransitTimetableRoute,
} from '../types/transit.ts';

export const RECLAIMCITY_ORIGIN = 'https://api.reclaim.city';
export const RECLAIMCITY_SITE_URL = 'https://reclaim.city';
export const RECLAIMCITY_DOCS_URL = 'https://api.reclaim.city/docs/';
export const RECLAIMCITY_PROVIDER_NAME = 'Reclaim.city' as const;

export const TRANSIT_CATALOG_CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
export const TRANSIT_STOPS_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
export const TRANSIT_PLAN_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const TRANSIT_TIMETABLE_DEPARTURES_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const TRANSIT_LIVE_DEPARTURES_TTL_MS = 20 * 1000; // 20 seconds (>=15s upstream policy)
export const TRANSIT_BUSES_CACHE_TTL_MS = 20 * 1000; // 20 seconds (>=15s upstream policy)
export const TRANSIT_STALE_THRESHOLD_SECONDS = 120;
export const TRANSIT_UPSTREAM_TIMEOUT_MS = 8000;
export const TRANSIT_MAX_RESPONSE_BYTES = 1024 * 1024; // 1 MB
const MAX_CACHE_ENTRIES = 250;

export const RECLAIMCITY_SYSTEM_ID_REGEX = /^[a-z0-9_-]{2,32}$/;
export const RECLAIMCITY_STOP_ID_REGEX = /^[A-Za-z0-9_-]{1,32}$/;

export interface ReclaimCityOptions {
  fetchImpl?: typeof fetch;
  nowMs?: () => number;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export interface TransitCatalogData {
  systems: TransitSystem[];
  byId: Map<string, TransitSystem>;
  liveSystemsCount: number;
  fetchedAt: string;
}

const catalogCache = new Map<string, CacheEntry<TransitCatalogData>>();
const stopsCache = new Map<string, CacheEntry<Omit<TransitStopsResponse, 'cached'>>>();
const departuresCache = new Map<string, CacheEntry<Omit<TransitDeparturesResponse, 'cached'>>>();
const planCache = new Map<string, CacheEntry<Omit<TransitPlanResponse, 'cached'>>>();
const busesCache = new Map<string, CacheEntry<Omit<TransitBusesResponse, 'cached'>>>();

const inFlightCatalog = new Map<string, Promise<CatalogResult>>();
const inFlightStops = new Map<string, Promise<TransitStopsResponse>>();
const inFlightDepartures = new Map<string, Promise<TransitDeparturesResponse>>();
const inFlightPlan = new Map<string, Promise<TransitPlanResponse>>();
const inFlightBuses = new Map<string, Promise<TransitBusesResponse>>();

let catalogBackoffUntilMs = 0;

export function clearReclaimCityCaches(): void {
  catalogCache.clear();
  stopsCache.clear();
  departuresCache.clear();
  planCache.clear();
  busesCache.clear();
  inFlightCatalog.clear();
  inFlightStops.clear();
  inFlightDepartures.clear();
  inFlightPlan.clear();
  inFlightBuses.clear();
  catalogBackoffUntilMs = 0;
}

function getCached<T>(map: Map<string, CacheEntry<T>>, key: string, nowMs: number): T | null {
  const hit = map.get(key);
  if (!hit) return null;
  if (nowMs >= hit.expiresAt) {
    map.delete(key);
    return null;
  }
  // Refresh LRU insertion order
  map.delete(key);
  map.set(key, hit);
  return hit.value;
}

function setBoundedCache<T>(
  map: Map<string, CacheEntry<T>>,
  key: string,
  value: T,
  expiresAt: number
): void {
  if (map.has(key)) {
    map.delete(key);
  } else if (map.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) {
      map.delete(oldestKey);
    }
  }
  map.set(key, { value, expiresAt });
}

export function isReclaimCityOrigin(rawUrl: string | undefined): boolean {
  if (!rawUrl || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' && parsed.origin === RECLAIMCITY_ORIGIN;
  } catch {
    return false;
  }
}

export function sanitizeReclaimCityMapUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.protocol === 'http:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function formatTransitAttribution(networkName: string, hasLiveData: boolean): string {
  return hasLiveData
    ? `Live bus data: ${networkName}, via reclaim.city`
    : `Bus data: ${networkName}, via reclaim.city`;
}

export function isReclaimCityThirdPartyUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return (
      host === 'reclaim.city' ||
      host.endsWith('.reclaim.city') ||
      host === 'reclaimchennai.city' ||
      host.endsWith('.reclaimchennai.city')
    );
  } catch {
    return false;
  }
}

export function getTransitMapLinkLabel(mapUrl: string | null): string {
  if (!mapUrl) return 'View docs on reclaim.city';
  return isReclaimCityThirdPartyUrl(mapUrl) ? 'View map on Reclaim.city' : 'View external map';
}

function stripSensitiveText(text: string): string {
  return text
    .replace(/Bearer\s+[^\s"']+/gi, 'Bearer [redacted]')
    .replace(/https?:\/\/\S+/g, '[url]')
    .trim()
    .slice(0, 200);
}

export function parseStrictHHMM(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const match = /^(\d{2}):(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return `${match[1]}:${match[2]}`;
}

export function currentIstTimeHHMM(nowMs: number = Date.now()): string {
  const istMs = nowMs + 5.5 * 60 * 60 * 1000;
  const d = new Date(istMs);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function clampInt(raw: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(raw)) return fallback;
  return Math.max(min, Math.min(max, Math.round(raw)));
}

function parseFiniteNumber(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  return null;
}

function parseOptionalString(raw: unknown): string | null {
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  return null;
}

function parseOptionalBoolean(raw: unknown): boolean | null {
  return typeof raw === 'boolean' ? raw : null;
}

function extractApiError(payload: unknown): { code: string | null; message: string | null } {
  if (!payload || typeof payload !== 'object') return { code: null, message: null };
  const err = (payload as { error?: unknown }).error;
  if (typeof err === 'string' && err.trim()) {
    return { code: null, message: err.trim() };
  }
  if (err && typeof err === 'object') {
    const code = parseOptionalString((err as { code?: unknown }).code);
    const message = parseOptionalString((err as { message?: unknown }).message);
    return { code, message };
  }
  return { code: null, message: null };
}

function formatTransitError(
  status: number,
  errorCode: string | null,
  errorMessage: string | null
): string {
  if (status === 429) {
    return 'Reclaim.city rate limit reached. Please wait a moment before trying again.';
  }
  if (status === 404 || errorCode === 'STOP_NOT_FOUND') {
    return 'Requested stop was not found on Reclaim.city. No nearby stop was substituted.';
  }
  if (status === 400) {
    const safeMsg = errorMessage ? stripSensitiveText(errorMessage) : '';
    return safeMsg
      ? `Reclaim.city rejected the request: ${safeMsg}`
      : 'Reclaim.city rejected the search parameters. Check stop IDs/names and time.';
  }
  const safeMsg = errorMessage ? stripSensitiveText(errorMessage) : '';
  return safeMsg
    ? `Reclaim.city error (HTTP ${status}): ${safeMsg}`
    : `Reclaim.city returned HTTP ${status}. Please try again shortly.`;
}

function isTimeoutError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: string }).name || '';
  return name === 'TimeoutError' || name === 'AbortError';
}

interface UpstreamJsonResult {
  ok: true;
  payload: unknown;
}

interface UpstreamJsonFailure {
  ok: false;
  state: 'error' | 'rate_limited';
  message: string;
  httpStatus: number;
}

async function fetchBoundedReclaimJson(
  pathAndQuery: string,
  options: ReclaimCityOptions
): Promise<UpstreamJsonResult | UpstreamJsonFailure> {
  const fetchImpl = options.fetchImpl || fetch;
  const fullUrl = `${RECLAIMCITY_ORIGIN}${pathAndQuery}`;

  if (!isReclaimCityOrigin(fullUrl)) {
    return {
      ok: false,
      state: 'error',
      httpStatus: 400,
      message: `Requests are pinned strictly to ${RECLAIMCITY_ORIGIN}.`,
    };
  }

  try {
    const res = await fetchImpl(fullUrl, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(TRANSIT_UPSTREAM_TIMEOUT_MS),
    });

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const contentLength = Number(res.headers.get('content-length') || '0');
    if (Number.isFinite(contentLength) && contentLength > TRANSIT_MAX_RESPONSE_BYTES) {
      return {
        ok: false,
        state: 'error',
        httpStatus: 502,
        message: 'Reclaim.city returned a response that exceeded the size limit.',
      };
    }

    const rawText = await res.text();
    if (rawText.length > TRANSIT_MAX_RESPONSE_BYTES) {
      return {
        ok: false,
        state: 'error',
        httpStatus: 502,
        message: 'Reclaim.city returned a response that exceeded the size limit.',
      };
    }

    let payload: unknown = null;
    if (contentType.includes('application/json') && rawText.trim()) {
      try {
        payload = JSON.parse(rawText) as unknown;
      } catch {
        payload = null;
      }
    }

    if (res.status === 429) {
      return {
        ok: false,
        state: 'rate_limited',
        httpStatus: 429,
        message: formatTransitError(429, null, null),
      };
    }

    if (!res.ok) {
      const { code, message } = extractApiError(payload);
      return {
        ok: false,
        state: 'error',
        httpStatus: res.status,
        message: formatTransitError(res.status, code, message),
      };
    }

    if (!contentType.includes('application/json') || payload === null || typeof payload !== 'object') {
      return {
        ok: false,
        state: 'error',
        httpStatus: 502,
        message: 'Reclaim.city returned an unexpected non-JSON response.',
      };
    }

    if ((payload as { success?: unknown }).success === false) {
      const { code, message } = extractApiError(payload);
      const statusHint = code === 'STOP_NOT_FOUND' ? 404 : 400;
      return {
        ok: false,
        state: 'error',
        httpStatus: statusHint,
        message: formatTransitError(statusHint, code, message),
      };
    }

    return { ok: true, payload };
  } catch (err) {
    return {
      ok: false,
      state: 'error',
      httpStatus: isTimeoutError(err) ? 504 : 502,
      message: isTimeoutError(err)
        ? 'Reclaim.city request timed out. Please try again.'
        : 'Unable to reach Reclaim.city right now.',
    };
  }
}

export function buildSystemCoverageLabel(
  city: string | null,
  state: string | null,
  kind: string | null
): string {
  const parts = [city, state].filter((p): p is string => Boolean(p && p.trim()));
  if (parts.length > 0) {
    return `${parts.join(', ')} (regional feed, not nationwide)`;
  }
  if (kind && /state/i.test(kind)) {
    return `${kind} (regional network, not nationwide)`;
  }
  return 'Single-network feed (not nationwide)';
}

export function mapTransitSystemsPayload(payload: unknown, fetchedAt: string): TransitCatalogData {
  if (!payload || typeof payload !== 'object') {
    return { systems: [], byId: new Map(), liveSystemsCount: 0, fetchedAt };
  }
  const obj = payload as Record<string, unknown>;
  const rawSystems = Array.isArray(obj.systems) ? obj.systems : [];
  const systems: TransitSystem[] = [];
  const byId = new Map<string, TransitSystem>();

  for (const raw of rawSystems) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const idRaw = parseOptionalString(item.id)?.toLowerCase() || '';
    const name = parseOptionalString(item.name);
    if (!idRaw || !name || !RECLAIMCITY_SYSTEM_ID_REGEX.test(idRaw)) continue;
    if (byId.has(idRaw)) continue;

    const city = parseOptionalString(item.city);
    const state = parseOptionalString(item.state);
    const kind = parseOptionalString(item.kind);
    const mapUrl = sanitizeReclaimCityMapUrl(item.map);
    const liveBuses = item.live_buses === true;
    const liveArrivals = item.live_arrivals === true;
    const timetableTools = item.timetable_tools === true;
    const plannerOnMap = item.planner_on_map === true;
    const alerts = item.alerts === true;

    const entry: TransitSystem = {
      id: idRaw,
      name,
      city,
      state,
      kind,
      mapUrl,
      liveBuses,
      liveArrivals,
      timetableTools,
      plannerOnMap,
      alerts,
      isNationwide: false,
      coverageLabel: buildSystemCoverageLabel(city, state, kind),
      attribution: formatTransitAttribution(name, liveBuses || liveArrivals),
      attributionLinkLabel: getTransitMapLinkLabel(mapUrl),
    };
    byId.set(idRaw, entry);
    systems.push(entry);
  }

  systems.sort((a, b) => a.name.localeCompare(b.name));
  const liveSystemsCount = systems.filter((s) => s.liveBuses || s.liveArrivals).length;
  return { systems, byId, liveSystemsCount, fetchedAt };
}

type CatalogResult =
  | { ok: true; catalog: TransitCatalogData; cached: boolean }
  | { ok: false; state: 'error' | 'rate_limited'; message: string };

export async function fetchTransitCatalog(
  options: ReclaimCityOptions = {}
): Promise<CatalogResult> {
  const nowMs = options.nowMs ? options.nowMs() : Date.now();
  const cached = getCached(catalogCache, 'all', nowMs);
  if (cached) {
    return { ok: true, catalog: cached, cached: true };
  }

  if (nowMs < catalogBackoffUntilMs) {
    return {
      ok: false,
      state: 'rate_limited',
      message: 'Reclaim.city rate limit backoff active. Please wait a moment and try again.',
    };
  }

  const inflight = inFlightCatalog.get('all');
  if (inflight) return inflight;

  const promise: Promise<CatalogResult> = (async (): Promise<CatalogResult> => {
    const fetchedAt = new Date(nowMs).toISOString();
    const res = await fetchBoundedReclaimJson('/transit/v1/systems', options);
    if (!res.ok) {
      if (res.state === 'rate_limited') {
        catalogBackoffUntilMs = nowMs + 30_000;
      }
      return { ok: false, state: res.state, message: res.message };
    }
    const catalog = mapTransitSystemsPayload(res.payload, fetchedAt);
    if (catalog.systems.length === 0) {
      return {
        ok: false,
        state: 'error',
        message: 'Reclaim.city returned an empty network catalog.',
      };
    }
    setBoundedCache(catalogCache, 'all', catalog, nowMs + TRANSIT_CATALOG_CACHE_TTL_MS);
    return { ok: true, catalog, cached: false };
  })().finally(() => {
    inFlightCatalog.delete('all');
  });

  inFlightCatalog.set('all', promise);
  return promise;
}

export async function resolveCatalogSystem(
  rawSystem: string,
  options: ReclaimCityOptions = {}
): Promise<
  | { ok: true; system: TransitSystem }
  | { ok: false; status: 400 | 429 | 502; state: 'error' | 'rate_limited'; message: string }
> {
  const cleanId = (rawSystem || '').trim().toLowerCase();
  if (!cleanId || !RECLAIMCITY_SYSTEM_ID_REGEX.test(cleanId)) {
    return {
      ok: false,
      status: 400,
      state: 'error',
      message: 'Select a valid Reclaim.city transit network ID first.',
    };
  }
  const catalogRes = await fetchTransitCatalog(options);
  if (!catalogRes.ok) {
    return {
      ok: false,
      status: catalogRes.state === 'rate_limited' ? 429 : 502,
      state: catalogRes.state,
      message: catalogRes.message,
    };
  }
  const found = catalogRes.catalog.byId.get(cleanId);
  if (!found) {
    return {
      ok: false,
      status: 400,
      state: 'error',
      message: `Unknown transit network "${cleanId}". Select a network from the Reclaim.city catalog.`,
    };
  }
  return { ok: true, system: found };
}

export async function getTransitStatus(
  options: ReclaimCityOptions = {}
): Promise<TransitStatusResponse> {
  const nowMs = options.nowMs ? options.nowMs() : Date.now();
  const checkedAt = new Date(nowMs).toISOString();
  const res = await fetchTransitCatalog(options);

  if (!res.ok) {
    return {
      state: res.state,
      providerName: RECLAIMCITY_PROVIDER_NAME,
      isIndependentAggregator: true,
      supportsFares: false,
      supportsSeats: false,
      supportsBooking: false,
      systemsCount: null,
      liveSystemsCount: null,
      attribution: 'Transit data via reclaim.city (independent open-data aggregator)',
      docsUrl: RECLAIMCITY_DOCS_URL,
      checkedAt,
      message: res.message,
    };
  }

  return {
    state: 'connected',
    providerName: RECLAIMCITY_PROVIDER_NAME,
    isIndependentAggregator: true,
    supportsFares: false,
    supportsSeats: false,
    supportsBooking: false,
    systemsCount: res.catalog.systems.length,
    liveSystemsCount: res.catalog.liveSystemsCount,
    attribution: 'Bus data via reclaim.city (independent open-data aggregator, not IRCTC or a government booking site)',
    docsUrl: RECLAIMCITY_DOCS_URL,
    checkedAt: res.catalog.fetchedAt,
    message: `${res.catalog.systems.length} transit networks loaded from Reclaim.city (${res.catalog.liveSystemsCount} report live data). No fares, seats, or booking.`,
  };
}

export async function searchTransitSystems(
  rawQuery: string,
  options: ReclaimCityOptions = {}
): Promise<TransitSystemsResponse> {
  const nowMs = options.nowMs ? options.nowMs() : Date.now();
  const checkedAt = new Date(nowMs).toISOString();
  const query = rawQuery.trim().slice(0, 80);
  const res = await fetchTransitCatalog(options);

  if (!res.ok) {
    return {
      state: res.state,
      providerName: RECLAIMCITY_PROVIDER_NAME,
      query,
      systems: [],
      totalCatalogCount: 0,
      liveSystemsCount: 0,
      checkedAt,
      docsUrl: RECLAIMCITY_DOCS_URL,
      message: res.message,
    };
  }

  const needle = query.toLowerCase();
  const filtered = needle
    ? res.catalog.systems.filter((s) => {
        const hay = `${s.id} ${s.name} ${s.city || ''} ${s.state || ''}`.toLowerCase();
        return hay.includes(needle);
      })
    : res.catalog.systems;

  return {
    state: 'connected',
    providerName: RECLAIMCITY_PROVIDER_NAME,
    query,
    systems: filtered,
    totalCatalogCount: res.catalog.systems.length,
    liveSystemsCount: res.catalog.liveSystemsCount,
    checkedAt: res.catalog.fetchedAt,
    docsUrl: RECLAIMCITY_DOCS_URL,
    message:
      filtered.length > 0
        ? `Showing ${filtered.length} of ${res.catalog.systems.length} networks from Reclaim.city.`
        : `No Reclaim.city networks matched "${query}". Try searching a city, state, or operator code.`,
  };
}

/**
 * Normalizes both `/stops?q=` (`places[]`) and `/stops?lat=&lon=` (`stops[]`).
 * Excludes non-boardable landmarks (`stop_ids: []`) so users only select usable stops.
 */
export function mapTransitStopsPayload(payload: unknown): {
  stops: TransitStop[];
  excludedLandmarksCount: number;
} {
  if (!payload || typeof payload !== 'object') {
    return { stops: [], excludedLandmarksCount: 0 };
  }
  const obj = payload as Record<string, unknown>;
  const stops: TransitStop[] = [];
  const seen = new Set<string>();
  let excludedLandmarksCount = 0;

  if (Array.isArray(obj.stops)) {
    for (const raw of obj.stops) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as Record<string, unknown>;
      const id = parseOptionalString(item.id);
      const name = parseOptionalString(item.name);
      if (!id || !name || !RECLAIMCITY_STOP_ID_REGEX.test(id)) continue;
      const dedupeKey = id.toUpperCase();
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const mapUrl = sanitizeReclaimCityMapUrl(item.map);
      const routes = Array.isArray(item.routes)
        ? item.routes
            .map((r) => (typeof r === 'string' || typeof r === 'number' ? String(r).trim() : ''))
            .filter(Boolean)
        : [];
      const routesCount = parseFiniteNumber(item.routes_count);
      stops.push({
        name,
        kind: 'stop',
        lat: parseFiniteNumber(item.lat),
        lon: parseFiniteNumber(item.lon),
        stopIds: [id],
        primaryStopId: id,
        walkMeters: parseFiniteNumber(item.walk_m),
        walkMinutes: parseFiniteNumber(item.walk_min),
        routes,
        routesCount: routesCount !== null ? Math.max(0, Math.floor(routesCount)) : routes.length || null,
        tripsPerDay: null,
        mapUrl,
        mapLinkLabel: getTransitMapLinkLabel(mapUrl),
        warning: parseOptionalString(item.warning),
      });
    }
    return { stops, excludedLandmarksCount };
  }

  if (Array.isArray(obj.places)) {
    for (const raw of obj.places) {
      if (!raw || typeof raw !== 'object') continue;
      const place = raw as Record<string, unknown>;
      const name = parseOptionalString(place.name);
      const rawKind = parseOptionalString(place.kind)?.toLowerCase();
      const rawStopIds = Array.isArray(place.stop_ids) ? place.stop_ids : [];
      const stopIds = rawStopIds
        .map((s) => (typeof s === 'string' ? s.trim() : ''))
        .filter((s) => s && RECLAIMCITY_STOP_ID_REGEX.test(s));

      // Non-boardable landmarks have empty stop_ids and must NOT be offered as boardable stops.
      if (rawKind === 'landmark' || stopIds.length === 0) {
        if (name) excludedLandmarksCount += 1;
        continue;
      }
      if (!name) continue;

      const uniqueIds = stopIds.filter((sid) => {
        const key = sid.toUpperCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      if (uniqueIds.length === 0) continue;

      const mapUrl = sanitizeReclaimCityMapUrl(place.map);
      const trips = parseFiniteNumber(place.trips_a_day);
      stops.push({
        name,
        kind: 'stop',
        lat: parseFiniteNumber(place.lat),
        lon: parseFiniteNumber(place.lon),
        stopIds: uniqueIds,
        primaryStopId: uniqueIds[0],
        walkMeters: null,
        walkMinutes: null,
        routes: [],
        routesCount: null,
        tripsPerDay: trips !== null && trips >= 0 ? Math.floor(trips) : null,
        mapUrl,
        mapLinkLabel: getTransitMapLinkLabel(mapUrl),
        warning: parseOptionalString(place.warning),
      });
    }
    return { stops, excludedLandmarksCount };
  }

  return { stops, excludedLandmarksCount };
}

export async function fetchTransitStops(
  params: { system: string; q?: string; lat?: number; lon?: number; limit?: number },
  options: ReclaimCityOptions = {}
): Promise<TransitStopsResponse & { httpStatus?: number }> {
  const nowMs = options.nowMs ? options.nowMs() : Date.now();
  const fetchedAt = new Date(nowMs).toISOString();
  const limit = clampInt(params.limit ?? 15, 1, 30, 15);

  const sysRes = await resolveCatalogSystem(params.system, options);
  if (!sysRes.ok) {
    return {
      state: sysRes.state,
      httpStatus: sysRes.status,
      providerName: RECLAIMCITY_PROVIDER_NAME,
      system: params.system.trim().toLowerCase(),
      networkName: null,
      stops: [],
      excludedLandmarksCount: 0,
      isNationwide: false,
      attribution: 'Bus data via reclaim.city',
      docsUrl: RECLAIMCITY_DOCS_URL,
      fetchedAt,
      cached: false,
      message: sysRes.message,
    };
  }
  const sys = sysRes.system;
  const qClean = (params.q || '').trim();
  const hasCoords =
    typeof params.lat === 'number' &&
    typeof params.lon === 'number' &&
    Number.isFinite(params.lat) &&
    Number.isFinite(params.lon);

  if (!hasCoords && qClean.length < 2) {
    return {
      state: 'error',
      httpStatus: 400,
      providerName: RECLAIMCITY_PROVIDER_NAME,
      system: sys.id,
      networkName: sys.name,
      stops: [],
      excludedLandmarksCount: 0,
      isNationwide: false,
      attribution: sys.attribution,
      docsUrl: RECLAIMCITY_DOCS_URL,
      fetchedAt,
      cached: false,
      message: 'Enter at least 2 characters for stop search, or provide valid coordinates.',
    };
  }

  const cacheKey = hasCoords
    ? `${sys.id}:geo:${params.lat!.toFixed(4)},${params.lon!.toFixed(4)}:${limit}`
    : `${sys.id}:q:${qClean.toLowerCase()}:${limit}`;

  const cached = getCached(stopsCache, cacheKey, nowMs);
  if (cached) {
    return { ...cached, cached: true };
  }

  const inflight = inFlightStops.get(cacheKey);
  if (inflight) return inflight;

  const qs = new URLSearchParams({ system: sys.id, limit: String(limit) });
  if (hasCoords) {
    qs.set('lat', params.lat!.toFixed(6));
    qs.set('lon', params.lon!.toFixed(6));
  } else {
    qs.set('q', qClean);
  }

  const promise: Promise<TransitStopsResponse> = (async (): Promise<TransitStopsResponse> => {
    const res = await fetchBoundedReclaimJson(`/transit/v1/stops?${qs.toString()}`, options);
    if (!res.ok) {
      return {
        state: res.state,
        providerName: RECLAIMCITY_PROVIDER_NAME,
        system: sys.id,
        networkName: sys.name,
        stops: [],
        excludedLandmarksCount: 0,
        isNationwide: false,
        attribution: sys.attribution,
        docsUrl: RECLAIMCITY_DOCS_URL,
        fetchedAt,
        cached: false,
        message: res.message,
      };
    }

    const mapped = mapTransitStopsPayload(res.payload);
    const body: Omit<TransitStopsResponse, 'cached'> = {
      state: 'connected',
      providerName: RECLAIMCITY_PROVIDER_NAME,
      system: sys.id,
      networkName: sys.name,
      stops: mapped.stops.slice(0, limit),
      excludedLandmarksCount: mapped.excludedLandmarksCount,
      isNationwide: false,
      attribution: sys.attribution,
      docsUrl: RECLAIMCITY_DOCS_URL,
      fetchedAt,
      message:
        mapped.stops.length > 0
          ? `Found ${mapped.stops.length} boardable stop${mapped.stops.length === 1 ? '' : 's'} on ${sys.name}.`
          : 'No matching boardable stops returned. Empty results do not confirm no stop exists.',
    };
    setBoundedCache(stopsCache, cacheKey, body, nowMs + TRANSIT_STOPS_CACHE_TTL_MS);
    return { ...body, cached: false };
  })().finally(() => {
    inFlightStops.delete(cacheKey);
  });

  inFlightStops.set(cacheKey, promise);
  return promise;
}

/**
 * Maps `/transit/v1/departures` keeping live predictions, `live.note`, and weekday
 * timetable strictly separated. Preserves `stop.warning` verbatim. Never fabricates fields.
 */
export function mapTransitDeparturesPayload(
  payload: unknown,
  sys: TransitSystem,
  requestedStop: string,
  windowMinutes: number,
  fetchedAt: string
): Omit<TransitDeparturesResponse, 'cached'> {
  const fallbackMapUrl = sys.mapUrl;
  const baseAttribution = formatTransitAttribution(sys.name, sys.liveArrivals || sys.liveBuses);

  if (!payload || typeof payload !== 'object') {
    return {
      state: 'connected',
      providerName: RECLAIMCITY_PROVIDER_NAME,
      system: sys.id,
      networkName: sys.name,
      mapUrl: fallbackMapUrl,
      mapLinkLabel: getTransitMapLinkLabel(fallbackMapUrl),
      isNationwide: false,
      attribution: baseAttribution,
      docsUrl: RECLAIMCITY_DOCS_URL,
      stop: {
        requested: requestedStop,
        name: requestedStop,
        stopIds: [],
        lat: null,
        lon: null,
        mapUrl: fallbackMapUrl,
        warnings: [],
      },
      time: {
        from: currentIstTimeHHMM(),
        to: null,
        timezone: 'Asia/Kolkata (IST)',
        dayNote: null,
        windowMinutes,
      },
      live: {
        supported: sys.liveArrivals,
        feedAgeSeconds: null,
        isStale: false,
        predictions: [],
        note: null,
      },
      timetable: null,
      supportsFares: false,
      supportsSeats: false,
      supportsBooking: false,
      fetchedAt,
      message: 'No departures data returned by Reclaim.city.',
    };
  }

  const obj = payload as Record<string, unknown>;
  const rootMapUrl = sanitizeReclaimCityMapUrl(obj.map) || fallbackMapUrl;

  const stopObj =
    obj.stop && typeof obj.stop === 'object' ? (obj.stop as Record<string, unknown>) : null;
  const stopName = parseOptionalString(stopObj?.name) || requestedStop;
  const stopIds = Array.isArray(stopObj?.stop_ids)
    ? stopObj!.stop_ids
        .map((s) => (typeof s === 'string' ? s.trim() : ''))
        .filter(Boolean)
    : [];
  const stopMapUrl = sanitizeReclaimCityMapUrl(stopObj?.map) || rootMapUrl;
  const warnings: string[] = [];
  const stopWarning = parseOptionalString(stopObj?.warning);
  if (stopWarning) warnings.push(stopWarning);
  const rootWarning = parseOptionalString(obj.warning);
  if (rootWarning && !warnings.includes(rootWarning)) warnings.push(rootWarning);

  const timeObj =
    obj.time && typeof obj.time === 'object' ? (obj.time as Record<string, unknown>) : null;
  const timeFrom = parseStrictHHMM(timeObj?.from) || currentIstTimeHHMM();
  const timeTo = parseStrictHHMM(timeObj?.to);
  const timezone = parseOptionalString(timeObj?.timezone) || 'Asia/Kolkata (IST)';
  const dayNote = parseOptionalString(timeObj?.day_note);

  const liveObj =
    obj.live && typeof obj.live === 'object' ? (obj.live as Record<string, unknown>) : null;
  const feedAgeSeconds = parseFiniteNumber(liveObj?.feed_age_s);
  const liveNote = parseOptionalString(liveObj?.note);
  const rawLiveBuses = liveObj && Array.isArray(liveObj.buses) ? liveObj.buses : [];
  const predictions: TransitLivePrediction[] = [];

  for (let i = 0; i < rawLiveBuses.length; i++) {
    const raw = rawLiveBuses[i];
    if (!raw || typeof raw !== 'object') continue;
    const b = raw as Record<string, unknown>;
    const at = parseStrictHHMM(b.at);
    const route =
      typeof b.route === 'string' || typeof b.route === 'number' ? String(b.route).trim() : '';
    if (!at || !route) continue;
    const busMapUrl = sanitizeReclaimCityMapUrl(b.map) || stopMapUrl;
    predictions.push({
      id: `live-${sys.id}-${route}-${at}-${i}`,
      at,
      route,
      towards: parseOptionalString(b.towards),
      routeId: parseOptionalString(b.route_id),
      stopId: parseOptionalString(b.stop_id),
      inMinutes: parseFiniteNumber(b.in_min),
      delayMinutes: parseFiniteNumber(b.delay_min),
      bus: parseOptionalString(b.bus),
      plate: parseOptionalString(b.plate),
      ac: parseOptionalBoolean(b.ac),
      electric: parseOptionalBoolean(b.electric),
      trip: parseOptionalString(b.trip),
      mapUrl: busMapUrl,
      mapLinkLabel: getTransitMapLinkLabel(busMapUrl),
    });
  }

  const timetableObj =
    obj.timetable && typeof obj.timetable === 'object'
      ? (obj.timetable as Record<string, unknown>)
      : null;
  const rawRoutes =
    timetableObj && Array.isArray(timetableObj.routes) ? timetableObj.routes : [];
  const routes: TransitTimetableRoute[] = [];

  for (let i = 0; i < rawRoutes.length; i++) {
    const raw = rawRoutes[i];
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const route =
      typeof r.route === 'string' || typeof r.route === 'number' ? String(r.route).trim() : '';
    const first = parseStrictHHMM(r.first);
    if (!route || !first) continue;
    const depCount = parseFiniteNumber(r.departures);
    const everyMin = parseFiniteNumber(r.every_min);
    routes.push({
      id: `tt-${sys.id}-${route}-${first}-${i}`,
      route,
      towards: parseOptionalString(r.towards),
      departuresCount: depCount !== null && depCount > 0 ? Math.floor(depCount) : null,
      firstDeparture: first,
      lastDeparture: parseStrictHHMM(r.last),
      everyMinutes: everyMin !== null && everyMin > 0 ? Math.round(everyMin) : null,
    });
  }

  const liveSupported = sys.liveArrivals || predictions.length > 0 || Boolean(liveObj);
  const isStale =
    feedAgeSeconds !== null && feedAgeSeconds > TRANSIT_STALE_THRESHOLD_SECONDS;

  let message = 'No departures found for this stop and time window.';
  if (predictions.length > 0 && routes.length > 0) {
    message = `${predictions.length} live prediction${predictions.length === 1 ? '' : 's'} and ${routes.length} weekday timetable route${routes.length === 1 ? '' : 's'}.`;
  } else if (predictions.length > 0) {
    message = `${predictions.length} live prediction${predictions.length === 1 ? '' : 's'} (provider estimate; no fare or seat data).`;
  } else if (routes.length > 0) {
    message = `${routes.length} weekday timetable route${routes.length === 1 ? '' : 's'} (not live tracking; no fare or seat data).`;
  }

  return {
    state: 'connected',
    providerName: RECLAIMCITY_PROVIDER_NAME,
    system: sys.id,
    networkName: sys.name,
    mapUrl: rootMapUrl,
    mapLinkLabel: getTransitMapLinkLabel(rootMapUrl),
    isNationwide: false,
    attribution: formatTransitAttribution(sys.name, predictions.length > 0 || sys.liveArrivals),
    docsUrl: RECLAIMCITY_DOCS_URL,
    stop: {
      requested: requestedStop,
      name: stopName,
      stopIds,
      lat: parseFiniteNumber(stopObj?.lat),
      lon: parseFiniteNumber(stopObj?.lon),
      mapUrl: stopMapUrl,
      warnings,
    },
    time: {
      from: timeFrom,
      to: timeTo,
      timezone,
      dayNote,
      windowMinutes,
    },
    live: {
      supported: liveSupported,
      feedAgeSeconds,
      isStale,
      predictions,
      note: liveNote,
    },
    timetable: routes.length > 0 ? { routes } : null,
    supportsFares: false,
    supportsSeats: false,
    supportsBooking: false,
    fetchedAt,
    message,
  };
}

export async function fetchTransitDepartures(
  params: {
    system: string;
    stop: string;
    time?: string;
    windowMinutes?: number;
    route?: string;
    to?: string;
    limit?: number;
  },
  options: ReclaimCityOptions = {}
): Promise<TransitDeparturesResponse & { httpStatus?: number }> {
  const nowMs = options.nowMs ? options.nowMs() : Date.now();
  const fetchedAt = new Date(nowMs).toISOString();
  const windowMinutes = clampInt(params.windowMinutes ?? 60, 15, 120, 60);
  const limit = clampInt(params.limit ?? 20, 1, 30, 20);
  const stopClean = (params.stop || '').trim().slice(0, 80);

  const sysRes = await resolveCatalogSystem(params.system, options);
  if (!sysRes.ok) {
    return {
      state: sysRes.state,
      httpStatus: sysRes.status,
      providerName: RECLAIMCITY_PROVIDER_NAME,
      system: params.system.trim().toLowerCase(),
      networkName: params.system.trim(),
      mapUrl: null,
      mapLinkLabel: getTransitMapLinkLabel(null),
      isNationwide: false,
      attribution: 'Bus data via reclaim.city',
      docsUrl: RECLAIMCITY_DOCS_URL,
      stop: {
        requested: stopClean,
        name: stopClean,
        stopIds: [],
        lat: null,
        lon: null,
        mapUrl: null,
        warnings: [],
      },
      time: {
        from: currentIstTimeHHMM(nowMs),
        to: null,
        timezone: 'Asia/Kolkata (IST)',
        dayNote: null,
        windowMinutes,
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
      fetchedAt,
      cached: false,
      message: sysRes.message,
    };
  }
  const sys = sysRes.system;

  if (!stopClean) {
    return {
      state: 'error',
      httpStatus: 400,
      providerName: RECLAIMCITY_PROVIDER_NAME,
      system: sys.id,
      networkName: sys.name,
      mapUrl: sys.mapUrl,
      mapLinkLabel: getTransitMapLinkLabel(sys.mapUrl),
      isNationwide: false,
      attribution: sys.attribution,
      docsUrl: RECLAIMCITY_DOCS_URL,
      stop: {
        requested: '',
        name: '',
        stopIds: [],
        lat: null,
        lon: null,
        mapUrl: sys.mapUrl,
        warnings: [],
      },
      time: {
        from: currentIstTimeHHMM(nowMs),
        to: null,
        timezone: 'Asia/Kolkata (IST)',
        dayNote: null,
        windowMinutes,
      },
      live: {
        supported: sys.liveArrivals,
        feedAgeSeconds: null,
        isStale: false,
        predictions: [],
        note: null,
      },
      timetable: null,
      supportsFares: false,
      supportsSeats: false,
      supportsBooking: false,
      fetchedAt,
      cached: false,
      message: 'Select or enter a stop ID or name.',
    };
  }

  const time = parseStrictHHMM(params.time) || currentIstTimeHHMM(nowMs);
  const routeFilter = (params.route || '').trim().slice(0, 32);
  const toFilter = (params.to || '').trim().slice(0, 80);

  const cacheKey = `${sys.id}:${stopClean.toLowerCase()}:${time}:${windowMinutes}:${routeFilter.toLowerCase()}:${toFilter.toLowerCase()}:${limit}`;
  const cached = getCached(departuresCache, cacheKey, nowMs);
  if (cached) {
    return { ...cached, cached: true };
  }

  const inflight = inFlightDepartures.get(cacheKey);
  if (inflight) return inflight;

  const qs = new URLSearchParams({
    system: sys.id,
    stop: stopClean,
    time,
    window_min: String(windowMinutes),
    limit: String(limit),
  });
  if (routeFilter) qs.set('route', routeFilter);
  if (toFilter) qs.set('to', toFilter);

  const promise: Promise<TransitDeparturesResponse> = (async (): Promise<TransitDeparturesResponse> => {
    const res = await fetchBoundedReclaimJson(`/transit/v1/departures?${qs.toString()}`, options);
    if (!res.ok) {
      return {
        state: res.state,
        providerName: RECLAIMCITY_PROVIDER_NAME,
        system: sys.id,
        networkName: sys.name,
        mapUrl: sys.mapUrl,
        mapLinkLabel: getTransitMapLinkLabel(sys.mapUrl),
        isNationwide: false,
        attribution: sys.attribution,
        docsUrl: RECLAIMCITY_DOCS_URL,
        stop: {
          requested: stopClean,
          name: stopClean,
          stopIds: [],
          lat: null,
          lon: null,
          mapUrl: sys.mapUrl,
          warnings: [],
        },
        time: {
          from: time,
          to: null,
          timezone: 'Asia/Kolkata (IST)',
          dayNote: null,
          windowMinutes,
        },
        live: {
          supported: sys.liveArrivals,
          feedAgeSeconds: null,
          isStale: false,
          predictions: [],
          note: null,
        },
        timetable: null,
        supportsFares: false,
        supportsSeats: false,
        supportsBooking: false,
        fetchedAt,
        cached: false,
        message: res.message,
      };
    }

    const mapped = mapTransitDeparturesPayload(res.payload, sys, stopClean, windowMinutes, fetchedAt);
    const ttl =
      sys.liveArrivals || mapped.live.predictions.length > 0
        ? TRANSIT_LIVE_DEPARTURES_TTL_MS
        : TRANSIT_TIMETABLE_DEPARTURES_TTL_MS;
    setBoundedCache(departuresCache, cacheKey, mapped, nowMs + ttl);
    return { ...mapped, cached: false };
  })().finally(() => {
    inFlightDepartures.delete(cacheKey);
  });

  inFlightDepartures.set(cacheKey, promise);
  return promise;
}

function mapEndpoint(raw: unknown): { name: string; alsoMatched: string[] } | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = parseOptionalString(obj.name);
  if (!name) return null;
  const alsoMatched = Array.isArray(obj.also_matched)
    ? obj.also_matched
        .map((x) => {
          if (typeof x === 'string') return x.trim();
          if (x && typeof x === 'object') {
            return parseOptionalString((x as { name?: unknown }).name) || '';
          }
          return '';
        })
        .filter(Boolean)
    : [];
  return { name, alsoMatched };
}

/**
 * Maps `/transit/v1/plan` preserving bus and walk legs, stop IDs/times, frequency,
 * `also_matched` alternatives, and explicit timetable-only (non-live, non-date-specific) labeling.
 */
export function mapTransitPlanPayload(
  payload: unknown,
  sys: TransitSystem,
  arriveBy: boolean,
  fetchedAt: string
): Omit<TransitPlanResponse, 'cached'> {
  const baseMapUrl = sys.mapUrl;
  const scheduleLabel =
    'Timetable journey option (provider weekday timetable; not live tracking; no fares or seat availability)';

  if (!payload || typeof payload !== 'object') {
    return {
      state: 'connected',
      providerName: RECLAIMCITY_PROVIDER_NAME,
      system: sys.id,
      networkName: sys.name,
      mapUrl: baseMapUrl,
      mapLinkLabel: getTransitMapLinkLabel(baseMapUrl),
      isNationwide: false,
      isDateSpecific: false,
      isLiveTracking: false,
      scheduleLabel,
      attribution: formatTransitAttribution(sys.name, false),
      docsUrl: RECLAIMCITY_DOCS_URL,
      from: null,
      to: null,
      time: { leaveAfter: null, arriveBy, timezone: 'Asia/Kolkata (IST)', dayNote: null },
      options: [],
      supportsFares: false,
      supportsSeats: false,
      supportsBooking: false,
      fetchedAt,
      message: 'No journey options found for this network and time.',
    };
  }

  const obj = payload as Record<string, unknown>;
  const rootMapUrl = sanitizeReclaimCityMapUrl(obj.map) || baseMapUrl;
  const from = mapEndpoint(obj.from);
  const to = mapEndpoint(obj.to);
  const timeObj =
    obj.time && typeof obj.time === 'object' ? (obj.time as Record<string, unknown>) : null;
  const leaveAfter = parseStrictHHMM(timeObj?.leave_after) || parseStrictHHMM(timeObj?.arrive_by);
  const timezone = parseOptionalString(timeObj?.timezone) || 'Asia/Kolkata (IST)';
  const dayNote = parseOptionalString(timeObj?.day_note);

  const rawOptions = Array.isArray(obj.options) ? obj.options : [];
  const options: TransitPlanOption[] = [];

  for (let i = 0; i < rawOptions.length; i++) {
    const rawOpt = rawOptions[i];
    if (!rawOpt || typeof rawOpt !== 'object') continue;
    const opt = rawOpt as Record<string, unknown>;
    const rawLegs = Array.isArray(opt.legs) ? opt.legs : [];
    const legs: TransitPlanLeg[] = [];

    for (const rawLeg of rawLegs) {
      if (!rawLeg || typeof rawLeg !== 'object') continue;
      const leg = rawLeg as Record<string, unknown>;
      const busNum = parseOptionalString(leg.bus);
      if (busNum) {
        const boardAt = parseStrictHHMM(leg.board_at);
        const arriveAt = parseStrictHHMM(leg.arrive_at);
        if (!boardAt || !arriveAt) continue;
        const legMapUrl = sanitizeReclaimCityMapUrl(leg.map) || rootMapUrl;
        const stopsCount = parseFiniteNumber(leg.stops);
        const everyMin = parseFiniteNumber(leg.every_min);
        const busLeg: TransitPlanBusLeg = {
          kind: 'bus',
          bus: busNum,
          towards: parseOptionalString(leg.towards),
          board: parseOptionalString(leg.board) || from?.name || 'Boarding stop',
          boardStopId: parseOptionalString(leg.board_stop_id),
          boardAt,
          alight: parseOptionalString(leg.alight) || to?.name || 'Drop-off stop',
          alightStopId: parseOptionalString(leg.alight_stop_id),
          arriveAt,
          stopsCount: stopsCount !== null && stopsCount >= 0 ? Math.floor(stopsCount) : null,
          everyMinutes: everyMin !== null && everyMin > 0 ? Math.round(everyMin) : null,
          mapUrl: legMapUrl,
          mapLinkLabel: getTransitMapLinkLabel(legMapUrl),
        };
        legs.push(busLeg);
      } else {
        const walkMin = parseFiniteNumber(leg.walk_min);
        const walkM = parseFiniteNumber(leg.walk_m);
        if (walkMin !== null || walkM !== null) {
          legs.push({
            kind: 'walk',
            role: parseOptionalString(leg.role),
            walkMinutes: walkMin !== null && walkMin >= 0 ? Math.round(walkMin) : null,
            walkMeters: walkM !== null && walkM >= 0 ? Math.round(walkM) : null,
          });
        }
      }
    }

    if (legs.length === 0) continue;
    const firstBus = legs.find((l): l is TransitPlanBusLeg => l.kind === 'bus');
    const lastBus = [...legs].reverse().find((l): l is TransitPlanBusLeg => l.kind === 'bus');
    const leave = parseStrictHHMM(opt.leave) || firstBus?.boardAt || '';
    const arrive = parseStrictHHMM(opt.arrive) || lastBus?.arriveAt || '';
    if (!leave || !arrive) continue;

    const changes = parseFiniteNumber(opt.changes);
    const totalMin = parseFiniteNumber(opt.total_min);
    const walkMin = parseFiniteNumber(opt.walk_min);
    const waitMin = parseFiniteNumber(opt.wait_min);
    const rideMin = parseFiniteNumber(opt.ride_min);

    options.push({
      id: `plan-${sys.id}-${leave}-${arrive}-${i}`,
      label: parseOptionalString(opt.label),
      leave,
      arrive,
      totalMinutes: totalMin !== null && totalMin >= 0 ? Math.round(totalMin) : null,
      walkMinutes: walkMin !== null && walkMin >= 0 ? Math.round(walkMin) : null,
      waitMinutes: waitMin !== null && waitMin >= 0 ? Math.round(waitMin) : null,
      rideMinutes: rideMin !== null && rideMin >= 0 ? Math.round(rideMin) : null,
      changes: changes !== null && changes >= 0 ? Math.floor(changes) : null,
      legs,
    });
  }

  return {
    state: 'connected',
    providerName: RECLAIMCITY_PROVIDER_NAME,
    system: sys.id,
    networkName: sys.name,
    mapUrl: rootMapUrl,
    mapLinkLabel: getTransitMapLinkLabel(rootMapUrl),
    isNationwide: false,
    isDateSpecific: false,
    isLiveTracking: false,
    scheduleLabel,
    attribution: formatTransitAttribution(sys.name, false),
    docsUrl: RECLAIMCITY_DOCS_URL,
    from,
    to,
    time: { leaveAfter, arriveBy, timezone, dayNote },
    options,
    supportsFares: false,
    supportsSeats: false,
    supportsBooking: false,
    fetchedAt,
    message:
      options.length > 0
        ? `Found ${options.length} timetable journey option${options.length === 1 ? '' : 's'} (not live tracking; no fares or seats).`
        : 'No timetable journey options found for this network and time. Check the network, stop names, or try another time.',
  };
}

export async function fetchTransitPlan(
  params: {
    system: string;
    from: string;
    to: string;
    time?: string;
    arriveBy?: boolean;
    max?: number;
  },
  options: ReclaimCityOptions = {}
): Promise<TransitPlanResponse & { httpStatus?: number }> {
  const nowMs = options.nowMs ? options.nowMs() : Date.now();
  const fetchedAt = new Date(nowMs).toISOString();
  const max = clampInt(params.max ?? 5, 1, 5, 5);
  const arriveBy = Boolean(params.arriveBy);
  const fromClean = (params.from || '').trim().slice(0, 80);
  const toClean = (params.to || '').trim().slice(0, 80);
  const scheduleLabel =
    'Timetable journey option (provider weekday timetable; not live tracking; no fares or seat availability)';

  const sysRes = await resolveCatalogSystem(params.system, options);
  if (!sysRes.ok) {
    return {
      state: sysRes.state,
      httpStatus: sysRes.status,
      providerName: RECLAIMCITY_PROVIDER_NAME,
      system: params.system.trim().toLowerCase(),
      networkName: params.system.trim(),
      mapUrl: null,
      mapLinkLabel: getTransitMapLinkLabel(null),
      isNationwide: false,
      isDateSpecific: false,
      isLiveTracking: false,
      scheduleLabel,
      attribution: 'Bus data via reclaim.city',
      docsUrl: RECLAIMCITY_DOCS_URL,
      from: null,
      to: null,
      time: { leaveAfter: null, arriveBy, timezone: 'Asia/Kolkata (IST)', dayNote: null },
      options: [],
      supportsFares: false,
      supportsSeats: false,
      supportsBooking: false,
      fetchedAt,
      cached: false,
      message: sysRes.message,
    };
  }
  const sys = sysRes.system;

  if (!fromClean || !toClean) {
    return {
      state: 'error',
      httpStatus: 400,
      providerName: RECLAIMCITY_PROVIDER_NAME,
      system: sys.id,
      networkName: sys.name,
      mapUrl: sys.mapUrl,
      mapLinkLabel: getTransitMapLinkLabel(sys.mapUrl),
      isNationwide: false,
      isDateSpecific: false,
      isLiveTracking: false,
      scheduleLabel,
      attribution: formatTransitAttribution(sys.name, false),
      docsUrl: RECLAIMCITY_DOCS_URL,
      from: null,
      to: null,
      time: { leaveAfter: null, arriveBy, timezone: 'Asia/Kolkata (IST)', dayNote: null },
      options: [],
      supportsFares: false,
      supportsSeats: false,
      supportsBooking: false,
      fetchedAt,
      cached: false,
      message: 'Enter both origin and destination stops.',
    };
  }

  const time = parseStrictHHMM(params.time) || currentIstTimeHHMM(nowMs);
  const cacheKey = `${sys.id}:${fromClean.toLowerCase()}:${toClean.toLowerCase()}:${time}:${arriveBy ? 'arr' : 'dep'}:${max}`;
  const cached = getCached(planCache, cacheKey, nowMs);
  if (cached) {
    return { ...cached, cached: true };
  }

  const inflight = inFlightPlan.get(cacheKey);
  if (inflight) return inflight;

  const qs = new URLSearchParams({
    system: sys.id,
    from: fromClean,
    to: toClean,
    time,
    arrive_by: arriveBy ? 'true' : 'false',
    max: String(max),
  });

  const promise: Promise<TransitPlanResponse> = (async (): Promise<TransitPlanResponse> => {
    const res = await fetchBoundedReclaimJson(`/transit/v1/plan?${qs.toString()}`, options);
    if (!res.ok) {
      return {
        state: res.state,
        providerName: RECLAIMCITY_PROVIDER_NAME,
        system: sys.id,
        networkName: sys.name,
        mapUrl: sys.mapUrl,
        mapLinkLabel: getTransitMapLinkLabel(sys.mapUrl),
        isNationwide: false,
        isDateSpecific: false,
        isLiveTracking: false,
        scheduleLabel,
        attribution: formatTransitAttribution(sys.name, false),
        docsUrl: RECLAIMCITY_DOCS_URL,
        from: null,
        to: null,
        time: { leaveAfter: time, arriveBy, timezone: 'Asia/Kolkata (IST)', dayNote: null },
        options: [],
        supportsFares: false,
        supportsSeats: false,
        supportsBooking: false,
        fetchedAt,
        cached: false,
        message: res.message,
      };
    }

    const mapped = mapTransitPlanPayload(res.payload, sys, arriveBy, fetchedAt);
    setBoundedCache(planCache, cacheKey, mapped, nowMs + TRANSIT_PLAN_CACHE_TTL_MS);
    return { ...mapped, cached: false };
  })().finally(() => {
    inFlightPlan.delete(cacheKey);
  });

  inFlightPlan.set(cacheKey, promise);
  return promise;
}

export function mapTransitBusesPayload(
  payload: unknown,
  sys: TransitSystem,
  fetchedAt: string
): Omit<TransitBusesResponse, 'cached'> {
  if (!payload || typeof payload !== 'object') {
    return {
      state: 'connected',
      providerName: RECLAIMCITY_PROVIDER_NAME,
      system: sys.id,
      networkName: sys.name,
      isNationwide: false,
      attribution: formatTransitAttribution(sys.name, true),
      docsUrl: RECLAIMCITY_DOCS_URL,
      feedAgeSeconds: null,
      staleThresholdSeconds: TRANSIT_STALE_THRESHOLD_SECONDS,
      isStale: false,
      matched: 0,
      buses: [],
      note: null,
      supportsFares: false,
      supportsSeats: false,
      supportsOccupancy: false,
      supportsBooking: false,
      fetchedAt,
      message: 'No live bus fixes returned.',
    };
  }

  const obj = payload as Record<string, unknown>;
  const feedAgeSeconds = parseFiniteNumber(obj.feed_age_s);
  const note = parseOptionalString(obj.note);
  const rawBuses = Array.isArray(obj.buses) ? obj.buses : [];
  const buses: TransitLiveBus[] = [];

  for (let i = 0; i < rawBuses.length; i++) {
    const raw = rawBuses[i];
    if (!raw || typeof raw !== 'object') continue;
    const b = raw as Record<string, unknown>;
    const lat = parseFiniteNumber(b.lat);
    const lon = parseFiniteNumber(b.lon);
    if (lat === null || lon === null || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      continue;
    }
    const fixAgeSeconds = parseFiniteNumber(b.fix_age_s);
    const busId = parseOptionalString(b.bus);
    const plate = parseOptionalString(b.plate);
    const mapUrl = sanitizeReclaimCityMapUrl(b.map) || sys.mapUrl;
    const isStale =
      (fixAgeSeconds !== null && fixAgeSeconds > TRANSIT_STALE_THRESHOLD_SECONDS) ||
      (feedAgeSeconds !== null && feedAgeSeconds > TRANSIT_STALE_THRESHOLD_SECONDS);

    buses.push({
      id: `bus-${sys.id}-${busId || plate || i}-${i}`,
      bus: busId,
      plate,
      lat,
      lon,
      bearing: parseFiniteNumber(b.bearing),
      fixAgeSeconds,
      isStale,
      route:
        typeof b.route === 'string' || typeof b.route === 'number' ? String(b.route).trim() : null,
      routeId: parseOptionalString(b.route_id),
      tripId: parseOptionalString(b.trip_id),
      status: parseOptionalString(b.status),
      state: parseOptionalString(b.state),
      ac: parseOptionalBoolean(b.ac),
      electric: parseOptionalBoolean(b.electric),
      lowFloor: parseOptionalBoolean(b.low_floor),
      mapUrl,
      mapLinkLabel: getTransitMapLinkLabel(mapUrl),
    });
  }

  const matched = parseFiniteNumber(obj.matched);
  const feedIsStale =
    feedAgeSeconds !== null && feedAgeSeconds > TRANSIT_STALE_THRESHOLD_SECONDS;

  return {
    state: 'connected',
    providerName: RECLAIMCITY_PROVIDER_NAME,
    system: sys.id,
    networkName: sys.name,
    isNationwide: false,
    attribution: formatTransitAttribution(sys.name, true),
    docsUrl: RECLAIMCITY_DOCS_URL,
    feedAgeSeconds,
    staleThresholdSeconds: TRANSIT_STALE_THRESHOLD_SECONDS,
    isStale: feedIsStale,
    matched: matched !== null && matched >= 0 ? Math.floor(matched) : buses.length,
    buses,
    note,
    supportsFares: false,
    supportsSeats: false,
    supportsOccupancy: false,
    supportsBooking: false,
    fetchedAt,
    message:
      buses.length > 0
        ? `Loaded ${buses.length} recent GPS fix${buses.length === 1 ? '' : 'es'} from ${sys.name} (not live occupancy or ETA guarantee).`
        : 'No matching live bus fixes returned right now.',
  };
}

export async function fetchTransitBuses(
  params: {
    system: string;
    route?: string;
    bus?: string;
    lat?: number;
    lon?: number;
    radiusM?: number;
    limit?: number;
  },
  options: ReclaimCityOptions = {}
): Promise<TransitBusesResponse & { httpStatus?: number }> {
  const nowMs = options.nowMs ? options.nowMs() : Date.now();
  const fetchedAt = new Date(nowMs).toISOString();

  const sysRes = await resolveCatalogSystem(params.system, options);
  if (!sysRes.ok) {
    return {
      state: sysRes.state,
      httpStatus: sysRes.status,
      providerName: RECLAIMCITY_PROVIDER_NAME,
      system: params.system.trim().toLowerCase(),
      networkName: null,
      isNationwide: false,
      attribution: 'Bus data via reclaim.city',
      docsUrl: RECLAIMCITY_DOCS_URL,
      feedAgeSeconds: null,
      staleThresholdSeconds: TRANSIT_STALE_THRESHOLD_SECONDS,
      isStale: false,
      matched: 0,
      buses: [],
      note: null,
      supportsFares: false,
      supportsSeats: false,
      supportsOccupancy: false,
      supportsBooking: false,
      fetchedAt,
      cached: false,
      message: sysRes.message,
    };
  }
  const sys = sysRes.system;

  // NEVER hit /buses upstream if catalog says live_buses is false.
  if (!sys.liveBuses) {
    return {
      state: 'live_not_supported',
      providerName: RECLAIMCITY_PROVIDER_NAME,
      system: sys.id,
      networkName: sys.name,
      isNationwide: false,
      attribution: formatTransitAttribution(sys.name, false),
      docsUrl: RECLAIMCITY_DOCS_URL,
      feedAgeSeconds: null,
      staleThresholdSeconds: TRANSIT_STALE_THRESHOLD_SECONDS,
      isStale: false,
      matched: 0,
      buses: [],
      note: null,
      supportsFares: false,
      supportsSeats: false,
      supportsOccupancy: false,
      supportsBooking: false,
      fetchedAt,
      cached: false,
      message: `Live GPS tracking is not available for ${sys.name} — timetable only.`,
    };
  }

  const routeFilter = (params.route || '').trim().slice(0, 32);
  const busFilter = (params.bus || '').trim().slice(0, 32);
  const hasCoords =
    typeof params.lat === 'number' &&
    typeof params.lon === 'number' &&
    Number.isFinite(params.lat) &&
    Number.isFinite(params.lon);
  const radiusM = hasCoords ? clampInt(params.radiusM ?? 1500, 100, 50_000, 1500) : null;
  const limit = clampInt(params.limit ?? 20, 1, 50, 20);

  const cacheKey = `${sys.id}:r=${routeFilter.toLowerCase()}:b=${busFilter.toLowerCase()}:${hasCoords ? `${params.lat!.toFixed(4)},${params.lon!.toFixed(4)}:${radiusM}` : 'no'}:${limit}`;
  const cached = getCached(busesCache, cacheKey, nowMs);
  if (cached) {
    return { ...cached, cached: true };
  }

  const inflight = inFlightBuses.get(cacheKey);
  if (inflight) return inflight;

  const qs = new URLSearchParams({ system: sys.id, limit: String(limit) });
  if (routeFilter) qs.set('route', routeFilter);
  if (busFilter) qs.set('bus', busFilter);
  if (hasCoords) {
    qs.set('lat', params.lat!.toFixed(6));
    qs.set('lon', params.lon!.toFixed(6));
    if (radiusM !== null) qs.set('radius_m', String(radiusM));
  }

  const promise: Promise<TransitBusesResponse> = (async (): Promise<TransitBusesResponse> => {
    const res = await fetchBoundedReclaimJson(`/transit/v1/buses?${qs.toString()}`, options);
    if (!res.ok) {
      return {
        state: res.state,
        providerName: RECLAIMCITY_PROVIDER_NAME,
        system: sys.id,
        networkName: sys.name,
        isNationwide: false,
        attribution: formatTransitAttribution(sys.name, true),
        docsUrl: RECLAIMCITY_DOCS_URL,
        feedAgeSeconds: null,
        staleThresholdSeconds: TRANSIT_STALE_THRESHOLD_SECONDS,
        isStale: false,
        matched: 0,
        buses: [],
        note: null,
        supportsFares: false,
        supportsSeats: false,
        supportsOccupancy: false,
        supportsBooking: false,
        fetchedAt,
        cached: false,
        message: res.message,
      };
    }

    const mapped = mapTransitBusesPayload(res.payload, sys, fetchedAt);
    setBoundedCache(busesCache, cacheKey, mapped, nowMs + TRANSIT_BUSES_CACHE_TTL_MS);
    return { ...mapped, cached: false };
  })().finally(() => {
    inFlightBuses.delete(cacheKey);
  });

  inFlightBuses.set(cacheKey, promise);
  return promise;
}
