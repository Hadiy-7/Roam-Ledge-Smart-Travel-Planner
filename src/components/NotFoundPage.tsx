import { Compass } from 'lucide-react';
import {
  APP_NAV_ROUTES,
  shouldInterceptLinkClick,
  type CanonicalRouteId,
} from '../utils/routing';

interface NotFoundPageProps {
  pathname: string;
  onNavigate: (routeId: CanonicalRouteId) => void;
}

export function NotFoundPage({ pathname, onNavigate }: NotFoundPageProps) {
  return (
    <section
      aria-labelledby="not-found-heading"
      className="max-w-xl mx-auto rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-6 flex flex-col gap-4"
    >
      <div className="flex items-start gap-3">
        <span className="inline-flex items-center justify-center w-10 h-10 rounded-md bg-light-secondary-container dark:bg-dark-secondary-container text-light-primary dark:text-dark-primary shrink-0">
          <Compass className="w-5 h-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-mono text-[12px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
            404 · Page not found
          </p>
          <h1
            id="not-found-heading"
            className="font-headline text-[22px] leading-[28px] font-semibold text-light-on-surface dark:text-dark-on-surface mt-0.5"
          >
            We couldn&apos;t find that page
          </h1>
          <p className="font-body text-[13px] leading-[19px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 break-all">
            There is no page at <code className="font-mono text-[12px]">{pathname}</code>. Use one
            of the main RoamLedger sections below.
          </p>
        </div>
      </div>

      <nav aria-label="Main sections" className="flex flex-wrap gap-2 pt-1">
        {APP_NAV_ROUTES.map((route) => (
          <a
            key={route.id}
            href={route.path}
            onClick={(e) => {
              if (shouldInterceptLinkClick(e)) {
                e.preventDefault();
                onNavigate(route.id);
              }
            }}
            className={`min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-md font-label text-[13px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
              route.id === 'plan'
                ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container'
                : 'bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary'
            }`}
          >
            {route.label}
          </a>
        ))}
      </nav>
    </section>
  );
}
