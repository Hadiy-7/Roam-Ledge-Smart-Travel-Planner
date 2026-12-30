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
  const [originHubDraft, setOriginHubDraft] = useState(activePlan.originHub);
  const [originBusStopDraft, setOriginBusStopDraft] = useState(activePlan.originBusStop || '');
  const [originLocationDraft, setOriginLocationDraft] = useState<SavedLocationPoint | null>(
    activePlan.originLocation ?? null
  );
  const [destDraft, setDestDraft] = useState(activePlan.dest);
  const [destHubDraft, setDestHubDraft] = useState(activePlan.destHub);
  const [destBusStopDraft, setDestBusStopDraft] = useState(activePlan.destBusStop || '');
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
  const [placesDraft, setPlacesDraft] = useState(activePlan.places);
  const [foodDraft, setFoodDraft] = useState<FoodPreference>(activePlan.foodPreferences);

  const syncDraftFromPlan = (plan: TripPlan) => {
    setOriginDraft(plan.origin);
    setOriginHubDraft(plan.originHub);
    setOriginBusStopDraft(plan.originBusStop || '');
    setOriginLocationDraft(plan.originLocation ?? null);
    setDestDraft(plan.dest);
    setDestHubDraft(plan.destHub);
    setDestBusStopDraft(plan.destBusStop || '');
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
    setRoomsDraft(plan.rooms);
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
    setOriginHubDraft('');
    setOriginBusStopDraft('');
    setOriginLocationDraft(null);
    setDestDraft('');
    setDestHubDraft('');
    setDestBusStopDraft('');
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
    setPlacesDraft('');
    setFoodDraft('any');
    setFormError(null);
  };

  const handleSwapDrafts = () => {
    const swapped = swapTripEndpoints({
      origin: originDraft,
      originHub: originHubDraft,
      originBusStop: originBusStopDraft,
      originLocation: originLocationDraft,
      dest: destDraft,
      destHub: destHubDraft,
      destBusStop: destBusStopDraft,
      destLocation: destLocationDraft,
    });
    setOriginDraft(swapped.origin);
    setOriginHubDraft(swapped.originHub);
    setOriginBusStopDraft(swapped.originBusStop || '');
    setOriginLocationDraft(swapped.originLocation ?? null);
    setDestDraft(swapped.dest);
    setDestHubDraft(swapped.destHub);
    setDestBusStopDraft(swapped.destBusStop || '');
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
    const safeOut = checkOutDraft >= checkInDraft ? checkOutDraft : checkInDraft;
    const adults = Math.max(1, Math.min(15, adultsDraft));
    const children = Math.max(0, Math.min(10, childrenDraft));
    const seniors = Math.max(0, Math.min(10, seniorsDraft));
    const totalTravellers = Math.max(1, adults + children + seniors);

    const payload: Omit<TripPlan, 'id' | 'name'> = {
      origin: o,
      originHub: originHubDraft.trim(),
      originBusStop: originBusStopDraft.trim(),
      originLocation: originLocationDraft,
      dest: d,
      destHub: destHubDraft.trim(),
      destBusStop: destBusStopDraft.trim(),
      destLocation: destLocationDraft,
      departureDate: depDateDraft,
      departureTime: depTimeDraft,
      returnDate: safeRet,
      returnTime: retTimeDraft,
      travellers: totalTravellers,
      passengerCategories: { adults, children, seniors },
      preferredClass: classDraft,
      comfortLevel: comfortDraft,
      checkIn: checkInDraft,
      checkOut: safeOut,
      guests: Math.max(1, Math.min(20, guestsDraft)),
      rooms: Math.max(1, Math.min(10, roomsDraft)),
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
                      autoFocus
                      className="flex-1 min-w-0 rounded px-2 py-1 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-primary dark:border-dark-primary font-body text-[12px]"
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
                    className="w-7 h-7 inline-flex items-center justify-center rounded bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePlan(plan.id)}
                    aria-label={`Delete ${plan.name || plan.dest}`}
                    className="w-7 h-7 inline-flex items-center justify-center rounded bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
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
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-[12px] font-semibold min-h-[30px]"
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
                    {activePlan.originHub ? ` (${activePlan.originHub})` : ''}
                  </span>
                  {activePlan.originBusStop ? (
                    <span className="block text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      Bus stop: {activePlan.originBusStop}
                    </span>
                  ) : null}
                  {activePlan.originLocation ? (
                    <span className="block font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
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
                    {activePlan.destHub ? ` (${activePlan.destHub})` : ''}
                  </span>
                  {activePlan.destBusStop ? (
                    <span className="block text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      Bus stop: {activePlan.destBusStop}
                    </span>
                  ) : null}
                  {activePlan.destLocation ? (
                    <span className="block font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      Pin: {formatCoords(activePlan.destLocation.lat, activePlan.destLocation.lng, 3)}
                    </span>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                onClick={handleSwapActivePlan}
                className="self-end inline-flex items-center gap-1 px-2 py-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface"
              >
                <ArrowLeftRight className="w-3 h-3" aria-hidden="true" />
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
                  Stay ({budgetSummary.nights} night{budgetSummary.nights === 1 ? '' : 's'})
                </span>
                <span className="block font-mono text-[11px] font-medium tabular-nums text-light-on-surface dark:text-dark-on-surface">
                  {activePlan.guests} guest{activePlan.guests === 1 ? '' : 's'} · {activePlan.rooms} room{activePlan.rooms === 1 ? '' : 's'}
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
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface"
              >
                <ArrowLeftRight className="w-3 h-3" aria-hidden="true" />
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
              hubValue={originHubDraft}
              onSelectNearbyStation={(st) => setOriginHubDraft(st.verifiedStationCode || st.name)}
              busStopValue={originBusStopDraft}
              onSelectBusStop={setOriginBusStopDraft}
              placeholder="Search starting city..."
              excludeName={destDraft}
              allowCurrentLocation
              mapsQuotaExceeded={mapsQuotaExceeded}
            />
            <input
              type="text"
              aria-label="Origin station or airport"
              value={originHubDraft}
              onChange={(e) => setOriginHubDraft(e.target.value)}
              placeholder="Origin station code / name (optional)"
              className={inputClass}
            />
            <input
              type="text"
              aria-label="Origin bus boarding stop"
              value={originBusStopDraft}
              onChange={(e) => setOriginBusStopDraft(e.target.value)}
              placeholder="Origin bus boarding stop (optional)"
              className={inputClass}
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
              hubValue={destHubDraft}
              onSelectNearbyStation={(st) => setDestHubDraft(st.verifiedStationCode || st.name)}
              busStopValue={destBusStopDraft}
              onSelectBusStop={setDestBusStopDraft}
              placeholder="Search destination..."
              excludeName={originDraft}
              mapsQuotaExceeded={mapsQuotaExceeded}
            />
            <input
              type="text"
              aria-label="Destination station or airport"
              value={destHubDraft}
              onChange={(e) => setDestHubDraft(e.target.value)}
              placeholder="Destination station code / name (optional)"
              className={inputClass}
            />
            <input
              type="text"
              aria-label="Destination bus drop-off stop"
              value={destBusStopDraft}
              onChange={(e) => setDestBusStopDraft(e.target.value)}
              placeholder="Destination bus drop-off stop (optional)"
              className={inputClass}
            />
            {formError ? (
              <p role="alert" className="rounded px-2.5 py-1.5 bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container text-[11px] font-label font-semibold">
                {formError}
              </p>
            ) : null}

            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold">Departure Date</span>
                <input type="date" value={depDateDraft} onChange={(e) => setDepDateDraft(e.target.value)} className={inputClass} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold">Dep. Time</span>
                <input type="time" value={depTimeDraft} onChange={(e) => setDepTimeDraft(e.target.value)} className={inputClass} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold">Return Date</span>
                <input type="date" min={depDateDraft} value={retDateDraft} onChange={(e) => setRetDateDraft(e.target.value)} className={inputClass} />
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

            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold">Check-in</span>
                <input type="date" value={checkInDraft} onChange={(e) => setCheckInDraft(e.target.value)} className={inputClass} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold">Check-out</span>
                <input type="date" min={checkInDraft} value={checkOutDraft} onChange={(e) => setCheckOutDraft(e.target.value)} className={inputClass} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold">Guests</span>
                <input type="number" min={1} max={20} value={guestsDraft} onChange={(e) => setGuestsDraft(parseInt(e.target.value, 10) || 1)} className={inputClass} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold">Rooms</span>
                <input type="number" min={1} max={10} value={roomsDraft} onChange={(e) => setRoomsDraft(parseInt(e.target.value, 10) || 1)} className={inputClass} />
              </label>
            </div>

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
