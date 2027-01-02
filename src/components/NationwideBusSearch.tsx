import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Bus,
  Clock,
  ExternalLink,
  Flag,
  Footprints,
  Navigation,
  RefreshCw,
  Route,
  Search,
} from 'lucide-react';
import { formatTimestamp } from '../data/tripData';
import {
  getTransitDepartures,
  getTransitLiveBuses,
  getTransitPlan,
  getTransitProviderStatus,
  searchTransitStops,
  searchTransitSystems,
} from '../services/transitClient';
import type {
  TransitBusesResponse,
  TransitDeparturesResponse,
  TransitPlanResponse,
  TransitStatusResponse,
  TransitStop,
  TransitStopsResponse,
  TransitSystem,
  TransitSystemsResponse,
} from '../types/transit';
import type { TripPlan } from '../types/travel';
import { sanitizeExternalUrl } from '../utils/providers';

interface NationwideBusSearchProps {
  activePlan: TripPlan;
  onReportIssue: (providerName: string, itemLabel: string) => void;
  onProviderOpened: (providerName: string) => void;
}

type TransitMode = 'departures' | 'plan' | 'buses';

const DOCS_URL = 'https://api.reclaim.city/docs/';

function formatAgeSeconds(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return 'Age unknown';
  if (seconds < 60) return `${Math.round(seconds)}s ago`;
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m ago`;
}

function TransitBadge({
  tone,
  children,
}: {
  tone: 'live' | 'timetable' | 'stale' | 'rate_limited' | 'error';
  children: string;
}) {
  const styles: Record<typeof tone, string> = {
    live: 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-primary dark:text-dark-primary border-light-primary/30 dark:border-dark-primary/30',
    timetable:
      'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant',
    stale:
      'bg-warning/15 dark:bg-dark-tertiary/20 text-warning dark:text-dark-tertiary border-warning/40 dark:border-dark-tertiary/40',
    rate_limited:
      'bg-warning/15 dark:bg-dark-tertiary/20 text-warning dark:text-dark-tertiary border-warning/40 dark:border-dark-tertiary/40',
    error:
      'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border-light-error/30 dark:border-dark-error/30',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded border font-label text-[11px] font-semibold whitespace-nowrap ${styles[tone]}`}
    >
      {children}
    </span>
  );
}

export function NationwideBusSearch({
  activePlan,
  onReportIssue,
  onProviderOpened,
}: NationwideBusSearchProps) {
  const [statusInfo, setStatusInfo] = useState<TransitStatusResponse | null>(null);

  // Step 1 — Network picker (never auto-select without explicit user choice)
  const [systemQuery, setSystemQuery] = useState(
    () => (activePlan.dest || activePlan.origin || '').trim()
  );
  const [systemsRes, setSystemsRes] = useState<TransitSystemsResponse | null>(null);
  const [isLoadingSystems, setIsLoadingSystems] = useState(false);
  const [selectedSystem, setSelectedSystem] = useState<TransitSystem | null>(null);
  const [mode, setMode] = useState<TransitMode>('departures');

  // Step 2A — Stop search & Departures
  const [stopQuery, setStopQuery] = useState('');
  const [stopsRes, setStopsRes] = useState<TransitStopsResponse | null>(null);
  const [isLoadingStops, setIsLoadingStops] = useState(false);
  const [selectedStop, setSelectedStop] = useState<TransitStop | null>(null);
  const [depTime, setDepTime] = useState('');
  const [depWindow, setDepWindow] = useState(60);
  const [depRoute, setDepRoute] = useState('');
  const [depTo, setDepTo] = useState('');
  const [depRes, setDepRes] = useState<TransitDeparturesResponse | null>(null);
  const [isLoadingDeps, setIsLoadingDeps] = useState(false);
  const [depError, setDepError] = useState<string | null>(null);

  // Step 2B — Plan A→B
  const [planFrom, setPlanFrom] = useState('');
  const [planTo, setPlanTo] = useState('');
  const [planTime, setPlanTime] = useState('');
  const [planArriveBy, setPlanArriveBy] = useState(false);
  const [planRes, setPlanRes] = useState<TransitPlanResponse | null>(null);
  const [isLoadingPlan, setIsLoadingPlan] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);

  // Step 2C — Live buses (manual refresh only; no background polling)
  const [busRouteFilter, setBusRouteFilter] = useState('');
  const [busIdFilter, setBusIdFilter] = useState('');
  const [busesRes, setBusesRes] = useState<TransitBusesResponse | null>(null);
  const [isLoadingBuses, setIsLoadingBuses] = useState(false);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void getTransitProviderStatus().then((res) => {
      if (active) setStatusInfo(res);
    });
    return () => {
      active = false;
    };
  }, []);

  // Update suggested search text when active trip changes, but do not auto-select a network
  useEffect(() => {
    const suggested = (activePlan.dest || activePlan.origin || '').trim();
    setSystemQuery(suggested);
  }, [activePlan.id, activePlan.dest, activePlan.origin]);

  const handleLoadSystems = async (e?: FormEvent) => {
    e?.preventDefault();
    setIsLoadingSystems(true);
    try {
      const res = await searchTransitSystems(systemQuery);
      if (mountedRef.current) setSystemsRes(res);
    } finally {
      if (mountedRef.current) setIsLoadingSystems(false);
    }
  };

  const handleSelectSystem = (sys: TransitSystem) => {
    setSelectedSystem(sys);
    setMode('departures');
    setStopQuery('');
    setStopsRes(null);
    setSelectedStop(null);
    setDepRes(null);
    setDepError(null);
    setPlanRes(null);
    setPlanError(null);
    setBusesRes(null);
    setBusRouteFilter('');
    setBusIdFilter('');
  };

  const handleSearchStops = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedSystem) return;
    if (stopQuery.trim().length < 2) {
      setDepError('Enter at least 2 characters of a bus stop name to search.');
      return;
    }
    setDepError(null);
    setIsLoadingStops(true);
    setStopsRes(null);
    setSelectedStop(null);
    setDepRes(null);
    try {
      const res = await searchTransitStops({
        system: selectedSystem.id,
        q: stopQuery.trim(),
        limit: 15,
      });
      if (mountedRef.current) setStopsRes(res);
    } finally {
      if (mountedRef.current) setIsLoadingStops(false);
    }
  };

  const handleLoadDepartures = async (stopObj?: TransitStop) => {
    if (!selectedSystem) return;
    const targetStop = stopObj ?? selectedStop;
    const stopKey = targetStop?.primaryStopId || targetStop?.name;
    if (!stopKey) {
      setDepError('Select a boardable bus stop from the list first.');
      return;
    }
    setDepError(null);
    setIsLoadingDeps(true);
    try {
      const clampedWindow = Math.max(15, Math.min(120, Math.round(depWindow || 60)));
      const res = await getTransitDepartures({
        system: selectedSystem.id,
        stop: stopKey,
        time: depTime.trim() || undefined,
        windowMinutes: clampedWindow,
        route: depRoute.trim() || undefined,
        to: depTo.trim() || undefined,
        limit: 20,
      });
      if (mountedRef.current) setDepRes(res);
    } finally {
      if (mountedRef.current) setIsLoadingDeps(false);
    }
  };

  const handleRunPlan = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedSystem) return;
    if (!planFrom.trim() || !planTo.trim()) {
      setPlanError('Enter both starting point and destination stop/area.');
      return;
    }
    if (planFrom.trim().toLowerCase() === planTo.trim().toLowerCase()) {
      setPlanError('Origin and destination must be different.');
      return;
    }
    setPlanError(null);
    setIsLoadingPlan(true);
    try {
      const res = await getTransitPlan({
        system: selectedSystem.id,
        from: planFrom.trim(),
        to: planTo.trim(),
        time: planTime.trim() || undefined,
        arriveBy: planArriveBy,
        max: 5,
      });
      if (mountedRef.current) setPlanRes(res);
    } finally {
      if (mountedRef.current) setIsLoadingPlan(false);
    }
  };

  const handleRefreshBuses = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!selectedSystem) return;
    setIsLoadingBuses(true);
    try {
      const res = await getTransitLiveBuses({
        system: selectedSystem.id,
        route: busRouteFilter.trim() || undefined,
        bus: busIdFilter.trim() || undefined,
        limit: 30,
      });
      if (mountedRef.current) setBusesRes(res);
    } finally {
      if (mountedRef.current) setIsLoadingBuses(false);
    }
  };

  const inputClass =
    'w-full rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-[13px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary';

  const selectedMapUrl = selectedSystem ? sanitizeExternalUrl(selectedSystem.mapUrl || '') : null;

  return (
    <section
      aria-labelledby="reclaim-bus-search-heading"
      className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-4"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <span className="w-8 h-8 rounded bg-light-secondary-container dark:bg-dark-secondary-container text-light-primary dark:text-dark-primary inline-flex items-center justify-center shrink-0">
            <Bus className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2
              id="reclaim-bus-search-heading"
              className="font-headline text-[16px] leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface"
            >
              City &amp; State Bus Search
            </h2>
            <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Powered by{' '}
              <a
                href={DOCS_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onProviderOpened('Reclaim.city')}
                className="text-light-primary dark:text-dark-primary font-semibold underline"
              >
                reclaim.city
              </a>{' '}
              (keyless open-data aggregator — not IRCTC or an official operator site). Weekday
              timetables; live tracking only where a network publishes feeds. No fares, seat counts,
              or booking.
            </p>
          </div>
        </div>
        <div className="shrink-0">
          <TransitBadge
            tone={
              statusInfo?.state === 'rate_limited'
                ? 'rate_limited'
                : statusInfo?.state === 'error'
                  ? 'error'
                  : 'timetable'
            }
          >
            {statusInfo?.state === 'rate_limited'
              ? 'Rate limited'
              : statusInfo?.state === 'error'
                ? 'Unavailable'
                : statusInfo?.systemsCount
                  ? `${statusInfo.systemsCount} networks`
                  : 'Timetable / Live'}
          </TransitBadge>
        </div>
      </div>

      {/* Step 1: Pick a transit network */}
      <div className="flex flex-col gap-2.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
            Step 1 — Choose a city or state bus network
          </span>
          {selectedSystem ? (
            <button
              type="button"
              onClick={() => setSelectedSystem(null)}
              className="font-label text-[11px] font-semibold text-light-primary dark:text-dark-primary hover:underline"
            >
              Change network
            </button>
          ) : null}
        </div>

        {!selectedSystem ? (
          <>
            <form onSubmit={handleLoadSystems} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                aria-label="Search bus networks by city, state, or operator"
                value={systemQuery}
                onChange={(e) => setSystemQuery(e.target.value)}
                placeholder="Search city, state, or operator (e.g. Chennai, BMTC, Delhi)"
                className={inputClass}
              />
              <button
                type="submit"
                disabled={isLoadingSystems}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container font-label text-[12px] font-semibold whitespace-nowrap disabled:opacity-60"
              >
                <Search className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isLoadingSystems ? 'Loading…' : 'Find Networks'}</span>
              </button>
            </form>

            {systemsRes ? (
              systemsRes.state === 'connected' ? (
                systemsRes.systems.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    <p className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Showing {systemsRes.systems.length} of {systemsRes.totalCatalogCount} catalog
                      networks ({systemsRes.liveSystemsCount} with live tracking) · Checked{' '}
                      {formatTimestamp(systemsRes.checkedAt)}. Select a network explicitly to search.
                    </p>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                      {systemsRes.systems.map((sys) => (
                        <li key={sys.id}>
                          <button
                            type="button"
                            onClick={() => handleSelectSystem(sys)}
                            className="w-full h-full text-left rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high hover:border-light-primary dark:hover:border-dark-primary p-2.5 flex flex-col gap-1 transition-colors"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-title text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                                {sys.name}
                              </span>
                              <TransitBadge
                                tone={sys.liveBuses || sys.liveArrivals ? 'live' : 'timetable'}
                              >
                                {sys.liveBuses
                                  ? 'Live buses'
                                  : sys.liveArrivals
                                    ? 'Live arrivals'
                                    : 'Timetable only'}
                              </TransitBadge>
                            </div>
                            <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {[sys.city, sys.state].filter(Boolean).join(', ') || sys.id} ·{' '}
                              <span className="font-mono">{sys.id}</span>
                            </span>
                            <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {sys.coverageLabel}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    No bus networks matched &ldquo;{systemsRes.query}&rdquo;. Try a different city
                    or state name, or leave blank to browse the full catalog.
                  </p>
                )
              ) : (
                <div
                  role="alert"
                  className="rounded p-2.5 bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-body text-[12px] flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{systemsRes.message}</span>
                </div>
              )
            ) : null}
          </>
        ) : (
          /* Selected network attribution banner */
          <div className="flex flex-col gap-1.5 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant/70 dark:border-dark-outline-variant/70 p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-title text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {selectedSystem.name}
                </span>
                <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {selectedSystem.id}
                </span>
              </div>
              <TransitBadge
                tone={
                  selectedSystem.liveBuses || selectedSystem.liveArrivals ? 'live' : 'timetable'
                }
              >
                {selectedSystem.liveBuses
                  ? 'Live buses + timetable'
                  : selectedSystem.liveArrivals
                    ? 'Live arrivals + timetable'
                    : 'Timetable only'}
              </TransitBadge>
            </div>
            <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Bus data: <strong>{selectedSystem.name}</strong>, via{' '}
              <a
                href={DOCS_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onProviderOpened('Reclaim.city')}
                className="text-light-primary dark:text-dark-primary underline font-semibold"
              >
                reclaim.city
              </a>
              . {selectedSystem.coverageLabel}. Independent open-data feed (weekday timetable; no
              fares, seats, or booking).
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px]">
              {selectedMapUrl ? (
                <a
                  href={selectedMapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onProviderOpened('Reclaim.city')}
                  className="inline-flex items-center gap-1 font-label font-semibold text-light-primary dark:text-dark-primary hover:underline"
                >
                  <span>View map on Reclaim.city</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              ) : null}
              <a
                href={DOCS_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onProviderOpened('Reclaim.city')}
                className="inline-flex items-center gap-1 font-label font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant hover:underline"
              >
                <span>API Docs</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            </div>
          </div>
        )}
      </div>

      {/* Mode tabs when a network is selected */}
      {selectedSystem ? (
        <div className="flex flex-col gap-3">
          <div
            role="tablist"
            aria-label="Bus search modes"
            className="flex flex-wrap gap-1.5 border-b border-light-outline-variant dark:border-dark-outline-variant pb-2"
          >
            {(
              [
                { id: 'departures', label: 'Stop Departures', icon: Clock },
                { id: 'plan', label: 'Plan A → B', icon: Route },
                { id: 'buses', label: 'Live Buses', icon: Navigation },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setMode(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded font-label text-[12px] font-semibold border transition-colors ${
                    isActive
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/60'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Step 2A: Stop Search & Departures */}
          {mode === 'departures' ? (
            <div className="flex flex-col gap-3">
              <form onSubmit={handleSearchStops} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  aria-label="Search bus stop name"
                  value={stopQuery}
                  onChange={(e) => setStopQuery(e.target.value)}
                  placeholder="Search boardable bus stop (e.g. Tambaram, Majestic, Koyambedu)"
                  className={inputClass}
                />
                <button
                  type="submit"
                  disabled={isLoadingStops}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[12px] font-semibold whitespace-nowrap disabled:opacity-60"
                >
                  <Search className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isLoadingStops ? 'Searching…' : 'Search Stops'}</span>
                </button>
              </form>

              {/* Optional departure filters */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-semibold">Time (IST, optional)</span>
                  <input
                    type="time"
                    value={depTime}
                    onChange={(e) => setDepTime(e.target.value)}
                    className={`${inputClass} py-1.5 font-mono text-[12px]`}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-semibold">Window (min)</span>
                  <input
                    type="number"
                    min={15}
                    max={120}
                    value={depWindow}
                    onChange={(e) =>
                      setDepWindow(Math.max(15, Math.min(120, parseInt(e.target.value, 10) || 60)))
                    }
                    className={`${inputClass} py-1.5 font-mono text-[12px]`}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-semibold">Route filter</span>
                  <input
                    type="text"
                    value={depRoute}
                    onChange={(e) => setDepRoute(e.target.value)}
                    placeholder="e.g. 21G"
                    className={`${inputClass} py-1.5 text-[12px]`}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-semibold">Towards filter</span>
                  <input
                    type="text"
                    value={depTo}
                    onChange={(e) => setDepTo(e.target.value)}
                    placeholder="e.g. Broadway"
                    className={`${inputClass} py-1.5 text-[12px]`}
                  />
                </label>
              </div>

              {depError ? (
                <p
                  role="alert"
                  className="rounded px-3 py-2 bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-[12px] font-semibold"
                >
                  {depError}
                </p>
              ) : null}

              {/* Stop picker results */}
              {stopsRes ? (
                stopsRes.state === 'connected' ? (
                  <div className="flex flex-col gap-2">
                    <p className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {stopsRes.stops.length} boardable stop
                      {stopsRes.stops.length === 1 ? '' : 's'} found
                      {stopsRes.excludedLandmarksCount > 0
                        ? ` (${stopsRes.excludedLandmarksCount} non-boardable landmark${stopsRes.excludedLandmarksCount === 1 ? '' : 's'} excluded)`
                        : ''}{' '}
                      · Select a stop to load departures.
                    </p>
                    {stopsRes.stops.length > 0 ? (
                      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                        {stopsRes.stops.map((st) => {
                          const isChosen = selectedStop?.primaryStopId === st.primaryStopId;
                          return (
                            <li key={st.primaryStopId}>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedStop(st);
                                  void handleLoadDepartures(st);
                                }}
                                className={`w-full text-left rounded border p-2 flex flex-col gap-0.5 ${
                                  isChosen
                                    ? 'border-light-primary dark:border-dark-primary bg-light-secondary-container/40 dark:bg-dark-secondary-container/40'
                                    : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container hover:border-light-primary/60'
                                }`}
                              >
                                <span className="font-title text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                                  {st.name}
                                </span>
                                <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                  ID: {st.primaryStopId}
                                  {st.routesCount ? ` · ${st.routesCount} routes` : ''}
                                </span>
                                {st.routes.length > 0 ? (
                                  <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                                    Routes: {st.routes.slice(0, 8).join(', ')}
                                  </span>
                                ) : null}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        No boardable stops matched &ldquo;{stopQuery}&rdquo; in {selectedSystem.name}
                        . Try a shorter stop name.
                      </p>
                    )}
                  </div>
                ) : (
                  <div
                    role="alert"
                    className="rounded p-2.5 bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-body text-[12px]"
                  >
                    {stopsRes.message}
                  </div>
                )
              ) : null}

              {/* Departures response */}
              {isLoadingDeps ? (
                <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Loading departures for {selectedStop?.name || 'selected stop'}…
                </p>
              ) : depRes ? (
                depRes.state === 'connected' ? (
                  <div className="flex flex-col gap-3 pt-2 border-t border-light-outline-variant/70 dark:border-dark-outline-variant/70">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-title text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                          {depRes.stop.name}
                        </p>
                        <p className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Window: {depRes.time.from}
                          {depRes.time.to ? ` – ${depRes.time.to}` : ''} ({depRes.time.timezone})
                          {depRes.time.dayNote ? ` · ${depRes.time.dayNote}` : ''} · Fetched{' '}
                          {formatTimestamp(depRes.fetchedAt)}
                          {depRes.cached ? ' (cached)' : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleLoadDepartures()}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container font-label text-[11px] font-semibold"
                      >
                        <RefreshCw className="w-3 h-3" aria-hidden="true" />
                        <span>Refresh</span>
                      </button>
                    </div>

                    {/* Prominent provider stop warnings */}
                    {depRes.stop.warnings.length > 0 ? (
                      <div
                        role="alert"
                        className="rounded border border-warning/40 dark:border-dark-tertiary/40 bg-warning/10 dark:bg-dark-tertiary/15 p-2.5 flex items-start gap-2 text-[12px] text-light-on-surface dark:text-dark-on-surface"
                      >
                        <AlertCircle
                          className="w-4 h-4 shrink-0 mt-0.5 text-warning dark:text-dark-tertiary"
                          aria-hidden="true"
                        />
                        <div className="flex flex-col gap-0.5">
                          {depRes.stop.warnings.map((w, idx) => (
                            <p key={idx}>{w}</p>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {/* Strictly separate LIVE predictions block */}
                    <div className="flex flex-col gap-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-headline text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                          Live predictions (provider estimate)
                        </h3>
                        {depRes.live.supported ? (
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              Feed: {formatAgeSeconds(depRes.live.feedAgeSeconds)}
                            </span>
                            <TransitBadge tone={depRes.live.isStale ? 'stale' : 'live'}>
                              {depRes.live.isStale ? 'Stale feed' : 'Live feed'}
                            </TransitBadge>
                          </div>
                        ) : (
                          <TransitBadge tone="timetable">Timetable only</TransitBadge>
                        )}
                      </div>

                      {!depRes.live.supported ? (
                        <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Live tracking not available for this network — timetable only.
                        </p>
                      ) : depRes.live.predictions.length > 0 ? (
                        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {depRes.live.predictions.map((pred) => {
                            const safeUrl = sanitizeExternalUrl(pred.mapUrl || '');
                            return (
                              <li
                                key={pred.id}
                                className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-2.5 flex flex-col gap-1 text-[12px]"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <span className="font-title font-semibold text-light-on-surface dark:text-dark-on-surface">
                                    Route {pred.route}
                                    {pred.towards ? ` → ${pred.towards}` : ''}
                                  </span>
                                  <span className="font-mono font-semibold tabular-nums whitespace-nowrap">
                                    {pred.inMinutes !== null ? `in ${pred.inMinutes}m` : pred.at}
                                  </span>
                                </div>
                                <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                  Est. {pred.at}
                                  {pred.delayMinutes !== null
                                    ? ` · Delay ${pred.delayMinutes >= 0 ? `+${pred.delayMinutes}` : pred.delayMinutes}m`
                                    : ''}
                                  {pred.bus ? ` · Bus ${pred.bus}` : ''}
                                  {pred.plate ? ` (${pred.plate})` : ''}
                                </span>
                                <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
                                  <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                    Provider estimate · no fare/seat info
                                  </span>
                                  {safeUrl ? (
                                    <a
                                      href={safeUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={() => onProviderOpened('Reclaim.city')}
                                      className="inline-flex items-center gap-1 font-label font-semibold text-light-primary dark:text-dark-primary hover:underline"
                                    >
                                      <span>{pred.mapLinkLabel}</span>
                                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                                    </a>
                                  ) : null}
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {depRes.live.note || 'No live arrival predictions returned right now.'}
                        </p>
                      )}
                    </div>

                    {/* Strictly separate WEEKDAY TIMETABLE block */}
                    <div className="flex flex-col gap-2 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                      <h3 className="font-headline text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                        Weekday timetable
                      </h3>
                      {depRes.timetable && depRes.timetable.routes.length > 0 ? (
                        <div className="overflow-x-auto rounded border border-light-outline-variant dark:border-dark-outline-variant">
                          <table className="w-full text-left text-[12px]">
                            <thead className="bg-light-surface-container-high dark:bg-dark-surface-container-high font-label text-[11px] font-semibold">
                              <tr>
                                <th className="px-2.5 py-1.5">Route</th>
                                <th className="px-2.5 py-1.5">Towards</th>
                                <th className="px-2.5 py-1.5">First / Last</th>
                                <th className="px-2.5 py-1.5 text-right">Deps</th>
                                <th className="px-2.5 py-1.5 text-right">Freq</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-light-outline-variant/50 dark:divide-dark-outline-variant/50">
                              {depRes.timetable.routes.map((row) => (
                                <tr key={row.id}>
                                  <td className="px-2.5 py-1.5 font-mono font-semibold">
                                    {row.route}
                                  </td>
                                  <td className="px-2.5 py-1.5">{row.towards || '—'}</td>
                                  <td className="px-2.5 py-1.5 font-mono tabular-nums">
                                    {row.firstDeparture}
                                    {row.lastDeparture ? ` – ${row.lastDeparture}` : ''}
                                  </td>
                                  <td className="px-2.5 py-1.5 font-mono tabular-nums text-right">
                                    {row.departuresCount ?? '—'}
                                  </td>
                                  <td className="px-2.5 py-1.5 font-mono tabular-nums text-right">
                                    {row.everyMinutes ? `~${row.everyMinutes}m` : '—'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          No scheduled weekday timetable entries returned for this time window.
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div
                    role="alert"
                    className="rounded p-3 bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-body text-[12px]"
                  >
                    {depRes.message}
                  </div>
                )
              ) : null}
            </div>
          ) : null}

          {/* Step 2B: Timetable Journey Planner (A → B) */}
          {mode === 'plan' ? (
            <div className="flex flex-col gap-3">
              <form onSubmit={handleRunPlan} className="flex flex-col gap-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[11px] font-semibold">From stop or area</span>
                    <input
                      type="text"
                      value={planFrom}
                      onChange={(e) => setPlanFrom(e.target.value)}
                      placeholder="e.g. Tambaram"
                      className={inputClass}
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[11px] font-semibold">To stop or area</span>
                    <input
                      type="text"
                      value={planTo}
                      onChange={(e) => setPlanTo(e.target.value)}
                      placeholder="e.g. T Nagar"
                      className={inputClass}
                    />
                  </label>
                </div>
                <div className="flex flex-wrap items-end gap-2.5">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[11px] font-semibold">
                      Time (IST, optional)
                    </span>
                    <input
                      type="time"
                      value={planTime}
                      onChange={(e) => setPlanTime(e.target.value)}
                      className={`${inputClass} py-1.5 font-mono text-[12px] w-36`}
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 font-label text-[12px] pb-2">
                    <input
                      type="checkbox"
                      checked={planArriveBy}
                      onChange={(e) => setPlanArriveBy(e.target.checked)}
                    />
                    <span>Arrive by this time</span>
                  </label>
                  <button
                    type="submit"
                    disabled={isLoadingPlan}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[12px] font-semibold disabled:opacity-60"
                  >
                    <Route className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isLoadingPlan ? 'Planning…' : 'Plan Journey'}</span>
                  </button>
                </div>
              </form>

              {planError ? (
                <p
                  role="alert"
                  className="rounded px-3 py-2 bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-[12px] font-semibold"
                >
                  {planError}
                </p>
              ) : null}

              {planRes ? (
                planRes.state === 'connected' ? (
                  <div className="flex flex-col gap-3 pt-2 border-t border-light-outline-variant/70 dark:border-dark-outline-variant/70">
                    <div className="flex flex-col gap-1">
                      <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        <strong>{planRes.scheduleLabel}</strong> · Fetched{' '}
                        {formatTimestamp(planRes.fetchedAt)}
                        {planRes.cached ? ' (cached)' : ''}
                      </p>
                      {planRes.from ? (
                        <p className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          From: <strong>{planRes.from.name}</strong>
                          {planRes.from.alsoMatched.length > 0
                            ? ` (also matched: ${planRes.from.alsoMatched.join(', ')})`
                            : ''}
                          {' · '}To: <strong>{planRes.to?.name || planTo}</strong>
                          {planRes.to && planRes.to.alsoMatched.length > 0
                            ? ` (also matched: ${planRes.to.alsoMatched.join(', ')})`
                            : ''}
                        </p>
                      ) : null}
                    </div>

                    {planRes.options.length > 0 ? (
                      <div className="flex flex-col gap-2.5">
                        {planRes.options.map((opt) => (
                          <article
                            key={opt.id}
                            className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-3 flex flex-col gap-2 text-[12px]"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-title font-semibold text-light-on-surface dark:text-dark-on-surface">
                                {opt.leave} → {opt.arrive}
                                {opt.totalMinutes !== null ? ` (${opt.totalMinutes} min)` : ''}
                                {opt.changes !== null
                                  ? ` · ${opt.changes === 0 ? 'Direct' : `${opt.changes} transfer${opt.changes === 1 ? '' : 's'}`}`
                                  : ''}
                              </span>
                              <TransitBadge tone="timetable">Timetable only</TransitBadge>
                            </div>
                            <p className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {opt.rideMinutes !== null ? `Ride ${opt.rideMinutes}m` : ''}
                              {opt.walkMinutes !== null ? ` · Walk ${opt.walkMinutes}m` : ''}
                              {opt.waitMinutes !== null ? ` · Wait ${opt.waitMinutes}m` : ''}
                            </p>
                            <ul className="flex flex-col gap-1.5">
                              {opt.legs.map((leg, i) =>
                                leg.kind === 'walk' ? (
                                  <li
                                    key={i}
                                    className="flex items-center gap-2 text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant"
                                  >
                                    <Footprints className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                    <span>
                                      Walk
                                      {leg.walkMinutes !== null ? ` ${leg.walkMinutes} min` : ''}
                                      {leg.walkMeters !== null ? ` (${leg.walkMeters} m)` : ''}
                                    </span>
                                  </li>
                                ) : (
                                  <li
                                    key={i}
                                    className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-2 flex flex-col gap-0.5"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="font-semibold">
                                        Bus {leg.bus}
                                        {leg.towards ? ` → ${leg.towards}` : ''}
                                      </span>
                                      {leg.everyMinutes ? (
                                        <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                          ~every {leg.everyMinutes}m
                                        </span>
                                      ) : null}
                                    </div>
                                    <span className="font-mono text-[11px]">
                                      {leg.boardAt} {leg.board}
                                      {leg.boardStopId ? ` (${leg.boardStopId})` : ''} →{' '}
                                      {leg.arriveAt} {leg.alight}
                                      {leg.alightStopId ? ` (${leg.alightStopId})` : ''}
                                    </span>
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                      <span>
                                        {leg.stopsCount !== null ? `${leg.stopsCount} stops` : ''}
                                      </span>
                                      {sanitizeExternalUrl(leg.mapUrl || '') ? (
                                        <a
                                          href={sanitizeExternalUrl(leg.mapUrl || '')!}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          onClick={() => onProviderOpened('Reclaim.city')}
                                          className="inline-flex items-center gap-1 font-label font-semibold text-light-primary dark:text-dark-primary hover:underline"
                                        >
                                          <span>{leg.mapLinkLabel}</span>
                                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                                        </a>
                                      ) : null}
                                    </div>
                                  </li>
                                )
                              )}
                            </ul>
                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={() =>
                                  onReportIssue(
                                    'Reclaim.city',
                                    `${selectedSystem.id} plan ${opt.leave}-${opt.arrive}`
                                  )
                                }
                                className="inline-flex items-center gap-1 font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error"
                              >
                                <Flag className="w-3 h-3" aria-hidden="true" />
                                <span>Report</span>
                              </button>
                            </div>
                          </article>
                        ))}
                      </div>
                    ) : (
                      <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        No timetable journey options found. Try checking the selected network, stop
                        spellings, or departure time.
                      </p>
                    )}
                  </div>
                ) : (
                  <div
                    role="alert"
                    className="rounded p-3 bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-body text-[12px]"
                  >
                    {planRes.message}
                  </div>
                )
              ) : null}
            </div>
          ) : null}

          {/* Step 2C: Live Buses (manual refresh only; gated by liveBuses) */}
          {mode === 'buses' ? (
            !selectedSystem.liveBuses ? (
              <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-3 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Live tracking not available for this network — timetable only.
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <form
                  onSubmit={handleRefreshBuses}
                  className="flex flex-wrap items-end gap-2"
                >
                  <label className="flex flex-col gap-1 flex-1 min-w-[140px]">
                    <span className="font-label text-[11px] font-semibold">Route (optional)</span>
                    <input
                      type="text"
                      value={busRouteFilter}
                      onChange={(e) => setBusRouteFilter(e.target.value)}
                      placeholder="e.g. 21G"
                      className={`${inputClass} py-1.5 text-[12px]`}
                    />
                  </label>
                  <label className="flex flex-col gap-1 flex-1 min-w-[140px]">
                    <span className="font-label text-[11px] font-semibold">
                      Bus ID / Plate (optional)
                    </span>
                    <input
                      type="text"
                      value={busIdFilter}
                      onChange={(e) => setBusIdFilter(e.target.value)}
                      placeholder="e.g. TN01"
                      className={`${inputClass} py-1.5 text-[12px]`}
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={isLoadingBuses}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[12px] font-semibold disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isLoadingBuses ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{isLoadingBuses ? 'Refreshing…' : 'Refresh live positions'}</span>
                  </button>
                </form>

                {busesRes ? (
                  busesRes.state === 'connected' ? (
                    <div className="flex flex-col gap-2.5 pt-2 border-t border-light-outline-variant/70 dark:border-dark-outline-variant/70">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                        <span className="font-body text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {busesRes.matched} bus{busesRes.matched === 1 ? '' : 'es'} matched · Feed:{' '}
                          {formatAgeSeconds(busesRes.feedAgeSeconds)} · Fetched{' '}
                          {formatTimestamp(busesRes.fetchedAt)}
                          {busesRes.cached ? ' (cached)' : ''}
                        </span>
                        <TransitBadge tone={busesRes.isStale ? 'stale' : 'live'}>
                          {busesRes.isStale ? 'Stale feed' : 'Live positions'}
                        </TransitBadge>
                      </div>
                      {busesRes.note ? (
                        <p className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {busesRes.note}
                        </p>
                      ) : null}
                      {busesRes.buses.length > 0 ? (
                        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {busesRes.buses.map((b) => {
                            const safeUrl = sanitizeExternalUrl(b.mapUrl || '');
                            return (
                              <li
                                key={b.id}
                                className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-2.5 flex flex-col gap-1 text-[12px]"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <span className="font-title font-semibold">
                                    {b.route ? `Route ${b.route}` : 'Route unassigned'}
                                  </span>
                                  {b.isStale ? (
                                    <TransitBadge tone="stale">Stale fix</TransitBadge>
                                  ) : (
                                    <TransitBadge tone="live">Active fix</TransitBadge>
                                  )}
                                </div>
                                <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                  {b.bus ? `Bus ${b.bus}` : ''}
                                  {b.plate ? ` · ${b.plate}` : ''}
                                  {b.bus || b.plate ? ' · ' : ''}
                                  Fix: {formatAgeSeconds(b.fixAgeSeconds)}
                                </span>
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                    Occupancy &amp; fare: Not available
                                  </span>
                                  {safeUrl ? (
                                    <a
                                      href={safeUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={() => onProviderOpened('Reclaim.city')}
                                      className="inline-flex items-center gap-1 font-label font-semibold text-light-primary dark:text-dark-primary hover:underline"
                                    >
                                      <span>{b.mapLinkLabel}</span>
                                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                                    </a>
                                  ) : null}
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          No matching active buses returned by {selectedSystem.name} right now.
                        </p>
                      )}
                    </div>
                  ) : busesRes.state === 'live_not_supported' ? (
                    <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-3 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {busesRes.message}
                    </div>
                  ) : (
                    <div
                      role="alert"
                      className="rounded p-3 bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-body text-[12px]"
                    >
                      {busesRes.message}
                    </div>
                  )
                ) : (
                  <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Tap &ldquo;Refresh live positions&rdquo; to request current GPS fixes from{' '}
                    {selectedSystem.name}. RoamLedger does not poll in the background.
                  </p>
                )}
              </div>
            )
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
