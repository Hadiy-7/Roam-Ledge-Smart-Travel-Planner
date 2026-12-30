import type {
  BudgetAssumptions,
  ComfortLevel,
  FoodPreference,
  TransportClassPreference,
  TripPlan,
} from '../types/travel';

export const DEFAULT_PLANS: TripPlan[] = [];

export const EMPTY_BUDGET_ASSUMPTIONS: BudgetAssumptions = {
  outboundEstimate: null,
  returnEstimate: null,
  roomNightEstimate: null,
  localRidesEstimate: null,
  mealsPerPersonDayEstimate: null,
  attractionFeesEstimate: null,
  taxesAndFeesEstimate: null,
  contingencyEstimate: null,
};

export const TRANSPORT_CLASS_LABELS: Record<TransportClassPreference, string> = {
  any: 'Any class',
  sleeper: 'Train Sleeper (SL)',
  ac_3tier: 'Train AC 3-Tier (3A)',
  ac_2tier: 'Train AC 2-Tier (2A)',
  chair_car: 'Train Chair Car (CC / 2S)',
  bus_seater: 'Bus Seater (Non-AC / AC)',
  bus_ac_sleeper: 'Bus AC Sleeper',
};

export const COMFORT_LABELS: Record<ComfortLevel, string> = {
  budget: 'Budget / Basic',
  balanced: 'Balanced',
  comfort: 'High Comfort',
};

export const FOOD_PREFERENCE_LABELS: Record<FoodPreference, string> = {
  any: 'No preference',
  veg: 'Vegetarian',
  non_veg: 'Non-vegetarian',
  jain: 'Jain',
  vegan: 'Vegan',
};

export function getDefaultDates(offsetStartDays = 7, nights = 2): {
  departureDate: string;
  returnDate: string;
  checkIn: string;
  checkOut: string;
} {
  const start = new Date();
  start.setDate(start.getDate() + offsetStartDays);
  const end = new Date(start);
  end.setDate(end.getDate() + Math.max(1, nights));
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const dep = fmt(start);
  const ret = fmt(end);
  return {
    departureDate: dep,
    returnDate: ret,
    checkIn: dep,
    checkOut: ret,
  };
}

export const LEGACY_DEFAULT_BUDGET = 6500;

/**
 * Migrates saved trip budgets: clears the old automatic ₹6,500 demo default only when
 * the user has not explicitly marked it as user-entered. Preserves any custom budget or
 * an explicitly user-saved ₹6,500.
 */
export function migrateLegacyBudget(raw: {
  budget?: number | null;
  budgetIsUserSet?: boolean;
}): { budget: number | null; budgetIsUserSet: boolean } {
  const num = typeof raw.budget === 'number' && Number.isFinite(raw.budget) ? raw.budget : null;
  if (num === null || num <= 0) {
    return { budget: null, budgetIsUserSet: false };
  }
  if (num === LEGACY_DEFAULT_BUDGET && raw.budgetIsUserSet !== true) {
    return { budget: null, budgetIsUserSet: false };
  }
  return {
    budget: Math.round(Math.max(0, num)),
    budgetIsUserSet: true,
  };
}

export function normalizeTripPlan(raw: Partial<TripPlan> & { id: string }): TripPlan {
  const defaults = getDefaultDates();
  const travellers = Math.max(1, Math.min(20, Number(raw.travellers) || 1));
  const adults = Math.max(1, Number(raw.passengerCategories?.adults) || travellers);
  const children = Math.max(0, Number(raw.passengerCategories?.children) || 0);
  const seniors = Math.max(0, Number(raw.passengerCategories?.seniors) || 0);
  const computedTravellers = Math.max(1, Math.min(20, adults + children + seniors));
  const departureDate = raw.departureDate || defaults.departureDate;
  const returnDate = raw.returnDate && raw.returnDate >= departureDate ? raw.returnDate : departureDate;
  const checkIn = raw.checkIn || departureDate;
  const checkOut = raw.checkOut && raw.checkOut >= checkIn ? raw.checkOut : returnDate >= checkIn ? returnDate : checkIn;
  const dest = (raw.dest || '').trim();
  const migratedBudget = migrateLegacyBudget(raw);

  return {
    id: raw.id,
    name: raw.name || (dest ? `${dest} Trip` : 'Trip Plan'),
    origin: (raw.origin || '').trim(),
    originHub: (raw.originHub || '').trim(),
    originBusStop: (raw.originBusStop || '').trim(),
    originLocation: raw.originLocation ?? null,
    dest,
    destHub: (raw.destHub || '').trim(),
    destBusStop: (raw.destBusStop || '').trim(),
    destLocation: raw.destLocation ?? null,
    departureDate,
    departureTime: raw.departureTime || '21:00',
    returnDate,
    returnTime: raw.returnTime || '20:00',
    travellers: computedTravellers,
    passengerCategories: { adults, children, seniors },
    preferredClass: raw.preferredClass || 'any',
    comfortLevel: raw.comfortLevel || 'balanced',
    checkIn,
    checkOut,
    guests: Math.max(1, Math.min(20, Number(raw.guests) || computedTravellers)),
    rooms: Math.max(1, Math.min(10, Number(raw.rooms) || Math.ceil(computedTravellers / 2))),
    places: raw.places || '',
    budget: migratedBudget.budget,
    budgetIsUserSet: migratedBudget.budgetIsUserSet,
    foodPreferences: raw.foodPreferences || 'any',
    budgetAssumptions: {
      outboundEstimate: raw.budgetAssumptions?.outboundEstimate ?? null,
      returnEstimate: raw.budgetAssumptions?.returnEstimate ?? null,
      roomNightEstimate: raw.budgetAssumptions?.roomNightEstimate ?? null,
      localRidesEstimate: raw.budgetAssumptions?.localRidesEstimate ?? null,
      mealsPerPersonDayEstimate: raw.budgetAssumptions?.mealsPerPersonDayEstimate ?? null,
      attractionFeesEstimate: raw.budgetAssumptions?.attractionFeesEstimate ?? null,
      taxesAndFeesEstimate: raw.budgetAssumptions?.taxesAndFeesEstimate ?? null,
      contingencyEstimate: raw.budgetAssumptions?.contingencyEstimate ?? null,
    },
  };
}

export function formatINR(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatTimestamp(iso: string | null): string {
  if (!iso) return 'Not checked yet';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not checked yet';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate) return '—';
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function parsePlacesList(places: string): string[] {
  return places
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
}
