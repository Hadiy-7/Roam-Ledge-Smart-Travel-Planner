import type {
  RailCoverageReport,
  RailSearchQuery,
  RailSearchResponse,
  RailStation,
  RailStationsResponse,
  RailStatusResponse,
  RailTrainSchedule,
} from '../types/rail.ts';
import {
  findDirectTrainsFromTimetables,
  isValidIsoDate,
  isValidStationCode,
  resolveExactStation,
  searchStationsByQuery,
  validateConnectionItineraries,
} from '../utils/railSearch.ts';

import {
  buildRailRadarStatus,
  fetchRailRadarStations,
  fetchRailRadarTrains,
  isRailRadarOrigin,
  RAILRADAR_ORIGIN,
  RAILRADAR_PROVIDER_NAME,
  type RailRadarOptions,
} from './railRadarAdapter.ts';

export interface RailEnvConfig {
  baseUrl?: string;
  apiKey?: string;
  railRadarApiKey?: string;
  providerKind?: string;
  apiHost?: string;
  providerName?: string;
  stationsPath?: string;
  searchPath?: string;
  supportsFareAvailability?: boolean;
  supportsConnections?: boolean;
}

const PRIVATE_OR_LOOPBACK_HOSTS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^\[::1\]$/,
];

export function validateUpstreamBaseUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    if (PRIVATE_OR_LOOPBACK_HOSTS.some((re) => re.test(parsed.hostname))) {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (host === 'api.reclaim.city' || host === 'reclaim.city' || host.endsWith('.reclaim.city')) {
      return null;
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function safeRelativeApiPath(rawPath: string | undefined, fallback: string): string {
  if (!rawPath) return fallback;
  const trimmed = rawPath.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('..') || trimmed.includes('@')) {
    return fallback;
  }
  return trimmed;
}

export function isRailRadarConfig(config: RailEnvConfig): boolean {
  return (
    config.providerKind?.trim().toLowerCase() === 'railradar' ||
    isRailRadarOrigin(config.baseUrl) ||
    Boolean(config.railRadarApiKey && config.railRadarApiKey.trim())
  );
}

function hasDisallowedRailRadarBase(config: RailEnvConfig): boolean {
  return Boolean(
    isRailRadarConfig(config) &&
      config.baseUrl &&
      config.baseUrl.trim() &&
      !isRailRadarOrigin(config.baseUrl)
  );
}

function resolveRailRadarKey(config: RailEnvConfig): string {
  return (config.apiKey || config.railRadarApiKey || '').trim();
}

export function readRailEnvConfig(env: NodeJS.ProcessEnv = process.env): RailEnvConfig {
  return {
    baseUrl: env.RAIL_PROVIDER_BASE_URL,
    apiKey: env.RAIL_PROVIDER_API_KEY,
    railRadarApiKey: env.RAILRADAR_API_KEY,
    providerKind: env.RAIL_PROVIDER_KIND,
    apiHost: env.RAIL_PROVIDER_API_HOST,
    providerName: env.RAIL_PROVIDER_NAME || 'Authorized Indian Railways Partner',
    stationsPath: env.RAIL_PROVIDER_STATIONS_PATH || '/stations',
    searchPath: env.RAIL_PROVIDER_SEARCH_PATH || '/trains/between',
    supportsFareAvailability: env.RAIL_PROVIDER_SUPPORTS_FARES === 'true',
    supportsConnections: env.RAIL_PROVIDER_SUPPORTS_CONNECTIONS === 'true',
  };
}

export function buildNotConnectedCoverage(uncheckedStations: string[] = [], uncheckedRoutes: string[] = []): RailCoverageReport {
  return {
    isNationwide: false,
    stationDirectoryCount: null,
    directorySource: null,
    uncheckedStations,
    uncheckedRoutes,
    message:
      'Authorized nationwide Indian Railways data provider is not connected. Station directory, timetables, fares, and seat availability cannot be verified here—do not assume nationwide coverage.',
  };
}

export function buildRailStatus(config: RailEnvConfig = readRailEnvConfig()): RailStatusResponse {
  if (isRailRadarConfig(config)) {
    if (hasDisallowedRailRadarBase(config)) {
      return {
        state: 'error',
        providerName: RAILRADAR_PROVIDER_NAME,
        providerKind: 'railradar',
        supportsFareAvailability: false,
        supportsConnections: false,
        coverage: buildNotConnectedCoverage(),
        checkedAt: new Date().toISOString(),
        setupHint: `RailRadar API keys may only be sent to ${RAILRADAR_ORIGIN}. Update RAIL_PROVIDER_BASE_URL to ${RAILRADAR_ORIGIN}.`,
      };
    }
    return buildRailRadarStatus(resolveRailRadarKey(config));
  }

  const safeBase = validateUpstreamBaseUrl(config.baseUrl);
  const configured = Boolean(safeBase && config.apiKey && config.apiKey.trim());
  const checkedAt = new Date().toISOString();

  if (!configured) {
    return {
      state: 'not_connected',
      providerName: null,
      supportsFareAvailability: false,
      supportsConnections: false,
      coverage: buildNotConnectedCoverage(),
      checkedAt,
      setupHint:
        'Configure RAIL_PROVIDER_BASE_URL (https), RAIL_PROVIDER_API_KEY, and optional RAIL_PROVIDER_API_HOST in server secrets to enable live nationwide station and train lookups.',
    };
  }

  return {
    state: 'connected',
    providerName: config.providerName || 'Authorized Indian Railways Partner',
    supportsFareAvailability: Boolean(config.supportsFareAvailability),
    supportsConnections: Boolean(config.supportsConnections),
    coverage: {
      isNationwide: true,
      stationDirectoryCount: null,
      directorySource: config.providerName || 'Authorized Indian Railways Partner',
      uncheckedStations: [],
      uncheckedRoutes: [],
      message: `Connected to ${config.providerName}. Actual station and route coverage depends on your authorized provider feed.`,
    },
    checkedAt,
    setupHint: '',
  };
}

function buildAuthHeaders(config: RailEnvConfig): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (config.apiKey) {
    if (config.apiHost) {
      headers['x-rapidapi-key'] = config.apiKey;
      headers['x-rapidapi-host'] = config.apiHost;
    } else {
      headers.Authorization = `Bearer ${config.apiKey}`;
    }
  }
  return headers;
}

export async function fetchAuthorizedStations(
  query: string,
  config: RailEnvConfig = readRailEnvConfig(),
  options: RailRadarOptions = {}
): Promise<RailStationsResponse> {
  if (isRailRadarConfig(config)) {
    if (hasDisallowedRailRadarBase(config)) {
      return {
        state: 'error',
        stations: [],
        totalMatched: 0,
        directorySource: RAILRADAR_PROVIDER_NAME,
        message: `RailRadar API key can only be sent to ${RAILRADAR_ORIGIN}. Check RAIL_PROVIDER_BASE_URL.`,
      };
    }
    const rrKey = resolveRailRadarKey(config);
    if (!rrKey) {
      return {
        state: 'not_connected',
        stations: [],
        totalMatched: 0,
        directorySource: null,
        message:
          'Station directory not connected right now. No station will be silently substituted.',
      };
    }
    return fetchRailRadarStations(query, rrKey, options);
  }

  const safeBase = validateUpstreamBaseUrl(config.baseUrl);
  if (!safeBase || !config.apiKey) {
    return {
      state: 'not_connected',
      stations: [],
      totalMatched: 0,
      directorySource: null,
      message:
        'Station directory not connected right now. No station will be silently substituted.',
    };
  }

  const safePath = safeRelativeApiPath(config.stationsPath, '/stations');
  const url = `${safeBase}${safePath}?q=${encodeURIComponent(query.trim())}`;

  try {
    const res = await fetch(url, {
      headers: buildAuthHeaders(config),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      return {
        state: 'error',
        stations: [],
        totalMatched: 0,
        directorySource: config.providerName || null,
        message: `Authorized station directory returned HTTP ${res.status}.`,
      };
    }
    const payload = (await res.json()) as { stations?: RailStation[] };
    const list = Array.isArray(payload.stations) ? payload.stations : [];
    const matched = searchStationsByQuery(list, query, 20);
    return {
      state: 'connected',
      stations: matched,
      totalMatched: matched.length,
      directorySource: config.providerName || 'Authorized Indian Railways Partner',
      message: matched.length > 0 ? `Loaded from ${config.providerName}.` : 'No exact station match found.',
    };
  } catch {
    return {
      state: 'error',
      stations: [],
      totalMatched: 0,
      directorySource: config.providerName || null,
      message: 'Unable to reach the configured station directory right now.',
    };
  }
}

export async function fetchAuthorizedTrains(
  query: RailSearchQuery,
  config: RailEnvConfig = readRailEnvConfig(),
  options: RailRadarOptions = {}
): Promise<RailSearchResponse> {
  const checkedAt = new Date().toISOString();

  const originCode = query.originCode.trim().toUpperCase();
  const destCode = query.destCode.trim().toUpperCase();
  const routeLabel = `${originCode || query.originName} → ${destCode || query.destName} (${query.travelDate})`;

  if (isRailRadarConfig(config)) {
    if (hasDisallowedRailRadarBase(config)) {
      return {
        state: 'error',
        query: { ...query, originCode, destCode },
        originResolved: null,
        destResolved: null,
        directTrains: [],
        connections: [],
        fareAvailabilitySupported: false,
        checkedAt,
        coverage: buildNotConnectedCoverage([originCode, destCode].filter(Boolean), [routeLabel]),
        sourceName: RAILRADAR_PROVIDER_NAME,
        sourceUrl: null,
        message: `RailRadar API key can only be sent to ${RAILRADAR_ORIGIN}. Check RAIL_PROVIDER_BASE_URL.`,
      };
    }
    const rrKey = resolveRailRadarKey(config);
    if (!rrKey) {
      return {
        state: 'not_connected',
        query: { ...query, originCode, destCode },
        originResolved: null,
        destResolved: null,
        directTrains: [],
        connections: [],
        fareAvailabilitySupported: false,
        checkedAt,
        coverage: buildNotConnectedCoverage([originCode, destCode].filter(Boolean), [routeLabel]),
        sourceName: null,
        sourceUrl: null,
        message:
          'Live availability not connected—no trains, fares, or seat counts are fabricated. Configure an authorized Indian Railways data provider on the server or search directly on IRCTC.',
      };
    }
    return fetchRailRadarTrains(query, rrKey, options);
  }

  if (!isValidStationCode(originCode) || !isValidStationCode(destCode) || !isValidIsoDate(query.travelDate)) {
    return {
      state: 'error',
      query,
      originResolved: null,
      destResolved: null,
      directTrains: [],
      connections: [],
      fareAvailabilitySupported: false,
      checkedAt,
      coverage: buildNotConnectedCoverage(
        [originCode, destCode].filter(Boolean),
        [routeLabel]
      ),
      sourceName: null,
      sourceUrl: null,
      message: 'Enter valid exact station codes (e.g., TCR, ERS, NDLS) and a valid travel date.',
    };
  }

  const safeBase = validateUpstreamBaseUrl(config.baseUrl);
  if (!safeBase || !config.apiKey) {
    return {
      state: 'not_connected',
      query: { ...query, originCode, destCode },
      originResolved: null,
      destResolved: null,
      directTrains: [],
      connections: [],
      fareAvailabilitySupported: false,
      checkedAt,
      coverage: buildNotConnectedCoverage([originCode, destCode], [routeLabel]),
      sourceName: null,
      sourceUrl: null,
      message:
        'Live availability not connected—no trains, fares, or seat counts are fabricated. Configure an authorized Indian Railways data provider on the server or search directly on IRCTC.',
    };
  }

  const safePath = safeRelativeApiPath(config.searchPath, '/trains/between');
  const params = new URLSearchParams({
    from: originCode,
    to: destCode,
    date: query.travelDate,
    passengers: String(Math.max(1, Math.min(6, query.passengers))),
    class: query.classCode,
    quota: query.quota,
  });

  try {
    const res = await fetch(`${safeBase}${safePath}?${params.toString()}`, {
      headers: buildAuthHeaders(config),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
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
          directorySource: config.providerName || null,
          uncheckedStations: [originCode, destCode],
          uncheckedRoutes: [routeLabel],
          message: `Authorized rail provider returned HTTP ${res.status} for ${routeLabel}.`,
        },
        sourceName: config.providerName || null,
        sourceUrl: safeBase,
        message: `Provider unavailable (HTTP ${res.status}). Check this route directly on IRCTC.`,
      };
    }

    const payload = (await res.json()) as {
      stations?: RailStation[];
      trains?: RailTrainSchedule[];
      connections?: RailSearchResponse['connections'];
      sourceUrl?: string;
      uncheckedStations?: string[];
    };

    const directory = Array.isArray(payload.stations) ? payload.stations : [];
    const originResolved = resolveExactStation(directory, originCode);
    const destResolved = resolveExactStation(directory, destCode);
    const schedules = Array.isArray(payload.trains) ? payload.trains : [];

    const directTrains = findDirectTrainsFromTimetables(
      schedules,
      originCode,
      destCode,
      query.travelDate,
      query.classCode,
      query.quota
    );
    const connections = config.supportsConnections
      ? validateConnectionItineraries(payload.connections || [], originCode, destCode)
      : [];

    const uncheckedStations = Array.isArray(payload.uncheckedStations)
      ? payload.uncheckedStations
      : [];

    return {
      state: 'connected',
      query: { ...query, originCode, destCode },
      originResolved,
      destResolved,
      directTrains,
      connections,
      fareAvailabilitySupported: Boolean(config.supportsFareAvailability),
      checkedAt,
      coverage: {
        isNationwide: uncheckedStations.length === 0,
        stationDirectoryCount: directory.length || null,
        directorySource: config.providerName || 'Authorized Indian Railways Partner',
        uncheckedStations,
        uncheckedRoutes: uncheckedStations.length > 0 ? [routeLabel] : [],
        message:
          uncheckedStations.length > 0
            ? `Partial coverage: could not verify ${uncheckedStations.join(', ')}.`
            : `Fetched from ${config.providerName} for ${routeLabel}.`,
      },
      sourceName: config.providerName || 'Authorized Indian Railways Partner',
      sourceUrl: payload.sourceUrl || safeBase,
      message:
        directTrains.length === 0
          ? 'No direct trains found for the selected stations and date.'
          : `Found ${directTrains.length} verified direct train${directTrains.length === 1 ? '' : 's'}.`,
    };
  } catch {
    return {
      state: 'error',
      query: { ...query, originCode, destCode },
      originResolved: null,
      destResolved: null,
      directTrains: [],
      connections: [],
      fareAvailabilitySupported: false,
      checkedAt,
      coverage: buildNotConnectedCoverage([originCode, destCode], [routeLabel]),
      sourceName: config.providerName || null,
      sourceUrl: safeBase,
      message: 'Failed to reach the authorized Indian Railways provider. Check on IRCTC.',
    };
  }
}
