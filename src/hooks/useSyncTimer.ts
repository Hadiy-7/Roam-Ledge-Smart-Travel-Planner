import { useCallback, useEffect, useRef, useState } from 'react';

export interface SyncState {
  statusText: string;
  justSynced: boolean;
  triggerSync: () => void;
}

export function useSyncTimer(defaultPrefix = 'Auto-updates every 30m'): SyncState {
  const [minutesRemaining, setMinutesRemaining] = useState(30);
  const [lastSyncedTime, setLastSyncedTime] = useState<string | null>(null);
  const [justSynced, setJustSynced] = useState(false);
  const timeoutRef = useRef<number | null>(null);

  const formatNow = () => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  };

  const triggerSync = useCallback(() => {
    setMinutesRemaining(30);
    setLastSyncedTime(formatNow());
    setJustSynced(true);
    if (timeoutRef.current) {
      window.clearTimeout(timeoutRef.current);
    }
    timeoutRef.current = window.setTimeout(() => {
      setJustSynced(false);
    }, 2000);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      setMinutesRemaining((prev) => {
        if (prev <= 1) {
          setLastSyncedTime(formatNow());
          return 30;
        }
        return prev - 1;
      });
    }, 60000);
    return () => {
      window.clearInterval(id);
      if (timeoutRef.current) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const statusText = lastSyncedTime
    ? `Updated ${lastSyncedTime} · Next in ${minutesRemaining}m`
    : `${defaultPrefix} · Next in ${minutesRemaining}m`;

  return { statusText, justSynced, triggerSync };
}
