export type AppView = 'plan' | 'transport' | 'stays' | 'rides' | 'food' | 'bookings';

export type PlanCategoryFilter = 'all' | 'transit' | 'stay' | 'rides' | 'food';

export type AvailabilityStatus =
  | 'Available'
  | 'Sold out'
  | 'Not checked'
  | 'Stale'
  | 'Provider unavailable';

export type ComfortLevel = 'budget' | 'balanced' | 'comfort';

export type TransportClassPreference =
  | 'any'
  | 'sleeper'
  | 'ac_3tier'
  | 'ac_2tier'
  | 'chair_car'
  | 'bus_seater'
  | 'bus_ac_sleeper';

export type FoodPreference = 'any' | 'veg' | 'non_veg' | 'jain' | 'vegan';

export type ProviderCategory = 'train' | 'gov_bus' | 'private_bus' | 'stay' | 'ride' | 'food';

export type BudgetCategoryKey =
  | 'outbound'
  | 'return'
  | 'stay'
  | 'rides'
  | 'meals'
  | 'attractions'
  | 'taxes'
  | 'contingency';

export interface PassengerCategories {
  adults: number;
  children: number;
  seniors: number;
}

export interface BudgetAssumptions {
  outboundEstimate: number | null;
  returnEstimate: number | null;
  roomNightEstimate: number | null;
  localRidesEstimate: number | null;
  mealsPerPersonDayEstimate: number | null;
  attractionFeesEstimate: number | null;
  taxesAndFeesEstimate: number | null;
  contingencyEstimate: number | null;
}

export interface SavedLocationPoint {
  label: string;
  lat: number;
  lng: number;
  source: 'current_location' | 'map_pin' | 'map_search';
  confirmedAt: string;
  placeId?: string;
}

export interface NearbyTransitPlace {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  distanceKm: number;
  kind: 'train_station' | 'bus_stop';
  verifiedStationCode?: string | null;
}

export interface TripPlan {
  id: string;
  name: string;
  origin: string;
  /** @deprecated Legacy field retained only for passive compatibility with old saved plans. */
  originHub?: string;
  /** @deprecated Legacy field retained only for passive compatibility with old saved plans. */
  originBusStop?: string;
  originLocation?: SavedLocationPoint | null;
  dest: string;
  /** @deprecated Legacy field retained only for passive compatibility with old saved plans. */
  destHub?: string;
  /** @deprecated Legacy field retained only for passive compatibility with old saved plans. */
  destBusStop?: string;
  destLocation?: SavedLocationPoint | null;
  departureDate: string;
  departureTime: string;
  returnDate: string;
  returnTime: string;
  travellers: number;
  passengerCategories: PassengerCategories;
  preferredClass: TransportClassPreference;
  comfortLevel: ComfortLevel;
  checkIn: string;
  checkOut: string;
  guests: number;
  rooms: number;
  places: string;
  budget: number | null;
  budgetIsUserSet?: boolean;
  foodPreferences: FoodPreference;
  budgetAssumptions: BudgetAssumptions;
}

export interface VerifiedContactPhone {
  display: string;
  href: string;
  sourceName: string;
  sourceUrl: string;
  verifiedAt: string;
}

export interface LiveOffer {
  id: string;
  category: ProviderCategory;
  providerId: string;
  providerName: string;
  sourceUrl: string;
  checkedAt: string;
  expiresAt: string;
  fingerprint: string;
  travelDates: string;
  originOrProperty: string;
  destination?: string;
  classOrRoomType: string;
  occupancy: string;
  fareTotal: number;
  taxesAndFees: number | null;
  availabilityCountLabel?: string;
  providerState: 'available' | 'sold_out' | 'unavailable';
  verifiedPhone?: VerifiedContactPhone;
  bookingUrl: string;
  supportsPrefill: boolean;
  manualReentryFields: string[];
}

export interface ProviderAdapterStatus {
  providerId: string;
  providerName: string;
  category: ProviderCategory;
  connectionState: 'not_connected' | 'connected' | 'error';
  requiredSetup: string;
  checkedAt: string | null;
  status: AvailabilityStatus;
  message: string;
}

export interface ProviderHandoff {
  providerId: string;
  providerName: string;
  category: ProviderCategory;
  actionVerb: 'Book on' | 'Check on';
  url: string;
  supportsPrefill: boolean;
  prefilledFields: string[];
  manualReentryFields: string[];
  disclosure: string;
  isRouteReference?: boolean;
  routeLabel?: string;
}

export interface SelectedLiveQuote {
  id: string;
  planId: string;
  fingerprint: string;
  category: Exclude<BudgetCategoryKey, 'attractions' | 'contingency'>;
  providerName: string;
  itemLabel: string;
  amount: number;
  taxesAndFees: number | null;
  checkedAt: string;
  expiresAt: string;
  sourceUrl: string;
}

export interface ManualBookingNote {
  id: string;
  planId: string;
  category: ProviderCategory;
  providerName: string;
  itemLabel: string;
  status: 'not_booked' | 'self_recorded';
  referenceCode?: string;
  recordedAt?: string;
  quotedAmount?: number | null;
  notes?: string;
}

export interface ProviderReport {
  id: string;
  planId: string;
  providerName: string;
  itemLabel: string;
  reason: 'wrong_price' | 'unavailable' | 'broken_link' | 'wrong_details' | 'other';
  details: string;
  createdAt: string;
  status: 'saved_locally';
}

export interface BudgetLineItem {
  key: BudgetCategoryKey;
  label: string;
  amount: number | null;
  source: 'live_quote' | 'user_estimate' | 'missing';
  detail: string;
}

export interface BudgetSummary {
  nights: number;
  travelDays: number;
  lines: BudgetLineItem[];
  liveQuotesTotal: number;
  userEstimatesTotal: number;
  plannedTotal: number;
  missingCategories: string[];
  hasOnlyPartialData: boolean;
  budgetTarget: number | null;
  difference: number | null;
  percentUsed: number | null;
  isOverBudget: boolean;
  isUnderBudget: boolean;
}
