import { Compass, Moon, Sun } from 'lucide-react';
import {
  APP_NAV_ROUTES,
  getRoutePath,
  shouldInterceptLinkClick,
  type CanonicalRouteId,
  type RouteId,
} from '../utils/routing';

interface HeaderProps {
  isDark: boolean;
  onToggleTheme: () => void;
  activeRouteId: RouteId;
  onNavigate: (routeId: CanonicalRouteId) => void;
  bookedCount: number;
}

export function Header({
  isDark,
  onToggleTheme,
  activeRouteId,
  onNavigate,
  bookedCount,
}: HeaderProps) {
  const handleLinkClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    routeId: CanonicalRouteId
  ) => {
    if (shouldInterceptLinkClick(e)) {
      e.preventDefault();
      onNavigate(routeId);
    }
  };

  return (
    <header className="sticky top-0 z-30 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
      <div className="max-w-md lg:max-w-6xl mx-auto px-4 lg:px-6 py-3 flex items-center justify-between gap-4">
        <a
          href={getRoutePath('plan')}
          onClick={(e) => handleLinkClick(e, 'plan')}
          className="flex items-center gap-2.5 text-left shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary rounded-md"
        >
          <span className="inline-flex items-center justify-center w-8 h-8 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shrink-0">
            <Compass className="w-4.5 h-4.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <span className="block font-headline text-[16px] leading-[20px] font-bold text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
              RoamLedger
            </span>
            <span className="block font-body text-[12px] leading-[15px] text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap lg:hidden">
              Travel Search &amp; Budget Planner
            </span>
          </div>
        </a>

        <nav aria-label="Main sections" className="hidden lg:flex items-center gap-1">
          {APP_NAV_ROUTES.map((item) => {
            const isActive = activeRouteId === item.id;
            return (
              <a
                key={item.id}
                href={item.path}
                onClick={(e) => handleLinkClick(e, item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`px-3 py-2 min-h-[44px] inline-flex items-center rounded-md text-[14px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
                  isActive
                    ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                }`}
              >
                {item.label}
                {item.id === 'bookings' && bookedCount > 0 ? (
                  <span className="ml-1.5 font-mono text-[12px] tabular-nums">({bookedCount})</span>
                ) : null}
              </a>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="Toggle light or dark theme"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors duration-120 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary min-h-[44px]"
        >
          {isDark ? (
            <Sun className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <Moon className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span className="font-label text-[12px] font-semibold">{isDark ? 'Light' : 'Dark'}</span>
        </button>
      </div>
    </header>
  );
}
