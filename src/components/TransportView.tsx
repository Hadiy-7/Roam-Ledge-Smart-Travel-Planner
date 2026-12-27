import { useState, type FormEvent } from 'react';
import { ArrowLeft } from 'lucide-react';
import { formatINR } from '../data/tripData';
import type { SyncState } from '../hooks/useSyncTimer';
import type { BookingTarget, DestinationCatalog, TripEstimate, TripPlan } from '../types/travel';
import { TransportCard } from './BookingCards';
import { FilterTabs, type FilterTabItem } from './FilterTabs';
import { SyncBar } from './SyncBar';
import { PlaceAutocomplete } from './PlaceAutocomplete';

type TransportFilter = 'all' | 'bus' | 'train' | 'available';

interface TransportViewProps {
  activePlan: TripPlan;
  catalog: DestinationCatalog;
  estimate: TripEstimate;
  sync: SyncState;
  bookedIds: string[];
  onOpenBooking: (target: BookingTarget) => void;
  onUpdateRoute: (origin: string, dest: string) => void;
  onBack: () => void;
}

export function TransportView({
  activePlan,
  catalog,
  estimate,
  sync,
  bookedIds,
  onOpenBooking,
  onUpdateRoute,
  onBack,
}: TransportViewProps) {
  const [filter, setFilter] = useState<TransportFilter>('all');
  const [originDraft, setOriginDraft] = useState(activePlan.origin);
  const [destDraft, setDestDraft] = useState(activePlan.dest);

  const availableCount = catalog.transports.filter((t) => t.available).length;
  const fullCount = catalog.transports.length - availableCount;

  const tabs: FilterTabItem<TransportFilter>[] = [
    { id: 'all', label: `All (${catalog.transports.length})` },
    { id: 'bus', label: 'Buses' },
    { id: 'train', label: 'Trains' },
    { id: 'available', label: 'Available Only' },
  ];

  const filtered = catalog.transports.filter((item) => {
    if (filter === 'bus') return item.mode === 'bus';
    if (filter === 'train') return item.mode === 'train';
    if (filter === 'available') return item.available;
    return true;
  });

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const nextOrigin = originDraft.trim() || activePlan.origin;
    const nextDest = destDraft.trim() || activePlan.dest;
    onUpdateRoute(nextOrigin, nextDest);
    sync.triggerSync();
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Route Search Context Card */}
      <section
        aria-labelledby="transit-search-heading"
        className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 lg:p-5 flex flex-col gap-3.5"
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
            Est: {formatINR(estimate.transit)} round-trip
          </span>
        </div>

        <div>
          <h2
            id="transit-search-heading"
            className="font-headline text-[20px] leading-[26px] font-semibold text-light-on-surface dark:text-dark-on-surface"
          >
            Bus &amp; Train Search
          </h2>
          <p className="font-body text-[12px] leading-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Compare comfort, fare, and live ticket availability from starting point to destination.
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex flex-col lg:flex-row lg:items-end gap-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 flex-1">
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
              placeholder="Search destination..."
              excludeName={originDraft}
            />
          </div>
          <button
            type="submit"
            className="w-full lg:w-auto lg:px-5 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container transition-colors font-label text-[14px] font-semibold whitespace-nowrap min-h-[40px]"
          >
            Check Ticket Availability
          </button>
        </form>

        <SyncBar sync={sync} />
      </section>

      <FilterTabs
        ariaLabel="Filter intercity transport"
        items={tabs}
        activeId={filter}
        onChange={setFilter}
      />

      <section aria-labelledby="results-heading" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h3
            id="results-heading"
            className="font-headline text-[16px] leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface"
          >
            {activePlan.origin} → {activePlan.dest}
          </h3>
          <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            {availableCount} Available · {fullCount} Full
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((item) => (
            <TransportCard
              key={item.id}
              item={item}
              showModeIcon
              bookedText="Ticket Booked ✓"
              isBooked={bookedIds.includes(item.id)}
              onBook={(t) => onOpenBooking({ kind: 'transport', item: t })}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
