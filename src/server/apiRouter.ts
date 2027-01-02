import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  buildRailStatus,
  fetchAuthorizedStations,
  fetchAuthorizedTrains,
  readRailEnvConfig,
} from './railAdapter.ts';
import {
  parseStrictLatLng,
  readMapsServerKey,
  reverseGeocodeServer,
} from './geoAdapter.ts';
import {
  fetchTransitBuses,
  fetchTransitDepartures,
  fetchTransitPlan,
  fetchTransitStops,
  getTransitStatus,
  parseStrictHHMM,
  searchTransitSystems,
} from './reclaimCityAdapter.ts';
import { isValidIsoDate, isValidStationCode } from '../utils/railSearch.ts';
import { extractClientKey, InMemoryRateLimiter } from './rateLimit.ts';
import type { RailClassCode, RailQuotaCode } from '../types/rail.ts';

export const ALLOWED_CLASSES = new Set<string>([
  'all',
  '1A',
  '2A',
  '3A',
  '3E',
  'SL',
  'CC',
  'EC',
  '2S',
  'FC',
  'GN',
]);

export const ALLOWED_QUOTAS = new Set<string>(['GN', 'TQ', 'LD', 'SS', 'PT', 'HP']);

const STATION_QUERY_MAX_LEN = 80;
const NAME_MAX_LEN = 80;

// Best-effort, per-instance in-memory rate limits.
export const geoRateLimiter = new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 12, maxKeys: 1000 });
export const railStationsRateLimiter = new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 40, maxKeys: 1000 });
export const railSearchRateLimiter = new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 20, maxKeys: 1000 });
export const transitReadRateLimiter = new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 40, maxKeys: 1000 });
export const transitLiveRateLimiter = new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 20, maxKeys: 1000 });

export interface ApiLimiters {
  geo?: InMemoryRateLimiter;
  stations?: InMemoryRateLimiter;
  search?: InMemoryRateLimiter;
  transitRead?: InMemoryRateLimiter;
  transitLive?: InMemoryRateLimiter;
}

export interface ApiRequestInput {
  method: string;
  url: string;
  clientKey?: string;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  nowMs?: () => number;
  limiters?: ApiLimiters;
}

export interface ApiResponseOutput {
  status: number;
  headers: Record<string, string>;
  body: unknown;
}

function jsonResponse(
  status: number,
  body: unknown,
  extraHeaders: Record<string, string> = {}
): ApiResponseOutput {
  return {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
    body,
  };
}

function rateLimitResponse(retryAfterSeconds: number, message: string): ApiResponseOutput {
  return jsonResponse(
    429,
    {
      state: 'rate_limited',
      error: 'Too many requests',
      message,
      retryAfterSeconds,
    },
    { 'Retry-After': String(retryAfterSeconds) }
  );
}

function parseOptionalIntParam(
  raw: string | null
): { ok: true; value: number | undefined } | { ok: false; message: string } {
  if (raw === null || raw.trim() === '') return { ok: true, value: undefined };
  if (!/^-?\d+$/.test(raw.trim())) {
    return { ok: false, message: 'Numeric query parameter must be an integer.' };
  }
  const num = Number(raw.trim());
  if (!Number.isFinite(num)) {
    return { ok: false, message: 'Invalid numeric query parameter.' };
  }
  return { ok: true, value: num };
}

function parseOptionalCoordsPair(
  rawLat: string | null,
  rawLon: string | null
):
  | { ok: true; hasCoords: false; lat: undefined; lon: undefined }
  | { ok: true; hasCoords: true; lat: number; lon: number }
  | { ok: false; message: string } {
  const hasLat = rawLat !== null && rawLat.trim() !== '';
  const hasLon = rawLon !== null && rawLon.trim() !== '';
  if (!hasLat && !hasLon) {
    return { ok: true, hasCoords: false, lat: undefined, lon: undefined };
  }
  const parsed = parseStrictLatLng(rawLat, rawLon);
  if (!parsed.ok) {
    return { ok: false, message: parsed.message };
  }
  return { ok: true, hasCoords: true, lat: parsed.lat, lon: parsed.lng };
}

function transitStatusCode(state: string, explicit?: number): number {
  if (explicit) return explicit;
  if (state === 'rate_limited') return 429;
  if (state === 'error') return 502;
  return 200;
}

/**
 * Shared framework-agnostic handler for all `/api/*` routes.
 * Used identically by Express (`server.ts`) and Vite dev middleware (`vite.config.ts`).
 *
 * Route separation:
 * - `/api/rail/*`    — Indian Railways exclusively (RailRadar or generic authorized partner).
 * - `/api/transit/*` — Keyless Reclaim.city city/state bus transit feeds.
 * - `/api/geo/*`     — Server-only Google reverse geocoding.
 */
export async function handleApiRequest(input: ApiRequestInput): Promise<ApiResponseOutput> {
  const env = input.env ?? process.env;
  const nowMs = input.nowMs ? input.nowMs() : Date.now();
  const clientKey = input.clientKey || 'unknown';
  const method = (input.method || 'GET').toUpperCase();

  let urlObj: URL;
  try {
    urlObj = new URL(input.url, 'http://localhost');
  } catch {
    return jsonResponse(400, { error: 'Invalid request URL' });
  }

  const pathname = urlObj.pathname;

  if (method !== 'GET') {
    return jsonResponse(405, { error: 'Method not allowed' }, { Allow: 'GET' });
  }

  try {
    // --- Geocoding ---
    if (pathname === '/api/geo/reverse') {
      const limiter = input.limiters?.geo ?? geoRateLimiter;
      const rl = limiter.check(clientKey, nowMs);
      if (!rl.allowed) {
        return rateLimitResponse(
          rl.retryAfterSeconds,
          'Too many location lookups. Please wait a moment and try again.'
        );
      }

      const parsedCoords = parseStrictLatLng(
        urlObj.searchParams.get('lat'),
        urlObj.searchParams.get('lng')
      );
      if (!parsedCoords.ok) {
        return jsonResponse(400, {
          state: 'error',
          error: 'Invalid coordinates',
          label: null,
          formattedAddress: null,
          locality: null,
          adminArea: null,
          placeId: null,
          lat: null,
          lng: null,
          message: parsedCoords.message,
        });
      }

      const data = await reverseGeocodeServer(
        parsedCoords.lat,
        parsedCoords.lng,
        readMapsServerKey(env),
        { fetchImpl: input.fetchImpl, nowMs: input.nowMs }
      );

      const status =
        data.state === 'not_configured'
          ? 503
          : data.state === 'quota_exceeded'
            ? 429
            : data.state === 'error'
              ? 502
              : 200;

      return jsonResponse(status, data);
    }

    // --- Indian Railways (RailRadar / authorized rail partner exclusively) ---
    if (pathname === '/api/rail/status') {
      const railConfig = readRailEnvConfig(env);
      return jsonResponse(200, buildRailStatus(railConfig));
    }

    if (pathname === '/api/rail/stations') {
      const limiter = input.limiters?.stations ?? railStationsRateLimiter;
      const rl = limiter.check(clientKey, nowMs);
      if (!rl.allowed) {
        return rateLimitResponse(
          rl.retryAfterSeconds,
          'Too many station lookups. Please wait a moment and try again.'
        );
      }

      const rawQ = urlObj.searchParams.get('q') ?? '';
      if (rawQ.length > STATION_QUERY_MAX_LEN) {
        return jsonResponse(400, {
          state: 'error',
          error: 'Query too long',
          stations: [],
          totalMatched: 0,
          directorySource: null,
          message: `Search query must be ${STATION_QUERY_MAX_LEN} characters or fewer.`,
        });
      }

      const railConfig = readRailEnvConfig(env);
      const data = await fetchAuthorizedStations(rawQ.trim(), railConfig, {
        fetchImpl: input.fetchImpl,
        nowMs: input.nowMs,
      });

      const status = data.state === 'not_connected' ? 503 : data.state === 'error' ? 502 : 200;
      return jsonResponse(status, data);
    }

    if (pathname === '/api/rail/search') {
      const limiter = input.limiters?.search ?? railSearchRateLimiter;
      const rl = limiter.check(clientKey, nowMs);
      if (!rl.allowed) {
        return rateLimitResponse(
          rl.retryAfterSeconds,
          'Too many train searches. Please wait a moment and try again.'
        );
      }

      const railConfig = readRailEnvConfig(env);
      const rawOrigin = urlObj.searchParams.get('origin')?.trim()
        ? urlObj.searchParams.get('origin') || ''
        : urlObj.searchParams.get('from') || '';
      const rawDest = urlObj.searchParams.get('dest')?.trim()
        ? urlObj.searchParams.get('dest') || ''
        : urlObj.searchParams.get('to') || '';

      const origUpper = rawOrigin.trim().slice(0, NAME_MAX_LEN).toUpperCase();
      const destUpper = rawDest.trim().slice(0, NAME_MAX_LEN).toUpperCase();
      const originName = (urlObj.searchParams.get('originName') || origUpper)
        .trim()
        .slice(0, NAME_MAX_LEN);
      const destName = (urlObj.searchParams.get('destName') || destUpper)
        .trim()
        .slice(0, NAME_MAX_LEN);
      const travelDate = (urlObj.searchParams.get('date') || '').trim();

      const rawPassengers = urlObj.searchParams.get('passengers');
      let passengers = 1;
      if (rawPassengers !== null && rawPassengers.trim() !== '') {
        if (!/^\d+$/.test(rawPassengers.trim())) {
          return jsonResponse(400, {
            state: 'error',
            error: 'Invalid passengers',
            message: 'Passengers must be an integer between 1 and 6.',
          });
        }
        const parsedPax = Number(rawPassengers.trim());
        if (!Number.isInteger(parsedPax) || parsedPax < 1 || parsedPax > 6) {
          return jsonResponse(400, {
            state: 'error',
            error: 'Invalid passengers',
            message: 'Passengers must be an integer between 1 and 6.',
          });
        }
        passengers = parsedPax;
      }

      const rawClass = (urlObj.searchParams.get('class') || 'all').trim();
      if (!ALLOWED_CLASSES.has(rawClass)) {
        return jsonResponse(400, {
          state: 'error',
          error: 'Invalid class',
          message: 'Unsupported travel class code.',
        });
      }

      const rawQuota = (urlObj.searchParams.get('quota') || 'GN').trim();
      if (!ALLOWED_QUOTAS.has(rawQuota)) {
        return jsonResponse(400, {
          state: 'error',
          error: 'Invalid quota',
          message: 'Unsupported rail quota code.',
        });
      }

      if (!isValidStationCode(origUpper) || !isValidStationCode(destUpper)) {
        return jsonResponse(400, {
          state: 'error',
          error: 'Invalid station code',
          originResolved: null,
          destResolved: null,
          directTrains: [],
          connections: [],
          fareAvailabilitySupported: false,
          checkedAt: new Date(nowMs).toISOString(),
          message: 'Enter valid exact station codes (e.g., TCR, ERS, NDLS).',
        });
      }
      if (origUpper === destUpper) {
        return jsonResponse(400, {
          state: 'error',
          error: 'Identical stations',
          originResolved: null,
          destResolved: null,
          directTrains: [],
          connections: [],
          fareAvailabilitySupported: false,
          checkedAt: new Date(nowMs).toISOString(),
          message: 'Origin and destination station codes must be different.',
        });
      }
      if (!isValidIsoDate(travelDate)) {
        return jsonResponse(400, {
          state: 'error',
          error: 'Invalid travel date',
          originResolved: null,
          destResolved: null,
          directTrains: [],
          connections: [],
          fareAvailabilitySupported: false,
          checkedAt: new Date(nowMs).toISOString(),
          message: 'Enter a valid travel date in YYYY-MM-DD format.',
        });
      }

      const data = await fetchAuthorizedTrains(
        {
          originCode: origUpper,
          originName,
          destCode: destUpper,
          destName,
          travelDate,
          passengers,
          classCode: rawClass as RailClassCode | 'all',
          quota: rawQuota as RailQuotaCode,
        },
        railConfig,
        { fetchImpl: input.fetchImpl, nowMs: input.nowMs }
      );

      const status =
        data.state === 'not_connected'
          ? 503
          : data.state === 'error'
            ? data.message.toLowerCase().includes('rate limit')
              ? 429
              : 502
            : 200;

      return jsonResponse(status, data);
    }

    // --- Reclaim.city Bus / Transit (keyless, separate from /api/rail/*) ---
    const transitOpts = { fetchImpl: input.fetchImpl, nowMs: input.nowMs };

    if (pathname === '/api/transit/status') {
      const limiter = input.limiters?.transitRead ?? transitReadRateLimiter;
      const rl = limiter.check(clientKey, nowMs);
      if (!rl.allowed) {
        return rateLimitResponse(
          rl.retryAfterSeconds,
          'Too many transit requests. Please wait a moment and try again.'
        );
      }
      const data = await getTransitStatus(transitOpts);
      return jsonResponse(transitStatusCode(data.state), data);
    }

    if (pathname === '/api/transit/systems') {
      const limiter = input.limiters?.transitRead ?? transitReadRateLimiter;
      const rl = limiter.check(clientKey, nowMs);
      if (!rl.allowed) {
        return rateLimitResponse(
          rl.retryAfterSeconds,
          'Too many transit catalog lookups. Please wait a moment and try again.'
        );
      }
      const rawQ = urlObj.searchParams.get('q') ?? '';
      if (rawQ.length > STATION_QUERY_MAX_LEN) {
        return jsonResponse(400, {
          state: 'error',
          error: 'Query too long',
          message: `Search query must be ${STATION_QUERY_MAX_LEN} characters or fewer.`,
        });
      }
      const data = await searchTransitSystems(rawQ, transitOpts);
      return jsonResponse(transitStatusCode(data.state), data);
    }

    if (pathname === '/api/transit/stops') {
      const limiter = input.limiters?.transitRead ?? transitReadRateLimiter;
      const rl = limiter.check(clientKey, nowMs);
      if (!rl.allowed) {
        return rateLimitResponse(
          rl.retryAfterSeconds,
          'Too many stop lookups. Please wait a moment and try again.'
        );
      }

      const system = (urlObj.searchParams.get('system') || '').trim();
      const rawQ = urlObj.searchParams.get('q') ?? '';
      if (rawQ.length > STATION_QUERY_MAX_LEN) {
        return jsonResponse(400, {
          state: 'error',
          error: 'Query too long',
          message: `Stop query must be ${STATION_QUERY_MAX_LEN} characters or fewer.`,
        });
      }

      const coords = parseOptionalCoordsPair(
        urlObj.searchParams.get('lat'),
        urlObj.searchParams.get('lon') ?? urlObj.searchParams.get('lng')
      );
      if (!coords.ok) {
        return jsonResponse(400, { state: 'error', error: 'Invalid coordinates', message: coords.message });
      }
      const limitParsed = parseOptionalIntParam(urlObj.searchParams.get('limit'));
      if (!limitParsed.ok) {
        return jsonResponse(400, { state: 'error', error: 'Invalid limit', message: limitParsed.message });
      }

      if (!coords.hasCoords && rawQ.trim().length < 2) {
        return jsonResponse(400, {
          state: 'error',
          error: 'Invalid query',
          message: 'Enter at least 2 characters for stop search, or provide valid lat/lon coordinates.',
        });
      }

      const data = await fetchTransitStops(
        {
          system,
          q: rawQ,
          lat: coords.hasCoords ? coords.lat : undefined,
          lon: coords.hasCoords ? coords.lon : undefined,
          limit: limitParsed.value,
        },
        transitOpts
      );
      const { httpStatus, ...payload } = data;
      return jsonResponse(transitStatusCode(payload.state, httpStatus), payload);
    }

    if (pathname === '/api/transit/departures') {
      const limiter = input.limiters?.transitLive ?? transitLiveRateLimiter;
      const rl = limiter.check(clientKey, nowMs);
      if (!rl.allowed) {
        return rateLimitResponse(
          rl.retryAfterSeconds,
          'Too many departure lookups. Please wait a moment and try again.'
        );
      }

      const system = (urlObj.searchParams.get('system') || '').trim();
      const stop = (urlObj.searchParams.get('stop') || '').trim();
      if (!stop) {
        return jsonResponse(400, {
          state: 'error',
          error: 'Missing stop',
          message: 'Select or enter a stop ID or name.',
        });
      }
      if (stop.length > NAME_MAX_LEN) {
        return jsonResponse(400, {
          state: 'error',
          error: 'Stop too long',
          message: `Stop query must be ${NAME_MAX_LEN} characters or fewer.`,
        });
      }

      const rawTime = urlObj.searchParams.get('time');
      let time: string | undefined;
      if (rawTime !== null && rawTime.trim() !== '') {
        const parsedTime = parseStrictHHMM(rawTime);
        if (!parsedTime) {
          return jsonResponse(400, {
            state: 'error',
            error: 'Invalid time',
            message: 'Time must be in HH:MM (24-hour IST) format.',
          });
        }
        time = parsedTime;
      }

      const windowParsed = parseOptionalIntParam(urlObj.searchParams.get('window'));
      if (!windowParsed.ok) {
        return jsonResponse(400, { state: 'error', error: 'Invalid window', message: windowParsed.message });
      }
      const limitParsed = parseOptionalIntParam(urlObj.searchParams.get('limit'));
      if (!limitParsed.ok) {
        return jsonResponse(400, { state: 'error', error: 'Invalid limit', message: limitParsed.message });
      }

      const data = await fetchTransitDepartures(
        {
          system,
          stop,
          time,
          windowMinutes: windowParsed.value,
          route: urlObj.searchParams.get('route') || undefined,
          to: urlObj.searchParams.get('to') || undefined,
          limit: limitParsed.value,
        },
        transitOpts
      );
      const { httpStatus, ...payload } = data;
      return jsonResponse(transitStatusCode(payload.state, httpStatus), payload);
    }

    if (pathname === '/api/transit/plan') {
      const limiter = input.limiters?.transitLive ?? transitLiveRateLimiter;
      const rl = limiter.check(clientKey, nowMs);
      if (!rl.allowed) {
        return rateLimitResponse(
          rl.retryAfterSeconds,
          'Too many journey plan lookups. Please wait a moment and try again.'
        );
      }

      const system = (urlObj.searchParams.get('system') || '').trim();
      const from = (urlObj.searchParams.get('from') || '').trim();
      const to = (urlObj.searchParams.get('to') || '').trim();
      if (!from || !to) {
        return jsonResponse(400, {
          state: 'error',
          error: 'Missing endpoints',
          message: 'Enter both origin and destination stops.',
        });
      }
      if (from.length > NAME_MAX_LEN || to.length > NAME_MAX_LEN) {
        return jsonResponse(400, {
          state: 'error',
          error: 'Endpoint too long',
          message: `Origin and destination must be ${NAME_MAX_LEN} characters or fewer.`,
        });
      }

      const rawTime = urlObj.searchParams.get('time');
      let time: string | undefined;
      if (rawTime !== null && rawTime.trim() !== '') {
        const parsedTime = parseStrictHHMM(rawTime);
        if (!parsedTime) {
          return jsonResponse(400, {
            state: 'error',
            error: 'Invalid time',
            message: 'Time must be in HH:MM (24-hour IST) format.',
          });
        }
        time = parsedTime;
      }

      const rawArriveBy = (urlObj.searchParams.get('arriveBy') || '').trim().toLowerCase();
      const arriveBy = rawArriveBy === 'true' || rawArriveBy === '1';

      const maxParsed = parseOptionalIntParam(urlObj.searchParams.get('max'));
      if (!maxParsed.ok) {
        return jsonResponse(400, { state: 'error', error: 'Invalid max', message: maxParsed.message });
      }

      const data = await fetchTransitPlan(
        { system, from, to, time, arriveBy, max: maxParsed.value },
        transitOpts
      );
      const { httpStatus, ...payload } = data;
      return jsonResponse(transitStatusCode(payload.state, httpStatus), payload);
    }

    if (pathname === '/api/transit/buses') {
      const limiter = input.limiters?.transitLive ?? transitLiveRateLimiter;
      const rl = limiter.check(clientKey, nowMs);
      if (!rl.allowed) {
        return rateLimitResponse(
          rl.retryAfterSeconds,
          'Too many live bus requests. Please wait a moment and try again.'
        );
      }

      const system = (urlObj.searchParams.get('system') || '').trim();
      const coords = parseOptionalCoordsPair(
        urlObj.searchParams.get('lat'),
        urlObj.searchParams.get('lon') ?? urlObj.searchParams.get('lng')
      );
      if (!coords.ok) {
        return jsonResponse(400, { state: 'error', error: 'Invalid coordinates', message: coords.message });
      }
      const radiusParsed = parseOptionalIntParam(urlObj.searchParams.get('radiusM'));
      if (!radiusParsed.ok) {
        return jsonResponse(400, { state: 'error', error: 'Invalid radiusM', message: radiusParsed.message });
      }
      const limitParsed = parseOptionalIntParam(urlObj.searchParams.get('limit'));
      if (!limitParsed.ok) {
        return jsonResponse(400, { state: 'error', error: 'Invalid limit', message: limitParsed.message });
      }

      const data = await fetchTransitBuses(
        {
          system,
          route: urlObj.searchParams.get('route') || undefined,
          bus: urlObj.searchParams.get('bus') || undefined,
          lat: coords.hasCoords ? coords.lat : undefined,
          lon: coords.hasCoords ? coords.lon : undefined,
          radiusM: radiusParsed.value,
          limit: limitParsed.value,
        },
        transitOpts
      );
      const { httpStatus, ...payload } = data;
      return jsonResponse(transitStatusCode(payload.state, httpStatus), payload);
    }

    return jsonResponse(404, {
      error: 'Not found',
      message: 'API endpoint not found.',
    });
  } catch {
    return jsonResponse(500, {
      error: 'Internal server error',
      message: 'An unexpected error occurred while processing the request.',
    });
  }
}

export async function dispatchApiNodeRequest(
  req: IncomingMessage & { originalUrl?: string },
  res: ServerResponse,
  env: NodeJS.ProcessEnv = process.env
): Promise<void> {
  const clientKey = extractClientKey({
    forwardedFor: req.headers['x-forwarded-for'],
    remoteAddress: req.socket?.remoteAddress,
  });

  const out = await handleApiRequest({
    method: req.method || 'GET',
    url: req.originalUrl || req.url || '/',
    clientKey,
    env,
  });

  res.statusCode = out.status;
  for (const [k, v] of Object.entries(out.headers)) {
    res.setHeader(k, v);
  }
  res.end(JSON.stringify(out.body));
}

export function isStaticMissingFileRequest(urlPath: string): boolean {
  const pathname = urlPath.split('?')[0] || '/';
  if (pathname === '/robots.txt' || pathname === '/sitemap.xml') {
    return true;
  }
  return /\.[a-zA-Z0-9]{1,8}$/.test(pathname);
}
