import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Flag,
  Search,
  TrainFront,
} from 'lucide-react';
import { formatINR, formatTimestamp } from '../data/tripData';
import {
  getRailProviderStatus,
  searchNationwideTrains,
  searchRailStations,
} from '../services/railClient';
import type {
  RailClassCode,
  RailConnectionItinerary,
  RailDepartureWindow,
  RailDirectTrainResult,
  RailJourneyFilter,
  RailQuotaCode,
  RailSearchFilters,
  RailSearchResponse,
  RailSortBy,
  RailStation,
  RailStatusResponse,
  RailTrainType,
} from '../types/rail';
import type { TripPlan } from '../types/travel';
import { sanitizeExternalUrl } from '../utils/providers';
import {
  doesStationDifferFromTripPlace,
  normalizeRailPlaceText,
  resolveRailEndpoint,
} from '../utils/railEndpoint';
import {
  filterAndPaginateTrains,
  formatDurationMinutes,
  isValidStationCode,
  RAIL_CLASS_LABELS,
  RAIL_QUOTA_LABELS,
} from '../utils/railSearch';
import { StatusBadge } from './StatusBadge';

interface NationwideRailSearchProps {
  activePlan: TripPlan;
  onReportIssue: (providerName: string, itemLabel: string) => void;
  onProviderOpened: (providerName: string) => void;
}

type EndpointStateKind =
  | 'idle'
  | 'not_connected'
  | 'loading'
  | 'auto_resolved'
  | 'selected'
  | 'ambiguous'
  | 'no_match'
  | 'error';

interface EndpointSlotState {
  kind: EndpointStateKind;
  station: RailStation | null;
  candidates: RailStation[];
  message: string | null;
  differsFromTrip: boolean;
}

const INITIAL_ENDPOINT: EndpointSlotState = {
  kind: 'idle',
  station: null,
  candidates: [],
  message: null,
  differsFromTrip: false,
};

const TRAIN_TYPES: Array<RailTrainType | 'all'> = [
  'all',
  'Vande Bharat',
  'Rajdhani',
  'Shatabdi',
  'Duronto',
  'Superfast',
  'Mail / Express',
  'Intercity',
  'Jan Shatabdi',
  'Garib Rath',
  'Passenger / MEMU',
  'Other',
];

const DEPARTURE_WINDOWS: Array<{ value: RailDepartureWindow; label: string }> = [
  { value: 'all', label: 'Any time' },
  { value: 'early_morning', label: '00:00 – 05:59' },
  { value: 'morning', label: '06:00 – 11:59' },
  { value: 'afternoon', label: '12:00 – 17:59' },
  { value: 'evening', label: '18:00 – 21:59' },
  { value: 'night', label: '22:00 – 23:59' },
];

const DEFAULT_FILTERS: RailSearchFilters = {
  departureWindow: 'all',
  maxDurationHours: null,
  trainType: 'all',
  classCode: 'all',
  journeyKind: 'all',
  sortBy: 'departure',
  onlyOperatingOnDate: false,
};

function mapPlanClassToRailClass(preferred: TripPlan['preferredClass']): RailClassCode | 'all' {
  switch (preferred) {
    case 'sleeper':
      return 'SL';
    case 'ac_3tier':
      return '3A';
    case 'ac_2tier':
      return '2A';
    case 'chair_car':
      return 'CC';
    default:
      return 'all';
  }
}

export function NationwideRailSearch({
  activePlan,
  onReportIssue,
  onProviderOpened,
}: NationwideRailSearchProps) {
  const [statusInfo, setStatusInfo] = useState<RailStatusResponse | null>(null);
  const [originSlot, setOriginSlot] = useState<EndpointSlotState>(INITIAL_ENDPOINT);
  const [destSlot, setDestSlot] = useState<EndpointSlotState>(INITIAL_ENDPOINT);
  const [isSwapped, setIsSwapped] = useState(false);

  const [editingOrigin, setEditingOrigin] = useState(false);
  const [editingDest, setEditingDest] = useState(false);
  const [originPickerQuery, setOriginPickerQuery] = useState('');
  const [destPickerQuery, setDestPickerQuery] = useState('');
  const [originPickerResults, setOriginPickerResults] = useState<RailStation[]>([]);
  const [destPickerResults, setDestPickerResults] = useState<RailStation[]>([]);
  const [originPickerBusy, setOriginPickerBusy] = useState(false);
  const [destPickerBusy, setDestPickerBusy] = useState(false);
  const [originPickerError, setOriginPickerError] = useState<string | null>(null);
  const [destPickerError, setDestPickerError] = useState<string | null>(null);

  const [travelDate, setTravelDate] = useState(activePlan.departureDate);
  const [passengers, setPassengers] = useState(Math.max(1, Math.min(6, activePlan.travellers)));
  const [classCode, setClassCode] = useState<RailClassCode | 'all'>(
    mapPlanClassToRailClass(activePlan.preferredClass)
  );
  const [quota, setQuota] = useState<RailQuotaCode>('GN');

  const [isSearching, setIsSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<RailSearchResponse | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [expandedTrainId, setExpandedTrainId] = useState<string | null>(null);

  const [filters, setFilters] = useState<RailSearchFilters>(DEFAULT_FILTERS);
  const [page, setPage] = useState(1);
  const pageSize = 10;

  // Dedupe repeated station lookups for the same normalized place text within this view lifecycle
  const stationCacheRef = useRef<Map<string, RailStation[]>>(new Map());
  const pickerAbortRef = useRef<{ origin: AbortController | null; dest: AbortController | null }>({
    origin: null,
    dest: null,
  });

  const originPlace = isSwapped ? activePlan.dest : activePlan.origin;
  const destPlace = isSwapped ? activePlan.origin : activePlan.dest;

  useEffect(() => {
    let active = true;
    getRailProviderStatus().then((res) => {
      if (active) setStatusInfo(res);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      pickerAbortRef.current.origin?.abort();
      pickerAbortRef.current.dest?.abort();
    };
  }, []);

  // Reset trip-scoped UI state when the trip plan changes
  useEffect(() => {
    setIsSwapped(false);
    setEditingOrigin(false);
    setEditingDest(false);
    setOriginPickerQuery('');
    setDestPickerQuery('');
    setOriginPickerResults([]);
    setDestPickerResults([]);
    setOriginPickerError(null);
    setDestPickerError(null);
    setTravelDate(activePlan.departureDate);
    setPassengers(Math.max(1, Math.min(6, activePlan.travellers)));
    setClassCode(mapPlanClassToRailClass(activePlan.preferredClass));
    setSearchResult(null);
    setSearchError(null);
    setPage(1);
  }, [
    activePlan.id,
    activePlan.origin,
    activePlan.dest,
    activePlan.departureDate,
    activePlan.travellers,
    activePlan.preferredClass,
  ]);

  // Auto-resolve both trip endpoints whenever provider is connected and trip endpoints change
  useEffect(() => {
    const connected = statusInfo?.state === 'connected';
    if (!statusInfo) {
      setOriginSlot({ ...INITIAL_ENDPOINT, kind: 'loading' });
      setDestSlot({ ...INITIAL_ENDPOINT, kind: 'loading' });
      return;
    }
    if (!connected) {
      const msg =
        statusInfo.coverage?.message ||
        'Live rail provider is not connected. Open official IRCTC search to check trains.';
      setOriginSlot({ ...INITIAL_ENDPOINT, kind: 'not_connected', message: msg });
      setDestSlot({ ...INITIAL_ENDPOINT, kind: 'not_connected', message: msg });
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    const resolvePlace = async (
      place: string,
      apply: (next: EndpointSlotState) => void
    ) => {
      const norm = normalizeRailPlaceText(place);
      if (!norm) {
        apply({ ...INITIAL_ENDPOINT, kind: 'no_match', message: 'No trip location set.' });
        return;
      }

      const cached = stationCacheRef.current.get(norm);
      if (cached) {
        const res = resolveRailEndpoint(place, cached);
        apply({
          kind: res.status === 'empty' ? 'no_match' : res.status,
          station: res.station,
          candidates: res.candidates,
          message:
            res.status === 'no_match'
              ? `No rail station matched '${place}'.`
              : res.status === 'ambiguous'
                ? `Multiple stations matched '${place}'. Choose one explicitly.`
                : null,
          differsFromTrip: false,
        });
        return;
      }

      apply({ ...INITIAL_ENDPOINT, kind: 'loading' });
      try {
        const response = await searchRailStations(place, controller.signal);
        if (cancelled || controller.signal.aborted) return;

        if (response.state === 'error' || response.state === 'not_connected') {
          apply({
            kind: response.state === 'not_connected' ? 'not_connected' : 'error',
            station: null,
            candidates: [],
            message: response.message || `Could not look up railway stations for '${place}'.`,
            differsFromTrip: false,
          });
          return;
        }

        stationCacheRef.current.set(norm, response.stations);
        const res = resolveRailEndpoint(place, response.stations);
        apply({
          kind: res.status === 'empty' ? 'no_match' : res.status,
          station: res.station,
          candidates: res.candidates,
          message:
            res.status === 'no_match'
              ? `No rail station matched '${place}'.`
              : res.status === 'ambiguous'
                ? `Multiple stations matched '${place}'. Choose one explicitly.`
                : null,
          differsFromTrip: false,
        });
      } catch {
        if (cancelled || controller.signal.aborted) return;
        apply({
          kind: 'error',
          station: null,
          candidates: [],
          message: `Station lookup failed for '${place}'. Try again or use IRCTC directly.`,
          differsFromTrip: false,
        });
      }
    };

    void resolvePlace(originPlace, setOriginSlot);
    void resolvePlace(destPlace, setDestSlot);

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [statusInfo, originPlace, destPlace]);

  const runSecondarySearch = async (kind: 'origin' | 'dest') => {
    const query = (kind === 'origin' ? originPickerQuery : destPickerQuery).trim();
    const setBusy = kind === 'origin' ? setOriginPickerBusy : setDestPickerBusy;
    const setResults = kind === 'origin' ? setOriginPickerResults : setDestPickerResults;
    const setErr = kind === 'origin' ? setOriginPickerError : setDestPickerError;

    if (query.length < 2) {
      setErr('Type at least 2 characters of a city or station name.');
      return;
    }

    pickerAbortRef.current[kind]?.abort();
    const controller = new AbortController();
    pickerAbortRef.current[kind] = controller;

    setErr(null);
    setBusy(true);
    try {
      const response = await searchRailStations(query, controller.signal);
      if (controller.signal.aborted) return;
      if (response.state !== 'connected') {
        setResults([]);
        setErr(response.message || 'Unable to search stations right now.');
        return;
      }
      setResults(response.stations);
      if (response.stations.length === 0) {
        setErr(`No rail station matched '${query}'.`);
      }
    } catch {
      if (!controller.signal.aborted) {
        setErr('Unable to search stations right now.');
      }
    } finally {
      if (!controller.signal.aborted) {
        setBusy(false);
      }
    }
  };

  const handleChooseStation = (kind: 'origin' | 'dest', station: RailStation) => {
    const tripPlace = kind === 'origin' ? originPlace : destPlace;
    const nextSlot: EndpointSlotState = {
      kind: 'selected',
      station,
      candidates: [],
      message: null,
      differsFromTrip: doesStationDifferFromTripPlace(station, tripPlace),
    };
    if (kind === 'origin') {
      setOriginSlot(nextSlot);
      setEditingOrigin(false);
      setOriginPickerQuery('');
      setOriginPickerResults([]);
      setOriginPickerError(null);
    } else {
      setDestSlot(nextSlot);
      setEditingDest(false);
      setDestPickerQuery('');
      setDestPickerResults([]);
      setDestPickerError(null);
    }
    setSearchResult(null);
    setSearchError(null);
  };

  const handleSwapEndpoints = () => {
    setIsSwapped((prev) => !prev);
    setEditingOrigin(false);
    setEditingDest(false);
    setSearchResult(null);
    setSearchError(null);
  };

  const originCode = originSlot.station?.code || '';
  const destCode = destSlot.station?.code || '';
  const canSearch =
    statusInfo?.state === 'connected' &&
    isValidStationCode(originCode) &&
    isValidStationCode(destCode) &&
    originCode !== destCode &&
    !isSearching;

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!originSlot.station || !destSlot.station) {
      setSearchError(
        'Choose matching railway stations for both origin and destination before searching. RoamLedger will not silently substitute another station.'
      );
      return;
    }
    const oCode = originSlot.station.code.trim().toUpperCase();
    const dCode = destSlot.station.code.trim().toUpperCase();
    if (!isValidStationCode(oCode) || !isValidStationCode(dCode)) {
      setSearchError(
        'Both trip endpoints must resolve to valid railway stations before searching.'
      );
      return;
    }
    if (oCode === dCode) {
      setSearchError('Origin and destination stations must be different.');
      return;
    }
    if (
      searchResult &&
      searchResult.state === 'connected' &&
      searchResult.query.originCode === oCode &&
      searchResult.query.destCode === dCode &&
      searchResult.query.travelDate === travelDate
    ) {
      setSearchError(null);
      return;
    }
    setSearchError(null);
    setIsSearching(true);
    setPage(1);
    try {
      const response = await searchNationwideTrains({
        originCode: oCode,
        originName: originSlot.station.name || oCode,
        destCode: dCode,
        destName: destSlot.station.name || dCode,
        travelDate,
        passengers,
        classCode,
        quota,
      });
      setSearchResult(response);
      setFilters((f) => ({ ...f, classCode: 'all' }));
    } finally {
      setIsSearching(false);
    }
  };

  const hasKnownClasses = useMemo(
    () => Boolean(searchResult?.directTrains.some((t) => t.classes.length > 0)),
    [searchResult]
  );

  const paginated = useMemo(() => {
    if (!searchResult) {
      return {
        items: [],
        page: 1,
        pageSize,
        totalItems: 0,
        totalPages: 1,
        directCount: 0,
        connectingCount: 0,
      };
    }
    return filterAndPaginateTrains(
      searchResult.directTrains,
      searchResult.connections,
      filters,
      page,
      pageSize
    );
  }, [searchResult, filters, page]);

  const directItems = paginated.items.filter(
    (item): item is RailDirectTrainResult => item.kind === 'direct'
  );
  const connectionItems = paginated.items.filter(
    (item): item is RailConnectionItinerary => item.kind === 'connecting'
  );

  const inputClass =
    'w-full rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-[13px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary';

  const activeCoverage = searchResult?.coverage || statusInfo?.coverage || null;

  const renderEndpointCard = (
    kind: 'origin' | 'dest',
    label: string,
    tripPlace: string,
    slot: EndpointSlotState,
    isEditing: boolean,
    setEditing: (next: boolean) => void,
    pickerQuery: string,
    setPickerQuery: (q: string) => void,
    pickerResults: RailStation[],
    pickerBusy: boolean,
    pickerError: string | null
  ) => (
    <div className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3 flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="block font-label text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {label} · From trip: {tripPlace || '—'}
          </span>

          {slot.kind === 'loading' ? (
            <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Looking up station…
            </p>
          ) : null}

          {slot.station && (slot.kind === 'auto_resolved' || slot.kind === 'selected') ? (
            <div className="mt-0.5">
              <p className="font-title text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                {slot.station.name}{' '}
                <span className="font-mono text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  ({slot.station.code})
                </span>
              </p>
              <p className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {slot.station.state ? `${slot.station.state} · ` : ''}
                {slot.kind === 'auto_resolved'
                  ? 'Auto-resolved from trip'
                  : 'Selected station'}
                {slot.differsFromTrip ? ' · Differs from trip endpoint' : ''}
              </p>
            </div>
          ) : null}

          {slot.kind === 'not_connected' ? (
            <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Live rail provider not connected.
            </p>
          ) : null}

          {slot.kind === 'no_match' || slot.kind === 'error' ? (
            <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              {slot.message || `No rail station matched '${tripPlace}'.`}
            </p>
          ) : null}

          {slot.kind === 'ambiguous' ? (
            <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              {slot.message || `Choose a station for '${tripPlace}':`}
            </p>
          ) : null}
        </div>

        {statusInfo?.state === 'connected' ? (
          <button
            type="button"
            onClick={() => setEditing(!isEditing)}
            className="shrink-0 font-label text-[11px] font-semibold text-light-primary dark:text-dark-primary hover:underline"
          >
            {isEditing ? 'Close' : slot.station ? 'Change station' : 'Search station'}
          </button>
        ) : null}
      </div>

      {slot.kind === 'ambiguous' && slot.candidates.length > 0 && !isEditing ? (
        <ul className="flex flex-col gap-1 pt-1" aria-label={`Matching stations for ${tripPlace}`}>
          {slot.candidates.slice(0, 8).map((st) => (
            <li key={st.code}>
              <button
                type="button"
                onClick={() => handleChooseStation(kind, st)}
                className="w-full text-left px-2.5 py-1.5 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary font-body text-[12px]"
              >
                <span className="font-semibold">{st.name}</span>{' '}
                <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  ({st.code}){st.state ? ` · ${st.state}` : ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {isEditing && statusInfo?.state === 'connected' ? (
        <div className="flex flex-col gap-2 pt-1 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
          <div className="flex gap-1.5">
            <input
              type="text"
              aria-label={`Search ${label.toLowerCase()} by name`}
              value={pickerQuery}
              onChange={(e) => setPickerQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void runSecondarySearch(kind);
                }
              }}
              placeholder="Search station or city name"
              className={`${inputClass} py-1.5 text-[12px]`}
            />
            <button
              type="button"
              disabled={pickerBusy}
              onClick={() => void runSecondarySearch(kind)}
              className="px-3 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[12px] font-semibold shrink-0 disabled:opacity-60"
            >
              {pickerBusy ? 'Finding…' : 'Find'}
            </button>
          </div>

          {pickerError ? (
            <p className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {pickerError}
            </p>
          ) : null}

          {pickerResults.length > 0 ? (
            <ul className="flex flex-col gap-1 max-h-48 overflow-y-auto">
              {pickerResults.map((st) => (
                <li key={st.code}>
                  <button
                    type="button"
                    onClick={() => handleChooseStation(kind, st)}
                    className="w-full text-left px-2.5 py-1.5 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary font-body text-[12px]"
                  >
                    <span className="font-semibold">{st.name}</span>{' '}
                    <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      ({st.code}){st.state ? ` · ${st.state}` : ''}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  return (
    <section
      aria-labelledby="nationwide-rail-heading"
      className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <span className="w-8 h-8 rounded bg-light-secondary-container dark:bg-dark-secondary-container text-light-primary dark:text-dark-primary inline-flex items-center justify-center shrink-0">
            <TrainFront className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2
              id="nationwide-rail-heading"
              className="font-headline text-[16px] leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface"
            >
              Nationwide Indian Railways Search
            </h2>
            <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {statusInfo?.state === 'connected' && statusInfo.providerName
                ? `Connected provider: ${statusInfo.providerName} · From trip: ${originPlace} → ${destPlace}. Stations are resolved automatically when an exact match exists.`
                : `From trip: ${originPlace} → ${destPlace}. Stations are resolved automatically when a live rail provider is connected.`}
            </p>
          </div>
        </div>
        <div className="shrink-0">
          <StatusBadge
            status={statusInfo?.state === 'error' ? 'Provider unavailable' : 'Not checked'}
          />
        </div>
      </div>

      {/* Coverage transparency notice */}
      {activeCoverage ? (
        <div className="flex items-start gap-2 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-warning dark:text-dark-tertiary" aria-hidden="true" />
          <div className="flex flex-col gap-1">
            {statusInfo?.providerName ? (
              <p className="font-label font-semibold text-light-on-surface dark:text-dark-on-surface">
                Data source: {statusInfo.providerName}
                {!statusInfo.supportsFareAvailability ? ' (timetable only)' : ''}
              </p>
            ) : null}
            <p className="leading-[17px]">{activeCoverage.message}</p>
            {activeCoverage.uncheckedStations.length > 0 ? (
              <p className="font-mono text-[11px]">
                Unchecked stations: {activeCoverage.uncheckedStations.join(', ')}
              </p>
            ) : null}
            {activeCoverage.uncheckedRoutes.length > 0 ? (
              <p className="font-mono text-[11px]">
                Unchecked routes: {activeCoverage.uncheckedRoutes.join('; ')}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Auto-resolved trip stations + Search form */}
      <form onSubmit={handleSearch} className="flex flex-col gap-3">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleSwapEndpoints}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-[11px] font-semibold"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Swap stations</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {renderEndpointCard(
            'origin',
            'Origin Station',
            originPlace,
            originSlot,
            editingOrigin,
            setEditingOrigin,
            originPickerQuery,
            setOriginPickerQuery,
            originPickerResults,
            originPickerBusy,
            originPickerError
          )}
          {renderEndpointCard(
            'dest',
            'Destination Station',
            destPlace,
            destSlot,
            editingDest,
            setEditingDest,
            destPickerQuery,
            setDestPickerQuery,
            destPickerResults,
            destPickerBusy,
            destPickerError
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-semibold">Travel Date</span>
            <input
              type="date"
              value={travelDate}
              onChange={(e) => {
                setTravelDate(e.target.value);
                setSearchResult(null);
              }}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-semibold">Passengers</span>
            <input
              type="number"
              min={1}
              max={6}
              value={passengers}
              onChange={(e) => {
                setPassengers(Math.max(1, Math.min(6, parseInt(e.target.value, 10) || 1)));
                setSearchResult(null);
              }}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-semibold">Class</span>
            <select
              value={classCode}
              onChange={(e) => {
                setClassCode(e.target.value as RailClassCode | 'all');
                setSearchResult(null);
              }}
              className={inputClass}
            >
              <option value="all">All classes</option>
              {(Object.keys(RAIL_CLASS_LABELS) as RailClassCode[]).map((c) => (
                <option key={c} value={c}>
                  {RAIL_CLASS_LABELS[c]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-semibold">Quota</span>
            <select
              value={quota}
              onChange={(e) => {
                setQuota(e.target.value as RailQuotaCode);
                setSearchResult(null);
              }}
              className={inputClass}
            >
              {(Object.keys(RAIL_QUOTA_LABELS) as RailQuotaCode[]).map((q) => (
                <option key={q} value={q}>
                  {RAIL_QUOTA_LABELS[q]}
                </option>
              ))}
            </select>
          </label>
        </div>

        {searchError ? (
          <p
            role="alert"
            className="rounded px-3 py-2 bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-[12px] font-semibold"
          >
            {searchError}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="submit"
            disabled={!canSearch}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container font-label text-[13px] font-semibold min-h-[44px] disabled:opacity-50"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            <span>{isSearching ? 'Searching trains…' : 'Search Trains'}</span>
          </button>

          <a
            href="https://www.irctc.co.in/nget/train-search"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onProviderOpened('IRCTC')}
            className="inline-flex items-center gap-1 font-label text-[12px] font-semibold text-light-primary dark:text-dark-primary hover:underline min-h-[44px]"
          >
            <span>Open official IRCTC search</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
      </form>

      {/* Filters & Results */}
      {searchResult ? (
        <div className="flex flex-col gap-3 pt-2 border-t border-light-outline-variant/70 dark:border-dark-outline-variant/70">
          <div className="flex items-start justify-between gap-3">
            <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant min-w-0 flex-1">
              {searchResult.message} · Checked {formatTimestamp(searchResult.checkedAt)}
            </p>
            <div className="shrink-0">
              <StatusBadge
                status={searchResult.state === 'connected' ? 'Not checked' : 'Provider unavailable'}
              />
            </div>
          </div>

          {searchResult.state === 'error' ? (
            <div
              role="alert"
              className="rounded bg-light-error-container dark:bg-dark-error-container border border-light-error/30 dark:border-dark-error/30 p-4 text-[13px] text-light-on-error-container dark:text-dark-on-error-container flex flex-col gap-2"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-title font-semibold">Unable to load train timetable</p>
                  <p className="font-body text-[12px] mt-0.5">{searchResult.message}</p>
                </div>
              </div>
              <div className="pt-1">
                <a
                  href="https://www.irctc.co.in/nget/train-search"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onProviderOpened('IRCTC')}
                  className="inline-flex items-center gap-1 font-label text-[12px] font-semibold underline"
                >
                  <span>Check on IRCTC</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>
          ) : (
            <>
              {/* Filter controls */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 rounded bg-light-surface-container-low dark:bg-dark-surface-container p-2.5">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-semibold">Journey</span>
                  <select
                    value={filters.journeyKind}
                    onChange={(e) => {
                      setFilters((f) => ({ ...f, journeyKind: e.target.value as RailJourneyFilter }));
                      setPage(1);
                    }}
                    className={`${inputClass} py-1 text-[12px]`}
                  >
                    <option value="all">All journeys</option>
                    <option value="direct">Direct only</option>
                    <option value="connecting">Connecting</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-semibold">Departure</span>
                  <select
                    value={filters.departureWindow}
                    onChange={(e) => {
                      setFilters((f) => ({
                        ...f,
                        departureWindow: e.target.value as RailDepartureWindow,
                      }));
                      setPage(1);
                    }}
                    className={`${inputClass} py-1 text-[12px]`}
                  >
                    {DEPARTURE_WINDOWS.map((w) => (
                      <option key={w.value} value={w.value}>
                        {w.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-semibold">Max hours</span>
                  <input
                    type="number"
                    min={1}
                    max={96}
                    placeholder="Any"
                    value={filters.maxDurationHours ?? ''}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      setFilters((f) => ({
                        ...f,
                        maxDurationHours: raw ? Math.max(1, Number(raw)) : null,
                      }));
                      setPage(1);
                    }}
                    className={`${inputClass} py-1 text-[12px] font-mono tabular-nums`}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-semibold">Train type</span>
                  <select
                    value={filters.trainType}
                    onChange={(e) => {
                      setFilters((f) => ({
                        ...f,
                        trainType: e.target.value as RailTrainType | 'all',
                      }));
                      setPage(1);
                    }}
                    className={`${inputClass} py-1 text-[12px]`}
                  >
                    {TRAIN_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t === 'all' ? 'All types' : t}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-semibold">Sort by</span>
                  <select
                    value={filters.sortBy}
                    onChange={(e) => {
                      setFilters((f) => ({ ...f, sortBy: e.target.value as RailSortBy }));
                      setPage(1);
                    }}
                    className={`${inputClass} py-1 text-[12px]`}
                  >
                    <option value="departure">Departure</option>
                    <option value="duration">Duration</option>
                    <option value="arrival">Arrival</option>
                  </select>
                </label>

                <div className="col-span-2 sm:col-span-5 flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                  <label className="inline-flex items-center gap-2 font-body text-[12px] text-light-on-surface dark:text-dark-on-surface min-h-[36px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={filters.onlyOperatingOnDate}
                      onChange={(e) => {
                        setFilters((f) => ({ ...f, onlyOperatingOnDate: e.target.checked }));
                        setPage(1);
                      }}
                      className="w-4 h-4 accent-light-primary dark:accent-dark-primary"
                    />
                    <span>Only trains confirmed operating on {searchResult.query.travelDate}</span>
                  </label>

                  {hasKnownClasses ? (
                    <label className="inline-flex items-center gap-1.5">
                      <span className="font-label text-[11px] font-semibold">Class filter</span>
                      <select
                        value={filters.classCode}
                        onChange={(e) => {
                          setFilters((f) => ({
                            ...f,
                            classCode: e.target.value as RailClassCode | 'all',
                          }));
                          setPage(1);
                        }}
                        className="rounded px-2 py-1 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-body text-[12px]"
                      >
                        <option value="all">All classes</option>
                        {(Object.keys(RAIL_CLASS_LABELS) as RailClassCode[]).map((c) => (
                          <option key={c} value={c}>
                            {RAIL_CLASS_LABELS[c]}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Class filter unavailable: provider returned timetable data without coach classes.
                    </span>
                  )}
                </div>
              </div>

              {directItems.length === 0 && connectionItems.length === 0 ? (
                <div className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-4 text-[13px] flex flex-col gap-2">
                  <p className="font-title font-semibold text-light-on-surface dark:text-dark-on-surface">
                    {searchResult.state === 'connected'
                      ? searchResult.directTrains.length === 0 && searchResult.connections.length === 0
                        ? `${searchResult.sourceName || 'Provider'} returned no direct trains for ${searchResult.query.originCode} → ${searchResult.query.destCode} on ${searchResult.query.travelDate}.`
                        : 'No trains match your current filters.'
                      : 'Live rail provider not connected—no trains shown.'}
                  </p>
                  <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Re-enter stations ({searchResult.query.originCode} → {searchResult.query.destCode}), date ({searchResult.query.travelDate}), passengers ({searchResult.query.passengers}), class ({searchResult.query.classCode}), and quota ({searchResult.query.quota}) directly on IRCTC.
                  </p>
                  <div>
                    <a
                      href="https://www.irctc.co.in/nget/train-search"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => onProviderOpened('IRCTC')}
                      className="inline-flex items-center gap-1 font-label text-[12px] font-semibold text-light-primary dark:text-dark-primary hover:underline"
                    >
                      <span>Check on IRCTC</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              ) : null}

              {/* Direct Trains */}
              {directItems.length > 0 ? (
                <div className="flex flex-col gap-2.5">
                  <h3 className="font-headline text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Direct Trains ({paginated.directCount})
                  </h3>
                  {directItems.map((train) => {
                    const isExpanded = expandedTrainId === train.id;
                    const safeSource = sanitizeExternalUrl(train.sourceUrl);
                    return (
                      <article
                        key={train.id}
                        className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-3 flex flex-col gap-2"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <span className="block font-title text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                              {train.trainNumber} · {train.trainName}
                            </span>
                            <span className="block font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {train.trainType} · {train.operatingStatusLabel}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              Not booked
                            </span>
                            <StatusBadge
                              status={
                                train.classes.length === 0
                                  ? 'Not checked'
                                  : train.selectedClassAvailability.status
                              }
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 font-mono text-[12px] tabular-nums">
                          <div>
                            <span className="block font-semibold">
                              {train.departureTime} · {train.originStation.code}
                            </span>
                            <span className="block font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {train.departureDate}
                            </span>
                          </div>
                          <div className="text-center">
                            <span className="block font-semibold">
                              {formatDurationMinutes(train.durationMinutes)}
                            </span>
                            <span className="block font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {train.stopsCount} stops{train.distanceKm !== null ? ` · ${train.distanceKm} km` : ''}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="block font-semibold">
                              {train.arrivalTime}
                              {train.destStation.code ? ` · ${train.destStation.code}` : ''}
                            </span>
                            <span className="block font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {train.arrivalDate}
                              {train.arrivalDayOffset > 0 ? ` (+${train.arrivalDayOffset}d)` : ''}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] pt-1 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                          <span>
                            {train.classes.length === 0 ? (
                              'Availability & fare: Not checked · verify class and fare on IRCTC'
                            ) : (
                              <>
                                {train.selectedClassAvailability.classCode} ({train.selectedClassAvailability.quota}):{' '}
                                <strong>{train.selectedClassAvailability.availabilityLabel}</strong>
                                {train.selectedClassAvailability.fareTotal !== null
                                  ? ` · ${formatINR(train.selectedClassAvailability.fareTotal)}`
                                  : ' · Fare: Not checked'}
                              </>
                            )}
                          </span>
                          <div className="flex flex-wrap items-center gap-3">
                            <a
                              href="https://www.irctc.co.in/nget/train-search"
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => onProviderOpened('IRCTC')}
                              className="inline-flex items-center gap-1 font-label text-[11px] font-semibold text-light-primary dark:text-dark-primary hover:underline"
                            >
                              <span>Check on IRCTC</span>
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </a>
                            <button
                              type="button"
                              onClick={() => setExpandedTrainId(isExpanded ? null : train.id)}
                              className="inline-flex items-center gap-1 font-label text-[11px] font-semibold text-light-primary dark:text-dark-primary"
                            >
                              <span>{isExpanded ? 'Hide stops' : 'View stops'}</span>
                              {isExpanded ? (
                                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                            </button>
                            {safeSource ? (
                              <a
                                href={safeSource}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-label text-[11px] text-light-primary dark:text-dark-primary hover:underline"
                              >
                                <span>{train.sourceName}</span>
                                <ExternalLink className="w-3 h-3" aria-hidden="true" />
                              </a>
                            ) : null}
                            <button
                              type="button"
                              onClick={() =>
                                onReportIssue(train.sourceName, `${train.trainNumber} ${train.trainName}`)
                              }
                              className="inline-flex items-center gap-1 font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error"
                            >
                              <Flag className="w-3 h-3" aria-hidden="true" />
                              <span>Report</span>
                            </button>
                          </div>
                        </div>

                        {isExpanded ? (
                          <div className="mt-1 flex flex-col gap-1.5">
                            <ul className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/60 divide-y divide-light-outline-variant/40 text-[11px]">
                              {train.segmentStops.map((stop, idx) => (
                                <li key={`${stop.stationCode}-${idx}`} className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                                  <span>
                                    <strong className="font-mono">{stop.stationCode}</strong> · {stop.stationName}
                                  </span>
                                  <span className="font-mono tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                    Arr {stop.arrivalTime || '—'} / Dep {stop.departureTime || '—'} (D{stop.dayOffset + 1})
                                  </span>
                                </li>
                              ))}
                            </ul>
                            {train.intermediateStopsFetched === false ? (
                              <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                Intermediate halts ({Math.max(0, train.stopsCount - 2)}) are not fetched on this timetable endpoint.{' '}
                                {safeSource ? (
                                  <a
                                    href={safeSource}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-light-primary dark:text-dark-primary underline font-semibold"
                                  >
                                    View route on {train.sourceName}
                                  </a>
                                ) : null}
                              </p>
                            ) : null}
                          </div>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              ) : null}

              {/* Verified Connecting Itineraries */}
              {connectionItems.length > 0 ? (
                <div className="flex flex-col gap-2.5">
                  <h3 className="font-headline text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Verified Connecting Itineraries ({paginated.connectingCount})
                  </h3>
                  {connectionItems.map((conn) => (
                    <article
                      key={conn.id}
                      className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-3 flex flex-col gap-2 text-[12px]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-title font-semibold text-light-on-surface dark:text-dark-on-surface">
                          Transfer at {conn.transferStation.name} ({conn.transferStation.code}) · Layover{' '}
                          {formatDurationMinutes(conn.transferMinutes)}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Not booked
                          </span>
                          <span className="font-mono font-semibold tabular-nums">
                            Total {formatDurationMinutes(conn.totalDurationMinutes)}
                          </span>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {conn.legs.map((leg, i) => (
                          <div
                            key={`${leg.trainNumber}-${i}`}
                            className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-high p-2 border border-light-outline-variant/60 dark:border-dark-outline-variant/60"
                          >
                            <span className="block font-semibold">
                              Leg {i + 1}: {leg.trainNumber} · {leg.trainName}
                            </span>
                            <span className="block font-mono text-[11px] tabular-nums">
                              {leg.fromStation.code} {leg.departureTime} → {leg.toStation.code}{' '}
                              {leg.arrivalTime} ({formatDurationMinutes(leg.durationMinutes)})
                            </span>
                            <span className="block text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              Availability: {leg.availability.availabilityLabel}
                            </span>
                          </div>
                        ))}
                      </div>
                    </article>
                  ))}
                </div>
              ) : null}

              {/* Pagination */}
              {paginated.totalPages > 1 ? (
                <div className="flex items-center justify-between gap-2 pt-2">
                  <button
                    type="button"
                    disabled={paginated.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-label text-[12px] font-semibold disabled:opacity-40"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Previous</span>
                  </button>
                  <span className="font-mono text-[12px] tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Page {paginated.page} of {paginated.totalPages} ({paginated.totalItems} results)
                  </span>
                  <button
                    type="button"
                    disabled={paginated.page >= paginated.totalPages}
                    onClick={() => setPage((p) => Math.min(paginated.totalPages, p + 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-label text-[12px] font-semibold disabled:opacity-40"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </section>
  );
}
