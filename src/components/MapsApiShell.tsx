import type { ReactNode } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';

interface MapsApiShellProps {
  children: ReactNode;
}

/**
 * Isolated @vis.gl/react-google-maps APIProvider boundary.
 * Only imported inside lazy-loaded map/nearby components so Google Maps SDK
 * and wrapper code never enter the initial bundle or load before user interaction.
 */
export function MapsApiShell({ children }: MapsApiShellProps) {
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
