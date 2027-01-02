import { useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { AlertCircle, Bus, Loader2, TrainFront } from 'lucide-react';
import { dispatchMapsQuotaExceeded } from '../services/geoClient';
import type { NearbyTransitPlace, SavedLocationPoint } from '../types/travel';
import { isMapsQuotaError, rankNearbyTransitPlaces } from '../utils/location';
import { MapsApiShell } from './MapsApiShell';
import { isMapsApiConfigured } from './MapsProvider';

export interface NearbyTransitPanelProps {
  location: SavedLocationPoint;
  kind: 'train_station' | 'bus_stop';
  selectedName?: string;
  endpointLabel: string;
  mapsQuotaExceeded?: boolean;
  onSelect: (place: NearbyTransitPlace) => void;
}

function NearbyTransitPanelInner({
  location,
  kind,
  selectedName,
  endpointLabel,
  onSelect,
}: NearbyTransitPanelProps) {
  const placesLib = useMapsLibrary('places');
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState<NearbyTransitPlace[] | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isTrain = kind === 'train_station';

  const handleFindNearby = async () => {
    if (!placesLib) {
      setErrorMsg(
        isTrain
          ? 'Nearby station lookup is unavailable right now. Enter the exact Indian Railways station name/code manually.'
          : 'Nearby bus stop lookup is unavailable right now. Enter your city or boarding/drop-off stop manually.'
      );
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    try {
      const { Place } = placesLib;
      const response = await Place.searchNearby({
        fields: ['id', 'displayName', 'formattedAddress', 'location'],
        locationRestriction: {
          center: { lat: location.lat, lng: location.lng },
          radius: isTrain ? 25000 : 10000,
        },
        includedPrimaryTypes: isTrain ? ['train_station'] : ['bus_station', 'bus_stop'],
        maxResultCount: 8,
        language: 'en',
        region: 'in',
      });

      const candidates = (response.places || [])
        .map((p) => {
          const loc = p.location;
          if (!loc) return null;
          const lat =
            typeof loc.lat === 'function' ? loc.lat() : (loc as unknown as { lat: number }).lat;
          const lng =
            typeof loc.lng === 'function' ? loc.lng() : (loc as unknown as { lng: number }).lng;
          return {
            id: p.id || `${lat},${lng}`,
            name: p.displayName || '',
            address: p.formattedAddress || '',
            lat,
            lng,
            kind,
            verifiedStationCode: null,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const ranked = rankNearbyTransitPlaces(
        { lat: location.lat, lng: location.lng },
        candidates,
        8
      );
      setResults(ranked);
      if (ranked.length === 0) {
        setErrorMsg(
          isTrain
            ? 'No nearby railway stations found within 25 km. Search by station or city name in Bus & Train.'
            : 'No nearby bus stops found within 10 km. Type a supported city or boarding/drop-off stop manually.'
        );
      }
    } catch (err: unknown) {
      setResults(null);
      if (isMapsQuotaError(err)) {
        dispatchMapsQuotaExceeded();
        setErrorMsg('Google Maps Platform quota reached. Enter your station or bus stop manually.');
      } else {
        setErrorMsg(
          isTrain
            ? 'Could not load nearby railway stations right now. Search by station or city name in Bus & Train.'
            : 'Could not load nearby bus stops right now. Enter your city or stop manually.'
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-2.5 flex flex-col gap-2 text-[12px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          {isTrain ? (
            <TrainFront className="w-4 h-4 mt-0.5 text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true" />
          ) : (
            <Bus className="w-4 h-4 mt-0.5 text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <span className="block font-label font-semibold text-light-on-surface dark:text-dark-on-surface">
              {isTrain
                ? `${endpointLabel} map pin is not a railway station`
                : `Choose ${endpointLabel.toLowerCase()} bus stop`}
            </span>
            <span className="block font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {isTrain
                ? 'Select a real station below, then confirm its exact IRCTC station code.'
                : 'Select a nearby bus station/stop or type your supported city manually.'}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleFindNearby()}
          disabled={isLoading}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-[11px] font-semibold shrink-0 disabled:opacity-50"
        >
          {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : null}
          <span>{isTrain ? 'Find nearby stations' : 'Find nearby bus stops'}</span>
        </button>
      </div>

      {errorMsg ? (
        <p
          role="alert"
          className="flex items-start gap-1.5 text-[11px] text-light-on-error-container dark:text-dark-on-error-container bg-light-error-container dark:bg-dark-error-container rounded px-2 py-1.5"
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{errorMsg}</span>
        </p>
      ) : null}

      {results && results.length > 0 ? (
        <ul className="divide-y divide-light-outline-variant/50 dark:divide-dark-outline-variant/50 rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-lowest dark:bg-dark-surface-container-high">
          {results.map((item) => {
            const isSelected = Boolean(
              selectedName && selectedName.trim().toLowerCase() === item.name.toLowerCase()
            );
            return (
              <li key={item.id} className="px-2.5 py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="block font-title text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                    {item.name}
                  </span>
                  <span className="block font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    {item.distanceKm} km from pin{item.address ? ` · ${item.address}` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onSelect(item)}
                  className={`min-h-[40px] px-3 py-1.5 rounded font-label text-[11px] font-semibold shrink-0 ${
                    isSelected
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                      : 'bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
                  }`}
                >
                  {isSelected ? 'Selected' : 'Select'}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

/**
 * Safely avoids calling useMapsLibrary outside <APIProvider> when Maps is not configured.
 */
export function NearbyTransitPanel(props: NearbyTransitPanelProps) {
  const isTrain = props.kind === 'train_station';
  if (!isMapsApiConfigured() || props.mapsQuotaExceeded) {
    return (
      <div className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-2.5 flex items-start gap-2 text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
        <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-warning dark:text-dark-tertiary" aria-hidden="true" />
        <span>
          {isTrain
            ? `${props.endpointLabel} pin is not a railway station. Nearby lookup is unavailable—enter the exact Indian Railways station name and code manually.`
            : `Nearby bus stop lookup is unavailable—type your supported ${props.endpointLabel.toLowerCase()} city or boarding/drop-off stop manually.`}
        </span>
      </div>
    );
  }
  return (
    <MapsApiShell>
      <NearbyTransitPanelInner {...props} />
    </MapsApiShell>
  );
}
