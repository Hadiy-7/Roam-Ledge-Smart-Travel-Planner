import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { formatINR } from '../data/tripData';
import type { SyncState } from '../hooks/useSyncTimer';
import type { BookingTarget, DestinationCatalog, DirectCallLodge, TripEstimate } from '../types/travel';
import { DirectCallCard, OnlineStayCard } from './BookingCards';
import { FilterTabs, type FilterTabItem } from './FilterTabs';
import { SyncBar } from './SyncBar';

type StayFilter = 'all' | 'online' | 'call';

interface StaysViewProps {
  catalog: DestinationCatalog;
  estimate: TripEstimate;
  sync: SyncState;
  bookedIds: string[];
  onOpenBooking: (target: BookingTarget) => void;
  onCallLodge: (lodge: DirectCallLodge) => void;
  onBack: () => void;
}

const STAY_TABS: FilterTabItem<StayFilter>[] = [
  { id: 'all', label: 'All Stays' },
  { id: 'online', label: 'Book Online' },
  { id: 'call', label: 'Call Numbers' },
];

export function StaysView({
  catalog,
  estimate,
  sync,
  bookedIds,
  onOpenBooking,
  onCallLodge,
  onBack,
}: StaysViewProps) {
  const [filter, setFilter] = useState<StayFilter>('all');

  return (
    <div className="flex flex-col gap-5">
      {/* Page Context Card */}
      <section
        aria-labelledby="stay-dir-heading"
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
            Stay Est: {formatINR(estimate.stay)}
          </span>
        </div>

        <div>
          <h2
            id="stay-dir-heading"
            className="font-headline text-[20px] leading-[26px] font-semibold text-light-on-surface dark:text-dark-on-surface"
          >
            {catalog.label} Stays
          </h2>
          <p className="font-body text-[12px] leading-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            {catalog.nights} Nights · Live room availability &amp; direct-call lodge numbers ranked by affordability and comfort.
          </p>
        </div>

        <SyncBar sync={sync} />
      </section>

      <FilterTabs
        ariaLabel="Filter accommodation options"
        items={STAY_TABS}
        activeId={filter}
        onChange={setFilter}
      />

      {/* Online Room Availability */}
      {(filter === 'all' || filter === 'online') ? (
        <section aria-labelledby="online-stays-heading" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3
              id="online-stays-heading"
              className="font-headline text-[16px] leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface"
            >
              Online Room Availability
            </h3>
            <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Checked Live
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {catalog.onlineStays.map((stay) => (
              <OnlineStayCard
                key={stay.id}
                item={stay}
                variant="full"
                isBooked={bookedIds.includes(stay.id)}
                onBook={(s) => onOpenBooking({ kind: 'stay', item: s })}
              />
            ))}
          </div>
        </section>
      ) : null}

      {/* Direct-Call Room Numbers */}
      {(filter === 'all' || filter === 'call') ? (
        <section aria-labelledby="call-stays-heading" className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3
                id="call-stays-heading"
                className="font-headline text-[16px] leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface"
              >
                Direct-Call Room Numbers
              </h3>
              <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                Ranked by affordability &amp; comfort when online booking is unavailable
              </p>
            </div>
            <span
              role="status"
              className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-sm bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container font-label text-[11px] font-semibold whitespace-nowrap"
            >
              Call Only
            </span>
          </div>

          <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {catalog.directCallLodges.map((lodge) => (
              <DirectCallCard
                key={lodge.id}
                lodge={lodge}
                variant="full"
                onCallClick={onCallLodge}
              />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
