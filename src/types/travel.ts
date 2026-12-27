export type AppView = 'plan' | 'transport' | 'stays' | 'rides' | 'food' | 'bookings';

export type PlanCategoryFilter = 'all' | 'transit' | 'stay' | 'rides' | 'food';

export type BookableCategory = 'transport' | 'stay' | 'ride';

export type PaymentMethodType = 'upi' | 'card' | 'netbanking' | 'pay_later';

export interface TripPlan {
  id: string;
  name: string;
  origin: string;
  dest: string;
  places: string;
  travellers: number;
  budget: number;
}

export interface TransportOption {
  id: string;
  mode: 'bus' | 'train';
  name: string;
  schedule: string;
  price: number;
  available: boolean;
  availabilityLabel: string;
  comfortLabel?: string;
  note?: string;
  isPrimary?: boolean;
  actionLabel: string;
  soldOutLabel?: string;
  showOnPlanPreview?: boolean;
}

export interface OnlineStayOption {
  id: string;
  name: string;
  location: string;
  pricePerNight: number;
  nights: number;
  available: boolean;
  availabilityLabel: string;
  ratingLabel: string;
  comfortLabel: string;
  isPrimary?: boolean;
  showOnPlanPreview?: boolean;
}

export interface DirectCallLodge {
  id: string;
  rank: number;
  name: string;
  details: string;
  pricePerNight: number;
  ratingLabel: string;
  badgeNote: string;
  phoneDisplay: string;
  phoneShort: string;
  phoneHref: string;
  showOnPlanPreview?: boolean;
}

export interface LocalRideOption {
  id: string;
  provider: 'rapido' | 'uber';
  route: string;
  distanceMeta: string;
  planMeta: string;
  price: number;
  availabilityLabel: string;
  vehicleLabel: string;
  altNote: string;
  isPrimary?: boolean;
  showOnPlanPreview?: boolean;
}

export interface FoodSpot {
  id: string;
  name: string;
  location: string;
  planLocation: string;
  pricePerMeal: number;
  description: string;
  planDescription: string;
  portionLabel: string;
  rating: string;
  isVeryFilling: boolean;
  mapsQuery: string;
  isPrimary?: boolean;
  showOnPlanPreview?: boolean;
}

export interface DestinationCatalog {
  label: string;
  nights: number;
  transports: TransportOption[];
  onlineStays: OnlineStayOption[];
  directCallLodges: DirectCallLodge[];
  rides: LocalRideOption[];
  foodSpots: FoodSpot[];
  baseCosts: {
    transitPerPerson: number;
    stayPerTwo: number;
    ridesPerThree: number;
    foodPerPerson: number;
  };
}

export interface TripEstimate {
  transit: number;
  stay: number;
  rides: number;
  food: number;
  total: number;
}

export type BookingTarget =
  | { kind: 'transport'; item: TransportOption }
  | { kind: 'stay'; item: OnlineStayOption }
  | { kind: 'ride'; item: LocalRideOption };

export interface BookingRecord {
  id: string;
  itemId: string;
  planId: string;
  kind: BookableCategory;
  title: string;
  subtitle: string;
  fromLocation: string;
  toLocation?: string;
  dateLabel: string;
  scheduleLabel: string;
  quantityLabel: string;
  selectedSeats?: string[];
  checkIn?: string;
  checkOut?: string;
  nights?: number;
  rooms?: number;
  guests?: number;
  pickupTiming?: string;
  passengerName: string;
  contactPhone: string;
  contactEmail: string;
  baseAmount: number;
  taxesAndFees: number;
  totalAmount: number;
  paymentMethod: PaymentMethodType;
  paymentSummary: string;
  referenceCode: string;
  bookedAt: string;
  providerUrl?: string;
  providerLabel?: string;
  status: 'confirmed';
}
