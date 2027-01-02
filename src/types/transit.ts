/**
 * Dedicated types for keyless Reclaim.city city/state bus transit search.
 * Intentionally decoupled from Indian Railways types (no trainType, quota, class, PNR, fares, or seats).
 */

export type TransitProviderState =
  | 'connected'
  | 'error'
  | 'rate_limited'
  | 'live_not_supported';

export interface TransitSystem {
  id: string;
  name: string;
  city: string | null;
  state: string | null;
  kind: string | null;
  mapUrl: string | null;
  liveBuses: boolean;
  liveArrivals: boolean;
  timetableTools: boolean;
  plannerOnMap: boolean;
  alerts: boolean;
  isNationwide: boolean;
  coverageLabel: string;
  attribution: string;
  attributionLinkLabel: string;
}

export interface TransitStatusResponse {
  state: 'connected' | 'error' | 'rate_limited';
  providerName: 'Reclaim.city';
  isIndependentAggregator: true;
  supportsFares: false;
  supportsSeats: false;
  supportsBooking: false;
  systemsCount: number | null;
  liveSystemsCount: number | null;
  attribution: string;
  docsUrl: string;
  checkedAt: string;
  message: string;
}

export interface TransitSystemsResponse {
  state: 'connected' | 'error' | 'rate_limited';
  providerName: 'Reclaim.city';
  query: string;
  systems: TransitSystem[];
  totalCatalogCount: number;
  liveSystemsCount: number;
  checkedAt: string;
  docsUrl: string;
  message: string;
}

export interface TransitStop {
  name: string;
  kind: 'stop';
  lat: number | null;
  lon: number | null;
  stopIds: string[];
  primaryStopId: string;
  walkMeters: number | null;
  walkMinutes: number | null;
  routes: string[];
  routesCount: number | null;
  tripsPerDay: number | null;
  mapUrl: string | null;
  mapLinkLabel: string;
  warning: string | null;
}

export interface TransitStopsResponse {
  state: 'connected' | 'error' | 'rate_limited';
  providerName: 'Reclaim.city';
  system: string;
  networkName: string | null;
  stops: TransitStop[];
  excludedLandmarksCount: number;
  isNationwide: false;
  attribution: string;
  docsUrl: string;
  fetchedAt: string;
  cached: boolean;
  message: string;
}

export interface TransitLivePrediction {
  id: string;
  at: string;
  route: string;
  towards: string | null;
  routeId: string | null;
  stopId: string | null;
  inMinutes: number | null;
  delayMinutes: number | null;
  bus: string | null;
  plate: string | null;
  ac: boolean | null;
  electric: boolean | null;
  trip: string | null;
  mapUrl: string | null;
  mapLinkLabel: string;
}

export interface TransitTimetableRoute {
  id: string;
  route: string;
  towards: string | null;
  departuresCount: number | null;
  firstDeparture: string;
  lastDeparture: string | null;
  everyMinutes: number | null;
}

export interface TransitDeparturesResponse {
  state: 'connected' | 'error' | 'rate_limited';
  providerName: 'Reclaim.city';
  system: string;
  networkName: string;
  mapUrl: string | null;
  mapLinkLabel: string;
  isNationwide: false;
  attribution: string;
  docsUrl: string;
  stop: {
    requested: string;
    name: string;
    stopIds: string[];
    lat: number | null;
    lon: number | null;
    mapUrl: string | null;
    warnings: string[];
  };
  time: {
    from: string;
    to: string | null;
    timezone: string;
    dayNote: string | null;
    windowMinutes: number;
  };
  live: {
    supported: boolean;
    feedAgeSeconds: number | null;
    isStale: boolean;
    predictions: TransitLivePrediction[];
    note: string | null;
  };
  timetable: {
    routes: TransitTimetableRoute[];
  } | null;
  supportsFares: false;
  supportsSeats: false;
  supportsBooking: false;
  fetchedAt: string;
  cached: boolean;
  message: string;
}

export interface TransitPlanWalkLeg {
  kind: 'walk';
  role: string | null;
  walkMinutes: number | null;
  walkMeters: number | null;
}

export interface TransitPlanBusLeg {
  kind: 'bus';
  bus: string;
  towards: string | null;
  board: string;
  boardStopId: string | null;
  boardAt: string;
  alight: string;
  alightStopId: string | null;
  arriveAt: string;
  stopsCount: number | null;
  everyMinutes: number | null;
  mapUrl: string | null;
  mapLinkLabel: string;
}

export type TransitPlanLeg = TransitPlanWalkLeg | TransitPlanBusLeg;

export interface TransitPlanOption {
  id: string;
  label: string | null;
  leave: string;
  arrive: string;
  totalMinutes: number | null;
  walkMinutes: number | null;
  waitMinutes: number | null;
  rideMinutes: number | null;
  changes: number | null;
  legs: TransitPlanLeg[];
}

export interface TransitPlanEndpoint {
  name: string;
  alsoMatched: string[];
}

export interface TransitPlanResponse {
  state: 'connected' | 'error' | 'rate_limited';
  providerName: 'Reclaim.city';
  system: string;
  networkName: string;
  mapUrl: string | null;
  mapLinkLabel: string;
  isNationwide: false;
  isDateSpecific: false;
  isLiveTracking: false;
  scheduleLabel: string;
  attribution: string;
  docsUrl: string;
  from: TransitPlanEndpoint | null;
  to: TransitPlanEndpoint | null;
  time: {
    leaveAfter: string | null;
    arriveBy: boolean;
    timezone: string;
    dayNote: string | null;
  };
  options: TransitPlanOption[];
  supportsFares: false;
  supportsSeats: false;
  supportsBooking: false;
  fetchedAt: string;
  cached: boolean;
  message: string;
}

export interface TransitLiveBus {
  id: string;
  bus: string | null;
  plate: string | null;
  lat: number;
  lon: number;
  bearing: number | null;
  fixAgeSeconds: number | null;
  isStale: boolean;
  route: string | null;
  routeId: string | null;
  tripId: string | null;
  status: string | null;
  state: string | null;
  ac: boolean | null;
  electric: boolean | null;
  lowFloor: boolean | null;
  mapUrl: string | null;
  mapLinkLabel: string;
}

export interface TransitBusesResponse {
  state: TransitProviderState;
  providerName: 'Reclaim.city';
  system: string;
  networkName: string | null;
  isNationwide: false;
  attribution: string;
  docsUrl: string;
  feedAgeSeconds: number | null;
  staleThresholdSeconds: number;
  isStale: boolean;
  matched: number;
  buses: TransitLiveBus[];
  note: string | null;
  supportsFares: false;
  supportsSeats: false;
  supportsOccupancy: false;
  supportsBooking: false;
  fetchedAt: string;
  cached: boolean;
  message: string;
}
