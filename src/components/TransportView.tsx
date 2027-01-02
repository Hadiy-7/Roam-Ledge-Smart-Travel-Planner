import { useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { formatShortDate, TRANSPORT_CLASS_LABELS } from '../data/tripData';
import type {
  AvailabilityStatus,
  LiveOffer,
  ManualBookingNote,
  ProviderHandoff,
  TripPlan,
} from '../types/travel';
import { evaluateOfferStatus } from '../utils/freshness';
import { buildBusHandoffs, buildTrainHandoffs } from '../utils/providers';
import { getRoutePath, shouldInterceptLinkClick } from '../utils/routing';
import { FilterTabs, type FilterTabItem } from './FilterTabs';
import { LastCheckedBar } from './LastCheckedBar';
import { LiveOfferCard } from './LiveOfferCard';
import { NationwideBusSearch } from './NationwideBusSearch';
import { NationwideRailSearch } from './NationwideRailSearch';
import { ProviderHandoffCard } from './ProviderHandoffCard';

interface TransportViewProps {
  activePlan: TripPlan;
  currentFingerprint: string;
  liveOffers: LiveOffer[];
  providerStatuses: Record<string, AvailabilityStatus>;
  lastCheckedAt: string | null;
  isChecking: boolean;
  manualNotes: ManualBookingNote[];
  onRefreshCheck: () => void;
  onRecordReference: (handoff: ProviderHandoff) => void;
  onReportIssue: (providerName: string, itemLabel: string) => void;
  onProviderOpened: (providerName: string) => void;
  onBack: () => void;
}

type ModeFilter = 'all' | 'train' | 'gov_bus' | 'private_bus';

const MODE_TABS: FilterTabItem<ModeFilter>[] = [
  { id: 'all', label: 'All Intercity' },
  { id: 'train', label: 'IRCTC Trains' },
  { id: 'gov_bus', label: 'City & KSRTC Buses' },
  { id: 'private_bus', label: 'Private Buses' },
];

export function TransportView({
  activePlan,
  currentFingerprint,
  liveOffers,
  providerStatuses,
  lastCheckedAt,
  isChecking,
  manualNotes,
  onRefreshCheck,
  onRecordReference,
  onReportIssue,
  onProviderOpened,
  onBack,
}: TransportViewProps) {
  const [filter, setFilter] = useState<ModeFilter>('all');

  const handoffs = useMemo(
    () => [...buildTrainHandoffs(activePlan), ...buildBusHandoffs(activePlan)],
    [activePlan]
  );

  const visibleHandoffs = handoffs.filter((h) => filter === 'all' || h.category === filter);
  const visibleOffers = liveOffers.filter(
    (o) =>
      (o.category === 'train' || o.category === 'gov_bus' || o.category === 'private_bus') &&
      (filter === 'all' || o.category === filter)
  );

  const noteFor = (h: ProviderHandoff) =>
    manualNotes.find(
      (n) => n.planId === activePlan.id && n.providerName === h.providerName && n.category === h.category
    );

  return (
    <div className="flex flex-col gap-4 max-w-3xl mx-auto">
      <div className="flex items-start gap-3">
        <a
          href={getRoutePath('plan')}
          onClick={(e) => {
            if (shouldInterceptLinkClick(e)) {
              e.preventDefault();
              onBack();
            }
          }}
          aria-label="Back to Trip Plan"
          className="w-11 h-11 inline-flex items-center justify-center rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface shrink-0"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        </a>
        <div>
          <h1 className="font-headline text-[20px] leading-[26px] font-semibold text-light-on-surface dark:text-dark-on-surface">
            Intercity Bus &amp; Train Search
          </h1>
          <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {activePlan.origin} → {activePlan.dest} ·{' '}
            {formatShortDate(activePlan.departureDate)} · {TRANSPORT_CLASS_LABELS[activePlan.preferredClass]}
          </p>
        </div>
      </div>

      <LastCheckedBar
        lastCheckedAt={lastCheckedAt}
        isChecking={isChecking}
        onRefresh={onRefreshCheck}
      />

      <FilterTabs
        ariaLabel="Filter intercity transport providers"
        items={MODE_TABS}
        activeId={filter}
        onChange={setFilter}
      />

      {filter === 'all' || filter === 'train' ? (
        <NationwideRailSearch
          activePlan={activePlan}
          onReportIssue={onReportIssue}
          onProviderOpened={onProviderOpened}
        />
      ) : null}

      {filter === 'all' || filter === 'gov_bus' ? (
        <NationwideBusSearch
          activePlan={activePlan}
          onReportIssue={onReportIssue}
          onProviderOpened={onProviderOpened}
        />
      ) : null}

      <div className="flex flex-col gap-3">
        {visibleOffers.map((offer) => (
          <LiveOfferCard
            key={offer.id}
            offer={offer}
            status={evaluateOfferStatus(offer, currentFingerprint)}
            onReportIssue={onReportIssue}
          />
        ))}

        {visibleHandoffs.map((handoff) => (
          <ProviderHandoffCard
            key={handoff.providerId}
            handoff={handoff}
            status={
              providerStatuses[handoff.providerId] ||
              (lastCheckedAt ? 'Provider unavailable' : 'Not checked')
            }
            lastCheckedAt={lastCheckedAt}
            manualNote={noteFor(handoff)}
            onRecordReference={onRecordReference}
            onReportIssue={onReportIssue}
            onProviderOpened={onProviderOpened}
          />
        ))}
      </div>
    </div>
  );
}
