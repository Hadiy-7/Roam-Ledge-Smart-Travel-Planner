import type { AvailabilityStatus, LiveOffer, SelectedLiveQuote, TripPlan } from '../types/travel';

/**
 * Generates a canonical fingerprint of all trip search inputs that affect availability and pricing.
 * Changing route, stations/airports, dates, times, passenger categories, class/comfort,
 * hotel dates, guests, rooms, or places produces a new fingerprint so stale offers are never reused.
 */
export function buildSearchFingerprint(plan: TripPlan): string {
  const normalized = {
    origin: plan.origin.trim().toLowerCase(),
    originHub: plan.originHub.trim().toLowerCase(),
    originBusStop: (plan.originBusStop || '').trim().toLowerCase(),
    originCoords: plan.originLocation
      ? `${plan.originLocation.lat.toFixed(4)},${plan.originLocation.lng.toFixed(4)}`
      : '',
    dest: plan.dest.trim().toLowerCase(),
    destHub: plan.destHub.trim().toLowerCase(),
    destBusStop: (plan.destBusStop || '').trim().toLowerCase(),
    destCoords: plan.destLocation
      ? `${plan.destLocation.lat.toFixed(4)},${plan.destLocation.lng.toFixed(4)}`
      : '',
    departureDate: plan.departureDate,
    departureTime: plan.departureTime,
    returnDate: plan.returnDate,
    returnTime: plan.returnTime,
    adults: plan.passengerCategories.adults,
    children: plan.passengerCategories.children,
    seniors: plan.passengerCategories.seniors,
    preferredClass: plan.preferredClass,
    comfortLevel: plan.comfortLevel,
    checkIn: plan.checkIn,
    checkOut: plan.checkOut,
    guests: plan.guests,
    rooms: plan.rooms,
    places: plan.places
      .split(',')
      .map((p) => p.trim().toLowerCase())
      .filter(Boolean)
      .sort(),
  };
  return JSON.stringify(normalized);
}

/**
 * Evaluates a single live offer strictly against the active trip fingerprint and current time.
 */
export function evaluateOfferStatus(
  offer: LiveOffer | null | undefined,
  currentFingerprint: string,
  nowMs: number = Date.now()
): AvailabilityStatus {
  if (!offer) {
    return 'Provider unavailable';
  }
  if (offer.providerState === 'unavailable') {
    return 'Provider unavailable';
  }
  if (offer.fingerprint !== currentFingerprint) {
    return 'Not checked';
  }

  const checkedMs = Date.parse(offer.checkedAt);
  const expiresMs = Date.parse(offer.expiresAt);
  if (Number.isNaN(checkedMs) || Number.isNaN(expiresMs) || checkedMs > nowMs + 60_000) {
    return 'Stale';
  }
  if (nowMs >= expiresMs) {
    return 'Stale';
  }

  return offer.providerState === 'available' ? 'Available' : 'Sold out';
}

/**
 * Only fresh, fingerprint-matched provider responses may display live fares, seat/room counts,
 * phone numbers, or availability labels.
 */
export function canDisplayLiveDetails(status: AvailabilityStatus): boolean {
  return status === 'Available' || status === 'Sold out';
}

/**
 * Filters selected live quotes down to only those matching the active trip fingerprint
 * and still within the provider's expiration interval.
 */
export function filterValidLiveQuotes(
  quotes: SelectedLiveQuote[],
  planId: string,
  currentFingerprint: string,
  nowMs: number = Date.now()
): SelectedLiveQuote[] {
  return quotes.filter((quote) => {
    if (quote.planId !== planId) return false;
    if (quote.fingerprint !== currentFingerprint) return false;
    const expiresMs = Date.parse(quote.expiresAt);
    const checkedMs = Date.parse(quote.checkedAt);
    if (Number.isNaN(expiresMs) || Number.isNaN(checkedMs)) return false;
    return nowMs < expiresMs;
  });
}
