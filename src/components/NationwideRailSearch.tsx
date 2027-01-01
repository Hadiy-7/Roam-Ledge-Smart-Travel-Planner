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
  filterAndPaginateTrains,
  formatDurationMinutes,
  isValidStationCode,
  RAIL_CLASS_LABELS,
  RAIL_QUOTA_LABELS,
} from '../utils/railSearch';
import { isTrainEndpointFromPinOnly } from '../utils/location';
import { NearbyTransitPanel } from './NearbyTransitPanel';
import { StatusBadge } from './StatusBadge';

interface NationwideRailSearchProps {
  activePlan: TripPlan;
  mapsQuotaExceeded?: boolean;
  onReportIssue: (providerName: string, itemLabel: string) => void;
  onProviderOpened: (providerName: string) => void;
}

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
  mapsQuotaExceeded = false,
  onReportIssue,
  onProviderOpened,
}: NationwideRailSearchProps) {
  const [statusInfo, setStatusInfo] = useState<RailStatusResponse | null>(null);
  const [originCode, setOriginCode] = useState(
    isValidStationCode(activePlan.originHub) ? activePlan.originHub.toUpperCase() : ''
  );
  const [originName, setOriginName] = useState(activePlan.origin);
  const [destCode, setDestCode] = useState(
    isValidStationCode(activePlan.destHub) ? activePlan.destHub.toUpperCase() : ''
  );
  const [destName, setDestName] = useState(activePlan.dest);
  const [travelDate, setTravelDate] = useState(activePlan.departureDate);
  const [passengers, setPassengers] = useState(Math.max(1, Math.min(6, activePlan.travellers)));
  const [classCode, setClassCode] = useState<RailClassCode | 'all'>(
    mapPlanClassToRailClass(activePlan.preferredClass)
  );
  const [quota, setQuota] = useState<RailQuotaCode>('GN');

  const [originSuggestions, setOriginSuggestions] = useState<RailStation[]>([]);
  const [destSuggestions, setDestSuggestions] = useState<RailStation[]>([]);
  const [showOriginList, setShowOriginList] = useState(false);
  const [showDestList, setShowDestList] = useState(false);

  const [isSearching, setIsSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<RailSearchResponse | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [expandedTrainId, setExpandedTrainId] = useState<string | null>(null);

  const [filters, setFilters] = useState<RailSearchFilters>(DEFAULT_FILTERS);
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const originTimerRef = useRef<number | null>(null);
  const destTimerRef = useRef<number | null>(null);
  const originReqSeqRef = useRef(0);
  const destReqSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      if (originTimerRef.current !== null) window.clearTimeout(originTimerRef.current);
      if (destTimerRef.current !== null) window.clearTimeout(destTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    getRailProviderStatus().then((res) => {
      if (active) setStatusInfo(res);
    });
    return () => {
      active = false;
    };
  }, []);

  // Reset cached search whenever plan changes so another trip's results are never shown
  useEffect(() => {
    setOriginCode(
      isValidStationCode(activePlan.originHub) ? activePlan.originHub.toUpperCase() : ''
    );
    setOriginName(activePlan.origin);
    setDestCode(
      isValidStationCode(activePlan.destHub) ? activePlan.destHub.toUpperCase() : ''
    );
    setDestName(activePlan.dest);
    setTravelDate(activePlan.departureDate);
    setPassengers(Math.max(1, Math.min(6, activePlan.travellers)));
    setClassCode(mapPlanClassToRailClass(activePlan.preferredClass));
    setSearchResult(null);
    setSearchError(null);
    setPage(1);
  }, [
    activePlan.id,
    activePlan.origin,
    activePlan.originHub,
    activePlan.dest,
    activePlan.destHub,
    activePlan.departureDate,
    activePlan.travellers,
    activePlan.preferredClass,
  ]);

  const handleStationQuery = (kind: 'origin' | 'dest', q: string) => {
    const timerRef = kind === 'origin' ? originTimerRef : destTimerRef;
    const seqRef = kind === 'origin' ? originReqSeqRef : destReqSeqRef;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const trimmed = q.trim();
    if (statusInfo?.state !== 'connected' || trimmed.length < 2) {
      seqRef.current += 1;
      if (kind === 'origin') {
        setOriginSuggestions([]);
        setShowOriginList(false);
      } else {
        setDestSuggestions([]);
        setShowDestList(false);
      }
      return;
    }
    const requestId = ++seqRef.current;
    timerRef.current = window.setTimeout(() => {
      void searchRailStations(trimmed).then((res) => {
        if (seqRef.current !== requestId) return;
        if (kind === 'origin') {
          setOriginSuggestions(res.stations);
          setShowOriginList(res.stations.length > 0);
        } else {
          setDestSuggestions(res.stations);
          setShowDestList(res.stations.length > 0);
        }
      });
    }, 350);
  };

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    const oCode = originCode.trim().toUpperCase();
    const dCode = destCode.trim().toUpperCase();
    if (!isValidStationCode(oCode) || !isValidStationCode(dCode)) {
      setSearchError(
        'Enter exact Indian Railways station codes for both origin and destination (e.g., TCR, ERS, SBC, NDLS). RoamLedger will not silently substitute another station.'
      );
      return;
    }
    if (oCode === dCode) {
      setSearchError('Origin and destination station codes must be different.');
      return;
    }
    setSearchError(null);
    setIsSearching(true);
    setPage(1);
    try {
      const response = await searchNationwideTrains({
        originCode: oCode,
        originName: originName.trim() || oCode,
        destCode: dCode,
        destName: destName.trim() || dCode,
        travelDate,
        passengers,
        classCode,
        quota,
      });
      setSearchResult(response);
    } finally {
      setIsSearching(false);
    }
  };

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
                ? `Connected provider: ${statusInfo.providerName} · Search by exact station code. No station is silently substituted.`
                : 'Search by exact station code across all stations covered by your connected authorized rail provider. No station is silently substituted.'}
            </p>
          </div>
        </div>
        <div className="shrink-0">
          <StatusBadge
            status={
              statusInfo?.state === 'connected'
                ? statusInfo.supportsFareAvailability
                  ? 'Available'
                  : 'Not checked'
                : statusInfo?.state === 'error'
                  ? 'Provider unavailable'
                  : 'Not checked'
            }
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

      {/* Warn explicitly when map pins are set without exact railway station codes */}
      {isTrainEndpointFromPinOnly(originCode, activePlan.originLocation) && activePlan.originLocation ? (
        <NearbyTransitPanel
          location={activePlan.originLocation}
          kind="train_station"
          selectedName={originName}
          endpointLabel="Origin"
          mapsQuotaExceeded={mapsQuotaExceeded}
          onSelect={(st) => {
            setOriginName(st.name);
            if (st.verifiedStationCode) setOriginCode(st.verifiedStationCode);
            setSearchResult(null);
          }}
        />
      ) : null}

      {isTrainEndpointFromPinOnly(destCode, activePlan.destLocation) && activePlan.destLocation ? (
        <NearbyTransitPanel
          location={activePlan.destLocation}
          kind="train_station"
          selectedName={destName}
          endpointLabel="Destination"
          mapsQuotaExceeded={mapsQuotaExceeded}
          onSelect={(st) => {
            setDestName(st.name);
            if (st.verifiedStationCode) setDestCode(st.verifiedStationCode);
            setSearchResult(null);
          }}
        />
      ) : null}

      {/* Station + Date + Class + Quota Search Form */}
      <form onSubmit={handleSearch} className="flex flex-col gap-3">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => {
              const prevOriginCode = originCode;
              const prevOriginName = originName;
              setOriginCode(destCode);
              setOriginName(destName);
              setDestCode(prevOriginCode);
              setDestName(prevOriginName);
              setSearchResult(null);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-[11px] font-semibold"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Swap stations</span>
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="relative flex flex-col gap-1.5">
            <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Origin Station (exact code required)
            </span>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                aria-label="Origin station code"
                value={originCode}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
                  setOriginCode(val);
                  setSearchResult(null);
                  handleStationQuery('origin', val);
                }}
                placeholder="Code e.g. TCR"
                className={`${inputClass} font-mono uppercase col-span-1`}
              />
              <input
                type="text"
                aria-label="Origin station name"
                value={originName}
                onChange={(e) => {
                  setOriginName(e.target.value);
                  handleStationQuery('origin', e.target.value);
                }}
                onFocus={() => originSuggestions.length > 0 && setShowOriginList(true)}
                onBlur={() => window.setTimeout(() => setShowOriginList(false), 150)}
                placeholder="Station name (e.g. Thrissur)"
                className={`${inputClass} col-span-2`}
              />
            </div>
            {showOriginList && originSuggestions.length > 0 ? (
              <ul className="absolute left-0 right-0 top-full mt-1 z-30 max-h-52 overflow-y-auto rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-md py-1">
                {originSuggestions.map((st) => (
                  <li key={st.code}>
                    <button
                      type="button"
                      onMouseDown={() => {
                        setOriginCode(st.code);
                        setOriginName(st.name);
                        setShowOriginList(false);
                        setSearchResult(null);
                      }}
                      className="w-full px-3 py-1.5 text-left text-[12px] hover:bg-light-secondary-container dark:hover:bg-dark-secondary-container"
                    >
                      <span className="font-mono font-semibold">{st.code}</span> · {st.name}
                      {st.state ? ` (${st.state})` : ''}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <div className="relative flex flex-col gap-1.5">
            <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Destination Station (exact code required)
            </span>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                aria-label="Destination station code"
                value={destCode}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
                  setDestCode(val);
                  setSearchResult(null);
                  handleStationQuery('dest', val);
                }}
                placeholder="Code e.g. ERS"
                className={`${inputClass} font-mono uppercase col-span-1`}
              />
              <input
                type="text"
                aria-label="Destination station name"
                value={destName}
                onChange={(e) => {
                  setDestName(e.target.value);
                  handleStationQuery('dest', e.target.value);
                }}
                onFocus={() => destSuggestions.length > 0 && setShowDestList(true)}
                onBlur={() => window.setTimeout(() => setShowDestList(false), 150)}
                placeholder="Station name (e.g. Ernakulam Jn)"
                className={`${inputClass} col-span-2`}
              />
            </div>
            {showDestList && destSuggestions.length > 0 ? (
              <ul className="absolute left-0 right-0 top-full mt-1 z-30 max-h-52 overflow-y-auto rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-md py-1">
                {destSuggestions.map((st) => (
                  <li key={st.code}>
                    <button
                      type="button"
                      onMouseDown={() => {
                        setDestCode(st.code);
                        setDestName(st.name);
                        setShowDestList(false);
                        setSearchResult(null);
                      }}
                      className="w-full px-3 py-1.5 text-left text-[12px] hover:bg-light-secondary-container dark:hover:bg-dark-secondary-container"
                    >
                      <span className="font-mono font-semibold">{st.code}</span> · {st.name}
                      {st.state ? ` (${st.state})` : ''}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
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
            disabled={isSearching}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container font-label text-[13px] font-semibold min-h-[38px] disabled:opacity-60"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            <span>{isSearching ? 'Searching trains…' : 'Search Trains'}</span>
          </button>

          <a
            href="https://www.irctc.co.in/nget/train-search"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onProviderOpened('IRCTC')}
            className="inline-flex items-center gap-1 font-label text-[12px] font-semibold text-light-primary dark:text-dark-primary hover:underline"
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
                status={
                  searchResult.state === 'connected'
                    ? searchResult.fareAvailabilitySupported
                      ? 'Available'
                      : 'Not checked'
                    : 'Provider unavailable'
                }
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
                    Re-enter exact stations ({searchResult.query.originCode} →{' '}
                    {searchResult.query.destCode}), date ({searchResult.query.travelDate}), passengers (
                    {searchResult.query.passengers}), class ({searchResult.query.classCode}), and quota (
                    {searchResult.query.quota}) directly on IRCTC.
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
                          {train.arrivalTime} · {train.destStation.code}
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
                    <span className="font-mono font-semibold tabular-nums">
                      Total {formatDurationMinutes(conn.totalDurationMinutes)}
                    </span>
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
