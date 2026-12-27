import { ArrowLeft, ArrowRight, Bus, Car, Download, Hotel, MapPin, Ticket, Trash2, Utensils } from 'lucide-react';
import { formatINR } from '../data/tripData';
import type { AppView, BookingRecord, DestinationCatalog, TripPlan } from '../types/travel';
import { downloadReceipt } from '../utils/booking';

interface BookingsViewProps {
  activePlan: TripPlan;
  catalog: DestinationCatalog;
  bookingRecords: BookingRecord[];
  savedFoodIds: string[];
  onViewTicket: (record: BookingRecord) => void;
  onCancelBooking: (recordId: string, title: string) => void;
  onToggleSaveFood: (id: string, label: string) => void;
  onNavigate: (view: AppView) => void;
}

export function BookingsView({
  activePlan,
  catalog,
  bookingRecords,
  savedFoodIds,
  onViewTicket,
  onCancelBooking,
  onToggleSaveFood,
  onNavigate,
}: BookingsViewProps) {
  const planRecords = bookingRecords.filter((r) => r.planId === activePlan.id);
  const bookedTransports = planRecords.filter((r) => r.kind === 'transport');
  const bookedStays = planRecords.filter((r) => r.kind === 'stay');
  const bookedRides = planRecords.filter((r) => r.kind === 'ride');
  const savedFoods = catalog.foodSpots.filter((f) => savedFoodIds.includes(f.id));

  const transportTotal = bookedTransports.reduce((sum, r) => sum + r.totalAmount, 0);
  const staysTotal = bookedStays.reduce((sum, r) => sum + r.totalAmount, 0);
  const ridesTotal = bookedRides.reduce((sum, r) => sum + r.totalAmount, 0);
  const foodTotal = savedFoods.reduce((sum, f) => sum + f.pricePerMeal * activePlan.travellers, 0);
  const grandTotal = transportTotal + staysTotal + ridesTotal + foodTotal;
  const remaining = activePlan.budget - grandTotal;
  const totalCount = planRecords.length + savedFoods.length;

  const renderRecordList = (title: string, total: number, items: BookingRecord[]) => {
    if (items.length === 0) return null;
    return (
      <section className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-headline text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface">
            {title}
          </h3>
          <span className="font-mono text-[13px] font-semibold tabular-nums text-light-primary dark:text-dark-primary">
            {formatINR(total)}
          </span>
        </div>
        <ul className="flex flex-col gap-2.5">
          {items.map((record) => (
            <li
              key={record.id}
              className="p-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-title text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                    {record.title}
                  </p>
                  <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {record.dateLabel} · {record.quantityLabel}
                  </p>
                  <p className="font-mono text-[11px] text-light-primary dark:text-dark-primary mt-0.5 tabular-nums">
                    Ref {record.referenceCode}
                    {record.selectedSeats?.length ? ` · Seats: ${record.selectedSeats.join(', ')}` : ''}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-[13px] font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface">
                  {formatINR(record.totalAmount)}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-light-outline-variant/70 dark:border-dark-outline-variant/70">
                <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate max-w-[60%]">
                  {record.paymentSummary}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onViewTicket(record)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-[11px] font-semibold"
                  >
                    <Ticket className="w-3 h-3" aria-hidden="true" />
                    <span>View</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadReceipt(record)}
                    aria-label={`Download ticket for ${record.title}`}
                    className="w-7 h-7 inline-flex items-center justify-center rounded bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onCancelBooking(record.id, record.title)}
                    aria-label={`Cancel ${record.title}`}
                    className="w-7 h-7 inline-flex items-center justify-center rounded bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Summary Header Card */}
      <section className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 lg:p-5 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onNavigate('plan')}
            className="inline-flex items-center gap-1 text-light-primary dark:text-dark-primary hover:underline font-label text-[12px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary rounded"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Trip Plan</span>
          </button>
          <span className="font-mono text-[12px] font-medium tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {activePlan.travellers}T · {activePlan.dest}
          </span>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-headline text-[20px] leading-[26px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Your Bookings &amp; Saved Spots
            </h2>
            <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Confirmed tickets, rooms, local rides, and saved meal stops for {activePlan.name}.
            </p>
          </div>
          <div className="text-right">
            <span className="block font-label text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Committed Total
            </span>
            <span className="font-mono text-[20px] font-semibold tabular-nums text-light-primary dark:text-dark-primary">
              {formatINR(grandTotal)}
            </span>
          </div>
        </div>

        <div
          className={`flex items-center justify-between gap-2 px-3 py-2 rounded font-label text-[12px] font-semibold tabular-nums ${
            remaining < 0
              ? 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
              : 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container'
          }`}
        >
          <span>
            {remaining < 0
              ? `${formatINR(Math.abs(remaining))} over your ${formatINR(activePlan.budget)} budget`
              : `${formatINR(remaining)} remaining in your ${formatINR(activePlan.budget)} budget`}
          </span>
          <span className="font-mono">{totalCount} items</span>
        </div>
      </section>

      {/* Quick Directory Links */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {[
          { id: 'transport' as const, label: 'Bus & Train', count: bookedTransports.length, Icon: Bus },
          { id: 'stays' as const, label: 'Stays', count: bookedStays.length, Icon: Hotel },
          { id: 'rides' as const, label: 'Local Rides', count: bookedRides.length, Icon: Car },
          { id: 'food' as const, label: 'Saved Food', count: savedFoods.length, Icon: Utensils },
        ].map(({ id, label, count, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => onNavigate(id)}
            className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-3 flex items-center justify-between gap-2 text-left hover:border-light-primary dark:hover:border-dark-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-light-primary dark:text-dark-primary">
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="font-label text-[12px] font-semibold truncate">{label}</span>
              </div>
              <span className="block font-mono text-[12px] tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                {count} selected
              </span>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0" aria-hidden="true" />
          </button>
        ))}
      </div>

      {totalCount === 0 ? (
        <section className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-6 text-center flex flex-col items-center gap-3">
          <p className="font-title text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface">
            No bookings saved for {activePlan.dest} yet
          </p>
          <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
            Tap any Book button on Bus &amp; Train, Stays, or Local Rides to choose seats, dates, and complete checkout.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('plan')}
            className="px-4 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[13px] font-semibold"
          >
            Browse Trip Options
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {renderRecordList('Intercity Tickets', transportTotal, bookedTransports)}
          {renderRecordList('Reserved Stays', staysTotal, bookedStays)}
          {renderRecordList('Local Rides', ridesTotal, bookedRides)}

          {savedFoods.length > 0 ? (
            <section className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h3 className="font-headline text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Saved Meal Stops
                </h3>
                <span className="font-mono text-[13px] font-semibold tabular-nums text-light-primary dark:text-dark-primary">
                  {formatINR(foodTotal)}
                </span>
              </div>
              <ul className="flex flex-col gap-2">
                {savedFoods.map((spot) => (
                  <li
                    key={spot.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container"
                  >
                    <div className="min-w-0">
                      <p className="font-title text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                        {spot.name}
                      </p>
                      <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {spot.portionLabel} · {formatINR(spot.pricePerMeal)}/meal
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(spot.mapsQuery)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${spot.name} in Maps`}
                        className="w-8 h-8 inline-flex items-center justify-center rounded bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant"
                      >
                        <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        onClick={() => onToggleSaveFood(spot.id, spot.name)}
                        aria-label={`Remove ${spot.name}`}
                        className="w-8 h-8 inline-flex items-center justify-center rounded bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}
