import { useMemo } from 'react';
import { ArrowLeft, Info } from 'lucide-react';
import { parsePlacesList } from '../data/tripData';
import type {
  AvailabilityStatus,
  LiveOffer,
  ManualBookingNote,
  ProviderHandoff,
  TripPlan,
} from '../types/travel';
import { evaluateOfferStatus } from '../utils/freshness';
import { buildLocalRideHandoffs } from '../utils/providers';
import { getRoutePath, shouldInterceptLinkClick } from '../utils/routing';
import { LastCheckedBar } from './LastCheckedBar';
import { LiveOfferCard } from './LiveOfferCard';
import { ProviderHandoffCard } from './ProviderHandoffCard';

interface RidesViewProps {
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

export function RidesView({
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
}: RidesViewProps) {
  const handoffs = useMemo(() => buildLocalRideHandoffs(activePlan), [activePlan]);
  const rideProviders = handoffs.filter((h) => !h.isRouteReference);
  const routeLinks = handoffs.filter((h) => h.isRouteReference);
  const rideOffers = liveOffers.filter((o) => o.category === 'ride');
  const places = parsePlacesList(activePlan.places);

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
            Local Rides in {activePlan.dest}
          </h1>
          <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Separate from intercity bus &amp; train travel · Uber &amp; Rapido official handoffs
          </p>
        </div>
      </div>

      <LastCheckedBar
        lastCheckedAt={lastCheckedAt}
        isChecking={isChecking}
        onRefresh={onRefreshCheck}
      />

      <div className="flex items-start gap-2 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
        <Info className="w-4 h-4 mt-0.5 shrink-0 text-light-primary dark:text-dark-primary" aria-hidden="true" />
        <p className="leading-[18px]">
          Live fares, ETAs, and driver availability are never estimated or displayed without a fresh
          provider API response. Opening Uber or Rapido is a handoff—not a confirmed ride.
        </p>
      </div>

      <section aria-labelledby="ride-providers-heading" className="flex flex-col gap-3">
        <h2
          id="ride-providers-heading"
          className="font-headline text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface"
        >
          Ride Providers
        </h2>
        {rideOffers.map((offer) => (
          <LiveOfferCard
            key={offer.id}
            offer={offer}
            status={evaluateOfferStatus(offer, currentFingerprint)}
            onReportIssue={onReportIssue}
          />
        ))}
        {rideProviders.map((handoff) => (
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
      </section>

      <section aria-labelledby="route-links-heading" className="flex flex-col gap-3">
        <h2
          id="route-links-heading"
          className="font-headline text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface"
        >
          Selected Stop Route Links ({places.length})
        </h2>
        {routeLinks.length > 0 ? (
          routeLinks.map((handoff, index) => (
            <ProviderHandoffCard
              key={`${handoff.providerId}-${index}`}
              handoff={handoff}
              status="Not checked"
              lastCheckedAt={null}
              onRecordReference={onRecordReference}
              onReportIssue={onReportIssue}
              onProviderOpened={onProviderOpened}
            />
          ))
        ) : (
          <p className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            No places to visit added yet. Edit Trip Search Inputs to add stops and generate official
            Google Maps route links.
          </p>
        )}
      </section>
    </div>
  );
}
