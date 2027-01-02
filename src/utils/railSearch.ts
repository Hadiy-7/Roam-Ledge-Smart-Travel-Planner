import type {
  DayOfWeekShort,
  PaginatedRailResults,
  RailClassCode,
  RailConnectionItinerary,
  RailDepartureWindow,
  RailDirectTrainResult,
  RailFareAvailability,
  RailJourneyResult,
  RailQuotaCode,
  RailSearchFilters,
  RailStation,
  RailTrainSchedule,
} from '../types/rail.ts';

export const RAIL_CLASS_LABELS: Record<RailClassCode, string> = {
  '1A': 'AC First Class (1A)',
  '2A': 'AC 2 Tier (2A)',
  '3A': 'AC 3 Tier (3A)',
  '3E': 'AC 3 Economy (3E)',
  SL: 'Sleeper (SL)',
  CC: 'AC Chair Car (CC)',
  EC: 'Executive Chair (EC)',
  '2S': 'Second Sitting (2S)',
  FC: 'First Class (FC)',
  GN: 'Unreserved (GN)',
};

export const RAIL_QUOTA_LABELS: Record<RailQuotaCode, string> = {
  GN: 'General (GN)',
  TQ: 'Tatkal (TQ)',
  LD: 'Ladies (LD)',
  SS: 'Lower Berth / Senior (SS)',
  PT: 'Premium Tatkal (PT)',
  HP: 'Divyangjan (HP)',
};

const JS_DAY_TO_SHORT: DayOfWeekShort[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const STATION_CODE_REGEX = /^[A-Z0-9]{1,6}$/;
export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isValidStationCode(code: string): boolean {
  return STATION_CODE_REGEX.test(code.trim().toUpperCase());
}

export function isValidIsoDate(dateStr: string): boolean {
  if (!ISO_DATE_REGEX.test(dateStr)) return false;
  const parsed = Date.parse(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsed)) return false;
  return new Date(parsed).toISOString().slice(0, 10) === dateStr;
}

export function getDayOfWeekShort(isoDate: string): DayOfWeekShort | null {
  if (!isValidIsoDate(isoDate)) return null;
  const dt = new Date(`${isoDate}T00:00:00Z`);
  return JS_DAY_TO_SHORT[dt.getUTCDay()] || null;
}

export function addDaysIso(isoDate: string, days: number): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  const dt = new Date(`${isoDate}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function parseTimeToMinutes(hhmm: string | null | undefined): number | null {
  if (!hhmm) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  if (hours < 0 || hours > 23 || mins < 0 || mins > 59) return null;
  return hours * 60 + mins;
}

export function formatDurationMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/**
 * Searches a nationwide station directory without silently substituting nearby stations.
 * Prioritizes exact station code matches, then code prefix, name prefix, and substring.
 */
export function searchStationsByQuery(
  directory: RailStation[],
  query: string,
  limit = 12
): RailStation[] {
  const cleaned = query.trim();
  if (!cleaned) return directory.slice(0, Math.max(1, limit));

  const upper = cleaned.toUpperCase();
  const lower = cleaned.toLowerCase();

  const scored: Array<{ station: RailStation; score: number }> = [];
  for (const station of directory) {
    const codeUpper = station.code.toUpperCase();
    const nameLower = station.name.toLowerCase();

    let score = -1;
    if (codeUpper === upper) {
      score = 0;
    } else if (codeUpper.startsWith(upper)) {
      score = 1;
    } else if (nameLower === lower) {
      score = 2;
    } else if (nameLower.startsWith(lower)) {
      score = 3;
    } else if (nameLower.includes(lower)) {
      score = 4;
    } else if (station.state && station.state.toLowerCase().includes(lower)) {
      score = 5;
    }

    if (score >= 0) {
      scored.push({ station, score });
    }
  }

  scored.sort((a, b) => a.score - b.score || a.station.name.localeCompare(b.station.name));
  return scored.slice(0, Math.max(1, limit)).map((item) => item.station);
}

/**
 * Resolves only an exact station code or exact station name match from the directory.
 * Returns null if missing or ambiguous — never silently substitutes another nearby station.
 */
export function resolveExactStation(
  directory: RailStation[],
  input: string
): RailStation | null {
  const cleaned = input.trim();
  if (!cleaned) return null;

  const upper = cleaned.toUpperCase();
  const byCode = directory.find((s) => s.code.toUpperCase() === upper);
  if (byCode) return byCode;

  const lower = cleaned.toLowerCase();
  const byName = directory.filter((s) => s.name.toLowerCase() === lower);
  if (byName.length === 1) return byName[0];

  return null;
}

export function createUncheckedAvailability(
  classCode: RailClassCode,
  quota: RailQuotaCode
): RailFareAvailability {
  return {
    classCode,
    quota,
    status: 'Not checked',
    availabilityLabel: 'Not checked',
    fareTotal: null,
    taxesAndFees: null,
    checkedAt: null,
    expiresAt: null,
    sourceUrl: null,
  };
}

export function doesTrainOperateOnDate(
  train: Pick<RailTrainSchedule, 'runsOnDays' | 'effectiveFrom' | 'effectiveTo' | 'cancelledDates'>,
  boardingDate: string
): { operates: boolean; label: string } {
  const day = getDayOfWeekShort(boardingDate);
  if (!day) {
    return { operates: false, label: 'Invalid travel date' };
  }
  if (train.cancelledDates?.includes(boardingDate)) {
    return { operates: false, label: `Cancelled on ${boardingDate}` };
  }
  if (train.effectiveFrom && boardingDate < train.effectiveFrom) {
    return { operates: false, label: `Service starts ${train.effectiveFrom}` };
  }
  if (train.effectiveTo && boardingDate > train.effectiveTo) {
    return { operates: false, label: `Service ended ${train.effectiveTo}` };
  }
  if (!train.runsOnDays.includes(day)) {
    return {
      operates: false,
      label: `Does not run on ${day} (runs ${train.runsOnDays.join(', ')})`,
    };
  }
  return { operates: true, label: `Operates on ${day} (${boardingDate})` };
}

/**
 * Dynamically searches every train timetable to find direct trains that stop at BOTH
 * originCode and destCode in exact forward order (originIndex < destIndex).
 * Works across any station pair in the supplied directory without hard-coded routes.
 */
export function findDirectTrainsFromTimetables(
  trains: RailTrainSchedule[],
  originCode: string,
  destCode: string,
  travelDate: string,
  requestedClass: RailClassCode | 'all' = 'all',
  requestedQuota: RailQuotaCode = 'GN',
  nowMs: number = Date.now()
): RailDirectTrainResult[] {
  const origUpper = originCode.trim().toUpperCase();
  const destUpper = destCode.trim().toUpperCase();
  if (!origUpper || !destUpper || origUpper === destUpper) {
    return [];
  }

  const results: RailDirectTrainResult[] = [];

  for (const train of trains) {
    const originIdx = train.stops.findIndex(
      (s) => s.stationCode.toUpperCase() === origUpper && s.departureTime !== null
    );
    if (originIdx === -1) continue;

    const destIdx = train.stops.findIndex(
      (s, idx) =>
        idx > originIdx && s.stationCode.toUpperCase() === destUpper && s.arrivalTime !== null
    );
    if (destIdx === -1) continue;

    const originStop = train.stops[originIdx];
    const destStop = train.stops[destIdx];
    const depMins = parseTimeToMinutes(originStop.departureTime);
    const arrMins = parseTimeToMinutes(destStop.arrivalTime);
    if (depMins === null || arrMins === null) continue;

    const relativeDayOffset = Math.max(0, destStop.dayOffset - originStop.dayOffset);
    const durationMinutes = relativeDayOffset * 1440 + arrMins - depMins;
    if (durationMinutes <= 0) continue;

    // Train's origin-station run date = boarding date minus boarding stop's dayOffset
    const trainRunOriginDate = addDaysIso(travelDate, -originStop.dayOffset);
    const op = doesTrainOperateOnDate(train, trainRunOriginDate);

    const arrivalDate = addDaysIso(travelDate, relativeDayOffset);
    const segmentStops = train.stops.slice(originIdx, destIdx + 1);
    const distanceKm =
      typeof originStop.distanceKm === 'number' && typeof destStop.distanceKm === 'number'
        ? Math.max(0, Math.round(destStop.distanceKm - originStop.distanceKm))
        : null;

    const targetClass: RailClassCode =
      requestedClass !== 'all' && train.classes.includes(requestedClass)
        ? requestedClass
        : train.classes[0] || 'SL';

    const freshAvailabilityList: RailFareAvailability[] = (train.fareAvailability || []).map(
      (entry) => {
        if (!entry.expiresAt || !entry.checkedAt) {
          return { ...entry, status: 'Not checked', availabilityLabel: 'Not checked' };
        }
        const expMs = Date.parse(entry.expiresAt);
        if (Number.isNaN(expMs) || nowMs >= expMs) {
          return { ...entry, status: 'Stale', availabilityLabel: 'Stale—recheck with provider' };
        }
        return entry;
      }
    );

    const selectedClassAvailability =
      freshAvailabilityList.find(
        (a) => a.classCode === targetClass && a.quota === requestedQuota
      ) || createUncheckedAvailability(targetClass, requestedQuota);

    results.push({
      kind: 'direct',
      id: `direct-${train.trainNumber}-${origUpper}-${destUpper}-${travelDate}`,
      trainNumber: train.trainNumber,
      trainName: train.trainName,
      trainType: train.trainType,
      originStation: {
        code: originStop.stationCode.toUpperCase(),
        name: originStop.stationName,
      },
      destStation: {
        code: destStop.stationCode.toUpperCase(),
        name: destStop.stationName,
      },
      departureTime: originStop.departureTime!,
      arrivalTime: destStop.arrivalTime!,
      departureDate: travelDate,
      arrivalDate,
      arrivalDayOffset: relativeDayOffset,
      durationMinutes,
      distanceKm,
      runsOnDays: train.runsOnDays,
      operatesOnDate: op.operates,
      operatingStatusLabel: op.label,
      stopsCount: segmentStops.length,
      segmentStops,
      classes: train.classes,
      selectedClassAvailability,
      allAvailability: freshAvailabilityList,
      sourceName: train.sourceName,
      sourceUrl: train.sourceUrl,
      checkedAt: train.checkedAt,
    });
  }

  return results.sort(
    (a, b) =>
      (parseTimeToMinutes(a.departureTime) ?? 0) - (parseTimeToMinutes(b.departureTime) ?? 0)
  );
}

/**
 * Accepts ONLY provider-verified connecting itineraries with matching transfer station,
 * positive transfer buffer, and exact origin/destination station codes.
 * Never fabricates or guesses connections.
 */
export function validateConnectionItineraries(
  candidates: RailConnectionItinerary[],
  originCode: string,
  destCode: string
): RailConnectionItinerary[] {
  const origUpper = originCode.trim().toUpperCase();
  const destUpper = destCode.trim().toUpperCase();

  return candidates.filter((item) => {
    if (!item.providerVerified) return false;
    if (item.legs.length !== 2) return false;
    const [leg1, leg2] = item.legs;
    if (leg1.fromStation.code.toUpperCase() !== origUpper) return false;
    if (leg2.toStation.code.toUpperCase() !== destUpper) return false;
    if (leg1.toStation.code.toUpperCase() !== leg2.fromStation.code.toUpperCase()) return false;
    if (item.transferMinutes < 0 || item.totalDurationMinutes <= 0) return false;
    return true;
  });
}

function matchesDepartureWindow(hhmm: string, window: RailDepartureWindow): boolean {
  if (window === 'all') return true;
  const mins = parseTimeToMinutes(hhmm);
  if (mins === null) return false;
  switch (window) {
    case 'early_morning':
      return mins < 360;
    case 'morning':
      return mins >= 360 && mins < 720;
    case 'afternoon':
      return mins >= 720 && mins < 1080;
    case 'evening':
      return mins >= 1080 && mins < 1320;
    case 'night':
      return mins >= 1320;
  }
}

export function filterAndPaginateTrains(
  directTrains: RailDirectTrainResult[],
  connections: RailConnectionItinerary[],
  filters: RailSearchFilters,
  page: number,
  pageSize: number
): PaginatedRailResults {
  const combined: RailJourneyResult[] = [];

  if (filters.journeyKind === 'all' || filters.journeyKind === 'direct') {
    for (const d of directTrains) {
      if (filters.onlyOperatingOnDate && !d.operatesOnDate) continue;
      if (!matchesDepartureWindow(d.departureTime, filters.departureWindow)) continue;
      if (
        filters.maxDurationHours !== null &&
        d.durationMinutes > filters.maxDurationHours * 60
      ) {
        continue;
      }
      if (filters.trainType !== 'all' && d.trainType !== filters.trainType) continue;
      if (
        filters.classCode !== 'all' &&
        d.classes.length > 0 &&
        !d.classes.includes(filters.classCode)
      ) {
        continue;
      }
      combined.push(d);
    }
  }

  if (filters.journeyKind === 'all' || filters.journeyKind === 'connecting') {
    for (const c of connections) {
      if (filters.onlyOperatingOnDate && !c.legs.every((l) => l.operatesOnDate)) continue;
      if (!matchesDepartureWindow(c.departureTime, filters.departureWindow)) continue;
      const totalMins = c.totalDurationMinutes;
      if (filters.maxDurationHours !== null && totalMins > filters.maxDurationHours * 60) {
        continue;
      }
      if (
        filters.trainType !== 'all' &&
        !c.legs.some((l) => l.trainType === filters.trainType)
      ) {
        continue;
      }
      if (
        filters.classCode !== 'all' &&
        c.combinedClasses.length > 0 &&
        !c.combinedClasses.includes(filters.classCode)
      ) {
        continue;
      }
      combined.push(c);
    }
  }

  const getDuration = (item: RailJourneyResult) =>
    item.kind === 'direct' ? item.durationMinutes : item.totalDurationMinutes;

  combined.sort((a, b) => {
    if (filters.sortBy === 'duration') {
      return getDuration(a) - getDuration(b);
    }
    if (filters.sortBy === 'arrival') {
      const aArr = `${a.arrivalDate}T${a.arrivalTime}`;
      const bArr = `${b.arrivalDate}T${b.arrivalTime}`;
      return aArr.localeCompare(bArr);
    }
    return (parseTimeToMinutes(a.departureTime) ?? 0) - (parseTimeToMinutes(b.departureTime) ?? 0);
  });

  const safeSize = Math.max(1, Math.min(50, pageSize));
  const totalItems = combined.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const safePage = Math.max(1, Math.min(totalPages, page));
  const start = (safePage - 1) * safeSize;

  return {
    items: combined.slice(start, start + safeSize),
    page: safePage,
    pageSize: safeSize,
    totalItems,
    totalPages,
    directCount: combined.filter((i) => i.kind === 'direct').length,
    connectingCount: combined.filter((i) => i.kind === 'connecting').length,
  };
}
