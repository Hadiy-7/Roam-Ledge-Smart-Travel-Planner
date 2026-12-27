import { useState, type FormEvent } from 'react';
import { Compass, Minus, Plus } from 'lucide-react';
import type { TripPlan } from '../types/travel';
import { PlaceAutocomplete } from './PlaceAutocomplete';

interface EmptyPlanCardProps {
  onCreatePlan: (data: Omit<TripPlan, 'id' | 'name'>) => void;
}

export function EmptyPlanCard({ onCreatePlan }: EmptyPlanCardProps) {
  const [origin, setOrigin] = useState('');
  const [dest, setDest] = useState('');
  const [places, setPlaces] = useState('');
  const [travellers, setTravellers] = useState(1);
  const [budget, setBudget] = useState(6500);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const o = origin.trim();
    const d = dest.trim();
    if (!o || !d) {
      setErrorMsg('Please select both a starting point and a destination.');
      return;
    }
    setErrorMsg(null);
    onCreatePlan({
      origin: o,
      dest: d,
      places: places.trim() || `${d} Center`,
      travellers: Math.max(1, Math.min(20, travellers)),
      budget: Math.max(500, budget || 6500),
    });
  };

  return (
    <section
      aria-labelledby="create-first-plan-heading"
      className="max-w-xl mx-auto rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 lg:p-6 flex flex-col gap-4"
    >
      <div className="flex items-start gap-3">
        <span className="inline-flex items-center justify-center w-10 h-10 rounded-md bg-light-secondary-container dark:bg-dark-secondary-container text-light-primary dark:text-dark-primary shrink-0">
          <Compass className="w-5 h-5" aria-hidden="true" />
        </span>
        <div>
          <h2
            id="create-first-plan-heading"
            className="font-headline text-[20px] leading-[26px] font-semibold text-light-on-surface dark:text-dark-on-surface"
          >
            Create your first trip plan
          </h2>
          <p className="font-body text-[13px] leading-[19px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Choose where you&apos;re starting from, your destination, travellers, and budget to compare buses, trains, stays, local rides, and affordable meals.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <PlaceAutocomplete
            label="Starting Point"
            value={origin}
            onChange={setOrigin}
            placeholder="Search starting city..."
            excludeName={dest}
          />
          <PlaceAutocomplete
            label="Destination"
            value={dest}
            onChange={setDest}
            onSelectPlace={(place) => {
              if (place.highlights && !places.trim()) {
                setPlaces(place.highlights);
              }
            }}
            placeholder="Search destination..."
            excludeName={origin}
          />
        </div>

        <label className="flex flex-col gap-1">
          <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
            Places to Visit
          </span>
          <input
            type="text"
            value={places}
            onChange={(e) => setPlaces(e.target.value)}
            placeholder="Auto-fills when you pick a destination, or type your own"
            className="w-full rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-[14px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Travellers
            </span>
            <div className="flex items-center justify-between rounded px-2 py-1.5 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant min-h-[40px]">
              <button
                type="button"
                aria-label="Decrease travellers"
                disabled={travellers <= 1}
                onClick={() => setTravellers((t) => Math.max(1, t - 1))}
                className="w-7 h-7 inline-flex items-center justify-center rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant disabled:opacity-40"
              >
                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <span className="font-mono text-[14px] font-semibold tabular-nums">
                {travellers}
              </span>
              <button
                type="button"
                aria-label="Increase travellers"
                disabled={travellers >= 20}
                onClick={() => setTravellers((t) => Math.min(20, t + 1))}
                className="w-7 h-7 inline-flex items-center justify-center rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Total Budget (₹)
            </span>
            <input
              type="number"
              min={500}
              step={100}
              value={budget}
              onChange={(e) => setBudget(Math.max(0, parseInt(e.target.value, 10) || 0))}
              className="w-full rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-mono text-[14px] font-semibold tabular-nums min-h-[40px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
            />
          </label>
        </div>

        {errorMsg ? (
          <p
            role="alert"
            className="px-3 py-2 rounded bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-[12px] font-semibold"
          >
            {errorMsg}
          </p>
        ) : null}

        <button
          type="submit"
          className="w-full py-2.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container transition-colors font-label text-[14px] font-semibold min-h-[44px]"
        >
          Create Trip Plan
        </button>
      </form>
    </section>
  );
}
