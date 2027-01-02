import type { ReactNode } from 'react';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';

export function isMapsApiConfigured(): boolean {
  return MAPS_API_KEY.length > 0;
}

interface MapsProviderProps {
  children: ReactNode;
}

/**
 * Zero-cost passthrough at app root. The actual Google Maps <APIProvider> is
 * mounted lazily inside MapLocationPickerModal and NearbyTransitPanel so the
 * Maps JS SDK and @vis.gl/react-google-maps chunk never load on initial paint.
 */
export function MapsProvider({ children }: MapsProviderProps) {
  return <>{children}</>;
}
