import { useState } from 'react';
import { ArrowLeft, Car } from 'lucide-react';
import { formatINR } from '../data/tripData';
import type { SyncState } from '../hooks/useSyncTimer';
import type { BookingTarget, DestinationCatalog, TripEstimate } from '../types/travel';
import { RideCard } from './BookingCards';
import { FilterTabs, type FilterTabItem } from './FilterTabs';
import { SyncBar } from './SyncBar';

type RideFilter = 'all' | 'rapido' | 'uber';

interface RidesViewProps {
  catalog: DestinationCatalog;
  estimate: TripEstimate;
  placesSummary: string;
  sync: SyncState;
  bookedIds: string[];
  onOpenBooking: (target: BookingTarget) => void;
  onBack: () => void;
}

const RIDE_TABS: FilterTabItem<RideFilter>[] = [
  { id: 'all', label: 'All Rides' },
  { id: 'rapido', label: 'Rapido' },
  { id: 'uber', label: 'Uber' },
];

export function RidesView({
  catalog,
  estimate,
  placesSummary,
  sync,
  bookedIds,
  onOpenBooking,
  onBack,
}: RidesViewProps) {
  const [filter, setFilter] = useState<RideFilter>('all');

  const filtered = catalog.rides.filter((ride) => filter === 'all' || ride.provider === filter);

  return (
    <div className="flex flex-col gap-5">
      {/* Page Context Card */}
      <section
        aria-labelledby="local-finder-heading"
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
            Rides Est: {formatINR(estimate.rides)}
          </span>
        </div>

        <div>
          <h2
            id="local-finder-heading"
            className="font-headline text-[20px] leading-[26px] font-semibold text-light-on-surface dark:text-dark-on-surface"
          >
            Local Rides (Uber &amp; Rapido)
          </h2>
          <p className="font-body text-[12px] leading-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Book Uber or Rapido after reaching {catalog.label} to visit {placesSummary || 'top local stops'}.
          </p>
        </div>

        <SyncBar sync={sync} />
      </section>

      <FilterTabs
        ariaLabel="Filter local ride providers"
        items={RIDE_TABS}
        activeId={filter}
        onChange={setFilter}
      />

      <section aria-labelledby="rides-section-heading" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Car className="w-4.5 h-4.5 text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true" />
            <h3
              id="rides-section-heading"
              className="font-headline text-[16px] leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface"
            >
              Uber &amp; Rapido Hops
            </h3>
          </div>
          <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            After Arrival
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((ride) => (
            <RideCard
              key={ride.id}
              item={ride}
              variant="full"
              isBooked={bookedIds.includes(ride.id)}
              onBook={(r) => onOpenBooking({ kind: 'ride', item: r })}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
