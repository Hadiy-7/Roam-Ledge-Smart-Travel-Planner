import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeftRight, Bookmark, Check, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  COMFORT_LABELS,
  EMPTY_BUDGET_ASSUMPTIONS,
  FOOD_PREFERENCE_LABELS,
  formatINR,
  formatShortDate,
  getDefaultDates,
  parsePlacesList,
  TRANSPORT_CLASS_LABELS,
} from '../data/tripData';
import type {
  BudgetAssumptions,
  BudgetSummary,
  ComfortLevel,
  FoodPreference,
  SavedLocationPoint,
  TransportClassPreference,
  TripPlan,
} from '../types/travel';
import { formatCoords, swapTripEndpoints } from '../utils/location';
import {
  applyTripDateChange,
  formatRoomsLabel,
  formatStaySummaryLabel,
  isSameDayTrip,
  MAX_ROOMS,
  MIN_ROOMS,
  parseRoomsInput,
} from '../utils/tripDates';
import { BudgetBreakdownCard } from './BudgetBreakdownCard';
import { EndpointPickerField } from './EndpointPickerField';
import { LastCheckedBar } from './LastCheckedBar';

interface TripSetupPanelProps {
  plans: TripPlan[];
  activePlan: TripPlan;
  budgetSummary: BudgetSummary;
  lastCheckedAt: string | null;
  isChecking: boolean;
  onRefreshCheck: () => void;
  onSelectPlan: (id: string) => void;
  onSavePlan: () => void;
  onCreatePlan: (data: Omit<TripPlan, 'id' | 'name'>) => void;
  onUpdatePlan: (id: string, patch: Partial<TripPlan>) => void;
  onDeletePlan: (id: string) => void;
  budgetInputRef?: React.RefObject<HTMLInputElement | null>;
  mapsQuotaExceeded?: boolean;
}

export function TripSetupPanel({
  plans,
  activePlan,
  budgetSummary,
  lastCheckedAt,
  isChecking,
  onRefreshCheck,
  onSelectPlan,
  onSavePlan,
  onCreatePlan,
  onUpdatePlan,
  onDeletePlan,
  budgetInputRef,
  mapsQuotaExceeded = false,
}: TripSetupPanelProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [justSaved, setJustSaved] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [originDraft, setOriginDraft] = useState(activePlan.origin);
  const [originLocationDraft, setOriginLocationDraft] = useState<SavedLocationPoint | null>(
    activePlan.originLocation ?? null
  );
  const [destDraft, setDestDraft] = useState(activePlan.dest);
  const [destLocationDraft, setDestLocationDraft] = useState<SavedLocationPoint | null>(
    activePlan.destLocation ?? null
  );
  const [depDateDraft, setDepDateDraft] = useState(activePlan.departureDate);
  const [depTimeDraft, setDepTimeDraft] = useState(activePlan.departureTime);
  const [retDateDraft, setRetDateDraft] = useState(activePlan.returnDate);
  const [retTimeDraft, setRetTimeDraft] = useState(activePlan.returnTime);
  const [adultsDraft, setAdultsDraft] = useState(activePlan.passengerCategories.adults);
  const [childrenDraft, setChildrenDraft] = useState(activePlan.passengerCategories.children);
  const [seniorsDraft, setSeniorsDraft] = useState(activePlan.passengerCategories.seniors);
  const [classDraft, setClassDraft] = useState<TransportClassPreference>(activePlan.preferredClass);
  const [comfortDraft, setComfortDraft] = useState<ComfortLevel>(activePlan.comfortLevel);
  const [checkInDraft, setCheckInDraft] = useState(activePlan.checkIn);
  const [checkOutDraft, setCheckOutDraft] = useState(activePlan.checkOut);
  const [guestsDraft, setGuestsDraft] = useState(activePlan.guests);
  const [roomsDraft, setRoomsDraft] = useState(activePlan.rooms);
  const [roomsBeforeSameDay, setRoomsBeforeSameDay] = useState<number | null>(null);
  const [placesDraft, setPlacesDraft] = useState(activePlan.places);
  const [foodDraft, setFoodDraft] = useState<FoodPreference>(activePlan.foodPreferences);

  const syncDraftFromPlan = (plan: TripPlan) => {
    setOriginDraft(plan.origin);
    setOriginLocationDraft(plan.originLocation ?? null);
    setDestDraft(plan.dest);
    setDestLocationDraft(plan.destLocation ?? null);
    setDepDateDraft(plan.departureDate);
    setDepTimeDraft(plan.departureTime);
    setRetDateDraft(plan.returnDate);
    setRetTimeDraft(plan.returnTime);
    setAdultsDraft(plan.passengerCategories.adults);
    setChildrenDraft(plan.passengerCategories.children);
    setSeniorsDraft(plan.passengerCategories.seniors);
    setClassDraft(plan.preferredClass);
    setComfortDraft(plan.comfortLevel);
    setCheckInDraft(plan.checkIn);
    setCheckOutDraft(plan.checkOut);
    setGuestsDraft(plan.guests);
    setRoomsDraft(parseRoomsInput(plan.rooms, 0));
    setRoomsBeforeSameDay(null);
    setPlacesDraft(plan.places);
    setFoodDraft(plan.foodPreferences);
    setFormError(null);
  };

  useEffect(() => {
    if (!isCreatingNew) {
      syncDraftFromPlan(activePlan);
    }
  }, [activePlan, isCreatingNew]);

  const placeChips = parsePlacesList(activePlan.places);
  const activeSameDay = isSameDayTrip(activePlan.departureDate, activePlan.returnDate);
  const draftSameDay = isSameDayTrip(depDateDraft, retDateDraft);

  const handleDraftDateChange = (nextDep: string, nextRet: string) => {
    const next = applyTripDateChange(
      {
        departureDate: depDateDraft,
        returnDate: retDateDraft,
        checkIn: checkInDraft,
        checkOut: checkOutDraft,
        rooms: roomsDraft,
        roomsBeforeSameDay,
      },
      nextDep,
      nextRet
    );
    setDepDateDraft(next.departureDate);
    setRetDateDraft(next.returnDate);
    setCheckInDraft(next.checkIn);
    setCheckOutDraft(next.checkOut);
    setRoomsDraft(next.rooms);
    setRoomsBeforeSameDay(next.roomsBeforeSameDay);
  };

  const handleSaveClick = () => {
    onSavePlan();
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 2000);
  };

  const handleNewPlanClick = () => {
    const defaults = getDefaultDates();
    setIsCreatingNew(true);
    setIsEditing(true);
    setOriginDraft('');
    setOriginLocationDraft(null);
    setDestDraft('');
    setDestLocationDraft(null);
    setDepDateDraft(defaults.departureDate);
    setDepTimeDraft('21:00');
    setRetDateDraft(defaults.returnDate);
    setRetTimeDraft('20:00');
    setAdultsDraft(1);
    setChildrenDraft(0);
    setSeniorsDraft(0);
    setClassDraft('any');
    setComfortDraft('balanced');
    setCheckInDraft(defaults.checkIn);
    setCheckOutDraft(defaults.checkOut);
    setGuestsDraft(1);
    setRoomsDraft(1);
    setRoomsBeforeSameDay(null);
    setPlacesDraft('');
    setFoodDraft('any');
    setFormError(null);
  };

  const handleSwapDrafts = () => {
    const swapped = swapTripEndpoints({
      origin: originDraft,
      originLocation: originLocationDraft,
      dest: destDraft,
      destLocation: destLocationDraft,
    });
    setOriginDraft(swapped.origin);
    setOriginLocationDraft(swapped.originLocation ?? null);
    setDestDraft(swapped.dest);
    setDestLocationDraft(swapped.destLocation ?? null);
  };

  const handleSwapActivePlan = () => {
    const swapped = swapTripEndpoints({
      origin: activePlan.origin,
      originHub: activePlan.originHub,
      originBusStop: activePlan.originBusStop,
      originLocation: activePlan.originLocation ?? null,
      dest: activePlan.dest,
      destHub: activePlan.destHub,
      destBusStop: activePlan.destBusStop,
      destLocation: activePlan.destLocation ?? null,
    });
    onUpdatePlan(activePlan.id, swapped);
  };

  const handleToggleEdit = () => {
    if (isEditing && !isCreatingNew) {
      setIsEditing(false);
      return;
    }
    setIsCreatingNew(false);
    syncDraftFromPlan(activePlan);
    setIsEditing(true);
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    const o = originDraft.trim();
    const d = destDraft.trim();
    if (!o || !d) {
      setFormError('Please enter or select both a starting point and a destination.');
      return;
    }
    setFormError(null);
    const safeRet = retDateDraft >= depDateDraft ? retDateDraft : depDateDraft;
    const sameDay = isSameDayTrip(depDateDraft, safeRet);
    const safeOut =
      sameDay ? '' : checkInDraft && checkOutDraft && checkOutDraft < checkInDraft ? checkInDraft : checkOutDraft;
    const adults = Math.max(1, Math.min(15, adultsDraft));
    const children = Math.max(0, Math.min(10, childrenDraft));
    const seniors = Math.max(0, Math.min(10, seniorsDraft));
    const totalTravellers = Math.max(1, adults + children + seniors);

    const payload: Omit<TripPlan, 'id' | 'name'> = {
      origin: o,
      originLocation: originLocationDraft,
      dest: d,
      destLocation: destLocationDraft,
      departureDate: depDateDraft,
      departureTime: depTimeDraft,
      returnDate: safeRet,
      returnTime: retTimeDraft,
      travellers: totalTravellers,
      passengerCategories: { adults, children, seniors },
      preferredClass: classDraft,
      comfortLevel: comfortDraft,
      checkIn: sameDay ? '' : checkInDraft,
      checkOut: sameDay ? '' : safeOut,
      guests: Math.max(1, Math.min(20, guestsDraft)),
      rooms: sameDay ? 0 : parseRoomsInput(roomsDraft, 0),
      places: placesDraft.trim(),
      budget: isCreatingNew ? null : activePlan.budget,
      budgetIsUserSet: isCreatingNew ? false : activePlan.budgetIsUserSet,
      foodPreferences: foodDraft,
      budgetAssumptions: isCreatingNew ? { ...EMPTY_BUDGET_ASSUMPTIONS } : activePlan.budgetAssumptions,
    };

    if (isCreatingNew) {
      onCreatePlan(payload);
      setIsCreatingNew(false);
    } else {
      onUpdatePlan(activePlan.id, payload);
    }
    setIsEditing(false);
  };

  const handleUpdateAssumptions = (patch: Partial<BudgetAssumptions>) => {
    onUpdatePlan(activePlan.id, {
      budgetAssumptions: { ...activePlan.budgetAssumptions, ...patch },
    });
  };

  const inputClass =
    'w-full rounded px-2 py-1.5 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-[12px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary';

  return (
    <div className="flex flex-col gap-4">
      {/* Saved Trip Plans Card */}
      <section
        aria-labelledby="saved-plans-heading"
        className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="saved-plans-heading"
              className="font-headline text-[16px] leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface"
            >
              Saved Plans{' '}
              <span className="font-mono text-[12px] font-medium tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                ({plans.length})
              </span>
            </h2>
            <p className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Saved on this device
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleSaveClick}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-outline-variant dark:border-dark-outline-variant text-[12px] font-label font-semibold min-h-[32px]"
            >
              {justSaved ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>{justSaved ? 'Saved' : 'Save'}</span>
            </button>
            <button
              type="button"
              onClick={handleNewPlanClick}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[12px] font-label font-semibold min-h-[32px]"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New Plan</span>
            </button>
          </div>
        </div>

        <ul aria-label="All saved trip plans" className="flex flex-col gap-2">
          {plans.map((plan) => {
            const isActive = plan.id === activePlan.id;
            if (renamingId === plan.id) {
              return (
                <li
                  key={plan.id}
                  className="p-2 rounded bg-light-secondary-container dark:bg-dark-secondary-container border border-light-primary dark:border-dark-primary"
                >
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      onUpdatePlan(plan.id, { name: renameDraft.trim() || `${plan.dest} Trip` });
                      setRenamingId(null);
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      aria-label="Plan name"
                      className="flex-1 min-w-0 rounded px-2 py-2 min-h-[40px] bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-primary dark:border-dark-primary font-body text-[12px]"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[12px] font-semibold"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingId(null)}
                      className="px-2 py-1 rounded bg-light-surface-container dark:bg-dark-surface-container-high font-label text-[12px] font-semibold"
                    >
                      Cancel
                    </button>
                  </form>
                </li>
              );
            }

            return (
              <li
                key={plan.id}
                className={`flex items-center justify-between gap-2 p-2.5 rounded border ${
                  isActive
                    ? 'bg-light-secondary-container dark:bg-dark-secondary-container border-light-primary dark:border-dark-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectPlan(plan.id);
                    setIsCreatingNew(false);
                    setIsEditing(false);
                  }}
                  className="flex-1 min-w-0 text-left rounded"
                >
                  <span className="block font-title text-[14px] leading-[19px] font-semibold truncate text-light-on-surface dark:text-dark-on-surface">
                    {plan.name || `${plan.dest} Trip`}
                  </span>
                  <span className="block font-body text-[11px] leading-[15px] truncate tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {plan.origin} → {plan.dest} · {plan.travellers}T
                    {plan.budget !== null && plan.budget > 0 ? ` · ${formatINR(plan.budget)}` : ''}
                  </span>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setRenamingId(plan.id);
                      setRenameDraft(plan.name || `${plan.dest} Trip`);
                    }}
                    aria-label={`Rename ${plan.name || plan.dest}`}
                    className="w-10 h-10 inline-flex items-center justify-center rounded bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    <Pencil className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePlan(plan.id)}
                    aria-label={`Delete ${plan.name || plan.dest}`}
                    className="w-10 h-10 inline-flex items-center justify-center rounded bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Trip Search Inputs Card */}
      <section
        aria-labelledby="trip-setup-heading"
        className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h2
            id="trip-setup-heading"
            className="font-headline text-[16px] leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface"
          >
            {isCreatingNew ? 'New Trip Search' : 'Trip Search Inputs'}
          </h2>
          <button
            type="button"
            onClick={handleToggleEdit}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-[12px] font-semibold min-h-[40px]"
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isEditing ? 'Close' : 'Edit'}</span>
          </button>
        </div>

        {!isEditing ? (
          <div className="flex flex-col gap-2.5 text-[12px]">
            <div className="flex flex-col gap-1.5">
              <div className="grid grid-cols-2 gap-2">
                <div className="p-2.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
                  <span className="block text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    From
                  </span>
                  <span className="block font-title text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                    {activePlan.origin}
                  </span>
                  {activePlan.originLocation ? (
                    <span className="block font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      Pin: {formatCoords(activePlan.originLocation.lat, activePlan.originLocation.lng, 3)}
                    </span>
                  ) : null}
                </div>
                <div className="p-2.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
                  <span className="block text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    To
                  </span>
                  <span className="block font-title text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                    {activePlan.dest}
                  </span>
                  {activePlan.destLocation ? (
                    <span className="block font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      Pin: {formatCoords(activePlan.destLocation.lat, activePlan.destLocation.lng, 3)}
                    </span>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                onClick={handleSwapActivePlan}
                className="self-end inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface min-h-[40px]"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Swap origin &amp; destination</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="p-2 rounded bg-light-surface-container-low dark:bg-dark-surface-container">
                <span className="block text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Travel dates
                </span>
                <span className="block font-mono text-[11px] leading-[16px] font-medium tabular-nums text-light-on-surface dark:text-dark-on-surface">
                  Dep: {formatShortDate(activePlan.departureDate)}
                </span>
                <span className="block font-mono text-[11px] leading-[16px] font-medium tabular-nums text-light-on-surface dark:text-dark-on-surface">
                  Ret: {formatShortDate(activePlan.returnDate)}
                </span>
              </div>
              <div className="p-2 rounded bg-light-surface-container-low dark:bg-dark-surface-container">
                <span className="block text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Stay ({formatStaySummaryLabel(budgetSummary.nights, activePlan.rooms, activeSameDay)})
                </span>
                <span className="block font-mono text-[11px] font-medium tabular-nums text-light-on-surface dark:text-dark-on-surface">
                  {activeSameDay
                    ? '0 nights · no stay'
                    : `${activePlan.guests} guest${activePlan.guests === 1 ? '' : 's'} · ${formatRoomsLabel(activePlan.rooms)}`}
                </span>
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
              <div>
                <dt className="text-light-on-surface-variant dark:text-dark-on-surface-variant">Passengers</dt>
                <dd className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {activePlan.passengerCategories.adults}A
                  {activePlan.passengerCategories.children > 0 ? `, ${activePlan.passengerCategories.children}C` : ''}
                  {activePlan.passengerCategories.seniors > 0 ? `, ${activePlan.passengerCategories.seniors}S` : ''}
                </dd>
              </div>
              <div>
                <dt className="text-light-on-surface-variant dark:text-dark-on-surface-variant">Class / Comfort</dt>
                <dd className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {TRANSPORT_CLASS_LABELS[activePlan.preferredClass]} · {COMFORT_LABELS[activePlan.comfortLevel]}
                </dd>
              </div>
              <div>
                <dt className="text-light-on-surface-variant dark:text-dark-on-surface-variant">Food pref.</dt>
                <dd className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {FOOD_PREFERENCE_LABELS[activePlan.foodPreferences]}
                </dd>
              </div>
              <div>
                <dt className="text-light-on-surface-variant dark:text-dark-on-surface-variant">Places</dt>
                <dd className="font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                  {placeChips.length > 0 ? placeChips.join(', ') : 'None added'}
                </dd>
              </div>
            </dl>
          </div>
        ) : (
          <form onSubmit={handleFormSubmit} className="flex flex-col gap-2.5">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSwapDrafts}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface min-h-[40px]"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Swap</span>
              </button>
            </div>
            <EndpointPickerField
              label="Starting Point"
              endpointRole="origin"
              value={originDraft}
              onChangeValue={setOriginDraft}
              location={originLocationDraft}
              onChangeLocation={setOriginLocationDraft}
              placeholder="Search starting city..."
              excludeName={destDraft}
              allowCurrentLocation
              mapsQuotaExceeded={mapsQuotaExceeded}
            />
            <EndpointPickerField
              label="Destination"
              endpointRole="dest"
              value={destDraft}
              onChangeValue={setDestDraft}
              onSelectPlace={(place) => {
                if (place.highlights && (isCreatingNew || !placesDraft.trim())) {
                  setPlacesDraft(place.highlights);
                }
              }}
              location={destLocationDraft}
              onChangeLocation={setDestLocationDraft}
              placeholder="Search destination..."
              excludeName={originDraft}
              mapsQuotaExceeded={mapsQuotaExceeded}
            />
            {formError ? (
              <p role="alert" className="rounded px-2.5 py-1.5 bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container text-[11px] font-label font-semibold">
                {formError}
              </p>
            ) : null}

            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold">Departure Date</span>
                <input
                  type="date"
                  value={depDateDraft}
                  onChange={(e) => handleDraftDateChange(e.target.value, retDateDraft)}
                  className={inputClass}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold">Dep. Time</span>
                <input type="time" value={depTimeDraft} onChange={(e) => setDepTimeDraft(e.target.value)} className={inputClass} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold">Return Date</span>
                <input
                  type="date"
                  min={depDateDraft}
                  value={retDateDraft}
                  onChange={(e) => handleDraftDateChange(depDateDraft, e.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold">Ret. Time</span>
                <input type="time" value={retTimeDraft} onChange={(e) => setRetTimeDraft(e.target.value)} className={inputClass} />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold">Adults</span>
                <input type="number" min={1} max={15} value={adultsDraft} onChange={(e) => setAdultsDraft(parseInt(e.target.value, 10) || 1)} className={inputClass} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold">Children</span>
                <input type="number" min={0} max={10} value={childrenDraft} onChange={(e) => setChildrenDraft(parseInt(e.target.value, 10) || 0)} className={inputClass} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold">Seniors</span>
                <input type="number" min={0} max={10} value={seniorsDraft} onChange={(e) => setSeniorsDraft(parseInt(e.target.value, 10) || 0)} className={inputClass} />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold">Class</span>
                <select value={classDraft} onChange={(e) => setClassDraft(e.target.value as TransportClassPreference)} className={inputClass}>
                  {(Object.keys(TRANSPORT_CLASS_LABELS) as TransportClassPreference[]).map((k) => (
                    <option key={k} value={k}>{TRANSPORT_CLASS_LABELS[k]}</option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold">Comfort</span>
                <select value={comfortDraft} onChange={(e) => setComfortDraft(e.target.value as ComfortLevel)} className={inputClass}>
                  {(Object.keys(COMFORT_LABELS) as ComfortLevel[]).map((k) => (
                    <option key={k} value={k}>{COMFORT_LABELS[k]}</option>
                  ))}
                </select>
              </label>
            </div>

            {draftSameDay ? (
              <p className="rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Same-day trip — no stay needed. Lodging cost will be ₹0.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-semibold">Check-in</span>
                  <input
                    type="date"
                    value={checkInDraft}
                    onChange={(e) => {
                      const v = e.target.value;
                      setCheckInDraft(v);
                      if (checkOutDraft && checkOutDraft < v) setCheckOutDraft(v);
                    }}
                    className={inputClass}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-semibold">Check-out</span>
                  <input type="date" min={checkInDraft || undefined} value={checkOutDraft} onChange={(e) => setCheckOutDraft(e.target.value)} className={inputClass} />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-semibold">Guests</span>
                  <input type="number" min={1} max={20} value={guestsDraft} onChange={(e) => setGuestsDraft(parseInt(e.target.value, 10) || 1)} className={inputClass} />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-semibold">Rooms</span>
                  <input
                    type="number"
                    min={MIN_ROOMS}
                    max={MAX_ROOMS}
                    value={roomsDraft}
                    onChange={(e) => setRoomsDraft(parseRoomsInput(e.target.value, 0))}
                    className={inputClass}
                  />
                </label>
              </div>
            )}

            <label className="flex flex-col gap-1">
              <span className="font-label text-[11px] font-semibold">Places to visit</span>
              <input type="text" value={placesDraft} onChange={(e) => setPlacesDraft(e.target.value)} placeholder="Comma-separated stops" className={inputClass} />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-[11px] font-semibold">Food preferences</span>
              <select value={foodDraft} onChange={(e) => setFoodDraft(e.target.value as FoodPreference)} className={inputClass}>
                {(Object.keys(FOOD_PREFERENCE_LABELS) as FoodPreference[]).map((k) => (
                  <option key={k} value={k}>{FOOD_PREFERENCE_LABELS[k]}</option>
                ))}
              </select>
            </label>

            <button
              type="submit"
              className="w-full py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[13px] font-semibold min-h-[38px]"
            >
              {isCreatingNew ? 'Create Trip Plan' : 'Update Search Inputs'}
            </button>
          </form>
        )}

        <LastCheckedBar
          lastCheckedAt={lastCheckedAt}
          isChecking={isChecking}
          onRefresh={onRefreshCheck}
          compact
        />
      </section>

      <BudgetBreakdownCard
        summary={budgetSummary}
        assumptions={activePlan.budgetAssumptions}
        budgetInputRef={budgetInputRef}
        onUpdateBudgetTarget={(budget) =>
          onUpdatePlan(activePlan.id, {
            budget,
            budgetIsUserSet: budget !== null && budget > 0,
          })
        }
        onUpdateAssumptions={handleUpdateAssumptions}
      />
    </div>
  );
}
