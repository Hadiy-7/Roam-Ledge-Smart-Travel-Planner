import { ArrowLeft, ExternalLink } from 'lucide-react';
import {
  getRoutePath,
  shouldInterceptLinkClick,
  TRUST_ROUTES,
  type CanonicalRouteId,
  type TrustPageId,
} from '../utils/routing';

interface TrustPageProps {
  page: TrustPageId;
  onNavigate: (routeId: CanonicalRouteId) => void;
}

const GITHUB_ISSUES_URL =
  'https://github.com/Hadiy-7/Roam-Ledge-Smart-Travel-Planner/issues';

const LAST_UPDATED = '2 Jan 2027';

const PAGE_TITLES: Record<TrustPageId, string> = {
  about: 'About & Disclaimer',
  privacy: 'Privacy Policy',
  terms: 'Terms of Use',
  sources: 'Data Sources & Attributions',
};

export function TrustPage({ page, onNavigate }: TrustPageProps) {
  const handleInternalLink = (
    e: React.MouseEvent<HTMLAnchorElement>,
    target: CanonicalRouteId
  ) => {
    if (shouldInterceptLinkClick(e)) {
      e.preventDefault();
      onNavigate(target);
    }
  };

  return (
    <article className="max-w-3xl mx-auto flex flex-col gap-5">
      <div className="flex items-start gap-3">
        <a
          href={getRoutePath('plan')}
          onClick={(e) => handleInternalLink(e, 'plan')}
          aria-label="Back to Trip Plan"
          className="w-11 h-11 inline-flex items-center justify-center rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        </a>
        <div>
          <h1 className="font-headline text-[22px] lg:text-[26px] leading-[28px] lg:leading-[32px] font-semibold text-light-on-surface dark:text-dark-on-surface">
            {PAGE_TITLES[page]}
          </h1>
          <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Last updated: {LAST_UPDATED}
          </p>
        </div>
      </div>

      <section className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 flex flex-col gap-3.5 font-body text-[14px] leading-[22px] text-light-on-surface dark:text-dark-on-surface">
        {page === 'about' ? (
          <>
            <p>
              <strong>RoamLedger</strong> is an independent travel-planning and budget-estimate
              utility. It is <strong>not</strong> IRCTC, Indian Railways, any government body, a
              state transport corporation, a bus operator, an online travel agency (OTA), or a
              booking platform.
            </p>
            <p>
              RoamLedger does <strong>not</strong> sell tickets, process payments, collect card or
              UPI details, or issue booking confirmations. Every &ldquo;Check on…&rdquo; link sends
              you to an official or external provider website where you check real availability and
              complete any booking directly.
            </p>
            <p>
              Owner-submitted stay listings are not open yet. Stays, local rides, food, and
              intercity bus ticket bookings currently provide search/handoff links only.
            </p>
            <p>
              To report an incorrect result, broken link, or request a correction, open an issue on{' '}
              <a
                href={GITHUB_ISSUES_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-light-primary dark:text-dark-primary underline"
              >
                <span>GitHub Issues</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
              .
            </p>
          </>
        ) : null}

        {page === 'privacy' ? (
          <>
            <p>
              <strong>No accounts, no payment data.</strong> RoamLedger does not require sign-in
              and does not collect payment card numbers, UPI IDs, or bank details.
            </p>
            <p>
              <strong>What stays on your device:</strong> Your trip plans, optional budget,
              confirmed map pins/coordinates, theme preference, self-recorded booking references, and
              issue reports are stored only in this browser&apos;s{' '}
              <code className="font-mono text-[12px]">localStorage</code>. You can export or clear
              all device data at any time from the footer.
            </p>
            <p>
              <strong>Location permission:</strong> Your browser location is requested only after
              you tap &ldquo;Use my current location&rdquo; — never in the background. You confirm
              the label before anything is saved to the trip.
            </p>
            <p>
              <strong>Server proxies &amp; third-party requests:</strong> When you search trains,
              city buses, or reverse-geocode a pin, RoamLedger&apos;s server proxies the query to
              the relevant third-party API (RailRadar for train timetables, Reclaim.city for
              city/state bus feeds, and Google Maps Geocoding when configured on the server).
              Google Fonts may also be loaded by your browser. These services process requests
              under their own privacy policies.
            </p>
            <p>
              Note: Server-side API responses may be temporarily cached in memory to reduce
              repeated requests. For privacy questions or corrections, contact the maintainer via{' '}
              <a
                href={GITHUB_ISSUES_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-light-primary dark:text-dark-primary underline"
              >
                <span>GitHub Issues</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
              .
            </p>
          </>
        ) : null}

        {page === 'terms' ? (
          <>
            <p>
              RoamLedger is provided as an informational travel-planning tool &ldquo;as is&rdquo;
              without warranty of accuracy, completeness, or uninterrupted availability.
            </p>
            <p>
              Upstream schedules, timetables, bus positions, and route links come from independent
              providers and may be cached, delayed, stale, or incomplete. Always confirm final
              timings, fares, seat availability, and boarding details directly on the official
              operator or booking website before travelling or paying.
            </p>
            <p>
              Self-recorded booking references and notes are for your personal tracking on this
              device only — they are never verified by RoamLedger or any travel provider.
            </p>
            <p>
              For feedback, bug reports, or removal requests, use{' '}
              <a
                href={GITHUB_ISSUES_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-light-primary dark:text-dark-primary underline"
              >
                <span>GitHub Issues</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
              .
            </p>
          </>
        ) : null}

        {page === 'sources' ? (
          <ul className="flex flex-col gap-3">
            <li className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-3.5">
              <strong className="block font-title text-[14px]">RailRadar (Indian Railways Timetables)</strong>
              <p className="text-[13px] leading-[19px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                Independent third-party timetable data provider — not IRCTC or Indian Railways. Used
                when configured server-side to resolve stations from your trip endpoints and fetch
                direct train timetables only. Ambiguous matches require explicit selection; no
                station is silently substituted. Seat availability, fares, and PNR are not checked
                here.
              </p>
            </li>
            <li className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-3.5">
              <strong className="block font-title text-[14px]">Reclaim.city (City &amp; State Bus Feeds)</strong>
              <p className="text-[13px] leading-[19px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                Keyless open-data transit aggregator accessed via{' '}
                <code className="font-mono text-[12px]">/api/transit/*</code>. Weekday timetables
                and live bus/arrival feeds only where an individual operator network reports them.
                No fares, seats, occupancy, or booking.{' '}
                <a
                  href="https://api.reclaim.city/docs/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-light-primary dark:text-dark-primary underline font-semibold inline-flex items-center gap-0.5"
                >
                  <span>Docs</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              </p>
            </li>
            <li className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-3.5">
              <strong className="block font-title text-[14px]">Google Maps Platform (Optional)</strong>
              <p className="text-[13px] leading-[19px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                Optional interactive map picker, Places search, and server-side reverse geocoding
                when API keys are configured. Manual text place search remains usable without any
                Google Maps key.
              </p>
            </li>
            <li className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-3.5">
              <strong className="block font-title text-[14px]">Official Handoff Links Only</strong>
              <p className="text-[13px] leading-[19px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                IRCTC (train booking/fares), KSRTC &amp; redBus (intercity buses), Google Hotels /
                Google Maps (stays &amp; food), Uber &amp; Rapido (local rides). No live inventory
                is fetched from these sites.
              </p>
            </li>
          </ul>
        ) : null}
      </section>

      <nav
        aria-label="Other policy and information pages"
        className="flex flex-wrap items-center gap-2"
      >
        {TRUST_ROUTES.filter((r) => r.id !== page).map((route) => (
          <a
            key={route.id}
            href={route.path}
            onClick={(e) => handleInternalLink(e, route.id)}
            className="min-h-[44px] inline-flex items-center px-3 py-2 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-label text-[12px] font-semibold text-light-primary dark:text-dark-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
          >
            {route.label}
          </a>
        ))}
      </nav>
    </article>
  );
}
