import { useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { parsePlacesList } from '../data/tripData';
import type {
  AvailabilityStatus,
  BudgetSummary,
  LiveOffer,
  ManualBookingNote,
  PlanCategoryFilter,
  ProviderHandoff,
  TripPlan,
} from '../types/travel';
import { evaluateOfferStatus } from '../utils/freshness';
import {
  buildBusHandoffs,
  buildFoodHandoffs,
  buildLocalRideHandoffs,
  buildStayHandoffs,
  buildTrainHandoffs,
} from '../utils/providers';
import { getRoutePath, shouldInterceptLinkClick } from '../utils/routing';
import { formatStaySummaryLabel, isSameDayTrip } from '../utils/tripDates';
import { FilterTabs, type FilterTabItem } from './FilterTabs';
import { LiveOfferCard } from './LiveOfferCard';
import { ProviderHandoffCard } from './ProviderHandoffCard';
import { TripSetupPanel } from './TripSetupPanel';

interface TripPlanViewProps {
  plans: TripPlan[];
  activePlan: TripPlan;
  currentFingerprint: string;
  budgetSummary: BudgetSummary;
  liveOffers: LiveOffer[];
  providerStatuses: Record<string, AvailabilityStatus>;
  lastCheckedAt: string | null;
  isChecking: boolean;
  manualNotes: ManualBookingNote[];
  onRefreshCheck: () => void;
  onSelectPlan: (id: string) => void;
  onSavePlan: () => void;
  onCreatePlan: (data: Omit<TripPlan, 'id' | 'name'>) => void;
  onUpdatePlan: (id: string, patch: Partial<TripPlan>) => void;
  onDeletePlan: (id: string) => void;
  onNavigate: (view: 'transport' | 'stays' | 'rides' | 'food' | 'bookings') => void;
  onRecordReference: (handoff: ProviderHandoff) => void;
  onReportIssue: (providerName: string, itemLabel: string) => void;
  onProviderOpened: (providerName: string) => void;
  budgetInputRef?: React.RefObject<HTMLInputElement | null>;
  mapsQuotaExceeded?: boolean;
}

const CATEGORY_TABS: FilterTabItem<PlanCategoryFilter>[] = [
  { id: 'all', label: 'All' },
  { id: 'transit', label: 'Bus & Train' },
  { id: 'stay', label: 'Stays' },
  { id: 'rides', label: 'Local Rides' },
  { id: 'food', label: 'Food' },
];

export function TripPlanView({
  plans,
  activePlan,
  currentFingerprint,
  budgetSummary,
  liveOffers,
  providerStatuses,
  lastCheckedAt,
  isChecking,
  manualNotes,
  onRefreshCheck,
  onSelectPlan,
  onSavePlan,
  onCreatePlan,
  onUpdatePlan,
  onDeletePlan,
  onNavigate,
  onRecordReference,
  onReportIssue,
  onProviderOpened,
  budgetInputRef,
  mapsQuotaExceeded = false,
}: TripPlanViewProps) {
  const [filter, setFilter] = useState<PlanCategoryFilter>('all');

  const trainHandoffs = useMemo(() => buildTrainHandoffs(activePlan), [activePlan]);
  const busHandoffs = useMemo(() => buildBusHandoffs(activePlan), [activePlan]);
  const stayHandoffs = useMemo(() => buildStayHandoffs(activePlan), [activePlan]);
  const rideHandoffs = useMemo(() => buildLocalRideHandoffs(activePlan), [activePlan]);
  const foodHandoffs = useMemo(() => buildFoodHandoffs(activePlan), [activePlan]);

  const noteForHandoff = (handoff: ProviderHandoff) =>
    manualNotes.find(
      (n) =>
        n.planId === activePlan.id &&
        n.providerName === handoff.providerName &&
        n.category === handoff.category
    );

  const statusFor = (providerId: string): AvailabilityStatus =>
    providerStatuses[providerId] || (lastCheckedAt ? 'Provider unavailable' : 'Not checked');

  const transportOffers = liveOffers.filter(
    (o) => o.category === 'train' || o.category === 'gov_bus' || o.category === 'private_bus'
  );
  const stayOffers = liveOffers.filter((o) => o.category === 'stay');
  const rideOffers = liveOffers.filter((o) => o.category === 'ride');

  const placesCount = parsePlacesList(activePlan.places).length;
  const sameDay = isSameDayTrip(activePlan.departureDate, activePlan.returnDate);
  const stayLabel = formatStaySummaryLabel(budgetSummary.nights, activePlan.rooms, sameDay);
  const makeNavClick =
    (view: 'transport' | 'stays' | 'rides' | 'food' | 'bookings') =>
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      if (shouldInterceptLinkClick(e)) {
        e.preventDefault();
        onNavigate(view);
      }
    };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
      <div className="lg:col-span-4 lg:sticky lg:top-20">
        <TripSetupPanel
          plans={plans}
          activePlan={activePlan}
          budgetSummary={budgetSummary}
          lastCheckedAt={lastCheckedAt}
          isChecking={isChecking}
          onRefreshCheck={onRefreshCheck}
          onSelectPlan={onSelectPlan}
          onSavePlan={onSavePlan}
          onCreatePlan={onCreatePlan}
          onUpdatePlan={onUpdatePlan}
          onDeletePlan={onDeletePlan}
          budgetInputRef={budgetInputRef}
          mapsQuotaExceeded={mapsQuotaExceeded}
        />
      </div>

      <div className="lg:col-span-8 flex flex-col gap-5 min-w-0">
        <div className="flex flex-col gap-3">
          <div>
            <h1 className="font-headline text-[20px] lg:text-[24px] leading-[26px] lg:leading-[30px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              {activePlan.origin} → {activePlan.dest}
            </h1>
            <p className="font-body text-[13px] leading-[19px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Compare authorized sources when connected, or open official provider search pages to
              check live availability and complete payment there.
            </p>
          </div>

          <FilterTabs
            ariaLabel="Filter trip plan sections"
            items={CATEGORY_TABS}
            activeId={filter}
            onChange={setFilter}
          />
        </div>

        {/* Intercity Bus & Train */}
        {filter === 'all' || filter === 'transit' ? (
          <section aria-labelledby="section-transit" className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="section-transit"
                className="font-headline text-[17px] leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface"
              >
                Intercity Bus &amp; Train
              </h2>
              <a
                href={getRoutePath('transport')}
                onClick={makeNavClick('transport')}
                className="inline-flex items-center gap-0.5 font-label text-[12px] font-semibold text-light-primary dark:text-dark-primary hover:underline"
              >
                <span>Open view</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>

            {transportOffers.map((offer) => (
              <LiveOfferCard
                key={offer.id}
                offer={offer}
                status={evaluateOfferStatus(offer, currentFingerprint)}
                onReportIssue={onReportIssue}
              />
            ))}

            {[...trainHandoffs, ...busHandoffs].map((handoff) => (
              <ProviderHandoffCard
                key={handoff.providerId}
                handoff={handoff}
                status={statusFor(handoff.providerId)}
                lastCheckedAt={lastCheckedAt}
                manualNote={noteForHandoff(handoff)}
                onRecordReference={onRecordReference}
                onReportIssue={onReportIssue}
                onProviderOpened={onProviderOpened}
              />
            ))}
          </section>
        ) : null}

        {/* Stays */}
        {filter === 'all' || filter === 'stay' ? (
          <section aria-labelledby="section-stays" className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="section-stays"
                className="font-headline text-[17px] leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface"
              >
                Stays ({stayLabel})
              </h2>
              <a
                href={getRoutePath('stays')}
                onClick={makeNavClick('stays')}
                className="inline-flex items-center gap-0.5 font-label text-[12px] font-semibold text-light-primary dark:text-dark-primary hover:underline"
              >
                <span>Open view</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>

            {stayOffers.map((offer) => (
              <LiveOfferCard
                key={offer.id}
                offer={offer}
                status={evaluateOfferStatus(offer, currentFingerprint)}
                onReportIssue={onReportIssue}
              />
            ))}

            {stayHandoffs.slice(0, 1).map((handoff) => (
              <ProviderHandoffCard
                key={handoff.providerId}
                handoff={handoff}
                status={statusFor('lodging')}
                lastCheckedAt={lastCheckedAt}
                manualNote={noteForHandoff(handoff)}
                onRecordReference={onRecordReference}
                onReportIssue={onReportIssue}
                onProviderOpened={onProviderOpened}
              />
            ))}

            {stayOffers.length === 0 && stayHandoffs.length === 0 ? (
              <p className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-3.5 font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {sameDay
                  ? 'Day trip — no stay needed. Switch to multi-day dates in Trip Search Inputs if you need lodging.'
                  : activePlan.rooms === 0
                    ? 'No rooms selected (0 rooms) — no stay search links shown.'
                    : 'No overnight stay dates selected (0 nights) — no stay search links shown.'}
              </p>
            ) : null}
          </section>
        ) : null}

        {/* Local Rides (separate from intercity) */}
        {filter === 'all' || filter === 'rides' ? (
          <section aria-labelledby="section-rides" className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="section-rides"
                className="font-headline text-[17px] leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface"
              >
                Local Rides (Uber &amp; Rapido)
              </h2>
              <a
                href={getRoutePath('rides')}
                onClick={makeNavClick('rides')}
                className="inline-flex items-center gap-0.5 font-label text-[12px] font-semibold text-light-primary dark:text-dark-primary hover:underline"
              >
                <span>{placesCount > 0 ? `All ${placesCount} stops` : 'Open view'}</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>

            {rideOffers.map((offer) => (
              <LiveOfferCard
                key={offer.id}
                offer={offer}
                status={evaluateOfferStatus(offer, currentFingerprint)}
                onReportIssue={onReportIssue}
              />
            ))}

            {rideHandoffs
              .filter((h) => !h.isRouteReference)
              .map((handoff) => (
                <ProviderHandoffCard
                  key={handoff.providerId}
                  handoff={handoff}
                  status={statusFor(handoff.providerId)}
                  lastCheckedAt={lastCheckedAt}
                  manualNote={noteForHandoff(handoff)}
                  onRecordReference={onRecordReference}
                  onReportIssue={onReportIssue}
                  onProviderOpened={onProviderOpened}
                />
              ))}
          </section>
        ) : null}

        {/* Affordable Food Search */}
        {filter === 'all' || filter === 'food' ? (
          <section aria-labelledby="section-food" className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="section-food"
                className="font-headline text-[17px] leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface"
              >
                Affordable Food Search
              </h2>
              <a
                href={getRoutePath('food')}
                onClick={makeNavClick('food')}
                className="inline-flex items-center gap-0.5 font-label text-[12px] font-semibold text-light-primary dark:text-dark-primary hover:underline"
              >
                <span>Open view</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>

            {foodHandoffs.slice(0, 1).map((handoff) => (
              <ProviderHandoffCard
                key={handoff.providerId}
                handoff={handoff}
                status={statusFor('places')}
                lastCheckedAt={lastCheckedAt}
                onRecordReference={onRecordReference}
                onReportIssue={onReportIssue}
                onProviderOpened={onProviderOpened}
              />
            ))}
          </section>
        ) : null}
      </div>
    </div>
  );
}
