import { Download, Trash2 } from 'lucide-react';
import {
  shouldInterceptLinkClick,
  TRUST_ROUTES,
  type CanonicalRouteId,
  type RouteId,
} from '../utils/routing';

interface FooterProps {
  activeRouteId: RouteId;
  onNavigate: (routeId: CanonicalRouteId) => void;
  onExportData: () => void;
  onRequestClearData: () => void;
}

export function Footer({
  activeRouteId,
  onNavigate,
  onExportData,
  onRequestClearData,
}: FooterProps) {
  return (
    <footer className="mt-8 border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low pb-24 lg:pb-8">
      <div className="max-w-md lg:max-w-6xl mx-auto px-4 lg:px-6 py-5 flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            RoamLedger is an independent planning utility — not a booking site or government
            agency. Trips, references, and reports stay in this browser&apos;s local storage.
          </p>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onExportData}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Export my data</span>
            </button>
            <button
              type="button"
              onClick={onRequestClearData}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-light-error-container dark:bg-dark-error-container border border-light-error/30 dark:border-dark-error/30 font-label text-[12px] font-semibold text-light-on-error-container dark:text-dark-on-error-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-error dark:focus-visible:ring-dark-error"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>Clear device data</span>
            </button>
          </div>
        </div>

        <nav
          aria-label="About and policies"
          className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60"
        >
          {TRUST_ROUTES.map((link) => {
            const isActive = activeRouteId === link.id;
            return (
              <a
                key={link.id}
                href={link.path}
                aria-current={isActive ? 'page' : undefined}
                onClick={(e) => {
                  if (shouldInterceptLinkClick(e)) {
                    e.preventDefault();
                    onNavigate(link.id);
                  }
                }}
                className={`min-h-[44px] inline-flex items-center font-label text-[12px] font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary rounded ${
                  isActive
                    ? 'text-light-on-surface dark:text-dark-on-surface underline'
                    : 'text-light-primary dark:text-dark-primary'
                }`}
              >
                {link.label}
              </a>
            );
          })}
        </nav>
      </div>
    </footer>
  );
}
