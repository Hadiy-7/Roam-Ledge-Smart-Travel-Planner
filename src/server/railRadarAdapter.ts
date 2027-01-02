import type {
  DayOfWeekShort,
  RailClassCode,
  RailCoverageReport,
  RailDirectTrainResult,
  RailQuotaCode,
  RailSearchQuery,
  RailSearchResponse,
  RailStation,
  RailStationsResponse,
  RailStatusResponse,
  RailTrainType,
} from '../types/rail.ts';
import {
  addDaysIso,
  createUncheckedAvailability,
  getDayOfWeekShort,
  isValidIsoDate,
  isValidStationCode,
  parseTimeToMinutes,
} from '../utils/railSearch.ts';

export const RAILRADAR_ORIGIN = 'https://api.railradar.in';
export const RAILRADAR_SITE_URL = 'https://railradar.in';
export const RAILRADAR_PROVIDER_NAME = 'RailRadar';

export const RAILRADAR_COVERAGE_MESSAGE =
  'RailRadar is an independent third-party data provider, not IRCTC or Indian Railways. Timetable only: coach classes, seat availability and fares are not provided here—check on IRCTC before booking.';

export const RAILRADAR_STATION_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
export const RAILRADAR_TIMETABLE_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_CACHE_ENTRIES = 250;
const DEFAULT_429_BACKOFF_MS = 30_000;
const DEFAULT_5XX_BACKOFF_MS = 10_000;
const MAX_BACKOFF_MS = 5 * 60_000;

export interface RailRadarOptions {
  fetchImpl?: typeof fetch;
  nowMs?: () => number;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

type TimetableCacheValue = {
  originResolved: RailStation | null;
  destResolved: RailStation | null;
  directTrains: RailDirectTrainResult[];
  checkedAt: string;
};

const stationCache = new Map<string, CacheEntry<RailStation[]>>();
const timetableCache = new Map<string, CacheEntry<TimetableCacheValue>>();
const inFlightStations = new Map<string, Promise<RailStationsResponse>>();
const inFlightTimetables = new Map<string, Promise<RailSearchResponse>>();
let railRadarBackoffUntilMs = 0;

export function clearRailRadarCaches(): void {
  stationCache.clear();
  timetableCache.clear();
  inFlightStations.clear();
  inFlightTimetables.clear();
  railRadarBackoffUntilMs = 0;
}

export function getRailRadarCacheStats(): {
  stationEntries: number;
  timetableEntries: number;
  inFlightStations: number;
  inFlightTimetables: number;
  backoffUntilMs: number;
} {
  return {
    stationEntries: stationCache.size,
    timetableEntries: timetableCache.size,
    inFlightStations: inFlightStations.size,
    inFlightTimetables: inFlightTimetables.size,
    backoffUntilMs: railRadarBackoffUntilMs,
  };
}

function getCachedLru<T>(map: Map<string, CacheEntry<T>>, key: string, nowMs: number): T | null {
  const hit = map.get(key);
  if (!hit) return null;
  if (nowMs >= hit.expiresAt) {
    map.delete(key);
    return null;
  }
  map.delete(key);
  map.set(key, hit);
  return hit.value;
}

function setBoundedCache<T>(map: Map<string, CacheEntry<T>>, key: string, value: T, expiresAt: number): void {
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

function recordBackoffFromResponse(status: number, retryAfterHeader: string | null, nowMs: number): void {
  if (status === 429) {
    let waitMs = DEFAULT_429_BACKOFF_MS;
    if (retryAfterHeader && /^\d+$/.test(retryAfterHeader.trim())) {
      waitMs = Math.max(1000, Math.min(MAX_BACKOFF_MS, Number(retryAfterHeader.trim()) * 1000));
    }
    railRadarBackoffUntilMs = Math.max(railRadarBackoffUntilMs, nowMs + waitMs);
  } else if (status >= 500) {
    railRadarBackoffUntilMs = Math.max(railRadarBackoffUntilMs, nowMs + DEFAULT_5XX_BACKOFF_MS);
  }
}

export function isRailRadarOrigin(rawUrl: string | undefined): boolean {
  if (!rawUrl || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' && parsed.origin === RAILRADAR_ORIGIN;
  } catch {
    return false;
  }
}

function stripSecret(text: string, secret: string | undefined): string {
  let cleaned = text.replace(/Bearer\s+[^\s"']+/gi, 'Bearer [redacted]');
  if (secret && secret.trim()) {
    cleaned = cleaned.split(secret.trim()).join('[redacted]');
  }
  return cleaned.trim().slice(0, 240);
}

function parseStrictHHMM(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const match = /^(\d{2}):(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return `${match[1]}:${match[2]}`;
}

export function mapRailRadarTrainType(rawType: unknown): RailTrainType {
  if (typeof rawType !== 'string' || !rawType.trim()) return 'Other';
  const lower = rawType.trim().toLowerCase();
  if (lower.includes('vande bharat')) return 'Vande Bharat';
  if (lower.includes('rajdhani')) return 'Rajdhani';
  if (lower.includes('jan shatabdi')) return 'Jan Shatabdi';
  if (lower.includes('shatabdi')) return 'Shatabdi';
  if (lower.includes('duronto')) return 'Duronto';
  if (lower.includes('garib rath')) return 'Garib Rath';
  if (lower.includes('superfast')) return 'Superfast';
  if (lower.includes('intercity')) return 'Intercity';
  if (
    lower.includes('memu') ||
    lower.includes('demu') ||
    lower.includes('passenger') ||
    lower.includes('emu')
  ) {
    return 'Passenger / MEMU';
  }
  if (lower.includes('mail') || lower.includes('express')) return 'Mail / Express';
  return 'Other';
}

const WEEKDAY_MAP: Record<string, DayOfWeekShort> = {
  mon: 'Mon',
  monday: 'Mon',
  tue: 'Tue',
  tues: 'Tue',
  tuesday: 'Tue',
  wed: 'Wed',
  wednesday: 'Wed',
  thu: 'Thu',
  thur: 'Thu',
  thurs: 'Thu',
  thursday: 'Thu',
  fri: 'Fri',
  friday: 'Fri',
  sat: 'Sat',
  saturday: 'Sat',
  sun: 'Sun',
  sunday: 'Sun',
};

export function normalizeRailRadarRunDays(rawRunDays: unknown): DayOfWeekShort[] {
  if (!Array.isArray(rawRunDays)) return [];
  const seen = new Set<DayOfWeekShort>();
  const result: DayOfWeekShort[] = [];
  for (const item of rawRunDays) {
    if (typeof item !== 'string') continue;
    const mapped = WEEKDAY_MAP[item.trim().toLowerCase()];
    if (mapped && !seen.has(mapped)) {
      seen.add(mapped);
      result.push(mapped);
    }
  }
  return result;
}

function parsePositiveDayNumber(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 1) {
    return Math.floor(raw);
  }
  return 1;
}

interface RailRadarErrorBody {
  code?: string;
  message?: string;
}

interface RailRadarEnvelope<T> {
  success?: boolean;
  data?: T;
  error?: RailRadarErrorBody | string | null;
}

interface RailRadarStationRow {
  code?: unknown;
  name?: unknown;
  state?: unknown;
  zone?: unknown;
}

interface RailRadarBetweenTrainRow {
  train?: {
    number?: unknown;
    name?: unknown;
    type?: unknown;
    runDays?: unknown;
  };
  from?: {
    code?: unknown;
    name?: unknown;
    departure?: unknown;
    day?: unknown;
  };
  to?: {
    code?: unknown;
    name?: unknown;
    arrival?: unknown;
    day?: unknown;
  };
  distance?: unknown;
  duration?: unknown;
  totalHaltsBetween?: unknown;
}

interface RailRadarBetweenData {
  from?: { code?: unknown; name?: unknown };
  to?: { code?: unknown; name?: unknown };
  trains?: unknown;
  count?: unknown;
}

function extractApiError(payload: unknown): { code: string | null; message: string | null } {
  if (!payload || typeof payload !== 'object') return { code: null, message: null };
  const err = (payload as { error?: unknown }).error;
  if (typeof err === 'string' && err.trim()) {
    return { code: null, message: err.trim() };
  }
  if (err && typeof err === 'object') {
    const code = typeof (err as RailRadarErrorBody).code === 'string' ? (err as RailRadarErrorBody).code!.trim() : null;
    const message =
      typeof (err as RailRadarErrorBody).message === 'string'
        ? (err as RailRadarErrorBody).message!.trim()
        : null;
    return { code, message };
  }
  return { code: null, message: null };
}

function formatRailRadarHttpError(
  status: number,
  errorCode: string | null,
  errorMessage: string | null,
  apiKey: string
): string {
  if (status === 401) {
    return 'RailRadar rejected the API key. Update the server-side key.';
  }
  if (status === 403 || errorCode === 'PLAN_UPGRADE_REQUIRED') {
    return 'Your RailRadar plan does not include this endpoint (PLAN_UPGRADE_REQUIRED).';
  }
  if (status === 404 || errorCode === 'STATION_NOT_FOUND') {
    return 'Station code not found on RailRadar. No nearby station was substituted.';
  }
  if (status === 429) {
    return 'RailRadar rate limit reached. Please wait a moment and try again.';
  }
  if (status === 400) {
    const safeMsg = errorMessage ? stripSecret(errorMessage, apiKey) : '';
    return safeMsg
      ? `RailRadar validation error: ${safeMsg}`
      : 'RailRadar rejected the search request. Check station codes and date.';
  }
  const safeMsg = errorMessage ? stripSecret(errorMessage, apiKey) : '';
  return safeMsg
    ? `RailRadar error (HTTP ${status}): ${safeMsg}`
    : `RailRadar returned HTTP ${status}. Check this route directly on IRCTC.`;
}

function isTimeoutError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: string }).name || '';
  return name === 'TimeoutError' || name === 'AbortError';
}

export function buildRailRadarCoverage(
  uncheckedStations: string[] = [],
  uncheckedRoutes: string[] = [],
  stationDirectoryCount: number | null = null
): RailCoverageReport {
  return {
    isNationwide: true,
    stationDirectoryCount,
    directorySource: RAILRADAR_PROVIDER_NAME,
    uncheckedStations,
    uncheckedRoutes,
    message: RAILRADAR_COVERAGE_MESSAGE,
  };
}

export function buildRailRadarStatus(apiKey: string | undefined, nowMs: number = Date.now()): RailStatusResponse {
  const checkedAt = new Date(nowMs).toISOString();
  if (!apiKey || !apiKey.trim()) {
    return {
      state: 'not_connected',
      providerName: null,
      supportsFareAvailability: false,
      supportsConnections: false,
      coverage: {
        isNationwide: false,
        stationDirectoryCount: null,
        directorySource: null,
        uncheckedStations: [],
        uncheckedRoutes: [],
        message:
          'Authorized nationwide Indian Railways data provider is not connected. Station directory, timetables, fares, and seat availability cannot be verified here—do not assume nationwide coverage.',
      },
      checkedAt,
      setupHint:
        'Configure RAIL_PROVIDER_BASE_URL (https://api.railradar.in) and RAIL_PROVIDER_API_KEY (or RAILRADAR_API_KEY) in server secrets to enable live timetable lookups.',
    };
  }

  return {
    state: 'connected',
    providerName: RAILRADAR_PROVIDER_NAME,
    providerKind: 'railradar',
    supportsFareAvailability: false,
    supportsConnections: false,
    coverage: buildRailRadarCoverage(),
    checkedAt,
    setupHint: '',
  };
}

export function mapRailRadarStationsPayload(payload: unknown): RailStation[] {
  if (!payload || typeof payload !== 'object') return [];
  const data = (payload as RailRadarEnvelope<unknown>).data;
  if (!Array.isArray(data)) return [];

  const seen = new Set<string>();
  const stations: RailStation[] = [];
  for (const row of data) {
    if (!row || typeof row !== 'object') continue;
    const item = row as RailRadarStationRow;
    if (typeof item.code !== 'string' || typeof item.name !== 'string') continue;
    const code = item.code.trim().toUpperCase();
    const name = item.name.trim();
    if (!code || !name || !isValidStationCode(code) || seen.has(code)) continue;
    seen.add(code);
    const station: RailStation = { code, name };
    if (typeof item.state === 'string' && item.state.trim()) {
      station.state = item.state.trim();
    }
    if (typeof item.zone === 'string' && item.zone.trim()) {
      station.zone = item.zone.trim();
    }
    stations.push(station);
  }
  return stations;
}

export function mapRailRadarBetweenPayload(
  payload: unknown,
  originCode: string,
  destCode: string,
  travelDate: string,
  checkedAt: string
): {
  originResolved: RailStation | null;
  destResolved: RailStation | null;
  directTrains: RailDirectTrainResult[];
} {
  const origUpper = originCode.trim().toUpperCase();
  const destUpper = destCode.trim().toUpperCase();

  if (!payload || typeof payload !== 'object') {
    return { originResolved: null, destResolved: null, directTrains: [] };
  }
  const data = (payload as RailRadarEnvelope<RailRadarBetweenData>).data;
  if (!data || typeof data !== 'object') {
    return { originResolved: null, destResolved: null, directTrains: [] };
  }

  const originResolved: RailStation | null =
    data.from &&
    typeof data.from.code === 'string' &&
    data.from.code.trim().toUpperCase() === origUpper
      ? {
          code: origUpper,
          name:
            typeof data.from.name === 'string' && data.from.name.trim()
              ? data.from.name.trim()
              : origUpper,
        }
      : null;

  const destResolved: RailStation | null =
    data.to &&
    typeof data.to.code === 'string' &&
    data.to.code.trim().toUpperCase() === destUpper
      ? {
          code: destUpper,
          name:
            typeof data.to.name === 'string' && data.to.name.trim()
              ? data.to.name.trim()
              : destUpper,
        }
      : null;

  const rows = Array.isArray(data.trains) ? data.trains : [];
  const directTrains: RailDirectTrainResult[] = [];

  for (const rawRow of rows) {
    if (!rawRow || typeof rawRow !== 'object') continue;
    const row = rawRow as RailRadarBetweenTrainRow;

    const trainNumber =
      typeof row.train?.number === 'string' || typeof row.train?.number === 'number'
        ? String(row.train.number).trim()
        : '';
    if (!trainNumber) continue;

    const rowFromCode =
      typeof row.from?.code === 'string' ? row.from.code.trim().toUpperCase() : '';
    const rowToCode =
      typeof row.to?.code === 'string' ? row.to.code.trim().toUpperCase() : '';
    if (rowFromCode !== origUpper || rowToCode !== destUpper) continue;

    const depTime = parseStrictHHMM(row.from?.departure);
    const arrTime = parseStrictHHMM(row.to?.arrival);
    if (!depTime || !arrTime) continue;

    const depMins = parseTimeToMinutes(depTime);
    const arrMins = parseTimeToMinutes(arrTime);
    if (depMins === null || arrMins === null) continue;

    const fromDay = parsePositiveDayNumber(row.from?.day);
    const toDay = parsePositiveDayNumber(row.to?.day);
    const arrivalDayOffset = Math.max(0, toDay - fromDay);
    const arrivalDate = addDaysIso(travelDate, arrivalDayOffset);

    const apiDuration =
      typeof row.duration === 'number' && Number.isFinite(row.duration) ? Math.round(row.duration) : 0;
    const derivedDuration = arrivalDayOffset * 1440 + arrMins - depMins;
    const durationMinutes = apiDuration > 0 ? apiDuration : derivedDuration;
    if (durationMinutes <= 0) continue;

    const distanceKm =
      typeof row.distance === 'number' && Number.isFinite(row.distance) && row.distance >= 0
        ? Math.round(row.distance)
        : null;

    const haltsBetween =
      typeof row.totalHaltsBetween === 'number' &&
      Number.isFinite(row.totalHaltsBetween) &&
      row.totalHaltsBetween >= 0
        ? Math.floor(row.totalHaltsBetween)
        : 0;
    const stopsCount = haltsBetween + 2;

    const fromName =
      typeof row.from?.name === 'string' && row.from.name.trim()
        ? row.from.name.trim()
        : originResolved?.name || origUpper;
    const toName =
      typeof row.to?.name === 'string' && row.to.name.trim()
        ? row.to.name.trim()
        : destResolved?.name || destUpper;

    const trainName =
      typeof row.train?.name === 'string' && row.train.name.trim()
        ? row.train.name.trim()
        : `Train ${trainNumber}`;
    const trainType = mapRailRadarTrainType(row.train?.type);

    const runsOnDays = normalizeRailRadarRunDays(row.train?.runDays);
    let operatesOnDate = false;
    let operatingStatusLabel = 'Run days not provided—confirm on IRCTC';
    if (runsOnDays.length > 0) {
      const originRunDate = addDaysIso(travelDate, -(fromDay - 1));
      const originWeekday = getDayOfWeekShort(originRunDate);
      if (!originWeekday) {
        operatesOnDate = false;
        operatingStatusLabel = 'Invalid travel date';
      } else if (runsOnDays.includes(originWeekday)) {
        operatesOnDate = true;
        operatingStatusLabel = `Operates on ${originWeekday} origin departure (${originRunDate})`;
      } else {
        operatesOnDate = false;
        operatingStatusLabel = `Does not run for ${travelDate} (origin runs ${runsOnDays.join(', ')})`;
      }
    }

    const selectedClassAvailability = createUncheckedAvailability('SL', 'GN');

    directTrains.push({
      kind: 'direct',
      id: `railradar-${trainNumber}-${origUpper}-${destUpper}-${travelDate}`,
      trainNumber,
      trainName,
      trainType,
      originStation: { code: origUpper, name: fromName },
      destStation: { code: destUpper, name: toName },
      departureTime: depTime,
      arrivalTime: arrTime,
      departureDate: travelDate,
      arrivalDate,
      arrivalDayOffset,
      durationMinutes,
      distanceKm,
      runsOnDays,
      operatesOnDate,
      operatingStatusLabel,
      stopsCount,
      segmentStops: [
        {
          stationCode: origUpper,
          stationName: fromName,
          arrivalTime: null,
          departureTime: depTime,
          dayOffset: 0,
          distanceKm: 0,
        },
        {
          stationCode: destUpper,
          stationName: toName,
          arrivalTime: arrTime,
          departureTime: null,
          dayOffset: arrivalDayOffset,
          distanceKm,
        },
      ],
      intermediateStopsFetched: false,
      classes: [],
      selectedClassAvailability,
      allAvailability: [],
      sourceName: RAILRADAR_PROVIDER_NAME,
      sourceUrl: RAILRADAR_SITE_URL,
      checkedAt,
    });
  }

  directTrains.sort(
    (a, b) => (parseTimeToMinutes(a.departureTime) ?? 0) - (parseTimeToMinutes(b.departureTime) ?? 0)
  );

  return { originResolved, destResolved, directTrains };
}

function bindUncheckedPlaceholder(
  trains: RailDirectTrainResult[],
  requestedClass: RailClassCode | 'all',
  requestedQuota: RailQuotaCode
): RailDirectTrainResult[] {
  const targetClass: RailClassCode = requestedClass === 'all' ? 'SL' : requestedClass;
  return trains.map((t) => ({
    ...t,
    selectedClassAvailability: createUncheckedAvailability(targetClass, requestedQuota),
  }));
}

export async function fetchRailRadarStations(
  query: string,
  apiKey: string,
  options: RailRadarOptions = {}
): Promise<RailStationsResponse> {
  const cleaned = query.trim();
  if (cleaned.length < 2) {
    return {
      state: 'connected',
      stations: [],
      totalMatched: 0,
      directorySource: RAILRADAR_PROVIDER_NAME,
      message: 'Enter at least 2 characters to search RailRadar stations.',
    };
  }

  const nowMs = options.nowMs ? options.nowMs() : Date.now();
  const cacheKey = cleaned.toLowerCase();
  const cached = getCachedLru(stationCache, cacheKey, nowMs);
  if (cached) {
    return {
      state: 'connected',
      stations: cached,
      totalMatched: cached.length,
      directorySource: RAILRADAR_PROVIDER_NAME,
      message:
        cached.length > 0
          ? `Loaded from ${RAILRADAR_PROVIDER_NAME} (cached).`
          : `No matching stations found on ${RAILRADAR_PROVIDER_NAME}.`,
    };
  }

  if (nowMs < railRadarBackoffUntilMs) {
    const retrySec = Math.max(1, Math.ceil((railRadarBackoffUntilMs - nowMs) / 1000));
    return {
      state: 'error',
      stations: [],
      totalMatched: 0,
      directorySource: RAILRADAR_PROVIDER_NAME,
      message: `RailRadar rate limit or temporary error backoff active. Retry in ${retrySec}s.`,
    };
  }

  const pending = inFlightStations.get(cacheKey);
  if (pending) {
    return pending;
  }

  const fetchImpl = options.fetchImpl || fetch;
  const url = `${RAILRADAR_ORIGIN}/v1/lookup/search/stations?q=${encodeURIComponent(cleaned)}&limit=20`;

  const reqPromise = (async (): Promise<RailStationsResponse> => {
    try {
      const res = await fetchImpl(url, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${apiKey.trim()}`,
        },
        signal: AbortSignal.timeout(8000),
      });

      let payload: unknown = null;
      try {
        payload = await res.json();
      } catch {
        payload = null;
      }

      const { code: errorCode, message: errorMessage } = extractApiError(payload);

      if (!res.ok) {
        recordBackoffFromResponse(res.status, res.headers.get('retry-after'), nowMs);
        return {
          state: 'error',
          stations: [],
          totalMatched: 0,
          directorySource: RAILRADAR_PROVIDER_NAME,
          message: formatRailRadarHttpError(res.status, errorCode, errorMessage, apiKey),
        };
      }

      if (payload && typeof payload === 'object' && (payload as RailRadarEnvelope<unknown>).success === false) {
        const statusHint =
          errorCode === 'STATION_NOT_FOUND'
            ? 404
            : errorCode === 'PLAN_UPGRADE_REQUIRED'
              ? 403
              : 400;
        return {
          state: 'error',
          stations: [],
          totalMatched: 0,
          directorySource: RAILRADAR_PROVIDER_NAME,
          message: formatRailRadarHttpError(statusHint, errorCode, errorMessage, apiKey),
        };
      }

      const stations = mapRailRadarStationsPayload(payload);
      setBoundedCache(stationCache, cacheKey, stations, nowMs + RAILRADAR_STATION_CACHE_TTL_MS);

      return {
        state: 'connected',
        stations,
        totalMatched: stations.length,
        directorySource: RAILRADAR_PROVIDER_NAME,
        message:
          stations.length > 0
            ? `Loaded from ${RAILRADAR_PROVIDER_NAME}.`
            : `No matching stations found on ${RAILRADAR_PROVIDER_NAME}.`,
      };
    } catch (err) {
      return {
        state: 'error',
        stations: [],
        totalMatched: 0,
        directorySource: RAILRADAR_PROVIDER_NAME,
        message: isTimeoutError(err)
          ? 'RailRadar station search timed out. Please try again.'
          : 'Unable to reach RailRadar station search right now.',
      };
    } finally {
      inFlightStations.delete(cacheKey);
    }
  })();

  inFlightStations.set(cacheKey, reqPromise);
  return reqPromise;
}

export async function fetchRailRadarTrains(
  query: RailSearchQuery,
  apiKey: string,
  options: RailRadarOptions = {}
): Promise<RailSearchResponse> {
  const nowMs = options.nowMs ? options.nowMs() : Date.now();
  const originCode = query.originCode.trim().toUpperCase();
  const destCode = query.destCode.trim().toUpperCase();
  const travelDate = query.travelDate.trim();
  const routeLabel = `${originCode || query.originName} → ${destCode || query.destName} (${travelDate})`;

  if (!isValidStationCode(originCode) || !isValidStationCode(destCode) || !isValidIsoDate(travelDate)) {
    return {
      state: 'error',
      query: { ...query, originCode, destCode },
      originResolved: null,
      destResolved: null,
      directTrains: [],
      connections: [],
      fareAvailabilitySupported: false,
      checkedAt: new Date(nowMs).toISOString(),
      coverage: buildRailRadarCoverage([originCode, destCode].filter(Boolean), [routeLabel]),
      sourceName: RAILRADAR_PROVIDER_NAME,
      sourceUrl: RAILRADAR_SITE_URL,
      message: 'Enter valid exact station codes (e.g., TCR, ERS, NDLS) and a valid travel date (YYYY-MM-DD).',
    };
  }

  // Timetable cache is keyed strictly by origin+dest+date (not class/quota) to protect free-plan quota.
  const cacheKey = `${originCode}:${destCode}:${travelDate}`;
  const cached = getCachedLru(timetableCache, cacheKey, nowMs);
  if (cached) {
    const bound = bindUncheckedPlaceholder(cached.directTrains, query.classCode, query.quota);
    return {
      state: 'connected',
      providerKind: 'railradar',
      query: { ...query, originCode, destCode },
      originResolved: cached.originResolved,
      destResolved: cached.destResolved,
      directTrains: bound,
      connections: [],
      fareAvailabilitySupported: false,
      checkedAt: cached.checkedAt,
      coverage: buildRailRadarCoverage(),
      sourceName: RAILRADAR_PROVIDER_NAME,
      sourceUrl: RAILRADAR_SITE_URL,
      message:
        bound.length === 0
          ? `RailRadar returned no direct trains for ${originCode} → ${destCode} on ${travelDate}.`
          : `Found ${bound.length} direct train${bound.length === 1 ? '' : 's'} from RailRadar (timetable only, cached).`,
    };
  }

  const checkedAt = new Date(nowMs).toISOString();
  if (nowMs < railRadarBackoffUntilMs) {
    const retrySec = Math.max(1, Math.ceil((railRadarBackoffUntilMs - nowMs) / 1000));
    const msg = `RailRadar rate limit or temporary error backoff active. Retry in ${retrySec}s or check IRCTC directly.`;
    return {
      state: 'error',
      query: { ...query, originCode, destCode },
      originResolved: null,
      destResolved: null,
      directTrains: [],
      connections: [],
      fareAvailabilitySupported: false,
      checkedAt,
      coverage: {
        isNationwide: false,
        stationDirectoryCount: null,
        directorySource: RAILRADAR_PROVIDER_NAME,
        uncheckedStations: [originCode, destCode],
        uncheckedRoutes: [routeLabel],
        message: msg,
      },
      sourceName: RAILRADAR_PROVIDER_NAME,
      sourceUrl: RAILRADAR_SITE_URL,
      message: msg,
    };
  }

  const pending = inFlightTimetables.get(cacheKey);
  if (pending) {
    const shared = await pending;
    if (shared.state !== 'connected') return shared;
    return {
      ...shared,
      query: { ...query, originCode, destCode },
      directTrains: bindUncheckedPlaceholder(shared.directTrains, query.classCode, query.quota),
    };
  }

  const fetchImpl = options.fetchImpl || fetch;
  const url = `${RAILRADAR_ORIGIN}/v1/trains/between/${encodeURIComponent(originCode)}/${encodeURIComponent(destCode)}?date=${encodeURIComponent(travelDate)}`;

  const reqPromise = (async (): Promise<RailSearchResponse> => {
    try {
      const res = await fetchImpl(url, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${apiKey.trim()}`,
        },
        signal: AbortSignal.timeout(10000),
      });

      let payload: unknown = null;
      try {
        payload = await res.json();
      } catch {
        payload = null;
      }

      const { code: errorCode, message: errorMessage } = extractApiError(payload);

      if (!res.ok) {
        recordBackoffFromResponse(res.status, res.headers.get('retry-after'), nowMs);
        const errMsg = formatRailRadarHttpError(res.status, errorCode, errorMessage, apiKey);
        return {
          state: 'error',
          query: { ...query, originCode, destCode },
          originResolved: null,
          destResolved: null,
          directTrains: [],
          connections: [],
          fareAvailabilitySupported: false,
          checkedAt,
          coverage: {
            isNationwide: false,
            stationDirectoryCount: null,
            directorySource: RAILRADAR_PROVIDER_NAME,
            uncheckedStations: [originCode, destCode],
            uncheckedRoutes: [routeLabel],
            message: errMsg,
          },
          sourceName: RAILRADAR_PROVIDER_NAME,
          sourceUrl: RAILRADAR_SITE_URL,
          message: errMsg,
        };
      }

      if (payload && typeof payload === 'object' && (payload as RailRadarEnvelope<unknown>).success === false) {
        const statusHint =
          errorCode === 'STATION_NOT_FOUND'
            ? 404
            : errorCode === 'PLAN_UPGRADE_REQUIRED'
              ? 403
              : 400;
        const errMsg = formatRailRadarHttpError(statusHint, errorCode, errorMessage, apiKey);
        return {
          state: 'error',
          query: { ...query, originCode, destCode },
          originResolved: null,
          destResolved: null,
          directTrains: [],
          connections: [],
          fareAvailabilitySupported: false,
          checkedAt,
          coverage: {
            isNationwide: false,
            stationDirectoryCount: null,
            directorySource: RAILRADAR_PROVIDER_NAME,
            uncheckedStations: [originCode, destCode],
            uncheckedRoutes: [routeLabel],
            message: errMsg,
          },
          sourceName: RAILRADAR_PROVIDER_NAME,
          sourceUrl: RAILRADAR_SITE_URL,
          message: errMsg,
        };
      }

      const mapped = mapRailRadarBetweenPayload(payload, originCode, destCode, travelDate, checkedAt);
      setBoundedCache(
        timetableCache,
        cacheKey,
        {
          originResolved: mapped.originResolved,
          destResolved: mapped.destResolved,
          directTrains: mapped.directTrains,
          checkedAt,
        },
        nowMs + RAILRADAR_TIMETABLE_CACHE_TTL_MS
      );

      const bound = bindUncheckedPlaceholder(mapped.directTrains, query.classCode, query.quota);
      return {
        state: 'connected',
        providerKind: 'railradar',
        query: { ...query, originCode, destCode },
        originResolved: mapped.originResolved,
        destResolved: mapped.destResolved,
        directTrains: bound,
        connections: [],
        fareAvailabilitySupported: false,
        checkedAt,
        coverage: buildRailRadarCoverage(),
        sourceName: RAILRADAR_PROVIDER_NAME,
        sourceUrl: RAILRADAR_SITE_URL,
        message:
          bound.length === 0
            ? `RailRadar returned no direct trains for ${originCode} → ${destCode} on ${travelDate}.`
            : `Found ${bound.length} direct train${bound.length === 1 ? '' : 's'} from RailRadar (timetable only).`,
      };
    } catch (err) {
      const errMsg = isTimeoutError(err)
        ? 'RailRadar request timed out. No trains were invented—please retry or check IRCTC.'
        : 'Failed to reach RailRadar. No trains were invented—please check on IRCTC.';
      return {
        state: 'error',
        query: { ...query, originCode, destCode },
        originResolved: null,
        destResolved: null,
        directTrains: [],
        connections: [],
        fareAvailabilitySupported: false,
        checkedAt,
        coverage: {
          isNationwide: false,
          stationDirectoryCount: null,
          directorySource: RAILRADAR_PROVIDER_NAME,
          uncheckedStations: [originCode, destCode],
          uncheckedRoutes: [routeLabel],
          message: errMsg,
        },
        sourceName: RAILRADAR_PROVIDER_NAME,
        sourceUrl: RAILRADAR_SITE_URL,
        message: errMsg,
      };
    } finally {
      inFlightTimetables.delete(cacheKey);
    }
  })();

  inFlightTimetables.set(cacheKey, reqPromise);
  return reqPromise;
}
