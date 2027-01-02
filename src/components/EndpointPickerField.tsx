import { lazy, Suspense, useState } from 'react';
import {
  AlertCircle,
  Check,
  LocateFixed,
  Loader2,
  Map as MapIcon,
  MapPin,
  X,
} from 'lucide-react';
import type { PlaceSuggestion } from '../data/places';
import { reverseGeocodeCoords } from '../services/geoClient';
import type { NearbyTransitPlace, SavedLocationPoint } from '../types/travel';
import {
  createConfirmedLocation,
  formatCoords,
  requestCurrentLocationOnce,
} from '../utils/location';
import { PlaceAutocomplete } from './PlaceAutocomplete';

const LazyMapLocationPickerModal = lazy(() =>
  import('./MapLocationPickerModal').then((m) => ({ default: m.MapLocationPickerModal }))
);
const LazyNearbyTransitPanel = lazy(() =>
  import('./NearbyTransitPanel').then((m) => ({ default: m.NearbyTransitPanel }))
);

interface EndpointPickerFieldProps {
  label: string;
  endpointRole: 'origin' | 'dest';
  value: string;
  onChangeValue: (val: string) => void;
  onSelectPlace?: (place: PlaceSuggestion) => void;
  location: SavedLocationPoint | null;
  onChangeLocation: (loc: SavedLocationPoint | null) => void;
  hubValue?: string;
  onSelectNearbyStation?: (place: NearbyTransitPlace) => void;
  busStopValue?: string;
  onSelectBusStop?: (stopName: string) => void;
  placeholder: string;
  excludeName?: string;
  allowCurrentLocation?: boolean;
  mapsQuotaExceeded?: boolean;
}

interface PendingGeoConfirmation {
  lat: number;
  lng: number;
  label: string;
  formattedAddress: string | null;
  placeId?: string;
  accuracyMeters: number | null;
  errorMsg: string | null;
}

export function EndpointPickerField({
  label,
  endpointRole,
  value,
  onChangeValue,
  onSelectPlace,
  location,
  onChangeLocation,
  hubValue = '',
  onSelectNearbyStation,
  busStopValue = '',
  onSelectBusStop,
  placeholder,
  excludeName,
  allowCurrentLocation = false,
  mapsQuotaExceeded = false,
}: EndpointPickerFieldProps) {
  const [isLocating, setIsLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [pendingGeo, setPendingGeo] = useState<PendingGeoConfirmation | null>(null);
  const [isMapOpen, setIsMapOpen] = useState(false);

  const handleUseCurrentLocation = async () => {
    setGeoError(null);
    setPendingGeo(null);
    setIsLocating(true);
    const result = await requestCurrentLocationOnce();
    if (!result.ok || !result.coords) {
      setIsLocating(false);
      setGeoError(
        result.message ||
          'Unable to get your current location. Use manual search or choose on the map.'
      );
      return;
    }

    const { lat, lng } = result.coords;
    const rev = await reverseGeocodeCoords(lat, lng);
    setIsLocating(false);

    setPendingGeo({
      lat,
      lng,
      label: rev.state === 'ok' ? rev.label || rev.formattedAddress || '' : '',
      formattedAddress: rev.state === 'ok' ? rev.formattedAddress : null,
      placeId: rev.placeId || undefined,
      accuracyMeters: result.accuracyMeters ?? null,
      errorMsg: rev.state === 'ok' ? null : rev.message,
    });
  };

  const handleConfirmPendingGeo = () => {
    if (!pendingGeo) return;
    const confirmed = createConfirmedLocation({
      label: pendingGeo.label.trim() || formatCoords(pendingGeo.lat, pendingGeo.lng, 4),
      lat: pendingGeo.lat,
      lng: pendingGeo.lng,
      source: 'current_location',
      placeId: pendingGeo.placeId,
    });
    onChangeValue(confirmed.label);
    onChangeLocation(confirmed);
    setPendingGeo(null);
    setGeoError(null);
  };

  const handleConfirmMapPin = (confirmed: SavedLocationPoint) => {
    onChangeValue(confirmed.label);
    onChangeLocation(confirmed);
    setIsMapOpen(false);
    setGeoError(null);
    setPendingGeo(null);
  };

  const endpointTitle = endpointRole === 'origin' ? 'Origin' : 'Destination';

  return (
    <div className="flex flex-col gap-2">
      <PlaceAutocomplete
        label={label}
        value={value}
        onChange={(next) => {
          onChangeValue(next);
          if (location && next.trim() !== location.label.trim()) {
            // Keep pin intact only when label matches confirmed pin; editing text lets user override manually
            onChangeLocation(null);
          }
        }}
        onSelectPlace={(place) => {
          onChangeLocation(null);
          onSelectPlace?.(place);
        }}
        placeholder={placeholder}
        excludeName={excludeName}
      />

      <div className="flex flex-wrap items-center gap-1.5">
        {allowCurrentLocation ? (
          <button
            type="button"
            onClick={() => void handleUseCurrentLocation()}
            disabled={isLocating}
            className="inline-flex items-center gap-1 px-3 py-2 min-h-[40px] rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-secondary-container dark:hover:bg-dark-secondary-container font-label text-[11px] font-semibold disabled:opacity-60"
          >
            {isLocating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-light-primary dark:text-dark-primary" aria-hidden="true" />
            ) : (
              <LocateFixed className="w-3.5 h-3.5 text-light-primary dark:text-dark-primary" aria-hidden="true" />
            )}
            <span>{isLocating ? 'Locating…' : 'Use my current location'}</span>
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => setIsMapOpen(true)}
          className="inline-flex items-center gap-1 px-3 py-2 min-h-[40px] rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-secondary-container dark:hover:bg-dark-secondary-container font-label text-[11px] font-semibold"
        >
          <MapIcon className="w-3.5 h-3.5 text-light-primary dark:text-dark-primary" aria-hidden="true" />
          <span>{location ? 'Adjust on map' : 'Choose on map'}</span>
        </button>
      </div>

      {geoError ? (
        <p
          role="alert"
          className="flex items-start gap-1.5 rounded px-2.5 py-2 bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container text-[11px] font-label font-semibold"
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{geoError}</span>
        </p>
      ) : null}

      {/* Confirmation step for current location */}
      {pendingGeo ? (
        <div className="rounded-md bg-light-secondary-container/60 dark:bg-dark-secondary-container/60 border border-light-primary/40 dark:border-dark-primary/40 p-2.5 flex flex-col gap-2 text-[12px]">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="block font-label text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Confirm your current location
              </span>
              <span className="block font-mono text-[11px] tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {formatCoords(pendingGeo.lat, pendingGeo.lng, 5)}
                {pendingGeo.accuracyMeters !== null ? ` (±${pendingGeo.accuracyMeters} m)` : ''}
              </span>
              {pendingGeo.formattedAddress ? (
                <span className="block font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                  {pendingGeo.formattedAddress}
                </span>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => setPendingGeo(null)}
              aria-label="Cancel current location"
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {pendingGeo.errorMsg ? (
            <p className="text-[11px] text-light-on-error-container dark:text-dark-on-error-container bg-light-error-container dark:bg-dark-error-container rounded px-2 py-1">
              {pendingGeo.errorMsg}
            </p>
          ) : null}

          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-semibold">Starting place name</span>
            <input
              type="text"
              value={pendingGeo.label}
              onChange={(e) => setPendingGeo((p) => (p ? { ...p, label: e.target.value } : p))}
              placeholder="Enter place or city name"
              className="w-full rounded px-2 py-1.5 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-[12px]"
            />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleConfirmPendingGeo}
              disabled={!pendingGeo.label.trim()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[11px] font-semibold disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Confirm location</span>
            </button>
            <button
              type="button"
              onClick={() => setPendingGeo(null)}
              className="px-2.5 py-1.5 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-[11px] font-semibold"
            >
              Cancel
            </button>
          </div>
          <p className="text-[11px] leading-[16px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Location is read once on demand—never tracked in the background. Only the confirmed name
            and coordinates are saved on this device.
          </p>
        </div>
      ) : null}

      {/* Confirmed saved location disclosure chip */}
      {location ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-start justify-between gap-2 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-2.5 py-1.5 text-[11px]">
            <div className="flex items-start gap-1.5 min-w-0">
              <MapPin className="w-3.5 h-3.5 mt-0.5 text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <span className="block font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                  Saved pin: {location.label} ({formatCoords(location.lat, location.lng, 4)})
                </span>
                <span className="block text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {location.source === 'current_location'
                    ? 'From one-time current location'
                    : location.source === 'map_search'
                      ? 'From map search'
                      : 'From map pin'}{' '}
                  · Stored only on this device with this trip
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onChangeLocation(null)}
              aria-label={`Remove saved ${endpointTitle.toLowerCase()} map pin`}
              className="p-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {onSelectNearbyStation ? (
            <Suspense
              fallback={
                <p className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant px-2 py-1">
                  Loading station lookup…
                </p>
              }
            >
              <LazyNearbyTransitPanel
                location={location}
                kind="train_station"
                selectedName={hubValue}
                endpointLabel={endpointTitle}
                mapsQuotaExceeded={mapsQuotaExceeded}
                onSelect={onSelectNearbyStation}
              />
            </Suspense>
          ) : null}

          {onSelectBusStop ? (
            <Suspense
              fallback={
                <p className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant px-2 py-1">
                  Loading bus stop lookup…
                </p>
              }
            >
              <LazyNearbyTransitPanel
                location={location}
                kind="bus_stop"
                selectedName={busStopValue}
                endpointLabel={endpointTitle}
                mapsQuotaExceeded={mapsQuotaExceeded}
                onSelect={(place) => onSelectBusStop(place.name)}
              />
            </Suspense>
          ) : null}
        </div>
      ) : null}

      {isMapOpen ? (
        <Suspense
          fallback={
            <div
              role="status"
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            >
              <div className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-4 py-3 font-label text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface shadow-lg">
                Loading map picker…
              </div>
            </div>
          }
        >
          <LazyMapLocationPickerModal
            isOpen={isMapOpen}
            title={`Choose ${endpointTitle} on Map`}
            initialLocation={location}
            initialLabel={value}
            mapsQuotaExceeded={mapsQuotaExceeded}
            onClose={() => setIsMapOpen(false)}
            onConfirm={handleConfirmMapPin}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
