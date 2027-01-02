import type { AvailabilityStatus } from './travel.ts';

export type RailClassCode = '1A' | '2A' | '3A' | '3E' | 'SL' | 'CC' | 'EC' | '2S' | 'FC' | 'GN';

export type RailQuotaCode = 'GN' | 'TQ' | 'LD' | 'SS' | 'PT' | 'HP';

export type RailTrainType =
  | 'Vande Bharat'
  | 'Rajdhani'
  | 'Shatabdi'
  | 'Duronto'
  | 'Superfast'
  | 'Mail / Express'
  | 'Intercity'
  | 'Jan Shatabdi'
  | 'Garib Rath'
  | 'Passenger / MEMU'
  | 'Other';

export type DayOfWeekShort = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export interface RailStation {
  code: string;
  name: string;
  state?: string;
  zone?: string;
}

export interface RailTimetableStop {
  stationCode: string;
  stationName: string;
  arrivalTime: string | null; // "HH:MM" 24h or null at origin
  departureTime: string | null; // "HH:MM" 24h or null at terminus
  dayOffset: number; // 0 = departure day, 1 = next day, etc.
  distanceKm?: number | null;
  haltMinutes?: number | null;
  platform?: string | null;
}

export interface RailFareAvailability {
  classCode: RailClassCode;
  quota: RailQuotaCode;
  status: AvailabilityStatus;
  availabilityLabel: string; // e.g., "Not checked" or provider-supplied string
  fareTotal: number | null; // total for selected passengers when supplied
  taxesAndFees: number | null;
  checkedAt: string | null;
  expiresAt: string | null;
  sourceUrl?: string | null;
}

export interface RailTrainSchedule {
  trainNumber: string;
  trainName: string;
  trainType: RailTrainType;
  runsOnDays: DayOfWeekShort[];
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  cancelledDates?: string[];
  classes: RailClassCode[];
  stops: RailTimetableStop[];
  fareAvailability?: RailFareAvailability[];
  sourceName: string;
  sourceUrl: string;
  checkedAt: string;
}

export interface RailDirectTrainResult {
  kind: 'direct';
  id: string;
  trainNumber: string;
  trainName: string;
  trainType: RailTrainType;
  originStation: RailStation;
  destStation: RailStation;
  departureTime: string;
  arrivalTime: string;
  departureDate: string;
  arrivalDate: string;
  arrivalDayOffset: number;
  durationMinutes: number;
  distanceKm: number | null;
  runsOnDays: DayOfWeekShort[];
  operatesOnDate: boolean;
  operatingStatusLabel: string;
  stopsCount: number;
  segmentStops: RailTimetableStop[];
  intermediateStopsFetched?: boolean;
  classes: RailClassCode[];
  selectedClassAvailability: RailFareAvailability;
  allAvailability: RailFareAvailability[];
  sourceName: string;
  sourceUrl: string;
  checkedAt: string;
}

export interface RailConnectionLeg {
  trainNumber: string;
  trainName: string;
  trainType: RailTrainType;
  fromStation: RailStation;
  toStation: RailStation;
  departureDate: string;
  departureTime: string;
  arrivalDate: string;
  arrivalTime: string;
  durationMinutes: number;
  classes: RailClassCode[];
  operatesOnDate: boolean;
  availability: RailFareAvailability;
}

export interface RailConnectionItinerary {
  kind: 'connecting';
  id: string;
  originStation: RailStation;
  destStation: RailStation;
  transferStation: RailStation;
  transferMinutes: number;
  totalDurationMinutes: number;
  departureDate: string;
  departureTime: string;
  arrivalDate: string;
  arrivalTime: string;
  legs: [RailConnectionLeg, RailConnectionLeg];
  combinedClasses: RailClassCode[];
  sourceName: string;
  sourceUrl: string;
  checkedAt: string;
  providerVerified: boolean;
}

export type RailJourneyResult = RailDirectTrainResult | RailConnectionItinerary;

export type RailDepartureWindow =
  | 'all'
  | 'early_morning' // 00:00–05:59
  | 'morning' // 06:00–11:59
  | 'afternoon' // 12:00–17:59
  | 'evening' // 18:00–21:59
  | 'night'; // 22:00–23:59

export type RailJourneyFilter = 'all' | 'direct' | 'connecting';

export type RailSortBy = 'departure' | 'duration' | 'arrival';

export interface RailSearchFilters {
  departureWindow: RailDepartureWindow;
  maxDurationHours: number | null;
  trainType: RailTrainType | 'all';
  classCode: RailClassCode | 'all';
  journeyKind: RailJourneyFilter;
  sortBy: RailSortBy;
  onlyOperatingOnDate: boolean;
}

export interface RailSearchQuery {
  originCode: string;
  originName: string;
  destCode: string;
  destName: string;
  travelDate: string; // YYYY-MM-DD
  passengers: number;
  classCode: RailClassCode | 'all';
  quota: RailQuotaCode;
}

export interface RailCoverageReport {
  isNationwide: boolean;
  stationDirectoryCount: number | null;
  directorySource: string | null;
  uncheckedStations: string[];
  uncheckedRoutes: string[];
  message: string;
}

export type RailProviderState = 'connected' | 'not_connected' | 'error';

export interface RailStatusResponse {
  state: RailProviderState;
  providerName: string | null;
  providerKind?: 'railradar' | 'generic';
  supportsFareAvailability: boolean;
  supportsConnections: boolean;
  coverage: RailCoverageReport;
  checkedAt: string;
  setupHint: string;
}

export interface RailStationsResponse {
  state: RailProviderState;
  stations: RailStation[];
  totalMatched: number;
  directorySource: string | null;
  message: string;
}

export interface RailSearchResponse {
  state: RailProviderState;
  providerKind?: 'railradar' | 'generic';
  query: RailSearchQuery;
  originResolved: RailStation | null;
  destResolved: RailStation | null;
  directTrains: RailDirectTrainResult[];
  connections: RailConnectionItinerary[];
  fareAvailabilitySupported: boolean;
  checkedAt: string;
  coverage: RailCoverageReport;
  sourceName: string | null;
  sourceUrl: string | null;
  message: string;
}

export interface PaginatedRailResults {
  items: RailJourneyResult[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  directCount: number;
  connectingCount: number;
}
