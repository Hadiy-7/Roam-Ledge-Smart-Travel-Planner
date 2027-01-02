import { isValidIsoDate } from './railSearch.ts';

export const MIN_ROOMS = 0;
export const MAX_ROOMS = 10;

/**
 * Returns true only when departureDate and returnDate are valid calendar ISO dates
 * and represent the same day (day trip with no overnight stay).
 */
export function isSameDayTrip(departureDate: string, returnDate: string): boolean {
  const dep = (departureDate || '').trim();
  const ret = (returnDate || '').trim();
  if (!isValidIsoDate(dep) || !isValidIsoDate(ret)) return false;
  return dep === ret;
}

/**
 * Parses a room count preserving an explicit 0 (never turning 0 into 1).
 * Uses `fallback` only when the input is absent, blank, or non-finite.
 */
export function parseRoomsInput(
  raw: string | number | null | undefined,
  fallback = 1
): number {
  const safeFallback = Math.max(MIN_ROOMS, Math.min(MAX_ROOMS, Math.trunc(fallback)));
  if (raw === null || raw === undefined) return safeFallback;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed === '') return safeFallback;
    if (!/^-?\d+(\.\d+)?$/.test(trimmed)) return safeFallback;
    const num = Number(trimmed);
    if (!Number.isFinite(num)) return safeFallback;
    return Math.max(MIN_ROOMS, Math.min(MAX_ROOMS, Math.floor(num)));
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(MIN_ROOMS, Math.min(MAX_ROOMS, Math.floor(raw)));
  }
  return safeFallback;
}

export function formatRoomsLabel(rooms: number): string {
  const count = Math.max(0, Math.floor(Number.isFinite(rooms) ? rooms : 0));
  return `${count} room${count === 1 ? '' : 's'}`;
}

export function formatStaySummaryLabel(
  nights: number,
  rooms: number,
  sameDay: boolean
): string {
  if (sameDay) return 'Day trip · no stay';
  if (nights <= 0) return 'No stay (0 nights)';
  return `${nights} night${nights === 1 ? '' : 's'} · ${formatRoomsLabel(rooms)}`;
}

export interface TripDateStayState {
  departureDate: string;
  returnDate: string;
  checkIn: string;
  checkOut: string;
  rooms: number;
  /** Rooms deliberately chosen by the user prior to entering same-day mode. */
  roomsBeforeSameDay: number | null;
}

/**
 * Transitions stay fields when departure/return dates change between same-day and multi-day trips:
 * - Multi-day -> same-day: remembers user's rooms, clears check-in/check-out, sets rooms = 0.
 * - Same-day -> multi-day: restores check-in = departureDate, check-out = returnDate,
 *   and restores rooms = 0 only if the user explicitly chose 0 before entering same-day mode;
 *   otherwise defaults to 1 (or their remembered positive room count).
 */
export function applyTripDateChange(
  prev: TripDateStayState,
  nextDepartureInput: string,
  nextReturnInput: string
): TripDateStayState {
  const nextDep = nextDepartureInput;
  const nextRet = nextReturnInput && nextReturnInput >= nextDep ? nextReturnInput : nextDep;
  const wasSameDay = isSameDayTrip(prev.departureDate, prev.returnDate);
  const nowSameDay = isSameDayTrip(nextDep, nextRet);

  if (nowSameDay) {
    return {
      departureDate: nextDep,
      returnDate: nextRet,
      checkIn: '',
      checkOut: '',
      rooms: 0,
      roomsBeforeSameDay: wasSameDay ? prev.roomsBeforeSameDay : prev.rooms,
    };
  }

  if (wasSameDay) {
    const restoredRooms =
      prev.roomsBeforeSameDay === 0
        ? 0
        : typeof prev.roomsBeforeSameDay === 'number' && prev.roomsBeforeSameDay > 0
          ? prev.roomsBeforeSameDay
          : 1;
    return {
      departureDate: nextDep,
      returnDate: nextRet,
      checkIn: nextDep,
      checkOut: nextRet,
      rooms: restoredRooms,
      roomsBeforeSameDay: null,
    };
  }

  // Staying multi-day: keep check-in/check-out aligned if they were empty or out of bounds
  const nextCheckIn = !prev.checkIn || prev.checkIn < nextDep ? nextDep : prev.checkIn;
  const nextCheckOut =
    !prev.checkOut || prev.checkOut < nextCheckIn ? nextRet : prev.checkOut;

  return {
    departureDate: nextDep,
    returnDate: nextRet,
    checkIn: nextCheckIn,
    checkOut: nextCheckOut,
    rooms: prev.rooms,
    roomsBeforeSameDay: null,
  };
}
