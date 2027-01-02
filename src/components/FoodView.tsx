import { useMemo } from 'react';
import { ArrowLeft, Info } from 'lucide-react';
import { FOOD_PREFERENCE_LABELS } from '../data/tripData';
import type { AvailabilityStatus, ProviderHandoff, TripPlan } from '../types/travel';
import { buildFoodHandoffs } from '../utils/providers';
import { getRoutePath, shouldInterceptLinkClick } from '../utils/routing';
import { LastCheckedBar } from './LastCheckedBar';
import { ProviderHandoffCard } from './ProviderHandoffCard';

interface FoodViewProps {
  activePlan: TripPlan;
  providerStatus: AvailabilityStatus;
  lastCheckedAt: string | null;
  isChecking: boolean;
  onRefreshCheck: () => void;
  onRecordReference: (handoff: ProviderHandoff) => void;
  onReportIssue: (providerName: string, itemLabel: string) => void;
  onProviderOpened: (providerName: string) => void;
  onBack: () => void;
}

export function FoodView({
  activePlan,
  providerStatus,
  lastCheckedAt,
  isChecking,
  onRefreshCheck,
  onRecordReference,
  onReportIssue,
  onProviderOpened,
  onBack,
}: FoodViewProps) {
  const handoffs = useMemo(() => buildFoodHandoffs(activePlan), [activePlan]);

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
            Affordable Food in {activePlan.dest}
          </h1>
          <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Preference: {FOOD_PREFERENCE_LABELS[activePlan.foodPreferences]} · Direct official map
            search links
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
          RoamLedger does not fabricate restaurant names, branch addresses, ratings, or meal prices.
          Places data does not count as a current restaurant menu or pricing feed—enter your daily
          meal estimate in Budget &amp; Estimates and verify details directly on Google Maps.
        </p>
      </div>

      <div className="flex flex-col gap-3">
        {handoffs.map((handoff, idx) => (
          <ProviderHandoffCard
            key={`${handoff.providerId}-${idx}`}
            handoff={handoff}
            status={providerStatus}
            lastCheckedAt={lastCheckedAt}
            onRecordReference={onRecordReference}
            onReportIssue={onReportIssue}
            onProviderOpened={onProviderOpened}
          />
        ))}
      </div>
    </div>
  );
}
