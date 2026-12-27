import { Map, Ticket, Wallet } from 'lucide-react';
import type { AppView } from '../types/travel';

interface BottomNavProps {
  activeView: AppView;
  bookedCount: number;
  onSelectTripPlan: () => void;
  onSelectBookings: () => void;
  onSelectBudget: () => void;
}

export function BottomNav({
  activeView,
  bookedCount,
  onSelectTripPlan,
  onSelectBookings,
  onSelectBudget,
}: BottomNavProps) {
  const isBookingsActive = activeView === 'bookings' || activeView === 'transport' || activeView === 'stays' || activeView === 'rides' || activeView === 'food';
  const isPlanActive = activeView === 'plan';

  return (
    <nav
      aria-label="Primary navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-sm border-t border-light-outline-variant dark:border-dark-outline-variant"
    >
      <div className="max-w-md mx-auto px-4 py-2 grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={onSelectTripPlan}
          aria-current={isPlanActive ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-1 py-1 rounded-md min-h-[44px] transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
            isPlanActive
              ? 'text-light-primary dark:text-dark-primary font-semibold'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
          }`}
        >
          <Map className="w-5 h-5" strokeWidth={isPlanActive ? 2.4 : 1.8} aria-hidden="true" />
          <span className="font-label text-[12px] leading-[14px] whitespace-nowrap">Trip Plan</span>
        </button>

        <button
          type="button"
          onClick={onSelectBookings}
          aria-current={isBookingsActive ? 'page' : undefined}
          className={`relative flex flex-col items-center justify-center gap-1 py-1 rounded-md min-h-[44px] transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
            isBookingsActive
              ? 'text-light-primary dark:text-dark-primary font-semibold'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
          }`}
        >
          <Ticket className="w-5 h-5" strokeWidth={isBookingsActive ? 2.4 : 1.8} aria-hidden="true" />
          <span className="font-label text-[12px] leading-[14px] whitespace-nowrap">
            Bookings{bookedCount > 0 ? ` (${bookedCount})` : ''}
          </span>
        </button>

        <button
          type="button"
          onClick={onSelectBudget}
          className="flex flex-col items-center justify-center gap-1 py-1 rounded-md min-h-[44px] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
        >
          <Wallet className="w-5 h-5" strokeWidth={1.8} aria-hidden="true" />
          <span className="font-label text-[12px] leading-[14px] whitespace-nowrap">Budget</span>
        </button>
      </div>
    </nav>
  );
}
