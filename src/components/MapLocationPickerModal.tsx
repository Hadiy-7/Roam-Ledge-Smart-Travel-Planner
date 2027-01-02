import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  Marker,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { AlertCircle, Check, Loader2, MapPin, Search } from 'lucide-react';
import { dispatchMapsQuotaExceeded, reverseGeocodeCoords } from '../services/geoClient';
import { Modal } from './Modal';
import type { SavedLocationPoint } from '../types/travel';
import {
  createConfirmedLocation,
  formatCoords,
  isMapsQuotaError,
  isValidLatLng,
} from '../utils/location';
import { MapsApiShell } from './MapsApiShell';
import { isMapsApiConfigured } from './MapsProvider';

interface MapLocationPickerModalProps {
  isOpen: boolean;
  title: string;
  initialLocation?: SavedLocationPoint | null;
  initialLabel?: string;
  mapsQuotaExceeded?: boolean;
  onClose: () => void;
  onConfirm: (location: SavedLocationPoint) => void;
}

const DEFAULT_INDIA_VIEW = { lat: 20.5937, lng: 78.9629 };
const MAPS_MAP_ID =
  (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string | undefined)?.trim() || '';

function MapViewportSync({ center, zoom }: { center: { lat: number; lng: number } | null; zoom: number }) {
  const map = useMap();
  const lastKeyRef = useRef<string>('');
  useEffect(() => {
    if (!map || !center) return;
    const key = `${center.lat.toFixed(5)},${center.lng.toFixed(5)},${zoom}`;
    if (lastKeyRef.current === key) return;
    lastKeyRef.current = key;
    map.panTo(center);
    map.setZoom(zoom);
  }, [map, center, zoom]);
  return null;
}

interface SearchBoxProps {
  onSelect: (point: { lat: number; lng: number; label: string; formattedAddress: string; placeId?: string }) => void;
  onError: (msg: string) => void;
}

function PlacesSearchInput({ onSelect, onError }: SearchBoxProps) {
  const placesLib = useMapsLibrary('places');
  const listId = useId();
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showList, setShowList] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  const trimmed = query.trim();

  useEffect(() => {
    if (!placesLib) return;
    if (trimmed.length < 2) {
      lastFetchedKeyRef.current = null;
      setSuggestions([]);
      setIsLoading(false);
      return;
    }
    if (lastFetchedKeyRef.current === trimmed) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = trimmed;
      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }
      setIsLoading(true);
      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        sessionToken: sessionTokenRef.current,
        region: 'in',
        language: 'en',
      })
        .then((res) => {
          if (cancelled) return;
          setSuggestions(res.suggestions || []);
          setShowList(true);
          setIsLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setSuggestions([]);
          setIsLoading(false);
          if (isMapsQuotaError(err)) {
            dispatchMapsQuotaExceeded();
            onErrorRef.current('Google Maps Platform quota reached. Drop a pin or enter a place manually.');
          } else {
            onErrorRef.current('Place search is unavailable right now. Click on the map to drop a pin or use manual entry.');
          }
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [placesLib, trimmed]);

  const handleChoose = async (suggestion: google.maps.places.AutocompleteSuggestion) => {
    if (!suggestion.placePrediction) return;
    const place = suggestion.placePrediction.toPlace();
    setShowList(false);
    setIsLoading(true);
    try {
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location', 'id'],
      });
      const loc = place.location;
      if (!loc) {
        onErrorRef.current('Selected place did not include coordinates. Please click on the map to place a pin.');
        return;
      }
      const lat = typeof loc.lat === 'function' ? loc.lat() : (loc as unknown as { lat: number }).lat;
      const lng = typeof loc.lng === 'function' ? loc.lng() : (loc as unknown as { lng: number }).lng;
      const label = place.displayName || place.formattedAddress || suggestion.placePrediction.text.text;
      setQuery(label);
      onSelect({
        lat,
        lng,
        label,
        formattedAddress: place.formattedAddress || label,
        placeId: place.id,
      });
      sessionTokenRef.current = null;
      lastFetchedKeyRef.current = null;
    } catch (err: unknown) {
      if (isMapsQuotaError(err)) {
        dispatchMapsQuotaExceeded();
        onErrorRef.current('Google Maps Platform quota reached. Use manual search instead.');
      } else {
        onErrorRef.current('Could not load details for that place. Try dropping a pin on the map.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const selectable = suggestions.filter((s) => Boolean(s.placePrediction));
  const safeActiveIndex = selectable.length > 0 ? Math.min(activeIndex, selectable.length - 1) : 0;

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!showList && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && selectable.length > 0) {
      setShowList(true);
      return;
    }
    if (!showList || selectable.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % selectable.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + selectable.length) % selectable.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      void handleChoose(selectable[safeActiveIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setShowList(false);
    }
  };

  return (
    <div className="relative">
      <div className="relative">
        <Search
          className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showList && selectable.length > 0}
          aria-controls={listId}
          aria-activedescendant={
            showList && selectable.length > 0 ? `${listId}-opt-${safeActiveIndex}` : undefined
          }
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
            setShowList(true);
          }}
          onFocus={() => selectable.length > 0 && setShowList(true)}
          onKeyDown={handleKeyDown}
          placeholder="Search city, neighbourhood, or landmark on map..."
          aria-label="Search on map"
          className="w-full min-h-[44px] rounded pl-9 pr-9 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-[13px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
        />
        {isLoading ? (
          <Loader2
            className="w-4 h-4 animate-spin text-light-primary dark:text-dark-primary absolute right-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
        ) : null}
      </div>

      {showList && selectable.length > 0 ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Map place suggestions"
          className="absolute left-0 right-0 top-full mt-1 z-50 max-h-52 overflow-y-auto rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-lg py-1"
        >
          {selectable.map((s, idx) => {
            const pred = s.placePrediction!;
            const isHighlighted = idx === safeActiveIndex;
            return (
              <li
                key={pred.placeId || pred.text.text}
                id={`${listId}-opt-${idx}`}
                role="option"
                aria-selected={isHighlighted}
                onMouseDown={(e) => {
                  e.preventDefault();
                  void handleChoose(s);
                }}
                onMouseEnter={() => setActiveIndex(idx)}
                className={`cursor-pointer w-full px-3 py-2.5 text-left text-[12px] flex items-start gap-2 ${
                  isHighlighted
                    ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container'
                    : 'text-light-on-surface dark:text-dark-on-surface hover:bg-light-secondary-container/60 dark:hover:bg-dark-secondary-container/60'
                }`}
              >
                <MapPin className="w-3.5 h-3.5 mt-0.5 text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true" />
                <span className="truncate">{pred.text.text}</span>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

export function MapLocationPickerModal({
  isOpen,
  title,
  initialLocation,
  initialLabel,
  mapsQuotaExceeded = false,
  onClose,
  onConfirm,
}: MapLocationPickerModalProps) {
  const mapsConfigured = isMapsApiConfigured() && !mapsQuotaExceeded;
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [viewportCenter, setViewportCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [viewportZoom, setViewportZoom] = useState<number>(5);
  const [pinSource, setPinSource] = useState<SavedLocationPoint['source']>('map_pin');
  const [resolvedLabel, setResolvedLabel] = useState('');
  const [resolvedAddress, setResolvedAddress] = useState<string | null>(null);
  const [resolvedPlaceId, setResolvedPlaceId] = useState<string | undefined>(undefined);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (initialLocation && isValidLatLng(initialLocation.lat, initialLocation.lng)) {
      const pt = { lat: initialLocation.lat, lng: initialLocation.lng };
      setPin(pt);
      setViewportCenter(pt);
      setViewportZoom(13);
      setPinSource(initialLocation.source);
      setResolvedLabel(initialLocation.label);
      setResolvedAddress(initialLocation.label);
      setResolvedPlaceId(initialLocation.placeId);
      setErrorMsg(null);
    } else {
      setPin(null);
      setViewportCenter(DEFAULT_INDIA_VIEW);
      setViewportZoom(5);
      setPinSource('map_pin');
      setResolvedLabel(initialLabel?.trim() || '');
      setResolvedAddress(null);
      setResolvedPlaceId(undefined);
      setErrorMsg(null);
    }
  }, [isOpen, initialLocation, initialLabel]);

  const geoAbortRef = useRef<AbortController | null>(null);
  useEffect(() => {
    return () => {
      geoAbortRef.current?.abort();
    };
  }, []);

  const handleReverseGeocode = useCallback(async (lat: number, lng: number) => {
    geoAbortRef.current?.abort();
    const controller = new AbortController();
    geoAbortRef.current = controller;
    setIsGeocoding(true);
    setErrorMsg(null);
    const res = await reverseGeocodeCoords(lat, lng, controller.signal);
    if (controller.signal.aborted) return;
    setIsGeocoding(false);
    if (res.state === 'ok') {
      setResolvedLabel(res.label || res.formattedAddress || '');
      setResolvedAddress(res.formattedAddress);
      setResolvedPlaceId(res.placeId || undefined);
    } else {
      setResolvedAddress(null);
      setResolvedPlaceId(undefined);
      setErrorMsg(res.message);
    }
  }, []);

  const handleMapClick = useCallback(
    (event: { detail?: { latLng?: { lat: number; lng: number } | null } }) => {
      const latLng = event.detail?.latLng;
      if (!latLng || !isValidLatLng(latLng.lat, latLng.lng)) return;
      setPin({ lat: latLng.lat, lng: latLng.lng });
      setPinSource('map_pin');
      setViewportCenter({ lat: latLng.lat, lng: latLng.lng });
      setViewportZoom(14);
      void handleReverseGeocode(latLng.lat, latLng.lng);
    },
    [handleReverseGeocode]
  );

  const handleSearchSelect = useCallback(
    (selected: { lat: number; lng: number; label: string; formattedAddress: string; placeId?: string }) => {
      setPin({ lat: selected.lat, lng: selected.lng });
      setPinSource('map_search');
      setViewportCenter({ lat: selected.lat, lng: selected.lng });
      setViewportZoom(14);
      setResolvedLabel(selected.label);
      setResolvedAddress(selected.formattedAddress);
      setResolvedPlaceId(selected.placeId);
      setErrorMsg(null);
    },
    []
  );

  if (!isOpen) return null;

  const canConfirm = Boolean(pin && isValidLatLng(pin.lat, pin.lng) && resolvedLabel.trim().length > 0);

  return (
    <Modal
      isOpen={isOpen}
      title={title}
      subtitle="Search a place or tap the map to drop a pin, then review and confirm before applying."
      closeLabel="Close map picker"
      maxWidthClass="max-w-2xl"
      onClose={onClose}
    >
      <MapsApiShell>
      <div className="flex flex-col gap-3.5">

        {mapsConfigured ? (
          <>
            <PlacesSearchInput onSelect={handleSearchSelect} onError={setErrorMsg} />

            <div className="relative w-full h-[300px] sm:h-[340px] rounded-md overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container">
              <GoogleMap
                mapId={MAPS_MAP_ID || undefined}
                defaultCenter={DEFAULT_INDIA_VIEW}
                defaultZoom={5}
                gestureHandling="greedy"
                disableDefaultUI={false}
                streetViewControl={false}
                mapTypeControl={false}
                onClick={handleMapClick}
                className="w-full h-full"
              >
                <MapViewportSync center={viewportCenter} zoom={viewportZoom} />
                {pin ? (
                  MAPS_MAP_ID ? (
                    <AdvancedMarker position={pin} title={resolvedLabel || 'Selected pin'}>
                      <Pin background="#006a5b" borderColor="#004d40" glyphColor="#ffffff" />
                    </AdvancedMarker>
                  ) : (
                    <Marker position={pin} title={resolvedLabel || 'Selected pin'} />
                  )
                ) : null}
              </GoogleMap>
              {!pin ? (
                <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded bg-light-inverse-surface/90 text-light-inverse-on-surface text-[12px] font-label font-semibold shadow whitespace-nowrap">
                  Tap anywhere on the map to drop a pin
                </div>
              ) : null}
            </div>
          </>
        ) : (
          <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-4 flex items-start gap-2.5 text-[13px]">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-warning dark:text-dark-tertiary" aria-hidden="true" />
            <div className="flex flex-col gap-1">
              <p className="font-title font-semibold text-light-on-surface dark:text-dark-on-surface">
                Interactive map is unavailable right now.
              </p>
              <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {mapsQuotaExceeded
                  ? 'Google Maps Platform quota has been reached. Close this modal and use manual city or place search.'
                  : 'Google Maps API key is not configured. Close this modal to use manual city or place search.'}
              </p>
            </div>
          </div>
        )}

        {errorMsg ? (
          <p
            role="alert"
            className="flex items-start gap-2 rounded px-3 py-2 bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container text-[12px] font-label font-semibold"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMsg}</span>
          </p>
        ) : null}

        {/* Review & confirm panel */}
        {pin ? (
          <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3 flex flex-col gap-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="block font-label text-[11px] font-semibold uppercase tracking-wide text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Selected pin {isGeocoding ? '· Looking up address…' : ''}
                </span>
                <span className="block font-mono text-[12px] tabular-nums text-light-on-surface dark:text-dark-on-surface mt-0.5">
                  {formatCoords(pin.lat, pin.lng, 5)}
                </span>
                {resolvedAddress ? (
                  <span className="block font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                    {resolvedAddress}
                  </span>
                ) : null}
              </div>
              {isGeocoding ? (
                <Loader2 className="w-4 h-4 animate-spin text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true" />
              ) : null}
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Place name to save with this trip
              </span>
              <input
                type="text"
                value={resolvedLabel}
                onChange={(e) => setResolvedLabel(e.target.value)}
                placeholder="Enter or confirm place name"
                className="w-full rounded px-2.5 py-2 bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-[13px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
              />
            </label>

            <p className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Saved on this device with this trip: place name and coordinates only after you confirm.
              A map pin is not a railway station—for trains, select a nearby real station next.
            </p>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-[13px] font-semibold min-h-[44px]"
          >
            Use manual search
          </button>
          <button
            type="button"
            disabled={!canConfirm || isGeocoding}
            onClick={() => {
              if (!pin) return;
              onConfirm(
                createConfirmedLocation({
                  label: resolvedLabel.trim(),
                  lat: pin.lat,
                  lng: pin.lng,
                  source: pinSource,
                  placeId: resolvedPlaceId,
                })
              );
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container font-label text-[13px] font-semibold min-h-[44px] disabled:opacity-50"
          >
            <Check className="w-4 h-4" aria-hidden="true" />
            <span>Confirm location</span>
          </button>
        </div>
      </div>
      </MapsApiShell>
    </Modal>
  );
}
