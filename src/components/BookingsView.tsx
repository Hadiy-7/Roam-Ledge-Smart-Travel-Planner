import { BookmarkCheck, Flag, Pencil, Trash2 } from 'lucide-react';
import { formatINR, formatTimestamp } from '../data/tripData';
import type {
  ManualBookingNote,
  ProviderAdapterStatus,
  ProviderReport,
  TripPlan,
} from '../types/travel';
import { getRoutePath, shouldInterceptLinkClick } from '../utils/routing';
import { StatusBadge } from './StatusBadge';

interface BookingsViewProps {
  activePlan: TripPlan;
  manualNotes: ManualBookingNote[];
  reports: ProviderReport[];
  adapterStatuses: ProviderAdapterStatus[];
  onEditNote: (note: ManualBookingNote) => void;
  onDeleteNote: (noteId: string) => void;
  onDeleteReport: (reportId: string) => void;
  onNavigate: (view: 'plan' | 'transport' | 'stays' | 'rides' | 'food') => void;
}

export function BookingsView({
  activePlan,
  manualNotes,
  reports,
  adapterStatuses,
  onEditNote,
  onDeleteNote,
  onDeleteReport,
  onNavigate,
}: BookingsViewProps) {
  const planNotes = manualNotes.filter((n) => n.planId === activePlan.id);
  const planReports = reports.filter((r) => r.planId === activePlan.id);

  return (
    <div className="flex flex-col gap-5 max-w-3xl mx-auto">
      <div>
        <h1 className="font-headline text-[20px] lg:text-[24px] leading-[26px] font-semibold text-light-on-surface dark:text-dark-on-surface">
          Booking Tracker &amp; Sources
        </h1>
        <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
          RoamLedger does not process payments or confirm bookings. Items remain &ldquo;Not
          booked&rdquo; until you complete booking on the official provider and record your
          reference below. Saved on this device.
        </p>
      </div>

      {/* References added by you */}
      <section aria-labelledby="recorded-refs-heading" className="flex flex-col gap-2.5">
        <h2
          id="recorded-refs-heading"
          className="font-headline text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface"
        >
          References Added by You ({planNotes.length})
        </h2>

        {planNotes.length === 0 ? (
          <div className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-2">
            <p className="font-title text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Status: Not booked
            </p>
            <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No external booking references recorded for {activePlan.name} yet. After booking on an
              official provider site, select &ldquo;Record booking ref&rdquo; to track it here.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <a
                href={getRoutePath('transport')}
                onClick={(e) => {
                  if (shouldInterceptLinkClick(e)) {
                    e.preventDefault();
                    onNavigate('transport');
                  }
                }}
                className="px-3 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[12px] font-semibold"
              >
                Open Bus &amp; Train
              </a>
              <a
                href={getRoutePath('stays')}
                onClick={(e) => {
                  if (shouldInterceptLinkClick(e)) {
                    e.preventDefault();
                    onNavigate('stays');
                  }
                }}
                className="px-3 py-1.5 rounded bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-label text-[12px] font-semibold"
              >
                Open Stays
              </a>
            </div>
          </div>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {planNotes.map((note) => (
              <li
                key={note.id}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-3.5 flex flex-col gap-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <BookmarkCheck
                      className="w-4 h-4 mt-0.5 text-light-primary dark:text-dark-primary shrink-0"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <span className="block font-title text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                        {note.itemLabel}
                      </span>
                      <span className="block font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Ref: {note.referenceCode || '—'}
                        {typeof note.quotedAmount === 'number'
                          ? ` · ${formatINR(note.quotedAmount)}`
                          : ''}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEditNote(note)}
                      aria-label={`Edit reference for ${note.itemLabel}`}
                      className="w-11 h-11 inline-flex items-center justify-center rounded bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant"
                    >
                      <Pencil className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteNote(note.id)}
                      aria-label={`Remove reference for ${note.itemLabel}`}
                      className="w-11 h-11 inline-flex items-center justify-center rounded bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                {note.notes ? (
                  <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {note.notes}
                  </p>
                ) : null}
                <p className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Reference added by you on {formatTimestamp(note.recordedAt || null)} · Saved on
                  this device · Not provider-verified
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Reported Issues */}
      <section aria-labelledby="reports-heading" className="flex flex-col gap-2.5">
        <h2
          id="reports-heading"
          className="font-headline text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface"
        >
          Reported Incorrect Results ({planReports.length})
        </h2>

        {planReports.length === 0 ? (
          <p className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-3.5 font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            No issues reported yet. Use &ldquo;Report incorrect result&rdquo; on any provider card
            if a link, fare, or availability detail looks wrong.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {planReports.map((report) => (
              <li
                key={report.id}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-3 flex items-start justify-between gap-2"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <Flag
                    className="w-3.5 h-3.5 mt-0.5 text-warning dark:text-dark-tertiary shrink-0"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <span className="block font-title text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                      {report.itemLabel} · {report.reason.replace('_', ' ')}
                    </span>
                    {report.details ? (
                      <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {report.details}
                      </p>
                    ) : null}
                    <span className="block font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                      Saved on this device · {formatTimestamp(report.createdAt)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteReport(report.id)}
                  aria-label="Delete report"
                  className="w-11 h-11 inline-flex items-center justify-center rounded bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Authorized Provider Connection Status */}
      <section aria-labelledby="provider-adapters-heading" className="flex flex-col gap-2.5">
        <h2
          id="provider-adapters-heading"
          className="font-headline text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface"
        >
          Authorized Live API Integrations
        </h2>
        <ul className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60">
          {adapterStatuses.map((adapter) => (
            <li key={adapter.providerId} className="p-3 flex flex-col gap-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-title text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {adapter.providerName}
                </span>
                <StatusBadge status={adapter.status} />
              </div>
              <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {adapter.requiredSetup}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
