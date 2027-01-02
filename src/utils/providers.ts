import type { ProviderHandoff, TripPlan } from '../types/travel';
import {
  COMFORT_LABELS,
  FOOD_PREFERENCE_LABELS,
  parsePlacesList,
  TRANSPORT_CLASS_LABELS,
} from '../data/tripData.ts';
import { computeStayNights } from './budget.ts';
import { isSameDayTrip } from './tripDates.ts';

const ALLOWED_WEB_PROTOCOLS = new Set(['https:', 'http:']);
const ALLOWED_CONTACT_PROTOCOLS = new Set(['tel:', 'mailto:']);

/**
 * Validates external web URLs to ensure only http/https protocols are rendered in anchor hrefs.
 * Returns null for javascript:, data:, tel:, mailto:, or malformed URLs.
 */
export function sanitizeExternalUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (!ALLOWED_WEB_PROTOCOLS.has(parsed.protocol)) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Validates phone/email action URLs (tel:/mailto: only).
 * Kept separate from general web links so API sourceUrl/bookingUrl cannot smuggle tel:/mailto:.
 */
export function sanitizeContactUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (!ALLOWED_CONTACT_PROTOCOLS.has(parsed.protocol)) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function buildPassengerSummary(plan: TripPlan): string {
  const { adults, children, seniors } = plan.passengerCategories;
  const parts: string[] = [];
  if (adults > 0) parts.push(`${adults} adult${adults === 1 ? '' : 's'}`);
  if (children > 0) parts.push(`${children} child${children === 1 ? '' : 'ren'}`);
  if (seniors > 0) parts.push(`${seniors} senior${seniors === 1 ? '' : 's'}`);
  return parts.join(', ') || `${plan.travellers} traveller${plan.travellers === 1 ? '' : 's'}`;
}

export function buildTrainHandoffs(plan: TripPlan): ProviderHandoff[] {
  const originLabel = plan.origin.trim();
  const destLabel = plan.dest.trim();
  const passengerSummary = buildPassengerSummary(plan);
  const isBusOnlyClass =
    plan.preferredClass === 'bus_seater' || plan.preferredClass === 'bus_ac_sleeper';
  const classLabel = isBusOnlyClass
    ? 'Select rail class on IRCTC (bus class selected in trip setup)'
    : TRANSPORT_CLASS_LABELS[plan.preferredClass];

  return [
    {
      providerId: 'irctc',
      providerName: 'IRCTC',
      category: 'train',
      actionVerb: 'Check on',
      url: 'https://www.irctc.co.in/nget/train-search',
      supportsPrefill: false,
      prefilledFields: [],
      manualReentryFields: [
        `From station: ${originLabel || 'Origin'}`,
        `To station: ${destLabel || 'Destination'}`,
        `Departure: ${plan.departureDate}${plan.departureTime ? ` around ${plan.departureTime}` : ''}`,
        `Return (if round trip): ${plan.returnDate}${plan.returnTime ? ` around ${plan.returnTime}` : ''}`,
        `Passengers: ${passengerSummary}`,
        `Class: ${classLabel}`,
      ],
      disclosure:
        'IRCTC does not support prefilled deep links from external apps. Re-enter stations, dates, passenger categories, and class on IRCTC.',
    },
  ];
}

export function buildBusHandoffs(plan: TripPlan): ProviderHandoff[] {
  const originLabel = plan.origin.trim();
  const destLabel = plan.dest.trim();
  const passengerSummary = buildPassengerSummary(plan);
  const isTrainOnlyClass =
    plan.preferredClass === 'sleeper' ||
    plan.preferredClass === 'ac_3tier' ||
    plan.preferredClass === 'ac_2tier' ||
    plan.preferredClass === 'chair_car';
  const comfortLabel = COMFORT_LABELS[plan.comfortLevel];
  const busClassLabel = isTrainOnlyClass
    ? `Select bus seat/sleeper class on provider · ${comfortLabel}`
    : `${TRANSPORT_CLASS_LABELS[plan.preferredClass]} · ${comfortLabel}`;

  return [
    {
      providerId: 'ksrtc',
      providerName: 'KSRTC',
      category: 'gov_bus',
      actionVerb: 'Check on',
      url: 'https://ksrtc.in/',
      supportsPrefill: false,
      prefilledFields: [],
      manualReentryFields: [
        `From: ${originLabel || 'Origin'}`,
        `To: ${destLabel || 'Destination'}`,
        `Departure: ${plan.departureDate}${plan.departureTime ? ` around ${plan.departureTime}` : ''}`,
        `Return: ${plan.returnDate}`,
        `Passengers: ${passengerSummary}`,
        `Service preference: ${busClassLabel}`,
      ],
      disclosure:
        'KSRTC official portal does not accept unverified third-party prefill parameters. Re-enter route, travel dates, passengers, and bus type on KSRTC.',
    },
    {
      providerId: 'redbus',
      providerName: 'redBus',
      category: 'private_bus',
      actionVerb: 'Check on',
      url: 'https://www.redbus.in/',
      supportsPrefill: false,
      prefilledFields: [],
      manualReentryFields: [
        `From: ${originLabel || 'Origin'}`,
        `To: ${destLabel || 'Destination'}`,
        `Departure: ${plan.departureDate}${plan.departureTime ? ` around ${plan.departureTime}` : ''}`,
        `Return: ${plan.returnDate}`,
        `Seats / passengers: ${passengerSummary}`,
        `Bus preference: ${busClassLabel}`,
      ],
      disclosure:
        'Authorized private bus partner links require city IDs from a live API. Enter your route, dates, seat count, and comfort preference on redBus.',
    },
  ];
}

export function buildStayHandoffs(plan: TripPlan): ProviderHandoff[] {
  const sameDay = isSameDayTrip(plan.departureDate, plan.returnDate);
  const nights = sameDay ? 0 : computeStayNights(plan.checkIn, plan.checkOut);
  if (sameDay || nights === 0 || plan.rooms <= 0) {
    return [];
  }

  const dest = plan.dest.trim() || 'destination';
  const query = `${dest} hotels`;
  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  const googleHotelsUrl = `https://www.google.com/travel/hotels?q=${encodeURIComponent(query)}`;

  return [
    {
      providerId: 'google_hotels',
      providerName: 'Google Hotels',
      category: 'stay',
      actionVerb: 'Check on',
      url: googleHotelsUrl,
      supportsPrefill: true,
      prefilledFields: [`Search query: ${query}`],
      manualReentryFields: [
        `Check-in: ${plan.checkIn}`,
        `Check-out: ${plan.checkOut}`,
        `Guests: ${plan.guests}`,
        `Rooms: ${plan.rooms}`,
        `Comfort preference: ${COMFORT_LABELS[plan.comfortLevel]}`,
      ],
      disclosure:
        'Only the destination search text is passed in the URL. Verify check-in/check-out dates, guests, room count, taxes, and cancellation terms on the property or partner site.',
    },
    {
      providerId: 'google_maps_stays',
      providerName: 'Google Maps',
      category: 'stay',
      actionVerb: 'Check on',
      url: googleMapsUrl,
      supportsPrefill: true,
      prefilledFields: [`Search query: ${query}`],
      manualReentryFields: [
        `Check-in / Check-out: ${plan.checkIn} → ${plan.checkOut}`,
        `Occupancy: ${plan.guests} guest${plan.guests === 1 ? '' : 's'} · ${plan.rooms} room${plan.rooms === 1 ? '' : 's'}`,
        'Verify any phone number directly on the property’s official website before calling.',
      ],
      disclosure:
        'Opens the official Google Maps search page to identify real properties and their official websites. A phone call is a request to contact the property, not a reservation.',
    },
  ];
}

export function buildLocalRideHandoffs(plan: TripPlan): ProviderHandoff[] {
  const dest = plan.dest.trim();
  const pinnedLabel = plan.destLocation?.label?.trim() || '';
  // Prefer user's confirmed destination pin label or destination city name.
  const primaryPickup = pinnedLabel || dest;
  const originPoint =
    primaryPickup && dest && !primaryPickup.toLowerCase().includes(dest.toLowerCase())
      ? `${primaryPickup}, ${dest}`
      : primaryPickup;
  const places = parsePlacesList(plan.places);
  const targets = places.length > 0 ? places : [];

  const handoffs: ProviderHandoff[] = [
    {
      providerId: 'uber',
      providerName: 'Uber',
      category: 'ride',
      actionVerb: 'Check on',
      url: 'https://m.uber.com/',
      supportsPrefill: false,
      prefilledFields: [],
      manualReentryFields: [
        `Pickup: ${originPoint || 'Current location / arrival hub'}`,
        targets.length > 0
          ? `Drop-offs to check: ${targets.join(', ')}`
          : 'Drop-off: Add places to visit in Trip Details',
        `Passengers: ${plan.travellers}`,
      ],
      disclosure:
        'Uber web handoff requires verified GPS coordinates to prefill pickup and drop-off. Re-enter exact locations inside Uber to view live fare, ETA, and availability.',
    },
    {
      providerId: 'rapido',
      providerName: 'Rapido',
      category: 'ride',
      actionVerb: 'Check on',
      url: 'https://www.rapido.bike/',
      supportsPrefill: false,
      prefilledFields: [],
      manualReentryFields: [
        `Pickup: ${originPoint || 'Current location / arrival hub'}`,
        targets.length > 0
          ? `Drop-offs to check: ${targets.join(', ')}`
          : 'Drop-off: Add places to visit in Trip Details',
        'Select Bike / Auto / Cab inside the Rapido app to view availability and fare.',
      ],
      disclosure:
        'Rapido does not provide a public prefilled web ride URL. Opening Rapido does not confirm a ride, fare, or ETA.',
    },
  ];

  if (dest) {
    for (const place of targets) {
      const fullDest = place.toLowerCase().includes(dest.toLowerCase()) ? place : `${place}, ${dest}`;
      const dirUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(originPoint)}&destination=${encodeURIComponent(fullDest)}`;
      handoffs.push({
        providerId: 'google_maps_route',
        providerName: 'Google Maps',
        category: 'ride',
        actionVerb: 'Check on',
        url: dirUrl,
        supportsPrefill: true,
        prefilledFields: [`Origin: ${originPoint}`, `Destination: ${fullDest}`],
        manualReentryFields: [
          'This opens route directions only—no ride fare, ETA, or driver availability is supplied by RoamLedger.',
        ],
        disclosure:
          'Official Google Maps Directions link for checking the route between your arrival hub/city and this stop before opening Uber or Rapido.',
        isRouteReference: true,
        routeLabel: `${originPoint} → ${place}`,
      });
    }
  }

  return handoffs;
}

export function buildFoodHandoffs(plan: TripPlan): ProviderHandoff[] {
  const dest = plan.dest.trim() || 'destination';
  const prefLabel = FOOD_PREFERENCE_LABELS[plan.foodPreferences];
  const prefTerm =
    plan.foodPreferences === 'veg'
      ? 'vegetarian '
      : plan.foodPreferences === 'non_veg'
        ? 'non-vegetarian '
        : plan.foodPreferences === 'jain'
          ? 'jain '
          : plan.foodPreferences === 'vegan'
            ? 'vegan '
            : '';
  const query = `affordable ${prefTerm}restaurants in ${dest}`;
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

  const places = parsePlacesList(plan.places);
  const handoffs: ProviderHandoff[] = [
    {
      providerId: 'google_maps_food',
      providerName: 'Google Maps',
      category: 'food',
      actionVerb: 'Check on',
      url: mapsUrl,
      supportsPrefill: true,
      prefilledFields: [`Search query: ${query}`],
      manualReentryFields: [
        `Dietary preference: ${prefLabel}`,
        'Confirm current menu prices, opening hours, and hygiene reviews directly on Google Maps.',
      ],
      disclosure:
        'Opens the official Google Maps search page. RoamLedger does not list unverified businesses, ratings, meal prices, or social media food trends.',
    },
  ];

  // Show all user-selected stops rather than silently truncating after 3.
  for (const place of places) {
    const spotQuery = `affordable ${prefTerm}food near ${place} ${dest}`;
    handoffs.push({
      providerId: 'google_maps_food_place',
      providerName: 'Google Maps',
      category: 'food',
      actionVerb: 'Check on',
      url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(spotQuery)}`,
      supportsPrefill: true,
      prefilledFields: [`Search query: ${spotQuery}`],
      manualReentryFields: ['Check live hours, menu prices, and seating directly on Google Maps.'],
      disclosure: `Official Google Maps search for budget-friendly dining near ${place}.`,
      routeLabel: `Near ${place}`,
    });
  }

  return handoffs;
}
