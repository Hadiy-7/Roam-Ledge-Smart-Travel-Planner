import { useState, type FormEvent } from 'react';
import { ArrowLeftRight, Compass } from 'lucide-react';
import {
  COMFORT_LABELS,
  EMPTY_BUDGET_ASSUMPTIONS,
  FOOD_PREFERENCE_LABELS,
  getDefaultDates,
  TRANSPORT_CLASS_LABELS,
} from '../data/tripData';
import type {
  ComfortLevel,
  FoodPreference,
  SavedLocationPoint,
  TransportClassPreference,
  TripPlan,
} from '../types/travel';
import { swapTripEndpoints } from '../utils/location';
import { EndpointPickerField } from './EndpointPickerField';

interface EmptyPlanCardProps {
  mapsQuotaExceeded?: boolean;
  onCreatePlan: (data: Omit<TripPlan, 'id' | 'name'>) => void;
}

export function EmptyPlanCard({ mapsQuotaExceeded = false, onCreatePlan }: EmptyPlanCardProps) {
  const defaults = getDefaultDates();
  const [origin, setOrigin] = useState('');
  const [originHub, setOriginHub] = useState('');
  const [originBusStop, setOriginBusStop] = useState('');
  const [originLocation, setOriginLocation] = useState<SavedLocationPoint | null>(null);

  const [dest, setDest] = useState('');
  const [destHub, setDestHub] = useState('');
  const [destBusStop, setDestBusStop] = useState('');
  const [destLocation, setDestLocation] = useState<SavedLocationPoint | null>(null);

  const [departureDate, setDepartureDate] = useState(defaults.departureDate);
  const [departureTime, setDepartureTime] = useState('21:00');
  const [returnDate, setReturnDate] = useState(defaults.returnDate);
  const [returnTime, setReturnTime] = useState('20:00');
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [seniors, setSeniors] = useState(0);
  const [preferredClass, setPreferredClass] = useState<TransportClassPreference>('any');
  const [comfortLevel, setComfortLevel] = useState<ComfortLevel>('balanced');
  const [checkIn, setCheckIn] = useState(defaults.checkIn);
  const [checkOut, setCheckOut] = useState(defaults.checkOut);
  const [guests, setGuests] = useState(1);
  const [rooms, setRooms] = useState(1);
  const [places, setPlaces] = useState('');
  const [budgetText, setBudgetText] = useState('');
  const [foodPreferences, setFoodPreferences] = useState<FoodPreference>('any');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const totalTravellers = Math.max(1, adults + children + seniors);

  const handleSwapEndpoints = () => {
    const swapped = swapTripEndpoints({
      origin,
      originHub,
      originBusStop,
      originLocation,
      dest,
      destHub,
      destBusStop,
      destLocation,
    });
    setOrigin(swapped.origin);
    setOriginHub(swapped.originHub);
    setOriginBusStop(swapped.originBusStop || '');
    setOriginLocation(swapped.originLocation ?? null);
    setDest(swapped.dest);
    setDestHub(swapped.destHub);
    setDestBusStop(swapped.destBusStop || '');
    setDestLocation(swapped.destLocation ?? null);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const o = origin.trim();
    const d = dest.trim();
    if (!o || !d) {
      setErrorMsg('Please select both a starting point and a destination.');
      return;
    }
    if (returnDate < departureDate) {
      setErrorMsg('Return date cannot be earlier than departure date.');
      return;
    }
    if (checkOut < checkIn) {
      setErrorMsg('Hotel check-out date cannot be earlier than check-in date.');
      return;
    }
    const trimmedBudget = budgetText.trim();
    const parsedBudget = trimmedBudget ? Number(trimmedBudget) : null;
    if (parsedBudget !== null && (!Number.isFinite(parsedBudget) || parsedBudget < 0)) {
      setErrorMsg('Enter a valid positive budget or leave it blank.');
      return;
    }
    const finalBudget = parsedBudget !== null && parsedBudget > 0 ? Math.round(parsedBudget) : null;

    setErrorMsg(null);
    onCreatePlan({
      origin: o,
      originHub: originHub.trim(),
      originBusStop: originBusStop.trim(),
      originLocation,
      dest: d,
      destHub: destHub.trim(),
      destBusStop: destBusStop.trim(),
      destLocation,
      departureDate,
      departureTime,
      returnDate,
      returnTime,
      travellers: totalTravellers,
      passengerCategories: { adults, children, seniors },
      preferredClass,
      comfortLevel,
      checkIn,
      checkOut,
      guests: Math.max(1, guests),
      rooms: Math.max(1, rooms),
      places: places.trim(),
      budget: finalBudget,
      budgetIsUserSet: finalBudget !== null,
      foodPreferences,
      budgetAssumptions: { ...EMPTY_BUDGET_ASSUMPTIONS },
    });
  };

  const inputClass =
    'w-full rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-[13px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary';

  return (
    <section
      aria-labelledby="create-first-plan-heading"
      className="max-w-2xl mx-auto rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 lg:p-6 flex flex-col gap-4"
    >
      <div className="flex items-start gap-3">
        <span className="inline-flex items-center justify-center w-10 h-10 rounded-md bg-light-secondary-container dark:bg-dark-secondary-container text-light-primary dark:text-dark-primary shrink-0">
          <Compass className="w-5 h-5" aria-hidden="true" />
        </span>
        <div>
          <h1
            id="create-first-plan-heading"
            className="font-headline text-[20px] leading-[26px] font-semibold text-light-on-surface dark:text-dark-on-surface"
          >
            Create your first trip plan
          </h1>
          <p className="font-body text-[13px] leading-[19px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Enter your exact trip details, use your current location on demand, or choose points on
            the map to build official provider search links and track estimates. Saved on this
            device.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[12px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Route
            </span>
            <button
              type="button"
              onClick={handleSwapEndpoints}
              disabled={!origin && !dest && !originLocation && !destLocation && !originHub && !destHub}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-[11px] font-semibold disabled:opacity-40"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Swap origin &amp; destination</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="flex flex-col gap-2">
              <EndpointPickerField
                label="Starting Point"
                endpointRole="origin"
                value={origin}
                onChangeValue={setOrigin}
                location={originLocation}
                onChangeLocation={setOriginLocation}
                hubValue={originHub}
                onSelectNearbyStation={(station) => {
                  setOriginHub(station.verifiedStationCode || station.name);
                }}
                busStopValue={originBusStop}
                onSelectBusStop={setOriginBusStop}
                placeholder="Search starting city..."
                excludeName={dest}
                allowCurrentLocation
                mapsQuotaExceeded={mapsQuotaExceeded}
              />
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Origin Station Code / Name (optional, for trains)
                </span>
                <input
                  type="text"
                  value={originHub}
                  onChange={(e) => setOriginHub(e.target.value)}
                  placeholder="Enter exact station code or name"
                  className={inputClass}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Origin Bus City / Boarding Stop (optional)
                </span>
                <input
                  type="text"
                  value={originBusStop}
                  onChange={(e) => setOriginBusStop(e.target.value)}
                  placeholder="Enter boarding stop or bus stand"
                  className={inputClass}
                />
              </label>
            </div>

            <div className="flex flex-col gap-2">
              <EndpointPickerField
                label="Destination"
                endpointRole="dest"
                value={dest}
                onChangeValue={setDest}
                onSelectPlace={(place) => {
                  if (place.highlights && !places.trim()) {
                    setPlaces(place.highlights);
                  }
                }}
                location={destLocation}
                onChangeLocation={setDestLocation}
                hubValue={destHub}
                onSelectNearbyStation={(station) => {
                  setDestHub(station.verifiedStationCode || station.name);
                }}
                busStopValue={destBusStop}
                onSelectBusStop={setDestBusStop}
                placeholder="Search destination..."
                excludeName={origin}
                mapsQuotaExceeded={mapsQuotaExceeded}
              />
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Destination Station Code / Name (optional, for trains)
                </span>
                <input
                  type="text"
                  value={destHub}
                  onChange={(e) => setDestHub(e.target.value)}
                  placeholder="Enter exact station code or name"
                  className={inputClass}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Destination Bus City / Drop-off Stop (optional)
                </span>
                <input
                  type="text"
                  value={destBusStop}
                  onChange={(e) => setDestBusStop(e.target.value)}
                  placeholder="Enter drop-off stop or bus stand"
                  className={inputClass}
                />
              </label>
            </div>
          </div>

          <p className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Location privacy: browser location is requested only when you tap &ldquo;Use my current
            location&rdquo; and is never tracked in the background. Only the place name and
            coordinates you confirm are saved with this trip on this device.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Departure Date
            </span>
            <input
              type="date"
              value={departureDate}
              onChange={(e) => {
                const v = e.target.value;
                setDepartureDate(v);
                if (returnDate < v) setReturnDate(v);
                if (checkIn < v) setCheckIn(v);
              }}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Dep. Time
            </span>
            <input
              type="time"
              value={departureTime}
              onChange={(e) => setDepartureTime(e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Return Date
            </span>
            <input
              type="date"
              value={returnDate}
              min={departureDate}
              onChange={(e) => setReturnDate(e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Ret. Time
            </span>
            <input
              type="time"
              value={returnTime}
              onChange={(e) => setReturnTime(e.target.value)}
              className={inputClass}
            />
          </label>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Adults
            </span>
            <input
              type="number"
              min={1}
              max={15}
              value={adults}
              onChange={(e) => {
                const next = Math.max(1, Math.min(15, parseInt(e.target.value, 10) || 1));
                setAdults(next);
                setGuests(Math.max(1, next + children + seniors));
              }}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Children
            </span>
            <input
              type="number"
              min={0}
              max={10}
              value={children}
              onChange={(e) => {
                const next = Math.max(0, Math.min(10, parseInt(e.target.value, 10) || 0));
                setChildren(next);
                setGuests(Math.max(1, adults + next + seniors));
              }}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Seniors
            </span>
            <input
              type="number"
              min={0}
              max={10}
              value={seniors}
              onChange={(e) => {
                const next = Math.max(0, Math.min(10, parseInt(e.target.value, 10) || 0));
                setSeniors(next);
                setGuests(Math.max(1, adults + children + next));
              }}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Preferred Bus / Train Class
            </span>
            <select
              value={preferredClass}
              onChange={(e) => setPreferredClass(e.target.value as TransportClassPreference)}
              className={inputClass}
            >
              {(Object.keys(TRANSPORT_CLASS_LABELS) as TransportClassPreference[]).map((k) => (
                <option key={k} value={k}>
                  {TRANSPORT_CLASS_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Comfort Level
            </span>
            <select
              value={comfortLevel}
              onChange={(e) => setComfortLevel(e.target.value as ComfortLevel)}
              className={inputClass}
            >
              {(Object.keys(COMFORT_LABELS) as ComfortLevel[]).map((k) => (
                <option key={k} value={k}>
                  {COMFORT_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Check-in
            </span>
            <input
              type="date"
              value={checkIn}
              onChange={(e) => {
                const v = e.target.value;
                setCheckIn(v);
                if (checkOut < v) setCheckOut(v);
              }}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Check-out
            </span>
            <input
              type="date"
              value={checkOut}
              min={checkIn}
              onChange={(e) => setCheckOut(e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Guests
            </span>
            <input
              type="number"
              min={1}
              max={20}
              value={guests}
              onChange={(e) => setGuests(Math.max(1, Math.min(20, parseInt(e.target.value, 10) || 1)))}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Rooms
            </span>
            <input
              type="number"
              min={1}
              max={10}
              value={rooms}
              onChange={(e) => setRooms(Math.max(1, Math.min(10, parseInt(e.target.value, 10) || 1)))}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </label>
        </div>

        <label className="flex flex-col gap-1">
          <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
            Places to Visit (comma-separated, for local rides)
          </span>
          <input
            type="text"
            value={places}
            onChange={(e) => setPlaces(e.target.value)}
            placeholder="Optional places to check routes between"
            className={inputClass}
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Total Budget (₹, optional)
            </span>
            <input
              type="number"
              min={0}
              step={100}
              value={budgetText}
              onChange={(e) => setBudgetText(e.target.value)}
              placeholder="Enter total budget (optional)"
              className={`${inputClass} font-mono font-semibold tabular-nums`}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Food Preferences
            </span>
            <select
              value={foodPreferences}
              onChange={(e) => setFoodPreferences(e.target.value as FoodPreference)}
              className={inputClass}
            >
              {(Object.keys(FOOD_PREFERENCE_LABELS) as FoodPreference[]).map((k) => (
                <option key={k} value={k}>
                  {FOOD_PREFERENCE_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
        </div>

        {errorMsg ? (
          <p
            role="alert"
            className="px-3 py-2 rounded bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-[12px] font-semibold"
          >
            {errorMsg}
          </p>
        ) : null}

        <button
          type="submit"
          className="w-full py-2.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container transition-colors font-label text-[14px] font-semibold min-h-[44px]"
        >
          Create Trip Plan
        </button>
      </form>
    </section>
  );
}
