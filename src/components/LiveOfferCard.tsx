import { ExternalLink, Flag, Phone } from 'lucide-react';
import { formatINR, formatTimestamp } from '../data/tripData';
import type { AvailabilityStatus, LiveOffer } from '../types/travel';
import { canDisplayLiveDetails } from '../utils/freshness';
import { sanitizeContactUrl, sanitizeExternalUrl } from '../utils/providers';
import { StatusBadge } from './StatusBadge';

interface LiveOfferCardProps {
  offer: LiveOffer;
  status: AvailabilityStatus;
  onReportIssue: (providerName: string, itemLabel: string) => void;
}

/**
 * Renders live offer details ONLY when status is fresh and matched to the active trip inputs.
 * Otherwise hides stale/unverified fares, seat/room counts, and phone numbers.
 */
export function LiveOfferCard({ offer, status, onReportIssue }: LiveOfferCardProps) {
  const showLive = canDisplayLiveDetails(status);
  const safeSourceUrl = sanitizeExternalUrl(offer.sourceUrl);
  const safeBookingUrl = sanitizeExternalUrl(offer.bookingUrl);
  const safePhoneHref = offer.verifiedPhone ? sanitizeContactUrl(offer.verifiedPhone.href) : null;
  const safePhoneSource = offer.verifiedPhone ? sanitizeExternalUrl(offer.verifiedPhone.sourceUrl) : null;

  return (
    <article className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-3.5 flex flex-col gap-2.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-title text-[15px] leading-[20px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              {offer.originOrProperty}
              {offer.destination ? ` → ${offer.destination}` : ''}
            </h3>
            <StatusBadge status={status} />
          </div>
          <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            {offer.providerName} · {offer.travelDates} · {offer.classOrRoomType} · {offer.occupancy}
          </p>
        </div>

        {showLive ? (
          <div className="text-right shrink-0">
            <span className="block font-mono text-[15px] font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {formatINR(offer.fareTotal)}
            </span>
            {offer.taxesAndFees !== null ? (
              <span className="block font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                + {formatINR(offer.taxesAndFees)} taxes/fees
              </span>
            ) : (
              <span className="block font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Taxes at checkout
              </span>
            )}
          </div>
        ) : null}
      </div>

      {showLive ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <span>Checked: {formatTimestamp(offer.checkedAt)}</span>
          {offer.availabilityCountLabel ? <span>{offer.availabilityCountLabel}</span> : null}
          {safeSourceUrl ? (
            <a
              href={safeSourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-light-primary dark:text-dark-primary hover:underline inline-flex items-center gap-1"
            >
              Source
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          ) : null}
        </div>
      ) : (
        <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Live availability not connected—check with provider
        </p>
      )}

      {showLive && offer.verifiedPhone && safePhoneHref ? (
        <div className="flex flex-wrap items-center gap-2 text-[12px] pt-1 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
          <a
            href={safePhoneHref}
            className="inline-flex items-center gap-1 font-mono font-semibold text-light-primary dark:text-dark-primary hover:underline"
          >
            <Phone className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{offer.verifiedPhone.display}</span>
          </a>
          <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Verified via{' '}
            {safePhoneSource ? (
              <a
                href={safePhoneSource}
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
              >
                {offer.verifiedPhone.sourceName}
              </a>
            ) : (
              offer.verifiedPhone.sourceName
            )}{' '}
            · Call is a request, not a reservation
          </span>
        </div>
      ) : showLive && offer.category === 'stay' ? (
        <p className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          No verified property phone number supplied.
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        {safeBookingUrl ? (
          <a
            href={safeBookingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container font-label text-[12px] font-semibold"
          >
            <span>{showLive && status === 'Available' ? `Book on ${offer.providerName}` : `Check on ${offer.providerName}`}</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        ) : null}

        <button
          type="button"
          onClick={() => onReportIssue(offer.providerName, offer.originOrProperty)}
          className="inline-flex items-center gap-1 font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error"
        >
          <Flag className="w-3 h-3" aria-hidden="true" />
          <span>Report incorrect result</span>
        </button>
      </div>
    </article>
  );
}
