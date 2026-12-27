import { useEffect, useState, type FormEvent } from 'react';
import { Bookmark, Check, Minus, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { formatINR } from '../data/tripData';
import type { SyncState } from '../hooks/useSyncTimer';
import type { TripEstimate, TripPlan } from '../types/travel';
import { SyncBar } from './SyncBar';
import { PlaceAutocomplete } from './PlaceAutocomplete';

interface TripSetupPanelProps {
  plans: TripPlan[];
  activePlan: TripPlan;
  estimate: TripEstimate;
  sync: SyncState;
  onSelectPlan: (id: string) => void;
  onSavePlan: () => void;
  onCreatePlan: (data: Omit<TripPlan, 'id' | 'name'>) => void;
  onUpdatePlan: (id: string, patch: Partial<TripPlan>) => void;
  onDeletePlan: (id: string) => void;
  budgetInputRef?: React.RefObject<HTMLInputElement | null>;
}

export function TripSetupPanel({
  plans,
  activePlan,
  estimate,
  sync,
  onSelectPlan,
  onSavePlan,
  onCreatePlan,
  onUpdatePlan,
  onDeletePlan,
  budgetInputRef,
}: TripSetupPanelProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [justSaved, setJustSaved] = useState(false);

  const [originDraft, setOriginDraft] = useState(activePlan.origin);
  const [destDraft, setDestDraft] = useState(activePlan.dest);
  const [placesDraft, setPlacesDraft] = useState(activePlan.places);
  const [travellersDraft, setTravellersDraft] = useState(String(activePlan.travellers));

  useEffect(() => {
    if (!isCreatingNew) {
      setOriginDraft(activePlan.origin);
      setDestDraft(activePlan.dest);
      setPlacesDraft(activePlan.places);
      setTravellersDraft(String(activePlan.travellers));
    }
  }, [activePlan, isCreatingNew]);

  const placeChips = activePlan.places
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  const budgetVal = activePlan.budget || 0;
  const diff = budgetVal - estimate.total;
  const pct = budgetVal > 0 ? Math.round((estimate.total / budgetVal) * 100) : 0;
  const isOverBudget = diff < 0;

  const handleSaveClick = () => {
    onSavePlan();
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 2000);
  };

  const handleNewPlanClick = () => {
    setIsCreatingNew(true);
    setIsEditing(true);
    setOriginDraft('');
    setDestDraft('');
    setPlacesDraft('');
    setTravellersDraft('1');
  };

  const handleToggleEdit = () => {
    if (isEditing && !isCreatingNew) {
      setIsEditing(false);
      return;
    }
    setIsCreatingNew(false);
    setOriginDraft(activePlan.origin);
    setDestDraft(activePlan.dest);
    setPlacesDraft(activePlan.places);
    setTravellersDraft(String(activePlan.travellers));
    setIsEditing(true);
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    const originVal = originDraft.trim() || 'Bengaluru';
    const destVal = destDraft.trim() || 'New Destination';
    const placesVal = placesDraft.trim() || 'City Center';
    const travellersVal = Math.max(1, Math.min(20, parseInt(travellersDraft, 10) || 1));

    if (isCreatingNew) {
      onCreatePlan({
        origin: originVal,
        dest: destVal,
        places: placesVal,
        travellers: travellersVal,
        budget: activePlan.budget || 6500,
      });
      setIsCreatingNew(false);
    } else {
      onUpdatePlan(activePlan.id, {
        origin: originVal,
        dest: destVal,
        places: placesVal,
        travellers: travellersVal,
      });
    }
    setIsEditing(false);
  };

  const handleRenameStart = (plan: TripPlan) => {
    setRenamingId(plan.id);
    setRenameDraft(plan.name || `${plan.dest} Trip`);
  };

  const handleRenameSubmit = (e: FormEvent, plan: TripPlan) => {
    e.preventDefault();
    onUpdatePlan(plan.id, {
      name: renameDraft.trim() || `${plan.dest} Trip`,
    });
    setRenamingId(null);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Saved Trip Plans Card */}
      <section
        aria-labelledby="saved-plans-heading"
        className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="saved-plans-heading"
            className="font-headline text-[16px] leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface"
          >
            Saved Plans{' '}
            <span className="font-mono text-[12px] font-medium tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
              ({plans.length})
            </span>
          </h2>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleSaveClick}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors duration-120 whitespace-nowrap min-h-[32px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
            >
              {justSaved ? (
                <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Bookmark className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span className="font-label text-[12px] font-semibold">
                {justSaved ? 'Saved ✓' : 'Save Plan'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleNewPlanClick}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container transition-colors duration-120 whitespace-nowrap min-h-[32px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="font-label text-[12px] font-semibold">New Plan</span>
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
                    onSubmit={(e) => handleRenameSubmit(e, plan)}
                    className="flex items-center gap-1.5 w-full"
                  >
                    <input
                      type="text"
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      aria-label="Plan name"
                      autoFocus
                      className="flex-1 min-w-0 rounded px-2 py-1 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-primary dark:border-dark-primary text-light-on-surface dark:text-dark-on-surface font-body text-[12px] focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
                    />
                    <button
                      type="submit"
                      className="shrink-0 px-2.5 py-1 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[12px] font-semibold"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingId(null)}
                      className="shrink-0 px-2 py-1 rounded bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-[12px] font-semibold"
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
                className={`flex items-center justify-between gap-2 p-2.5 rounded border transition-colors duration-120 ${
                  isActive
                    ? 'bg-light-secondary-container dark:bg-dark-secondary-container border-light-primary dark:border-dark-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectPlan(plan.id);
                    setIsCreatingNew(false);
                    setIsEditing(false);
                  }}
                  className="flex-1 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary rounded"
                >
                  <span
                    className={`block font-title text-[15px] leading-[20px] font-semibold truncate ${
                      isActive
                        ? 'text-light-on-secondary-container dark:text-dark-on-secondary-container'
                        : 'text-light-on-surface dark:text-dark-on-surface'
                    }`}
                  >
                    {plan.name || `${plan.dest} Trip`}
                  </span>
                  <span
                    className={`block font-body text-[12px] leading-[16px] truncate tabular-nums ${
                      isActive
                        ? 'text-light-on-secondary-container/90 dark:text-dark-on-secondary-container/90'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    {plan.origin} → {plan.dest} · {plan.travellers}T · {formatINR(plan.budget)}
                  </span>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  {isActive ? (
                    <span className="px-2 py-0.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary border border-light-primary dark:border-dark-primary font-label text-[11px] font-semibold">
                      Active
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => handleRenameStart(plan)}
                    aria-label={`Rename ${plan.name || plan.dest}`}
                    className="w-7 h-7 inline-flex items-center justify-center rounded bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePlan(plan.id)}
                    aria-label={`Delete ${plan.name || plan.dest}`}
                    className="w-7 h-7 inline-flex items-center justify-center rounded bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-error dark:focus-visible:ring-dark-error"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Trip Details & Budget Card */}
      <section
        id="budget-section"
        aria-labelledby="trip-setup-heading"
        className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <h2
            id="trip-setup-heading"
            className="font-headline text-[16px] leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface"
          >
            {isCreatingNew ? 'New Trip Details' : 'Trip Details'}
          </h2>
          <button
            type="button"
            onClick={handleToggleEdit}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors min-h-[30px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="font-label text-[12px] font-semibold">
              {isEditing ? 'Close' : 'Edit Trip'}
            </span>
          </button>
        </div>

        {!isEditing ? (
          <div className="flex flex-col gap-2.5">
            <div className="grid grid-cols-2 gap-2">
              <div className="p-2.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
                <span className="block font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  From
                </span>
                <span className="block font-title text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                  {activePlan.origin}
                </span>
              </div>
              <div className="p-2.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
                <span className="block font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  To
                </span>
                <span className="block font-title text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                  {activePlan.dest}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 p-2.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
              <div className="flex items-center gap-1.5 min-w-0">
                <Users className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true" />
                <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Travellers
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  aria-label="Decrease travellers"
                  disabled={activePlan.travellers <= 1}
                  onClick={() =>
                    onUpdatePlan(activePlan.id, {
                      travellers: Math.max(1, activePlan.travellers - 1),
                    })
                  }
                  className="w-7 h-7 inline-flex items-center justify-center rounded bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
                >
                  <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <span className="font-mono text-[14px] font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface min-w-[24px] text-center">
                  {activePlan.travellers}
                </span>
                <button
                  type="button"
                  aria-label="Increase travellers"
                  disabled={activePlan.travellers >= 20}
                  onClick={() =>
                    onUpdatePlan(activePlan.id, {
                      travellers: Math.min(20, activePlan.travellers + 1),
                    })
                  }
                  className="w-7 h-7 inline-flex items-center justify-center rounded bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant pt-0.5">
              <span className="font-label font-semibold">Places:</span>
              {placeChips.map((place, index) => (
                <span key={`${place}-${index}`} className="inline-flex items-center gap-1.5">
                  <span className="text-light-on-surface dark:text-dark-on-surface font-medium">
                    {place}
                  </span>
                  {index < placeChips.length - 1 ? <span aria-hidden="true">·</span> : null}
                </span>
              ))}
            </div>
          </div>
        ) : (
          <form onSubmit={handleFormSubmit} className="flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <PlaceAutocomplete
                label="Starting Point"
                value={originDraft}
                onChange={setOriginDraft}
                placeholder="Search starting city..."
                excludeName={destDraft}
              />
              <PlaceAutocomplete
                label="Destination"
                value={destDraft}
                onChange={setDestDraft}
                onSelectPlace={(place) => {
                  if (place.highlights && (isCreatingNew || !placesDraft.trim())) {
                    setPlacesDraft(place.highlights);
                  }
                }}
                placeholder="Search destination..."
                excludeName={originDraft}
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label className="col-span-2 flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Places to Visit
                </span>
                <input
                  type="text"
                  value={placesDraft}
                  onChange={(e) => setPlacesDraft(e.target.value)}
                  placeholder="Beach, Old Town, Museum"
                  className="w-full rounded px-2.5 py-1.5 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-[14px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Travellers
                </span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={travellersDraft}
                  onChange={(e) => setTravellersDraft(e.target.value)}
                  className="w-full rounded px-2.5 py-1.5 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-mono text-[14px] tabular-nums focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
                />
              </label>
            </div>
            <button
              type="submit"
              className="w-full py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container transition-colors font-label text-[14px] font-semibold min-h-[40px]"
            >
              {isCreatingNew ? 'Create Trip Plan' : 'Update Trip Plan'}
            </button>
          </form>
        )}

        {/* Total Budget Input & Estimate Meter */}
        <div className="pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="budget-input" className="flex flex-col">
              <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Your Total Budget
              </span>
              <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Est. trip cost:{' '}
                <strong className="font-mono text-[12px] font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface">
                  {formatINR(estimate.total)}
                </strong>
              </span>
            </label>
            <div className="flex items-center gap-1">
              <span className="font-mono text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                ₹
              </span>
              <input
                ref={budgetInputRef}
                id="budget-input"
                type="number"
                min={1000}
                step={100}
                value={activePlan.budget}
                onChange={(e) =>
                  onUpdatePlan(activePlan.id, {
                    budget: Math.max(0, parseInt(e.target.value, 10) || 0),
                  })
                }
                aria-label="Your total budget in rupees"
                className="w-24 rounded px-2.5 py-1.5 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-right font-mono text-[14px] font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
              />
            </div>
          </div>

          <div
            className={`flex flex-col gap-1.5 px-2.5 py-2 rounded ${
              isOverBudget
                ? 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
                : 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-[12px] font-semibold tabular-nums">
                {isOverBudget
                  ? `${formatINR(Math.abs(diff))} over your ${formatINR(budgetVal)} budget`
                  : `${formatINR(diff)} under your ${formatINR(budgetVal)} budget`}
              </span>
              <span className="font-mono text-[12px] font-semibold tabular-nums shrink-0">
                {pct}% used
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/15 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-200 ${
                  isOverBudget
                    ? 'bg-light-error dark:bg-dark-error'
                    : 'bg-light-primary dark:bg-dark-primary'
                }`}
                style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
              />
            </div>
          </div>

          {/* 4-way Estimate Breakdown */}
          <div className="grid grid-cols-4 gap-1.5 text-center">
            <div className="p-2 rounded bg-light-surface-container-low dark:bg-dark-surface-container">
              <span className="block font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Transit
              </span>
              <span className="block font-mono text-[12px] font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface mt-0.5">
                {formatINR(estimate.transit)}
              </span>
            </div>
            <div className="p-2 rounded bg-light-surface-container-low dark:bg-dark-surface-container">
              <span className="block font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Stay
              </span>
              <span className="block font-mono text-[12px] font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface mt-0.5">
                {formatINR(estimate.stay)}
              </span>
            </div>
            <div className="p-2 rounded bg-light-surface-container-low dark:bg-dark-surface-container">
              <span className="block font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Rides
              </span>
              <span className="block font-mono text-[12px] font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface mt-0.5">
                {formatINR(estimate.rides)}
              </span>
            </div>
            <div className="p-2 rounded bg-light-surface-container-low dark:bg-dark-surface-container">
              <span className="block font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Food
              </span>
              <span className="block font-mono text-[12px] font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface mt-0.5">
                {formatINR(estimate.food)}
              </span>
            </div>
          </div>

          <SyncBar sync={sync} />
        </div>
      </section>
    </div>
  );
}
