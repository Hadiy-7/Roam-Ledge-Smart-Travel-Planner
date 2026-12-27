import { useState } from 'react';
import { ArrowRight, Bus, Car, Hotel, Utensils } from 'lucide-react';
import type { SyncState } from '../hooks/useSyncTimer';
import type {
  AppView,
  BookingTarget,
  DestinationCatalog,
  DirectCallLodge,
  PlanCategoryFilter,
  TripEstimate,
  TripPlan,
} from '../types/travel';
import { DirectCallCard, FoodCard, OnlineStayCard, RideCard, TransportCard } from './BookingCards';
import { FilterTabs, type FilterTabItem } from './FilterTabs';
import { TripSetupPanel } from './TripSetupPanel';

interface TripPlanViewProps {
  plans: TripPlan[];
  activePlan: TripPlan;
  catalog: DestinationCatalog;
  estimate: TripEstimate;
  sync: SyncState;
  bookedIds: string[];
  savedFoodIds: string[];
  onOpenBooking: (target: BookingTarget) => void;
  onToggleSaveFood: (id: string, label: string) => void;
  onCallLodge: (lodge: DirectCallLodge) => void;
  onNavigate: (view: AppView) => void;
  onSelectPlan: (id: string) => void;
  onSavePlan: () => void;
  onCreatePlan: (data: Omit<TripPlan, 'id' | 'name'>) => void;
  onUpdatePlan: (id: string, patch: Partial<TripPlan>) => void;
  onDeletePlan: (id: string) => void;
  budgetInputRef?: React.RefObject<HTMLInputElement | null>;
}

const CATEGORY_TABS: FilterTabItem<PlanCategoryFilter>[] = [
  { id: 'all', label: 'All Plan' },
  { id: 'transit', label: 'Bus & Train' },
  { id: 'stay', label: 'Stay & Calls' },
  { id: 'rides', label: 'Uber / Rapido' },
  { id: 'food', label: 'Food' },
];

export function TripPlanView({
  plans,
  activePlan,
  catalog,
  estimate,
  sync,
  bookedIds,
  savedFoodIds,
  onOpenBooking,
  onToggleSaveFood,
  onCallLodge,
  onNavigate,
  onSelectPlan,
  onSavePlan,
  onCreatePlan,
  onUpdatePlan,
  onDeletePlan,
  budgetInputRef,
}: TripPlanViewProps) {
  const [filter, setFilter] = useState<PlanCategoryFilter>('all');

  const previewTransports = catalog.transports.filter((t) => t.showOnPlanPreview);
  const previewOnlineStay = catalog.onlineStays.find((s) => s.showOnPlanPreview) || catalog.onlineStays[0];
  const previewCallLodges = catalog.directCallLodges.filter((l) => l.showOnPlanPreview);
  const previewRides = catalog.rides.filter((r) => r.showOnPlanPreview);
  const previewFoods = catalog.foodSpots.filter((f) => f.showOnPlanPreview);

  return (
    <div className="lg:grid lg:grid-cols-12 lg:gap-6 flex flex-col gap-5">
      {/* Left Sidebar on Desktop: Saved Plans + Trip Details & Budget */}
      <div className="lg:col-span-4 lg:sticky lg:top-[76px] lg:self-start">
        <TripSetupPanel
          plans={plans}
          activePlan={activePlan}
          estimate={estimate}
          sync={sync}
          onSelectPlan={onSelectPlan}
          onSavePlan={onSavePlan}
          onCreatePlan={onCreatePlan}
          onUpdatePlan={onUpdatePlan}
          onDeletePlan={onDeletePlan}
          budgetInputRef={budgetInputRef}
        />
      </div>

      {/* Right Main Stream */}
      <div className="lg:col-span-8 flex flex-col gap-5">
        <FilterTabs
          ariaLabel="Travel booking categories"
          items={CATEGORY_TABS}
          activeId={filter}
          onChange={setFilter}
        />

        {/* Section 1: Intercity Bus & Train */}
        {(filter === 'all' || filter === 'transit') ? (
          <section aria-labelledby="transit-heading" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Bus className="w-4.5 h-4.5 text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true" />
                <h2
                  id="transit-heading"
                  className="font-headline text-[16px] leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate"
                >
                  Bus &amp; Train Tickets
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('transport')}
                className="shrink-0 inline-flex items-center gap-1 text-light-primary dark:text-dark-primary hover:underline font-label text-[12px] font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary rounded"
              >
                <span>All Routes</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {previewTransports.map((item) => (
                <TransportCard
                  key={item.id}
                  item={item}
                  isBooked={bookedIds.includes(item.id)}
                  onBook={(t) => onOpenBooking({ kind: 'transport', item: t })}
                />
              ))}
            </div>
          </section>
        ) : null}

        {/* Section 2: Stay & Room Numbers */}
        {(filter === 'all' || filter === 'stay') ? (
          <section aria-labelledby="stay-heading" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Hotel className="w-4.5 h-4.5 text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true" />
                <h2
                  id="stay-heading"
                  className="font-headline text-[16px] leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate"
                >
                  Stay &amp; Room Numbers
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('stays')}
                className="shrink-0 inline-flex items-center gap-1 text-light-primary dark:text-dark-primary hover:underline font-label text-[12px] font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary rounded"
              >
                <span>All Stays</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {previewOnlineStay ? (
              <OnlineStayCard
                item={previewOnlineStay}
                isBooked={bookedIds.includes(previewOnlineStay.id)}
                onBook={(s) => onOpenBooking({ kind: 'stay', item: s })}
                variant="compact"
              />
            ) : null}

            <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-title text-[15px] leading-[20px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Direct-Call Room Directory
                  </h3>
                  <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                    Online booking unavailable — call directly for best rates
                  </p>
                </div>
                <span
                  role="status"
                  className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-sm bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container font-label text-[11px] font-semibold whitespace-nowrap"
                >
                  Call Only
                </span>
              </div>

              <ul className="flex flex-col gap-2">
                {previewCallLodges.map((lodge) => (
                  <DirectCallCard
                    key={lodge.id}
                    lodge={lodge}
                    variant="compact"
                    onCallClick={onCallLodge}
                  />
                ))}
              </ul>
            </div>
          </section>
        ) : null}

        {/* Section 3: Local Uber & Rapido */}
        {(filter === 'all' || filter === 'rides') ? (
          <section aria-labelledby="rides-heading" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Car className="w-4.5 h-4.5 text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true" />
                <h2
                  id="rides-heading"
                  className="font-headline text-[16px] leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate"
                >
                  Local Uber &amp; Rapido
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('rides')}
                className="shrink-0 inline-flex items-center gap-1 text-light-primary dark:text-dark-primary hover:underline font-label text-[12px] font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary rounded"
              >
                <span>All Rides</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {previewRides.map((ride) => (
                <RideCard
                  key={ride.id}
                  item={ride}
                  isBooked={bookedIds.includes(ride.id)}
                  onBook={(r) => onOpenBooking({ kind: 'ride', item: r })}
                  variant="compact"
                />
              ))}
            </div>
          </section>
        ) : null}

        {/* Section 4: Affordable & Filling Food */}
        {(filter === 'all' || filter === 'food') ? (
          <section aria-labelledby="food-heading" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Utensils className="w-4.5 h-4.5 text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true" />
                <h2
                  id="food-heading"
                  className="font-headline text-[16px] leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate"
                >
                  Affordable &amp; Filling Food
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('food')}
                className="shrink-0 inline-flex items-center gap-1 text-light-primary dark:text-dark-primary hover:underline font-label text-[12px] font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary rounded"
              >
                <span>All Food</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {previewFoods.map((spot) => (
                <FoodCard
                  key={spot.id}
                  item={spot}
                  isSaved={savedFoodIds.includes(spot.id)}
                  onToggleSave={(id) => onToggleSaveFood(id, spot.name)}
                  variant="compact"
                />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
