import type { ReactNode } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';

export function isMapsApiConfigured(): boolean {
  return MAPS_API_KEY.length > 0;
}

interface MapsProviderProps {
  children: ReactNode;
}

/**
 * Mounts Google Maps APIProvider when VITE_GOOGLE_MAPS_API_KEY is configured.
 * When unavailable, renders children directly so manual search and fallbacks remain usable.
 */
export function MapsProvider({ children }: MapsProviderProps) {
  if (!MAPS_API_KEY) {
    return <>{children}</>;
  }

  return (
    <APIProvider
      apiKey={MAPS_API_KEY}
      libraries={['places', 'marker']}
      language="en"
      region="IN"
    >
      {children}
    </APIProvider>
  );
}
