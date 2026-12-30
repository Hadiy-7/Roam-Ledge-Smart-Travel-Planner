import { BookmarkCheck, ExternalLink, Flag, Info, Route } from 'lucide-react';
import { LIVE_UNAVAILABLE_MESSAGE } from '../services/providerClient';
import { formatINR, formatTimestamp } from '../data/tripData';
import type { AvailabilityStatus, ManualBookingNote, ProviderHandoff } from '../types/travel';
import { sanitizeExternalUrl } from '../utils/providers';
import { StatusBadge } from './StatusBadge';

interface ProviderHandoffCardProps {
  handoff: ProviderHandoff;
  status: AvailabilityStatus;
  lastCheckedAt: string | null;
  manualNote?: ManualBookingNote;
  onRecordReference: (handoff: ProviderHandoff) => void;
  onReportIssue: (providerName: string, itemLabel: string) => void;
  onProviderOpened?: (providerName: string) => void;
}

export function ProviderHandoffCard({
  handoff,
  status,
  lastCheckedAt,
  manualNote,
  onRecordReference,
  onReportIssue,
  onProviderOpened,
}: ProviderHandoffCardProps) {
  const safeUrl = sanitizeExternalUrl(handoff.url);
  const isRouteOnly = Boolean(handoff.isRouteReference);
  const isRecorded = manualNote?.status === 'self_recorded' && Boolean(manualNote.referenceCode);

  const displayTitle = handoff.routeLabel
    ? `${handoff.providerName} · ${handoff.routeLabel}`
    : handoff.providerName;

  return (
    <article className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-3.5 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {isRouteOnly ? (
              <Route
                className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0"
                aria-hidden="true"
              />
            ) : null}
            <h3 className="font-title text-[15px] leading-[20px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              {displayTitle}
            </h3>
            {!isRouteOnly ? <StatusBadge status={status} /> : null}
          </div>
          {!isRouteOnly ? (
            <p className="font-body text-[12px] leading-[17px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
              {status === 'Stale'
                ? 'Previous check expired—check live availability with provider.'
                : LIVE_UNAVAILABLE_MESSAGE}
            </p>
          ) : (
            <p className="font-body text-[12px] leading-[17px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
              Route reference only · No live ride fare, ETA, or driver availability
            </p>
          )}
        </div>

        <div className="text-right shrink-0">
          <span className="block font-label text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {isRecorded ? 'Reference added by you' : 'Not booked'}
          </span>
          {lastCheckedAt && !isRouteOnly ? (
            <span className="block font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums mt-0.5">
              {formatTimestamp(lastCheckedAt)}
            </span>
          ) : null}
        </div>
      </div>

      {isRecorded && manualNote ? (
        <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded bg-light-secondary-container/70 dark:bg-dark-secondary-container/60 border border-light-outline-variant dark:border-dark-outline-variant">
          <div className="flex items-center gap-2 min-w-0">
            <BookmarkCheck
              className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <span className="block font-mono text-[12px] font-semibold text-light-on-secondary-container dark:text-dark-on-secondary-container truncate">
                Ref: {manualNote.referenceCode}
                {typeof manualNote.quotedAmount === 'number'
                  ? ` · ${formatINR(manualNote.quotedAmount)}`
                  : ''}
              </span>
              <span className="block font-body text-[11px] text-light-on-secondary-container/85 dark:text-dark-on-secondary-container/85">
                Reference added by you · Saved on this device · Not provider-verified
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onRecordReference(handoff)}
            className="shrink-0 font-label text-[11px] font-semibold text-light-primary dark:text-dark-primary hover:underline"
          >
            Edit
          </button>
        </div>
      ) : null}

      <div className="rounded bg-light-surface-container-low dark:bg-dark-surface-container p-2.5 flex flex-col gap-1.5 text-[12px]">
        <div className="flex items-start gap-1.5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
          <p className="leading-[17px]">{handoff.disclosure}</p>
        </div>

        {handoff.prefilledFields.length > 0 ? (
          <div className="pt-1 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
            <span className="font-label font-semibold text-light-on-surface dark:text-dark-on-surface">
              Passed in link:{' '}
            </span>
            <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {handoff.prefilledFields.join(' · ')}
            </span>
          </div>
        ) : null}

        {handoff.manualReentryFields.length > 0 ? (
          <div className="pt-1 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
            <span className="font-label font-semibold text-light-on-surface dark:text-dark-on-surface block mb-1">
              {handoff.supportsPrefill ? 'Verify / enter on provider:' : 'Re-enter on provider:'}
            </span>
            <ul className="space-y-0.5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {handoff.manualReentryFields.map((field) => (
                <li key={field} className="leading-[16px]">
                  • {field}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex flex-wrap items-center gap-2">
          {safeUrl ? (
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onProviderOpened?.(handoff.providerName)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container transition-colors font-label text-[12px] font-semibold min-h-[36px] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
            >
              <span>
                {isRouteOnly ? 'Open Route on Google Maps' : `${handoff.actionVerb} ${handoff.providerName}`}
              </span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </a>
          ) : null}

          {!isRouteOnly && handoff.category !== 'food' ? (
            <button
              type="button"
              onClick={() => onRecordReference(handoff)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary transition-colors font-label text-[12px] font-semibold min-h-[36px] whitespace-nowrap"
            >
              <BookmarkCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{isRecorded ? 'Update reference' : 'Record booking ref'}</span>
            </button>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => onReportIssue(handoff.providerName, displayTitle)}
          className="inline-flex items-center gap-1 font-label text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error transition-colors whitespace-nowrap"
        >
          <Flag className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>Report incorrect result</span>
        </button>
      </div>
    </article>
  );
}
