import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { formatINR } from '../data/tripData';
import type { SyncState } from '../hooks/useSyncTimer';
import type { DestinationCatalog, TripEstimate } from '../types/travel';
import { FoodCard } from './BookingCards';
import { FilterTabs, type FilterTabItem } from './FilterTabs';
import { SyncBar } from './SyncBar';

type FoodFilter = 'all' | 'very-filling' | 'under130';

interface FoodViewProps {
  catalog: DestinationCatalog;
  estimate: TripEstimate;
  sync: SyncState;
  savedFoodIds: string[];
  onToggleSaveFood: (id: string, label: string) => void;
  onBack: () => void;
}

export function FoodView({
  catalog,
  estimate,
  sync,
  savedFoodIds,
  onToggleSaveFood,
  onBack,
}: FoodViewProps) {
  const [filter, setFilter] = useState<FoodFilter>('all');

  const tabs: FilterTabItem<FoodFilter>[] = [
    { id: 'all', label: `All Spots (${catalog.foodSpots.length})` },
    { id: 'very-filling', label: 'Very Filling' },
    { id: 'under130', label: 'Under ₹130' },
  ];

  const filtered = catalog.foodSpots.filter((spot) => {
    if (filter === 'very-filling') return spot.isVeryFilling;
    if (filter === 'under130') return spot.pricePerMeal <= 130;
    return true;
  });

  return (
    <div className="flex flex-col gap-5">
      {/* Page Context Card */}
      <section
        aria-labelledby="food-finder-heading"
        className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 lg:p-5 flex flex-col gap-3"
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 text-light-primary dark:text-dark-primary hover:underline font-label text-[12px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary rounded"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Trip Plan</span>
          </button>
          <span className="font-mono text-[12px] font-medium tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Food Est: {formatINR(estimate.food)}
          </span>
        </div>

        <div>
          <h2
            id="food-finder-heading"
            className="font-headline text-[20px] leading-[26px] font-semibold text-light-on-surface dark:text-dark-on-surface"
          >
            Affordable &amp; Filling Food
          </h2>
          <p className="font-body text-[12px] leading-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Nearby restaurants checked for low expense and whether portions are actually enough for a full meal.
          </p>
        </div>

        <SyncBar sync={sync} />
      </section>

      <FilterTabs
        ariaLabel="Filter affordable restaurants"
        items={tabs}
        activeId={filter}
        onChange={setFilter}
      />

      <section aria-labelledby="food-list-heading" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h3
            id="food-list-heading"
            className="font-headline text-[16px] leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface"
          >
            Checked Near Your Stops
          </h3>
          <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Portion &amp; Value
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((spot) => (
            <FoodCard
              key={spot.id}
              item={spot}
              variant="full"
              isSaved={savedFoodIds.includes(spot.id)}
              onToggleSave={(id) => onToggleSaveFood(id, spot.name)}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
