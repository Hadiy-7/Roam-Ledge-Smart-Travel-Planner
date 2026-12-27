import { Bus, Check, MapPin, Phone, TrainFront } from 'lucide-react';
import { formatINR } from '../data/tripData';
import type {
  DirectCallLodge,
  FoodSpot,
  LocalRideOption,
  OnlineStayOption,
  TransportOption,
} from '../types/travel';

interface TransportCardProps {
  item: TransportOption;
  isBooked: boolean;
  onBook: (item: TransportOption) => void;
  showModeIcon?: boolean;
  bookedText?: string;
}

export function TransportCard({
  item,
  isBooked,
  onBook,
  showModeIcon = false,
  bookedText = 'View Ticket ✓',
}: TransportCardProps) {
  const Icon = item.mode === 'train' ? TrainFront : Bus;

  return (
    <article className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-3 h-full">
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex items-start gap-2">
          {showModeIcon ? (
            <Icon
              className={`w-4.5 h-4.5 mt-0.5 shrink-0 ${
                item.available
                  ? 'text-light-primary dark:text-dark-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
              aria-hidden="true"
            />
          ) : null}
          <div className="min-w-0">
            <h3 className="font-title text-[15px] leading-[20px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              {item.name}
            </h3>
            <p className="font-body text-[12px] leading-[16px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              {item.schedule}
            </p>
          </div>
        </div>
        <span
          className={`shrink-0 font-mono text-[14px] font-semibold tabular-nums ${
            item.available
              ? 'text-light-primary dark:text-dark-primary'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
          }`}
        >
          {formatINR(item.price)}
        </span>
      </header>

      {item.available ? (
        <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
          <span
            role="status"
            className="inline-flex items-center px-2 py-0.5 rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label font-semibold"
          >
            {item.availabilityLabel}
          </span>
          {item.comfortLabel ? (
            <span className="inline-flex items-center px-2 py-0.5 rounded-sm bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant font-label font-semibold">
              {item.comfortLabel}
            </span>
          ) : null}
        </div>
      ) : null}

      <footer className="mt-auto flex items-center justify-between gap-2 pt-2.5 border-t border-light-outline-variant dark:border-dark-outline-variant">
        {item.available ? (
          <>
            <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              {item.note}
            </span>
            <button
              type="button"
              onClick={() => onBook(item)}
              className={`shrink-0 px-3 py-1.5 rounded font-label text-[12px] font-semibold whitespace-nowrap transition-colors duration-120 min-h-[34px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
                isBooked
                  ? 'bg-success text-white dark:bg-dark-primary dark:text-dark-on-primary'
                  : item.isPrimary
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container'
                    : 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant'
              }`}
            >
              {isBooked ? bookedText : item.actionLabel}
            </button>
          </>
        ) : (
          <>
            <span
              role="status"
              className="inline-flex items-center px-2 py-0.5 rounded-sm bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-[12px] font-semibold"
            >
              {item.availabilityLabel}
            </span>
            <button
              type="button"
              disabled
              className="shrink-0 px-3 py-1.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-[12px] font-semibold opacity-60 cursor-not-allowed min-h-[34px]"
            >
              {item.soldOutLabel || 'Unavailable'}
            </button>
          </>
        )}
      </footer>
    </article>
  );
}

interface OnlineStayCardProps {
  item: OnlineStayOption;
  isBooked: boolean;
  onBook: (item: OnlineStayOption) => void;
  variant?: 'compact' | 'full';
}

export function OnlineStayCard({ item, isBooked, onBook, variant = 'full' }: OnlineStayCardProps) {
  const totalForStay = item.pricePerNight * item.nights;

  return (
    <article className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-3 h-full">
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-title text-[15px] leading-[20px] font-semibold text-light-on-surface dark:text-dark-on-surface">
            {item.name}
          </h3>
          <p className="font-body text-[12px] leading-[16px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            {variant === 'compact'
              ? `${item.location.split('·')[0].trim()} · ${item.ratingLabel} · ${item.comfortLabel}`
              : item.location}
          </p>
        </div>
        <span
          className={`shrink-0 font-mono text-[14px] font-semibold tabular-nums ${
            item.available
              ? 'text-light-primary dark:text-dark-primary'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
          }`}
        >
          {formatINR(item.pricePerNight)}/nt
        </span>
      </header>

      {variant === 'full' && item.available ? (
        <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
          <span
            role="status"
            className="inline-flex items-center px-2 py-0.5 rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label font-semibold"
          >
            {item.availabilityLabel}
          </span>
          <span className="inline-flex items-center px-2 py-0.5 rounded-sm bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant font-label font-semibold">
            {item.ratingLabel} · {item.comfortLabel}
          </span>
        </div>
      ) : null}

      <footer className="mt-auto flex items-center justify-between gap-2 pt-2.5 border-t border-light-outline-variant dark:border-dark-outline-variant">
        {item.available ? (
          <>
            {variant === 'compact' ? (
              <span
                role="status"
                className="inline-flex items-center px-2 py-0.5 rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-[12px] font-semibold"
              >
                {item.availabilityLabel.replace(' AC ', ' ')}
              </span>
            ) : (
              <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {item.nights} Nights: {formatINR(totalForStay)} total
              </span>
            )}
            <button
              type="button"
              onClick={() => onBook(item)}
              className={`shrink-0 px-3 py-1.5 rounded font-label text-[12px] font-semibold whitespace-nowrap transition-colors duration-120 min-h-[34px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
                isBooked
                  ? 'bg-success text-white dark:bg-dark-primary dark:text-dark-on-primary'
                  : item.isPrimary
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container'
                    : 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant'
              }`}
            >
              {isBooked ? (variant === 'compact' ? 'View Stay ✓' : 'Room Booked ✓') : `Book Room ${formatINR(item.pricePerNight)}`}
            </button>
          </>
        ) : (
          <>
            <span
              role="status"
              className="inline-flex items-center px-2 py-0.5 rounded-sm bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-[12px] font-semibold"
            >
              {item.availabilityLabel}
            </span>
            <button
              type="button"
              disabled
              className="shrink-0 px-3 py-1.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-[12px] font-semibold opacity-60 cursor-not-allowed min-h-[34px]"
            >
              Full
            </button>
          </>
        )}
      </footer>
    </article>
  );
}

interface DirectCallCardProps {
  lodge: DirectCallLodge;
  variant?: 'compact' | 'full';
  onCallClick?: (lodge: DirectCallLodge) => void;
}

export function DirectCallCard({ lodge, variant = 'full', onCallClick }: DirectCallCardProps) {
  if (variant === 'compact') {
    return (
      <li className="flex items-center justify-between gap-2 p-2.5 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
        <div className="min-w-0">
          <p className="font-title text-[15px] leading-[20px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
            {lodge.name}
          </p>
          <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            {formatINR(lodge.pricePerNight)}/nt · {lodge.ratingLabel} · {lodge.badgeNote}
          </p>
        </div>
        <a
          href={lodge.phoneHref}
          onClick={() => onCallClick?.(lodge)}
          className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container transition-colors duration-120 min-h-[34px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
        >
          <Phone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="font-mono text-[12px] font-medium tabular-nums whitespace-nowrap">
            {lodge.phoneShort}
          </span>
        </a>
      </li>
    );
  }

  return (
    <li className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-3.5 flex flex-col gap-2.5 h-full">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="font-title text-[15px] leading-[20px] font-semibold text-light-on-surface dark:text-dark-on-surface">
            {lodge.rank}. {lodge.name}
          </h4>
          <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            {lodge.details}
          </p>
        </div>
        <span className="shrink-0 font-mono text-[14px] font-semibold tabular-nums text-light-primary dark:text-dark-primary">
          {formatINR(lodge.pricePerNight)}/nt
        </span>
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
        <span className="font-label text-[12px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {lodge.ratingLabel} · {lodge.badgeNote}
        </span>
        <a
          href={lodge.phoneHref}
          onClick={() => onCallClick?.(lodge)}
          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container transition-colors duration-120 min-h-[34px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
        >
          <Phone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="font-mono text-[12px] font-medium tabular-nums whitespace-nowrap">
            {lodge.phoneDisplay}
          </span>
        </a>
      </div>
    </li>
  );
}

interface RideCardProps {
  item: LocalRideOption;
  isBooked: boolean;
  onBook: (item: LocalRideOption) => void;
  variant?: 'compact' | 'full';
}

export function RideCard({ item, isBooked, onBook, variant = 'full' }: RideCardProps) {
  const providerTitle = item.provider === 'uber' ? 'Uber' : 'Rapido';

  if (variant === 'compact') {
    return (
      <article className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-title text-[15px] leading-[20px] font-semibold text-light-on-surface dark:text-dark-on-surface">
            {item.route}
          </h3>
          <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            {item.planMeta}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onBook(item)}
          className={`shrink-0 px-3 py-1.5 rounded font-label text-[12px] font-semibold whitespace-nowrap tabular-nums transition-colors duration-120 min-h-[34px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
            isBooked
              ? 'bg-success text-white dark:bg-dark-primary dark:text-dark-on-primary'
              : item.isPrimary
                ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container'
                : 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant'
          }`}
        >
          {isBooked ? 'View Ride ✓' : `${providerTitle} ${formatINR(item.price)}`}
        </button>
      </article>
    );
  }

  return (
    <article className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-3 h-full">
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-title text-[15px] leading-[20px] font-semibold text-light-on-surface dark:text-dark-on-surface">
            {item.route}
          </h3>
          <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            {item.distanceMeta}
          </p>
        </div>
        <span className="shrink-0 font-mono text-[14px] font-semibold tabular-nums text-light-primary dark:text-dark-primary">
          {formatINR(item.price)}
        </span>
      </header>

      <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
        <span
          role="status"
          className="inline-flex items-center px-2 py-0.5 rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label font-semibold"
        >
          {item.availabilityLabel}
        </span>
        <span className="inline-flex items-center px-2 py-0.5 rounded-sm bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant font-label font-semibold">
          {item.vehicleLabel}
        </span>
      </div>

      <footer className="mt-auto flex items-center justify-between gap-2 pt-2.5 border-t border-light-outline-variant dark:border-dark-outline-variant">
        <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {item.altNote}
        </span>
        <button
          type="button"
          onClick={() => onBook(item)}
          className={`shrink-0 px-3 py-1.5 rounded font-label text-[12px] font-semibold whitespace-nowrap tabular-nums transition-colors duration-120 min-h-[34px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
            isBooked
              ? 'bg-success text-white dark:bg-dark-primary dark:text-dark-on-primary'
              : item.isPrimary
                ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container'
                : 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant'
          }`}
        >
          {isBooked ? 'Ride Booked ✓' : `Book ${providerTitle} ${formatINR(item.price)}`}
        </button>
      </footer>
    </article>
  );
}

interface FoodCardProps {
  item: FoodSpot;
  isSaved: boolean;
  onToggleSave: (id: string) => void;
  variant?: 'compact' | 'full';
}

export function FoodCard({ item, isSaved, onToggleSave, variant = 'full' }: FoodCardProps) {
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.mapsQuery)}`;

  return (
    <article className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-2.5 h-full">
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-title text-[15px] leading-[20px] font-semibold text-light-on-surface dark:text-dark-on-surface">
            {item.name}
          </h3>
          <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            {variant === 'compact' ? item.planLocation : item.location}
          </p>
        </div>
        <span className="shrink-0 font-mono text-[14px] font-semibold tabular-nums text-light-primary dark:text-dark-primary">
          {formatINR(item.pricePerMeal)}/meal
        </span>
      </header>

      <p className="font-body text-[14px] leading-[20px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
        {variant === 'compact' ? item.planDescription : item.description}
      </p>

      <footer className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-light-outline-variant dark:border-dark-outline-variant">
        <span
          role="status"
          className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-[12px] font-semibold"
        >
          {item.portionLabel} · {item.rating}
        </span>

        <div className="flex items-center gap-1.5 shrink-0">
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${item.name} in Maps`}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-120 min-h-[34px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
          >
            <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="font-label text-[12px] font-semibold whitespace-nowrap">
              {variant === 'compact' ? 'Open Maps' : 'Maps'}
            </span>
          </a>

          {variant === 'full' ? (
            <button
              type="button"
              onClick={() => onToggleSave(item.id)}
              className={`shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded font-label text-[12px] font-semibold whitespace-nowrap transition-colors duration-120 min-h-[34px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
                isSaved
                  ? 'bg-success text-white dark:bg-dark-primary dark:text-dark-on-primary'
                  : item.isPrimary
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container'
                    : 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant'
              }`}
            >
              {isSaved ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : null}
              <span>{isSaved ? 'Added ✓' : 'Add to Plan'}</span>
            </button>
          ) : null}
        </div>
      </footer>
    </article>
  );
}
