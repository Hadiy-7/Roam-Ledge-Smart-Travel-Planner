import { useMemo } from 'react';
import { ArrowLeft, Info } from 'lucide-react';
import { formatShortDate } from '../data/tripData';
import type {
  AvailabilityStatus,
  LiveOffer,
  ManualBookingNote,
  ProviderHandoff,
  TripPlan,
} from '../types/travel';
import { evaluateOfferStatus } from '../utils/freshness';
import { buildStayHandoffs } from '../utils/providers';
import { getRoutePath, shouldInterceptLinkClick } from '../utils/routing';
import { formatRoomsLabel, isSameDayTrip } from '../utils/tripDates';
import { LastCheckedBar } from './LastCheckedBar';
import { LiveOfferCard } from './LiveOfferCard';
import { ProviderHandoffCard } from './ProviderHandoffCard';

interface StaysViewProps {
  activePlan: TripPlan;
  nights: number;
  currentFingerprint: string;
  liveOffers: LiveOffer[];
  providerStatus: AvailabilityStatus;
  lastCheckedAt: string | null;
  isChecking: boolean;
  manualNotes: ManualBookingNote[];
  onRefreshCheck: () => void;
  onRecordReference: (handoff: ProviderHandoff) => void;
  onReportIssue: (providerName: string, itemLabel: string) => void;
  onProviderOpened: (providerName: string) => void;
  onBack: () => void;
}

export function StaysView({
  activePlan,
  nights,
  currentFingerprint,
  liveOffers,
  providerStatus,
  lastCheckedAt,
  isChecking,
  manualNotes,
  onRefreshCheck,
  onRecordReference,
  onReportIssue,
  onProviderOpened,
  onBack,
}: StaysViewProps) {
  const handoffs = useMemo(() => buildStayHandoffs(activePlan), [activePlan]);
  const stayOffers = liveOffers.filter((o) => o.category === 'stay');
  const sameDay = isSameDayTrip(activePlan.departureDate, activePlan.returnDate);
  const noStay = sameDay || nights <= 0 || activePlan.rooms <= 0;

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
            Stays in {activePlan.dest}
          </h1>
          <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {sameDay
              ? 'Day trip · no stay (0 nights)'
              : nights <= 0
                ? `No overnight stay dates selected (0 nights) · ${formatRoomsLabel(activePlan.rooms)}`
                : activePlan.rooms <= 0
                  ? `${formatShortDate(activePlan.checkIn)} → ${formatShortDate(activePlan.checkOut)} (${nights} night${nights === 1 ? '' : 's'}) · 0 rooms selected`
                  : `${formatShortDate(activePlan.checkIn)} → ${formatShortDate(activePlan.checkOut)} (${nights} night${nights === 1 ? '' : 's'}) · ${activePlan.guests} guest${activePlan.guests === 1 ? '' : 's'} · ${formatRoomsLabel(activePlan.rooms)}`}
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
          No unverified properties, room counts, ratings, or phone numbers are displayed. Places /
          business-listing data does not count as live room inventory. Only verified phone numbers
          with their official source are shown when supplied by an authorized provider—a call link
          is a request to contact the property, not a reservation.
        </p>
      </div>

      <div className="flex flex-col gap-3">
        {stayOffers.map((offer) => (
          <LiveOfferCard
            key={offer.id}
            offer={offer}
            status={evaluateOfferStatus(offer, currentFingerprint)}
            onReportIssue={onReportIssue}
          />
        ))}

        {handoffs.map((handoff) => (
          <ProviderHandoffCard
            key={handoff.providerId}
            handoff={handoff}
            status={providerStatus}
            lastCheckedAt={lastCheckedAt}
            manualNote={noteFor(handoff)}
            onRecordReference={onRecordReference}
            onReportIssue={onReportIssue}
            onProviderOpened={onProviderOpened}
          />
        ))}

        {noStay && stayOffers.length === 0 && handoffs.length === 0 ? (
          <div className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-1.5">
            <p className="font-title text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              {sameDay
                ? 'Day trip — no stay needed'
                : activePlan.rooms <= 0
                  ? 'No rooms selected (0 rooms)'
                  : 'No overnight stay dates selected'}
            </p>
            <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {sameDay
                ? 'Your departure and return dates are the same day, so lodging cost is ₹0 and no hotel search links are generated. Update your trip dates on Trip Plan if you decide to stay overnight.'
                : activePlan.rooms <= 0
                  ? 'Lodging cost is ₹0 while rooms are set to 0, so no hotel search links are generated. Edit Trip Search Inputs on Trip Plan to add rooms if needed.'
                  : 'Set a check-out date after check-in on Trip Plan to generate official stay search links.'}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
